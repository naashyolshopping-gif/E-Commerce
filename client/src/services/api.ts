const BASE = process.env.NEXT_PUBLIC_API_URL || "https://naashyol-backend.onrender.com";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

// Lightweight in-memory GET cache + sessionStorage SWR + in-flight deduplication for public storefront reads
const clientGetCache = new Map<string, { data: unknown; expiresAt: number }>();
const clientInFlightGets = new Map<string, Promise<unknown>>();
const STORAGE_CACHE_PREFIX = "naashyol_api_cache_v1:";

// Global foreground page-load tracker for delayed-content branded loader
export interface ApiLoadingState {
  pending: number;
  completed: number;
  total: number;
}
type ApiLoadingListener = (state: ApiLoadingState) => void;
const apiLoadingListeners = new Set<ApiLoadingListener>();
let activeForegroundGets = 0;
let batchCompletedGets = 0;
let batchTotalGets = 0;

function notifyApiLoading() {
  const snapshot: ApiLoadingState = {
    pending: activeForegroundGets,
    completed: batchCompletedGets,
    total: batchTotalGets,
  };
  apiLoadingListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {}
  });
}

export function subscribeApiLoading(listener: ApiLoadingListener): () => void {
  apiLoadingListeners.add(listener);
  listener({
    pending: activeForegroundGets,
    completed: batchCompletedGets,
    total: batchTotalGets,
  });
  return () => {
    apiLoadingListeners.delete(listener);
  };
}

function isSilentBackgroundEndpoint(pathNorm: string): boolean {
  const lower = pathNorm.toLowerCase();
  return (
    lower.includes("/unread-count") ||
    lower.startsWith("/api/notifications") ||
    lower.startsWith("/api/auth/me") ||
    lower.startsWith("/api/health") ||
    lower.startsWith("/api/referrals/settings") ||
    lower.startsWith("/api/cms/home-page/top-bar-offers") ||
    lower.startsWith("/api/settings")
  );
}

function getPublicCacheTtl(pathNorm: string): number {
  if (
    pathNorm.startsWith("/api/settings") ||
    pathNorm.startsWith("/api/categories") ||
    pathNorm.startsWith("/api/banners") ||
    pathNorm.startsWith("/api/attributes")
  ) {
    return 60_000;
  }
  if (pathNorm.startsWith("/api/cms/")) {
    return 45_000;
  }
  if (pathNorm.startsWith("/api/products")) {
    return 30_000;
  }
  return 0;
}

function isStorageCacheable(pathNorm: string): boolean {
  return (
    pathNorm === "/api/cms/home-page" ||
    pathNorm === "/api/cms/home-page/top-bar-offers" ||
    pathNorm === "/api/banners" ||
    pathNorm.startsWith("/api/categories") ||
    pathNorm === "/api/settings" ||
    pathNorm.startsWith("/api/products/featured")
  );
}

function readStorageCache<T>(url: string, maxAgeMs: number): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_CACHE_PREFIX}${url}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.ts === "number" && Date.now() - parsed.ts <= maxAgeMs) {
      return parsed.data as T;
    }
  } catch {
    // Ignore storage quota or parse errors
  }
  return null;
}

function writeStorageCache(url: string, data: unknown) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      `${STORAGE_CACHE_PREFIX}${url}`,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearApiCache(prefix?: string) {
  if (!prefix) {
    clientGetCache.clear();
    if (typeof window !== "undefined") {
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(STORAGE_CACHE_PREFIX)) sessionStorage.removeItem(k);
        }
      } catch {}
    }
    return;
  }
  for (const key of clientGetCache.keys()) {
    if (key.includes(prefix)) clientGetCache.delete(key);
  }
}

