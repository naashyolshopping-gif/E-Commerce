/**
 * Automated Regression & Invariant Test Suite — NAASHYOL Vendor, Inventory, Variant & Financial Management
 * Uses Node.js built-in test runner (`node --test`).
 * Strictly creates isolated `__TEST_SUITE__` records and cleans them all up in `after()`.
 * Never modifies, deletes, or overwrites production data.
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
import {
  computeVendorFinancials,
  toFils,
  fromFils,
  derivePaymentStatus,
} from "../services/vendorFinancialService.js";
import {
  getAllocatableStockCap,
  assertValidVariantAllocation,
  deductOrderVariantStockAtomic,
  restoreVariantAndInventoryStock,
  adjustInventoryStockService,
} from "../services/stockService.js";
import {
  recordVendorPayment,
  reverseVendorPayment,
  receiveVendorPurchaseStock,
  cancelVendorPurchase,
} from "../controllers/vendorController.js";
import {
  createInventoryItem,
  updateInventoryItem,
} from "../controllers/inventoryController.js";
import {
  calculateWarehouseOccupancy,
  transferWarehouseStockHelper,
} from "../controllers/warehouseController.js";

// Lightweight Express req/res mock helper for controller-level tests
const invokeController = async (controllerFn, { body = {}, params = {}, query = {}, headers = {}, user = null } = {}) => {
  let statusCode = 200;
  let jsonBody = null;
  const req = { body, params, query, headers, user };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      jsonBody = data;
      return this;
    },
  };
  await controllerFn(req, res, (err) => {
    if (err) throw err;
  });
  return { statusCode, body: jsonBody };
};

const TAG = `AUDITTEST_${Date.now()}`;
const createdIds = {
  vendors: [],
  inventories: [],
  products: [],
  warehouses: [],
  payments: [],
  purchases: [],
};

let adminUser = null;
let testCategory = null;
let whA = null;
let whB = null;
let vendorA = null;
let vendorB = null;

before(async () => {
  const rawUri = process.env.MONGODB_URI;
  const mongoUri = rawUri.includes("/nashyol")
    ? rawUri
    : `${rawUri.replace(/\/+$/, "")}/nashyol?retryWrites=true&w=majority`;
  await mongoose.connect(mongoUri);

  adminUser = (await User.findOne({ role: { $in: ["superadmin", "admin"] } }).lean()) || {
    _id: new mongoose.Types.ObjectId(),
    name: "Test Admin",
    role: "superadmin",
  };
  testCategory = await Category.findOne().lean();
  assert.ok(testCategory, "At least one Category must exist in DB");

  whA = await Warehouse.create({
    name: `${TAG}_WH_A`,
    code: `WHA-${Date.now().toString().slice(-5)}`,
    capacity: 5000,
    currentOccupancy: 0,
    status: "active",
  });
  whB = await Warehouse.create({
    name: `${TAG}_WH_B`,
    code: `WHB-${Date.now().toString().slice(-5)}`,
    capacity: 5000,
    currentOccupancy: 0,
    status: "active",
  });
  createdIds.warehouses.push(whA._id, whB._id);

  vendorA = await Vendor.create({
    owner: new mongoose.Types.ObjectId(),
    storeName: `${TAG}_VENDOR_A`,
    ownerName: "Owner A",
    email: `${TAG.toLowerCase()}_a@test.local`,
    approvalStatus: "approved",
  });
  vendorB = await Vendor.create({
    owner: new mongoose.Types.ObjectId(),
    storeName: `${TAG}_VENDOR_B`,
    ownerName: "Owner B",
    email: `${TAG.toLowerCase()}_b@test.local`,
    approvalStatus: "approved",
  });
  createdIds.vendors.push(vendorA._id, vendorB._id);
});

after(async () => {
  // Strictly clean up ONLY records created by this test run
  await VendorPayment.deleteMany({ vendor: { $in: createdIds.vendors } });
  await VendorPurchaseHistory.deleteMany({ vendor: { $in: createdIds.vendors } });
  await Product.deleteMany({ _id: { $in: createdIds.products } });
  await Inventory.deleteMany({ _id: { $in: createdIds.inventories } });
  await Warehouse.deleteMany({ _id: { $in: createdIds.warehouses } });
  await Vendor.deleteMany({ _id: { $in: createdIds.vendors } });
  cacheService.clearAll();
  await mongoose.disconnect();
});

describe("1. Monetary Precision & Status Derivation Invariants", () => {
  it("avoids IEEE 754 floating-point drift using integer fils", () => {
    assert.equal(fromFils(toFils(0.1) + toFils(0.2)), 0.3);
    assert.equal(fromFils(toFils(199.99) * 3), 599.97);
  });

  it("derives accurate payment statuses automatically", () => {
    assert.equal(derivePaymentStatus(1000, 0), "Unpaid");
    assert.equal(derivePaymentStatus(1000, 400), "Partially Paid");
    assert.equal(derivePaymentStatus(1000, 1000), "Paid");
    assert.equal(derivePaymentStatus(1000, 1200), "Overpaid / Advance");
  });
});

describe("2. Vendor Purchases, Partial Deliveries & Cancellation", () => {
  let invPartial = null;
  let purchasePartial = null;
  let invFull = null;

  it("creates a purchase with deferred/partial receipt (stock only increases on actual receipt)", async () => {
    const res = await invokeController(createInventoryItem, {
      user: adminUser,
      body: {
        title: `${TAG}_Phone_Partial`,
        sku: `${TAG}-PARTIAL-01`,
        brand: vendorA.storeName,
        vendor: vendorA._id,
        category: testCategory._id,
        warehouse: whA.name,
        purchasedQuantity: 20,
        receivedQuantity: 0,
        purchaseStatus: "ordered",
        price: 100,
        paidAmount: 0,
        initialPaidAmount: 0,
        paymentMethod: "Bank Transfer",
        source: "vendor_purchase",
        notes: "Initial PO awaiting delivery",
      },
    });
    assert.equal(res.statusCode, 201);
    invPartial = res.body.item;
    purchasePartial = res.body.purchaseHistory;
    createdIds.inventories.push(invPartial._id);
    assert.ok(purchasePartial, "VendorPurchaseHistory must be created for vendor_purchase");
    assert.equal(invPartial.currentStock, 0, "Ordered but unreceived stock must be 0");
    assert.equal(purchasePartial.purchasedQuantity, 20);
    assert.equal(purchasePartial.receivedQuantity, 0);
    assert.equal(purchasePartial.purchaseStatus, "ordered");
  });

  it("receives partial stock (8 of 20), then remaining stock (12 of 20), rejecting over-receipt", async () => {
    const r1 = await invokeController(receiveVendorPurchaseStock, {
      user: adminUser,
      params: { id: vendorA._id.toString(), purchaseId: purchasePartial._id.toString() },
      body: { quantity: 8, notes: "First batch arrived" },
    });
    assert.equal(r1.statusCode, 200);
    assert.equal(r1.body.purchase.receivedQuantity, 8);
    assert.equal(r1.body.purchase.purchaseStatus, "partially_received");

    let freshInv = await Inventory.findById(invPartial._id);
    assert.equal(freshInv.currentStock, 8);

    // Attempt over-receipt (15 > 12 remaining) must fail
    const over = await invokeController(receiveVendorPurchaseStock, {
      user: adminUser,
      params: { id: vendorA._id.toString(), purchaseId: purchasePartial._id.toString() },
      body: { quantity: 15 },
    });
    assert.equal(over.statusCode, 400);

    // Receive remaining 12
    const r2 = await invokeController(receiveVendorPurchaseStock, {
      user: adminUser,
      params: { id: vendorA._id.toString(), purchaseId: purchasePartial._id.toString() },
      body: { quantity: 12, notes: "Final batch arrived" },
    });
    assert.equal(r2.statusCode, 200);
    assert.equal(r2.body.purchase.receivedQuantity, 20);
    assert.equal(r2.body.purchase.purchaseStatus, "received");

    freshInv = await Inventory.findById(invPartial._id);
    assert.equal(freshInv.currentStock, 20);
  });

  it("supports purchasing multiple products and purchasing from a second vendor, plus safe purchase cancellation", async () => {
    const res = await invokeController(createInventoryItem, {
      user: adminUser,
      body: {
        title: `${TAG}_Laptop_Cancel`,
        sku: `${TAG}-CANCEL-01`,
        brand: vendorB.storeName,
        vendor: vendorB._id,
        category: testCategory._id,
        warehouse: whA.name,
        purchasedQuantity: 5,
        receivedQuantity: 5,
        price: 500,
        paidAmount: 0,
        source: "vendor_purchase",
      },
    });
    assert.equal(res.statusCode, 201);
    invFull = res.body.item;
    createdIds.inventories.push(invFull._id);
    const pHist = res.body.purchaseHistory;
    assert.equal(invFull.currentStock, 5);

    const cancelRes = await invokeController(cancelVendorPurchase, {
      user: adminUser,
      params: { id: vendorB._id.toString(), purchaseId: pHist._id.toString() },
      body: { reason: "Supplier recalled batch" },
    });
    assert.equal(cancelRes.statusCode, 200);
    assert.equal(cancelRes.body.purchase.purchaseStatus, "cancelled");

    const freshInv = await Inventory.findById(invFull._id);
    assert.equal(freshInv.currentStock, 0, "Cancelled purchase must safely reverse received stock");
    assert.equal(freshInv.movements[0].movementCategory, "return_to_vendor");
  });
});

describe("3. Inventory Management, Stock Lock, Idempotency & Warehouse Transfers", () => {
  let inv = null;

  before(async () => {
    const res = await invokeController(createInventoryItem, {
      user: adminUser,
      body: {
        title: `${TAG}_Watch_Inv`,
        sku: `${TAG}-WATCH-01`,
        brand: vendorA.storeName,
        vendor: vendorA._id,
        category: testCategory._id,
        warehouse: whA.name,
        currentStock: 10,
        price: 200,
        paidAmount: 0,
        source: "inventory_direct",
      },
    });
    inv = res.body.item;
    createdIds.inventories.push(inv._id);
  });

  it("blocks direct stock and paidAmount overwrites via Inventory Edit (PUT /inventory/:id)", async () => {
    const res = await invokeController(updateInventoryItem, {
      user: adminUser,
      params: { id: inv._id.toString() },
      body: {
        title: `${TAG}_Watch_Inv_Renamed`,
        currentStock: 999,
        paidAmount: 50000,
        description: "Updated description only",
      },
    });
    assert.equal(res.statusCode, 200);
    const fresh = await Inventory.findById(inv._id);
    assert.equal(fresh.title, `${TAG}_Watch_Inv_Renamed`);
    assert.equal(fresh.currentStock, 10, "Edit MUST NOT change stock");
    assert.equal(fresh.paidAmount, 0, "Edit MUST NOT overwrite paidAmount");
  });

  it("handles Stock In (Supplier shipment -> VendorPurchaseHistory + Payment), Stock Out, negative stock prevention, damaged stock & idempotency", async () => {
    const idemKey = `IDEM-SS-${Date.now()}`;
    const r1 = await adjustInventoryStockService({
      inventoryId: inv._id,
      type: "in",
      units: 5,
      reason: "Supplier shipment",
      paymentAmount: 400,
      paymentMethod: "Bank Transfer",
      notes: "Batch #2 invoice 882",
      idempotencyKey: idemKey,
      by: adminUser.name,
      adminUserId: adminUser._id,
    });
    assert.equal(r1.duplicate, false);
    assert.equal(r1.item.currentStock, 15);
    assert.ok(r1.purchaseHistory, "Supplier shipment must create VendorPurchaseHistory");
    assert.equal(r1.purchaseHistory.paymentAmount, 400);
    assert.equal(r1.purchaseHistory.paymentMethod, "Bank Transfer");
    assert.equal(r1.purchaseHistory.notes, "Batch #2 invoice 882");
    assert.ok(r1.payment, "Paid supplier shipment must create VendorPayment");

    // Duplicate retry with same idempotencyKey MUST NOT double-add stock
    const dup = await adjustInventoryStockService({
      inventoryId: inv._id,
      type: "in",
      units: 5,
      reason: "Supplier shipment",
      idempotencyKey: idemKey,
    });
    assert.equal(dup.duplicate, true);
    assert.equal((await Inventory.findById(inv._id)).currentStock, 15);

    // Damaged stock out
    const dmg = await adjustInventoryStockService({
      inventoryId: inv._id,
      type: "out",
      units: 2,
      reason: "Damaged / Expired",
      notes: "Cracked screen in storage",
    });
    assert.equal(dmg.item.currentStock, 13);
    assert.equal(dmg.item.damagedStock, 2);

    // Negative stock prevention: attempting Stock Out of 50 > 13 must throw 400
    await assert.rejects(
      () =>
        adjustInventoryStockService({
          inventoryId: inv._id,
          type: "out",
          units: 50,
          reason: "Manual correction",
        }),
      (err) => err.statusCode === 400
    );
  });

  it("transfers warehouse stock accurately with movement logs and live occupancy sync", async () => {
    const occBeforeA = await calculateWarehouseOccupancy(whA);
    assert.ok(occBeforeA >= 13);

    const xfer = await transferWarehouseStockHelper(whA, whB);
    assert.ok(xfer.inventoryItemsMoved >= 1);

    const occAfterA = await calculateWarehouseOccupancy(whA);
    const occAfterB = await calculateWarehouseOccupancy(whB);
    assert.equal(occAfterA, 0, "Source warehouse occupancy must drop to 0 after full transfer");
    assert.equal(occAfterB, occBeforeA, "Destination warehouse occupancy must match transferred stock");
  });
});

describe("4. Product Variant Allocation Cap, Atomic Order Concurrency & Return Restock", () => {
  let invForProd = null;
  let prod = null;

  before(async () => {
    invForProd = await Inventory.create({
      title: `${TAG}_Variant_Phone`,
      sku: `${TAG}-VPHONE`,
      brand: vendorA.storeName,
      vendor: vendorA._id,
      category: testCategory._id,
      warehouse: whB.name,
      currentStock: 10,
      purchasedStock: 10,
      receivedStock: 10,
      price: 500,
    });
    createdIds.inventories.push(invForProd._id);

    prod = await Product.create({
      createdBy: adminUser._id,
      title: `${TAG}_Variant_Phone`,
      brand: vendorA.storeName,
      vendor: vendorA._id,
      category: testCategory._id,
      inventory: invForProd._id,
      purchasedStock: 10,
      stock: 10,
      variants: [
        { sku: `${TAG}-VP-BLK`, attributes: [{ name: "Color", value: "Black" }], combinationKey: "color:black", sellingPrice: 500, currentStock: 6, isActive: true },
        { sku: `${TAG}-VP-SLV`, attributes: [{ name: "Color", value: "Silver" }], combinationKey: "color:silver", sellingPrice: 520, currentStock: 4, isActive: true },
      ],
    });
    createdIds.products.push(prod._id);
    invForProd.product = prod._id;
    invForProd.isAddedToProducts = true;
    await invForProd.save();
  });

  it("prevents allocating more variant stock than available inventory (15 > 10)", async () => {
    const cap = await getAllocatableStockCap(prod, invForProd);
    assert.equal(cap, 10);
    assert.throws(
      () =>
        assertValidVariantAllocation(
          [
            { sku: "V1", currentStock: 8, isActive: true },
            { sku: "V2", currentStock: 7, isActive: true },
          ],
          cap,
          { enforceWhenZeroCap: true }
        ),
      (err) => err.statusCode === 400
    );
  });

  it("prevents concurrent overselling of the same variant (2 parallel orders for 4 units when 4 available -> exactly 1 succeeds)", async () => {
    const silverVar = prod.variants.find((v) => v.sku === `${TAG}-VP-SLV`);
    const results = await Promise.allSettled([
      deductOrderVariantStockAtomic({ productId: prod._id, variantId: silverVar._id, sku: silverVar.sku, qty: 4, orderNumber: "ORD-CONC-1" }),
      deductOrderVariantStockAtomic({ productId: prod._id, variantId: silverVar._id, sku: silverVar.sku, qty: 4, orderNumber: "ORD-CONC-2" }),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1, "Exactly one concurrent order must succeed");
    assert.equal(rejected.length, 1, "Second concurrent order must be rejected with 409");

    const refreshed = await Product.findById(prod._id);
    const refreshedSilver = refreshed.variants.id(silverVar._id);
    assert.equal(refreshedSilver.currentStock, 0, "Stock must NEVER go negative");
  });

  it("restores exact variant on order cancellation & handles damaged vs sellable returns accurately", async () => {
    const silverVar = prod.variants.find((v) => v.sku === `${TAG}-VP-SLV`);
    // Restore 2 units via order cancellation
    await restoreVariantAndInventoryStock({
      productId: prod._id,
      variantId: silverVar._id,
      sku: silverVar.sku,
      qty: 2,
      movementCategory: "order_cancellation",
      reason: "Order cancelled",
      referenceId: "ORD-CONC-1",
    });
    let refreshed = await Product.findById(prod._id);
    assert.equal(refreshed.variants.id(silverVar._id).currentStock, 2);

    // Damaged return must NOT add back to sellable variant stock, only to damagedStock & returnedStock
    await restoreVariantAndInventoryStock({
      productId: prod._id,
      variantId: silverVar._id,
      sku: silverVar.sku,
      qty: 1,
      movementCategory: "customer_return",
      reason: "Damaged customer return",
      referenceId: "RET-DMG-1",
      isDamagedReturn: true,
    });
    refreshed = await Product.findById(prod._id);
    assert.equal(refreshed.variants.id(silverVar._id).currentStock, 2, "Damaged return must not increase sellable stock");
    const freshInv = await Inventory.findById(invForProd._id);
    assert.equal(freshInv.damagedStock, 1);
    assert.equal(freshInv.returnedStock, 1);
  });
});

describe("5. Vendor Payments, Multi-Purchase Allocation, Advance, Reversals & Reconciliation", () => {
  it("computes authoritative ledger totals, multi-purchase allocations, unallocated advance, idempotency & non-destructive reversals", async () => {
    const beforeFin = await computeVendorFinancials(vendorA._id, { skipCache: true });
    const basePaid = beforeFin.totalPaid;

    // 1. Record payment with idempotency key
    const pKey = `PAY-IDEM-${Date.now()}`;
    const p1 = await invokeController(recordVendorPayment, {
      user: adminUser,
      params: { id: vendorA._id.toString() },
      body: {
        amount: 600,
        paymentMethod: "Bank Transfer",
        notes: "Partial batch settlement",
        idempotencyKey: pKey,
      },
    });
    assert.equal(p1.statusCode, 201);

    // Duplicate retry with same key must NOT create a second payment
    const p1Dup = await invokeController(recordVendorPayment, {
      user: adminUser,
      params: { id: vendorA._id.toString() },
      body: {
        amount: 600,
        paymentMethod: "Bank Transfer",
        idempotencyKey: pKey,
      },
    });
    assert.equal(p1Dup.statusCode, 200);
    assert.equal(p1Dup.body.duplicate, true);

    // Failed payment must NEVER count toward valid Total Paid
    const failedPay = await invokeController(recordVendorPayment, {
      user: adminUser,
      params: { id: vendorA._id.toString() },
      body: {
        amount: 9999,
        paymentMethod: "Cheque",
        status: "Failed",
        notes: "Bounced cheque",
      },
    });
    assert.equal(failedPay.statusCode, 201);

    let midFin = await computeVendorFinancials(vendorA._id, { skipCache: true });
    assert.equal(midFin.totalPaid, fromFils(toFils(basePaid) + toFils(600)), "Failed payment must not be counted in Total Paid");

    // 2. Non-destructive payment reversal
    const rev = await invokeController(reverseVendorPayment, {
      user: adminUser,
      params: { id: vendorA._id.toString(), paymentId: p1.body.payment._id.toString() },
      body: { reason: "Bank transfer recalled" },
    });
    assert.equal(rev.statusCode, 200);

    // Original payment MUST still exist in DB marked Reversed + reversal audit entry created
    const origAfterRev = await VendorPayment.findById(p1.body.payment._id).lean();
    assert.ok(origAfterRev, "Original transaction must NEVER be permanently deleted");
    assert.equal(origAfterRev.status, "Reversed");
    assert.equal(origAfterRev.reversalReason, "Bank transfer recalled");
    assert.ok(rev.body.reversalEntry.isReversal, "Reversal audit entry must be created");

    const afterRevFin = await computeVendorFinancials(vendorA._id, { skipCache: true });
    assert.equal(afterRevFin.totalPaid, basePaid, "Reversed payment must be excluded from Total Paid");

    // 3. Large advance payment exceeding total purchases -> Unallocated Advance > 0, Pending = 0
    const advAmt = Math.round((afterRevFin.totalPurchases + 1000) * 100) / 100;
    const advRes = await invokeController(recordVendorPayment, {
      user: adminUser,
      params: { id: vendorA._id.toString() },
      body: {
        amount: advAmt,
        paymentMethod: "Bank Transfer",
        notes: "Advance deposit for upcoming season",
      },
    });
    assert.equal(advRes.statusCode, 201);

    const advFin = await computeVendorFinancials(vendorA._id, { skipCache: true });
    assert.equal(advFin.totalPending, 0);
    assert.ok(advFin.unallocatedAdvance >= 1000, "Unallocated advance must reflect overpayment above purchase value");
  });
});
