import Redis from "ioredis";

const REDIS_OP_TIMEOUT_MS = Math.max(100, Number(process.env.REDIS_OP_TIMEOUT_MS) || 600);
const REDIS_CONNECT_TIMEOUT_MS = Math.max(500, Number(process.env.REDIS_CONNECT_TIMEOUT_MS) || 2500);
const CIRCUIT_BREAKER_THRESHOLD = Math.max(2, Number(process.env.REDIS_CIRCUIT_THRESHOLD) || 3);
const CIRCUIT_BREAKER_COOLDOWN_MS = Math.max(2000, Number(process.env.REDIS_CIRCUIT_COOLDOWN_MS) || 15000);

function sanitizeRedisHost(urlStr = "") {
  if (!urlStr) return "not_configured";
  try {
    const parsed = new URL(urlStr);
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}`;
  } catch {
    return "configured";
  }
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Redis operation timed out after ${ms}ms`)), ms);
      if (timer.unref) timer.unref();
    }),
  ]).finally(() => clearTimeout(timer));
}

class RedisService {
  constructor() {
    this.client = null;
    this.status = "disabled"; // disabled | connecting | ready | degraded
    this.consecutiveFailures = 0;
    this.circuitOpenedAt = 0;
    this.lastError = null;
    this.lastConnectedAt = null;
    this.opCount = 0;
    this.totalOpMs = 0;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return this.client;
    this.initialized = true;

    const redisUrl = (process.env.REDIS_URL || "").trim();
    if (!redisUrl) {
      this.status = "disabled";
      return null;
    }

    try {
      const useTls = redisUrl.startsWith("rediss://");
      this.status = "connecting";
      this.client = new Redis(redisUrl, {
        lazyConnect: true,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
        commandTimeout: REDIS_OP_TIMEOUT_MS,
        tls: useTls ? { rejectUnauthorized: process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== "false" } : undefined,
        retryStrategy: (times) => {
          // Cap retry backoff at 30 seconds so reconnect recovers cleanly when Redis returns
          return Math.min(times * 500, 30000);
        },
      });

      this.client.on("ready", () => {
        this.status = "ready";
        this.consecutiveFailures = 0;
        this.circuitOpenedAt = 0;
        this.lastError = null;
        this.lastConnectedAt = new Date().toISOString();
        console.log(
          JSON.stringify({
            level: "info",
            service: "redis",
            event: "ready",
            target: sanitizeRedisHost(redisUrl),
          })
        );
      });

      this.client.on("reconnecting", () => {
        if (this.status !== "degraded") this.status = "connecting";
      });

      this.client.on("end", () => {
        this.status = "degraded";
      });

      this.client.on("error", (err) => {
        this.lastError = err?.message || "Redis connection error";
        this.status = "degraded";
        // Never log credentials or full REDIS_URL
        if (this.consecutiveFailures < 2) {
          console.warn(
            JSON.stringify({
              level: "warn",
              service: "redis",
              event: "error",
              message: this.lastError,
              target: sanitizeRedisHost(redisUrl),
            })
          );
        }
      });

      // Initiate non-blocking background connection; startup must NEVER fail if Redis is down
      this.client.connect().catch((err) => {
        this.recordFailure(err);
      });
    } catch (err) {
      this.recordFailure(err);
      this.client = null;
    }

    return this.client;
  }

  isAvailable() {
    if (!this.initialized) this.init();
    if (!this.client) return false;
    if (this.status !== "ready" && this.client.status !== "ready") return false;
    if (this.circuitOpenedAt > 0) {
      if (Date.now() - this.circuitOpenedAt < CIRCUIT_BREAKER_COOLDOWN_MS) {
        return false;
      }
      // Half-open probe window
      this.circuitOpenedAt = 0;
      this.consecutiveFailures = 0;
    }
    return true;
  }

  recordSuccess(durationMs) {
    this.consecutiveFailures = 0;
    this.circuitOpenedAt = 0;
    this.opCount += 1;
    this.totalOpMs += durationMs;
  }

  recordFailure(err) {
    this.consecutiveFailures += 1;
    this.lastError = err?.message || "Redis operation failed";
    if (this.consecutiveFailures >= CIRCUIT_BREAKER_THRESHOLD) {
      this.circuitOpenedAt = Date.now();
      this.status = "degraded";
    }
  }

  async _exec(fn, timeoutMs = REDIS_OP_TIMEOUT_MS) {
    if (!this.isAvailable()) return { ok: false, value: null };
    const start = performance.now();
    try {
      const value = await withTimeout(fn(this.client), timeoutMs);
      this.recordSuccess(performance.now() - start);
      return { ok: true, value };
    } catch (err) {
      this.recordFailure(err);
      return { ok: false, value: null, error: err };
    }
  }

  async get(key) {
    return this._exec((c) => c.get(key));
  }

  async set(key, value, ttlMs) {
    return this._exec((c) => {
      if (ttlMs && ttlMs > 0) {
        return c.set(key, value, "PX", Math.round(ttlMs));
      }
      return c.set(key, value);
    });
  }

  async del(...keys) {
    const clean = keys.filter(Boolean);
    if (clean.length === 0) return { ok: true, value: 0 };
    return this._exec((c) => c.del(...clean));
  }

  async incr(key) {
    return this._exec((c) => c.incr(key));
  }

  async ping() {
    if (!this.initialized) this.init();
    if (!this.client) return { ok: false, latencyMs: null, status: this.status };
    const start = performance.now();
    try {
      const pong = await withTimeout(this.client.ping(), REDIS_OP_TIMEOUT_MS);
      const latencyMs = Math.round((performance.now() - start) * 100) / 100;
      this.recordSuccess(latencyMs);
      return { ok: pong === "PONG", latencyMs, status: "ready" };
    } catch (err) {
      this.recordFailure(err);
      return { ok: false, latencyMs: null, status: "degraded", error: err?.message };
    }
  }

  getStats() {
    return {
      configured: Boolean((process.env.REDIS_URL || "").trim()),
      target: sanitizeRedisHost(process.env.REDIS_URL || ""),
      status: this.status,
      circuitOpen: this.circuitOpenedAt > 0 && Date.now() - this.circuitOpenedAt < CIRCUIT_BREAKER_COOLDOWN_MS,
      consecutiveFailures: this.consecutiveFailures,
      lastConnectedAt: this.lastConnectedAt,
      lastError: this.lastError,
      avgOpLatencyMs: this.opCount > 0 ? Math.round((this.totalOpMs / this.opCount) * 100) / 100 : 0,
      opCount: this.opCount,
    };
  }

  async disconnect() {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        this.client.disconnect();
      }
      this.client = null;
      this.status = "disabled";
      this.initialized = false;
    }
  }
}

export const redisService = new RedisService();
export default redisService;
