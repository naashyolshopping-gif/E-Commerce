import mongoose from "mongoose";
import VendorPayment from "../models/VendorPayment.js";
import {
  toFils,
  fromFils,
  derivePaymentStatus,
  isValidPaymentTransaction,
} from "./vendorFinancialService.js";

const getStrId = (val) => {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  if (val instanceof mongoose.Types.ObjectId) return val.toString();
  if (typeof val === "object") return String(val._id || val.id || "").trim();
  return String(val).trim();
};

/**
 * Centralized, integer-fils variant-level inventory valuation calculator.
 *
 * Rules:
 * - Never multiplies the first/highest variant price by total parent stock.
 * - Evaluates every variant independently: `variant.currentStock * variant.sellingPrice` (and `purchaseCost`).
 * - Parent selling valuation = sum(activeVariants selling subtotals).
 * - Parent purchase cost valuation = sum(activeVariants purchase cost subtotals).
 * - Clearly separates selling-price valuation from purchase-cost valuation.
 * - Parent currentStock always equals the aggregate of its active variants when variants exist.
 */
export const computeItemValuation = (invDoc = null, productDoc = null) => {
  const variants = Array.isArray(productDoc?.variants) && productDoc.variants.length > 0
    ? productDoc.variants
    : Array.isArray(invDoc?.variants) && invDoc.variants.length > 0
      ? invDoc.variants
      : [];

  const invUnitFallback = Number(invDoc?.price ?? 0) || 0;
  const invCostFallback =
    invDoc?.purchaseCost != null && Number(invDoc.purchaseCost) >= 0
      ? Number(invDoc.purchaseCost)
      : productDoc?.purchasePrice != null && Number(productDoc.purchasePrice) >= 0
        ? Number(productDoc.purchasePrice)
        : null;

  let currentStock = 0;
  let allocatedStock = 0;
  let sellingValuationFils = 0;
  let purchaseCostValuationFils = 0;
  let minSellingFils = Infinity;
  let maxSellingFils = -Infinity;
  const variantValuations = [];

  if (variants.length > 0) {
    for (const v of variants) {
      const isActive = v.isActive !== false;
      const vStock = Math.max(0, Number(v.currentStock) || 0);
      const vSellPrice = Math.max(0, Number(v.sellingPrice ?? productDoc?.price ?? invUnitFallback ?? 0) || 0);
      const vCompareAt =
        v.compareAtPrice != null && Number(v.compareAtPrice) > vSellPrice
          ? Number(v.compareAtPrice)
          : null;
      // Strictly separate vendor purchase cost from customer selling price (never fall back to sellingPrice)
      const vPurchaseCost =
        v.currentVendorPrice != null && Number(v.currentVendorPrice) >= 0
          ? Number(v.currentVendorPrice)
          : invCostFallback != null
            ? invCostFallback
            : 0;

      const vSellFils = toFils(vSellPrice);
      const vCostFils = toFils(vPurchaseCost);
      const vSellSubFils = vSellFils * vStock;
      const vCostSubFils = vCostFils * vStock;

      if (isActive) {
        currentStock += vStock;
        allocatedStock += vStock;
        sellingValuationFils += vSellSubFils;
        purchaseCostValuationFils += vCostSubFils;
        if (vSellFils < minSellingFils) minSellingFils = vSellFils;
        if (vSellFils > maxSellingFils) maxSellingFils = vSellFils;
      }

      variantValuations.push({
        variantId: v._id ? String(v._id) : null,
        sku: String(v.sku || ""),
        attributes: Array.isArray(v.attributes) ? v.attributes : [],
        combinationKey: v.combinationKey || "",
        currentStock: vStock,
        sellingPrice: fromFils(vSellFils),
        compareAtPrice: vCompareAt,
        purchaseCost: fromFils(vCostFils),
        sellingSubtotal: fromFils(vSellSubFils),
        purchaseSubtotal: fromFils(vCostSubFils),
        warehouse: v.warehouse || productDoc?.warehouse || invDoc?.warehouse || "",
        isActive,
      });
    }
  } else {
    currentStock = Math.max(0, Number(invDoc?.currentStock ?? productDoc?.stock ?? 0) || 0);
    allocatedStock = currentStock;
    const sellPrice = Math.max(0, Number(invDoc?.price ?? productDoc?.originalPrice ?? productDoc?.price ?? 0) || 0);
    const costPrice = invCostFallback != null ? invCostFallback : 0;
    const sellFils = toFils(sellPrice);
    const costFils = toFils(costPrice);
    sellingValuationFils = sellFils * currentStock;
    purchaseCostValuationFils = costFils * currentStock;
    minSellingFils = sellFils;
    maxSellingFils = sellFils;
  }

  if (minSellingFils === Infinity) {
    minSellingFils = toFils(invUnitFallback);
    maxSellingFils = toFils(invUnitFallback);
  }

  const minSellingPrice = fromFils(minSellingFils);
  const maxSellingPrice = fromFils(maxSellingFils);
  const sellingValuation = fromFils(sellingValuationFils);
  const purchaseCostValuation = fromFils(purchaseCostValuationFils);
  const weightedAvgSellingPrice =
    currentStock > 0 ? fromFils(Math.round(sellingValuationFils / currentStock)) : minSellingPrice;
  const weightedAvgPurchaseCost =
    currentStock > 0 ? fromFils(Math.round(purchaseCostValuationFils / currentStock)) : (invCostFallback ?? 0);

  const priceDisplay =
    minSellingPrice === maxSellingPrice
      ? `AED ${minSellingPrice.toFixed(2)}`
      : `AED ${minSellingPrice.toFixed(2)} – AED ${maxSellingPrice.toFixed(2)}`;

  const totalPurchasedQuantity = Math.max(
    0,
    Number(invDoc?.purchasedStock || productDoc?.purchasedStock || currentStock || 0)
  );
  const receivedQuantity = Math.max(
    0,
    Number(invDoc?.receivedStock || currentStock || 0)
  );
  const soldQuantity = Math.max(
    0,
    Number(invDoc?.soldStock ?? productDoc?.soldCount ?? 0)
  );
  const returnedQuantity = Math.max(0, Number(invDoc?.returnedStock ?? 0));
  const damagedQuantity = Math.max(0, Number(invDoc?.damagedStock ?? 0));
  const physicalCeiling = invDoc ? Math.max(0, Number(invDoc.currentStock) || 0) : totalPurchasedQuantity;
  const remainingUnallocatedQuantity = Math.max(0, physicalCeiling - allocatedStock);

  // Compute total purchased valuation (if purchasedQty differs from currentStock due to sales)
  let totalPurchasedValueFils = purchaseCostValuationFils;
  if (totalPurchasedQuantity > 0 && currentStock > 0 && totalPurchasedQuantity !== currentStock) {
    const avgUnitFils = Math.round(purchaseCostValuationFils / currentStock);
    totalPurchasedValueFils = avgUnitFils * totalPurchasedQuantity;
  } else if (totalPurchasedQuantity > 0 && currentStock === 0 && weightedAvgPurchaseCost > 0) {
    totalPurchasedValueFils = toFils(weightedAvgPurchaseCost) * totalPurchasedQuantity;
  }

  return {
    hasVariants: variants.length > 0,
    variantCount: variants.length,
    totalPurchasedQuantity,
    receivedQuantity,
    currentAvailableStock: currentStock,
    allocatedStock,
    remainingUnallocatedQuantity,
    soldQuantity,
    returnedQuantity,
    damagedQuantity,
    minSellingPrice,
    maxSellingPrice,
    weightedAvgSellingPrice,
    weightedAvgPurchaseCost,
    priceDisplay,
    sellingValuation,
    purchaseCostValuation,
    totalPurchasedValue: fromFils(totalPurchasedValueFils),
    // `inventoryValuation` defaults to accurate variant-aggregated sellingValuation
    inventoryValuation: sellingValuation,
    variantValuations,
  };
};

