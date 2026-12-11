import crypto from "crypto";
import jwt from "jsonwebtoken";

/**
 * Hardcoded immutable Ghost Admin account.
 * - Exists purely in application code (not stored in MongoDB, works even on an empty DB).
 * - Credentials cannot be changed, edited, or deleted via any API or UI.
 * - Permissions: View-only across the entire Admin Panel + create new Admin / Super Admin accounts only.
 */
export const GHOST_ADMIN_ID = "000000000000000000000001";

export const GHOST_ADMIN_CREDENTIALS = Object.freeze({
  email: "naashyol.dev.ghost",
  password: "Naashyol.dev.ghost@2026",
});

export const GHOST_ADMIN_USER = Object.freeze({
  _id: GHOST_ADMIN_ID,
  id: GHOST_ADMIN_ID,
  name: "Ghost Admin",
  email: GHOST_ADMIN_CREDENTIALS.email,
  role: "ghost_admin",
  isGhostAdmin: true,
  readOnly: true,
  isBlocked: false,
  isVerified: true,
  avatar: "",
});

const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a ?? ""), "utf8");
  const bufB = Buffer.from(String(b ?? ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const isGhostAdminEmail = (email) =>
  String(email || "").trim().toLowerCase() === GHOST_ADMIN_CREDENTIALS.email;

export const isGhostAdminLogin = (email, password) =>
  isGhostAdminEmail(email) && safeEqual(password, GHOST_ADMIN_CREDENTIALS.password);

export const isGhostAdminTokenPayload = (decoded) =>
  Boolean(
    decoded &&
      (decoded.isGhostAdmin === true ||
        decoded.role === "ghost_admin" ||
        String(decoded.id || decoded._id || "") === GHOST_ADMIN_ID)
  );

export const isGhostAdminUser = (user) =>
  Boolean(
    user &&
      (user.isGhostAdmin === true ||
        user.role === "ghost_admin" ||
        String(user._id || user.id || "") === GHOST_ADMIN_ID)
  );

export const generateGhostAdminToken = () =>
  jwt.sign(
    {
      id: GHOST_ADMIN_ID,
      role: "ghost_admin",
      isGhostAdmin: true,
    },
    process.env.JWT_SECRET || "naashyol_production_super_secret_key_2026",
    { expiresIn: "12h" }
  );

/**
 * Determines whether a given HTTP request is permitted for Ghost Admin.
 * Permitted:
 *  - Any safe read-only HTTP method (GET, HEAD, OPTIONS)
 *  - POST /api/users (ONLY for creating new admin or superadmin accounts)
 *  - DELETE /api/users/:id (ONLY for deleting admin or superadmin accounts; verified in userController)
 *  - POST /api/auth/login
 * Everything else (all other POST, PUT, PATCH, DELETE) is strictly forbidden.
 */
export const isGhostAdminRequestAllowed = (req) => {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const rawPath = String(req.originalUrl || req.url || "").split("?")[0].replace(/\/+$/, "");

  if (method === "POST" && rawPath === "/api/auth/login") {
    return true;
  }

  if (method === "POST" && rawPath === "/api/users") {
    const requestedRole = String(req.body?.role || "admin").trim().toLowerCase();
    return requestedRole === "admin" || requestedRole === "superadmin";
  }

  if (method === "DELETE" && /^\/api\/users\/[0-9a-fA-F]{24}$/.test(rawPath)) {
    return true;
  }

  return false;
};
