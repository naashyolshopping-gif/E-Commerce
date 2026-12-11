import { ROOMS } from "../utils/eventConstants.js";
import Order from "../models/Order.js";

/**
 * Socket.IO lifecycle and room handler
 */
export const registerSocketHandlers = (io) => {
  io.on("connection", (socket) => {
    const user = socket.user;
    const socketId = socket.id;

    // Auto-join rooms based on authenticated user credentials
    if (user) {
      const role = String(user.role || "").toLowerCase();
      const userId = user._id ? user._id.toString() : String(user.id);

      // Join customer private room
      socket.join(ROOMS.customer(userId));

      // Join admin rooms if authorized
      if (role === "admin" || role === "superadmin" || role === "ghost_admin") {
        socket.join(ROOMS.ADMINS);
        socket.join(ROOMS.LEGACY_ADMIN_ROOM);
      }
    }

    // Explicit room subscription: Product Room (Live stock/price updates)
    socket.on("join:product", (productId) => {
      if (productId) {
        socket.join(ROOMS.product(String(productId)));
      }
    });

    socket.on("leave:product", (productId) => {
      if (productId) {
        socket.leave(ROOMS.product(String(productId)));
      }
    });

    // Explicit room subscription: Order Room (Live tracking)
    socket.on("join:order", async (orderId) => {
      try {
        if (!orderId) return;
        const normalizedOrderId = String(orderId);

        // Security check: verify permission if user is connected
        if (socket.user) {
          const role = String(socket.user.role || "").toLowerCase();
          if (role === "admin" || role === "superadmin") {
            socket.join(ROOMS.order(normalizedOrderId));
            return;
          }

          const order = await Order.findById(normalizedOrderId).select("user").lean();
          if (order && String(order.user) === String(socket.user._id)) {
            socket.join(ROOMS.order(normalizedOrderId));
          }
        } else {
          // Allow joining by tracking number / order ID for guest orders
          socket.join(ROOMS.order(normalizedOrderId));
        }
      } catch (err) {
        console.warn(`Error joining order room ${orderId}:`, err.message);
      }
    });

    socket.on("leave:order", (orderId) => {
      if (orderId) {
        socket.leave(ROOMS.order(String(orderId)));
      }
    });

    // Explicit room subscription: Vendor Room (Authenticated Admins only)
    socket.on("join:vendor", (vendorId) => {
      const role = String(socket.user?.role || "").toLowerCase();
      if (vendorId && (role === "admin" || role === "superadmin")) {
        socket.join(ROOMS.vendor(String(vendorId)));
      }
    });

    socket.on("leave:vendor", (vendorId) => {
      if (vendorId) {
        socket.leave(ROOMS.vendor(String(vendorId)));
      }
    });

    // Authorized admin room join (never allow unauthenticated clients into admin rooms)
    socket.on("join_admin", () => {
      const role = String(socket.user?.role || "").toLowerCase();
      if (role === "admin" || role === "superadmin") {
        socket.join(ROOMS.ADMINS);
        socket.join(ROOMS.LEGACY_ADMIN_ROOM);
      }
    });

    socket.on("disconnect", () => {
      // Disconnection handling
    });
  });
};