async function fetchWithColdStartRetry(
  url: string,
  fetchOptions: RequestInit,
  allowRetry: boolean
): Promise<Response> {
  const maxAttempts = allowRetry ? 3 : 1;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 25_000) : null;
    try {
      const res = await fetch(url, {
        ...fetchOptions,
        signal: fetchOptions.signal || controller?.signal,
      });
      if (timeoutId) clearTimeout(timeoutId);

      // Retry transient Render cold-start / proxy / rate-limit errors for idempotent GETs
      if (
        allowRetry &&
        attempt < maxAttempts &&
        (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504)
      ) {
        await new Promise((r) => setTimeout(r, attempt * 650));
        continue;
      }
      return res;
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      lastErr = err;
      if (allowRetry && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 650));
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const base = BASE.replace(/\/$/, "");
  const pathNorm = path.startsWith("/") ? path : `/${path}`;
  const url = path.startsWith("http") ? path : `${base}${pathNorm}`;
  const method = (options.method || "GET").toUpperCase();
  const ttlMs = method === "GET" ? getPublicCacheTtl(pathNorm) : 0;

  // Serve fresh cached public GET immediately
  if (method === "GET" && ttlMs > 0) {
    const cached = clientGetCache.get(url);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data as T;
    }
    const existingPromise = clientInFlightGets.get(url);
    if (existingPromise) {
      return existingPromise as Promise<T>;
    }
  } else if (method !== "GET" && method !== "HEAD") {
    // Invalidate catalog cache after any mutation
    clearApiCache();
  }

  const token = getToken();
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) (headers as Record<string, string>)["Authorization"] = `Bearer ${token}`;

  const shouldTrackForeground = method === "GET" && !isSilentBackgroundEndpoint(pathNorm);

  const execFetch = async (trackForeground = shouldTrackForeground): Promise<T> => {
    if (trackForeground) {
      if (activeForegroundGets === 0) {
        batchCompletedGets = 0;
        batchTotalGets = 0;
      }
      activeForegroundGets += 1;
      batchTotalGets += 1;
      notifyApiLoading();
    }
    let res: Response;
    try {
      try {
        res = await fetchWithColdStartRetry(
          url,
          {
            ...options,
            headers,
            credentials: "include",
            cache: options.cache || (ttlMs > 0 ? "default" : "no-store"),
          },
          method === "GET"
        );
      } catch (err: any) {
        // If network fails transiently on a public read, fall back to recent sessionStorage snapshot if available
        if (method === "GET" && isStorageCacheable(pathNorm)) {
          const stale = readStorageCache<T>(url, 10 * 60_000);
          if (stale) return stale;
        }
        console.error(`API Connection Error [${url}]:`, err);
        throw new Error(`Unable to connect to server at ${base}. Make sure backend is running.`);
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 && typeof window !== "undefined") {
          if (pathNorm.includes("/auth/me")) {
            localStorage.removeItem("token");
          }
        }
        const err: any = new Error(data.message || res.statusText || "Request failed");
        err.status = res.status;
        err.userNotFound = Boolean(data.userNotFound);
        err.alreadyRegistered = Boolean(data.alreadyRegistered);
        err.data = data;
        throw err;
      }
      if (method === "GET" && ttlMs > 0) {
        clientGetCache.set(url, { data, expiresAt: Date.now() + ttlMs });
        if (isStorageCacheable(pathNorm)) {
          writeStorageCache(url, data);
        }
      }
      return data as T;
    } finally {
      if (trackForeground) {
        activeForegroundGets = Math.max(0, activeForegroundGets - 1);
        batchCompletedGets = Math.min(batchTotalGets, batchCompletedGets + 1);
        notifyApiLoading();
      }
    }
  };

  if (method === "GET" && ttlMs > 0) {
    // Fast Stale-While-Revalidate from sessionStorage for core storefront shell data (instant 0ms return + background refresh)
    if (isStorageCacheable(pathNorm)) {
      const storageHit = readStorageCache<T>(url, 3 * 60_000);
      if (storageHit) {
        clientGetCache.set(url, { data: storageHit, expiresAt: Date.now() + Math.min(ttlMs, 15_000) });
        if (!clientInFlightGets.has(url)) {
          const bgPromise = execFetch(false)
            .catch(() => storageHit)
            .finally(() => {
              clientInFlightGets.delete(url);
            });
          clientInFlightGets.set(url, bgPromise);
        }
        return storageHit;
      }
    }

    const promise = execFetch(shouldTrackForeground).finally(() => {
      clientInFlightGets.delete(url);
    });
    clientInFlightGets.set(url, promise);
    return promise;
  }

  return execFetch(shouldTrackForeground);
}

