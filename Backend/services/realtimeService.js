import crypto from "crypto";
import { getIO } from "../config/socket.js";
import { EVENTS, ROOMS } from "../utils/eventConstants.js";
import Notification from "../models/Notification.js";

const createPayload = (eventType, entityId, data) => ({
  eventId: crypto.randomUUID(),
  entityId: entityId ? String(entityId) : null,
  eventType,
  data,
  timestamp: new Date().toISOString(),
});

export const emitToAdmins = (event, entityId, data, legacyEvent = null) => {
  const io = getIO();
  if (!io) return;

  const payload = createPayload(event, entityId, data);
  io.to(ROOMS.ADMINS).emit(event, payload);

  // Emit legacy event only if different from the modern event name
  if (legacyEvent && legacyEvent !== event) {
    io.to(ROOMS.ADMINS).emit(legacyEvent, data);
  }
};

export const emitToCustomer = (customerId, event, entityId, data) => {
  const io = getIO();
  if (!io || !customerId) return;

  const payload = createPayload(event, entityId, data);
  io.to(ROOMS.customer(String(customerId))).emit(event, payload);
};

export const emitToRoom = (room, event, entityId, data) => {
  const io = getIO();
  if (!io || !room) return;

  const payload = createPayload(event, entityId, data);
  io.to(room).emit(event, payload);
};

export const emitBroadcast = (event, entityId, data) => {
  const io = getIO();
  if (!io) return;

  const payload = createPayload(event, entityId, data);
  io.emit(event, payload);
};

// ==========================================
// Specialized Domain Notification Helpers
// ==========================================

export const notifyOrderCreated = (order) => {
  const orderData = {
    orderId: order._id,
    orderNumber: order.orderNumber,
    totalAmount: order.totalAmount,
    orderStatus: order.orderStatus,
    customerName: order.user?.name || order.address?.fullName || "Customer",
    itemsCount: order.items?.length || 0,
    createdAt: order.createdAt || new Date(),
  };

  // 1. Emit to Admins
  emitToAdmins(
    EVENTS.ORDER_CREATED,
    order._id,
    orderData,
    EVENTS.LEGACY_NEW_ORDER
  );

  // 2. Emit to the specific Customer
  const customerId = order.user?._id || order.user;
  if (customerId) {
    emitToCustomer(
      customerId,
      EVENTS.ORDER_CREATED,
      order._id,
      orderData
    );
  }

  // 3. Emit to the order room (for active tracking pages)
  emitToRoom(
    ROOMS.order(order._id),
    EVENTS.ORDER_CREATED,
    order._id,
    orderData
  );
};

export const notifyOrderStatusChanged = (order) => {
  const orderData = {
    orderId: order._id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,
    trackingNumber: order.trackingNumber,
    carrier: order.carrier,
    estimatedDelivery: order.estimatedDelivery,
    updatedAt: order.updatedAt || new Date(),
  };

  // Emit to Admins
  emitToAdmins(
    EVENTS.ORDER_STATUS_CHANGED,
    order._id,
    orderData,
    EVENTS.LEGACY_ORDER_UPDATED
  );

  // Emit to Customer
  const customerId = order.user?._id || order.user;
  if (customerId) {
    emitToCustomer(
      customerId,
      EVENTS.ORDER_STATUS_CHANGED,
      order._id,
      orderData
    );
  }

  // Emit to Order room
  emitToRoom(
    ROOMS.order(order._id),
    EVENTS.ORDER_STATUS_CHANGED,
    order._id,
    orderData
  );
  if (order.orderNumber) {
    emitToRoom(
      ROOMS.order(order.orderNumber),
      EVENTS.ORDER_STATUS_CHANGED,
      order._id,
      orderData
    );
  }
};

export const notifyOrderCancelled = (order, reason, cancelledBy) => {
  const orderData = {
    orderId: order._id,
    orderNumber: order.orderNumber,
    orderStatus: "cancelled",
    cancellationReason: reason,
    cancelledBy,
    updatedAt: new Date(),
  };

  emitToAdmins(
    EVENTS.ORDER_CANCELLED,
    order._id,
    orderData,
    EVENTS.LEGACY_ORDER_UPDATED
  );

  const customerId = order.user?._id || order.user;
  if (customerId) {
    emitToCustomer(
      customerId,
      EVENTS.ORDER_CANCELLED,
      order._id,
      orderData
    );
  }

  emitToRoom(
    ROOMS.order(order._id),
    EVENTS.ORDER_CANCELLED,
    order._id,
    orderData
  );
};

