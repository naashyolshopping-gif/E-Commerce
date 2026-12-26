import express from "express";
import asyncHandler from "express-async-handler";
import { protect, authorize } from "../middlewares/authMiddleware.js";
import cacheService from "../services/cacheService.js";
import { applyNoStoreHeaders } from "../middlewares/cacheControlMiddleware.js";

const router = express.Router();

const ALLOWED_INVALIDATION_NAMESPACES = new Set([
  "product",
  "product_list",
  "categories",
  "brands",
  "homepage",
  "banners",
  "search",
  "search_suggestions",
  "settings",
  "dashboard",
  "reports",
  "notifications",
  "inventory_list",
  "vendor_list",
  "warehouse_list",
  "cms",
  "reviews",
  "coupons",
]);

/**
 * @desc    Inspect cache health & hit/miss/latency metrics (Admin only, zero secrets exposed)
 * @route   GET /api/cache/health
 * @access  Private/Admin
 */
router.get(
  "/health",
  protect,
  authorize("admin"),
  asyncHandler(async (req, res) => {
    applyNoStoreHeaders(res);
    const health = await cacheService.getHealth();
    res.json({ success: true, ...health });
  })
);

/**
 * @desc    Trigger targeted cache invalidation by domain or namespace (Admin only, never FLUSHDB)
 * @route   POST /api/cache/invalidate
 * @access  Private/Admin
 */
router.post(
  "/invalidate",
  protect,
  authorize("admin"),
  asyncHandler(async (req, res) => {
    applyNoStoreHeaders(res);
    const { target, namespaces, productId, vendorId, inventoryId } = req.body || {};
    const invalidated = [];

    if (target) {
      switch (String(target).toLowerCase()) {
        case "products":
          cacheService.invalidateProduct(productId);
          invalidated.push("products");
          break;
        case "categories":
          cacheService.invalidateCategories();
          invalidated.push("categories");
          break;
        case "brands":
          cacheService.invalidateBrands();
          invalidated.push("brands");
          break;
        case "homepage":
          cacheService.invalidateHomePage();
          invalidated.push("homepage");
          break;
        case "banners":
          cacheService.invalidateBanners();
          invalidated.push("banners");
          break;
        case "settings":
          cacheService.invalidateSettings();
          invalidated.push("settings");
          break;
        case "orders":
          cacheService.invalidateOrders();
          invalidated.push("orders");
          break;
        case "dashboard":
        case "reports":
          cacheService.invalidateReports();
          invalidated.push("dashboard", "reports");
          break;
        case "search":
          cacheService.invalidateSearch();
          invalidated.push("search", "search_suggestions");
          break;
        case "vendor":
          cacheService.invalidateVendor(vendorId);
          invalidated.push("vendor");
          break;
        case "inventory":
          cacheService.invalidateInventory(inventoryId);
          invalidated.push("inventory");
          break;
        case "cms":
          cacheService.invalidateCms();
          invalidated.push("cms");
          break;
        case "reviews":
          cacheService.invalidateReviews();
          invalidated.push("reviews");
          break;
        case "coupons":
          cacheService.invalidateCoupons();
          invalidated.push("coupons");
          break;
        default:
          return res.status(400).json({ success: false, message: `Unsupported invalidation target: ${target}` });
      }
    }

    if (Array.isArray(namespaces)) {
      for (const ns of namespaces) {
        const clean = String(ns || "").trim();
        if (ALLOWED_INVALIDATION_NAMESPACES.has(clean)) {
          cacheService.invalidateNamespace(clean);
          invalidated.push(clean);
        }
      }
    }

    if (invalidated.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid 'target' or 'namespaces' array to invalidate.",
      });
    }

    res.json({
      success: true,
      invalidated: [...new Set(invalidated)],
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