// Auth
export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    request<{ _id: string; name: string; email: string; role: string; token: string }>("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<{ _id: string; name: string; email: string; role: string; token: string }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  phoneLogin: (body: { phone: string; password: string }) =>
    request<{ _id: string; name: string; phone?: string; email?: string; role: string; token: string; user?: any }>("/api/auth/phone/login", { method: "POST", body: JSON.stringify(body) }),
  sendRegistrationOTP: (body: { phone: string }) =>
    request<{ message: string; phone: string }>("/api/auth/phone/send-registration-otp", { method: "POST", body: JSON.stringify(body) }),
  verifyRegistrationOTP: (body: { phone: string; otp: string; name: string; email: string; password: string; referralCode?: string }) =>
    request<{ _id?: string; name?: string; phone?: string; email?: string; role?: string; token: string; user?: any }>("/api/auth/phone/verify-registration-otp", { method: "POST", body: JSON.stringify(body) }),
  forgotPasswordWhatsapp: (body: { phone: string }) =>
    request<{ message: string; phone: string }>("/api/auth/phone/forgot-password", { method: "POST", body: JSON.stringify(body) }),
  resetPasswordWhatsapp: (body: { phone: string; otp: string; newPassword: string }) =>
    request<{ message: string }>("/api/auth/phone/reset-password", { method: "POST", body: JSON.stringify(body) }),
  me: () => request<{ _id: string; name: string; email?: string; phone?: string; avatar?: string; role: string; referralCode?: string; walletBalance?: number }>("/api/auth/me"),
  updateMe: (body: { name?: string; email?: string; phone?: string; avatar?: string }) =>
    request<{ _id: string; name: string; email: string; phone?: string; avatar?: string; role: string; referralCode?: string; walletBalance?: number }>("/api/auth/me", { method: "PUT", body: JSON.stringify(body) }),
  deleteAccount: (password: string) =>
    request<{ message: string }>("/api/auth/me", { method: "DELETE", body: JSON.stringify({ password }) }),
  exportData: () => request<any>("/api/auth/export-data"),
};

// Upload (5MB max for all image uploads)
export const uploadApi = {
  uploadBase64: (data: { image: string; folder?: string }) => {
    if (typeof data?.image === "string" && data.image.startsWith("data:image/")) {
      const idx = data.image.indexOf("base64,");
      if (idx !== -1) {
        const b64 = data.image.slice(idx + 7).replace(/\s/g, "");
        const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
        const bytes = Math.floor((b64.length * 3) / 4) - pad;
        if (bytes > 5 * 1024 * 1024) {
          return Promise.reject(new Error("Image size must be 5MB or less"));
        }
      }
    }
    return request<{ url: string; filename: string }>("/api/upload", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
};

// Banners
export const bannersApi = {
  list: () => request<{ _id?: string; image?: string; mobileImage?: string; title?: string; subtitle?: string; link?: string; linkText?: string; type?: string; position?: string; targetPage?: string; targetCategory?: { _id?: string; name?: string; slug?: string } | string | null; targetCategoryName?: string; isActive?: boolean; clicks?: number }[]>("/api/banners"),
  click: (id: string) => request<{ clicks: number }>(`/api/banners/${id}/click`, { method: "POST" }),
};

// Categories (with subcategories and image)
export const categoriesApi = {
  list: async (activeOnly: boolean = true) => {
    const res = await request<any>(`/api/categories${activeOnly ? "?activeOnly=true" : ""}`);
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.categories)) return res.categories;
    return [];
  },
};

// Attributes
export const attributesApi = {
  list: (category?: string) => 
    request<any[]>(`/api/attributes${category ? `?category=${category}` : ""}`),
};

