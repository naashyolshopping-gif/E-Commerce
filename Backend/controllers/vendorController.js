import Vendor from "../models/Vendor.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Inventory from "../models/Inventory.js";
import Warehouse from "../models/Warehouse.js";
import VendorPayment from "../models/VendorPayment.js";
import VendorPurchaseHistory from "../models/VendorPurchaseHistory.js";
import cacheService from "../services/cacheService.js";
import {
  computeVendorFinancials,
  toFils,
  fromFils,
  roundMoney,
} from "../services/vendorFinancialService.js";
import { buildMovementEntry, calculateStockStatus } from "../services/stockService.js";
import {
  notifyVendorPaymentRecorded,
  notifyVendorPaymentReversed,
  notifyVendorPurchaseUpdated,
  notifyInventoryUpdated,
  notifyProductUpdated,
} from "../services/realtimeService.js";

// Helper to compute live sales from orders and product count
const enrichVendorsWithSalesAndProducts = async (vendors) => {
  const orders = await Order.find({ orderStatus: { $ne: "cancelled" } }).select("items").lean();
  const salesMap = {};
  for (const order of orders) {
    for (const item of (order.items || [])) {
      if (item.vendorId) {
        const vId = item.vendorId.toString();
        if (!salesMap[vId]) salesMap[vId] = { sales: 0, count: 0 };
        salesMap[vId].sales += (Number(item.price) || 0) * (Number(item.quantity) || 1);
        salesMap[vId].count += (Number(item.quantity) || 1);
      }
    }
  }

  // Create lookup maps for vendor ID and storeName (never generic ownerName)
  const vendorNameMap = {};
  for (const v of vendors) {
    const vObj = v.toObject ? v.toObject() : { ...v };
    const idStr = vObj._id ? vObj._id.toString() : "";
    if (idStr) {
      if (vObj.storeName && vObj.storeName.trim()) {
        vendorNameMap[vObj.storeName.trim().toLowerCase()] = idStr;
      }
    }
  }

  const products = await Product.find().select("variants vendor brand inventory").lean();
  let inventories = [];
  try {
    const InventoryModel = (await import("../models/Inventory.js")).default;
    inventories = await InventoryModel.find().select("brand vendor product isAddedToProducts sku").lean();
  } catch (_) {}

  const productCountMap = {};
  for (const p of products) {
    const vIds = new Set();
    if (p.vendor) {
      const pVendStr = p.vendor.toString().trim().toLowerCase();
      if (vendorNameMap[pVendStr]) {
        vIds.add(vendorNameMap[pVendStr]);
      } else if (p.vendor.toString().match(/^[0-9a-fA-F]{24}$/)) {
        vIds.add(p.vendor.toString());
      }
    }
    for (const v of (p.variants || [])) {
      if (v.currentVendor) vIds.add(v.currentVendor.toString());
    }
    for (const vId of vIds) {
      productCountMap[vId] = (productCountMap[vId] || 0) + 1;
    }
  }

  // Also include inventory products created for the vendor that are not yet in the Product catalog
  for (const inv of inventories) {
    if (inv.isAddedToProducts || inv.product) continue;
    let invVendorId = null;
    const invBrandStr = (inv.brand || "").toString().trim().toLowerCase();
    const invVendorStr = (inv.vendor || "").toString().trim().toLowerCase();
    if (invVendorStr && vendorNameMap[invVendorStr]) {
      invVendorId = vendorNameMap[invVendorStr];
    } else if (invBrandStr && vendorNameMap[invBrandStr]) {
      invVendorId = vendorNameMap[invBrandStr];
    } else if (invVendorStr && invVendorStr.match(/^[0-9a-fA-F]{24}$/)) {
      invVendorId = invVendorStr;
    }
    if (invVendorId) {
      productCountMap[invVendorId] = (productCountMap[invVendorId] || 0) + 1;
    }
  }

  return vendors.map((v) => {
    const vObj = v.toObject ? v.toObject() : { ...v };
    const vId = vObj._id.toString();
    const computedSales = salesMap[vId]?.sales || vObj.totalSales || vObj.totalRevenue || 0;
    const computedProducts = productCountMap[vId] || vObj.productsCount || vObj.productCount || 0;
    return {
      ...vObj,
      totalSales: computedSales,
      totalRevenue: computedSales,
      productCount: computedProducts,
      productsCount: computedProducts,
      salesCount: salesMap[vId]?.count || 0,
    };
  });
};

