/**
 * Safe Database Integrity & Financial Reconciliation Script — NAASHYOL
 *
 * Usage:
 *   node scripts/reconcileDatabase.mjs --dry-run            (DEFAULT: read-only audit, zero writes)
 *   node scripts/reconcileDatabase.mjs --backup             (writes timestamped JSON backup to ./backups/)
 *   node scripts/reconcileDatabase.mjs --backup --apply     (applies ONLY non-financial structural syncs like parent stock = sum(variants); NEVER overwrites historical VendorPayment or paidAmount records)
 */
import dns from "dns";
try { dns.setServers(["8.8.8.8", "1.1.1.1"]); } catch (_) {}

import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

import Vendor from "../models/Vendor.js";
import Product from "../models/Product.js";
import Inventory from "../models/Inventory.js";
import VendorPayment from "../models/VendorPayment.js";
import VendorPurchaseHistory from "../models/VendorPurchaseHistory.js";
import { computeItemValuation } from "../services/valuationService.js";
import { toFils, fromFils, isValidPaymentTransaction } from "../services/vendorFinancialService.js";

const args = new Set(process.argv.slice(2));
const shouldBackup = args.has("--backup");
const shouldApply = args.has("--apply") && !args.has("--dry-run");
const mode = shouldApply ? "APPLY (structural-only, financial records preserved)" : "DRY-RUN (read-only)";

const rawUri = process.env.MONGODB_URI;
const mongoUri = rawUri.includes("/nashyol")
  ? rawUri
  : `${rawUri.replace(/\/+$/, "")}/nashyol?retryWrites=true&w=majority`;

await mongoose.connect(mongoUri);

const [vendors, products, inventories, payments, purchases] = await Promise.all([
  Vendor.find().lean(),
  Product.find().lean(),
  Inventory.find().lean(),
  VendorPayment.find().lean(),
  VendorPurchaseHistory.find().lean(),
]);

