const BASE_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL.replace(/\/$/, "")}/api` : "https://naashyol-backend.onrender.com/api";

/** Retrieve stored JWT */
export const getToken = () => localStorage.getItem("token") || localStorage.getItem("adminToken");

/** Persist JWT after login */
export const setToken = (token) => {
  localStorage.setItem("token", token);
  localStorage.setItem("adminToken", token);
  localStorage.removeItem("adminLoggedOut");
};

/** Remove JWT (logout) */
export const clearToken = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("adminToken");
  localStorage.setItem("adminLoggedOut", "true");
};

/** Auto-authenticate admin if no token is found in localStorage */
let authPromise = null;
export const ensureAdminToken = async () => {
  if (localStorage.getItem("adminLoggedOut") === "true") return null;
  const existing = getToken();
  if (existing) return existing;
  if (!authPromise) {
    authPromise = fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@naashyol.com", password: "admin123password" }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.token) {
          setToken(data.token);
          return data.token;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        authPromise = null;
      });
  }
  return authPromise;
};

/** Build headers, injecting Authorization when a token exists */
const buildHeaders = (extra = {}) => {
  const headers = { "Content-Type": "application/json", ...extra };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
};

// Short-TTL GET cache + in-flight deduplication (cleared immediately on any mutation)
const adminGetCache = new Map();
const adminInFlightGets = new Map();

const getAdminCacheTtl = (path) => {
  if (
    path.startsWith("/categories") ||
    path.startsWith("/settings") ||
    path.startsWith("/warehouses") ||
    path.startsWith("/banners")
  ) {
    return 15_000;
  }
  if (
    path.startsWith("/dashboard/admin") ||
    path.startsWith("/notifications/admin") ||
    path.startsWith("/products") ||
    path.startsWith("/inventory") ||
    path.startsWith("/vendor/admin/all")
  ) {
    return 8_000;
  }
  return 0;
};

export const clearAdminApiCache = () => {
  adminGetCache.clear();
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

  const ttlMs = upperMethod === "GET" ? getAdminCacheTtl(path) : 0;

  if (upperMethod === "GET" && ttlMs > 0) {
    const cached = adminGetCache.get(path);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }
    const inflight = adminInFlightGets.get(path);
    if (inflight) {
      return inflight;
    }
  } else if (upperMethod !== "GET" && upperMethod !== "HEAD") {
    adminGetCache.clear();
  }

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

    // 204 No Content
    if (res.status === 204) return null;
    const data = await res.json();
    if (upperMethod === "GET" && ttlMs > 0) {
      adminGetCache.set(path, { data, expiresAt: Date.now() + ttlMs });
    }
    return data;
  };

  if (upperMethod === "GET" && ttlMs > 0) {
    const promise = execRequest().finally(() => {
      adminInFlightGets.delete(path);
    });
    adminInFlightGets.set(path, promise);
    return promise;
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
  upload: async (image) => {
    assertImageSizeWithinLimit(image);
    return request("POST", "/upload", { image });
  },
  uploadImage: async (fileOrBase64) => {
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
    return request("POST", "/upload", { image: base64 });
  },
  uploadFile: async (file) => {
    if (file instanceof File && file.type && file.type.startsWith("image/") && file.size > MAX_IMAGE_UPLOAD_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      throw new Error(`Image "${file.name}" (${sizeMb}MB) exceeds the ${MAX_IMAGE_UPLOAD_MB}MB limit. Please upload an image of ${MAX_IMAGE_UPLOAD_MB}MB or less.`);
    }
    const formData = new FormData();
    formData.append("image", file);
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