// ─────────────────────────────────────────
//  VENDOR SELF-SERVICE
// ─────────────────────────────────────────

/**
 * POST /api/vendors/register
 * Create a vendor profile for the logged-in user.
 */
export const registerVendor = async (req, res) => {
  try {
    const existing = await Vendor.findOne({ owner: req.user._id });
    if (existing) {
      return res.status(400).json({ message: "Vendor profile already exists." });
    }

    const { storeName, description, phone, email, address } = req.body;

    if (!storeName || !storeName.trim() || storeName.trim().length < 2) {
      return res.status(400).json({ message: "Store Name is required (minimum 2 characters)." });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (email && !emailRegex.test(email.trim())) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    if (phone && phone.trim()) {
      const cleanPhone = phone.trim().replace(/[\s\-()]/g, "");
      if (cleanPhone.length < 7 || !/^[+]?\d+$/.test(cleanPhone)) {
        return res.status(400).json({ message: "Please enter a valid phone number (min 7 digits)." });
      }
    }

    const vendor = await Vendor.create({
      owner: req.user._id,
      storeName: storeName.trim(),
      description,
      phone: phone ? phone.trim() : "",
      email: email ? email.trim().toLowerCase() : "",
      address,
    });

    res.status(201).json({ message: "Vendor registered successfully.", vendor });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * GET /api/vendors/my-profile
 * Get the logged-in vendor's own profile.
 */
export const getMyVendorProfile = async (req, res) => {
  try {
    const vendor = await Vendor.findOne({ owner: req.user._id }).populate(
      "owner",
      "name email"
    );

    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    res.status(200).json(vendor);
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * PUT /api/vendors/my-profile
 * Update the logged-in vendor's own profile.
 */
export const updateMyVendorProfile = async (req, res) => {
  try {
    const allowedFields = ["storeName", "description", "phone", "email", "address"];
    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const vendor = await Vendor.findOneAndUpdate(
      { owner: req.user._id },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    res.status(200).json({ message: "Profile updated.", vendor });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

// ─────────────────────────────────────────
//  PUBLIC
// ─────────────────────────────────────────

/**
 * GET /api/vendors
 * List all vendors. If admin query or general list, return vendors.
 */
export const getAllApprovedVendors = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { approvalStatus: status } : {};
    const vendors = await Vendor.find(filter)
      .populate("owner", "name email")
      .sort({ createdAt: -1 });

    const enriched = await enrichVendorsWithSalesAndProducts(vendors);
    res.status(200).json(enriched);
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * GET /api/vendors/dropdown
 * Return a lightweight vendor list for admin dropdown UIs.
 * Example response: [{ _id, storeName, email, phone, approvalStatus }]
 */
export const getVendorDropdown = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { approvalStatus: status } : { approvalStatus: "approved" };

    const vendors = await Vendor.find(filter)
      .select("_id storeName email phone approvalStatus")
      .sort({ storeName: 1 });

    res.status(200).json({
      count: vendors.length,
      vendors,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * POST /api/vendor
 * Admin create vendor directly.
 */
export const adminCreateVendor = async (req, res) => {
  try {
    const { storeName, description, phone, email, address, ownerName, license, taxId, paymentMethod, bankAccount } = req.body;

    if (!storeName || !storeName.trim() || storeName.trim().length < 2) {
      return res.status(400).json({ message: "Store Name is required (minimum 2 characters)." });
    }

    if (!ownerName || !ownerName.trim() || ownerName.trim().length < 2) {
      return res.status(400).json({ message: "Owner Name is required (minimum 2 characters)." });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !email.trim() || !emailRegex.test(email.trim())) {
      return res.status(400).json({ message: "A valid email address is required." });
    }

    if (phone && phone.trim()) {
      const cleanPhone = phone.trim().replace(/[\s\-()]/g, "");
      if (cleanPhone.length < 7 || !/^[+]?\d+$/.test(cleanPhone)) {
        return res.status(400).json({ message: "Please enter a valid phone number (min 7 digits)." });
      }
    }

    if (taxId && taxId.trim() && taxId.trim().length < 3) {
      return res.status(400).json({ message: "Tax ID must be at least 3 characters." });
    }

    let owner = null;
    const normalizedEmail = (email || "").trim().toLowerCase();

    if (normalizedEmail) {
      let existingUser = await User.findOne({ email: normalizedEmail });

      if (!existingUser) {
        existingUser = await User.create({
          name: ownerName.trim(),
          email: normalizedEmail,
          role: "vendor",
          password: "Vendor@123",
          isVerified: true,
        });
      }

      owner = existingUser._id;
    }

    const vendor = await Vendor.create({
      owner,
      storeName: storeName.trim(),
      ownerName: ownerName.trim(),
      description: description ? description.trim() : "",
      phone: phone ? phone.trim() : "",
      email: normalizedEmail,
      address: address ? address.trim() : "",
      license: license ? license.trim() : "",
      taxId: taxId ? taxId.trim() : "",
      paymentMethod: paymentMethod || "Bank Transfer",
      bankAccount: bankAccount ? bankAccount.trim() : "",
      approvalStatus: "approved",
    });

    res.status(201).json({ message: "Vendor created successfully.", vendor });
  } catch (error) {
    console.error("Admin create vendor error:", error);
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * PUT /api/vendor/:id
 * Admin update vendor details.
 */
export const adminUpdateVendor = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      storeName,
      ownerName,
      email,
      phone,
      license,
      address,
      taxId,
      description,
      approvalStatus,
      paymentMethod,
      bankAccount,
      documents,
    } = req.body;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (storeName !== undefined && (!storeName.trim() || storeName.trim().length < 2)) {
      return res.status(400).json({ message: "Store Name cannot be empty (minimum 2 characters)." });
    }

    if (ownerName !== undefined && (!ownerName.trim() || ownerName.trim().length < 2)) {
      return res.status(400).json({ message: "Owner Name cannot be empty (minimum 2 characters)." });
    }

    if (email !== undefined && (!email.trim() || !emailRegex.test(email.trim()))) {
      return res.status(400).json({ message: "A valid email address is required." });
    }

    if (phone !== undefined && phone && phone.trim()) {
      const cleanPhone = phone.trim().replace(/[\s\-()]/g, "");
      if (cleanPhone.length < 7 || !/^[+]?\d+$/.test(cleanPhone)) {
        return res.status(400).json({ message: "Please enter a valid phone number (min 7 digits)." });
      }
    }

    if (taxId !== undefined && taxId && taxId.trim() && taxId.trim().length < 3) {
      return res.status(400).json({ message: "Tax ID must be at least 3 characters." });
    }

    const updates = {};
    if (storeName !== undefined) updates.storeName = storeName.trim();
    if (ownerName !== undefined) updates.ownerName = ownerName.trim();
    if (email !== undefined) updates.email = (email || "").trim().toLowerCase();
    if (phone !== undefined) updates.phone = (phone || "").trim();
    if (license !== undefined) updates.license = (license || "").trim();
    if (address !== undefined) updates.address = (address || "").trim();
    if (taxId !== undefined) updates.taxId = (taxId || "").trim();
    if (description !== undefined) updates.description = (description || "").trim();
    if (approvalStatus !== undefined) updates.approvalStatus = approvalStatus;
    if (paymentMethod !== undefined) updates.paymentMethod = paymentMethod;
    if (bankAccount !== undefined) updates.bankAccount = (bankAccount || "").trim();
    if (Array.isArray(documents)) updates.documents = documents;

    const vendor = await Vendor.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    if ((updates.email || updates.ownerName) && vendor.owner) {
      await User.findByIdAndUpdate(vendor.owner, {
        ...(updates.ownerName ? { name: updates.ownerName } : {}),
        ...(updates.email ? { email: updates.email } : {}),
      });
    }

    res.status(200).json({ message: "Vendor updated successfully.", vendor });
  } catch (error) {
    console.error("Admin update vendor error:", error);
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * GET /api/vendors/:id
 * Get a single approved vendor by ID (public).
 */
export const getVendorById = async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id).populate("owner", "name email");

    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    const [enriched] = await enrichVendorsWithSalesAndProducts([vendor]);
    res.status(200).json(enriched);
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

// ─────────────────────────────────────────
//  ADMIN ONLY
// ─────────────────────────────────────────

/**
 * GET /api/vendors/admin/all
 * Get all vendors with any approval status (admin only).
 */
export const adminGetAllVendors = async (req, res) => {
  try {
    const { status } = req.query; // optional filter: ?status=pending
    const filter = status ? { approvalStatus: status } : {};

    const vendors = await Vendor.find(filter)
      .populate("owner", "name email")
      .sort({ createdAt: -1 });

    const enriched = await enrichVendorsWithSalesAndProducts(vendors);
    res.status(200).json(enriched);
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * PATCH /api/vendors/admin/:id/approval
 * Approve or reject a vendor (admin only).
 * Body: { status: "approved" | "rejected" } or { approvalStatus: "approved" | ... }
 */
export const adminUpdateApprovalStatus = async (req, res) => {
  try {
    const rawStatus = req.body.status || req.body.approvalStatus;
    let status = (rawStatus || "").toLowerCase();

    // Map common aliases
    if (status === "verified" || status === "active") status = "approved";
    if (status === "unverified") status = "pending";

    if (!["approved", "rejected", "pending", "suspended"].includes(status)) {
      return res.status(400).json({ message: "Invalid status value: " + rawStatus });
    }

    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      { approvalStatus: status },
      { new: true }
    );

    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    res.status(200).json({ message: `Vendor ${status}.`, vendor });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * DELETE /api/vendors/admin/:id
 * Delete a vendor profile (admin only).
 */
export const adminDeleteVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findByIdAndDelete(req.params.id);

    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    res.status(200).json({ message: "Vendor deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * PATCH /api/vendors/admin/:id/revenue
 * Manually update totalRevenue for a vendor (admin only).
 * Body: { amount: Number }
 */
export const adminUpdateRevenue = async (req, res) => {
  try {
    const { amount } = req.body;

    if (typeof amount !== "number") {
      return res.status(400).json({ message: "Amount must be a number." });
    }

    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      { $inc: { totalRevenue: amount } },
      { new: true }
    );

    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    res.status(200).json({ message: "Revenue updated.", vendor });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * GET /api/vendor/:id/payments
 * Authoritative financial summary, product allocations, payment history & reconciliation report for a vendor.
 * Supports optional query filters: method, status, search, startDate, endDate
 */
export const getVendorPayments = async (req, res) => {
  try {
    const vendorId = req.params.id;
    const { method, status, search, startDate, endDate } = req.query || {};
    const hasFilters = Boolean(method || status || search || startDate || endDate);

    const financials = await computeVendorFinancials(vendorId, { skipCache: hasFilters });

    let filteredPayments = financials.payments || [];
    if (method && method !== "All") {
      const mLower = String(method).trim().toLowerCase();
      filteredPayments = filteredPayments.filter((p) => (p.paymentMethod || "").toLowerCase() === mLower);
    }
    if (status && status !== "All") {
      const sLower = String(status).trim().toLowerCase();
      filteredPayments = filteredPayments.filter((p) => (p.status || "").toLowerCase() === sLower);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filteredPayments = filteredPayments.filter(
        (p) =>
          (p.referenceNumber || "").toLowerCase().includes(q) ||
          (p.transactionId || "").toLowerCase().includes(q) ||
          (p.productName || "").toLowerCase().includes(q) ||
          (p.sku || "").toLowerCase().includes(q) ||
          (p.notes || "").toLowerCase().includes(q)
      );
    }
    if (startDate) {
      const start = new Date(startDate);
      if (!isNaN(start.getTime())) {
        filteredPayments = filteredPayments.filter((p) => new Date(p.paymentDate || p.createdAt) >= start);
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        filteredPayments = filteredPayments.filter((p) => new Date(p.paymentDate || p.createdAt) <= end);
      }
    }

    res.status(200).json({
      ...financials,
      payments: filteredPayments,
      allPaymentsCount: (financials.payments || []).length,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Server error." });
  }
};

/**
 * GET /api/vendor/:id/reconciliation
 * Detailed financial reconciliation report comparing legacy paidAmount fields vs authoritative VendorPayment ledger.
 */
export const getVendorReconciliation = async (req, res) => {
  try {
    const financials = await computeVendorFinancials(req.params.id, { skipCache: true });
    res.status(200).json({
      success: true,
      vendorId: financials.vendorId,
      vendorName: financials.vendorName,
      totalPurchases: financials.totalPurchases,
      totalPaid: financials.totalPaid,
      totalAllocatedPaid: financials.totalAllocatedPaid,
      totalPending: financials.totalPending,
      unallocatedAdvance: financials.unallocatedAdvance,
      reconciliation: financials.reconciliation,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Server error." });
  }
};

/**
 * POST /api/vendor/:id/payments
 * Record a financial payment transaction made to a vendor.
 * Supports:
 *  - Single product/purchase payment (`productId` / `purchaseId`)
 *  - Multi-purchase allocation (`allocations: [{ productId, inventoryId, purchaseId, productName, sku, amount }]`)
 *  - General / advance payment (auto-allocated or tracked as unallocated advance)
 *  - Idempotency (`idempotencyKey` header or body) to prevent duplicate payments
 *
 * NOTE: A payment is strictly a financial event and NEVER modifies inventory stock.
 */
export const recordVendorPayment = async (req, res) => {
  try {
    const vendorId = req.params.id;
    const {
      amount,
      paymentDate,
      paymentMethod,
      referenceNumber,
      notes,
      productId,
      purchaseId,
      allocations,
      status,
      currency,
    } = req.body;

    const idempotencyKey = String(
      req.body.idempotencyKey || req.headers["x-idempotency-key"] || ""
    ).trim();

    if (idempotencyKey) {
      const existingTx = await VendorPayment.findOne({ idempotencyKey }).lean();
      if (existingTx) {
        return res.status(200).json({
          message: "Duplicate payment request detected; returning existing transaction.",
          duplicate: true,
          payment: existingTx,
        });
      }
    }

    const amountFils = toFils(amount);
    if (amountFils <= 0) {
      return res.status(400).json({ message: "Valid payment amount greater than 0 is required." });
    }
    const numericAmount = fromFils(amountFils);

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    const validMethods = ["Bank Transfer", "In Hand", "Cash & Cheques", "Credit", "Card", "Cheque", "Other"];
    const safeMethod = validMethods.includes(paymentMethod) ? paymentMethod : "Bank Transfer";

    const validStatuses = ["Paid", "Pending", "Partially Paid", "Cancelled", "Failed"];
    const safeStatus = validStatuses.includes(status) ? status : "Paid";

    let targetProduct = null;
    let targetInventory = null;
    let prodName = "";
    let prodSku = "";
    const normalizedAllocations = [];

    if (Array.isArray(allocations) && allocations.length > 0) {
      let allocatedFilsSum = 0;
      for (const alloc of allocations) {
        const aFils = toFils(alloc.amount);
        if (aFils <= 0) continue;
        allocatedFilsSum += aFils;
        normalizedAllocations.push({
          purchaseId: alloc.purchaseId || null,
          inventoryId: alloc.inventoryId || null,
          productId: alloc.productId || null,
          productName: String(alloc.productName || "").trim(),
          sku: String(alloc.sku || "").trim(),
          amount: fromFils(aFils),
        });
      }
      if (allocatedFilsSum > amountFils) {
        return res.status(400).json({
          message: `Allocated total (AED ${fromFils(allocatedFilsSum).toFixed(2)}) cannot exceed payment amount (AED ${numericAmount.toFixed(2)}).`,
        });
      }
      if (normalizedAllocations.length === 1) {
        prodName = normalizedAllocations[0].productName;
        prodSku = normalizedAllocations[0].sku;
      } else if (normalizedAllocations.length > 1) {
        prodName = `Allocated across ${normalizedAllocations.length} purchases`;
      }
    } else if (productId) {
      targetProduct = await Product.findById(productId);
      if (targetProduct) {
        prodName = typeof targetProduct.title === "object" ? (targetProduct.title?.name || "") : String(targetProduct.title || targetProduct.name || "");
        prodSku = targetProduct.variants?.[0]?.sku || targetProduct.sku || "";
        normalizedAllocations.push({
          purchaseId: purchaseId || null,
          inventoryId: targetProduct.inventory || null,
          productId: targetProduct._id,
          productName: prodName,
          sku: prodSku,
          amount: numericAmount,
        });
      } else {
        targetInventory = await Inventory.findById(productId);
        if (targetInventory) {
          prodName = targetInventory.title || targetInventory.name || "";
          prodSku = targetInventory.sku || "";
          normalizedAllocations.push({
            purchaseId: purchaseId || null,
            inventoryId: targetInventory._id,
            productId: targetInventory.product || null,
            productName: prodName,
            sku: prodSku,
            amount: numericAmount,
          });
        }
      }
    }

    const totalAllocFils = normalizedAllocations.reduce((s, a) => s + toFils(a.amount), 0);
    const unallocatedAmount = fromFils(Math.max(0, amountFils - totalAllocFils));

    const paymentRecord = await VendorPayment.create({
      vendor: vendor._id,
      product: targetProduct?._id || null,
      inventory: targetInventory?._id || targetProduct?.inventory || null,
      purchase: purchaseId || null,
      productName: prodName,
      sku: prodSku,
      amount: numericAmount,
      currency: currency || "AED",
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      paymentMethod: safeMethod,
      referenceNumber: (referenceNumber || "").trim() || `VP-${Date.now().toString().slice(-6)}`,
      notes: (notes || "").trim(),
      status: safeStatus,
      allocations: normalizedAllocations,
      unallocatedAmount,
      adminUserId: req.user?._id || null,
      recordedBy: req.user?.name || "Admin User",
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });

    cacheService.invalidateVendor(vendor._id);
    const updatedFinancials = await computeVendorFinancials(vendor._id, { skipCache: true });

    // Emit post-commit Socket.IO event to admin & vendor rooms
    notifyVendorPaymentRecorded(vendor._id, paymentRecord);

    res.status(201).json({
      message: "Payment recorded successfully.",
      payment: paymentRecord,
      summary: {
        totalPurchases: updatedFinancials.totalPurchases,
        totalPaid: updatedFinancials.totalPaid,
        totalPending: updatedFinancials.totalPending,
        unallocatedAdvance: updatedFinancials.unallocatedAdvance,
      },
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.idempotencyKey) {
      const existing = await VendorPayment.findOne({ idempotencyKey: req.body.idempotencyKey || req.headers["x-idempotency-key"] }).lean();
      if (existing) {
        return res.status(200).json({ message: "Duplicate payment request ignored.", duplicate: true, payment: existing });
      }
    }
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * POST /api/vendor/:id/payments/:paymentId/reverse
 * (Also wired to DELETE /api/vendor/:id/payments/:paymentId for backward compatibility)
 * Non-destructive payment reversal:
 *  - Preserves original payment transaction with status="Reversed"
 *  - Creates an immutable reversal audit record (`isReversal: true`)
 *  - Excludes reversed transaction from valid payment balances
 *  - Never permanently deletes financial transactions
 */
export const reverseVendorPayment = async (req, res) => {
  try {
    const { id: vendorId, paymentId } = req.params;
    const reason = String(req.body?.reason || req.query?.reason || "Reversed by administrator").trim();

    const payment = await VendorPayment.findOne({ _id: paymentId, vendor: vendorId });
    if (!payment) {
      return res.status(404).json({ message: "Payment record not found." });
    }
    if (payment.isReversal) {
      return res.status(400).json({ message: "Cannot reverse a reversal audit entry." });
    }
    if (payment.status === "Reversed") {
      return res.status(400).json({ message: "This payment transaction has already been reversed." });
    }

    const now = new Date();
    payment.status = "Reversed";
    payment.reversedAt = now;
    payment.reversalReason = reason;
    payment.reversedBy = req.user?._id || null;
    await payment.save();

    // Create linked immutable reversal audit entry
    const reversalEntry = await VendorPayment.create({
      vendor: payment.vendor,
      product: payment.product,
      inventory: payment.inventory,
      purchase: payment.purchase,
      productName: payment.productName,
      sku: payment.sku,
      amount: payment.amount,
      currency: payment.currency || "AED",
      paymentDate: now,
      paymentMethod: payment.paymentMethod,
      referenceNumber: `REV-${payment.referenceNumber || payment.transactionId || payment._id.toString().slice(-6)}`,
      notes: `Reversal of ${payment.referenceNumber || payment.transactionId}: ${reason}`,
      status: "Reversed",
      isReversal: true,
      reversedPaymentId: payment._id,
      reversedAt: now,
      reversalReason: reason,
      reversedBy: req.user?._id || null,
      adminUserId: req.user?._id || null,
      recordedBy: req.user?.name || "Admin User",
    });

    cacheService.invalidateVendor(vendorId);
    const updatedFinancials = await computeVendorFinancials(vendorId, { skipCache: true });

    notifyVendorPaymentReversed(vendorId, payment, reason);

    res.status(200).json({
      message: "Payment reversed successfully. Original record preserved for audit.",
      payment,
      reversalEntry,
      summary: {
        totalPurchases: updatedFinancials.totalPurchases,
        totalPaid: updatedFinancials.totalPaid,
        totalPending: updatedFinancials.totalPending,
        unallocatedAdvance: updatedFinancials.unallocatedAdvance,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * GET /api/vendor/:id/purchase-history
 * Read-only immutable purchase history for a vendor.
 * Populated ONLY by purchases made on the Vendor page or Stock In -> Supplier shipment adjustments on Inventory.
 * Records cannot be arbitrarily edited or deleted.
 */
export const getVendorPurchaseHistory = async (req, res) => {
  try {
    const vendorId = req.params.id;
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    const history = await VendorPurchaseHistory.find({ vendor: vendorId })
      .sort({ purchaseDate: -1, createdAt: -1 })
      .lean();

    const activeHistory = history.filter((h) => h.purchaseStatus !== "cancelled");
    const totalEntries = activeHistory.length;
    const totalUnits = activeHistory.reduce((sum, h) => sum + (Number(h.purchasedQuantity || h.quantity) || 0), 0);
    const totalReceivedUnits = activeHistory.reduce((sum, h) => sum + (Number(h.receivedQuantity ?? h.quantity) || 0), 0);
    const totalCost = fromFils(activeHistory.reduce((sum, h) => sum + toFils(h.totalCost), 0));
    const totalPaid = fromFils(activeHistory.reduce((sum, h) => sum + toFils(h.paymentAmount), 0));

    res.status(200).json({
      success: true,
      history,
      summary: {
        totalEntries,
        totalAllEntries: history.length,
        totalUnits,
        totalReceivedUnits,
        totalCost,
        totalPaid,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * POST /api/vendor/:id/purchases/:purchaseId/receive
 * Receive partial or full delivery against an existing VendorPurchaseHistory record.
 * Stock increases ONLY when goods are received.
 */
export const receiveVendorPurchaseStock = async (req, res) => {
  try {
    const { id: vendorId, purchaseId } = req.params;
    const receiveQty = Number(req.body.quantity);
    const notes = String(req.body.notes || "").trim();

    if (!Number.isFinite(receiveQty) || receiveQty <= 0) {
      return res.status(400).json({ message: "Received quantity must be greater than zero." });
    }

    const purchase = await VendorPurchaseHistory.findOne({ _id: purchaseId, vendor: vendorId });
    if (!purchase) {
      return res.status(404).json({ message: "Purchase record not found." });
    }
    if (purchase.purchaseStatus === "cancelled") {
      return res.status(400).json({ message: "Cannot receive stock for a cancelled purchase." });
    }

    const purchasedQty = Number(purchase.purchasedQuantity || purchase.quantity) || 0;
    const alreadyReceived = Number(purchase.receivedQuantity) || 0;
    const remainingToReceive = Math.max(0, purchasedQty - alreadyReceived);

    if (receiveQty > remainingToReceive) {
      return res.status(400).json({
        message: `Cannot receive ${receiveQty} units; only ${remainingToReceive} units remain undelivered on this purchase.`,
      });
    }

    const nextReceived = alreadyReceived + receiveQty;
    purchase.receivedQuantity = nextReceived;
    purchase.purchaseStatus = nextReceived >= purchasedQty ? "received" : "partially_received";
    purchase.receipts.push({
      quantity: receiveQty,
      warehouse: req.body.warehouse || purchase.warehouse || "",
      receivedAt: new Date(),
      receivedBy: req.user?.name || "Admin User",
      adminUserId: req.user?._id || null,
      notes,
    });
    await purchase.save();

    // Increase physical Inventory stock on actual receipt
    if (purchase.inventory) {
      const inv = await Inventory.findById(purchase.inventory);
      if (inv) {
        const prevQty = Number(inv.currentStock) || 0;
        inv.currentStock = prevQty + receiveQty;
        inv.receivedStock = (Number(inv.receivedStock) || 0) + receiveQty;
        inv.status = calculateStockStatus(inv.currentStock, inv.reorderPoint);
        inv.movements.unshift(
          buildMovementEntry({
            type: "in",
            movementCategory: "purchase_received",
            units: receiveQty,
            previousQuantity: prevQty,
            newQuantity: inv.currentStock,
            sku: inv.sku,
            warehouse: req.body.warehouse || inv.warehouse,
            referenceId: purchase.purchaseId || purchase.referenceNumber,
            reason: `Purchase receipt (${purchase.purchaseId || purchase.referenceNumber})`,
            notes,
            adminUserId: req.user?._id || null,
            by: req.user?.name || "Admin User",
          })
        );
        await inv.save();

        if (inv.warehouse) {
          await Warehouse.findOneAndUpdate(
            { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
            { $inc: { currentOccupancy: receiveQty } }
          ).catch(() => {});
        }
        cacheService.invalidateInventory(inv._id);
        notifyInventoryUpdated({
          inventoryId: inv._id,
          productId: inv.product || null,
          sku: inv.sku,
          currentStock: inv.currentStock,
        });
      }
    }

    cacheService.invalidateVendor(vendorId);
    notifyVendorPurchaseUpdated(vendorId, purchase);

    res.status(200).json({
      success: true,
      message: `Received ${receiveQty} unit(s). Status: ${purchase.purchaseStatus}.`,
      purchase,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * POST /api/vendor/:id/purchases/:purchaseId/cancel
 * Non-destructive purchase cancellation & stock reversal workflow.
 */
export const cancelVendorPurchase = async (req, res) => {
  try {
    const { id: vendorId, purchaseId } = req.params;
    const reason = String(req.body?.reason || "Cancelled by administrator").trim();

    const purchase = await VendorPurchaseHistory.findOne({ _id: purchaseId, vendor: vendorId });
    if (!purchase) {
      return res.status(404).json({ message: "Purchase record not found." });
    }
    if (purchase.purchaseStatus === "cancelled") {
      return res.status(400).json({ message: "Purchase is already cancelled." });
    }

    const receivedQty = Number(purchase.receivedQuantity) || 0;
    if (receivedQty > 0 && purchase.inventory) {
      const inv = await Inventory.findById(purchase.inventory);
      if (inv) {
        if ((Number(inv.currentStock) || 0) < receivedQty) {
          return res.status(400).json({
            message: `Cannot cancel purchase: ${receivedQty} units were already received, but only ${inv.currentStock} units remain in stock (some units have been sold or transferred).`,
          });
        }
        const prevQty = Number(inv.currentStock) || 0;
        inv.currentStock = prevQty - receivedQty;
        inv.purchasedStock = Math.max(0, (Number(inv.purchasedStock) || 0) - (Number(purchase.purchasedQuantity || purchase.quantity) || 0));
        inv.receivedStock = Math.max(0, (Number(inv.receivedStock) || 0) - receivedQty);
        inv.status = calculateStockStatus(inv.currentStock, inv.reorderPoint);
        inv.movements.unshift(
          buildMovementEntry({
            type: "out",
            movementCategory: "return_to_vendor",
            units: receivedQty,
            previousQuantity: prevQty,
            newQuantity: inv.currentStock,
            sku: inv.sku,
            warehouse: inv.warehouse,
            referenceId: purchase.purchaseId || purchase.referenceNumber,
            reason: `Purchase cancelled (${purchase.purchaseId || purchase.referenceNumber}): ${reason}`,
            notes: reason,
            adminUserId: req.user?._id || null,
            by: req.user?.name || "Admin User",
          })
        );
        await inv.save();

        if (inv.warehouse) {
          await Warehouse.findOneAndUpdate(
            { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
            { $inc: { currentOccupancy: -receivedQty } }
          ).catch(() => {});
        }
        cacheService.invalidateInventory(inv._id);
        notifyInventoryUpdated({
          inventoryId: inv._id,
          productId: inv.product || null,
          sku: inv.sku,
          currentStock: inv.currentStock,
        });
      }
    }

    purchase.purchaseStatus = "cancelled";
    purchase.cancelledAt = new Date();
    purchase.cancellationReason = reason;
    purchase.cancelledBy = req.user?._id || null;
    await purchase.save();

    cacheService.invalidateVendor(vendorId);
    notifyVendorPurchaseUpdated(vendorId, purchase);

    res.status(200).json({
      success: true,
      message: "Purchase cancelled and stock reversed safely.",
      purchase,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};




