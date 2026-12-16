import mongoose from "mongoose";
import Vendor from "../models/Vendor.js";
import Product from "../models/Product.js";
import Inventory from "../models/Inventory.js";
import VendorPayment from "../models/VendorPayment.js";
import VendorPurchaseHistory from "../models/VendorPurchaseHistory.js";
import cacheService from "./cacheService.js";

/**
 * Exact integer-fils (1 AED = 100 fils) arithmetic helpers to eliminate floating-point drift.
 */
export const toFils = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
};

export const fromFils = (fils) => {
  const num = Number(fils);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num) / 100;
};

export const roundMoney = (amount) => fromFils(toFils(amount));

export const INVALID_PAYMENT_STATUSES = new Set(["Cancelled", "Reversed", "Failed"]);

export const isValidPaymentTransaction = (payment) => {
  if (!payment) return false;
  if (payment.isReversal) return false;
  if (INVALID_PAYMENT_STATUSES.has(payment.status)) return false;
  return toFils(payment.amount) > 0;
};

/**
 * Derive payment status strictly from monetary cost vs valid allocated paid amount.
 */
export const derivePaymentStatus = (totalCost, allocatedPaid) => {
  const costFils = toFils(totalCost);
  const paidFils = toFils(allocatedPaid);
  if (paidFils <= 0) return "Unpaid";
  if (costFils <= 0) return "Overpaid / Advance";
  if (paidFils > costFils) return "Overpaid / Advance";
  if (paidFils === costFils) return "Paid";
  return "Partially Paid";
};

const getStrId = (val) => {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  if (val instanceof mongoose.Types.ObjectId) return val.toString();
  if (typeof val === "object") return String(val._id || val.id || "").trim();
  return String(val).trim();
};

/**
 * Single authoritative financial calculation engine for a Vendor.
 *
 * FINANCIAL INVARIANTS:
 * - Source of truth for payments is strictly valid `VendorPayment` transactions (never legacy editable `paidAmount` fields).
 * - Total Valid Payments = sum(valid VendorPayment.amount).
 * - Total Allocated Paid = sum(valid allocations mapped to vendor purchases/products).
 * - Pending Amount = max(0, Total Payable Purchase Value - Total Allocated Paid).
 * - Unallocated Advance = max(0, Total Valid Payments - Total Allocated Paid).
 * - Reversed, Cancelled, Failed, and Reversal-entry records are NEVER counted in Total Valid Payments.
 * - Legacy `Product.paidAmount` / `Inventory.paidAmount` discrepancies are preserved untouched and surfaced in `reconciliation`.
 */
