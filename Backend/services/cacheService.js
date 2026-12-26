import redisService from "./redisService.js";

const KEY_PREFIX = (process.env.CACHE_KEY_PREFIX || "naashyol:v1").replace(/:+$/, "");
const MAX_L1_ENTRIES = Math.max(100, Number(process.env.CACHE_L1_MAX_ENTRIES) || 1000);
const VERSION_CACHE_TTL_MS = Math.max(500, Number(process.env.CACHE_VERSION_TTL_MS) || 3000);

export const CACHE_TTLS = {
  products: Number(process.env.CACHE_TTL_PRODUCTS_MS) || 5 * 60 * 1000, // 5 min
  product_list: Number(process.env.CACHE_TTL_PRODUCTS_MS) || 5 * 60 * 1000, // 5 min
  product: Number(process.env.CACHE_TTL_PRODUCT_DETAIL_MS) || 5 * 60 * 1000, // 5 min
  categories: Number(process.env.CACHE_TTL_CATEGORIES_MS) || 30 * 60 * 1000, // 30 min
  brands: Number(process.env.CACHE_TTL_BRANDS_MS) || 30 * 60 * 1000, // 30 min
  homepage: Number(process.env.CACHE_TTL_HOMEPAGE_MS) || 10 * 60 * 1000, // 10 min
  banners: Number(process.env.CACHE_TTL_BANNERS_MS) || 5 * 60 * 1000, // 5 min
  search_suggestions: Number(process.env.CACHE_TTL_SEARCH_SUGGESTIONS_MS) || 60 * 1000, // 1 min
  search: Number(process.env.CACHE_TTL_SEARCH_MS) || 90 * 1000, // 1.5 min
  settings: Number(process.env.CACHE_TTL_SETTINGS_MS) || 5 * 60 * 1000, // 5 min
  dashboard: Number(process.env.CACHE_TTL_ADMIN_DASHBOARD_MS) || 45 * 1000, // 45 sec
  reports: Number(process.env.CACHE_TTL_ADMIN_REPORTS_MS) || 60 * 1000, // 60 sec
  notifications: Number(process.env.CACHE_TTL_ADMIN_NOTIFICATIONS_MS) || 15 * 1000, // 15 sec
  cms: Number(process.env.CACHE_TTL_CMS_MS) || 2 * 60 * 1000, // 2 min
  reviews: Number(process.env.CACHE_TTL_REVIEWS_MS) || 45 * 1000, // 45 sec
  coupons: Number(process.env.CACHE_TTL_COUPONS_MS) || 45 * 1000, // 45 sec
};

/**
 * Deterministic query/parameter key normalizer to prevent cache key collisions
 * and exclude sensitive or authentication-specific parameters.
 */
export function normalizeCacheKey(params = {}) {
  if (typeof params === "string") {
    return params.trim().toLowerCase().replace(/\s+/g, " ");
  }
  if (!params || typeof params !== "object") return "default";

  const FORBIDDEN_KEYS = new Set(["token", "authorization", "cookie", "password", "secret", "apikey"]);
  const keys = Object.keys(params)
    .filter((k) => {
      const lower = k.toLowerCase();
      if (FORBIDDEN_KEYS.has(lower)) return false;
      const v = params[k];
      return v !== undefined && v !== null && String(v).trim() !== "";
    })
    .sort();

  if (keys.length === 0) return "default";

  return keys
    .map((k) => {
      const raw = params[k];
      const val = typeof raw === "string" ? raw.trim().toLowerCase() : String(raw);
      return `${k.toLowerCase()}=${encodeURIComponent(val)}`;
    })
    .join("&");
}

/**
 * Production dual-layer cache service:
 *  - L1: Bounded in-process LRU Map (fast, zero-latency fallback when Redis is down)
 *  - L2: Managed Redis via ioredis (shared across backend instances, timeout-protected)
 *  - Versioned namespace tokens for O(1) targeted distributed invalidation (never FLUSHDB)
 *  - Single-flight request coalescing to prevent cache stampedes on cold keys
 */
class CacheService {
  constructor() {
    this.store = new Map(); // L1 LRU Map
    this.inFlight = new Map(); // Stampede protection map
    this.namespaceVersions = new Map(); // Local cache of namespace version tokens
    this.metrics = {
      l1Hits: 0,
      redisHits: 0,
      misses: 0,
      writes: 0,
      writeFailures: 0,
      invalidations: 0,
      invalidationFailures: 0,
      deserializationErrors: 0,
      stampedeCoalesced: 0,
      dbLoadCount: 0,
      dbTotalMs: 0,
      byNamespace: {},
    };
  }

