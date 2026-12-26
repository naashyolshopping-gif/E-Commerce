import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Warehouse from "../models/Warehouse.js";
import Faq from "../models/Faq.js";
import Vendor from "../models/Vendor.js";
import VendorPayment from "../models/VendorPayment.js";
import VendorPurchaseHistory from "../models/VendorPurchaseHistory.js";
import cacheService from "../services/cacheService.js";
import { adjustInventoryStockService, buildMovementEntry } from "../services/stockService.js";
import { roundMoney } from "../services/vendorFinancialService.js";
import {
  computeItemValuation,
  computeAuthoritativePaymentsMap,
  computeInventorySummary,
} from "../services/valuationService.js";
import {
  notifyInventoryUpdated,
  notifyProductUpdated,
  notifyProductDeleted,
  notifyVendorPurchaseCreated,
  notifyVendorPurchaseUpdated,
} from "../services/realtimeService.js";
import { buildProductDraftSnapshot } from "../utils/productDraftSnapshot.js";

const escapeRegex = (s) => (s ? String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "");

// Helper to determine status from stock
export const calculateStatus = (stock, reorderPoint = 10) => {
  if (stock <= 0) return "out_of_stock";
  if (stock <= reorderPoint) return "low_stock";
  return "in_stock";
};

const PRODUCT_SYNC_POPULATE = {
  path: "product",
  select:
    "title brand vendor category subCategory warehouse price originalPrice offerPrice purchasePrice deliveryCharge description specifications faqs images isActive variants attributes paidAmount purchasedStock stock",
  populate: { path: "category", select: "name code" },
};

const cleanImageUrls = (arr) =>
  (Array.isArray(arr) ? arr : []).filter(
    (img) => typeof img === "string" && img.trim() && !img.includes("placehold.co")
  );

// Ensure linked inventory items present the exact same shared edit fields as their linked Product
const applyLinkedProductOverlay = (invObj) => {
  const p = invObj?.product;
  if (!p || typeof p !== "object") return invObj;

  if (p.title) invObj.title = p.title;
  if (p.brand) invObj.brand = p.brand;
  if (p.vendor) invObj.vendor = p.vendor;

  if (p.category && typeof p.category === "object") {
    invObj.category = p.category;
    if (p.category.name) invObj.categoryName = p.category.name;
    if (p.category.code !== undefined) invObj.categoryCode = p.category.code || "";
  } else if (p.category) {
    invObj.category = p.category;
  }

  if (p.subCategory !== undefined) {
    invObj.subCategory = p.subCategory || "";
  }

  if (p.warehouse && String(p.warehouse).trim()) {
    invObj.warehouse = p.warehouse;
  }

  if (p.deliveryCharge !== undefined && p.deliveryCharge !== null) {
    invObj.deliveryCharge = Number(p.deliveryCharge) || 0;
  }

  if (p.description !== undefined) {
    invObj.description = p.description ?? "";
  }

  if (Array.isArray(p.specifications)) {
    invObj.specifications = p.specifications;
  }

  if (Array.isArray(p.faqs)) {
    invObj.faqs = p.faqs;
  }

  const prodImgs = cleanImageUrls(p.images);
  const invImgs = cleanImageUrls(invObj.images);
  invObj.images = prodImgs.length > 0 ? prodImgs : invImgs;

  const activeFirstVar =
    (Array.isArray(p.variants) && (p.variants.find((v) => v.isActive !== false) || p.variants[0])) || null;
  if (activeFirstVar && activeFirstVar.sellingPrice !== undefined && activeFirstVar.sellingPrice !== null) {
    invObj.price = Number(activeFirstVar.sellingPrice) || 0;
  }

  invObj.isActive = p.isActive !== false;
  return invObj;
};

// Helper to sync product/inventory FAQs to the CMS FAQ collection
// NOTE: Product FAQs must strictly stay on the individual product and NOT appear on CMS FAQ page
export const syncFaqsToCms = async (faqs, category = "Products") => {
  return;
};

// Helper to auto-heal inventory items whose linked product no longer exists in Product collection
// Throttled to at most once every 60s so normal GET /api/inventory stays fast
let lastOrphanSyncAt = 0;
export const syncOrphanedInventoryItems = async (force = false) => {
  try {
    const now = Date.now();
    if (!force && now - lastOrphanSyncAt < 60000) return;
    lastOrphanSyncAt = now;

    const [markedItems, allProducts] = await Promise.all([
      Inventory.find({ isAddedToProducts: true }).select("_id product sku").lean(),
      Product.find().select("_id variants.sku inventory").lean(),
    ]);
    if (!markedItems.length) return;

    const existingProductIds = new Set(allProducts.map((p) => p._id.toString()));
    const linkedInventoryIds = new Set(allProducts.map((p) => p.inventory?.toString()).filter(Boolean));
    const existingSkus = new Set(
      allProducts.flatMap((p) => (p.variants || []).map((v) => v.sku).filter(Boolean))
    );

    const itemsToReset = markedItems.filter((item) => {
      const hasValidProduct = item.product && existingProductIds.has(item.product.toString());
      const isLinkedByProduct = linkedInventoryIds.has(item._id.toString());
      const hasValidSku = item.sku && existingSkus.has(item.sku);
      return !hasValidProduct && !isLinkedByProduct && !hasValidSku;
    });

    if (itemsToReset.length > 0) {
      await Inventory.updateMany(
        { _id: { $in: itemsToReset.map((i) => i._id) } },
        { isAddedToProducts: false, product: null }
      );
    }
  } catch (err) {
    console.error("Error auto-syncing orphaned inventory items:", err);
  }
};