export const computeVendorFinancials = async (vendorId, { skipCache = false } = {}) => {
  const vendorIdKey = String(vendorId);
  if (!skipCache) {
    const cached = cacheService.get("vendor_financials", vendorIdKey);
    if (cached) return cached;
  }

  const vendor = await Vendor.findById(vendorId).lean();
  if (!vendor) {
    const err = new Error("Vendor not found.");
    err.statusCode = 404;
    throw err;
  }

  const vendorIdStr = vendor._id.toString().toLowerCase();
  const vendorNameStr = (vendor.storeName || "").trim().toLowerCase();

  const [allPayments, purchaseHistoryDocs, allProducts, allInventories] = await Promise.all([
    VendorPayment.find({ vendor: vendor._id })
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean(),
    VendorPurchaseHistory.find({ vendor: vendor._id })
      .sort({ purchaseDate: -1, createdAt: -1 })
      .lean(),
    Product.find().lean(),
    Inventory.find().lean(),
  ]);

  // 1. Identify products belonging to this vendor
  const vendorProducts = allProducts.filter((p) => {
    const pVendorStr = getStrId(p.vendor).toLowerCase();
    const pBrandStr = (p.brand || "").trim().toLowerCase();
    const hasMatchingVariant = (p.variants || []).some((v) => {
      const vVendorId = getStrId(v.currentVendor).toLowerCase();
      return vVendorId === vendorIdStr || (vendorNameStr && vVendorId === vendorNameStr);
    });
    return (
      hasMatchingVariant ||
      pVendorStr === vendorIdStr ||
      (vendorNameStr && (pVendorStr === vendorNameStr || pBrandStr === vendorNameStr))
    );
  });

  // Lookup map of historical vendor purchase unit prices (from explicit vendor_purchase records only)
  // Used strictly as a fallback for legacy records created before Inventory.purchaseCost was separated.
  const histPriceByInvId = new Map();
  const histPriceByProdId = new Map();
  const histPriceBySku = new Map();
  for (const h of purchaseHistoryDocs) {
    if (h.purchaseStatus === "cancelled") continue;
    const uPrice = Number(h.unitPrice);
    if (!Number.isFinite(uPrice) || uPrice < 0) continue;
    if (h.source === "vendor_purchase" || uPrice > 0) {
      const iid = getStrId(h.inventory);
      const pid = getStrId(h.product);
      const skuKey = String(h.parentSku || h.sku || "").trim().toLowerCase();
      if (iid && !histPriceByInvId.has(iid)) histPriceByInvId.set(iid, uPrice);
      if (pid && !histPriceByProdId.has(pid)) histPriceByProdId.set(pid, uPrice);
      if (skuKey && !histPriceBySku.has(skuKey)) histPriceBySku.set(skuKey, uPrice);
    }
  }

  const resolveHistoricalPurchasePrice = ({ inventoryId, productId, skus = [] }) => {
    const iid = getStrId(inventoryId);
    if (iid && histPriceByInvId.has(iid)) return histPriceByInvId.get(iid);
    const pid = getStrId(productId);
    if (pid && histPriceByProdId.has(pid)) return histPriceByProdId.get(pid);
    for (const s of skus) {
      const k = String(s || "").trim().toLowerCase();
      if (k && histPriceBySku.has(k)) return histPriceBySku.get(k);
    }
    return null;
  };

  // 2. Identify inventory-only items belonging to this vendor (not yet linked to a Product)
  const inventoryOnlyItems = allInventories
    .filter((inv) => {
      const invVendorStr = getStrId(inv.vendor).toLowerCase();
      const invBrandStr = (inv.brand || "").trim().toLowerCase();
      const matchesVendor =
        (vendorIdStr && invVendorStr === vendorIdStr) ||
        (vendorNameStr && (invVendorStr === vendorNameStr || invBrandStr === vendorNameStr));
      if (!matchesVendor) return false;

      const alreadyInCatalog = vendorProducts.some((p) => {
        const pInvId = getStrId(p.inventory);
        const invId = inv._id.toString();
        const pSku = String(p.sku || p.variants?.[0]?.sku || "");
        return (pInvId && pInvId === invId) || (pSku && inv.sku && pSku === inv.sku);
      });
      return !alreadyInCatalog;
    })
    .map((inv) => {
      const initialIntake = inv.movements?.find(
        (m) =>
          m.type === "in" &&
          (m.reason?.toLowerCase().includes("initial") ||
            m.reason?.toLowerCase().includes("intake") ||
            m.reason?.toLowerCase().includes("supplier shipment"))
      );
      const purchasedQty = Number(inv.purchasedStock || initialIntake?.units || inv.currentStock || 0);
      const receivedQty = Number(inv.receivedStock || inv.currentStock || purchasedQty || 0);
      // Strictly use vendor purchaseCost (never selling price inv.price)
      const histPrice = resolveHistoricalPurchasePrice({
        inventoryId: inv._id,
        skus: [inv.sku],
      });
      const purchasePrice =
        inv.purchaseCost !== null && inv.purchaseCost !== undefined && Number(inv.purchaseCost) >= 0
          ? Number(inv.purchaseCost)
          : histPrice != null
            ? histPrice
            : 0;
      return {
        _id: inv._id,
        id: inv._id,
        title: inv.title,
        brand: inv.brand,
        vendor: inv.vendor,
        category: inv.categoryName || inv.category,
        subCategory: inv.subCategory || "",
        warehouse: inv.warehouse || "Central Warehouse",
        price: purchasePrice,
        purchasePrice,
        sellingPrice: Number(inv.price || 0),
        stock: Number(inv.currentStock || 0),
        purchasedStock: purchasedQty,
        purchasedQty,
        receivedQty,
        legacyPaidAmount: Number(inv.paidAmount || 0),
        description: inv.description || "",
        images: inv.images || [],
        movements: inv.movements || [],
        variants: Array.isArray(inv.variants) ? inv.variants : [],
        attributes: Array.isArray(inv.attributes) ? inv.attributes : [],
        sku: inv.sku || "",
        isInventoryItem: true,
        inventoryId: inv._id.toString(),
        deletedFromInventory: Boolean(inv.deletedFromInventory),
        deletedFromInventoryAt: inv.deletedFromInventoryAt || null,
        hasSavedProductDraft: Boolean(inv.savedProductDraft),
        createdAt: inv.createdAt,
      };
    });

  // 3. Build normalized purchased-item rows with cost & stock breakdown
  const normalizedItems = [];
  for (const p of vendorProducts) {
    const variants = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : [];
    const matchingInv = allInventories.find(
      (inv) =>
        (p.inventory && String(inv._id) === String(p.inventory)) ||
        (inv.product && String(inv.product) === String(p._id)) ||
        (inv.sku && (inv.sku === p.sku || variants.some((v) => v.sku === inv.sku)))
    );

    const histPrice = resolveHistoricalPurchasePrice({
      inventoryId: matchingInv?._id || p.inventory,
      productId: p._id,
      skus: [matchingInv?.sku, p.sku, ...variants.map((v) => v.sku)],
    });

    // Authoritative vendor purchase cost fallback (NEVER customer sellingPrice)
    const productPurchaseFallback =
      matchingInv && matchingInv.purchaseCost !== null && matchingInv.purchaseCost !== undefined && Number(matchingInv.purchaseCost) >= 0
        ? Number(matchingInv.purchaseCost)
        : p.purchasePrice !== null && p.purchasePrice !== undefined && Number(p.purchasePrice) >= 0
          ? Number(p.purchasePrice)
          : histPrice != null
            ? histPrice
            : 0;

    let totalStock = 0;
    let variantValueFils = 0;
    let minPrice = Infinity;
    let maxPrice = -Infinity;

    if (variants.length > 0) {
      for (const v of variants) {
        const isActive = v.isActive !== false;
        const vStock = isActive ? Math.max(0, Number(v.currentStock || 0)) : 0;
        const vPurchasePrice =
          v.currentVendorPrice !== null && v.currentVendorPrice !== undefined && Number(v.currentVendorPrice) >= 0
            ? Number(v.currentVendorPrice)
            : productPurchaseFallback;
        totalStock += vStock;
        variantValueFils += toFils(vPurchasePrice) * vStock;
        if (isActive) {
          if (vPurchasePrice < minPrice) minPrice = vPurchasePrice;
          if (vPurchasePrice > maxPrice) maxPrice = vPurchasePrice;
        }
      }
    } else {
      const pStock = Math.max(0, Number(matchingInv?.currentStock ?? p.stock ?? p.currentStock ?? 0));
      totalStock = pStock;
      variantValueFils = toFils(productPurchaseFallback) * pStock;
      minPrice = productPurchaseFallback;
      maxPrice = productPurchaseFallback;
    }

    if (minPrice === Infinity) {
      minPrice = productPurchaseFallback;
      maxPrice = productPurchaseFallback;
    }

    const purchasedQty = Number(
      p.purchasedStock > 0
        ? p.purchasedStock
        : matchingInv?.purchasedStock > 0
          ? matchingInv.purchasedStock
          : p.initialStock > 0
            ? p.initialStock
            : totalStock
    );

    const receivedQty = Number(
      matchingInv?.receivedStock > 0
        ? matchingInv.receivedStock
        : purchasedQty
    );

    // Calculate total purchase cost using integer fils (strictly from vendor purchase price)
    let productTotalFils = variantValueFils;
    if (purchasedQty > 0 && totalStock > 0 && purchasedQty !== totalStock) {
      const avgUnitFils = Math.round(variantValueFils / totalStock);
      productTotalFils = avgUnitFils * purchasedQty;
    } else if (purchasedQty > 0 && totalStock === 0 && minPrice >= 0) {
      productTotalFils = toFils(minPrice) * purchasedQty;
    }

    // Parent product SKU takes precedence over individual variant SKUs so a multi-variant
    // purchase is never misidentified as belonging solely to its first variant.
    const parentSku = String(matchingInv?.sku || p.sku || variants[0]?.sku || "");
    const primarySku = variants.length > 1 ? parentSku : String(matchingInv?.sku || p.sku || variants[0]?.sku || "");
    const allSkus = new Set(
      [parentSku, primarySku, p.sku, matchingInv?.sku, ...variants.map((v) => v.sku)]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
    );

    const priceDisplay =
      minPrice === maxPrice
        ? `AED ${minPrice.toFixed(2)}`
        : `AED ${minPrice.toFixed(2)} - AED ${maxPrice.toFixed(2)}`;

    const primarySellingPrice = Number(
      (variants.find((v) => v.isActive !== false) || variants[0])?.sellingPrice ??
        p.offerPrice ??
        p.originalPrice ??
        0
    );

    normalizedItems.push({
      _id: p._id,
      id: p._id,
      name: typeof p.title === "object" ? p.title?.name || "Product" : String(p.title || p.name || "Product"),
      sku: primarySku || parentSku || "",
      parentSku: parentSku || "",
      variantCount: variants.length,
      allSkus,
      inventoryId: matchingInv ? matchingInv._id.toString() : getStrId(p.inventory),
      productId: p._id.toString(),
      price: minPrice,
      purchasePrice: minPrice,
      sellingPrice: primarySellingPrice,
      priceDisplay,
      minPrice,
      maxPrice,
      stock: totalStock,
      purchasedQty,
      purchasedStock: purchasedQty,
      receivedQty,
      totalCostFils: productTotalFils,
      legacyPaidFils: toFils(p.paidAmount || 0),
      warehouse: p.warehouse || matchingInv?.warehouse || variants[0]?.warehouse || "Central Warehouse",
      category:
        typeof p.category === "object" && p.category !== null
          ? p.category.name || "General"
          : p.category || "General",
      subCategory: p.subCategory || "",
      variants,
      attributes: Array.isArray(p.attributes) ? p.attributes : [],
      images: Array.isArray(p.images) ? p.images : [],
      description: p.description || "",
      movements:
        Array.isArray(p.movements) && p.movements.length > 0
          ? p.movements
          : matchingInv?.movements || [],
      isInventoryItem: false,
      deletedFromInventory: Boolean(matchingInv?.deletedFromInventory),
      deletedFromInventoryAt: matchingInv?.deletedFromInventoryAt || null,
      hasSavedProductDraft: Boolean(matchingInv?.savedProductDraft),
      createdAt: p.createdAt,
    });
  }

  for (const inv of inventoryOnlyItems) {
    const invVars = Array.isArray(inv.variants) && inv.variants.length > 0 ? inv.variants : [];
    let minInvPrice = inv.purchasePrice;
    let maxInvPrice = inv.purchasePrice;
    let invTotalFils = toFils(inv.purchasePrice) * (inv.purchasedQty || 0);
    const invAllSkus = new Set([inv.sku].filter(Boolean).map((s) => String(s).trim().toLowerCase()));

    if (invVars.length > 0) {
      let varStockSum = 0;
      let varCostFilsSum = 0;
      let minP = Infinity;
      let maxP = -Infinity;
      for (const v of invVars) {
        if (v.sku) invAllSkus.add(String(v.sku).trim().toLowerCase());
        const isActive = v.isActive !== false;
        const vStock = isActive ? Math.max(0, Number(v.currentStock || 0)) : 0;
        const vCost =
          v.currentVendorPrice != null && v.currentVendorPrice !== "" && Number(v.currentVendorPrice) >= 0
            ? Number(v.currentVendorPrice)
            : inv.purchasePrice;
        varStockSum += vStock;
        varCostFilsSum += toFils(vCost) * vStock;
        if (isActive) {
          if (vCost < minP) minP = vCost;
          if (vCost > maxP) maxP = vCost;
        }
      }
      if (minP !== Infinity) {
        minInvPrice = minP;
        maxInvPrice = maxP;
      }
      if (varStockSum > 0) {
        invTotalFils = varCostFilsSum;
        if (inv.purchasedQty > 0 && inv.purchasedQty !== varStockSum) {
          invTotalFils = Math.round(varCostFilsSum / varStockSum) * inv.purchasedQty;
        }
      } else if (inv.purchasedQty > 0) {
        invTotalFils = toFils(minInvPrice) * inv.purchasedQty;
      }
    }

    const invPriceDisplay =
      minInvPrice === maxInvPrice
        ? `AED ${minInvPrice.toFixed(2)}`
        : `AED ${minInvPrice.toFixed(2)} - AED ${maxInvPrice.toFixed(2)}`;

    normalizedItems.push({
      _id: inv._id,
      id: inv._id,
      name: String(inv.title || "Product"),
      sku: String(inv.sku || ""),
      parentSku: String(inv.sku || ""),
      variantCount: invVars.length,
      allSkus: invAllSkus,
      inventoryId: inv._id.toString(),
      productId: "",
      price: minInvPrice,
      purchasePrice: minInvPrice,
      sellingPrice: inv.sellingPrice,
      priceDisplay: invPriceDisplay,
      minPrice: minInvPrice,
      maxPrice: maxInvPrice,
      stock: inv.stock,
      purchasedQty: inv.purchasedQty,
      purchasedStock: inv.purchasedQty,
      receivedQty: inv.receivedQty,
      totalCostFils: invTotalFils,
      legacyPaidFils: toFils(inv.legacyPaidAmount || 0),
      warehouse: inv.warehouse,
      category: typeof inv.category === "object" && inv.category !== null ? inv.category.name || "General" : inv.category || "General",
      subCategory: inv.subCategory || "",
      variants: invVars,
      attributes: Array.isArray(inv.attributes) ? inv.attributes : [],
      images: inv.images || [],
      description: inv.description || "",
      movements: inv.movements || [],
      isInventoryItem: true,
      deletedFromInventory: Boolean(inv.deletedFromInventory),
      deletedFromInventoryAt: inv.deletedFromInventoryAt || null,
      hasSavedProductDraft: Boolean(inv.hasSavedProductDraft),
      createdAt: inv.createdAt,
    });
  }

  // 4. Allocate VALID VendorPayment transactions strictly from the authoritative payment ledger
  const validPayments = allPayments.filter(isValidPaymentTransaction);
  const itemAllocatedFilsMap = new Map();
  normalizedItems.forEach((it) => itemAllocatedFilsMap.set(String(it._id), 0));

  const findTargetItem = ({ productId, inventoryId, sku, productName }) => {
    const pid = getStrId(productId);
    const iid = getStrId(inventoryId);
    const skuLower = (sku || "").trim().toLowerCase();
    const nameLower = (productName || "").trim().toLowerCase();

    return normalizedItems.find((it) => {
      if (pid && (String(it._id) === pid || it.productId === pid || it.inventoryId === pid)) return true;
      if (iid && (it.inventoryId === iid || String(it._id) === iid)) return true;
      if (skuLower && it.allSkus.has(skuLower)) return true;
      if (nameLower && it.name.trim().toLowerCase() === nameLower) return true;
      return false;
    });
  };

  let totalValidPaymentsFils = 0;
  let totalAllocatedPaidFils = 0;
  let generalPoolFils = 0;

  // Process payments oldest-first for deterministic allocation
  const chronologicalValid = [...validPayments].sort(
    (a, b) => new Date(a.paymentDate || a.createdAt) - new Date(b.paymentDate || b.createdAt)
  );

  for (const pm of chronologicalValid) {
    const pmFils = toFils(pm.amount);
    totalValidPaymentsFils += pmFils;

    if (Array.isArray(pm.allocations) && pm.allocations.length > 0) {
      let pmAllocated = 0;
      for (const alloc of pm.allocations) {
        const allocFils = Math.min(toFils(alloc.amount), pmFils - pmAllocated);
        if (allocFils <= 0) continue;
        const target = findTargetItem({
          productId: alloc.productId,
          inventoryId: alloc.inventoryId,
          sku: alloc.sku,
          productName: alloc.productName,
        });
        if (target) {
          const key = String(target._id);
          itemAllocatedFilsMap.set(key, (itemAllocatedFilsMap.get(key) || 0) + allocFils);
          pmAllocated += allocFils;
          totalAllocatedPaidFils += allocFils;
        }
      }
      const leftover = pmFils - pmAllocated;
      if (leftover > 0) {
        generalPoolFils += leftover;
      }
    } else {
      // Legacy / single-target payment matching
      const target = findTargetItem({
        productId: pm.product,
        inventoryId: pm.inventory,
        sku: pm.sku,
        productName: pm.productName,
      });
      if (target) {
        const key = String(target._id);
        itemAllocatedFilsMap.set(key, (itemAllocatedFilsMap.get(key) || 0) + pmFils);
        totalAllocatedPaidFils += pmFils;
      } else {
        generalPoolFils += pmFils;
      }
    }
  }

  // Distribute unallocated/general payments FIFO across items with remaining pending balance
  if (generalPoolFils > 0) {
    const oldestItems = [...normalizedItems].sort(
      (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
    );
    for (const it of oldestItems) {
      if (generalPoolFils <= 0) break;
      const key = String(it._id);
      const alreadyAlloc = itemAllocatedFilsMap.get(key) || 0;
      const remainingCost = Math.max(0, it.totalCostFils - alreadyAlloc);
      if (remainingCost > 0) {
        const applyFils = Math.min(remainingCost, generalPoolFils);
        itemAllocatedFilsMap.set(key, alreadyAlloc + applyFils);
        totalAllocatedPaidFils += applyFils;
        generalPoolFils -= applyFils;
      }
    }
  }

  // 5. Finalize enriched products & reconciliation diff per product
  let totalPurchasesFils = 0;
  let legacyFieldPaidSumFils = 0;
  const itemDiscrepancies = [];

  const enrichedProducts = normalizedItems.map((it) => {
    const key = String(it._id);
    const allocatedFils = itemAllocatedFilsMap.get(key) || 0;
    const pendingFils = Math.max(0, it.totalCostFils - allocatedFils);
    totalPurchasesFils += it.totalCostFils;
    legacyFieldPaidSumFils += it.legacyPaidFils;

    const diffFils = it.legacyPaidFils - allocatedFils;
    if (Math.abs(diffFils) >= 1) {
      itemDiscrepancies.push({
        itemId: key,
        name: it.name,
        sku: it.sku,
        legacyFieldPaid: fromFils(it.legacyPaidFils),
        authoritativeLedgerPaid: fromFils(allocatedFils),
        difference: fromFils(diffFils),
      });
    }

    const totalCost = fromFils(it.totalCostFils);
    const paidAmount = fromFils(allocatedFils);
    const pendingAmount = fromFils(pendingFils);
    const paymentStatus = derivePaymentStatus(totalCost, paidAmount);
    const stockStatus = it.stock <= 0 ? "Out of Stock" : it.stock <= 10 ? "Low Stock" : "In Stock";

    return {
      _id: it._id,
      id: it._id,
      name: it.name,
      sku: it.sku,
      parentSku: it.parentSku || it.sku,
      variantCount: it.variantCount || (Array.isArray(it.variants) ? it.variants.length : 0),
      price: it.price,
      purchasePrice: it.purchasePrice ?? it.price,
      sellingPrice: it.sellingPrice ?? 0,
      priceDisplay: it.priceDisplay,
      minPrice: it.minPrice,
      maxPrice: it.maxPrice,
      stock: it.stock,
      stockStatus,
      purchasedQty: it.purchasedQty,
      purchasedStock: it.purchasedQty,
      receivedQty: it.receivedQty,
      total: totalCost,
      totalValue: totalCost,
      paidAmount,
      pendingAmount,
      legacyPaidAmount: fromFils(it.legacyPaidFils),
      paymentStatus,
      warehouse: it.warehouse,
      category: it.category,
      subCategory: it.subCategory,
      variants: it.variants,
      attributes: it.attributes,
      images: it.images,
      description: it.description,
      movements: it.movements,
      isInventoryItem: it.isInventoryItem,
      inventoryId: it.inventoryId,
      deletedFromInventory: Boolean(it.deletedFromInventory),
      deletedFromInventoryAt: it.deletedFromInventoryAt || null,
      hasSavedProductDraft: Boolean(it.hasSavedProductDraft),
    };
  });

  // Authoritative summary figures (all computed via integer fils)
  const totalPurchases = fromFils(totalPurchasesFils);
  const totalPaid = fromFils(totalValidPaymentsFils);
  const totalAllocatedPaid = fromFils(totalAllocatedPaidFils);
  const totalPending = fromFils(Math.max(0, totalPurchasesFils - totalAllocatedPaidFils));
  const unallocatedAdvance = fromFils(Math.max(0, totalValidPaymentsFils - totalAllocatedPaidFils));
  const totalDiffFils = legacyFieldPaidSumFils - totalValidPaymentsFils;

  const lastPaymentDate = validPayments.length > 0 ? validPayments[0].paymentDate || validPayments[0].createdAt : null;
  const activePurchases = purchaseHistoryDocs.filter((h) => h.purchaseStatus !== "cancelled");
  const lastPurchaseDate =
    activePurchases.length > 0
      ? activePurchases[0].purchaseDate || activePurchases[0].createdAt
      : normalizedItems[0]?.createdAt || null;

  const result = {
    vendorId: vendor._id.toString(),
    vendorName: vendor.storeName,
    currency: "AED",
    payments: allPayments,
    validPaymentsCount: validPayments.length,
    reversedPaymentsCount: allPayments.filter((p) => p.status === "Reversed" || p.isReversal).length,
    purchasesCount: activePurchases.length || enrichedProducts.length,
    totalPurchases,
    totalPaid,
    totalAllocatedPaid,
    totalPending,
    unallocatedAdvance,
    lastPaymentDate,
    lastPurchaseDate,
    products: enrichedProducts,
    reconciliation: {
      needsManualReconciliation: Math.abs(totalDiffFils) >= 1 || itemDiscrepancies.length > 0,
      legacyFieldPaidSum: fromFils(legacyFieldPaidSumFils),
      authoritativeLedgerPaid: totalPaid,
      difference: fromFils(totalDiffFils),
      itemDiscrepancies,
      note:
        Math.abs(totalDiffFils) >= 1
          ? "Legacy product/inventory paidAmount fields differ from valid VendorPayment transaction records. Authoritative totals now reflect verified payment transactions only; legacy values were preserved untouched for admin review."
          : "All product payment fields match the VendorPayment ledger.",
    },
  };

  cacheService.set("vendor_financials", vendorIdKey, result, 10000);
  return result;
};

export default {
  toFils,
  fromFils,
  roundMoney,
  isValidPaymentTransaction,
  derivePaymentStatus,
  computeVendorFinancials,
};