export const notifyReturnRequested = (returnData) => {
  emitToAdmins(
    EVENTS.ORDER_RETURN_REQUESTED,
    returnData._id,
    returnData,
    EVENTS.LEGACY_RETURN_DISPUTED
  );
};

export const notifyRefundUpdated = (returnData) => {
  emitToAdmins(
    EVENTS.ORDER_REFUND_UPDATED,
    returnData._id,
    returnData
  );

  const customerId = returnData.userId?._id || returnData.userId;
  if (customerId) {
    emitToCustomer(
      customerId,
      EVENTS.ORDER_REFUND_UPDATED,
      returnData._id,
      returnData
    );
  }
};

export const notifyProductCreated = (product) => {
  const productData = {
    _id: product._id,
    title: product.title,
    price: product.price,
    category: product.category,
    images: product.images,
    isActive: product.isActive,
    variants: product.variants,
    averageRating: product.averageRating,
  };

  emitBroadcast(EVENTS.PRODUCT_CREATED, product._id, productData);
};

export const notifyProductUpdated = (product) => {
  const productData = {
    _id: product._id,
    title: product.title,
    price: product.price,
    salePrice: product.salePrice,
    category: product.category,
    images: product.images,
    isActive: product.isActive,
    variants: product.variants,
    averageRating: product.averageRating,
    totalReviews: product.totalReviews,
    modeRating: product.modeRating,
  };

  emitBroadcast(EVENTS.PRODUCT_UPDATED, product._id, productData);
  emitToRoom(ROOMS.product(product._id), EVENTS.PRODUCT_UPDATED, product._id, productData);
};

export const notifyProductDeleted = (productId) => {
  emitBroadcast(EVENTS.PRODUCT_DELETED, productId, { productId });
  emitToRoom(ROOMS.product(productId), EVENTS.PRODUCT_DELETED, productId, { productId });
};

export const notifyInventoryUpdated = ({ productId, variantId, sku, currentStock, reorderPoint, title }) => {
  const stockData = {
    productId,
    variantId,
    sku,
    currentStock,
    reorderPoint,
    title,
    isOutOfStock: currentStock <= 0,
    isLowStock: currentStock > 0 && currentStock <= (reorderPoint || 10),
  };

  // Broadcast to all storefronts & admins
  emitBroadcast(EVENTS.INVENTORY_UPDATED, productId, stockData);

  if (productId) {
    emitToRoom(ROOMS.product(productId), EVENTS.INVENTORY_UPDATED, productId, stockData);
  }

  // Trigger specialized stock alert events
  if (stockData.isOutOfStock) {
    emitToAdmins(EVENTS.INVENTORY_OUT_OF_STOCK, productId, stockData);
  } else if (stockData.isLowStock) {
    emitToAdmins(EVENTS.INVENTORY_LOW_STOCK, productId, stockData);
  }
};

export const notifyCustomerRegistered = (user) => {
  const customerData = {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt || new Date(),
  };

  emitToAdmins(EVENTS.CUSTOMER_REGISTERED, user._id, customerData);
};

export const notifyReviewCreated = (review, product) => {
  const reviewData = {
    _id: review._id,
    productId: review.productId || review.product,
    rating: review.rating,
    comment: review.comment,
    title: review.title,
    images: review.images || [],
    user: review.user,
    createdAt: review.createdAt || new Date(),
  };

  emitToAdmins(EVENTS.REVIEW_CREATED, review._id, reviewData);

  const productId = review.productId || review.product;
  if (productId) {
    emitToRoom(ROOMS.product(productId), EVENTS.REVIEW_CREATED, review._id, {
      ...reviewData,
      productRating: product?.modeRating || product?.averageRating,
      totalReviews: product?.totalReviews,
    });
  }
};

export const notifyReviewUpdated = (review, product) => {
  const reviewData = {
    _id: review._id,
    productId: review.productId || review.product,
    rating: review.rating,
    isApproved: review.isApproved,
    status: review.status,
  };

  emitToAdmins(EVENTS.REVIEW_UPDATED, review._id, reviewData);

  const productId = review.productId || review.product;
  if (productId) {
    emitToRoom(ROOMS.product(productId), EVENTS.REVIEW_UPDATED, review._id, {
      ...reviewData,
      productRating: product?.modeRating || product?.averageRating,
      totalReviews: product?.totalReviews,
    });
  }
};

