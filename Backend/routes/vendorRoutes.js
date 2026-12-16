import express from "express";
import {
  registerVendor,
  getMyVendorProfile,
  updateMyVendorProfile,
  getAllApprovedVendors,
  getVendorDropdown,
  getVendorById,
  adminGetAllVendors,
  adminUpdateApprovalStatus,
  adminDeleteVendor,
  adminUpdateRevenue,
  adminCreateVendor,
  adminUpdateVendor,
  getVendorPayments,
  recordVendorPayment,
  reverseVendorPayment,
  getVendorPurchaseHistory,
  receiveVendorPurchaseStock,
  cancelVendorPurchase,
  getVendorReconciliation,
  updateVendorPurchasedProduct,
} from "../controllers/vendorController.js";
import { protect, authorize } from "../middlewares/authMiddleware.js";

const router = express.Router();

// ─────────────────────────────────────────
//  PUBLIC / ADMIN ROUTES
// ─────────────────────────────────────────
router.get("/dropdown", getVendorDropdown);                                                        // GET /api/vendor/dropdown
router.get("/admin/all", protect, authorize("admin", "superadmin"), adminGetAllVendors);           // GET /api/vendor/admin/all
router.get("/", getAllApprovedVendors);                                                            // GET /api/vendor
router.post("/", protect, authorize("admin", "superadmin"), adminCreateVendor);                    // POST /api/vendor
router.put("/:id", protect, authorize("admin", "superadmin"), adminUpdateVendor);                  // PUT /api/vendor/:id
router.patch("/:id", protect, authorize("admin", "superadmin"), adminUpdateVendor);                // PATCH /api/vendor/:id
router.put("/:id/status", protect, authorize("admin", "superadmin"), adminUpdateApprovalStatus);   // PUT /api/vendor/:id/status

// Authoritative Vendor Financial Ledger & Reconciliation (Protected Admin Routes)
router.get("/:id/payments", protect, authorize("admin", "superadmin"), getVendorPayments);
router.post("/:id/payments", protect, authorize("admin", "superadmin"), recordVendorPayment);
router.post("/:id/payments/:paymentId/reverse", protect, authorize("admin", "superadmin"), reverseVendorPayment);
router.delete("/:id/payments/:paymentId", protect, authorize("admin", "superadmin"), reverseVendorPayment); // Non-destructive reversal alias
router.get("/:id/reconciliation", protect, authorize("admin", "superadmin"), getVendorReconciliation);
router.put("/:id/purchased-products/:itemId", protect, authorize("admin", "superadmin"), updateVendorPurchasedProduct);

// Immutable Vendor Purchase History & Delivery/Cancellation Workflows (No edit/delete routes by design)
router.get("/:id/purchase-history", protect, authorize("admin", "superadmin"), getVendorPurchaseHistory);
router.post("/:id/purchases/:purchaseId/receive", protect, authorize("admin", "superadmin"), receiveVendorPurchaseStock);
router.post("/:id/purchases/:purchaseId/cancel", protect, authorize("admin", "superadmin"), cancelVendorPurchase);

router.delete("/:id", protect, authorize("admin", "superadmin"), adminDeleteVendor);               // DELETE /api/vendor/:id
router.get("/:id", getVendorById);                                                                 // GET /api/vendor/:id

// ─────────────────────────────────────────
//  VENDOR (logged-in) ROUTES
// ─────────────────────────────────────────
router.post("/register", protect, registerVendor);            // POST /api/vendor/register
router.get("/my-profile", protect, getMyVendorProfile);       // GET /api/vendor/my-profile
router.put("/my-profile", protect, updateMyVendorProfile);    // PUT /api/vendor/my-profile

// ─────────────────────────────────────────
//  ADMIN ROUTES
// ─────────────────────────────────────────
router.patch("/admin/:id/approval", protect, authorize("admin", "superadmin"), adminUpdateApprovalStatus);
router.patch("/admin/:id/revenue", protect, authorize("admin", "superadmin"), adminUpdateRevenue);
router.delete("/admin/:id", protect, authorize("admin", "superadmin"), adminDeleteVendor);

export default router;