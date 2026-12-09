import express from "express";
import {
  getWarehouses,
  getWarehouseById,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
  transferWarehouseStock,
} from "../controllers/warehouseController.js";

import { protect, authorize } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.route("/")
  .get(getWarehouses)
  .post(protect, authorize("admin", "superadmin"), createWarehouse);

router.post("/:id/transfer-stock", protect, authorize("admin", "superadmin"), transferWarehouseStock);

router.route("/:id")
  .get(getWarehouseById)
  .put(protect, authorize("admin", "superadmin"), updateWarehouse)
  .delete(protect, authorize("admin", "superadmin"), deleteWarehouse);

export default router;