export const notifyReviewDeleted = (reviewId, productId, product) => {
  emitToAdmins(EVENTS.REVIEW_DELETED, reviewId, { reviewId, productId });

  if (productId) {
    emitToRoom(ROOMS.product(productId), EVENTS.REVIEW_DELETED, reviewId, {
      reviewId,
      productId,
      productRating: product?.modeRating || product?.averageRating,
      totalReviews: product?.totalReviews,
    });
  }
};

export const notifySupportTicketCreated = (ticket) => {
  emitToAdmins(EVENTS.SUPPORT_TICKET_CREATED, ticket._id, ticket);
  const customerId = ticket.userId?._id || ticket.userId;
  if (customerId) {
    emitToCustomer(customerId, EVENTS.SUPPORT_TICKET_CREATED, ticket._id, ticket);
  }
};

export const notifySupportMessage = (ticket, latestMessage, senderRole = "user") => {
  const payload = {
    ticketId: String(ticket._id),
    ticket,
    message: latestMessage,
    senderRole,
  };

  emitToAdmins(EVENTS.SUPPORT_MESSAGE_RECEIVED, ticket._id, payload);

  const customerId = ticket.userId?._id || ticket.userId;
  if (customerId) {
    emitToCustomer(customerId, EVENTS.SUPPORT_MESSAGE_RECEIVED, ticket._id, payload);
  }
};

export const notifySupportTicketUpdated = (ticket) => {
  emitToAdmins(EVENTS.SUPPORT_TICKET_UPDATED, ticket._id, ticket);
  const customerId = ticket.userId?._id || ticket.userId;
  if (customerId) {
    emitToCustomer(customerId, EVENTS.SUPPORT_TICKET_UPDATED, ticket._id, ticket);
  }
};

/**
 * Persist notification in MongoDB and immediately push via Socket.IO
 */
export const sendRealtimeNotification = async ({
  userId = null,
  title,
  message,
  type = "system",
  link = "",
  isAdmin = false,
}) => {
  try {
    let notificationDoc = null;
    if (userId) {
      notificationDoc = await Notification.create({
        user: userId,
        title,
        message,
        type,
        link,
      });
    }

    const payload = {
      id: notificationDoc?._id || crypto.randomUUID(),
      title,
      message,
      type,
      link,
      isRead: false,
      timestamp: new Date().toISOString(),
    };

    if (isAdmin) {
      emitToAdmins(EVENTS.NOTIFICATION_NEW, payload.id, payload, EVENTS.LEGACY_NEW_NOTIFICATION);
    } else if (userId) {
      emitToCustomer(userId, EVENTS.NOTIFICATION_NEW, payload.id, payload);
    }

    return notificationDoc;
  } catch (err) {
    console.error("Failed to send real-time notification:", err);
  }
};

export const notifyVendorPaymentRecorded = (vendorId, payment) => {
  const payload = {
    vendorId: String(vendorId),
    paymentId: payment?._id ? String(payment._id) : null,
    transactionId: payment?.transactionId || "",
    amount: Number(payment?.amount) || 0,
    paymentMethod: payment?.paymentMethod || "",
    status: payment?.status || "Paid",
    paymentDate: payment?.paymentDate || new Date(),
  };
  emitToAdmins(EVENTS.VENDOR_PAYMENT_RECORDED, vendorId, payload);
  emitToRoom(ROOMS.vendor(vendorId), EVENTS.VENDOR_PAYMENT_RECORDED, vendorId, payload);
};

export const notifyVendorPaymentReversed = (vendorId, payment, reversalReason = "") => {
  const payload = {
    vendorId: String(vendorId),
    paymentId: payment?._id ? String(payment._id) : null,
    transactionId: payment?.transactionId || "",
    amount: Number(payment?.amount) || 0,
    reversalReason,
    reversedAt: new Date().toISOString(),
  };
  emitToAdmins(EVENTS.VENDOR_PAYMENT_REVERSED, vendorId, payload);
  emitToRoom(ROOMS.vendor(vendorId), EVENTS.VENDOR_PAYMENT_REVERSED, vendorId, payload);
};