  _bumpNamespaceStat(namespace, field) {
    if (!this.metrics.byNamespace[namespace]) {
      this.metrics.byNamespace[namespace] = { hits: 0, misses: 0, invalidations: 0 };
    }
    this.metrics.byNamespace[namespace][field] += 1;
  }

  _makeL1Key(namespace, key) {
    return `${namespace}:${key}`;
  }

  _makeVersionRedisKey(namespace) {
    return `${KEY_PREFIX}:nsver:${namespace}`;
  }

  _makeRedisKey(namespace, version, key) {
    return `${KEY_PREFIX}:${namespace}:v${version}:${key}`;
  }

  _evictL1IfNeeded() {
    while (this.store.size >= MAX_L1_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  _setL1(namespace, key, value, ttlMs) {
    const fullKey = this._makeL1Key(namespace, key);
    if (this.store.has(fullKey)) {
      this.store.delete(fullKey);
    } else {
      this._evictL1IfNeeded();
    }
    this.store.set(fullKey, {
      value,
      expiresAt: ttlMs > 0 ? Date.now() + ttlMs : 0,
      createdAt: Date.now(),
    });
  }

  _getL1(namespace, key) {
    const fullKey = this._makeL1Key(namespace, key);
    const entry = this.store.get(fullKey);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(fullKey);
      return null;
    }
    // Refresh LRU recency
    this.store.delete(fullKey);
    this.store.set(fullKey, entry);
    return entry.value;
  }

  async _getNamespaceVersion(namespace) {
    const cached = this.namespaceVersions.get(namespace);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.version;
    }

    if (!redisService.isAvailable()) {
      return cached?.version || 1;
    }

    const res = await redisService.get(this._makeVersionRedisKey(namespace));
    const version = res.ok && res.value ? Number(res.value) || 1 : 1;
    this.namespaceVersions.set(namespace, {
      version,
      expiresAt: Date.now() + VERSION_CACHE_TTL_MS,
    });
    return version;
  }

  // ── Synchronous L1 API (preserved for backward compatibility with existing callers) ──
  get(namespace, key) {
    const val = this._getL1(namespace, key);
    if (val !== null) {
      this.metrics.l1Hits += 1;
      this._bumpNamespaceStat(namespace, "hits");
      return val;
    }
    return null;
  }

  set(namespace, key, value, ttlMs) {
    const effectiveTtl = ttlMs ?? CACHE_TTLS[namespace] ?? 30000;
    this._setL1(namespace, key, value, effectiveTtl);
    this.metrics.writes += 1;
    // Fire-and-forget write-through to Redis when available
    if (redisService.isAvailable()) {
      this.setAsync(namespace, key, value, effectiveTtl).catch(() => {});
    }
    return value;
  }

  delete(namespace, key) {
    this.store.delete(this._makeL1Key(namespace, key));
    if (redisService.isAvailable()) {
      this._getNamespaceVersion(namespace)
        .then((ver) => redisService.del(this._makeRedisKey(namespace, ver, key)))
        .catch(() => {
          this.metrics.invalidationFailures += 1;
        });
    }
  }

  // ── Async Dual-Layer Cache-Aside API (L1 -> Redis -> DB) ──
  async getAsync(namespace, key) {
    // 1. Check L1 bounded memory cache first (sub-millisecond)
    const l1Val = this._getL1(namespace, key);
    if (l1Val !== null) {
      this.metrics.l1Hits += 1;
      this._bumpNamespaceStat(namespace, "hits");
      return { hit: true, layer: "l1", value: l1Val };
    }

    // 2. Check L2 Redis cache if available
    if (redisService.isAvailable()) {
      const ver = await this._getNamespaceVersion(namespace);
      const redisKey = this._makeRedisKey(namespace, ver, key);
      const res = await redisService.get(redisKey);
      if (res.ok && res.value !== null) {
        try {
          const parsed = JSON.parse(res.value);
          // Populate L1 with bounded short TTL so multi-instance invalidations propagate fast
          const l1Ttl = Math.min(CACHE_TTLS[namespace] || 30000, 15000);
          this._setL1(namespace, key, parsed, l1Ttl);
          this.metrics.redisHits += 1;
          this._bumpNamespaceStat(namespace, "hits");
          return { hit: true, layer: "redis", value: parsed };
        } catch (parseErr) {
          // Corrupted serialized data in Redis — evict cleanly and fall back to DB
          this.metrics.deserializationErrors += 1;
          console.warn(
            JSON.stringify({
              level: "warn",
              service: "cache",
              event: "corrupted_payload_evicted",
              namespace,
              message: parseErr?.message,
            })
          );
          await redisService.del(redisKey);
        }
      }
    }

    this.metrics.misses += 1;
    this._bumpNamespaceStat(namespace, "misses");
    return { hit: false, layer: "miss", value: null };
  }