// Products
export const productsApi = {
  list: (params?: { search?: string; category?: string; subcategory?: string; brand?: string; minPrice?: number; maxPrice?: number; sort?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.category) sp.set("category", params.category);
    if (params?.subcategory) sp.set("subcategory", params.subcategory);
    if (params?.brand) sp.set("brand", params.brand);
    if (params?.minPrice != null) sp.set("minPrice", String(params.minPrice));
    if (params?.maxPrice != null) sp.set("maxPrice", String(params.maxPrice));
    if (params?.sort) sp.set("sort", params.sort);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const q = sp.toString();
    return request<{ products: any[]; total: number; page: number; limit: number }>(`/api/products${q ? `?${q}` : ""}`);
  },
  byId: (id: string) => request<any>(`/api/products/${id}`),
  featured: (limit?: number) =>
    request<any[]>(`/api/products/featured${limit != null ? `?limit=${limit}` : ""}`),
  offers: (limit?: number) =>
    request<any[]>(`/api/products/offers${limit != null ? `?limit=${limit}` : ""}`),
  brands: () =>
    request<{ success: boolean; count: number; data: Array<{ name: string; productCount: number; image?: string }> }>("/api/products/brands"),
  searchSuggestions: (q: string, limit = 8) =>
    request<{ success: boolean; suggestions: Array<{ id: string; title: string; slug: string; brand: string; category: string; price: number; image: string }> }>(
      `/api/products/search/suggestions?q=${encodeURIComponent(q)}&limit=${limit}`
    ),
};

// Cart
export const cartApi = {
  get: () =>
    request<{ items: Array<{ product: any; sku: string; quantity: number; productId: string; variant: any; price: number }>; subtotal: number; count: number }>("/api/cart"),
  add: (productId: string, sku: string, quantity?: number, attributes?: any, productReferralCode?: string | null, variantId?: string) =>
    request<{ message: string }>("/api/cart", {
      method: "POST",
      body: JSON.stringify({ productId, sku, variantId, quantity: quantity ?? 1, attributes, productReferralCode: productReferralCode ?? null }),
    }),
  update: (productId: string, sku: string, quantity: number) =>
    request<{ message: string }>("/api/cart", {
      method: "PUT",
      body: JSON.stringify({ productId, sku, quantity }),
    }),
  remove: (productId: string, sku: string) =>
    request<{ message: string }>(`/api/cart/${productId}/${sku}`, { method: "DELETE" }),
};

// Vendor Stock
export const vendorStockApi = {
  submit: (body: { productId: string; sku: string; stockQuantity: number; vendorPrice: number }) =>
    request<any>("/api/vendor-stock", { method: "POST", body: JSON.stringify(body) }),
  select: (body: { productId: string; sku: string; vendorId: string }) =>
    request<any>("/api/vendor-stock/select", { method: "PUT", body: JSON.stringify(body) }),
  listForVariant: (productId: string, sku: string) =>
    request<any[]>(`/api/vendor-stock/${productId}/${sku}`),
};

// Referrals
export const referralsApi = {
  getSettings: () =>
    request<{
      generalEnabled: boolean;
      customerDiscountType: string;
      customerDiscountValue: number;
      referrerRewardType: string;
      referrerRewardValue: number;
      productEnabled: boolean;
      productCustomerDiscountType: string;
      productCustomerDiscountValue: number;
      productReferrerRewardType: string;
      productReferrerRewardValue: number;
    }>("/api/referrals/settings"),
  apply: (referralCode: string) =>
    request<{ message: string; referrer: string }>("/api/referrals/apply", { method: "POST", body: JSON.stringify({ referralCode }) }),
  stats: () =>
    request<{
      generalEnabled: boolean;
      productEnabled: boolean;
      referrerRewardValue: number;
      productCustomerDiscountType?: string;
      productCustomerDiscountValue?: number;
      productReferrerRewardType?: string;
      productReferrerRewardValue: number;
      referralCode: string;
      referralCount: number;
      websiteReferralCount?: number;
      productReferralCount?: number;
      walletBalance: number;
      referralPoints: number;
      points: number;
      totalEarnedRewards: number;
      generalReferralPoints: number;
      productReferralPoints: number;
      referrals: any[];
    }>("/api/referrals/stats"),
};

