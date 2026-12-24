import express from "express";
import rateLimit from "express-rate-limit";
import { protect, authorize } from "../middlewares/authMiddleware.js";
import {
  getAdminShipments,
  createOrEnqueueOrderShipment,
  createOrEnqueueReturnShipment,
  getAdminShipmentById,
  updateShipmentCustomsAndPackages,
  getAdminShipmentTracking,
  downloadAdminShipmentLabel,
  retryAdminShipment,
  reconcileAdminShipment,
  bookAdminShipmentCollection,
  cancelAdminShipment,
  calculateInternationalRates,
  getCheckoutShippingQuote,
  getAdminShippingQueue,
  getAdminSkyNetSettings,
  updateAdminSkyNetSettings,
  getAdminSkyNetHealth,
  getCustomerOrderShipmentTracking,
  getCustomerReturnShipmentTracking,
} from "../controllers/shippingController.js";

const shippingRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many shipping API requests, please try again shortly." },
});

export const adminShippingRouter = express.Router();
adminShippingRouter.use(protect, authorize("admin", "superadmin"), shippingRateLimiter);

adminShippingRouter.get("/shipments", getAdminShipments);
adminShippingRouter.post("/shipments/from-order/:orderId", createOrEnqueueOrderShipment);
adminShippingRouter.post("/shipments/from-return/:returnId", createOrEnqueueReturnShipment);
adminShippingRouter.get("/shipments/:id", getAdminShipmentById);
adminShippingRouter.put("/shipments/:id/customs", updateShipmentCustomsAndPackages);
adminShippingRouter.get("/shipments/:id/tracking", getAdminShipmentTracking);
adminShippingRouter.get("/shipments/:id/label", downloadAdminShipmentLabel);
adminShippingRouter.post("/shipments/:id/retry", retryAdminShipment);
adminShippingRouter.post("/shipments/:id/reconcile", reconcileAdminShipment);
adminShippingRouter.post("/shipments/:id/collection", bookAdminShipmentCollection);
adminShippingRouter.post("/shipments/:id/cancel", cancelAdminShipment);
adminShippingRouter.post("/rates", calculateInternationalRates);
adminShippingRouter.get("/queue", getAdminShippingQueue);
adminShippingRouter.get("/skynet/settings", getAdminSkyNetSettings);
adminShippingRouter.put("/skynet/settings", updateAdminSkyNetSettings);
adminShippingRouter.get("/skynet/health", getAdminSkyNetHealth);

export const customerShippingRouter = express.Router();
customerShippingRouter.use(protect, shippingRateLimiter);
customerShippingRouter.get("/orders/:orderId/tracking", getCustomerOrderShipmentTracking);
customerShippingRouter.get("/returns/:returnId/tracking", getCustomerReturnShipmentTracking);
customerShippingRouter.post("/rates", calculateInternationalRates);
customerShippingRouter.post("/checkout-quote", getCheckoutShippingQuote);

export default { adminShippingRouter, customerShippingRouter };

