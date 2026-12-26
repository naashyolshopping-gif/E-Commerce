import mongoose from "mongoose";
import Vendor from "../models/Vendor.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Inventory from "../models/Inventory.js";
import Category from "../models/Category.js";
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
import {
  buildMovementEntry,
  calculateStockStatus,
  syncInventoryDeltaToLinkedProducts,
} from "../services/stockService.js";
import {
  notifyVendorPaymentRecorded,
  notifyVendorPaymentReversed,
  notifyVendorPurchaseUpdated,
  notifyInventoryUpdated,
  notifyProductUpdated,
} from "../services/realtimeService.js";

// Helper to compute live sales from orders and product count
const enrichVendorsWithSalesAndProducts = async (vendors) => {
  const [orders, products, inventories] = await Promise.all([
    Order.find({ orderStatus: { $ne: "cancelled" } }).select("items").lean(),
    Product.find().select("variants vendor brand inventory").lean(),
    Inventory.find().select("brand vendor product isAddedToProducts sku").lean().catch(() => []),
  ]);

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

    cacheService.invalidateVendor(vendor._id);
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
    const statusKey = req.query.status ? String(req.query.status).trim().toLowerCase() : "all";
    const { value: enriched, cacheStatus } = await cacheService.getOrSet(
      "vendor_list",
      `approved:${statusKey}`,
      async () => {
        const filter = req.query.status ? { approvalStatus: req.query.status } : {};
        const vendors = await Vendor.find(filter)
          .populate("owner", "name email")
          .sort({ createdAt: -1 })
          .lean();
        return enrichVendorsWithSalesAndProducts(vendors);
      },
      45000
    );

    res.setHeader("X-Cache", cacheStatus);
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
    const statusKey = req.query.status ? String(req.query.status).trim().toLowerCase() : "approved";
    const { value: payload, cacheStatus } = await cacheService.getOrSet(
      "vendor_list",
      `dropdown:${statusKey}`,
      async () => {
        const filter = req.query.status ? { approvalStatus: req.query.status } : { approvalStatus: "approved" };
        const vendors = await Vendor.find(filter)
          .select("_id storeName email phone approvalStatus")
          .sort({ storeName: 1 })
          .lean();
        return { count: vendors.length, vendors };
      },
      60000
    );

    res.setHeader("X-Cache", cacheStatus);
    res.status(200).json(payload);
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

    cacheService.invalidateVendor(vendor._id);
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

    cacheService.invalidateVendor(vendor._id);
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
    const statusKey = status ? String(status).trim().toLowerCase() : "all";

    const { value: enriched, cacheStatus } = await cacheService.getOrSet(
      "vendor_list",
      `admin_all:${statusKey}`,
      async () => {
        const filter = status ? { approvalStatus: status } : {};
        const vendors = await Vendor.find(filter)
          .populate("owner", "name email")
          .sort({ createdAt: -1 })
          .lean();
        return enrichVendorsWithSalesAndProducts(vendors);
      },
      45000
    );

    res.setHeader("X-Cache", cacheStatus);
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

    cacheService.invalidateVendor(vendor._id);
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

    cacheService.invalidateVendor(vendor._id);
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

    cacheService.invalidateVendor(vendor._id);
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

    const escapeRx = (s) => String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const vendorNameClean = String(vendor.storeName || vendor.name || "").trim();

    // Load existing history, vendor inventories, products, and valid payments in parallel
    const [existingHistory, vendorInventories, vendorProducts, vendorPayments] = await Promise.all([
      VendorPurchaseHistory.find({ vendor: vendor._id })
        .sort({ purchaseDate: -1, createdAt: -1 })
        .lean(),
      Inventory.find({
        $or: [
          { vendor: vendor._id },
          ...(vendorNameClean ? [{ brand: { $regex: new RegExp(`^${escapeRx(vendorNameClean)}$`, "i") } }] : []),
        ],
      })
        .sort({ createdAt: -1 })
        .lean(),
      Product.find({
        $or: [
          { vendor: vendor._id },
          ...(vendorNameClean ? [{ brand: { $regex: new RegExp(`^${escapeRx(vendorNameClean)}$`, "i") } }] : []),
        ],
      }).lean(),
      VendorPayment.find({
        vendor: vendor._id,
        isReversal: { $ne: true },
        status: { $nin: ["Reversed", "Cancelled", "Failed"] },
      }).lean(),
    ]);

    const productById = new Map();
    const productByInvId = new Map();
    for (const p of vendorProducts) {
      productById.set(String(p._id), p);
      if (p.inventory) productByInvId.set(String(p.inventory), p);
    }

    // Idempotent self-healing backfill for any vendor Inventory item missing its initial purchase record
    const newBackfillDocs = [];
    for (const inv of vendorInventories) {
      const invIdStr = String(inv._id);
      const invSkuLower = String(inv.sku || "").trim().toLowerCase();
      const linkedProd =
        (inv.product && productById.get(String(inv.product))) ||
        productByInvId.get(invIdStr) ||
        null;

      const relatedHistory = existingHistory.filter((h) => {
        const hInv = h.inventory ? String(h.inventory) : "";
        const hProd = h.product ? String(h.product) : "";
        const hParentSku = String(h.parentSku || "").trim().toLowerCase();
        const hSku = String(h.sku || "").trim().toLowerCase();
        if (hInv && hInv === invIdStr) return true;
        if (linkedProd && hProd && hProd === String(linkedProd._id)) return true;
        if (invSkuLower && (hParentSku === invSkuLower || hSku === invSkuLower)) return true;
        return false;
      });

      const hasInitialEntry = relatedHistory.some(
        (h) => h.source === "vendor_purchase" || h.source === "inventory_create"
      );
      if (hasInitialEntry) continue;

      const adjustedUnitsAlreadyLogged = relatedHistory
        .filter((h) => h.source === "inventory_adjust" && h.purchaseStatus !== "cancelled")
        .reduce((sum, h) => sum + (Number(h.purchasedQuantity || h.quantity) || 0), 0);

      const basePurchasedQty = Math.max(
        0,
        Number(inv.purchasedStock || inv.receivedStock || inv.currentStock || 0) - adjustedUnitsAlreadyLogged
      );
      if (basePurchasedQty <= 0) continue;

      // Resolve variants (Inventory variants first if product not linked yet, else Product variants)
      const sourceVariants =
        Array.isArray(inv.variants) && inv.variants.length > 0
          ? inv.variants
          : Array.isArray(linkedProd?.variants) && linkedProd.variants.length > 0
            ? linkedProd.variants
            : [];

      const fallbackCost =
        inv.purchaseCost != null && Number(inv.purchaseCost) >= 0
          ? Number(inv.purchaseCost)
          : linkedProd?.purchasePrice != null && Number(linkedProd.purchasePrice) >= 0
            ? Number(linkedProd.purchasePrice)
            : 0;

      const lineItems = sourceVariants
        .filter((v) => v.isActive !== false && Number(v.currentStock || 0) > 0)
        .map((v) => {
          const vQty = Number(v.currentStock || 0);
          const vCost =
            v.currentVendorPrice != null && Number(v.currentVendorPrice) >= 0
              ? roundMoney(v.currentVendorPrice)
              : roundMoney(fallbackCost);
          return {
            variantId: v._id || null,
            sku: String(v.sku || ""),
            attributes: Array.isArray(v.attributes) ? v.attributes : [],
            purchasedQuantity: vQty,
            receivedQuantity: vQty,
            unitCost: vCost,
            subtotal: roundMoney(vQty * vCost),
          };
        });

      const lineItemsQtySum = lineItems.reduce((s, li) => s + li.purchasedQuantity, 0);
      const lineItemsCostSum = roundMoney(lineItems.reduce((s, li) => s + li.subtotal, 0));

      let totalCost = roundMoney(basePurchasedQty * fallbackCost);
      if (lineItems.length > 0 && lineItemsQtySum > 0) {
        if (lineItemsQtySum === basePurchasedQty) {
          totalCost = lineItemsCostSum;
        } else {
          totalCost = roundMoney((lineItemsCostSum / lineItemsQtySum) * basePurchasedQty);
        }
      }
      const unitPrice = basePurchasedQty > 0 ? roundMoney(totalCost / basePurchasedQty) : roundMoney(fallbackCost);

      // Determine source & initial payment amount from initial movement
      const initialMov = (inv.movements || []).find((m) => m.type === "in");
      const isVendorPurchaseOrigin =
        initialMov?.movementCategory === "purchase_received" ||
        String(initialMov?.reason || "").toLowerCase().includes("supplier shipment from " + vendorNameClean.toLowerCase());
      const initialPaid = Math.max(0, roundMoney(initialMov?.paymentAmount || 0));

      try {
        const createdDoc = await VendorPurchaseHistory.create({
          vendor: vendor._id,
          vendorName: vendorNameClean || "Vendor",
          inventory: inv._id,
          product: linkedProd?._id || null,
          productName: inv.title || linkedProd?.title || "Product",
          sku: inv.sku || "",
          parentSku: inv.sku || "",
          lineItems: lineItemsQtySum === basePurchasedQty ? lineItems : [],
          warehouse: inv.warehouse || "Central Warehouse",
          quantity: basePurchasedQty,
          purchasedQuantity: basePurchasedQty,
          receivedQuantity: basePurchasedQty,
          receipts: [
            {
              quantity: basePurchasedQty,
              warehouse: inv.warehouse || "Central Warehouse",
              receivedAt: inv.createdAt || new Date(),
              receivedBy: initialMov?.by || "Admin User",
              notes: initialMov?.notes || "",
            },
          ],
          unitPrice,
          totalCost,
          currency: "AED",
          paymentAmount: initialPaid,
          paymentMethod: initialMov?.paymentMethod || "Bank Transfer",
          purchaseStatus: "received",
          source: isVendorPurchaseOrigin ? "vendor_purchase" : "inventory_create",
          reason: initialMov?.reason || (isVendorPurchaseOrigin ? "Vendor product purchase" : "Initial inventory intake"),
          notes: initialMov?.notes || "",
          recordedBy: initialMov?.by || "Admin User",
          purchaseDate: inv.createdAt || new Date(),
        });
        newBackfillDocs.push(createdDoc.toObject());
      } catch (bfErr) {
        console.error("VendorPurchaseHistory backfill skipped for", inv.sku, bfErr.message);
      }
    }

    const historyRaw =
      newBackfillDocs.length > 0
        ? await VendorPurchaseHistory.find({ vendor: vendor._id })
            .sort({ purchaseDate: -1, createdAt: -1 })
            .lean()
        : existingHistory;

    // Build authoritative paid-per-item lookup from verified VendorPayment transactions
    const paidByPurchaseId = new Map();
    const paidByInvId = new Map();
    const paidByProdId = new Map();
    const paidBySku = new Map();
    const addToMap = (map, key, fils) => {
      if (!key || fils <= 0) return;
      map.set(key, (map.get(key) || 0) + fils);
    };
    for (const pm of vendorPayments) {
      const allocs = Array.isArray(pm.allocations) && pm.allocations.length > 0 ? pm.allocations : null;
      if (allocs) {
        for (const a of allocs) {
          const f = toFils(a.amount);
          if (a.purchaseId) addToMap(paidByPurchaseId, String(a.purchaseId), f);
          else if (a.inventoryId) addToMap(paidByInvId, String(a.inventoryId), f);
          else if (a.productId) addToMap(paidByProdId, String(a.productId), f);
          else if (a.sku) addToMap(paidBySku, String(a.sku).trim().toLowerCase(), f);
        }
      } else {
        const f = toFils(pm.amount);
        if (pm.purchase) addToMap(paidByPurchaseId, String(pm.purchase), f);
        else if (pm.inventory) addToMap(paidByInvId, String(pm.inventory), f);
        else if (pm.product) addToMap(paidByProdId, String(pm.product), f);
        else if (pm.sku) addToMap(paidBySku, String(pm.sku).trim().toLowerCase(), f);
      }
    }

    // Track remaining item-level payment pool so multiple purchase rows for the same inventory don't double-count payments
    const invPoolRemaining = new Map(paidByInvId);
    const prodPoolRemaining = new Map(paidByProdId);
    const skuPoolRemaining = new Map(paidBySku);

    // Enrich chronologically oldest-first for FIFO payment attribution, then restore newest-first order
    const chronoEntries = [...historyRaw].reverse();
    const enrichedMap = new Map();

    for (const h of chronoEntries) {
      const hIdStr = String(h._id);
      const hCostFils = toFils(h.totalCost);
      let paidFils = paidByPurchaseId.get(hIdStr) || 0;

      if (h.purchaseStatus !== "cancelled") {
        const needFils = Math.max(0, hCostFils - paidFils);
        if (needFils > 0 && h.inventory) {
          const invKey = String(h.inventory);
          const avail = invPoolRemaining.get(invKey) || 0;
          const take = Math.min(needFils, avail);
          if (take > 0) {
            paidFils += take;
            invPoolRemaining.set(invKey, avail - take);
          }
        }
        const needAfterInv = Math.max(0, hCostFils - paidFils);
        if (needAfterInv > 0 && h.product) {
          const prodKey = String(h.product);
          const avail = prodPoolRemaining.get(prodKey) || 0;
          const take = Math.min(needAfterInv, avail);
          if (take > 0) {
            paidFils += take;
            prodPoolRemaining.set(prodKey, avail - take);
          }
        }
        const needAfterProd = Math.max(0, hCostFils - paidFils);
        const skuKey = String(h.parentSku || h.sku || "").trim().toLowerCase();
        if (needAfterProd > 0 && skuKey) {
          const avail = skuPoolRemaining.get(skuKey) || 0;
          const take = Math.min(needAfterProd, avail);
          if (take > 0) {
            paidFils += take;
            skuPoolRemaining.set(skuKey, avail - take);
          }
        }
      }

      const effectivePaid = paidFils > 0 ? fromFils(paidFils) : Number(h.paymentAmount || 0);
      const pendingAmount =
        h.purchaseStatus === "cancelled"
          ? 0
          : fromFils(Math.max(0, hCostFils - toFils(effectivePaid)));

      const lineItemCosts = (Array.isArray(h.lineItems) ? h.lineItems : [])
        .map((li) => Number(li.unitCost))
        .filter((n) => Number.isFinite(n) && n >= 0);
      const minUnitCost = lineItemCosts.length > 0 ? Math.min(...lineItemCosts) : Number(h.unitPrice || 0);
      const maxUnitCost = lineItemCosts.length > 0 ? Math.max(...lineItemCosts) : Number(h.unitPrice || 0);
      const unitPriceDisplay =
        minUnitCost === maxUnitCost
          ? `AED ${minUnitCost.toFixed(2)}/unit`
          : `AED ${minUnitCost.toFixed(2)} – AED ${maxUnitCost.toFixed(2)}/unit`;

      enrichedMap.set(hIdStr, {
        ...h,
        paidAmount: effectivePaid,
        pendingAmount,
        unitPriceDisplay,
      });
    }

    const history = historyRaw.map((h) => enrichedMap.get(String(h._id)) || h);
    const activeHistory = history.filter((h) => h.purchaseStatus !== "cancelled");
    const totalEntries = activeHistory.length;
    const totalUnits = activeHistory.reduce((sum, h) => sum + (Number(h.purchasedQuantity || h.quantity) || 0), 0);
    const totalReceivedUnits = activeHistory.reduce((sum, h) => sum + (Number(h.receivedQuantity ?? h.quantity) || 0), 0);
    const totalCostFils = activeHistory.reduce((sum, h) => sum + toFils(h.totalCost), 0);
    const totalCost = fromFils(totalCostFils);
    const totalPaidAtPurchase = fromFils(activeHistory.reduce((sum, h) => sum + toFils(h.paymentAmount), 0));
    const totalPaid = fromFils(activeHistory.reduce((sum, h) => sum + toFils(h.paidAmount ?? h.paymentAmount), 0));
    const totalPending = fromFils(activeHistory.reduce((sum, h) => sum + toFils(h.pendingAmount), 0));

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
        totalPaidAtPurchase,
        totalPending,
      },
    });
  } catch (error) {
    console.error("getVendorPurchaseHistory error:", error);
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

        // Sync received stock directly to linked Product and its Variants
        await syncInventoryDeltaToLinkedProducts({
          inventoryItem: inv,
          type: "in",
          qty: receiveQty,
          delta: receiveQty,
          variantId: req.body.variantId || null,
          variantSku: req.body.variantSku || "",
        });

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

        // Sync cancelled stock reversal to linked Product and its Variants
        await syncInventoryDeltaToLinkedProducts({
          inventoryItem: inv,
          type: "out",
          qty: receivedQty,
          delta: -receivedQty,
        });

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

/**
 * PUT /api/vendor/:id/purchased-products/:itemId
 * Update a vendor purchased product's details and VENDOR PURCHASE PRICE strictly separately
 * from the storefront product selling price.
 *
 * INVARIANT:
 *  - Updates ONLY `Inventory.purchaseCost`, `Product.purchasePrice`, and `Product.variants[].currentVendorPrice`.
 *  - NEVER modifies `Product.variants[].sellingPrice`, `Product.originalPrice`, `Product.offerPrice`, or `Inventory.price`.
 */
export const updateVendorPurchasedProduct = async (req, res) => {
  try {
    const { id: vendorId, itemId } = req.params;
    const {
      name,
      title,
      sku,
      category,
      subCategory,
      warehouse,
      purchasePrice,
      purchaseCost,
      price,
      paymentMethod,
      description,
      inventoryId,
      variantPurchasePrices,
    } = req.body;

    const rawPurchasePrice =
      purchasePrice !== undefined && purchasePrice !== "" && purchasePrice !== null
        ? Number(purchasePrice)
        : purchaseCost !== undefined && purchaseCost !== "" && purchaseCost !== null
          ? Number(purchaseCost)
          : price !== undefined && price !== "" && price !== null
            ? Number(price)
            : undefined;

    if (rawPurchasePrice !== undefined && (!Number.isFinite(rawPurchasePrice) || rawPurchasePrice < 0)) {
      return res.status(400).json({ message: "Valid purchase price (0 or greater) is required." });
    }

    const nextTitle = (title || name || "").trim();
    const escapeRx = (s) => String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    // Resolve category ObjectId/name if provided
    let resolvedCatDoc = null;
    if (category) {
      if (mongoose.Types.ObjectId.isValid(category)) {
        resolvedCatDoc = await Category.findById(category).lean();
      } else {
        const cleanCat = String(category).trim();
        resolvedCatDoc = await Category.findOne({
          $or: [
            { name: { $regex: new RegExp(`^${escapeRx(cleanCat)}$`, "i") } },
            { slug: { $regex: new RegExp(`^${escapeRx(cleanCat)}$`, "i") } },
          ],
        }).lean();
      }
    }

    // Locate target Product and/or Inventory document
    let invDoc = null;
    let prodDoc = null;

    if (inventoryId && mongoose.Types.ObjectId.isValid(inventoryId)) {
      invDoc = await Inventory.findById(inventoryId);
    }
    if (mongoose.Types.ObjectId.isValid(itemId)) {
      prodDoc = await Product.findById(itemId);
      if (!invDoc) {
        invDoc = await Inventory.findById(itemId);
      }
    }
    if (prodDoc && !invDoc) {
      invDoc = await Inventory.findOne({
        $or: [
          ...(prodDoc.inventory ? [{ _id: prodDoc.inventory }] : []),
          { product: prodDoc._id },
          ...(sku ? [{ sku: String(sku).trim() }] : []),
        ],
      });
    }
    if (invDoc && !prodDoc) {
      prodDoc = await Product.findOne({
        $or: [
          ...(invDoc.product ? [{ _id: invDoc.product }] : []),
          { inventory: invDoc._id },
          ...(invDoc.sku ? [{ "variants.sku": invDoc.sku }] : []),
        ],
      });
    }

    if (!invDoc && !prodDoc) {
      return res.status(404).json({ message: "Purchased product not found." });
    }

    // 1. Update Inventory document (ONLY purchaseCost — NEVER selling price `invDoc.price`)
    if (invDoc) {
      if (nextTitle) invDoc.title = nextTitle;
      if (warehouse !== undefined && String(warehouse).trim()) invDoc.warehouse = String(warehouse).trim();
      if (description !== undefined) invDoc.description = String(description ?? "");
      if (subCategory !== undefined) invDoc.subCategory = String(subCategory || "").trim();
      if (resolvedCatDoc) {
        invDoc.category = resolvedCatDoc._id;
        invDoc.categoryName = resolvedCatDoc.name;
        invDoc.categoryCode = resolvedCatDoc.code || "";
      }
      if (Array.isArray(variantPurchasePrices) && variantPurchasePrices.length > 0 && Array.isArray(invDoc.variants) && invDoc.variants.length > 0) {
        const vpById = new Map();
        const vpBySku = new Map();
        for (const entry of variantPurchasePrices) {
          const val = Number(entry?.purchasePrice ?? entry?.currentVendorPrice);
          if (!Number.isFinite(val) || val < 0) continue;
          const rounded = roundMoney(val);
          if (entry.variantId || entry._id) vpById.set(String(entry.variantId || entry._id), rounded);
          if (entry.sku) vpBySku.set(String(entry.sku).trim().toLowerCase(), rounded);
        }
        const activeInvCosts = [];
        invDoc.variants.forEach((v) => {
          const matchById = v._id ? vpById.get(String(v._id)) : undefined;
          const matchBySku = v.sku ? vpBySku.get(String(v.sku).trim().toLowerCase()) : undefined;
          const matchedCost = matchById !== undefined ? matchById : matchBySku;
          if (matchedCost !== undefined) {
            v.currentVendorPrice = matchedCost;
          } else if (rawPurchasePrice !== undefined) {
            v.currentVendorPrice = roundMoney(rawPurchasePrice);
          }
          if (v.isActive !== false && v.currentVendorPrice != null && Number(v.currentVendorPrice) >= 0) {
            activeInvCosts.push(Number(v.currentVendorPrice));
          }
        });
        invDoc.markModified("variants");
        if (activeInvCosts.length > 0) {
          invDoc.purchaseCost = roundMoney(Math.min(...activeInvCosts));
        }
      } else if (rawPurchasePrice !== undefined) {
        invDoc.purchaseCost = roundMoney(rawPurchasePrice);
        if (Array.isArray(invDoc.variants) && invDoc.variants.length > 0) {
          invDoc.variants.forEach((v) => {
            v.currentVendorPrice = roundMoney(rawPurchasePrice);
          });
          invDoc.markModified("variants");
        }
      }
      await invDoc.save();
      cacheService.invalidateInventory(invDoc._id);
      notifyInventoryUpdated({
        inventoryId: invDoc._id,
        productId: prodDoc?._id || invDoc.product || null,
        currentStock: invDoc.currentStock,
      });
    }

    // 2. Update linked Product document (ONLY purchasePrice & variants[].currentVendorPrice — NEVER sellingPrice/originalPrice/offerPrice!)
    if (prodDoc) {
      if (nextTitle) prodDoc.title = nextTitle;
      if (warehouse !== undefined && String(warehouse).trim()) {
        prodDoc.warehouse = String(warehouse).trim();
        if (Array.isArray(prodDoc.variants)) {
          prodDoc.variants.forEach((v) => {
            v.warehouse = prodDoc.warehouse;
          });
        }
      }
      if (description !== undefined) prodDoc.description = String(description ?? "");
      if (paymentMethod !== undefined && String(paymentMethod).trim()) {
        prodDoc.paymentMethod = String(paymentMethod).trim();
      }
      if (subCategory !== undefined) prodDoc.subCategory = String(subCategory || "").trim();
      if (resolvedCatDoc) prodDoc.category = resolvedCatDoc._id;
      if (Array.isArray(variantPurchasePrices) && variantPurchasePrices.length > 0 && Array.isArray(prodDoc.variants)) {
        const vpById = new Map();
        const vpBySku = new Map();
        for (const entry of variantPurchasePrices) {
          const val = Number(entry?.purchasePrice ?? entry?.currentVendorPrice);
          if (!Number.isFinite(val) || val < 0) continue;
          const rounded = roundMoney(val);
          if (entry.variantId || entry._id) vpById.set(String(entry.variantId || entry._id), rounded);
          if (entry.sku) vpBySku.set(String(entry.sku).trim().toLowerCase(), rounded);
        }
        const activeCosts = [];
        prodDoc.variants.forEach((v) => {
          const matchById = v._id ? vpById.get(String(v._id)) : undefined;
          const matchBySku = v.sku ? vpBySku.get(String(v.sku).trim().toLowerCase()) : undefined;
          const matchedCost = matchById !== undefined ? matchById : matchBySku;
          if (matchedCost !== undefined) {
            v.currentVendorPrice = matchedCost;
          } else if (rawPurchasePrice !== undefined) {
            v.currentVendorPrice = roundMoney(rawPurchasePrice);
          }
          if (v.isActive !== false && v.currentVendorPrice != null && Number(v.currentVendorPrice) >= 0) {
            activeCosts.push(Number(v.currentVendorPrice));
          }
        });
        if (activeCosts.length > 0) {
          const minCost = roundMoney(Math.min(...activeCosts));
          prodDoc.purchasePrice = minCost;
          if (invDoc) {
            invDoc.purchaseCost = minCost;
            await invDoc.save();
          }
        }
      } else if (rawPurchasePrice !== undefined) {
        const roundedCost = roundMoney(rawPurchasePrice);
        prodDoc.purchasePrice = roundedCost;
        if (Array.isArray(prodDoc.variants)) {
          prodDoc.variants.forEach((v) => {
            v.currentVendorPrice = roundedCost;
          });
        }
      }
      prodDoc.markModified("variants");
      await prodDoc.save();
      cacheService.invalidateProduct(prodDoc._id);
      notifyProductUpdated(prodDoc);
    }

    cacheService.invalidateVendor(vendorId);
    const updatedFinancials = await computeVendorFinancials(vendorId, { skipCache: true });

    res.status(200).json({
      success: true,
      message: "Vendor purchase details updated without affecting product selling price.",
      inventory: invDoc,
      product: prodDoc,
      summary: {
        totalPurchases: updatedFinancials.totalPurchases,
        totalPaid: updatedFinancials.totalPaid,
        totalPending: updatedFinancials.totalPending,
      },
    });
  } catch (error) {
    console.error("updateVendorPurchasedProduct error:", error);
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};