  async setAsync(namespace, key, value, ttlMs) {
    const effectiveTtl = ttlMs ?? CACHE_TTLS[namespace] ?? 30000;
    const l1Ttl = redisService.isAvailable() ? Math.min(effectiveTtl, 15000) : effectiveTtl;
    this._setL1(namespace, key, value, l1Ttl);
    this.metrics.writes += 1;

    if (!redisService.isAvailable()) {
      return { ok: true, layer: "l1_only" };
    }

    try {
      const serialized = JSON.stringify(value);
      const ver = await this._getNamespaceVersion(namespace);
      const redisKey = this._makeRedisKey(namespace, ver, key);
      const res = await redisService.set(redisKey, serialized, effectiveTtl);
      if (!res.ok) {
        this.metrics.writeFailures += 1;
        return { ok: false, layer: "l1_fallback" };
      }
      return { ok: true, layer: "redis" };
    } catch (err) {
      this.metrics.writeFailures += 1;
      console.warn(
        JSON.stringify({
          level: "warn",
          service: "cache",
          event: "write_failure",
          namespace,
          message: err?.message,
        })
      );
      return { ok: false, layer: "l1_fallback" };
    }
  }

  /**
   * Cache-aside loader with Single-Flight Stampede Protection.
   * Concurrent requests for the same uncached key coalesce onto one DB loader execution.
   */
  async getOrSet(namespace, key, loaderFn, ttlMs) {
    const lookup = await this.getAsync(namespace, key);
    if (lookup.hit) {
      return { value: lookup.value, cacheStatus: `HIT-${lookup.layer.toUpperCase()}` };
    }

    const flightKey = this._makeL1Key(namespace, key);
    if (this.inFlight.has(flightKey)) {
      this.metrics.stampedeCoalesced += 1;
      const value = await this.inFlight.get(flightKey);
      return { value, cacheStatus: "COALESCED" };
    }

    const loadPromise = (async () => {
      const dbStart = performance.now();
      const freshValue = await loaderFn();
      const dbMs = performance.now() - dbStart;
      this.metrics.dbLoadCount += 1;
      this.metrics.dbTotalMs += dbMs;

      if (freshValue !== undefined && freshValue !== null) {
        await this.setAsync(namespace, key, freshValue, ttlMs);
      }
      return freshValue;
    })().finally(() => {
      this.inFlight.delete(flightKey);
    });

    this.inFlight.set(flightKey, loadPromise);
    const value = await loadPromise;
    return { value, cacheStatus: "MISS" };
  }

