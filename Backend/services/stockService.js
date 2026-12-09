import mongoose from "mongoose";
import crypto from "crypto";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import Vendor from "../models/Vendor.js";
import VendorPayment from "../models/VendorPayment.js";
import VendorPurchaseHistory from "../models/VendorPurchaseHistory.js";
import Warehouse from "../models/Warehouse.js";
import cacheService from "./cacheService.js";
import { roundMoney } from "./vendorFinancialService.js";
import {
  notifyInventoryUpdated,
  notifyProductUpdated,
  notifyVendorPurchaseCreated,
  notifyVendorPaymentRecorded,
  notifyWarehouseUpdated,
} from "./realtimeService.js";

const escapeRegex = (s) => (s ? String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "");

export const calculateStockStatus = (stock, reorderPoint = 10) => {
  if (stock <= 0) return "out_of_stock";
  if (stock <= reorderPoint) return "low_stock";
  return "in_stock";
};

export const buildMovementEntry = ({
  type,
  movementCategory = "manual_adjustment",
  units,
  previousQuantity,
  newQuantity,
  variantId = null,
  sku = "",
  warehouse = "",
  referenceId = "",
  reason = "Manual stock adjustment",
  notes = "",
  paymentAmount = 0,
  paymentMethod = "",
  adminUserId = null,
  idempotencyKey = "",
  by = "Admin User",
}) => ({
  movementId: `MOV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
  type,
  movementCategory,
  units: Math.abs(Number(units) || 0),
  previousQuantity: previousQuantity != null ? Number(previousQuantity) : null,
  newQuantity: newQuantity != null ? Number(newQuantity) : null,
  variantId: variantId || null,
  sku: sku || "",
  warehouse: warehouse || "",
  referenceId: referenceId || "",
  reason,
  notes: (notes || "").trim(),
  paymentAmount: roundMoney(paymentAmount || 0),
  paymentMethod: (paymentMethod || "").trim(),
  adminUserId: adminUserId || null,
  idempotencyKey: idempotencyKey || "",
  by: by || "Admin User",
  date: new Date(),
});

/**
 * Determine the authoritative allocatable stock cap for a Product from its linked Inventory.
 * Variant total stock MUST NOT exceed this cap.
 */
export const getAllocatableStockCap = async (product, inventoryDoc = null, fallbackStock = 0) => {
  let inv = inventoryDoc;
  if (!inv && product) {
    const orConds = [
      ...(product.inventory ? [{ _id: product.inventory }] : []),
      ...(product._id ? [{ product: product._id }] : []),
    ];
    if (orConds.length > 0) {
      inv = await Inventory.findOne({ $or: orConds }).lean();
    }
  }

  if (inv) {
    // Authoritative allocatable ceiling is the actual physical inventory on hand (or received stock if higher during initial link)
    const physicalStock = Math.max(0, Number(inv.currentStock) || 0);
    const receivedOrPurchased = Math.max(0, Number(inv.receivedStock || inv.purchasedStock || 0));
    // If product already exists and has sold units, physicalStock reflects remaining allocatable inventory;
    // never allow allocating more than available physical stock (or purchased cap if inventory has no receipts yet).
    if (receivedOrPurchased > 0) {
      return Math.min(physicalStock > 0 ? physicalStock : receivedOrPurchased, receivedOrPurchased);
    }
    return physicalStock;
  }

  const prodCap = Math.max(0, Number(product?.purchasedStock || fallbackStock || 0));
  return prodCap;
};

/**
 * Strictly validate variant stock allocation against allocatable stock cap.
 * Throws a 400 Error if any variant has negative stock or total allocated exceeds cap.
 */
export const assertValidVariantAllocation = (variants = [], maxAllocatable, { enforceWhenZeroCap = false } = {}) => {
  let totalAllocated = 0;
  for (const v of variants) {
    const qty = Number(v.currentStock);
    if (!Number.isFinite(qty) || qty < 0) {
      const err = new Error(`Variant "${v.sku || "Unnamed"}" stock cannot be negative.`);
      err.statusCode = 400;
      throw err;
    }
    if (v.isActive !== false) {
      totalAllocated += qty;
    }
  }

  const cap = Number(maxAllocatable);
  if (Number.isFinite(cap) && (cap > 0 || enforceWhenZeroCap) && totalAllocated > cap) {
    const err = new Error(
      `Total variant stock (${totalAllocated}) exceeds available allocatable inventory (${cap}). Maximum allowed is ${cap} units.`
    );
    err.statusCode = 400;
    throw err;
  }

  return totalAllocated;
};

/**
 * Resolve linked Inventory document for a Product.
 */
export const findLinkedInventory = async (product, sku = "") => {
  if (!product && !sku) return null;
  const orConditions = [
    ...(product?.inventory ? [{ _id: product.inventory }] : []),
    ...(product?._id ? [{ product: product._id }] : []),
    ...(sku ? [{ sku }] : []),
    ...(product?.variants?.[0]?.sku ? [{ sku: product.variants[0].sku }] : []),
    ...(product?.title ? [{ title: { $regex: new RegExp(`^${escapeRegex(product.title.trim())}$`, "i") } }] : []),
  ];
  if (orConditions.length === 0) return null;
  return Inventory.findOne({ $or: orConditions });
};

/**
 * Atomic, concurrency-safe stock deduction for Customer Orders.
 * Uses conditional `$elemMatch: { _id, currentStock: { $gte: qty } }` so concurrent orders NEVER oversell or go negative.
 */
export const deductOrderVariantStockAtomic = async ({
  productId,
  variantId,
  sku,
  qty,
  orderNumber = "",
  adminUserId = null,
}) => {
  const units = Math.max(1, Number(qty) || 0);
  const updatedProduct = await Product.findOneAndUpdate(
    {
      _id: productId,
      variants: {
        $elemMatch: {
          _id: variantId,
          currentStock: { $gte: units },
        },
      },
    },
    {
      $inc: {
        "variants.$.currentStock": -units,
        soldCount: units,
      },
    },
    { new: true }
  );

  if (!updatedProduct) {
    const err = new Error(`Insufficient stock for SKU "${sku || variantId}". Please refresh your cart.`);
    err.statusCode = 409;
    throw err;
  }

  const matchedVariant = updatedProduct.variants.id(variantId);
  const newVariantStock = matchedVariant ? Number(matchedVariant.currentStock) || 0 : 0;
  const newProductTotalStock = updatedProduct.variants
    .filter((v) => v.isActive !== false)
    .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);

  updatedProduct.stock = newProductTotalStock;
  await updatedProduct.save();

  // Synchronize linked Inventory with full movement audit trail
  try {
    const inv = await findLinkedInventory(updatedProduct, sku);
    if (inv) {
      const prevQty = Number(inv.currentStock) || 0;
      inv.currentStock = newProductTotalStock;
      inv.soldStock = (Number(inv.soldStock) || 0) + units;
      inv.status = calculateStockStatus(inv.currentStock, inv.reorderPoint);
      inv.movements.unshift(
        buildMovementEntry({
          type: "out",
          movementCategory: "customer_order",
          units,
          previousQuantity: prevQty,
          newQuantity: inv.currentStock,
          variantId,
          sku: sku || inv.sku,
          warehouse: matchedVariant?.warehouse || inv.warehouse,
          referenceId: orderNumber,
          reason: orderNumber ? `Order #${orderNumber} placed` : "Customer order stock deduction",
          adminUserId,
          by: "System",
        })
      );
      await inv.save();

      if (inv.warehouse) {
        await Warehouse.findOneAndUpdate(
          { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
          { $inc: { currentOccupancy: -units } }
        ).catch(() => {});
      }
      cacheService.invalidateInventory(inv._id);
    }
  } catch (err) {
    console.error("Failed to sync inventory on atomic order deduction:", err.message);
  }

  cacheService.invalidateProduct(productId);
  notifyInventoryUpdated({
    productId: updatedProduct._id,
    variantId,
    sku,
    currentStock: newVariantStock,
    totalProductStock: newProductTotalStock,
    reorderPoint: 10,
    title: updatedProduct.title,
  });

  return { updatedProduct, newVariantStock, newProductTotalStock };
};