// Reviews
export const reviewsApi = {
  create: (body: { productId: string; rating: number; comment: string; title?: string; images?: string[] }) =>
    request<any>("/api/reviews", { method: "POST", body: JSON.stringify(body) }),
  listByProduct: (productId: string) =>
    request<any[]>(`/api/reviews/product/${productId}`),
  canReview: (productId: string) =>
    request<{ canReview: boolean; hasOrdered: boolean; alreadyReviewed: boolean }>(`/api/reviews/can-review/${productId}`),
  moderate: () => request<any[]>("/api/reviews/moderate"),
  approve: (id: string, isApproved: boolean) =>
    request<any>(`/api/reviews/${id}/approve`, { method: "PUT", body: JSON.stringify({ isApproved }) }),
  myReviews: () => request<Array<{ _id: string; rating: number; comment: string; isApproved: boolean; createdAt: string; product?: { title?: string } }>>("/api/reviews/my"),
};

// Support Tickets
export const supportTicketsApi = {
  create: (body: { subject: string; message: string; priority?: string; image?: string }) =>
    request<any>("/api/support-tickets", { method: "POST", body: JSON.stringify(body) }),
  myTickets: () => request<any[]>("/api/support-tickets/my-tickets"),
  allTickets: () => request<any[]>("/api/support-tickets"),
  sendMessage: (id: string, message: string, image?: string) =>
    request<any>(`/api/support-tickets/${id}/messages`, { method: "POST", body: JSON.stringify({ message, image }) }),
  markRead: (id: string) =>
    request<any>(`/api/support-tickets/${id}/read`, { method: "PUT" }),
  getUnreadCount: () =>
    request<{ unreadCount: number; unreadTickets: number }>("/api/support-tickets/unread-count"),
  reply: (id: string, message: string, status?: string) =>
    request<any>(`/api/support-tickets/${id}/reply`, { method: "PUT", body: JSON.stringify({ message, status }) }),
};

// Notifications
export const notificationsApi = {
  list: () => request<any[]>("/api/notifications"),
  markRead: (id: string) =>
    request<any>(`/api/notifications/${id}/read`, { method: "PUT" }),
};

// Transactions
export const transactionsApi = {
  myTransactions: () => request<any[]>("/api/transactions"),
  allTransactions: () => request<any[]>("/api/transactions/admin"),
};

// Payments
export const paymentsApi = {
  createIntentFromCart: (
    couponCode?: string,
    useReferralPoints?: boolean,
    referralPointsToUse?: number,
    productReferrals?: Record<string, string>,
    address?: { country?: string; countryCode?: string; city?: string; state?: string; pincode?: string },
    addressId?: string
  ) =>
    request<{ clientSecret: string; paymentIntentId: string; totalAmount: number; shippingFee?: number }>(
      "/api/payments/create-intent-cart",
      {
        method: "POST",
        body: JSON.stringify({ couponCode, useReferralPoints, referralPointsToUse, productReferrals, address, addressId }),
      }
    ),
  createIntent: (orderId: string) =>
    request<{ clientSecret: string; paymentIntentId: string; totalAmount: number; orderId: string }>("/api/payments/create-intent", { method: "POST", body: JSON.stringify({ orderId }) }),
  verify: (orderId: string, paymentIntentId: string) =>
    request<{ success: boolean; message: string; order?: any }>("/api/payments/verify", { method: "POST", body: JSON.stringify({ orderId, paymentIntentId }) }),
  payNow: (orderId: string, paymentMethod: string = "card") =>
    request<{ success: boolean; message: string; order?: any }>(`/api/payments/pay-now/${orderId}`, { method: "POST", body: JSON.stringify({ paymentMethod }) }),
};

// Dashboard
export const dashboardApi = {
  admin: () => request<any>("/api/dashboard/admin"),
  vendor: () => request<any>("/api/dashboard/vendor"),
};

