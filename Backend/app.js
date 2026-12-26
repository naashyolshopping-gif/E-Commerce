import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import rateLimit from "express-rate-limit";
import path from "path";
import authRoutes from "./routes/authRoutes.js";
import whatsappAuthRoutes from "./routes/whatsappAuthRoutes.js";
import bannerRoutes from "./routes/bannerRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import couponRoutes from "./routes/couponRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import addressRoutes from "./routes/addressRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import attributeRoutes from "./routes/attributeRoutes.js";
import vendorStockRoutes from "./routes/vendorStockRoutes.js";
import referralRoutes from "./routes/referralRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import supportTicketRoutes from "./routes/supportTicketRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import transactionRoutes from "./routes/transactionRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import Vendor from "./routes/vendorRoutes.js";
import returnRoutes from "./routes/returnRoutes.js";
import settingRoutes from "./routes/settingRoutes.js";
import cmsRoutes from "./routes/cmsRoutes.js";
import homePageRoutes from "./routes/homePageRoutes.js";
import warehouseRoutes from "./routes/warehouseRoutes.js";
import inventoryRoutes from "./routes/inventoryRoutes.js";
import { adminShippingRouter, customerShippingRouter } from "./routes/shippingRoutes.js";
import cacheRoutes from "./routes/cacheRoutes.js";
import { enforceGhostAdminGuard } from "./middlewares/authMiddleware.js";
import { cacheSecurityAndTimingMiddleware } from "./middlewares/cacheControlMiddleware.js";
import redisService from "./services/redisService.js";

// Initialize managed Redis connection non-blockingly (graceful L1 fallback if unavailable)
redisService.init();

const app = express();

// Security middleware with cross-origin resource policy disabled for static uploads
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(compression());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
});
app.use(limiter);

// Bulletproof CORS handling for client (3000) and admin (5173) origins
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});

app.use(
  express.json({
    limit: "50mb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(morgan("dev"));

import { serveFile } from "./controllers/uploadController.js";
import { rewriteMediaUrlsDeep } from "./utils/mediaUrl.js";

// Static uploads directory with Cloudflare R2 fallback stream
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
app.get("/uploads/:filename", serveFile);
// Dedicated public media alias (mirrors /api/upload/file/:filename with CDN Cache-Control)
app.get("/api/media/file/:filename", serveFile);

// Rewrite legacy public media URLs in API JSON responses to https://media.naashyol.com/api/upload/file/
// while preserving exact filenames and excluding private documents from CDN routing.
app.use("/api", (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      return originalJson(rewriteMediaUrlsDeep(body));
    } catch {
      return originalJson(body);
    }
  };
  next();
});

// Test route
app.get("/", (req, res) => {
  res.json({ message: "Backend Running Successfully 🚀" });
});

// Enforce strict HTTP Cache-Control security headers on sensitive routes & track response duration
app.use(cacheSecurityAndTimingMiddleware);

// Enforce Ghost Admin read-only + admin-account-creation-only permissions across ALL API routes
app.use("/api", enforceGhostAdminGuard);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/auth", whatsappAuthRoutes);
app.use("/api/users", userRoutes);
app.use("/api/banners", bannerRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/attributes", attributeRoutes);
app.use("/api/vendor", Vendor);
app.use("/api/vendor-stock", vendorStockRoutes);
app.use("/api/referrals", referralRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/support-tickets", supportTicketRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/returns", returnRoutes);
app.use("/api/settings", settingRoutes);
app.use("/api/cms", cmsRoutes);
app.use("/api/cms", homePageRoutes);
app.use("/api/newsletter", homePageRoutes);
app.use("/api/warehouses", warehouseRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/admin/shipping", adminShippingRouter);
app.use("/api/shipping", customerShippingRouter);
app.use("/api/cache", cacheRoutes);

// Global Error Handling Middleware
app.use((err, req, res, next) => {
  console.error("GLOBAL ERROR:", err);
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  res.status(statusCode).json({
    message: err.message,
    stack: process.env.NODE_ENV === "production" ? null : err.stack,
  });
});

export default app;