/**
 * Rollback helper if a later line item in a multi-item order fails atomic deduction.
 */
export const rollbackOrderVariantStock = async ({ productId, variantId, sku, qty, orderNumber = "" }) => {
  const units = Math.max(1, Number(qty) || 0);
  const updatedProduct = await Product.findOneAndUpdate(
    { _id: productId, "variants._id": variantId },
    { $inc: { "variants.$.currentStock": units, soldCount: -units } },
    { new: true }
  );
  if (updatedProduct) {
    updatedProduct.stock = updatedProduct.variants
      .filter((v) => v.isActive !== false)
      .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
    if (updatedProduct.soldCount < 0) updatedProduct.soldCount = 0;
    await updatedProduct.save();

    const inv = await findLinkedInventory(updatedProduct, sku);
    if (inv) {
      const prevQty = Number(inv.currentStock) || 0;
      inv.currentStock = updatedProduct.stock;
      inv.soldStock = Math.max(0, (Number(inv.soldStock) || 0) - units);
      inv.status = calculateStockStatus(inv.currentStock, inv.reorderPoint);
      inv.movements.unshift(
        buildMovementEntry({
          type: "in",
          movementCategory: "order_cancellation",
          units,
          previousQuantity: prevQty,
          newQuantity: inv.currentStock,
          variantId,
          sku: sku || inv.sku,
          warehouse: inv.warehouse,
          referenceId: orderNumber,
          reason: "Order checkout rollback - stock restored",
          by: "System",
        })
      );
      await inv.save();
    }
    cacheService.invalidateProduct(productId);
  }
};