// Coupons
export const couponsApi = {
  list: () => request<any[]>("/api/coupons"),
  validate: (code: string, subtotal: number, items: any[] = []) =>
    request<{
      valid: boolean;
      code?: string;
      discountAmount?: number;
      discountType?: string;
      discountValue?: number;
      finalAmount?: number;
      applicableType?: string;
      targetName?: string;
      couponType?: string;
      description?: string;
      usageLimit?: number;
      usedCount?: number;
      maxUsesPerUser?: number;
      message?: string;
    }>("/api/coupons/validate", {
      method: "POST",
      body: JSON.stringify({ code: code.trim(), subtotal, items }),
      headers: { "Content-Type": "application/json" },
    }),
};

// Orders
export const ordersApi = {
  create: (body: { addressId?: string; addressType?: string; address?: { fullName: string; phone: string; street: string; city: string; state: string; pincode: string; country?: string; countryCode?: string }; couponCode?: string; productReferrals?: Record<string, string>; productReferralCode?: string; useReferralPoints?: boolean; referralPointsToUse?: number; paymentMethod?: string; paymentStatus?: string; paymentId?: string }) =>
    request<Record<string, unknown>>("/api/orders", { method: "POST", body: JSON.stringify(body) }),
  myOrders: () => request<Array<{ _id: string; items: Array<{ title?: string; quantity: number; price: number }>; totalAmount: number; orderStatus: string; createdAt: string }>>("/api/orders"),
  byId: (id: string) => request<Record<string, unknown>>(`/api/orders/${id}`),
  getById: (id: string) => request<Record<string, unknown>>(`/api/orders/${id}`),
  cancel: (id: string, reason?: string) =>
    request<Record<string, unknown>>(`/api/orders/${id}/cancel`, {
      method: "PATCH",
      ...(reason ? { body: JSON.stringify({ reason }) } : {}),
    }),
};

