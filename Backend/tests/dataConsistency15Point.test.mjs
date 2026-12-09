/**
 * Mandatory 15-Point Data Consistency Automated Test Suite — NAASHYOL
 * Verifies exact variant-level inventory valuation (12 variants, 5 units each = 60 units = AED 8,850),
 * authoritative vendor payment ledger (AED 500 paid, AED 8,350 pending everywhere),
 * supplier shipments, variant-specific sales/cancellations/returns, manual adjustments,
 * duplicate request idempotency, concurrent stock modifications, persistence across reloads,
 * and multi-product aggregation.
 *
 * Strictly cleans up all created test documents in `after()` — never modifies production data.
 */
import dns from "dns";
try { dns.setServers(["8.8.8.8", "1.1.1.1"]); } catch (_) {}

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

import Vendor from "../models/Vendor.js";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Warehouse from "../models/Warehouse.js";
import VendorPayment from "../models/VendorPayment.js";
import VendorPurchaseHistory from "../models/VendorPurchaseHistory.js";
import User from "../models/User.js";

import cacheService from "../services/cacheService.js";
import { computeVendorFinancials } from "../services/vendorFinancialService.js";
import {
  computeItemValuation,
  computeAuthoritativePaymentsMap,
  computeInventorySummary,
} from "../services/valuationService.js";
import {
  deductOrderVariantStockAtomic,
  restoreVariantAndInventoryStock,
  adjustInventoryStockService,
} from "../services/stockService.js";
import { recordVendorPayment } from "../controllers/vendorController.js";
import { getInventory, getInventoryItem, createInventoryItem } from "../controllers/inventoryController.js";
import { getProductById, updateProduct } from "../controllers/productController.js";

const invokeController = async (fn, { body = {}, params = {}, query = {}, headers = {}, user = null } = {}) => {
  let statusCode = 200;
  let jsonBody = null;
  const req = { body, params, query, headers, user };
  const res = {
    status(code) { statusCode = code; return this; },
    json(data) { jsonBody = data; return this; },
  };
  await fn(req, res, (err) => { if (err) throw err; });
  return { statusCode, body: jsonBody };
};

const TAG = `DC15_${Date.now()}`;
const created = { vendors: [], inventories: [], products: [], warehouses: [] };

let adminUser = null;
let testCategory = null;
let wh = null;
let vendor = null;
let inv12 = null;
let prod12 = null;
let invExtra = null;
let prodExtra = null;

// Exact 12-variant specification from prompt (60 units -> AED 8,850)
const TWELVE_VARIANTS_SPEC = [
  { color: "Black", size: "S",  price: 900, stock: 5 },
  { color: "Black", size: "M",  price: 90,  stock: 5 },
  { color: "Black", size: "L",  price: 90,  stock: 5 },
  { color: "Black", size: "XL", price: 90,  stock: 5 },
  { color: "White", size: "S",  price: 80,  stock: 5 },
  { color: "White", size: "M",  price: 80,  stock: 5 },
  { color: "White", size: "L",  price: 80,  stock: 5 },
  { color: "White", size: "XL", price: 80,  stock: 5 },
  { color: "Grey",  size: "S",  price: 70,  stock: 5 },
  { color: "Grey",  size: "M",  price: 70,  stock: 5 },
  { color: "Grey",  size: "L",  price: 70,  stock: 5 },
  { color: "Grey",  size: "XL", price: 70,  stock: 5 },
];

before(async () => {
  const rawUri = process.env.MONGODB_URI;
  const mongoUri = rawUri.includes("/nashyol")
    ? rawUri
    : `${rawUri.replace(/\/+$/, "")}/nashyol?retryWrites=true&w=majority`;
  await mongoose.connect(mongoUri);

  adminUser = (await User.findOne({ role: { $in: ["superadmin", "admin"] } }).lean()) || {
    _id: new mongoose.Types.ObjectId(),
    name: "QA Admin",
    role: "superadmin",
  };
  testCategory = await Category.findOne().lean();

  wh = await Warehouse.create({
    name: `${TAG}_WH`,
    code: `WH15-${Date.now().toString().slice(-4)}`,
    capacity: 10000,
    status: "active",
  });
  created.warehouses.push(wh._id);

  vendor = await Vendor.create({
    owner: new mongoose.Types.ObjectId(),
    storeName: `${TAG}_VENDOR`,
    ownerName: "QA Vendor",
    email: `${TAG.toLowerCase()}@test.local`,
    approvalStatus: "approved",
  });
  created.vendors.push(vendor._id);
});

