/**
 * HTTP Cache-Control security guard & response duration monitoring middleware.
 * Ensures sensitive, authenticated, transactional, and admin-private endpoints
 * are NEVER cached by reverse proxies, CDNs, or shared browser caches.
 */
const PRIVATE_NO_STORE_PREFIXES = [
  "/api/auth",
  "/api/users",
  "/api/cart",
  "/api/orders",
  "/api/addresses",
  "/api/wishlist",
  "/api/payments",
  "/api/transactions",
  "/api/returns",
  "/api/support-tickets",
  "/api/notifications",
  "/api/dashboard",
  "/api/inventory",
  "/api/vendor",
  "/api/vendor-stock",
  "/api/warehouses",
  "/api/admin/shipping",
  "/api/shipping",
  "/api/referrals",
  "/api/coupons",
  "/api/cache",
  "/api/upload/private",
];

const PUBLIC_CACHEABLE_PREFIXES = [
  "/api/products",
  "/api/categories",
  "/api/banners",
  "/api/cms/home-page",
  "/api/cms/blogs",
  "/api/cms/faqs",
  "/api/cms/pages",
  "/api/attributes",
  "/api/settings",
];

export function applyNoStoreHeaders(res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Cloudflare-CDN-Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
}

export function cacheSecurityAndTimingMiddleware(req, res, next) {
  const start = performance.now();
  const pathUrl = (req.originalUrl || req.url || "").split("?")[0].toLowerCase();
  const method = (req.method || "GET").toUpperCase();

  // All non-GET/HEAD requests and all sensitive routes strictly get no-store
  const isSensitiveRoute = PRIVATE_NO_STORE_PREFIXES.some((prefix) =>
    pathUrl.startsWith(prefix)
  );
  const isPublicCacheable = PUBLIC_CACHEABLE_PREFIXES.some((prefix) =>
    pathUrl.startsWith(prefix)
  );
  const hasAuthHeader = Boolean(req.headers?.authorization);

  if (method !== "GET" && method !== "HEAD") {
    applyNoStoreHeaders(res);
  } else if (isSensitiveRoute) {
    applyNoStoreHeaders(res);
  } else if (hasAuthHeader && !isPublicCacheable) {
    applyNoStoreHeaders(res);
  } else if (isPublicCacheable && hasAuthHeader && pathUrl.includes("admin")) {
    applyNoStoreHeaders(res);
  }

  // Record response duration header before headers flush
  const originalEnd = res.end.bind(res);
  res.end = (...args) => {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    if (!res.headersSent) {
      res.setHeader("X-Response-Time", `${durationMs}ms`);
    }
    if (durationMs > 800) {
      console.warn(
        JSON.stringify({
          level: "warn",
          service: "api_perf",
          event: "slow_request",
          method,
          path: pathUrl,
          status: res.statusCode,
          durationMs,
        })
      );
    }
    return originalEnd(...args);
  };

  next();
}
