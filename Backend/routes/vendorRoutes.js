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
  deleteVendorPayment,
} from "../controllers/vendorController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

// ─────────────────────────────────────────
//  PUBLIC / ADMIN ROUTES
// ─────────────────────────────────────────
router.get("/dropdown", getVendorDropdown);          // GET /api/vendor/dropdown
router.get("/admin/all", adminGetAllVendors);       // GET /api/vendor/admin/all
router.get("/", getAllApprovedVendors);             // GET /api/vendor
router.post("/", adminCreateVendor);                 // POST /api/vendor
router.put("/:id", adminUpdateVendor);               // PUT /api/vendor/:id
router.patch("/:id", adminUpdateVendor);             // PATCH /api/vendor/:id
router.put("/:id/status", adminUpdateApprovalStatus); // PUT /api/vendor/:id/status
router.get("/:id/payments", getVendorPayments);        // GET /api/vendor/:id/payments
router.post("/:id/payments", recordVendorPayment);      // POST /api/vendor/:id/payments
router.delete("/:id/payments/:paymentId", deleteVendorPayment); // DELETE /api/vendor/:id/payments/:paymentId
router.delete("/:id", adminDeleteVendor);           // DELETE /api/vendor/:id
router.get("/:id", getVendorById);                  // GET /api/vendor/:id

// ─────────────────────────────────────────
//  VENDOR (logged-in) ROUTES
// ─────────────────────────────────────────
router.post("/register", protect, registerVendor);            // POST /api/vendor/register
router.get("/my-profile", protect, getMyVendorProfile);       // GET /api/vendor/my-profile
router.put("/my-profile", protect, updateMyVendorProfile);    // PUT /api/vendor/my-profile

// ─────────────────────────────────────────
//  ADMIN ROUTES
// ─────────────────────────────────────────
router.patch("/admin/:id/approval", adminUpdateApprovalStatus);
router.patch("/admin/:id/revenue", adminUpdateRevenue);
router.delete("/admin/:id", adminDeleteVendor);

export default router;