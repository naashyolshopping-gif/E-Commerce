import express from "express";
import {
  getInventory,
  getAvailableInventory,
  getInventoryItem,
  createInventoryItem,
  updateInventoryItem,
  adjustStock,
  deleteInventoryItem,
  restoreInventoryItem,
  resetInventoryProductStatus,
} from "../controllers/inventoryController.js";
import { protect, authorize } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.route("/")
  .get(getInventory)
  .post(protect, authorize("admin", "superadmin"), createInventoryItem);

router.get("/available", getAvailableInventory);

router.post("/:id/reset-status", protect, authorize("admin", "superadmin"), resetInventoryProductStatus);
router.post("/:id/restore", protect, authorize("admin", "superadmin"), restoreInventoryItem);

router.route("/:id")
  .get(getInventoryItem)
  .put(protect, authorize("admin", "superadmin"), updateInventoryItem)
  .delete(protect, authorize("superadmin"), deleteInventoryItem);

router.route("/:id/adjust")
  .put(protect, authorize("admin", "superadmin"), adjustStock)
  .post(protect, authorize("admin", "superadmin"), adjustStock);

export default router;