after(async () => {
  await VendorPayment.deleteMany({ vendor: { $in: created.vendors } });
  await VendorPurchaseHistory.deleteMany({ vendor: { $in: created.vendors } });
  await Product.deleteMany({ _id: { $in: created.products } });
  await Inventory.deleteMany({ _id: { $in: created.inventories } });
  await Warehouse.deleteMany({ _id: { $in: created.warehouses } });
  await Vendor.deleteMany({ _id: { $in: created.vendors } });
  cacheService.clearAll();
  await mongoose.disconnect();
});

describe("15-Point Mandatory Data Consistency Verification", () => {
  it("Steps 1–4: Creates 12-variant product (5 units each = 60 units), verifies parent stock=60 & exact valuation=AED 8,850 (NOT AED 54,000)", async () => {
    // Create inventory record (note: deliberately set legacy inv.price = 900 to prove variant valuation overrides naive 900*60=54,000!)
    const invRes = await invokeController(createInventoryItem, {
      user: adminUser,
      body: {
        title: `${TAG}_Shirt_12Var`,
        sku: `${TAG}-SHIRT`,
        brand: vendor.storeName,
        vendor: vendor._id,
        category: testCategory._id,
        warehouse: wh.name,
        purchasedQuantity: 60,
        receivedQuantity: 60,
        price: 900,
        paidAmount: 0,
        source: "vendor_purchase",
        notes: "Initial 12-variant batch",
      },
    });
    assert.equal(invRes.statusCode, 201);
    inv12 = invRes.body.item;
    created.inventories.push(inv12._id);

    prod12 = await Product.create({
      createdBy: adminUser._id,
      title: `${TAG}_Shirt_12Var`,
      brand: vendor.storeName,
      vendor: vendor._id,
      category: testCategory._id,
      warehouse: wh.name,
      inventory: inv12._id,
      purchasedStock: 60,
      stock: 60,
      hasVariants: true,
      variants: TWELVE_VARIANTS_SPEC.map((v) => ({
        sku: `${TAG}-SHIRT-${v.color.toUpperCase()}-${v.size}`,
        attributes: [
          { name: "Color", value: v.color },
          { name: "Size", value: v.size },
        ],
        combinationKey: `color:${v.color.toLowerCase()}|size:${v.size.toLowerCase()}`,
        sellingPrice: v.price,
        currentVendorPrice: v.price,
        currentStock: v.stock,
        warehouse: wh.name,
        currentVendor: vendor._id,
        isActive: true,
      })),
    });
    created.products.push(prod12._id);

    await Inventory.updateOne({ _id: inv12._id }, { $set: { product: prod12._id, isAddedToProducts: true } });

    // Check Inventory Details endpoint
    const invDetail = await invokeController(getInventoryItem, { params: { id: inv12._id.toString() } });
    assert.equal(invDetail.statusCode, 200);
    assert.equal(invDetail.body.item.valuation.currentAvailableStock, 60, "Parent stock must be 60");
    assert.equal(invDetail.body.item.sellingValuation, 8850, "Inventory valuation must be exact AED 8,850 (not AED 54,000)");
    assert.equal(invDetail.body.item.priceDisplay, "AED 70.00 – AED 900.00");

    // Check Product Details endpoint
    const prodDetail = await invokeController(getProductById, { params: { id: prod12._id.toString() } });
    assert.equal(prodDetail.statusCode, 200);
    assert.equal(prodDetail.body.stock, 60);
    assert.equal(prodDetail.body.sellingValuation, 8850);

    // Check Vendor Financial Summary endpoint
    const vendorFin = await computeVendorFinancials(vendor._id, { skipCache: true });
    assert.equal(vendorFin.totalPurchases, 8850, "Vendor Purchased Product total must also be AED 8,850");
  });

  it("Steps 5–6: Records partial vendor payment of AED 500 & verifies AED 500 paid / AED 8,350 pending consistently across Vendor, Product Edit/Details & Inventory Details", async () => {
    const payRes = await invokeController(recordVendorPayment, {
      user: adminUser,
      params: { id: vendor._id.toString() },
      body: {
        amount: 500,
        productId: prod12._id.toString(),
        paymentMethod: "Bank Transfer",
        notes: "Partial payment #1 for 12-variant shirt",
        idempotencyKey: `PAY500-${TAG}`,
      },
    });
    assert.equal(payRes.statusCode, 201);

    // 1. Vendor Details / Financial Summary
    const vendorFin = await computeVendorFinancials(vendor._id, { skipCache: true });
    assert.equal(vendorFin.totalPaid, 500);
    assert.equal(vendorFin.totalPending, 8350);
    assert.equal(vendorFin.products[0].paidAmount, 500);
    assert.equal(vendorFin.products[0].pendingAmount, 8350);
    assert.equal(vendorFin.products[0].paymentStatus, "Partially Paid");

    // 2. Product Details / Product Edit API (must NOT display AED 0!)
    const prodDetail = await invokeController(getProductById, { params: { id: prod12._id.toString() } });
    assert.equal(prodDetail.body.paidAmount, 500, "Product Edit/Details must display authoritative AED 500 paid");
    assert.equal(prodDetail.body.pendingAmount, 8350, "Product Edit/Details must display AED 8,350 pending");

    // 3. Inventory Details API
    const invDetail = await invokeController(getInventoryItem, { params: { id: inv12._id.toString() } });
    assert.equal(invDetail.body.item.paidAmount, 500, "Inventory Details must display authoritative AED 500 paid");
    assert.equal(invDetail.body.item.pendingAmount, 8350, "Inventory Details must display AED 8,350 pending");

    // 4. Editing product must NEVER overwrite the AED 500 payment record
    const editRes = await invokeController(updateProduct, {
      user: adminUser,
      params: { id: prod12._id.toString() },
      body: { description: "Edited description", paidAmount: 0 },
    });
    assert.equal(editRes.statusCode, 200);
    const afterEditProd = await invokeController(getProductById, { params: { id: prod12._id.toString() } });
    assert.equal(afterEditProd.body.paidAmount, 500, "Editing product must preserve AED 500 paid");
  });

  it("Step 7: Adds another Supplier Shipment (+2 units of Grey XL @ AED 70) targeting exact variant & updates parent stock (62), valuation (8,990) & purchase history lineItems", async () => {
    const freshProd = await Product.findById(prod12._id);
    const greyXl = freshProd.variants.find((v) => v.sku.endsWith("-GREY-XL"));

    const shipRes = await adjustInventoryStockService({
      inventoryId: inv12._id,
      type: "in",
      units: 2,
      reason: "Supplier shipment",
      variantId: greyXl._id,
      variantSku: greyXl.sku,
      paymentAmount: 140,
      paymentMethod: "In Hand",
      notes: "Restock Grey XL",
      idempotencyKey: `SHIP-GREYXL-${TAG}`,
      by: adminUser.name,
      adminUserId: adminUser._id,
    });
    assert.equal(shipRes.duplicate, false);
    assert.equal(shipRes.item.currentStock, 62);
    assert.equal(shipRes.purchaseHistory.lineItems.length, 1);
    assert.equal(shipRes.purchaseHistory.lineItems[0].sku, greyXl.sku);

    const invAfter = await invokeController(getInventoryItem, { params: { id: inv12._id.toString() } });
    assert.equal(invAfter.body.item.valuation.currentAvailableStock, 62);
    assert.equal(invAfter.body.item.sellingValuation, 8990, "8850 + (2 * 70) = 8990");
    assert.equal(invAfter.body.item.paidAmount, 640, "500 + 140 = 640 paid");
  });

  it("Steps 8–10: Sells 1 unit of Black S (AED 900), cancels order, and processes return — stock & valuation stay exact at every step", async () => {
    const freshProd = await Product.findById(prod12._id);
    const blackS = freshProd.variants.find((v) => v.sku.endsWith("-BLACK-S"));

    // Step 8: Sell 1 unit of Black S
    await deductOrderVariantStockAtomic({
      productId: prod12._id,
      variantId: blackS._id,
      sku: blackS.sku,
      qty: 1,
      orderNumber: `ORD-S8-${TAG}`,
    });
    let invSnap = await invokeController(getInventoryItem, { params: { id: inv12._id.toString() } });
    assert.equal(invSnap.body.item.valuation.currentAvailableStock, 61);
    assert.equal(invSnap.body.item.sellingValuation, 8090, "8990 - 900 = 8090");

    // Step 9: Cancel order -> restores exact Black S variant
    await restoreVariantAndInventoryStock({
      productId: prod12._id,
      variantId: blackS._id,
      sku: blackS.sku,
      qty: 1,
      movementCategory: "order_cancellation",
      reason: "Order cancelled",
      referenceId: `ORD-S8-${TAG}`,
    });
    invSnap = await invokeController(getInventoryItem, { params: { id: inv12._id.toString() } });
    assert.equal(invSnap.body.item.valuation.currentAvailableStock, 62);
    assert.equal(invSnap.body.item.sellingValuation, 8990);

    // Step 10: Sell 1 White M (AED 80), then process verified return -> restores White M
    const whiteM = freshProd.variants.find((v) => v.sku.endsWith("-WHITE-M"));
    await deductOrderVariantStockAtomic({
      productId: prod12._id,
      variantId: whiteM._id,
      sku: whiteM.sku,
      qty: 1,
      orderNumber: `ORD-S10-${TAG}`,
    });
    await restoreVariantAndInventoryStock({
      productId: prod12._id,
      variantId: whiteM._id,
      sku: whiteM.sku,
      qty: 1,
      movementCategory: "customer_return",
      reason: "Verified customer return",
      referenceId: `RET-S10-${TAG}`,
    });
    invSnap = await invokeController(getInventoryItem, { params: { id: inv12._id.toString() } });
    assert.equal(invSnap.body.item.valuation.currentAvailableStock, 62);
    assert.equal(invSnap.body.item.valuation.returnedQuantity, 1);
  });

  it("Steps 11–13: Manual stock adjustment, duplicate stock request prevention & concurrent stock modification safety", async () => {
    const freshProd = await Product.findById(prod12._id);
    const greyS = freshProd.variants.find((v) => v.sku.endsWith("-GREY-S"));

    // Step 11: Manual Stock Out (-2 units of Grey S, leaving 3 units on Grey S and 60 total)
    const manualKey = `MAN-OUT-${TAG}`;
    const m1 = await adjustInventoryStockService({
      inventoryId: inv12._id,
      type: "out",
      units: 2,
      reason: "Manual correction",
      variantId: greyS._id,
      variantSku: greyS.sku,
      idempotencyKey: manualKey,
      notes: "Audit recount",
    });
    assert.equal(m1.duplicate, false);
    assert.equal(m1.item.currentStock, 60);

    // Step 12: Duplicate stock request with same idempotencyKey MUST be ignored
    const mDup = await adjustInventoryStockService({
      inventoryId: inv12._id,
      type: "out",
      units: 2,
      reason: "Manual correction",
      variantId: greyS._id,
      idempotencyKey: manualKey,
    });
    assert.equal(mDup.duplicate, true);
    assert.equal((await Inventory.findById(inv12._id)).currentStock, 60);

    // Step 13: Concurrent orders for all 3 remaining units of Grey S -> exactly 1 succeeds, 1 rejected (no negative stock!)
    const conc = await Promise.allSettled([
      deductOrderVariantStockAtomic({ productId: prod12._id, variantId: greyS._id, sku: greyS.sku, qty: 3, orderNumber: `CONC1-${TAG}` }),
      deductOrderVariantStockAtomic({ productId: prod12._id, variantId: greyS._id, sku: greyS.sku, qty: 3, orderNumber: `CONC2-${TAG}` }),
    ]);
    assert.equal(conc.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(conc.filter((r) => r.status === "rejected").length, 1);

    const pAfterConc = await Product.findById(prod12._id);
    assert.equal(pAfterConc.variants.id(greyS._id).currentStock, 0);
    assert.equal(pAfterConc.stock, 57);
  });

  it("Steps 14–15: Reload persistence + multi-product aggregation with different variant prices", async () => {
    // Create a second multi-variant product (2 variants: 3 @ AED 150 + 4 @ AED 250 = AED 1,450)
    const inv2Res = await invokeController(createInventoryItem, {
      user: adminUser,
      body: {
        title: `${TAG}_Jacket_2Var`,
        sku: `${TAG}-JACKET`,
        brand: vendor.storeName,
        vendor: vendor._id,
        category: testCategory._id,
        warehouse: wh.name,
        purchasedQuantity: 7,
        receivedQuantity: 7,
        price: 250,
        paidAmount: 0,
        source: "vendor_purchase",
      },
    });
    invExtra = inv2Res.body.item;
    created.inventories.push(invExtra._id);

    prodExtra = await Product.create({
      createdBy: adminUser._id,
      title: `${TAG}_Jacket_2Var`,
      brand: vendor.storeName,
      vendor: vendor._id,
      category: testCategory._id,
      warehouse: wh.name,
      inventory: invExtra._id,
      purchasedStock: 7,
      stock: 7,
      hasVariants: true,
      variants: [
        { sku: `${TAG}-JKT-M`, attributes: [{ name: "Size", value: "M" }], combinationKey: "size:m", sellingPrice: 150, currentVendorPrice: 150, currentStock: 3, isActive: true },
        { sku: `${TAG}-JKT-L`, attributes: [{ name: "Size", value: "L" }], combinationKey: "size:l", sellingPrice: 250, currentVendorPrice: 250, currentStock: 4, isActive: true },
      ],
    });
    created.products.push(prodExtra._id);
    await Inventory.updateOne({ _id: invExtra._id }, { $set: { product: prodExtra._id, isAddedToProducts: true } });

    // Clear cache to simulate fresh Admin panel reload
    cacheService.clearAll();

    // Fetch filtered inventory for this test warehouse (contains both multi-variant products)
    const listRes = await invokeController(getInventory, { query: { warehouse: wh.name } });
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.body.count, 2);

    // Product 1 remaining valuation: 8990 - (2*70) - (3*70) = 8640; Product 2 valuation: 3*150 + 4*250 = 1450 -> Total = 10,090
    const expectedTotalVal = 8640 + 1450;
    assert.equal(listRes.body.summary.totalUnits, 57 + 7);
    assert.equal(listRes.body.summary.totalSellingValuation, expectedTotalVal);
  });
});
