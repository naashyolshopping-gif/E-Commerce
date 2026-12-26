import express from "express";

import {
  getProducts,
  getProductById,
  getFeaturedProducts,
  getOffers,
  getBrands,
  getSearchSuggestions,
  createProduct,
  updateProduct,
  deleteProduct,
  generateProductVariants,
  getProductVariants,
  updateProductVariant,
  toggleVariantStatus,
} from "../controllers/productController.js";

import { protect, authorize } from "../middlewares/authMiddleware.js";

const router = express.Router();


// ── Public Routes ──
router.get("/", getProducts);

router.get("/featured", getFeaturedProducts);

router.get("/offers", getOffers);

router.get("/brands", getBrands);

router.get("/search/suggestions", getSearchSuggestions);

router.get("/:id/variants", getProductVariants);

router.get("/:id", getProductById);


// ── Admin Routes ──
router.post("/generate-variants", protect, authorize("admin"), generateProductVariants);

router.put("/:id/variants/:variantId", protect, authorize("admin"), updateProductVariant);

router.patch("/:id/variants/:variantId/status", protect, authorize("admin"), toggleVariantStatus);

router.post("/", protect, authorize("admin"), createProduct);

router.put("/:id", protect, authorize("admin"), updateProduct);

router.delete("/:id", protect, authorize("admin"), deleteProduct);


export default router;