/**
 * Restore variant & inventory stock accurately on Order Cancellation or Verified Customer Return.
 */
export const restoreVariantAndInventoryStock = async ({
  productId,
  variantId = null,
  sku = "",
  qty,
  movementCategory = "order_cancellation",
  reason = "Stock restored",
  referenceId = "",
  adminUserId = null,
  by = "System",
  isDamagedReturn = false,
}) => {
  const units = Math.max(1, Number(qty) || 0);
  const product = await Product.findById(productId);
  let matchedVariant = null;

  if (product && Array.isArray(product.variants) && product.variants.length > 0) {
    if (variantId) matchedVariant = product.variants.id(variantId);
    if (!matchedVariant && sku) matchedVariant = product.variants.find((v) => v.sku === sku);
    if (!matchedVariant) matchedVariant = product.variants[0];

    if (matchedVariant && !isDamagedReturn) {
      await Product.updateOne(
        { _id: product._id, "variants._id": matchedVariant._id },
        {
          $inc: {
            "variants.$.currentStock": units,
            ...(movementCategory === "order_cancellation" ? { soldCount: -units } : {}),
          },
        }
      );
      const refreshed = await Product.findById(product._id);
      if (refreshed) {
        if (refreshed.soldCount < 0) refreshed.soldCount = 0;
        refreshed.stock = refreshed.variants
          .filter((v) => v.isActive !== false)
          .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
        await refreshed.save();

        const refreshedVar = refreshed.variants.id(matchedVariant._id);
        notifyInventoryUpdated({
          productId: refreshed._id,
          variantId: matchedVariant._id,
          sku: matchedVariant.sku,
          currentStock: refreshedVar?.currentStock || 0,
          totalProductStock: refreshed.stock,
          reorderPoint: 10,
          title: refreshed.title,
        });
      }
    }
  }

  const inv = await findLinkedInventory(product, sku || matchedVariant?.sku || "");
  if (inv) {
    const prevQty = Number(inv.currentStock) || 0;
    if (isDamagedReturn) {
      inv.damagedStock = (Number(inv.damagedStock) || 0) + units;
      inv.returnedStock = (Number(inv.returnedStock) || 0) + units;
    } else {
      inv.currentStock = prevQty + units;
      if (movementCategory === "customer_return") {
        inv.returnedStock = (Number(inv.returnedStock) || 0) + units;
      } else if (movementCategory === "order_cancellation") {
        inv.soldStock = Math.max(0, (Number(inv.soldStock) || 0) - units);
      }
    }
    inv.status = calculateStockStatus(inv.currentStock, inv.reorderPoint);
    inv.movements.unshift(
      buildMovementEntry({
        type: "in",
        movementCategory: isDamagedReturn ? "damaged_stock" : movementCategory,
        units,
        previousQuantity: prevQty,
        newQuantity: inv.currentStock,
        variantId: matchedVariant?._id || variantId || null,
        sku: sku || matchedVariant?.sku || inv.sku,
        warehouse: matchedVariant?.warehouse || inv.warehouse,
        referenceId,
        reason,
        adminUserId,
        by,
      })
    );
    await inv.save();

    if (!isDamagedReturn && inv.warehouse) {
      await Warehouse.findOneAndUpdate(
        { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
        { $inc: { currentOccupancy: units } }
      ).catch(() => {});
    }
    cacheService.invalidateInventory(inv._id);
  }

  if (product) {
    cacheService.invalidateProduct(product._id);
  }
};

/**
 * Authoritative Inventory Stock Adjustment Engine.
 * Enforces:
 *  - Reason required
 *  - Idempotency key deduplication
 *  - No negative stock (Stock Out > available stock throws 400)
 *  - Warehouse transfer support (deducts from source warehouse & adds to target warehouse)
 *  - Supplier shipment creates immutable VendorPurchaseHistory (and VendorPayment if paid)
 */
export const adjustInventoryStockService = async ({
  inventoryId,
  type,
  units,
  reason,
  notes = "",
  paymentAmount = 0,
  paymentMethod = "",
  targetWarehouse = "",
  variantId = null,
  variantSku = "",
  idempotencyKey = "",
  by = "Admin User",
  adminUserId = null,
}) => {
  const qty = Number(units);
  if (!Number.isFinite(qty) || qty <= 0) {
    const err = new Error("Adjustment quantity must be greater than zero.");
    err.statusCode = 400;
    throw err;
  }
  if (!["in", "out"].includes(type)) {
    const err = new Error("Adjustment type must be 'in' or 'out'.");
    err.statusCode = 400;
    throw err;
  }
  const cleanReason = String(reason || "").trim();
  if (!cleanReason) {
    const err = new Error("A reason is required for every stock adjustment.");
    err.statusCode = 400;
    throw err;
  }

  const item = await Inventory.findById(inventoryId);
  if (!item) {
    const err = new Error("Inventory item not found.");
    err.statusCode = 404;
    throw err;
  }

  // Idempotency protection: prevent duplicate adjustments from retries/double-clicks
  if (idempotencyKey) {
    const existingMov = (item.movements || []).find((m) => m.idempotencyKey === idempotencyKey);
    if (existingMov) {
      return { item, duplicate: true, movement: existingMov, purchaseHistory: null };
    }
  }

  const previousStock = Number(item.currentStock) || 0;
  if (type === "out" && qty > previousStock) {
    const err = new Error(
      `Cannot remove ${qty} units: only ${previousStock} units available in stock. Stock cannot become negative.`
    );
    err.statusCode = 400;
    throw err;
  }

  const reasonLower = cleanReason.toLowerCase();
  const isSupplierShipment = type === "in" && reasonLower.includes("supplier shipment");
  const isDamaged = type === "out" && (reasonLower.includes("damage") || reasonLower.includes("expired"));
  const isReturnToVendor = type === "out" && reasonLower.includes("return to vendor");
  const isWarehouseTransfer = reasonLower.includes("transfer");
  const isCustomerReturn = type === "in" && reasonLower.includes("return from customer");

  let movementCategory = "manual_adjustment";
  if (isSupplierShipment) movementCategory = "purchase_received";
  else if (isDamaged) movementCategory = "damaged_stock";
  else if (isReturnToVendor) movementCategory = "return_to_vendor";
  else if (isWarehouseTransfer) movementCategory = type === "out" ? "warehouse_transfer_out" : "warehouse_transfer_in";
  else if (isCustomerReturn) movementCategory = "customer_return";
  else if (reasonLower.includes("correction")) movementCategory = "stock_correction";

  const newStock = type === "in" ? previousStock + qty : previousStock - qty;
  const delta = newStock - previousStock;

  // Atomic conditional update on Inventory for Stock Out concurrency safety
  const updateFilter =
    type === "out"
      ? { _id: item._id, currentStock: { $gte: qty } }
      : { _id: item._id };

  const parsedPaymentAmount = isSupplierShipment ? Math.max(0, roundMoney(paymentAmount || 0)) : 0;
  const cleanNotes = String(notes || "").trim();

  let resolvedVendor = null;
  if (isSupplierShipment) {
    if (item.vendor && mongoose.Types.ObjectId.isValid(item.vendor)) {
      resolvedVendor = await Vendor.findById(item.vendor);
    }
    if (!resolvedVendor && item.brand) {
      resolvedVendor = await Vendor.findOne({
        storeName: { $regex: new RegExp(`^${escapeRegex(item.brand.trim())}$`, "i") },
      });
    }
  }

  const resolvedPaymentMethod = isSupplierShipment
    ? (paymentMethod || resolvedVendor?.paymentMethod || "Bank Transfer").trim()
    : "";

  const movement = buildMovementEntry({
    type,
    movementCategory,
    units: qty,
    previousQuantity: previousStock,
    newQuantity: newStock,
    sku: item.sku,
    warehouse: item.warehouse,
    reason: cleanReason,
    notes: cleanNotes,
    paymentAmount: parsedPaymentAmount,
    paymentMethod: resolvedPaymentMethod,
    adminUserId,
    idempotencyKey,
    by,
  });

  const incFields = { currentStock: delta };
  if (isSupplierShipment) {
    incFields.purchasedStock = qty;
    incFields.receivedStock = qty;
    if (parsedPaymentAmount > 0) incFields.paidAmount = parsedPaymentAmount;
  } else if (isDamaged) {
    incFields.damagedStock = qty;
  } else if (isCustomerReturn) {
    incFields.returnedStock = qty;
  } else {
    incFields.adjustedStock = delta;
  }

  const setFields = {
    status: calculateStockStatus(newStock, item.reorderPoint),
  };
  if (resolvedVendor && !item.vendor) {
    setFields.vendor = resolvedVendor._id;
  }

  const updatedItem = await Inventory.findOneAndUpdate(
    updateFilter,
    {
      $inc: incFields,
      $set: setFields,
      $push: { movements: { $each: [movement], $position: 0 } },
    },
    { new: true }
  );

  if (!updatedItem) {
    const err = new Error("Concurrent stock modification detected: insufficient available stock.");
    err.statusCode = 409;
    throw err;
  }

  // Sync linked Product stock cleanly (targeting specific variant when provided so parent stock === sum(variants))
  const productFilter = updatedItem.product
    ? { $or: [{ _id: updatedItem.product }, { inventory: updatedItem._id }, { "variants.sku": updatedItem.sku }] }
    : { $or: [{ inventory: updatedItem._id }, { "variants.sku": updatedItem.sku }] };

  const linkedProducts = await Product.find(productFilter);
  let targetedVariantSnapshot = null;
  for (const prod of linkedProducts) {
    if (Array.isArray(prod.variants) && prod.variants.length > 0) {
      let targetVar = null;
      if (variantId) targetVar = prod.variants.id(variantId);
      if (!targetVar && variantSku) targetVar = prod.variants.find((v) => v.sku === String(variantSku).trim());
      if (!targetVar) targetVar = prod.variants.find((v) => v.isActive !== false) || prod.variants[0];

      if (type === "out" && Number(targetVar.currentStock || 0) < qty && prod.variants.length > 1) {
        // Deduct from target variant first, then across remaining active variants if needed without going negative
        let rem = qty;
        const deductFrom = (v) => {
          const avail = Math.max(0, Number(v.currentStock) || 0);
          const take = Math.min(avail, rem);
          v.currentStock = avail - take;
          rem -= take;
        };
        deductFrom(targetVar);
        for (const v of prod.variants) {
          if (rem <= 0) break;
          if (v._id.toString() === targetVar._id.toString() || v.isActive === false) continue;
          deductFrom(v);
        }
      } else if (prod.variants.length === 1) {
        targetVar.currentStock = updatedItem.currentStock;
      } else {
        targetVar.currentStock = Math.max(0, (Number(targetVar.currentStock) || 0) + delta);
      }

      targetedVariantSnapshot = {
        variantId: targetVar._id,
        sku: targetVar.sku || updatedItem.sku,
        attributes: Array.isArray(targetVar.attributes) ? targetVar.attributes : [],
        unitCost: roundMoney(targetVar.currentVendorPrice ?? targetVar.sellingPrice ?? updatedItem.purchaseCost ?? updatedItem.price ?? 0),
      };

      prod.stock = prod.variants
        .filter((v) => v.isActive !== false)
        .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);

      // Keep Inventory.currentStock strictly equal to aggregated active variant stock
      if (updatedItem.currentStock !== prod.stock) {
        updatedItem.currentStock = prod.stock;
        updatedItem.status = calculateStockStatus(prod.stock, updatedItem.reorderPoint);
        await updatedItem.save();
      }
    } else {
      prod.stock = updatedItem.currentStock;
    }

    if (isSupplierShipment) {
      prod.purchasedStock = (Number(prod.purchasedStock) || previousStock || 0) + qty;
      if (parsedPaymentAmount > 0) {
        prod.paidAmount = roundMoney((Number(prod.paidAmount) || 0) + parsedPaymentAmount);
      }
    }
    await prod.save();
    cacheService.invalidateProduct(prod._id);
    notifyProductUpdated(prod);
  }

  // Handle warehouse occupancy update (and optional cross-warehouse transfer)
  if (updatedItem.warehouse && delta !== 0) {
    await Warehouse.findOneAndUpdate(
      { $or: [{ name: updatedItem.warehouse }, { code: updatedItem.warehouse }] },
      { $inc: { currentOccupancy: delta } }
    ).catch(() => {});
  }
  if (isWarehouseTransfer && targetWarehouse && targetWarehouse.trim() && targetWarehouse.trim() !== updatedItem.warehouse) {
    const targetWh = await Warehouse.findOne({
      $or: [{ name: targetWarehouse.trim() }, { code: targetWarehouse.trim() }, ...(mongoose.Types.ObjectId.isValid(targetWarehouse.trim()) ? [{ _id: targetWarehouse.trim() }] : [])],
    });
    if (targetWh) {
      await Warehouse.findByIdAndUpdate(targetWh._id, {
        $inc: { currentOccupancy: type === "out" ? qty : -qty },
      }).catch(() => {});
      notifyWarehouseUpdated({ warehouseId: targetWh._id, name: targetWh.name });
    }
  }

  // Record immutable VendorPurchaseHistory (and VendorPayment if paid) strictly for Supplier shipment
  let purchaseHistoryEntry = null;
  let vendorPaymentEntry = null;

  if (isSupplierShipment && resolvedVendor) {
    const unitPrice = roundMoney(
      targetedVariantSnapshot?.unitCost ?? updatedItem.purchaseCost ?? updatedItem.price ?? 0
    );
    const totalCost = roundMoney(qty * unitPrice);
    const lineItems = targetedVariantSnapshot
      ? [
          {
            variantId: targetedVariantSnapshot.variantId,
            sku: targetedVariantSnapshot.sku,
            attributes: targetedVariantSnapshot.attributes,
            purchasedQuantity: qty,
            receivedQuantity: qty,
            unitCost: unitPrice,
            subtotal: totalCost,
          },
        ]
      : [
          {
            variantId: null,
            sku: updatedItem.sku || "",
            attributes: [],
            purchasedQuantity: qty,
            receivedQuantity: qty,
            unitCost: unitPrice,
            subtotal: totalCost,
          },
        ];

    purchaseHistoryEntry = await VendorPurchaseHistory.create({
      vendor: resolvedVendor._id,
      vendorName: resolvedVendor.storeName || updatedItem.brand || "Vendor",
      inventory: updatedItem._id,
      product: updatedItem.product || linkedProducts[0]?._id || null,
      productName: updatedItem.title,
      sku: targetedVariantSnapshot?.sku || updatedItem.sku || "",
      parentSku: updatedItem.sku || "",
      lineItems,
      warehouse: updatedItem.warehouse || "",
      quantity: qty,
      purchasedQuantity: qty,
      receivedQuantity: qty,
      receipts: [
        {
          quantity: qty,
          warehouse: updatedItem.warehouse || "",
          receivedAt: new Date(),
          receivedBy: by,
          adminUserId,
          notes: cleanNotes,
        },
      ],
      unitPrice,
      totalCost,
      currency: "AED",
      paymentAmount: parsedPaymentAmount,
      paymentMethod: resolvedPaymentMethod || "Bank Transfer",
      purchaseStatus: "received",
      source: "inventory_adjust",
      reason: cleanReason,
      notes: cleanNotes,
      recordedBy: by,
      adminUserId,
      purchaseDate: new Date(),
      ...(idempotencyKey ? { idempotencyKey: `PH-${idempotencyKey}` } : {}),
    });

    if (parsedPaymentAmount > 0) {
      const validMethods = ["Bank Transfer", "In Hand", "Cash & Cheques", "Credit", "Card", "Cheque", "Other"];
      const safeMethod = validMethods.includes(resolvedPaymentMethod) ? resolvedPaymentMethod : "Other";
      vendorPaymentEntry = await VendorPayment.create({
        vendor: resolvedVendor._id,
        product: updatedItem.product || linkedProducts[0]?._id || null,
        inventory: updatedItem._id,
        purchase: purchaseHistoryEntry._id,
        productName: updatedItem.title,
        sku: updatedItem.sku || "",
        amount: parsedPaymentAmount,
        currency: "AED",
        paymentDate: new Date(),
        paymentMethod: safeMethod,
        referenceNumber: `SS-${Date.now().toString().slice(-6)}`,
        notes: cleanNotes || `Supplier shipment payment for ${updatedItem.title} (+${qty} units)`,
        status: "Paid",
        allocations: [
          {
            purchaseId: purchaseHistoryEntry._id,
            inventoryId: updatedItem._id,
            productId: updatedItem.product || linkedProducts[0]?._id || null,
            productName: updatedItem.title,
            sku: updatedItem.sku || "",
            amount: parsedPaymentAmount,
          },
        ],
        unallocatedAmount: 0,
        adminUserId,
        recordedBy: by,
        ...(idempotencyKey ? { idempotencyKey: `PAY-${idempotencyKey}` } : {}),
      });
      notifyVendorPaymentRecorded(resolvedVendor._id, vendorPaymentEntry);
    }

    cacheService.invalidateVendor(resolvedVendor._id);
    notifyVendorPurchaseCreated(resolvedVendor._id, purchaseHistoryEntry);
  }

  cacheService.invalidateInventory(updatedItem._id);
  cacheService.invalidateWarehouse();

  notifyInventoryUpdated({
    inventoryId: updatedItem._id,
    productId: updatedItem.product || null,
    sku: updatedItem.sku,
    currentStock: updatedItem.currentStock,
    reorderPoint: updatedItem.reorderPoint || 10,
    title: updatedItem.title,
  });

  return {
    item: updatedItem,
    duplicate: false,
    movement,
    purchaseHistory: purchaseHistoryEntry,
    payment: vendorPaymentEntry,
  };
};

export default {
  calculateStockStatus,
  buildMovementEntry,
  getAllocatableStockCap,
  assertValidVariantAllocation,
  findLinkedInventory,
  deductOrderVariantStockAtomic,
  rollbackOrderVariantStock,
  restoreVariantAndInventoryStock,
  adjustInventoryStockService,
};