if (shouldBackup) {
  const backupDir = path.resolve("backups", `reconcile-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(path.join(backupDir, "vendors.json"), JSON.stringify(vendors, null, 2));
  fs.writeFileSync(path.join(backupDir, "products.json"), JSON.stringify(products, null, 2));
  fs.writeFileSync(path.join(backupDir, "inventories.json"), JSON.stringify(inventories, null, 2));
  fs.writeFileSync(path.join(backupDir, "vendorpayments.json"), JSON.stringify(payments, null, 2));
  fs.writeFileSync(path.join(backupDir, "vendorpurchasehistories.json"), JSON.stringify(purchases, null, 2));
  console.log(`Backup written to: ${backupDir}`);
}

const report = {
  mode,
  timestamp: new Date().toISOString(),
  counts: {
    vendors: vendors.length,
    products: products.length,
    inventories: inventories.length,
    vendorPayments: payments.length,
    vendorPurchaseHistories: purchases.length,
  },
  parentVariantStockMismatches: [],
  variantOverAllocations: [],
  valuationDriftItems: [],
  duplicateStockMovements: [],
  duplicatePaymentTransactions: [],
  missingVariantReferences: [],
  vendorFinancialDiscrepancies: [],
  structuralFixesApplied: 0,
};

const invById = new Map(inventories.map((i) => [String(i._id), i]));
const invByProdId = new Map(inventories.filter((i) => i.product).map((i) => [String(i.product), i]));

// 1. Audit Products & Variants vs Inventory
for (const p of products) {
  const linkedInv = (p.inventory && invById.get(String(p.inventory))) || invByProdId.get(String(p._id)) || null;
  const val = computeItemValuation(linkedInv, p);
  const activeVariants = (p.variants || []).filter((v) => v.isActive !== false);

  if ((p.variants || []).length === 0) {
    report.missingVariantReferences.push({ productId: String(p._id), title: p.title, issue: "Product has 0 variants" });
  }

  // Check parent stock === sum(active variants)
  if (p.stock != null && Number(p.stock) !== val.currentAvailableStock) {
    report.parentVariantStockMismatches.push({
      productId: String(p._id),
      title: p.title,
      storedProductStock: p.stock,
      aggregatedVariantStock: val.currentAvailableStock,
      inventoryStock: linkedInv?.currentStock ?? null,
    });
    if (shouldApply) {
      await Product.updateOne({ _id: p._id }, { $set: { stock: val.currentAvailableStock } });
      report.structuralFixesApplied++;
    }
  }

  if (linkedInv && Number(linkedInv.currentStock) !== val.currentAvailableStock) {
    report.parentVariantStockMismatches.push({
      productId: String(p._id),
      inventoryId: String(linkedInv._id),
      title: p.title,
      storedInventoryStock: linkedInv.currentStock,
      aggregatedVariantStock: val.currentAvailableStock,
    });
    if (shouldApply) {
      await Inventory.updateOne({ _id: linkedInv._id }, { $set: { currentStock: val.currentAvailableStock } });
      report.structuralFixesApplied++;
    }
  }

  // Check variant over-allocation against purchasedStock
  const purchasedCap = Number(p.purchasedStock || linkedInv?.purchasedStock || 0);
  if (purchasedCap > 0 && val.allocatedStock > purchasedCap) {
    report.variantOverAllocations.push({
      productId: String(p._id),
      title: p.title,
      allocatedStock: val.allocatedStock,
      purchasedStock: purchasedCap,
      excessUnits: val.allocatedStock - purchasedCap,
    });
  }

  // Check naive price*stock valuation drift (the AED 54,000 vs AED 8,850 class of bug)
  if (linkedInv && activeVariants.length > 1) {
    const naiveVal = fromFils(toFils(linkedInv.price || 0) * val.currentAvailableStock);
    if (Math.abs(toFils(naiveVal) - toFils(val.sellingValuation)) >= 1) {
      report.valuationDriftItems.push({
        productId: String(p._id),
        inventoryId: String(linkedInv._id),
        title: p.title,
        variantCount: activeVariants.length,
        totalUnits: val.currentAvailableStock,
        oldNaiveValuation: naiveVal,
        correctVariantValuation: val.sellingValuation,
        driftFixedByService: fromFils(toFils(naiveVal) - toFils(val.sellingValuation)),
      });
    }
  }
}

// 2. Audit duplicate stock movements (same type, units, reason within 5 seconds on same inventory)
for (const inv of inventories) {
  const movs = inv.movements || [];
  for (let i = 0; i < movs.length - 1; i++) {
    const a = movs[i];
    const b = movs[i + 1];
    const dt = Math.abs(new Date(a.date || 0) - new Date(b.date || 0));
    if (a.type === b.type && a.units === b.units && a.reason === b.reason && dt < 5000) {
      report.duplicateStockMovements.push({
        inventoryId: String(inv._id),
        title: inv.title,
        units: a.units,
        reason: a.reason,
        dates: [a.date, b.date],
      });
    }
  }
}

// 3. Audit duplicate vendor payment transactions (same vendor, amount, referenceNumber)
const seenPayKeys = new Map();
for (const pm of payments) {
  if (pm.isReversal) continue;
  const k = `${pm.vendor}|${toFils(pm.amount)}|${(pm.referenceNumber || "").trim()}`;
  if (pm.referenceNumber && seenPayKeys.has(k)) {
    report.duplicatePaymentTransactions.push({
      vendorId: String(pm.vendor),
      referenceNumber: pm.referenceNumber,
      amount: pm.amount,
      ids: [seenPayKeys.get(k), String(pm._id)],
    });
  } else if (pm.referenceNumber) {
    seenPayKeys.set(k, String(pm._id));
  }
}

// 4. Audit vendor financial discrepancies (legacy paidAmount vs valid VendorPayment ledger)
for (const v of vendors) {
  const vId = String(v._id).toLowerCase();
  const vName = (v.storeName || "").trim().toLowerCase();
  const validVp = payments.filter((p) => String(p.vendor).toLowerCase() === vId && isValidPaymentTransaction(p));
  const ledgerFils = validVp.reduce((s, p) => s + toFils(p.amount), 0);

  const vProds = products.filter((p) => String(p.vendor || "").toLowerCase() === vId || String(p.brand || "").trim().toLowerCase() === vName);
  const vInvsOnly = inventories.filter(
    (i) =>
      (String(i.vendor || "").toLowerCase() === vId || String(i.brand || "").trim().toLowerCase() === vName) &&
      !vProds.some((p) => String(p.inventory) === String(i._id) || p.variants?.[0]?.sku === i.sku)
  );
  const legacyFils =
    vProds.reduce((s, p) => s + toFils(p.paidAmount || 0), 0) +
    vInvsOnly.reduce((s, i) => s + toFils(i.paidAmount || 0), 0);

  if (Math.abs(legacyFils - ledgerFils) >= 1) {
    report.vendorFinancialDiscrepancies.push({
      vendorId: String(v._id),
      storeName: v.storeName,
      authoritativeLedgerPaid: fromFils(ledgerFils),
      legacyFieldPaidSum: fromFils(legacyFils),
      difference: fromFils(legacyFils - ledgerFils),
      action: "PRESERVED_FOR_MANUAL_APPROVAL",
    });
  }
}

console.log(JSON.stringify(report, null, 2));
await mongoose.disconnect();
