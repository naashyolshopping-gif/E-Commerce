import Vendor from "../models/Vendor.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import VendorPayment from "../models/VendorPayment.js";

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
    if (status === "suspended") status = "rejected";

    if (!["approved", "rejected", "pending"].includes(status)) {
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
 * Get all payment records and financial balance for a vendor.
 */
export const getVendorPayments = async (req, res) => {
  try {
    const vendorId = req.params.id;
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    const payments = await VendorPayment.find({ vendor: vendorId })
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    const vendorIdStr = vendorId.toString().toLowerCase();
    const vendorNameStr = (vendor.storeName || "").trim().toLowerCase();

    const allProducts = await Product.find().lean();
    let allInventories = [];
    try {
      const InventoryModel = (await import("../models/Inventory.js")).default;
      allInventories = await InventoryModel.find().lean();
    } catch (_) {}

    const vendorProducts = allProducts.filter((p) => {
      const pVendorStr = (p.vendor ? p.vendor.toString() : "").toLowerCase();
      const pBrandStr = (p.brand || "").toLowerCase();
      const hasMatchingVariant = (p.variants || []).some((v) => {
        const vVendorId = (v.currentVendor ? v.currentVendor.toString() : "").toLowerCase();
        return vVendorId === vendorIdStr || (vendorNameStr && vVendorId === vendorNameStr);
      });
      return (
        hasMatchingVariant ||
        pVendorStr === vendorIdStr ||
        (vendorNameStr && (pVendorStr === vendorNameStr || pBrandStr === vendorNameStr))
      );
    });

    // Also include inventory items created for this vendor that are not yet in the Product catalog (e.g. added via Inventory + Add Product)
    const inventoryOnlyItems = allInventories.filter((inv) => {
      const invVendorStr = (inv.vendor ? inv.vendor.toString() : "").toLowerCase();
      const invBrandStr = (inv.brand || "").toLowerCase();
      const matchesVendor = (vendorIdStr && invVendorStr === vendorIdStr) ||
                            (vendorNameStr && (invVendorStr === vendorNameStr || invBrandStr === vendorNameStr));
      if (!matchesVendor) return false;
      const alreadyInCatalog = vendorProducts.some((p) => {
        const pInvId = (p.inventory ? p.inventory.toString() : "");
        const invId = inv._id.toString();
        const pSku = String(p.sku || p.variants?.[0]?.sku || "");
        return (pInvId && pInvId === invId) || (pSku && pSku === inv.sku);
      });
      return !alreadyInCatalog;
    }).map((inv) => {
      const initialIntake = inv.movements?.find(m => m.type === "in" && (m.reason?.toLowerCase().includes("initial") || m.reason?.toLowerCase().includes("intake") || m.reason?.toLowerCase().includes("supplier shipment")));
      const purchasedQty = Number(inv.purchasedStock || initialIntake?.units || inv.currentStock || 0);
      return {
        _id: inv._id,
        id: inv._id,
        title: inv.title,
        brand: inv.brand,
        vendor: inv.vendor,
        category: inv.categoryName || inv.category,
        subCategory: inv.subCategory || "",
        warehouse: inv.warehouse || "Central Warehouse",
        price: Number(inv.price || 0),
        stock: Number(inv.currentStock || 0),
        purchasedStock: purchasedQty,
        purchasedQty,
        paidAmount: Number(inv.paidAmount || 0),
        description: inv.description || "",
        images: inv.images || [],
        movements: inv.movements || [],
        variants: [],
        sku: inv.sku || "",
        isInventoryItem: true,
      };
    });

    const combinedVendorItems = [...vendorProducts, ...inventoryOnlyItems];

    let totalPurchases = 0;
    let productPaidTotal = 0;

    const enrichedProducts = combinedVendorItems.map((p) => {
      const variants = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : [];
      let totalStock = 0;
      let productTotal = 0;
      let minPrice = Infinity;
      let maxPrice = -Infinity;

      if (variants.length > 0) {
        variants.forEach((v) => {
          const vStock = Number(v.currentStock || 0);
          const vPrice = Number(v.sellingPrice != null ? v.sellingPrice : p.price || 0);
          totalStock += vStock;
          productTotal += vPrice * vStock;
          if (vPrice < minPrice) minPrice = vPrice;
          if (vPrice > maxPrice) maxPrice = vPrice;
        });
      } else {
        const pPrice = Number(p?.price || 0);
        const pStock = Number(p?.stock ?? p?.currentStock ?? 0);
        totalStock = pStock;
        productTotal = pPrice * pStock;
        minPrice = pPrice;
        maxPrice = pPrice;
      }

      if (minPrice === Infinity) {
        minPrice = Number(p?.price || 0);
        maxPrice = Number(p?.price || 0);
      }

      const priceDisplay = minPrice === maxPrice
        ? `AED ${minPrice.toFixed(2)}`
        : `AED ${minPrice.toFixed(2)} - AED ${maxPrice.toFixed(2)}`;

      const purchasedQty = Number(
        p.purchasedStock != null && p.purchasedStock > 0
          ? p.purchasedStock
          : (p.initialStock != null && p.initialStock > 0
              ? p.initialStock
              : (p.maxStock != null && p.maxStock > 0
                  ? p.maxStock
                  : totalStock))
      );

      if (purchasedQty > 0 && totalStock > 0 && purchasedQty !== totalStock) {
        const avgPrice = productTotal / totalStock;
        productTotal = Math.round(avgPrice * purchasedQty * 100) / 100;
      } else if (purchasedQty > 0 && totalStock === 0 && minPrice > 0) {
        productTotal = Math.round(minPrice * purchasedQty * 100) / 100;
      }

      const paid = Number(p.paidAmount || 0) || 0;
      const pending = Math.max(0, productTotal - paid);
      totalPurchases += productTotal;
      productPaidTotal += paid;

      const matchingInv = p.movements && p.movements.length > 0
        ? null
        : allInventories.find(inv => String(inv._id) === String(p.inventory) || (inv.sku && inv.sku === p.sku));
      const itemMovements = (p.movements && p.movements.length > 0) ? p.movements : (matchingInv?.movements || []);

      return {
        _id: p._id,
        id: p._id,
        name: typeof p.title === "object" ? (p.title?.name || "Product") : String(p.title || p.name || "Product"),
        sku: String(variants[0]?.sku || p.sku || ""),
        price: minPrice,
        priceDisplay,
        minPrice,
        maxPrice,
        stock: totalStock,
        purchasedQty,
        purchasedStock: purchasedQty,
        total: productTotal,
        totalValue: productTotal,
        paidAmount: paid,
        pendingAmount: pending,
        paymentStatus: paid >= productTotal && productTotal > 0 ? "Paid" : paid > 0 ? "Partially Paid" : "Pending",
        warehouse: p.warehouse || variants[0]?.warehouse || "Central Warehouse",
        category: typeof p.category === "object" && p.category !== null ? (p.category.name || "General") : (p.category || "General"),
        subCategory: p.subCategory || "",
        variants,
        attributes: Array.isArray(p.attributes) ? p.attributes : [],
        images: Array.isArray(p.images) ? p.images : [],
        description: p.description || "",
        movements: itemMovements,
        isInventoryItem: Boolean(p.isInventoryItem),
      };
    });

    const recordedPaymentsTotal = payments.reduce((sum, pay) => sum + (Number(pay.amount) || 0), 0);
    const totalPaid = Math.max(recordedPaymentsTotal, productPaidTotal);
    const totalPending = Math.max(0, totalPurchases - totalPaid);

    res.status(200).json({
      payments,
      totalPurchases,
      totalPaid,
      totalPending,
      products: enrichedProducts,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * POST /api/vendor/:id/payments
 * Record a payment made to a vendor (either against a specific product or general balance).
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
      status,
    } = req.body;

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: "Valid payment amount is required." });
    }

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor not found." });
    }

    let targetProduct = null;
    let prodName = "";
    let prodSku = "";

    if (productId) {
      targetProduct = await Product.findById(productId);
      if (targetProduct) {
        prodName = typeof targetProduct.title === "object" ? (targetProduct.title?.name || "") : String(targetProduct.title || targetProduct.name || "");
        prodSku = targetProduct.variants?.[0]?.sku || targetProduct.sku || "";
        targetProduct.paidAmount = (Number(targetProduct.paidAmount) || 0) + numericAmount;
        if (paymentMethod) targetProduct.paymentMethod = paymentMethod;
        await targetProduct.save();
      } else {
        try {
          const InventoryModel = (await import("../models/Inventory.js")).default;
          const targetInv = await InventoryModel.findById(productId);
          if (targetInv) {
            prodName = targetInv.title || targetInv.name || "";
            prodSku = targetInv.sku || "";
            targetInv.paidAmount = (Number(targetInv.paidAmount) || 0) + numericAmount;
            await targetInv.save();
          }
        } catch (_) {}
      }
    } else {
      // General payment: allocate to vendor's products with pending balance in order
      const vendorIdStr = vendorId.toString().toLowerCase();
      const vendorNameStr = (vendor.storeName || "").trim().toLowerCase();
      const allProducts = await Product.find();

      const vendorProds = allProducts.filter((p) => {
        const pVendorStr = (p.vendor ? p.vendor.toString() : "").toLowerCase();
        const pBrandStr = (p.brand || "").toLowerCase();
        const hasMatchingVariant = (p.variants || []).some((v) => {
          const vVendorId = (v.currentVendor ? v.currentVendor.toString() : "").toLowerCase();
          return vVendorId === vendorIdStr || (vendorNameStr && vVendorId === vendorNameStr);
        });
        return (
          hasMatchingVariant ||
          pVendorStr === vendorIdStr ||
          (vendorNameStr && (pVendorStr === vendorNameStr || pBrandStr === vendorNameStr))
        );
      });

      let remainingToAllocate = numericAmount;
      for (const p of vendorProds) {
        if (remainingToAllocate <= 0) break;
        const firstVariant = p.variants?.[0] || {};
        const price = Number(firstVariant.sellingPrice || p.price || 0) || 0;
        const stock = Number(firstVariant.currentStock ?? p.stock ?? 0) || 0;
        const productTotal = price * stock;
        const currentPaid = Number(p.paidAmount || 0) || 0;
        const pending = productTotal - currentPaid;

        if (pending > 0) {
          const allocation = Math.min(pending, remainingToAllocate);
          p.paidAmount = currentPaid + allocation;
          remainingToAllocate -= allocation;
          await p.save();
        }
      }
    }

    const paymentRecord = await VendorPayment.create({
      vendor: vendorId,
      product: targetProduct?._id || null,
      productName: prodName,
      sku: prodSku,
      amount: numericAmount,
      paymentDate: paymentDate || new Date(),
      paymentMethod: paymentMethod || "Bank Transfer",
      referenceNumber: referenceNumber || `VP-${Date.now().toString().slice(-6)}`,
      notes: notes || "",
      status: status || "Paid",
    });

    res.status(201).json({
      message: "Payment recorded successfully.",
      payment: paymentRecord,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};

/**
 * DELETE /api/vendor/:id/payments/:paymentId
 * Delete/reverse a payment record.
 */
export const deleteVendorPayment = async (req, res) => {
  try {
    const { id: vendorId, paymentId } = req.params;
    const payment = await VendorPayment.findOne({ _id: paymentId, vendor: vendorId });
    if (!payment) {
      return res.status(404).json({ message: "Payment record not found." });
    }

    if (payment.product) {
      const prod = await Product.findById(payment.product);
      if (prod) {
        prod.paidAmount = Math.max(0, (Number(prod.paidAmount) || 0) - payment.amount);
        await prod.save();
      } else {
        try {
          const InventoryModel = (await import("../models/Inventory.js")).default;
          const targetInv = await InventoryModel.findById(payment.product);
          if (targetInv) {
            targetInv.paidAmount = Math.max(0, (Number(targetInv.paidAmount) || 0) - payment.amount);
            await targetInv.save();
          }
        } catch (_) {}
      }
    }

    await VendorPayment.findByIdAndDelete(paymentId);
    res.status(200).json({ message: "Payment record deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Server error.", error: error.message });
  }
};




