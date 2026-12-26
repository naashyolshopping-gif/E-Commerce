import { adminQueryClient } from "../lib/queryClient";

const BASE_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL.replace(/\/$/, "")}/api` : "https://naashyol-backend.onrender.com/api";

/** Retrieve stored JWT */
export const getToken = () => localStorage.getItem("token") || localStorage.getItem("adminToken");

/** Persist JWT after login */
export const setToken = (token) => {
  localStorage.setItem("token", token);
  localStorage.setItem("adminToken", token);
  localStorage.removeItem("adminLoggedOut");
};

/** Remove JWT (logout) and isolate cached admin data */
export const clearToken = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("adminToken");
  localStorage.setItem("adminLoggedOut", "true");
  clearAdminApiCache();
  try {
    adminQueryClient.clear();
  } catch {
    /* ignore */
  }
};

/** Return currently stored admin token without hardcoded fallback credentials */
export const ensureAdminToken = async () => {
  if (localStorage.getItem("adminLoggedOut") === "true") return null;
  return getToken();
};

/** Build headers, injecting Authorization when a token exists */
const buildHeaders = (extra = {}) => {
  const headers = { "Content-Type": "application/json", ...extra };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
};

// Stale-While-Revalidate (SWR) GET cache + universal in-flight deduplication + targeted invalidation
const MAX_ADMIN_CACHE_ENTRIES = 200;
const adminGetCache = new Map();
const adminInFlightGets = new Map();

/**
 * Returns { freshMs, staleMs } for safe read-heavy admin GET endpoints,
 * or null for sensitive/transactional endpoints (orders, payments, customers, auth, shipping, vendor financial ledgers).
 * Note: ALL GET endpoints still benefit from simultaneous in-flight deduplication (prevents React StrictMode double-fetches).
 */
const getAdminCachePolicy = (path) => {
  const cleanPath = String(path || "").split("?")[0];

  // Never cache sensitive/transactional/live-financial endpoints
  if (
    cleanPath.startsWith("/auth") ||
    cleanPath.startsWith("/orders") ||
    cleanPath.startsWith("/payments") ||
    cleanPath.startsWith("/transactions") ||
    cleanPath.startsWith("/users") ||
    cleanPath.startsWith("/returns") ||
    cleanPath.startsWith("/support-tickets") ||
    cleanPath.startsWith("/admin/shipping") ||
    cleanPath.startsWith("/cache") ||
    /^\/vendor\/[^/]+\/(payments|reconciliation|purchase-history)/.test(cleanPath)
  ) {
    return null;
  }

  // Semi-static catalog, config, CMS & lookup endpoints
  if (
    cleanPath.startsWith("/categories") ||
    cleanPath.startsWith("/attributes") ||
    cleanPath.startsWith("/settings") ||
    cleanPath.startsWith("/warehouses") ||
    cleanPath.startsWith("/banners") ||
    cleanPath.startsWith("/cms") ||
    cleanPath.startsWith("/coupons") ||
    cleanPath.startsWith("/reviews") ||
    cleanPath === "/referrals/settings" ||
    cleanPath === "/vendor/dropdown"
  ) {
    return { freshMs: 60_000, staleMs: 5 * 60_000 };
  }

  // Dynamic admin listings & dashboard summaries (fast SWR)
  if (
    cleanPath.startsWith("/dashboard/admin") ||
    cleanPath.startsWith("/products") ||
    cleanPath.startsWith("/inventory") ||
    cleanPath === "/vendor" ||
    cleanPath === "/vendor/admin/all" ||
    cleanPath.startsWith("/referrals") ||
    cleanPath.startsWith("/notifications/admin")
  ) {
    return { freshMs: 25_000, staleMs: 2 * 60_000 };
  }

  return null;
};

const setAdminCacheEntry = (path, data, policy) => {
  if (!policy) return;
  if (adminGetCache.has(path)) {
    adminGetCache.delete(path);
  } else if (adminGetCache.size >= MAX_ADMIN_CACHE_ENTRIES) {
    const oldestKey = adminGetCache.keys().next().value;
    if (oldestKey !== undefined) adminGetCache.delete(oldestKey);
  }
  const now = Date.now();
  adminGetCache.set(path, {
    data,
    freshUntil: now + policy.freshMs,
    staleUntil: now + policy.staleMs,
  });
};

export const invalidateAdminCachePrefixes = (prefixes = []) => {
  if (!Array.isArray(prefixes) || prefixes.length === 0) {
    adminGetCache.clear();
    return;
  }
  for (const key of adminGetCache.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      adminGetCache.delete(key);
    }
  }
};

const invalidateAdminCacheForMutation = (path) => {
  const clean = String(path || "").split("?")[0];
  if (clean.startsWith("/notifications")) {
    invalidateAdminCachePrefixes(["/notifications"]);
    return;
  }
  if (clean.startsWith("/cms")) {
    invalidateAdminCachePrefixes(["/cms", "/banners"]);
    return;
  }
  if (clean.startsWith("/banners")) {
    invalidateAdminCachePrefixes(["/banners", "/cms"]);
    return;
  }
  if (clean.startsWith("/categories") || clean.startsWith("/attributes")) {
    invalidateAdminCachePrefixes(["/categories", "/attributes", "/products", "/cms"]);
    return;
  }
  if (clean.startsWith("/settings")) {
    invalidateAdminCachePrefixes(["/settings", "/referrals/settings"]);
    return;
  }
  if (clean.startsWith("/coupons")) {
    invalidateAdminCachePrefixes(["/coupons"]);
    return;
  }
  if (clean.startsWith("/reviews")) {
    invalidateAdminCachePrefixes(["/reviews", "/products"]);
    return;
  }
  if (clean.startsWith("/referrals")) {
    invalidateAdminCachePrefixes(["/referrals", "/coupons"]);
    return;
  }
  if (clean.startsWith("/warehouses")) {
    invalidateAdminCachePrefixes(["/warehouses", "/inventory", "/dashboard"]);
    return;
  }
  if (clean.startsWith("/vendor")) {
    invalidateAdminCachePrefixes(["/vendor", "/inventory", "/products", "/dashboard"]);
    return;
  }
  if (clean.startsWith("/inventory") || clean.startsWith("/vendor-stock")) {
    invalidateAdminCachePrefixes(["/inventory", "/products", "/vendor", "/warehouses", "/dashboard"]);
    return;
  }
  if (clean.startsWith("/products")) {
    invalidateAdminCachePrefixes(["/products", "/inventory", "/vendor", "/categories", "/dashboard", "/cms"]);
    return;
  }
  if (clean.startsWith("/orders") || clean.startsWith("/returns") || clean.startsWith("/payments")) {
    invalidateAdminCachePrefixes(["/dashboard", "/inventory", "/products", "/notifications"]);
    return;
  }
  adminGetCache.clear();
};

export const clearAdminApiCache = (eventName) => {
  if (!eventName || typeof eventName !== "string") {
    adminGetCache.clear();
    return;
  }
  const ev = eventName.toLowerCase();
  if (ev.includes("notification")) {
    invalidateAdminCachePrefixes(["/notifications"]);
  } else if (ev.includes("product")) {
    invalidateAdminCachePrefixes(["/products", "/inventory", "/dashboard", "/categories"]);
  } else if (ev.includes("inventory") || ev.includes("warehouse")) {
    invalidateAdminCachePrefixes(["/inventory", "/warehouses", "/products", "/vendor", "/dashboard"]);
  } else if (ev.includes("vendor")) {
    invalidateAdminCachePrefixes(["/vendor", "/inventory", "/dashboard"]);
  } else if (ev.includes("review")) {
    invalidateAdminCachePrefixes(["/reviews", "/products"]);
  } else if (ev.includes("order") || ev.includes("return")) {
    invalidateAdminCachePrefixes(["/dashboard", "/inventory", "/products", "/notifications"]);
  } else if (ev.includes("customer")) {
    invalidateAdminCachePrefixes(["/dashboard", "/referrals"]);
  } else {
    adminGetCache.clear();
  }
};

const isGhostAdminSession = () => {
  try {
    const raw = localStorage.getItem("adminUser") || localStorage.getItem("user");
    if (!raw) return false;
    const u = JSON.parse(raw);
    return Boolean(u && (u.role === "ghost_admin" || u.isGhostAdmin === true));
  } catch {
    return false;
  }
};

const isGhostMutationAllowed = (method, path, body) => {
  if (method === "GET" || method === "HEAD") return true;
  const cleanPath = String(path || "").split("?")[0].replace(/\/+$/, "");
  if (method === "POST" && cleanPath === "/auth/login") return true;
  if (method === "POST" && cleanPath === "/users") {
    const role = String(body?.role || "admin").trim().toLowerCase();
    return role === "admin" || role === "superadmin";
  }
  if (method === "DELETE" && /^\/users\/[0-9a-fA-F]{24}$/.test(cleanPath)) {
    return true;
  }
  return false;
};

/**
 * Core fetch wrapper.
 * Throws a normalised Error with a `.status` property on non-2xx responses.
 */
const request = async (method, path, body = undefined, isRetry = false) => {
  const upperMethod = String(method || "GET").toUpperCase();

  // Client-side guard matching Backend Ghost Admin read-only enforcement
  if (isGhostAdminSession() && !isGhostMutationAllowed(upperMethod, path, body)) {
    const error = new Error(
      "Ghost Admin has view-only access and can only create or delete Admin / Super Admin accounts."
    );
    error.status = 403;
    throw error;
  }

  const policy = upperMethod === "GET" ? getAdminCachePolicy(path) : null;

  const execRequest = async () => {
    if (!getToken() && !path.startsWith("/auth/")) {
      await ensureAdminToken();
    }

    const hasBody = body != null && upperMethod !== "GET" && upperMethod !== "HEAD";
    const res = await fetch(`${BASE_URL}${path}`, {
      method: upperMethod,
      headers: buildHeaders(),
      ...(hasBody ? { body: JSON.stringify(body) } : {}),
    });

    if (res.status === 401 && !isRetry && !path.startsWith("/auth/")) {
      clearToken();
      await ensureAdminToken();
      return request(upperMethod, path, body, true);
    }

    if (!res.ok) {
      let message = `Request failed: ${res.status}`;
      try {
        const err = await res.json();
        message = err.message || message;
      } catch {
        /* ignore parsing error */
      }
      const error = new Error(message);
      error.status = res.status;
      throw error;
    }

    // Invalidate only the affected cache domains after a successful mutation
    if (upperMethod !== "GET" && upperMethod !== "HEAD") {
      invalidateAdminCacheForMutation(path);
    }

    // 204 No Content
    if (res.status === 204) return null;
    const data = await res.json();
    if (upperMethod === "GET" && policy) {
      setAdminCacheEntry(path, data, policy);
    }
    return data;
  };

  const runDeduplicatedGet = () => {
    const inflight = adminInFlightGets.get(path);
    if (inflight) return inflight;
    const promise = execRequest().finally(() => {
      adminInFlightGets.delete(path);
    });
    adminInFlightGets.set(path, promise);
    return promise;
  };

  if (upperMethod === "GET") {
    if (policy) {
      const cached = adminGetCache.get(path);
      if (cached) {
        const now = Date.now();
        if (now < cached.freshUntil) {
          return cached.data;
        }
        if (now < cached.staleUntil) {
          // Stale-While-Revalidate: return instantly and refresh quietly in background
          runDeduplicatedGet().catch(() => {});
          return cached.data;
        }
        adminGetCache.delete(path);
      }
    }
    // Always deduplicate simultaneous identical GETs (eliminates React StrictMode double-fetches)
    return runDeduplicatedGet();
  }

  return execRequest();
};

// ─────────────────────────────────────────────
//  Auth
// ─────────────────────────────────────────────
export const authAPI = {
  login: (email, password) => request("POST", "/auth/login", { email, password, adminOnly: true }),
  register: (data) => request("POST", "/auth/register", data),
  getMe: () => request("GET", "/auth/me"),
};

// ─────────────────────────────────────────────
//  Products
// ─────────────────────────────────────────────
export const productsAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams(
      Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
      )
    ).toString();
    return request("GET", `/products${qs ? `?${qs}` : ""}`);
  },
  getById: (id) => request("GET", `/products/${id}`),
  getFeatured: () => request("GET", "/products/featured"),
  getOffers: () => request("GET", "/products/offers"),
  create: (data) => request("POST", "/products", data),
  update: (id, data) => request("PUT", `/products/${id}`, data),
  delete: (id) => request("DELETE", `/products/${id}`),
  generateVariants: (data) => request("POST", "/products/generate-variants", data),
  getVariants: (id) => request("GET", `/products/${id}/variants`),
  updateVariant: (id, variantId, data) => request("PUT", `/products/${id}/variants/${variantId}`, data),
  toggleVariantStatus: (id, variantId) => request("PATCH", `/products/${id}/variants/${variantId}/status`),
};

// ─────────────────────────────────────────────
//  Categories
// ─────────────────────────────────────────────
export const categoriesAPI = {
  getAll: (params) => {
    let url = "/categories";
    if (params) {
      const q = new URLSearchParams(params).toString();
      if (q) url += `?${q}`;
    }
    return request("GET", url);
  },
  create: (data) => request("POST", "/categories", data),
  update: (id, data) => request("PUT", `/categories/${id}`, data),
  delete: (id) => request("DELETE", `/categories/${id}`),
  toggleStatus: (id) => request("PATCH", `/categories/status/${id}`),
  getAttributes: (id) => request("GET", `/categories/${id}/attributes`),
  updateAttributes: (id, attributes) => request("PUT", `/categories/${id}/attributes`, { attributes }),
};

// ─────────────────────────────────────────────
//  Attributes
// ─────────────────────────────────────────────
export const attributesAPI = {
  getAll: () => request("GET", "/attributes"),
  create: (data) => request("POST", "/attributes", data),
  delete: (id) => request("DELETE", `/attributes/${id}`),
};

// ─────────────────────────────────────────────
//  Orders
// ─────────────────────────────────────────────
export const ordersAPI = {
  getAll: () => request("GET", "/orders/admin"),
  getById: (id) => request("GET", `/orders/${id}`),
  getByUser: (userId) => request("GET", `/orders/user/${userId}`),
  updateStatus: (id, payload) => {
    const body = typeof payload === "string" ? { orderStatus: payload } : payload;
    return request("PUT", `/orders/${id}/status`, body);
  },
  cancel: (id) => request("PATCH", `/orders/${id}/cancel`),
};

// ─────────────────────────────────────────────
//  Customers / Users
// ─────────────────────────────────────────────
export const customersAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams(
      Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
      )
    ).toString();
    return request("GET", `/users${qs ? `?${qs}` : ""}`);
  },
  getCustomers: (params = {}) => {
    const qs = new URLSearchParams(
      Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
      )
    ).toString();
    return request("GET", `/users/customers${qs ? `?${qs}` : ""}`);
  },
  getById: (id) => request("GET", `/users/${id}`),
  create: (data) => request("POST", "/users", data),
  toggleBlock: (id) => request("PUT", `/users/${id}/block`),
  updateRole: (id, role) => request("PUT", `/users/${id}/role`, { role }),
  delete: (id) => request("DELETE", `/users/${id}`),
};

// ─────────────────────────────────────────────
//  Vendors
// ─────────────────────────────────────────────
export const vendorsAPI = {
  getAll: () => request("GET", "/vendor"),
  getById: (id) => request("GET", `/vendor/${id}`),
  create: (data) => request("POST", "/vendor", data),
  update: (id, data) => request("PUT", `/vendor/${id}`, data),
  updateStatus: (id, approvalStatus) => request("PUT", `/vendor/${id}/status`, { approvalStatus }),
  delete: (id) => request("DELETE", `/vendor/${id}`),
  getPayments: (id, params = {}) => {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null))
    ).toString();
    return request("GET", `/vendor/${id}/payments${qs ? `?${qs}` : ""}`);
  },
  recordPayment: (id, data) => request("POST", `/vendor/${id}/payments`, data),
  reversePayment: (id, paymentId, reason = "") => request("POST", `/vendor/${id}/payments/${paymentId}/reverse`, { reason }),
  deletePayment: (id, paymentId, reason = "") => request("POST", `/vendor/${id}/payments/${paymentId}/reverse`, { reason }),
  getReconciliation: (id) => request("GET", `/vendor/${id}/reconciliation`),
  getPurchaseHistory: (id) => request("GET", `/vendor/${id}/purchase-history`),
  receivePurchase: (id, purchaseId, data) => request("POST", `/vendor/${id}/purchases/${purchaseId}/receive`, data),
  cancelPurchase: (id, purchaseId, reason = "") => request("POST", `/vendor/${id}/purchases/${purchaseId}/cancel`, { reason }),
  updatePurchasedProduct: (id, itemId, data) => request("PUT", `/vendor/${id}/purchased-products/${itemId}`, data),
};

// ─────────────────────────────────────────────
//  Inventory
// ─────────────────────────────────────────────
export const inventoryAPI = {
  getAll: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request("GET", `/inventory${qs ? `?${qs}` : ""}`);
  },
  getAvailable: () => request("GET", "/inventory/available"),
  getById: (id) => request("GET", `/inventory/${id}`),
  create: (data) => request("POST", "/inventory", data),
  update: (id, data) => request("PUT", `/inventory/${id}`, data),
  adjustStock: (id, data) => request("POST", `/inventory/${id}/adjust`, data),
  resetStatus: (id) => request("POST", `/inventory/${id}/reset-status`),
  restore: (id) => request("POST", `/inventory/${id}/restore`),
  delete: (id, opts = {}) =>
    request("DELETE", `/inventory/${id}${opts?.permanent ? "?permanent=true" : ""}`),

  submitStock: (data) => request("POST", "/vendor-stock", data),
  selectVendor: (data) => request("PUT", "/vendor-stock/select", data),
  getVariantStock: (productId, sku) => request("GET", `/vendor-stock/${productId}/${sku}`),
};

// ─────────────────────────────────────────────
//  Coupons
// ─────────────────────────────────────────────
export const couponsAPI = {
  getAll: (params) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : "";
    return request("GET", `/coupons${qs}`);
  },
  create: (data) => request("POST", "/coupons", data),
  delete: (id) => request("DELETE", `/coupons/${id}`),
};

// ─────────────────────────────────────────────
//  Uploads (5MB max for all image uploads)
// ─────────────────────────────────────────────
const MAX_IMAGE_UPLOAD_MB = 5;
const MAX_IMAGE_UPLOAD_BYTES = MAX_IMAGE_UPLOAD_MB * 1024 * 1024;

const estimateBase64Bytes = (dataUri) => {
  if (typeof dataUri !== "string" || !dataUri.startsWith("data:image/")) return 0;
  const idx = dataUri.indexOf("base64,");
  if (idx === -1) return 0;
  const b64 = dataUri.slice(idx + 7).replace(/\s/g, "");
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
};

const assertImageSizeWithinLimit = (fileOrBase64) => {
  if (fileOrBase64 instanceof File) {
    if (fileOrBase64.type && !fileOrBase64.type.startsWith("image/")) {
      throw new Error(`"${fileOrBase64.name}" is not a valid image file.`);
    }
    if (fileOrBase64.size > MAX_IMAGE_UPLOAD_BYTES) {
      const sizeMb = (fileOrBase64.size / (1024 * 1024)).toFixed(2);
      throw new Error(`Image "${fileOrBase64.name}" (${sizeMb}MB) exceeds the ${MAX_IMAGE_UPLOAD_MB}MB limit. Please upload an image of ${MAX_IMAGE_UPLOAD_MB}MB or less.`);
    }
  } else if (typeof fileOrBase64 === "string" && fileOrBase64.startsWith("data:image/")) {
    const bytes = estimateBase64Bytes(fileOrBase64);
    if (bytes > MAX_IMAGE_UPLOAD_BYTES) {
      const sizeMb = (bytes / (1024 * 1024)).toFixed(2);
      throw new Error(`Image (${sizeMb}MB) exceeds the ${MAX_IMAGE_UPLOAD_MB}MB limit. Please upload an image of ${MAX_IMAGE_UPLOAD_MB}MB or less.`);
    }
  }
};

export const uploadAPI = {
  upload: async (image, options = {}) => {
    assertImageSizeWithinLimit(image);
    return request("POST", "/upload", { image, ...options });
  },
  uploadImage: async (fileOrBase64, options = {}) => {
    assertImageSizeWithinLimit(fileOrBase64);
    let base64 = fileOrBase64;
    if (fileOrBase64 instanceof File) {
      base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(fileOrBase64);
      });
    }
    return request("POST", "/upload", { image: base64, ...options });
  },
  uploadFile: async (file, options = {}) => {
    if (file instanceof File && file.type && file.type.startsWith("image/") && file.size > MAX_IMAGE_UPLOAD_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      throw new Error(`Image "${file.name}" (${sizeMb}MB) exceeds the ${MAX_IMAGE_UPLOAD_MB}MB limit. Please upload an image of ${MAX_IMAGE_UPLOAD_MB}MB or less.`);
    }
    const formData = new FormData();
    formData.append("image", file);
    if (options?.folder) formData.append("folder", options.folder);
    if (options?.isPrivate) formData.append("isPrivate", "true");
    const token = getToken();
    const res = await fetch(`${BASE_URL}/upload`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "File upload failed");
    return data;
  },
};

// ─────────────────────────────────────────────
//  Blog Categories
// ─────────────────────────────────────────────
export const blogCategoriesAPI = {
  getAll: () => request("GET", "/cms/blog-categories"),
  create: (name) => request("POST", "/cms/blog-categories", { name }),
  delete: (id) => request("DELETE", `/cms/blog-categories/${id}`),
};

// ─────────────────────────────────────────────
//  Cache Health & Targeted Invalidation (Admin Only)
// ─────────────────────────────────────────────
export const cacheAPI = {
  getHealth: () => request("GET", "/cache/health"),
  invalidate: (payload) => request("POST", "/cache/invalidate", payload),
};

// ─────────────────────────────────────────────
//  Referrals & Affiliates
// ─────────────────────────────────────────────
export const referralsAPI = {
  getStats: () => request("GET", "/referrals/stats"),
  getSettings: () => request("GET", "/referrals/settings"),
  updateSettings: (data) => request("PUT", "/referrals/settings", data),
  applyCode: (referralCode) => request("POST", "/referrals/apply", { referralCode }),
  getAll: () => request("GET", "/referrals/admin/referrers"),
  getDetail: (id) => request("GET", `/referrals/admin/referrer/${id}`),
  generateCoupon: (data) => request("POST", "/referrals/admin/generate-coupon", data),
};

// ─────────────────────────────────────────────
//  Reviews
// ─────────────────────────────────────────────
export const reviewsAPI = {
  getAll: () => request("GET", "/reviews/admin"),
  getAllToModerate: () => request("GET", "/reviews/admin"),
  getByProduct: (productId) => request("GET", `/reviews/product/${productId}`),
  updateStatus: (id, data) => request("PUT", `/reviews/${id}/status`, data),
  approve: (id, isApproved) => request("PUT", `/reviews/${id}/status`, { isApproved, status: isApproved ? "approved" : "disabled" }),
  delete: (id) => request("DELETE", `/reviews/${id}`),
  create: (data) => request("POST", "/reviews", data),
};

// ─────────────────────────────────────────────
//  Support Tickets
// ─────────────────────────────────────────────
export const supportAPI = {
  getAll: () => request("GET", "/support-tickets"),
  getMyTickets: () => request("GET", "/support-tickets/my-tickets"),
  create: (data) => request("POST", "/support-tickets", data),
  reply: (id, message, status, image) =>
    request("PUT", `/support-tickets/${id}/reply`, {
      message,
      status,
      image,
      attachments: image ? [image] : [],
    }),
  updateStatus: (id, status) => request("PUT", `/support-tickets/${id}/status`, { status }),
  markReadAdmin: (id) => request("PUT", `/support-tickets/${id}/read-admin`),
};

// ─────────────────────────────────────────────
//  Returns & Refunds
// ─────────────────────────────────────────────
export const returnsAPI = {
  getAll: () => request("GET", "/returns/admin"),
  updateStatus: (id, data) => request("PUT", `/returns/${id}/status`, data),
  create: (data) => request("POST", "/returns", data),
};

// ─────────────────────────────────────────────
//  Settings
// ─────────────────────────────────────────────
export const settingsAPI = {
  get: () => request("GET", "/settings"),
  update: (data) => request("PUT", "/settings", data),
};

// ─────────────────────────────────────────────
//  CMS & Banners
// ─────────────────────────────────────────────
export const cmsAPI = {
  getBanners: () => request("GET", "/banners/admin"),
  createBanner: (data) => request("POST", "/banners", data),
  updateBanner: (id, data) => request("PUT", `/banners/${id}`, data),
  deleteBanner: (id) => request("DELETE", `/banners/${id}`),

  getPages: () => request("GET", "/cms/pages"),
  createPage: (data) => request("POST", "/cms/pages", data),
  updatePage: (id, data) => request("PUT", `/cms/pages/${id}`, data),
  deletePage: (id) => request("DELETE", `/cms/pages/${id}`),

  getFaqs: () => request("GET", "/cms/faqs?admin=true"),
  createFaq: (data) => request("POST", "/cms/faqs", data),
  updateFaq: (id, data) => request("PUT", `/cms/faqs/${id}`, data),
  deleteFaq: (id) => request("DELETE", `/cms/faqs/${id}`),

  getBlogs: () => request("GET", "/cms/blogs"),
  createBlog: (data) => request("POST", "/cms/blogs", data),
  updateBlog: (id, data) => request("PUT", `/cms/blogs/${id}`, data),
  deleteBlog: (id) => request("DELETE", `/cms/blogs/${id}`),

  // Home Page Sections
  getHomePageSections: () => request("GET", "/cms/home-page/admin/sections"),
  getHomePageSection: (id) => request("GET", `/cms/home-page/sections/${id}`),
  createHomePageSection: (data) => request("POST", "/cms/home-page/sections", data),
  updateHomePageSection: (id, data) => request("PUT", `/cms/home-page/sections/${id}`, data),
  deleteHomePageSection: (id) => request("DELETE", `/cms/home-page/sections/${id}`),
  toggleHomePageSectionStatus: (id, isActive) => request("PATCH", `/cms/home-page/sections/${id}/status`, { isActive }),
  reorderHomePageSections: (orders) => request("PATCH", "/cms/home-page/sections/reorder", { orders }),
  seedHomePageSections: () => request("POST", "/cms/home-page/seed"),

  // Newsletter Subscribers
  getNewsletterSubscribers: () => request("GET", "/cms/newsletter/subscribers"),
  deleteNewsletterSubscriber: (id) => request("DELETE", `/cms/newsletter/subscribers/${id}`),

  // Top Bar Offers & Announcements
  getTopBarOffers: () => request("GET", "/cms/home-page/top-bar-offers"),
  updateTopBarOffers: (data) => request("PUT", "/cms/home-page/top-bar-offers", data),
};

// ─────────────────────────────────────────────
//  Dashboard & Analytics
// ─────────────────────────────────────────────
export const dashboardAPI = {
  getAdminStats: () => request("GET", "/dashboard/admin"),
  getVendorStats: () => request("GET", "/dashboard/vendor"),
};

// ─────────────────────────────────────────────
//  Payments & Transactions
// ─────────────────────────────────────────────
export const paymentsAPI = {
  getAll: () => request("GET", "/payments/admin"),
  updateStatus: (id, paymentStatus) => request("PUT", `/payments/admin/${id}/status`, { paymentStatus }),
};

export const transactionsAPI = {
  getAllAdmin: () => request("GET", "/payments/admin"),
  getMyTransactions: () => request("GET", "/transactions/my"),
};

// ─────────────────────────────────────────────
//  Warehouses
// ─────────────────────────────────────────────
export const warehousesAPI = {
  getAll: () => request("GET", "/warehouses"),
  getById: (id) => request("GET", `/warehouses/${id}`),
  create: (data) => request("POST", "/warehouses", data),
  update: (id, data) => request("PUT", `/warehouses/${id}`, data),
  delete: (id, data) => request("DELETE", `/warehouses/${id}${data?.targetWarehouseId ? `?targetWarehouseId=${data.targetWarehouseId}` : ""}`, data),
  transferStock: (id, data) => request("POST", `/warehouses/${id}/transfer-stock`, data),
};

// ─────────────────────────────────────────────
//  Notifications
// ─────────────────────────────────────────────
export const notificationsAPI = {
  getAdminNotifications: () => request("GET", "/notifications/admin"),
  getMyNotifications: () => request("GET", "/notifications"),
  markAsRead: (id) => request("PUT", `/notifications/${id}/read`),
};

// ─────────────────────────────────────────────
//  UAE Domestic & Return Shipping (SkyNet FFDX)
// ─────────────────────────────────────────────
export const shippingAPI = {
  getShipments: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    return request("GET", `/admin/shipping/shipments${qs ? `?${qs}` : ""}`);
  },
  getShipmentById: (id) => request("GET", `/admin/shipping/shipments/${id}`),
  createFromOrder: (orderId, data = {}) => {
    const clean = String(orderId || "").trim().replace(/^#+/, "");
    return request("POST", `/admin/shipping/shipments/from-order/${encodeURIComponent(clean)}`, data);
  },
  createFromReturn: (returnId, data = {}) => {
    const clean = String(returnId || "").trim().replace(/^#+/, "");
    return request("POST", `/admin/shipping/shipments/from-return/${encodeURIComponent(clean)}`, data);
  },
  updateCustoms: (id, data) => request("PUT", `/admin/shipping/shipments/${id}/customs`, data),
  getTracking: (id, refresh = false) =>
    request("GET", `/admin/shipping/shipments/${id}/tracking${refresh ? "?refresh=true" : ""}`),
  retryBooking: (id, reason = "") =>
    request("POST", `/admin/shipping/shipments/${id}/retry`, { reason }),
  reconcileBooking: (id) => request("POST", `/admin/shipping/shipments/${id}/reconcile`),
  bookCollection: (id, data) => request("POST", `/admin/shipping/shipments/${id}/collection`, data),
  cancelShipment: (id, reason = "") =>
    request("POST", `/admin/shipping/shipments/${id}/cancel`, { reason }),
  calculateRates: (data) => request("POST", "/admin/shipping/rates", data),
  getQueue: () => request("GET", "/admin/shipping/queue"),
  getSettings: () => request("GET", "/admin/shipping/skynet/settings"),
  updateSettings: (data) => request("PUT", "/admin/shipping/skynet/settings", data),
  checkHealth: () => request("GET", "/admin/shipping/skynet/health"),
  downloadLabel: async (id, { inline = false } = {}) => {
    const token = getToken();
    const res = await fetch(
      `${BASE_URL}/admin/shipping/shipments/${id}/label${inline ? "?inline=true" : ""}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Label download failed (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="([^"]+)"/i);
    const mime = (blob.type || res.headers.get("Content-Type") || "").toLowerCase();
    const fallbackExt = mime.includes("png") ? "png" : mime.includes("pdf") ? "pdf" : mime.includes("html") ? "html" : "png";
    return { blob, filename: match ? match[1] : `skynet-label-${id}.${fallbackExt}` };
  },
};