// Addresses
export const addressesApi = {
  list: () => request<unknown[]>("/api/addresses"),
  add: (body: { firstName?: string; lastName?: string; fullName: string; phone: string; street: string; city: string; state: string; pincode: string; country?: string; countryCode?: string; isDefault?: boolean; type?: string }) =>
    request<unknown>("/api/addresses", { method: "POST", body: JSON.stringify(body) }),
  update: (id: string, body: Partial<{ firstName: string; lastName: string; fullName: string; phone: string; street: string; city: string; state: string; pincode: string; country: string; countryCode: string; isDefault: boolean; type: string }>) =>
    request<unknown>(`/api/addresses/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  delete: (id: string) => request<unknown>(`/api/addresses/${id}`, { method: "DELETE" }),
};

// Wishlist
export const wishlistApi = {
  list: () => request<unknown[]>("/api/wishlist"),
  add: (productId: string) =>
    request<unknown[]>("/api/wishlist", { method: "POST", body: JSON.stringify({ productId }) }),
  remove: (productId: string) =>
    request<unknown[]>(`/api/wishlist/${productId}`, { method: "DELETE" }),
};

// Returns
export const returnsApi = {
  create: (body: { orderId: string; items: Array<{ productId: string; quantity: number; reason?: string }>; images?: string[]; productImage?: string }) =>
    request<any>("/api/returns", { method: "POST", body: JSON.stringify(body) }),
  submitDispute: (id: string, body: { reason: string; details?: string; images: string[] }) =>
    request<any>(`/api/returns/${id}/dispute`, { method: "POST", body: JSON.stringify(body) }),
  myReturns: () => request<Array<{ _id: string; status: string; refundAmount: number; reason?: string; adminNotes?: string; images?: string[]; dispute?: any; createdAt: string; orderId?: { _id?: string }; items?: Array<{ quantity: number; productId?: { title?: string; images?: string[] } }>; deliveryStatus?: string; tracking?: string }>>("/api/returns/my"),
  track: (query: string) => request<any>(`/api/returns/track/${encodeURIComponent(query)}`),
};

// Settings & CMS
export const settingsApi = {
  get: () => request<{ codOn?: boolean; codCharge?: number; [key: string]: any }>("/api/settings"),
};

export const cmsApi = {
  getPage: (slug: string) => request<any>(`/api/cms/pages/${slug}`),
  getFaqs: () => request<any[]>("/api/cms/faqs"),
  getBlogs: () => request<any[]>("/api/cms/blogs"),
  getBlog: (slug: string) => request<any>(`/api/cms/blogs/${slug}`),
};

export const homePageApi = {
  getHomePage: () => request<{ success: boolean; sections: any[] }>("/api/cms/home-page"),
  getTopBarOffers: () =>
    request<{
      success: boolean;
      messages: string[];
      supportText: string;
      isActive: boolean;
      intervalSeconds: number;
    }>("/api/cms/home-page/top-bar-offers"),
  subscribeNewsletter: (email: string) =>
    request<{ success: boolean; message: string }>("/api/cms/newsletter/subscribe", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
};

// International Shipping (SkyNet) Tracking & Checkout Rate Calculator
export interface CheckoutShippingQuote {
  success?: boolean;
  itemsSubtotal?: number;
  shippingEnabled: boolean;
  isActivated: boolean;
  needsCountry: boolean;
  isFreeShipping: boolean;
  shippingFee: number;
  currency: string;
  baseAmount: number;
  surcharges: Array<{ code?: string; name?: string; amount: number }>;
  serviceCode: string;
  serviceName: string;
  provider: string;
  source: "disabled" | "free_threshold" | "needs_country" | "skynet" | "fallback";
  reason: string;
  freeShippingThreshold: number;
  amountForFreeShipping?: number;
  fallbackShippingCharge: number;
  weightKg: number;
  usedDefaultWeight: boolean;
  origin: {
    city: string;
    country: string;
    countryCode: string;
  };
  destination: {
    city: string;
    country: string;
    countryCode: string;
    postalCode?: string;
    resolvedName?: string;
  };
  cached?: boolean;
}

export const shippingApi = {
  getCheckoutQuote: (body: {
    destinationCountryCode?: string;
    destinationCountry?: string;
    destinationCity?: string;
    destinationState?: string;
    destinationPostalCode?: string;
    subtotal?: number;
  }) =>
    request<CheckoutShippingQuote>("/api/shipping/checkout-quote", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getOrderTracking: (orderId: string, refresh = false) => {
    const clean = String(orderId || "").trim().replace(/^#+/, "");
    return request<{
      success: boolean;
      hasShipment: boolean;
      orderNumber: string;
      shipment: {
        courierProvider: string;
        awbNumber: string;
        bookingStatus: string;
        deliveryStatus: string;
        estimatedDeliveryAt: string | null;
        deliveredAt: string | null;
        lastTrackedAt: string | null;
        bookedAt?: string | null;
        isDeliveryException: boolean;
        destinationCity: string;
        destinationCountry: string;
        trackingHistory: Array<{
          status: string;
          description: string;
          location: string;
          eventAt: string;
        }>;
      } | null;
    }>(`/api/shipping/orders/${encodeURIComponent(clean)}/tracking${refresh ? "?refresh=true" : ""}`);
  },
  getReturnTracking: (returnId: string, refresh = false) => {
    const clean = String(returnId || "").trim().replace(/^#+/, "");
    return request<{
      success: boolean;
      hasShipment: boolean;
      returnId: string;
      orderNumber?: string;
      shipment: {
        shipmentType: "return";
        courierProvider: string;
        serviceCode: string;
        serviceName: string;
        awbNumber: string;
        bookingStatus: string;
        deliveryStatus: string;
        pickupCity: string;
        warehouseCity: string;
        collectionScheduledDate?: string;
        estimatedDeliveryAt: string | null;
        deliveredAt: string | null;
        lastTrackedAt: string | null;
        trackingHistory: Array<{
          status: string;
          description: string;
          location: string;
          eventAt: string;
        }>;
      } | null;
    }>(`/api/shipping/returns/${encodeURIComponent(clean)}/tracking${refresh ? "?refresh=true" : ""}`);
  },
};