  invalidateNamespace(namespace) {
    const prefix = `${namespace}:`;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
      }
    }

    // Bump local version immediately & increment Redis version token asynchronously (O(1), never FLUSHDB)
    const current = this.namespaceVersions.get(namespace)?.version || 1;
    this.namespaceVersions.set(namespace, {
      version: current + 1,
      expiresAt: Date.now() + VERSION_CACHE_TTL_MS,
    });

    this.metrics.invalidations += 1;
    this._bumpNamespaceStat(namespace, "invalidations");

    if (redisService.isAvailable()) {
      redisService
        .incr(this._makeVersionRedisKey(namespace))
        .then((res) => {
          if (res.ok && res.value) {
            this.namespaceVersions.set(namespace, {
              version: Number(res.value),
              expiresAt: Date.now() + VERSION_CACHE_TTL_MS,
            });
          } else {
            this.metrics.invalidationFailures += 1;
          }
        })
        .catch(() => {
          this.metrics.invalidationFailures += 1;
        });
    }
  }

  // ── Centralized Domain Invalidation Helpers ──
  invalidateVendor(vendorId) {
    if (vendorId) {
      this.delete("vendor_financials", String(vendorId));
      this.delete("vendor_purchase_history", String(vendorId));
    }
    this.invalidateNamespace("vendor_list");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("brands");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("dashboard");
    this.invalidateNamespace("reports");
  }

  invalidateInventory(inventoryId) {
    if (inventoryId) {
      this.delete("inventory", String(inventoryId));
    }
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("product");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("search");
    this.invalidateNamespace("vendor_financials");
    this.invalidateNamespace("vendor_list");
    this.invalidateNamespace("warehouse_list");
    this.invalidateNamespace("dashboard");
    this.invalidateNamespace("reports");
    this.invalidateNamespace("notifications");
  }

  invalidateProduct(productId) {
    if (productId) {
      this.delete("product", String(productId));
    }
    // Also bump entire "product" namespace so slug lookups & variant lookups refresh reliably
    this.invalidateNamespace("product");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("search");
    this.invalidateNamespace("search_suggestions");
    this.invalidateNamespace("brands");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("vendor_financials");
    this.invalidateNamespace("vendor_list");
    this.invalidateNamespace("warehouse_list");
    this.invalidateNamespace("categories");
    this.invalidateNamespace("homepage");
    this.invalidateNamespace("dashboard");
    this.invalidateNamespace("reports");
    this.invalidateNamespace("notifications");
  }

  invalidateWarehouse(warehouseId) {
    if (warehouseId) {
      this.delete("warehouse", String(warehouseId));
    }
    this.invalidateNamespace("warehouse_list");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("dashboard");
  }

  invalidateCategories() {
    this.invalidateNamespace("categories");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("search");
    this.invalidateNamespace("search_suggestions");
    this.invalidateNamespace("homepage");
  }

  invalidateBrands() {
    this.invalidateNamespace("brands");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("search");
  }

  invalidateBanners() {
    this.invalidateNamespace("banners");
    this.invalidateNamespace("homepage");
  }

  invalidateSettings() {
    this.invalidateNamespace("settings");
  }

  invalidateHomePage() {
    this.invalidateNamespace("homepage");
    this.invalidateNamespace("product_list");
  }

  invalidateOrders(productIds = []) {
    if (Array.isArray(productIds)) {
      productIds.forEach((pid) => {
        if (pid) this.delete("product", String(pid));
      });
    }
    this.invalidateNamespace("product");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("homepage");
    this.invalidateNamespace("dashboard");
    this.invalidateNamespace("reports");
    this.invalidateNamespace("notifications");
  }

  invalidateSearch() {
    this.invalidateNamespace("search");
    this.invalidateNamespace("search_suggestions");
  }

  invalidateReports() {
    this.invalidateNamespace("reports");
    this.invalidateNamespace("dashboard");
  }

  invalidateNotifications() {
    this.invalidateNamespace("notifications");
  }

  invalidateCms() {
    this.invalidateNamespace("cms");
  }

  invalidateReviews() {
    this.invalidateNamespace("reviews");
  }

  invalidateCoupons() {
    this.invalidateNamespace("coupons");
  }

  clearAll() {
    this.store.clear();
    Object.keys(CACHE_TTLS).forEach((ns) => this.invalidateNamespace(ns));
  }

  getMetrics() {
    const totalHits = this.metrics.l1Hits + this.metrics.redisHits;
    const totalLookups = totalHits + this.metrics.misses;
    return {
      totalHits,
      l1Hits: this.metrics.l1Hits,
      redisHits: this.metrics.redisHits,
      misses: this.metrics.misses,
      hitRatio: totalLookups > 0 ? Math.round((totalHits / totalLookups) * 10000) / 100 : 0,
      writes: this.metrics.writes,
      writeFailures: this.metrics.writeFailures,
      invalidations: this.metrics.invalidations,
      invalidationFailures: this.metrics.invalidationFailures,
      deserializationErrors: this.metrics.deserializationErrors,
      stampedeCoalesced: this.metrics.stampedeCoalesced,
      l1Entries: this.store.size,
      l1MaxEntries: MAX_L1_ENTRIES,
      inFlightRequests: this.inFlight.size,
      avgDbLoadMs:
        this.metrics.dbLoadCount > 0
          ? Math.round((this.metrics.dbTotalMs / this.metrics.dbLoadCount) * 100) / 100
          : 0,
      ttlsMs: CACHE_TTLS,
      byNamespace: this.metrics.byNamespace,
      redis: redisService.getStats(),
    };
  }

  async getHealth() {
    const ping = await redisService.ping();
    return {
      status: ping.ok ? "healthy_redis" : "healthy_l1_fallback",
      redisConnected: ping.ok,
      redisLatencyMs: ping.latencyMs,
      metrics: this.getMetrics(),
      timestamp: new Date().toISOString(),
    };
  }
}

export const cacheService = new CacheService();
export default cacheService;