export const notifyVendorPurchaseCreated = (vendorId, purchase) => {
  const payload = {
    vendorId: String(vendorId),
    purchaseId: purchase?._id ? String(purchase._id) : null,
    referenceNumber: purchase?.referenceNumber || "",
    productName: purchase?.productName || "",
    quantity: Number(purchase?.quantity) || 0,
    source: purchase?.source || "",
    purchaseStatus: purchase?.purchaseStatus || "received",
  };
  emitToAdmins(EVENTS.VENDOR_PURCHASE_CREATED, vendorId, payload);
  emitToRoom(ROOMS.vendor(vendorId), EVENTS.VENDOR_PURCHASE_CREATED, vendorId, payload);
};

export const notifyVendorPurchaseUpdated = (vendorId, purchase) => {
  const payload = {
    vendorId: String(vendorId),
    purchaseId: purchase?._id ? String(purchase._id) : null,
    receivedQuantity: Number(purchase?.receivedQuantity) || 0,
    purchaseStatus: purchase?.purchaseStatus || "",
  };
  emitToAdmins(EVENTS.VENDOR_PURCHASE_UPDATED, vendorId, payload);
  emitToRoom(ROOMS.vendor(vendorId), EVENTS.VENDOR_PURCHASE_UPDATED, vendorId, payload);
};

export const notifyWarehouseUpdated = (data) => {
  const entityId = data?.warehouseId || data?._id || null;
  emitToAdmins(EVENTS.WAREHOUSE_UPDATED, entityId, data);
};

export const notifyAdminsShippingEvent = async ({
  eventName = EVENTS.SHIPMENT_UPDATED,
  shipment,
  title,
  message,
  link = "/shipping",
  notifyCustomer = false,
  customerTitle = "",
  customerMessage = "",
}) => {
  const shipmentId = shipment?._id ? String(shipment._id) : null;
  const payload = {
    shipmentId,
    orderId: shipment?.order ? String(shipment.order?._id || shipment.order) : null,
    orderNumber: shipment?.orderNumber || "",
    internalReference: shipment?.internalReference || "",
    awbNumber: shipment?.awbNumber || "",
    bookingStatus: shipment?.bookingStatus || "",
    shipmentStatus: shipment?.shipmentStatus || "",
    provider: shipment?.provider || "skynet",
    title,
    message,
  };

  emitToAdmins(eventName, shipmentId, payload);
  if (eventName !== EVENTS.SHIPMENT_UPDATED) {
    emitToAdmins(EVENTS.SHIPMENT_UPDATED, shipmentId, payload);
  }

  try {
    const { default: User } = await import("../models/User.js");
    const admins = await User.find({ role: { $in: ["admin", "superadmin"] } }).select("_id").lean();
    for (const adm of admins) {
      sendRealtimeNotification({
        userId: adm._id,
        title: title || "Shipping Update",
        message: message || `Shipment ${payload.internalReference} updated`,
        type: "order",
        link,
      }).catch(() => {});
    }
  } catch (err) {
    console.error("Admin shipping notification error:", err.message);
  }

  if (notifyCustomer && shipment?.customer) {
    const custId = String(shipment.customer?._id || shipment.customer);
    emitToCustomer(custId, EVENTS.SHIPMENT_UPDATED, shipmentId, {
      shipmentId,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      awbNumber: payload.awbNumber,
      shipmentStatus: payload.shipmentStatus,
      provider: "SkyNet Worldwide Express",
    });
    if (customerTitle && customerMessage) {
      sendRealtimeNotification({
        userId: custId,
        title: customerTitle,
        message: customerMessage,
        type: "order",
        link: payload.orderNumber ? `/track-order?order=${payload.orderNumber}` : "/orders",
      }).catch(() => {});
    }
  }
};

export default {
  emitToAdmins,
  emitToCustomer,
  emitToRoom,
  emitBroadcast,
  notifyOrderCreated,
  notifyOrderStatusChanged,
  notifyOrderCancelled,
  notifyReturnRequested,
  notifyRefundUpdated,
  notifyProductCreated,
  notifyProductUpdated,
  notifyProductDeleted,
  notifyInventoryUpdated,
  notifyCustomerRegistered,
  notifyReviewCreated,
  notifyReviewUpdated,
  notifyReviewDeleted,
  notifySupportTicketCreated,
  notifySupportMessage,
  notifySupportTicketUpdated,
  notifyVendorPaymentRecorded,
  notifyVendorPaymentReversed,
  notifyVendorPurchaseCreated,
  notifyVendorPurchaseUpdated,
  notifyWarehouseUpdated,
  notifyAdminsShippingEvent,
  sendRealtimeNotification,
};