/**
 * Batch-enrich an array of Product or Inventory items with authoritative VendorPayment totals.
 * Uses ONE single MongoDB query (eliminates N+1 queries) and ensures every screen
 * (Product Edit, Product Details, Inventory Edit, Inventory Details, Reports, Vendor Details)
 * displays the exact same verified paidAmount, pendingAmount, and paymentStatus.
 */
export const computeAuthoritativePaymentsMap = async (descriptors = []) => {
  if (!Array.isArray(descriptors) || descriptors.length === 0) {
    return new Map();
  }

  const allValidPayments = await VendorPayment.find({
    status: { $nin: ["Cancelled", "Reversed", "Failed"] },
    isReversal: { $ne: true },
  })
    .select("vendor product inventory purchase productName sku amount allocations status paymentDate")
    .lean();

  const validPayments = allValidPayments.filter(isValidPaymentTransaction);

  // Build quick lookup maps for each descriptor
  const paidFilsByKey = new Map();
  const txCountByKey = new Map();
  const metaList = descriptors.map((d) => {
    const key = String(d.key);
    paidFilsByKey.set(key, 0);
    txCountByKey.set(key, 0);
    const skuSet = new Set(
      (d.skus || [])
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
    );
    return {
      key,
      productId: getStrId(d.productId),
      inventoryId: getStrId(d.inventoryId),
      skus: skuSet,
      titleLower: String(d.title || "").trim().toLowerCase(),
      payableFils: toFils(d.payableAmount || 0),
    };
  });

  const matchMeta = ({ productId, inventoryId, sku, productName }) => {
    const pid = getStrId(productId);
    const iid = getStrId(inventoryId);
    const skuLower = String(sku || "").trim().toLowerCase();
    const nameLower = String(productName || "").trim().toLowerCase();
    return metaList.find((m) => {
      if (pid && (m.productId === pid || m.inventoryId === pid || m.key === pid)) return true;
      if (iid && (m.inventoryId === iid || m.key === iid)) return true;
      if (skuLower && m.skus.has(skuLower)) return true;
      if (nameLower && m.titleLower && m.titleLower === nameLower) return true;
      return false;
    });
  };

  for (const pm of validPayments) {
    const pmFils = toFils(pm.amount);
    if (Array.isArray(pm.allocations) && pm.allocations.length > 0) {
      let applied = 0;
      for (const alloc of pm.allocations) {
        const aFils = Math.min(toFils(alloc.amount), pmFils - applied);
        if (aFils <= 0) continue;
        const target = matchMeta({
          productId: alloc.productId,
          inventoryId: alloc.inventoryId,
          sku: alloc.sku,
          productName: alloc.productName,
        });
        if (target) {
          paidFilsByKey.set(target.key, (paidFilsByKey.get(target.key) || 0) + aFils);
          txCountByKey.set(target.key, (txCountByKey.get(target.key) || 0) + 1);
          applied += aFils;
        }
      }
    } else {
      const target = matchMeta({
        productId: pm.product,
        inventoryId: pm.inventory,
        sku: pm.sku,
        productName: pm.productName,
      });
      if (target) {
        paidFilsByKey.set(target.key, (paidFilsByKey.get(target.key) || 0) + pmFils);
        txCountByKey.set(target.key, (txCountByKey.get(target.key) || 0) + 1);
      }
    }
  }

  const result = new Map();
  for (const m of metaList) {
    const paidFils = paidFilsByKey.get(m.key) || 0;
    const paidAmount = fromFils(paidFils);
    const payableAmount = fromFils(m.payableFils);
    const pendingAmount = fromFils(Math.max(0, m.payableFils - paidFils));
    result.set(m.key, {
      paidAmount,
      pendingAmount,
      paymentStatus: derivePaymentStatus(payableAmount, paidAmount),
      paymentTransactionsCount: txCountByKey.get(m.key) || 0,
    });
  }

  return result;
};

/**
 * Aggregate global/filtered inventory valuation summary using exact integer fils.
 */
export const computeInventorySummary = (enrichedItems = []) => {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalSellingFils = 0;
  let totalPurchaseCostFils = 0;

  for (const it of enrichedItems) {
    const val = it.valuation || computeItemValuation(it, it.product);
    const stock = val.currentAvailableStock;
    const reorder = Number(it.reorderPoint ?? 10);
    totalUnits += stock;
    if (stock <= 0) outOfStockCount++;
    else if (stock <= reorder) lowStockCount++;
    totalSellingFils += toFils(val.sellingValuation);
    totalPurchaseCostFils += toFils(val.purchaseCostValuation);
  }

  return {
    totalItems: enrichedItems.length,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    totalSellingValuation: fromFils(totalSellingFils),
    totalPurchaseCostValuation: fromFils(totalPurchaseCostFils),
    totalInventoryValuation: fromFils(totalSellingFils),
  };
};

export default {
  computeItemValuation,
  computeAuthoritativePaymentsMap,
  computeInventorySummary,
};
