import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { GHOST_ADMIN_USER, isGhostAdminTokenPayload } from "../config/ghostAdmin.js";

/**
 * Socket.IO authentication middleware.
 * Verifies JWT from handshake auth token or authorization header.
 * Attaches user to socket.user if authenticated.
 * Allows guest/anonymous connections for public real-time updates (stock/product updates).
 */
export const socketAuthMiddleware = async (socket, next) => {
  try {
    let token = socket.handshake.auth?.token;

    if (!token && socket.handshake.headers?.authorization) {
      const authHeader = socket.handshake.headers.authorization;
      if (authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      } else {
        token = authHeader;
      }
    }

    if (!token && socket.handshake.query?.token) {
      token = socket.handshake.query.token;
    }

    if (!token) {
      socket.user = null;
      return next();
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "naashyol_production_super_secret_key_2026");
      if (isGhostAdminTokenPayload(decoded)) {
        socket.user = { ...GHOST_ADMIN_USER };
        return next();
      }
      const userId = decoded.id || decoded.userId || decoded._id;

      if (userId) {
        const user = await User.findById(userId).select("-password").lean();
        if (user) {
          socket.user = user;
        } else {
          socket.user = null;
        }
      } else {
        socket.user = null;
      }
    } catch (tokenErr) {
      // Invalid or expired token: allow guest connection
      socket.user = null;
    }

    return next();
  } catch (err) {
    console.error("Socket authentication middleware error:", err.message);
    socket.user = null;
    return next();
  }
};
