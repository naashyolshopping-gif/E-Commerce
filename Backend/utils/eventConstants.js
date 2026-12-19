// Centralized Socket.IO Event Constants and Room Definitions
export const EVENTS = {
  // Orders
  ORDER_CREATED: "order:created",
  ORDER_UPDATED: "order:updated",
  ORDER_CANCELLED: "order:cancelled",
  ORDER_STATUS_CHANGED: "order:status-changed",
  ORDER_RETURN_REQUESTED: "order:return-requested",
  ORDER_REFUND_UPDATED: "order:refund-updated",

  // Products
  PRODUCT_CREATED: "product:created",
  PRODUCT_UPDATED: "product:updated",
  PRODUCT_DELETED: "product:deleted",
  PRODUCT_AVAILABILITY_CHANGED: "product:availability-changed",

  // Inventory
  INVENTORY_UPDATED: "inventory:updated",
  INVENTORY_LOW_STOCK: "inventory:low-stock",
  INVENTORY_OUT_OF_STOCK: "inventory:out-of-stock",

  // Vendors & Financial Ledger
  VENDOR_PAYMENT_RECORDED: "vendor:payment-recorded",
  VENDOR_PAYMENT_REVERSED: "vendor:payment-reversed",
  VENDOR_PURCHASE_CREATED: "vendor:purchase-created",
  VENDOR_PURCHASE_UPDATED: "vendor:purchase-updated",

  // Warehouses
  WAREHOUSE_UPDATED: "warehouse:updated",

  // Customers
  CUSTOMER_REGISTERED: "customer:registered",
  CUSTOMER_UPDATED: "customer:updated",

  // Reviews
  REVIEW_CREATED: "review:created",
  REVIEW_UPDATED: "review:updated",
  REVIEW_DELETED: "review:deleted",

  // Notifications
  NOTIFICATION_NEW: "notification:new",
  NOTIFICATION_READ: "notification:read",

  // Support Chat / Tickets
  SUPPORT_TICKET_CREATED: "support:ticket-created",
  SUPPORT_MESSAGE_RECEIVED: "support:message",
  SUPPORT_TICKET_UPDATED: "support:ticket-updated",

  // Shipping (SkyNet)
  SHIPMENT_UPDATED: "shipment:updated",
  SHIPMENT_BOOKED: "shipment:booked",
  SHIPMENT_BOOKING_FAILED: "shipment:booking-failed",
  SHIPMENT_BOOKING_UNKNOWN: "shipment:booking-unknown",
  SHIPMENT_LABEL_READY: "shipment:label-ready",
  SHIPMENT_COLLECTION_CONFIRMED: "shipment:collection-confirmed",
  SHIPMENT_EXCEPTION: "shipment:exception",
  SHIPMENT_DELIVERED: "shipment:delivered",

  // Legacy event aliases for backward compatibility
  LEGACY_NEW_ORDER: "new_order",
  LEGACY_ORDER_UPDATED: "order_updated",
  LEGACY_RETURN_DISPUTED: "return_disputed",
  LEGACY_NEW_NOTIFICATION: "new_notification",
  LEGACY_ADMIN_NOTIFICATION: "admin_notification",
};

export const ROOMS = {
  ADMINS: "admins",
  LEGACY_ADMIN_ROOM: "admin_room",
  customer: (customerId) => `customer:${customerId}`,
  order: (orderId) => `order:${orderId}`,
  product: (productId) => `product:${productId}`,
  vendor: (vendorId) => `vendor:${vendorId}`,
};

export default {
  EVENTS,
  ROOMS,
};