// @desc    Get all inventory items (with auto-sync from Product collection if empty)
// @route   GET /api/inventory
export const getInventory = asyncHandler(async (req, res) => {
  try {
    const cacheKey = req.originalUrl || JSON.stringify(req.query || {});
    const cached = await cacheService.getAsync("inventory_list", cacheKey);
    if (cached.hit) {
      res.setHeader("X-Cache", `HIT-${cached.layer.toUpperCase()}`);
      return res.status(200).json(cached.value);
    }

    let count = await Inventory.countDocuments();

    // Auto-seed / sync from existing products if Inventory collection is brand new
    if (count === 0) {
      const existingProducts = await Product.find().populate("category", "name");
      if (existingProducts.length > 0) {
        const seedItems = existingProducts.map((p, i) => {
          const variant = p.variants?.[0] || {};
          const stock = variant.currentStock ?? 10;
          const reorder = 10;
          return {
            title: p.title || p.name || `Inventory Item ${i + 1}`,
            sku: variant.sku || `INV-${p._id.toString().slice(-6).toUpperCase()}-${i + 1}`,
            brand: p.brand || "Generic",
            category: p.category?._id || p.category || null,
            categoryName: p.category?.name || "General",
            subCategory: p.subCategory || "",
            warehouse: p.warehouse || "Central Hub - Mumbai",
            currentStock: stock,
            reorderPoint: reorder,
            maxCapacity: 100,
            price: variant.sellingPrice || p.price || 0,
            paidAmount: p.paidAmount || 0,
            deliveryCharge: p.deliveryCharge || 0,
            description: p.description || "",
            specifications: p.specifications || [],
            images: p.images || [],
            status: calculateStatus(stock, reorder),
            isAddedToProducts: true,
            product: p._id,
            movements: [
              {
                type: "in",
                units: stock,
                reason: "Initial catalog import",
                by: "System Admin",
                date: p.createdAt || new Date(),
              },
            ],
          };
        });

        try {
          await Inventory.insertMany(seedItems, { ordered: false });
        } catch (insertErr) {
          console.warn("Some duplicate SKUs skipped during inventory auto-seed:", insertErr.message);
        }
      }
    }

    const { search, warehouse, status, category, availableOnly } = req.query;
    const filter = { deletedFromInventory: { $ne: true } };

    // Auto-heal any orphaned inventory items if querying available items or all items
    await syncOrphanedInventoryItems();

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { sku: { $regex: search, $options: "i" } },
        { brand: { $regex: search, $options: "i" } },
      ];
    }

    if (warehouse && warehouse !== "All Warehouses") {
      filter.warehouse = warehouse;
    }

    if (status && status !== "All Status") {
      const mappedStatus =
        status === "In Stock" ? "in_stock" :
          status === "Low Stock" ? "low_stock" :
            status === "Out of Stock" ? "out_of_stock" : status.toLowerCase();
      filter.status = mappedStatus;
    }

    if (category && category !== "All Categories") {
      filter.categoryName = category;
    }

    if (availableOnly === "true") {
      filter.isAddedToProducts = { $ne: true };
    }

    const inventory = await Inventory.find(filter)
      .populate("category", "name code")
      .populate(PRODUCT_SYNC_POPULATE)
      .sort({ createdAt: -1 })
      .lean();

    // Live sync inventory stock from product variants if linked, then enrich with centralized valuation & authoritative payment ledger
    const descriptors = [];
    const preparedItems = inventory.map((inv) => {
      const invObj = inv.toObject ? inv.toObject() : { ...inv };
      const valuation = computeItemValuation(invObj, invObj.product);
      applyLinkedProductOverlay(invObj);

      if (invObj.product && Array.isArray(invObj.product.variants) && invObj.product.variants.length > 0) {
        const liveTotalStock = valuation.currentAvailableStock;
        if (invObj.currentStock !== liveTotalStock) {
          invObj.currentStock = liveTotalStock;
          invObj.status = calculateStatus(liveTotalStock, invObj.reorderPoint);
          Inventory.updateOne(
            { _id: invObj._id },
            { $set: { currentStock: liveTotalStock, status: invObj.status } }
          ).catch((e) => console.error("Error background syncing inventory stock:", e));
        }
      }

      const skus = [
        invObj.sku,
        ...((invObj.product?.variants || []).map((v) => v.sku).filter(Boolean)),
      ].filter(Boolean);

      descriptors.push({
        key: String(invObj._id),
        productId: invObj.product?._id || invObj.product || null,
        inventoryId: invObj._id,
        skus,
        title: invObj.title,
        payableAmount: valuation.totalPurchasedValue,
      });

      return { invObj, valuation };
    });

    const paymentsMap = await computeAuthoritativePaymentsMap(descriptors);

    const enrichedInventory = preparedItems.map(({ invObj, valuation }) => {
      const payInfo = paymentsMap.get(String(invObj._id)) || {
        paidAmount: 0,
        pendingAmount: valuation.totalPurchasedValue,
        paymentStatus: "Unpaid",
        paymentTransactionsCount: 0,
      };
      return {
        ...invObj,
        legacyPaidAmount: Number(invObj.paidAmount || 0),
        paidAmount: payInfo.paidAmount,
        pendingAmount: payInfo.pendingAmount,
        paymentStatus: payInfo.paymentStatus,
        paymentTransactionsCount: payInfo.paymentTransactionsCount,
        valuation,
        sellingValuation: valuation.sellingValuation,
        purchaseCostValuation: valuation.purchaseCostValuation,
        inventoryValuation: valuation.inventoryValuation,
        priceDisplay: valuation.priceDisplay,
        weightedAvgSellingPrice: valuation.weightedAvgSellingPrice,
        variantValuations: valuation.variantValuations,
      };
    });

    const summary = computeInventorySummary(enrichedInventory);

    const payload = {
      success: true,
      count: enrichedInventory.length,
      summary,
      inventory: enrichedInventory,
      items: enrichedInventory,
      data: enrichedInventory,
    };
    await cacheService.setAsync("inventory_list", cacheKey, payload, 30000);
    res.setHeader("X-Cache", "MISS");
    res.status(200).json(payload);
  } catch (error) {
    console.error("Get inventory error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get inventory items available to be added to Products catalog
// @route   GET /api/inventory/available
export const getAvailableInventory = asyncHandler(async (req, res) => {
  try {
    // Auto-heal any orphaned inventory items before retrieving available items
    await syncOrphanedInventoryItems();

    // Return active inventory items that have not yet been added to store products
    const available = await Inventory.find({
      isAddedToProducts: { $ne: true },
      deletedFromInventory: { $ne: true },
    })
      .populate("category", "name")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: available.length,
      available,
      inventory: available,
      items: available,
      data: available,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Create new item in inventory ("Add Product to Inventory" step)
// @route   POST /api/inventory
export const createInventoryItem = asyncHandler(async (req, res) => {
  try {
    const {
      title,
      name,
      sku,
      brand,
      vendor,
      category,
      categoryName,
      subCategory,
      warehouse,
      currentStock,
      stock,
      reorderPoint,
      maxCapacity,
      maxStock,
      price,
      paidAmount,
      deliveryCharge,
      description,
      specifications,
      faqs,
      images,
      attributes,
      variants,
    } = req.body;

    const itemTitle = (title || name || "").trim();
    if (!itemTitle) {
      return res.status(400).json({ success: false, message: "Product title is required in inventory" });
    }

    // Auto-generate unique SKU if none provided
    const itemSku = (sku || `SKU-INV-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`).trim();

    // Check SKU collision
    const existing = await Inventory.findOne({ sku: itemSku });
    if (existing) {
      return res.status(400).json({ success: false, message: `SKU "${itemSku}" already exists in inventory` });
    }

    const purchasedQty = Math.max(0, Number(req.body.purchasedQuantity ?? req.body.purchasedStock ?? currentStock ?? stock ?? 0) || 0);
    const receivedQty =
      req.body.receivedQuantity !== undefined && req.body.receivedQuantity !== null && req.body.receivedQuantity !== ""
        ? Math.max(0, Math.min(purchasedQty || Number(req.body.receivedQuantity), Number(req.body.receivedQuantity) || 0))
        : (req.body.purchaseStatus === "ordered" ? 0 : purchasedQty);
    const stockQty = receivedQty;
    const reorder = Number(reorderPoint ?? 10);
    const max = Number(maxCapacity ?? maxStock ?? 100);

    // Resolve Category Name & Codes
    let resolvedCategoryName = categoryName || "General";
    let resolvedCategoryCode = req.body.categoryCode || "";
    let resolvedSubCategoryCode = req.body.subCategoryCode || "";
    if (category) {
      const catObj = await Category.findById(category);
      if (catObj) {
        resolvedCategoryName = catObj.name;
        if (!resolvedCategoryCode) resolvedCategoryCode = catObj.code || "";
        if (subCategory) {
          const subObj = catObj.subCategories?.find(
            (sc) => (sc.name || "").toLowerCase() === subCategory.toLowerCase() || (sc.slug || "").toLowerCase() === subCategory.toLowerCase()
          );
          if (subObj && !resolvedSubCategoryCode) resolvedSubCategoryCode = subObj.code || "";
        }
      }
    }

    // Resolve vendor if vendor name or ID is passed in brand or vendor
    let resolvedVendorId = null;
    let resolvedBrand = (brand || "").trim();
    const vendorInput = (vendor || brand || "").toString().trim();
    if (vendorInput) {
      if (mongoose.Types.ObjectId.isValid(vendorInput)) {
        resolvedVendorId = new mongoose.Types.ObjectId(vendorInput);
        try {
          const VendorModel = (await import("../models/Vendor.js")).default;
          const foundVendor = await VendorModel.findById(resolvedVendorId);
          if (foundVendor && !resolvedBrand) {
            resolvedBrand = foundVendor.storeName || foundVendor.name || "Generic";
          }
        } catch (_) { }
      } else {
        const VendorModel = (await import("../models/Vendor.js")).default;
        const foundVendor = await VendorModel.findOne({
          $or: [
            { storeName: { $regex: new RegExp(`^${escapeRegex(vendorInput)}$`, "i") } },
            { name: { $regex: new RegExp(`^${escapeRegex(vendorInput)}$`, "i") } }
          ]
        });
        if (foundVendor) {
          resolvedVendorId = foundVendor._id;
          if (!resolvedBrand) resolvedBrand = foundVendor.storeName || foundVendor.name || vendorInput;
        }
      }
    }

    // Separate vendor purchase price from selling price:
    // - Explicit purchaseCost/purchasePrice is always honored.
    // - Vendor-page purchases (source === "vendor_purchase") treat submitted price as vendor purchaseCost.
    // - Inventory-page creations without explicit purchaseCost default purchaseCost to 0 (NEVER copy selling price!).
    const rawPurchaseCost =
      req.body.purchaseCost !== undefined && req.body.purchaseCost !== "" && req.body.purchaseCost !== null
        ? Number(req.body.purchaseCost)
        : req.body.purchasePrice !== undefined && req.body.purchasePrice !== "" && req.body.purchasePrice !== null
          ? Number(req.body.purchasePrice)
          : req.body.source === "vendor_purchase"
            ? Number(price || 0)
            : 0;
    const basePurchaseCost = Number.isFinite(rawPurchaseCost) && rawPurchaseCost >= 0 ? rawPurchaseCost : 0;

    // Normalize optional vendor-configured variants (with per-variant Vendor Purchase Price, Stock, Images)
    const rawVariantsArr = Array.isArray(variants) ? variants : [];
    const cleanInventoryVariants = rawVariantsArr.map((v, idx) => {
      const vAttrs = Array.isArray(v.attributes)
        ? v.attributes
          .map((a) => ({ name: String(a?.name || "").trim(), value: String(a?.value || "").trim() }))
          .filter((a) => a.name && a.value)
        : [];
      const combKey =
        (v.combinationKey || "").trim() ||
        vAttrs
          .map((a) => `${a.name.toLowerCase()}:${a.value.toLowerCase()}`)
          .sort()
          .join("|");
      const vImgs = cleanImageUrls(Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []));
      const rawVCost =
        v.currentVendorPrice !== undefined && v.currentVendorPrice !== "" && v.currentVendorPrice !== null
          ? Number(v.currentVendorPrice)
          : v.vendorPurchasePrice !== undefined && v.vendorPurchasePrice !== "" && v.vendorPurchasePrice !== null
            ? Number(v.vendorPurchasePrice)
            : basePurchaseCost;
      const vCost = Number.isFinite(rawVCost) && rawVCost >= 0 ? roundMoney(rawVCost) : basePurchaseCost;
      const vStock = Math.max(0, Number(v.currentStock ?? v.stock ?? 0) || 0);
      return {
        sku: String(v.sku || `${itemSku}-V${idx + 1}`).trim(),
        attributes: vAttrs,
        combinationKey: combKey,
        currentVendorPrice: vCost,
        currentStock: vStock,
        image: vImgs[0] || "",
        images: vImgs,
        warehouse: String(v.warehouse || warehouse || "Central Hub - Mumbai").trim(),
        isActive: v.isActive !== false,
      };
    });

    const activeCleanVariants = cleanInventoryVariants.filter((v) => v.isActive !== false);
    const variantStockSum = activeCleanVariants.reduce((sum, v) => sum + v.currentStock, 0);
    const effectivePurchasedQty = cleanInventoryVariants.length > 0 && variantStockSum > 0 ? variantStockSum : purchasedQty;
    const effectiveReceivedQty =
      req.body.purchaseStatus === "ordered"
        ? 0
        : (cleanInventoryVariants.length > 0 && variantStockSum > 0 ? variantStockSum : receivedQty);
    const effectiveStockQty = effectiveReceivedQty;

    const activeVariantCosts = activeCleanVariants
      .map((v) => v.currentVendorPrice)
      .filter((n) => Number.isFinite(n) && n >= 0);
    const resolvedPurchaseCost =
      activeVariantCosts.length > 0 ? Math.min(...activeVariantCosts) : basePurchaseCost;

    const resolvedSellingPrice =
      req.body.source === "vendor_purchase"
        ? (req.body.sellingPrice !== undefined && req.body.sellingPrice !== "" && req.body.sellingPrice !== null
          ? Math.max(0, Number(req.body.sellingPrice) || 0)
          : 0)
        : Math.max(0, Number(price) || 0);

    const cleanedStandardImages = cleanImageUrls(Array.isArray(images) ? images : []);
    const finalInventoryImages =
      cleanedStandardImages.length > 0
        ? cleanedStandardImages
        : Array.from(new Set(cleanInventoryVariants.flatMap((v) => v.images || []).filter(Boolean))).slice(0, 1);

    const newItem = await Inventory.create({
      title: itemTitle,
      sku: itemSku,
      brand: resolvedBrand || brand || vendor || "Generic",
      vendor: resolvedVendorId,
      category: category || null,
      categoryName: resolvedCategoryName,
      categoryCode: resolvedCategoryCode,
      subCategory: subCategory || "",
      subCategoryCode: resolvedSubCategoryCode,
      warehouse: warehouse || "Central Hub - Mumbai",
      currentStock: effectiveStockQty,
      purchasedStock: effectivePurchasedQty,
      receivedStock: effectiveReceivedQty,
      reorderPoint: reorder,
      maxCapacity: Math.max(max, effectiveStockQty),
      price: resolvedSellingPrice,
      purchaseCost: resolvedPurchaseCost,
      paidAmount: Number(paidAmount) || 0,
      deliveryCharge: Number(deliveryCharge) || 0,
      description: description || "",
      specifications: Array.isArray(specifications) ? specifications : [],
      faqs: Array.isArray(faqs) ? faqs : [],
      images: finalInventoryImages,
      attributes: Array.isArray(attributes) ? attributes : [],
      variants: cleanInventoryVariants,
      status: calculateStatus(effectiveStockQty, reorder),
      isAddedToProducts: false,
      product: null,
      movements: effectiveStockQty > 0
        ? [
          buildMovementEntry({
            type: "in",
            movementCategory: req.body.source === "vendor_purchase" ? "purchase_received" : "manual_adjustment",
            units: effectiveStockQty,
            previousQuantity: 0,
            newQuantity: effectiveStockQty,
            sku: itemSku,
            warehouse: warehouse || "Central Hub - Mumbai",
            reason: req.body.reason || (resolvedVendorId ? "Supplier shipment from vendor" : "Initial warehouse intake"),
            notes: (req.body.notes || "").trim(),
            paymentAmount: Math.max(0, roundMoney(req.body.initialPaidAmount ?? paidAmount ?? 0)),
            paymentMethod: req.body.paymentMethod || "",
            adminUserId: req.user?._id || null,
            by: req.user?.name || "Admin User",
          }),
        ]
        : [],
    });

    // Record immutable VendorPurchaseHistory whenever a product with a vendor is created (from Vendor page OR Inventory page)
    let purchaseHistoryDoc = null;
    if (resolvedVendorId && effectivePurchasedQty > 0) {
      try {
        const savedInvVariants = Array.isArray(newItem.variants) ? newItem.variants : [];
        const variantLineItems = savedInvVariants
          .filter((v) => v.isActive !== false && Number(v.currentStock || 0) > 0)
          .map((v) => {
            const vQty = Number(v.currentStock || 0);
            const vUnitCost = roundMoney(v.currentVendorPrice || 0);
            return {
              variantId: v._id || null,
              sku: v.sku || "",
              attributes: Array.isArray(v.attributes) ? v.attributes : [],
              purchasedQuantity: vQty,
              receivedQuantity: req.body.purchaseStatus === "ordered" ? 0 : vQty,
              unitCost: vUnitCost,
              subtotal: roundMoney(vQty * vUnitCost),
            };
          });
        const totalPurchaseCost =
          variantLineItems.length > 0
            ? roundMoney(variantLineItems.reduce((sum, li) => sum + li.subtotal, 0))
            : roundMoney(effectivePurchasedQty * roundMoney(resolvedPurchaseCost));
        const unitPrice =
          effectivePurchasedQty > 0
            ? roundMoney(totalPurchaseCost / effectivePurchasedQty)
            : roundMoney(resolvedPurchaseCost);
        const initialPaid = Math.max(0, roundMoney(req.body.initialPaidAmount ?? paidAmount ?? 0));
        const purchaseStatus =
          effectiveReceivedQty <= 0
            ? "ordered"
            : effectiveReceivedQty < effectivePurchasedQty
              ? "partially_received"
              : "received";
        const historySource =
          req.body.source === "vendor_purchase" ? "vendor_purchase" : "inventory_create";
        purchaseHistoryDoc = await VendorPurchaseHistory.create({
          vendor: resolvedVendorId,
          vendorName: resolvedBrand || brand || "Vendor",
          inventory: newItem._id,
          product: null,
          productName: itemTitle,
          sku: itemSku,
          parentSku: itemSku,
          warehouse: newItem.warehouse,
          quantity: effectivePurchasedQty,
          purchasedQuantity: effectivePurchasedQty,
          receivedQuantity: effectiveReceivedQty,
          lineItems: variantLineItems,
          receipts:
            effectiveReceivedQty > 0
              ? [
                {
                  quantity: effectiveReceivedQty,
                  warehouse: newItem.warehouse,
                  receivedAt: new Date(),
                  receivedBy: req.user?.name || "Admin User",
                  adminUserId: req.user?._id || null,
                  notes: (req.body.notes || "").trim(),
                },
              ]
              : [],
          unitPrice,
          totalCost: totalPurchaseCost,
          currency: "AED",
          paymentAmount: initialPaid,
          paymentMethod: req.body.paymentMethod || "Bank Transfer",
          purchaseStatus,
          source: historySource,
          reason:
            req.body.reason ||
            (historySource === "vendor_purchase" ? "Vendor product purchase" : "Initial inventory intake"),
          notes: (req.body.notes || "").trim(),
          recordedBy: req.user?.name || "Admin User",
          adminUserId: req.user?._id || null,
          purchaseDate: new Date(),
        });
        cacheService.invalidateVendor(resolvedVendorId);
        notifyVendorPurchaseCreated(resolvedVendorId, purchaseHistoryDoc);
      } catch (phErr) {
        console.error("Failed to record vendor purchase history on create:", phErr);
      }
    }
    cacheService.invalidateInventory(newItem._id);

    // Notify realtime listeners
    try {
      notifyInventoryUpdated({ action: "create", item: newItem });
    } catch (_) { }

    // Update Warehouse currentOccupancy if warehouse is provided
    if (newItem.warehouse && stockQty > 0) {
      try {
        await Warehouse.findOneAndUpdate(
          { $or: [{ name: newItem.warehouse }, { code: newItem.warehouse }] },
          { $inc: { currentOccupancy: stockQty } }
        );
      } catch (whErr) {
        console.error("Failed to increment warehouse occupancy:", whErr);
      }
    }

    // Sync FAQs to CMS FAQ collection if provided
    if (Array.isArray(newItem.faqs) && newItem.faqs.length > 0) {
      try {
        await syncFaqsToCms(newItem.faqs, "Products");
      } catch (faqErr) {
        console.error("Failed to sync FAQs to CMS:", faqErr);
      }
    }

    res.status(201).json({
      success: true,
      message: "Product added to inventory successfully!",
      item: newItem,
      purchaseHistory: purchaseHistoryDoc,
    });
  } catch (error) {
    console.error("Create inventory error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Adjust inventory stock level (In / Out)
// @route   PUT/POST /api/inventory/:id/adjust
export const adjustStock = asyncHandler(async (req, res) => {
  try {
    const idempotencyKey = String(
      req.body.idempotencyKey || req.headers["x-idempotency-key"] || ""
    ).trim();

    const result = await adjustInventoryStockService({
      inventoryId: req.params.id,
      type: req.body.type,
      units: req.body.units,
      reason: req.body.reason,
      notes: req.body.notes,
      paymentAmount: req.body.paymentAmount,
      paymentMethod: req.body.paymentMethod,
      targetWarehouse: req.body.targetWarehouse,
      variantId: req.body.variantId || null,
      variantSku: req.body.variantSku || "",
      variantAllocations: Array.isArray(req.body.variantAllocations) ? req.body.variantAllocations : null,
      idempotencyKey,
      by: req.body.by || req.user?.name || "Admin User",
      adminUserId: req.user?._id || null,
    });

    res.status(200).json({
      success: true,
      duplicate: result.duplicate,
      message: result.duplicate
        ? "Duplicate stock adjustment ignored; returning current inventory state."
        : "Stock adjusted successfully",
      item: result.item,
      movement: result.movement,
      purchaseHistory: result.purchaseHistory,
      payment: result.payment,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
});

// @desc    Get single inventory item
// @route   GET /api/inventory/:id
export const getInventoryItem = asyncHandler(async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id)
      .populate("category", "name code")
      .populate(PRODUCT_SYNC_POPULATE);
    if (!item) {
      return res.status(404).json({ success: false, message: "Inventory item not found" });
    }
    const invObj = item.toObject ? item.toObject() : { ...item };
    const valuation = computeItemValuation(invObj, invObj.product);
    applyLinkedProductOverlay(invObj);
    const skus = [invObj.sku, ...((invObj.product?.variants || []).map((v) => v.sku).filter(Boolean))].filter(Boolean);
    const payMap = await computeAuthoritativePaymentsMap([
      {
        key: String(invObj._id),
        productId: invObj.product?._id || invObj.product || null,
        inventoryId: invObj._id,
        skus,
        title: invObj.title,
        payableAmount: valuation.totalPurchasedValue,
      },
    ]);
    const payInfo = payMap.get(String(invObj._id)) || {
      paidAmount: 0,
      pendingAmount: valuation.totalPurchasedValue,
      paymentStatus: "Unpaid",
      paymentTransactionsCount: 0,
    };

    res.status(200).json({
      success: true,
      item: {
        ...invObj,
        legacyPaidAmount: Number(invObj.paidAmount || 0),
        paidAmount: payInfo.paidAmount,
        pendingAmount: payInfo.pendingAmount,
        paymentStatus: payInfo.paymentStatus,
        paymentTransactionsCount: payInfo.paymentTransactionsCount,
        valuation,
        sellingValuation: valuation.sellingValuation,
        purchaseCostValuation: valuation.purchaseCostValuation,
        inventoryValuation: valuation.inventoryValuation,
        priceDisplay: valuation.priceDisplay,
        weightedAvgSellingPrice: valuation.weightedAvgSellingPrice,
        variantValuations: valuation.variantValuations,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Update inventory item details
// @route   PUT /api/inventory/:id
export const updateInventoryItem = asyncHandler(async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: "Inventory item not found" });
    }

    const previousTitle = item.title;
    const previousWarehouse = item.warehouse;
    const previousVendor = item.vendor;

    // Note: `currentStock` and `paidAmount` are intentionally excluded — stock changes only via Adjust, payments only via VendorPayment ledger.
    const allowed = [
      "title", "brand", "warehouse", "categoryName", "categoryCode", "subCategory", "subCategoryCode",
      "price", "purchaseCost", "deliveryCharge", "description", "specifications",
      "faqs", "images", "reorderPoint", "maxCapacity"
    ];

    allowed.forEach((field) => {
      if (req.body[field] !== undefined) {
        item[field] = req.body[field];
      }
    });

    // Support purchasePrice alias for vendor purchase cost (kept strictly separate from selling price)
    const rawPurchaseCostEdit =
      req.body.purchaseCost !== undefined && req.body.purchaseCost !== "" && req.body.purchaseCost !== null
        ? Number(req.body.purchaseCost)
        : req.body.purchasePrice !== undefined && req.body.purchasePrice !== "" && req.body.purchasePrice !== null
          ? Number(req.body.purchasePrice)
          : undefined;
    if (rawPurchaseCostEdit !== undefined && Number.isFinite(rawPurchaseCostEdit) && rawPurchaseCostEdit >= 0) {
      item.purchaseCost = rawPurchaseCostEdit;
    }

    if (req.body.images !== undefined) {
      item.images = cleanImageUrls(req.body.images);
    }

    // Resolve Category ObjectId + Name + Codes cleanly (supports ID or category name string)
    if (req.body.category !== undefined || req.body.categoryName !== undefined || req.body.subCategory !== undefined) {
      let resolvedCatObj = null;
      const rawCat = req.body.category ?? req.body.categoryName;
      if (rawCat) {
        if (mongoose.Types.ObjectId.isValid(rawCat)) {
          resolvedCatObj = await Category.findById(rawCat);
        } else {
          const cleanCat = String(rawCat).trim();
          resolvedCatObj = await Category.findOne({
            $or: [
              { name: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
              { slug: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
            ],
          });
        }
      } else if (item.category) {
        resolvedCatObj = await Category.findById(item.category);
      }

      if (resolvedCatObj) {
        item.category = resolvedCatObj._id;
        item.categoryName = resolvedCatObj.name;
        item.categoryCode = resolvedCatObj.code || "";
        const subName = String(item.subCategory || "").trim();
        if (subName) {
          const matchedSub = resolvedCatObj.subCategories?.find(
            (sc) =>
              (sc.name || "").toLowerCase() === subName.toLowerCase() ||
              (sc.slug || "").toLowerCase() === subName.toLowerCase()
          );
          item.subCategoryCode = matchedSub?.code || "";
        } else {
          item.subCategoryCode = "";
        }
      }
    }

    // Keep item.vendor ObjectId synced when brand/vendor is edited
    if (req.body.brand !== undefined || req.body.vendor !== undefined) {
      const vendorLookup = (req.body.vendor || req.body.brand || "").toString().trim();
      if (vendorLookup) {
        if (mongoose.Types.ObjectId.isValid(vendorLookup)) {
          item.vendor = new mongoose.Types.ObjectId(vendorLookup);
          const matchedVendor = await Vendor.findById(item.vendor).select("storeName name");
          if (matchedVendor && !req.body.brand) {
            item.brand = matchedVendor.storeName || matchedVendor.name || item.brand;
          }
        } else {
          const matchedVendor = await Vendor.findOne({
            $or: [
              { storeName: { $regex: new RegExp(`^${escapeRegex(vendorLookup)}$`, "i") } },
              { name: { $regex: new RegExp(`^${escapeRegex(vendorLookup)}$`, "i") } },
            ],
          });
          if (matchedVendor) {
            item.vendor = matchedVendor._id;
            item.brand = matchedVendor.storeName || matchedVendor.name || vendorLookup;
          }
        }
      }
    }

    if (req.body.faqs !== undefined && Array.isArray(req.body.faqs)) {
      item.faqs = req.body.faqs
        .map(f => ({ question: (f?.question || "").trim(), answer: (f?.answer || "").trim() }))
        .filter(f => f.question || f.answer);
      item.markModified("faqs");
      try {
        await syncFaqsToCms(item.faqs, "Products");
      } catch (faqErr) {
        console.error("Failed to sync updated FAQs to CMS:", faqErr);
      }
    }

    if (req.body.isAddedToProducts !== undefined) {
      item.isAddedToProducts = Boolean(req.body.isAddedToProducts);
      if (!item.isAddedToProducts) {
        item.product = null;
      }
    }

    // Stock quantity can ONLY be modified through the Adjust Stock endpoint (never via Edit)
    item.status = calculateStatus(item.currentStock, item.reorderPoint);

    await item.save();

    // Update warehouse occupancies if warehouse moved
    if (
      req.body.warehouse &&
      previousWarehouse &&
      item.warehouse !== previousWarehouse &&
      Number(item.currentStock) > 0
    ) {
      try {
        await Warehouse.findOneAndUpdate(
          { $or: [{ name: previousWarehouse }, { code: previousWarehouse }] },
          { $inc: { currentOccupancy: -Number(item.currentStock) } }
        );
        await Warehouse.findOneAndUpdate(
          { $or: [{ name: item.warehouse }, { code: item.warehouse }] },
          { $inc: { currentOccupancy: Number(item.currentStock) } }
        );
      } catch (whErr) {
        console.error("Failed to sync warehouse occupancy on inventory edit:", whErr);
      }
    }

    // Sync ALL shared Inventory Edit fields bidirectionally to linked Product(s)
    const productOrConditions = [
      ...(item.product ? [{ _id: item.product }] : []),
      { inventory: item._id },
      ...(item.sku ? [{ "variants.sku": item.sku }] : []),
      ...(previousTitle
        ? [{ title: { $regex: new RegExp(`^${escapeRegex(previousTitle.trim())}$`, "i") } }]
        : []),
      ...(item.title && item.title !== previousTitle
        ? [{ title: { $regex: new RegExp(`^${escapeRegex(item.title.trim())}$`, "i") } }]
        : []),
    ];

    const matchedProducts = await Product.find({ $or: productOrConditions });
    if (matchedProducts.length > 0) {
      const normalizedStatusInput = String(req.body.status || "").trim().toLowerCase();
      for (const prod of matchedProducts) {
        let prodChanged = false;
        if (req.body.title !== undefined && prod.title !== item.title) {
          prod.title = item.title;
          prodChanged = true;
        }
        if (req.body.brand !== undefined || req.body.vendor !== undefined) {
          prod.brand = item.brand;
          if (item.vendor) {
            prod.vendor = item.vendor;
            if (Array.isArray(prod.variants)) {
              prod.variants.forEach((v) => {
                v.currentVendor = item.vendor;
              });
              prod.markModified("variants");
            }
          }
          prodChanged = true;
        }
        if (item.category && (req.body.category !== undefined || req.body.categoryName !== undefined)) {
          prod.category = item.category;
          prodChanged = true;
        }
        if (req.body.subCategory !== undefined) {
          prod.subCategory = item.subCategory || "";
          prodChanged = true;
        }
        if (req.body.warehouse !== undefined && item.warehouse) {
          prod.warehouse = item.warehouse;
          if (Array.isArray(prod.variants)) {
            prod.variants.forEach((v) => {
              v.warehouse = item.warehouse;
            });
            prod.markModified("variants");
          }
          prodChanged = true;
        }
        if (req.body.deliveryCharge !== undefined) {
          prod.deliveryCharge = Number(item.deliveryCharge) || 0;
          prodChanged = true;
        }
        if (req.body.description !== undefined) {
          prod.description = item.description ?? "";
          prodChanged = true;
        }
        if (req.body.specifications !== undefined) {
          prod.specifications = item.specifications;
          prodChanged = true;
        }
        if (req.body.faqs !== undefined) {
          prod.faqs = item.faqs;
          prodChanged = true;
        }
        if (req.body.images !== undefined) {
          const cleanImgs = cleanImageUrls(item.images);
          if (cleanImgs.length > 0) {
            prod.images = cleanImgs;
          } else {
            prod.images = ["https://placehold.co/300x300?text=No+Image"];
          }
          prodChanged = true;
        }
        if (normalizedStatusInput) {
          if (normalizedStatusInput === "pending") {
            prod.isActive = false;
            prodChanged = true;
          } else if (["approved", "in stock", "in_stock", "low stock", "low_stock"].includes(normalizedStatusInput)) {
            prod.isActive = true;
            prodChanged = true;
          }
        }
        // Sync vendor purchase cost separately (NEVER overwrite sellingPrice / originalPrice / offerPrice!)
        if (rawPurchaseCostEdit !== undefined && Number.isFinite(rawPurchaseCostEdit) && rawPurchaseCostEdit >= 0) {
          prod.purchasePrice = rawPurchaseCostEdit;
          if (Array.isArray(prod.variants)) {
            prod.variants.forEach((v) => {
              v.currentVendorPrice = rawPurchaseCostEdit;
            });
            prod.markModified("variants");
          }
          prodChanged = true;
        }
        // Only sync scalar selling price from Inventory Edit to single-variant products when explicitly updated (never overwrite multi-variant prices or vendor purchase cost!)
        if (req.body.price !== undefined && req.body.skipSellingPriceSync !== true && (!Array.isArray(prod.variants) || prod.variants.length <= 1)) {
          const newPrice = Number(req.body.price);
          if (!isNaN(newPrice) && newPrice >= 0) {
            if (Array.isArray(prod.variants) && prod.variants.length === 1) {
              prod.variants[0].sellingPrice = newPrice;
              if (prod.variants[0].compareAtPrice && prod.variants[0].compareAtPrice > newPrice) {
                prod.originalPrice = prod.variants[0].compareAtPrice;
                prod.offerPrice = newPrice;
              } else {
                prod.variants[0].compareAtPrice = null;
                prod.originalPrice = newPrice;
                prod.offerPrice = null;
              }
              prod.markModified("variants");
            } else {
              prod.originalPrice = newPrice;
              prod.offerPrice = null;
            }
            prodChanged = true;
          }
        }
        if (!prod.inventory) {
          prod.inventory = item._id;
          prodChanged = true;
        }
        if (prodChanged) {
          await prod.save();
          cacheService.invalidateProduct(prod._id);
          notifyProductUpdated(prod);
        }
      }
      if (!item.product) {
        item.product = matchedProducts[0]._id;
        item.isAddedToProducts = true;
        await item.save();
      }
    }

    cacheService.invalidateInventory(item._id);
    if (previousVendor && String(previousVendor) !== String(item.vendor || "")) {
      cacheService.invalidateVendor(previousVendor);
    }
    if (item.vendor) cacheService.invalidateVendor(item.vendor);
    notifyInventoryUpdated({
      inventoryId: item._id,
      productId: item.product || null,
      currentStock: item.currentStock,
    });

    res.status(200).json({ success: true, item });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Reset/unlink product status for an inventory item
// @route   POST /api/inventory/:id/reset-status
export const resetInventoryProductStatus = asyncHandler(async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: "Inventory item not found" });
    }

    const previousTitle = item.title;

    // Delete the associated product from the catalog
    if (item.product) {
      await Product.findByIdAndDelete(item.product);
    } else {
      // Fallback: delete product linked to this inventory item
      await Product.deleteMany({ inventory: item._id });
    }

    item.isAddedToProducts = false;
    item.product = null;
    await item.save();

    res.status(200).json({
      success: true,
      message: "Inventory item product status reset successfully. It can now be added to catalog.",
      item,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete inventory item (soft-delete from Inventory & remove linked Product while preserving full Product draft; ?permanent=true permanently deletes)
// @route   DELETE /api/inventory/:id
export const deleteInventoryItem = asyncHandler(async (req, res) => {
  if (req.user && req.user.role !== "superadmin") {
    return res.status(403).json({ success: false, message: "Forbidden: Only Super Admin can delete inventory products." });
  }
  try {
    const isPermanent = String(req.query.permanent || "").toLowerCase() === "true";
    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: "Inventory item not found" });
    }

    const linkedProduct = await Product.findOne({
      $or: [
        ...(item.product ? [{ _id: item.product }] : []),
        { inventory: item._id },
        ...(item.sku ? [{ "variants.sku": item.sku }] : []),
      ],
    }).populate("category", "name code");

    const adjustWarehouseOccupancy = async (warehouseName, delta) => {
      if (!warehouseName || !delta) return;
      try {
        const wh = await Warehouse.findOne({
          $or: [{ name: warehouseName }, { code: warehouseName }],
        });
        if (wh) {
          wh.currentOccupancy = Math.max(0, Number(wh.currentOccupancy || 0) + Number(delta));
          await wh.save();
        }
      } catch (whErr) {
        console.error("Failed to update warehouse occupancy:", whErr.message);
      }
    };

    if (isPermanent) {
      if (linkedProduct) {
        await Product.findByIdAndDelete(linkedProduct._id);
        cacheService.invalidateProduct(linkedProduct._id);
        notifyProductDeleted(linkedProduct._id);
      }
      if (!item.deletedFromInventory && item.warehouse && Number(item.currentStock || 0) > 0) {
        await adjustWarehouseOccupancy(item.warehouse, -Number(item.currentStock || 0));
      }
      const vendorId = item.vendor;
      const itemId = item._id;
      await Inventory.findByIdAndDelete(item._id);
      cacheService.invalidateInventory(itemId);
      if (vendorId) cacheService.invalidateVendor(vendorId);
      notifyInventoryUpdated({ inventoryId: itemId, deleted: true });
      if (vendorId) notifyVendorPurchaseUpdated(vendorId, { inventoryId: itemId, deleted: true });
      return res.status(200).json({
        success: true,
        permanent: true,
        message: "Product permanently deleted",
      });
    }

    // Soft-delete from Inventory: preserve full linked Product snapshot so re-adding restores every field
    let removedProductId = null;
    if (linkedProduct) {
      const draft = buildProductDraftSnapshot(linkedProduct, item);
      if (draft) {
        item.savedProductDraft = draft;
        item.markModified("savedProductDraft");

        if (draft.title) item.title = draft.title;
        if (draft.brand) item.brand = draft.brand;
        if (draft.description !== undefined) item.description = draft.description;
        if (draft.deliveryCharge != null) item.deliveryCharge = Number(draft.deliveryCharge) || 0;
        if (Array.isArray(draft.specifications)) item.specifications = draft.specifications;
        if (Array.isArray(draft.faqs)) item.faqs = draft.faqs;
        if (Array.isArray(draft.images) && draft.images.length > 0) item.images = draft.images;
        if (Array.isArray(draft.attributes) && draft.attributes.length > 0) {
          item.attributes = draft.attributes;
          item.markModified("attributes");
        }
        if (Array.isArray(draft.variants) && draft.variants.length > 0) {
          item.variants = draft.variants;
          item.markModified("variants");
        }
        if (draft.price != null && Number(draft.price) >= 0) {
          item.price = Number(draft.price);
        }
      }

      removedProductId = linkedProduct._id;
      await Product.findByIdAndDelete(linkedProduct._id);
      cacheService.invalidateProduct(linkedProduct._id);
      notifyProductDeleted(linkedProduct._id);
    }

    const wasAlreadyDeleted = Boolean(item.deletedFromInventory);
    item.deletedFromInventory = true;
    item.deletedFromInventoryAt = new Date();
    item.isAddedToProducts = false;
    item.product = null;
    await item.save();

    if (!wasAlreadyDeleted && item.warehouse && Number(item.currentStock || 0) > 0) {
      await adjustWarehouseOccupancy(item.warehouse, -Number(item.currentStock || 0));
    }

    cacheService.invalidateInventory(item._id);
    if (item.vendor) cacheService.invalidateVendor(item.vendor);
    notifyInventoryUpdated({
      inventoryId: item._id,
      productId: removedProductId,
      deletedFromInventory: true,
    });
    if (item.vendor) {
      notifyVendorPurchaseUpdated(item.vendor, {
        inventoryId: item._id,
        deletedFromInventory: true,
      });
    }

    res.status(200).json({
      success: true,
      softDeleted: true,
      removedProductId,
      hasSavedProductDraft: Boolean(item.savedProductDraft),
      message: removedProductId
        ? "Product removed from inventory and catalog. All product details are saved and can be restored from the Vendor page."
        : "Product removed from inventory. You can restore it to inventory or permanently delete it from the Vendor page.",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Restore a soft-deleted inventory item back to Inventory (from Vendor page)
// @route   POST /api/inventory/:id/restore
export const restoreInventoryItem = asyncHandler(async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: "Inventory item not found" });
    }

    if (!item.deletedFromInventory) {
      return res.status(200).json({
        success: true,
        alreadyActive: true,
        item,
        hasSavedProductDraft: Boolean(item.savedProductDraft),
        message: "Product is already in inventory",
      });
    }

    item.deletedFromInventory = false;
    item.deletedFromInventoryAt = null;
    await item.save();

    if (item.warehouse && Number(item.currentStock || 0) > 0) {
      try {
        const wh = await Warehouse.findOne({
          $or: [{ name: item.warehouse }, { code: item.warehouse }],
        });
        if (wh) {
          wh.currentOccupancy = Math.max(0, Number(wh.currentOccupancy || 0) + Number(item.currentStock || 0));
          await wh.save();
        }
      } catch (whErr) {
        console.error("Failed to restore warehouse occupancy:", whErr.message);
      }
    }

    cacheService.invalidateInventory(item._id);
    if (item.vendor) cacheService.invalidateVendor(item.vendor);
    notifyInventoryUpdated({
      inventoryId: item._id,
      currentStock: item.currentStock,
      restored: true,
    });
    if (item.vendor) {
      notifyVendorPurchaseUpdated(item.vendor, {
        inventoryId: item._id,
        restored: true,
      });
    }

    res.status(200).json({
      success: true,
      item,
      hasSavedProductDraft: Boolean(item.savedProductDraft),
      message: item.savedProductDraft
        ? "Product restored to inventory with all saved product details, images, and shipping info intact!"
        : "Product restored to inventory successfully!",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
