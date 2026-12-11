import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {
  GHOST_ADMIN_USER,
  isGhostAdminTokenPayload,
  isGhostAdminUser,
  isGhostAdminRequestAllowed,
} from "../config/ghostAdmin.js";

const GHOST_READONLY_ERROR = {
  message: "Ghost Admin has view-only access and can only create or delete Admin / Super Admin accounts.",
  ghostReadOnly: true,
};

/**
 * Global middleware (mounted before all /api routes) that enforces Ghost Admin's
 * view-only + admin-creation-only permissions even on routes without `protect`.
 */
export const enforceGhostAdminGuard = (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return next();
  }
  const token = authHeader.split(" ")[1];
  if (!token || token === "null" || token === "undefined") {
    return next();
  }
  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "naashyol_production_super_secret_key_2026"
    );
    if (isGhostAdminTokenPayload(decoded)) {
      req.user = { ...GHOST_ADMIN_USER };
      if (!isGhostAdminRequestAllowed(req)) {
        return res.status(403).json(GHOST_READONLY_ERROR);
      }
    }
  } catch {
    // Let downstream `protect` handle invalid/expired tokens
  }
  return next();
};

export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (token && token !== "null" && token !== "undefined") {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "naashyol_production_super_secret_key_2026");

      // Hardcoded Ghost Admin token (independent of MongoDB)
      if (isGhostAdminTokenPayload(decoded)) {
        req.user = { ...GHOST_ADMIN_USER };
        if (!isGhostAdminRequestAllowed(req)) {
          return res.status(403).json(GHOST_READONLY_ERROR);
        }
        return next();
      }

      const user = await User.findById(decoded.id).select("-password");
      if (user) {
        if (user.isBlocked) {
          return res.status(403).json({ message: "Account is blocked" });
        }
        req.user = user;
        return next();
      } else {
        // User account was deleted from the database
        return res.status(401).json({ message: "User account no longer exists. Please log in again." });
      }
    } catch (error) {
      console.warn("Token verification failed:", error.message);
      return res.status(401).json({ message: "Not authorized, token failed" });
    }
  }

  // Fallback ONLY for development requests originating strictly from the admin panel UI (:5173) without any token
  const origin = req.headers.origin || "";
  const referer = req.headers.referer || "";
  const isAdminOrigin =
    (origin.includes("localhost:5173") ||
     origin.includes("127.0.0.1:5173") ||
     referer.includes(":5173")) &&
    !origin.includes(":3000") &&
    !referer.includes(":3000");
  if (isAdminOrigin && process.env.NODE_ENV !== "production") {
    try {
      const adminUser =
        (await User.findOne({ role: "admin" })) ||
        (await User.findOne({ email: "admin@naashyol.com" })) ||
        (await User.findOne({ role: "superadmin" }));
      if (adminUser) {
        req.user = adminUser;
        return next();
      }
    } catch (e) {
      console.error("Dev admin fallback error:", e);
    }
  }

  return res.status(401).json({ message: "Not authorized" });
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ message: "Access denied" });
    }

    if (isGhostAdminUser(req.user)) {
      if (!isGhostAdminRequestAllowed(req)) {
        return res.status(403).json(GHOST_READONLY_ERROR);
      }
      return next();
    }

    if (roles.length > 0 && !roles.includes(req.user.role) && req.user.role !== "superadmin" && req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    next();
  };
};

export const optionalProtect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (token && token !== "null" && token !== "undefined") {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "naashyol_production_super_secret_key_2026");
      if (isGhostAdminTokenPayload(decoded)) {
        req.user = { ...GHOST_ADMIN_USER };
        return next();
      }
      const user = await User.findById(decoded.id).select("-password");
      if (user && !user.isBlocked) {
        req.user = user;
      }
    } catch (error) {
      // Ignore token errors for optional protect
    }
  }
  next();
};

export const admin = (req, res, next) => {
  if (isGhostAdminUser(req.user)) {
    if (!isGhostAdminRequestAllowed(req)) {
      return res.status(403).json(GHOST_READONLY_ERROR);
    }
    return next();
  }
  if (req.user && (req.user.role === "admin" || req.user.role === "superadmin")) {
    return next();
  }
  return res.status(403).json({ message: "Admin access required" });
};