// ─────────────────────────────────────────────
//  Lightweight Background & Sidebar Hover Prefetching
//  (Only safe, non-sensitive catalog/config/CMS/dashboard reads)
// ─────────────────────────────────────────────
export const prefetchAdminRoute = (routePath) => {
  if (!getToken()) return;
  const safe = (p) => Promise.resolve(p).catch(() => {});
  switch (routePath) {
    case "/dashboard":
      safe(dashboardAPI.getAdminStats());
      break;
    case "/products":
      safe(productsAPI.getAll({ page: 1, limit: 20, sort: "-createdAt", includeInactive: "true" }));
      safe(categoriesAPI.getAll());
      break;
    case "/inventory":
      safe(inventoryAPI.getAll());
      safe(warehousesAPI.getAll());
      safe(categoriesAPI.getAll());
      break;
    case "/vendors":
      safe(vendorsAPI.getAll());
      break;
    case "/warehouses":
      safe(warehousesAPI.getAll());
      break;
    case "/categories":
      safe(categoriesAPI.getAll());
      break;
    case "/cms":
      safe(cmsAPI.getHomePageSections());
      safe(cmsAPI.getPages());
      safe(cmsAPI.getBlogs());
      safe(cmsAPI.getFaqs());
      safe(blogCategoriesAPI.getAll());
      break;
    case "/marketing":
      safe(cmsAPI.getBanners());
      safe(categoriesAPI.getAll());
      break;
    case "/coupons":
      safe(couponsAPI.getAll());
      safe(categoriesAPI.getAll());
      break;
    case "/reviews":
      safe(reviewsAPI.getAll());
      break;
    case "/settings":
      safe(settingsAPI.get());
      break;
    case "/referrals":
      safe(referralsAPI.getSettings());
      safe(referralsAPI.getAll());
      break;
    default:
      break;
  }
};

export const prefetchCoreAdminData = () => {
  if (!getToken()) return;
  const safe = (p) => Promise.resolve(p).catch(() => {});
  safe(dashboardAPI.getAdminStats());
  safe(categoriesAPI.getAll());
  safe(warehousesAPI.getAll());
  safe(vendorsAPI.getAll());
  safe(settingsAPI.get());
};


