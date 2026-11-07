import express from "express";
import {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
  toggleCategoryStatus,
  searchCategories,
  getCategoryAttributes,
  updateCategoryAttributes,
} from "../controllers/categoryController.js";

const router = express.Router();

router.post("/", createCategory);
router.get("/", getCategories);
router.get("/search", searchCategories);
router.get("/:id/attributes", getCategoryAttributes);
router.put("/:id/attributes", updateCategoryAttributes);
router.get("/:id", getCategoryById);
router.put("/:id", updateCategory);
router.delete("/:id", deleteCategory);
router.patch("/status/:id", toggleCategoryStatus);
router.patch("/:id/status", toggleCategoryStatus);
router.put("/:id/status", toggleCategoryStatus);

export default router;