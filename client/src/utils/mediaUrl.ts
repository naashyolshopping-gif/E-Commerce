const DEFAULT_PUBLIC_MEDIA_BASE = "https://media.naashyol.com";
const DEFAULT_BACKEND_BASE = "https://naashyol-backend.onrender.com";

const PRIVATE_DOC_EXT_RE = /\.(pdf|docx?|xlsx?|csv|txt|zip|rar|7z|json|xml)(\?.*)?$/i;
const RASTER_IMAGE_EXT_RE = /\.(jpe?g|png|webp)(\?.*)?$/i;

// ── Automatic CDN -> Backend Origin DNS Failover Circuit Breaker ──
// Protects visitors on ISPs whose DNS resolver fails to resolve media.naashyol.com (ERR_NAME_NOT_RESOLVED)
const CDN_FAILOVER_STORAGE_KEY = "naashyol_cdn_failover_until";
const CDN_FAILOVER_TTL_MS = 10 * 60_000; // 10 minutes
let cdnMarkedUnreachable = false;
let cdnConfirmedHealthy = false;
let cdnConsecutiveFailures = 0;
const cdnFailoverListeners = new Set<() => void>();

function readPersistedCdnFailover(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = sessionStorage.getItem(CDN_FAILOVER_STORAGE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    if (Number.isFinite(until) && Date.now() < until) {
      return true;
    }
    sessionStorage.removeItem(CDN_FAILOVER_STORAGE_KEY);
  } catch {}
  return false;
}

export function isCdnHostUnreachable(): boolean {
  if (cdnMarkedUnreachable) return true;
  if (readPersistedCdnFailover()) {
    cdnMarkedUnreachable = true;
    return true;
  }
  return false;
}

export function markCdnHostHealthy(): void {
  cdnConfirmedHealthy = true;
  cdnConsecutiveFailures = 0;
  if (cdnMarkedUnreachable) {
    cdnMarkedUnreachable = false;
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(CDN_FAILOVER_STORAGE_KEY);
      } catch {}
    }
  }
}

export function reportCdnImageFailure(): boolean {
  if (cdnMarkedUnreachable) return true;
  cdnConsecutiveFailures += 1;
  // Trip global failover after 2 failures when CDN has not confirmed healthy (or 4 failures anytime)
  const threshold = cdnConfirmedHealthy ? 4 : 2;
  if (cdnConsecutiveFailures >= threshold) {
    cdnMarkedUnreachable = true;
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          CDN_FAILOVER_STORAGE_KEY,
          String(Date.now() + CDN_FAILOVER_TTL_MS)
        );
      } catch {}
    }
    cdnFailoverListeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
    return true;
  }
  return false;
}

export function subscribeCdnFailover(listener: () => void): () => void {
  cdnFailoverListeners.add(listener);
  return () => {
    cdnFailoverListeners.delete(listener);
  };
}

export function getPublicMediaBase(): string {
  if (isCdnHostUnreachable()) {
    return getBackendBase();
  }
  return (
    process.env.NEXT_PUBLIC_MEDIA_URL ||
    process.env.NEXT_PUBLIC_MEDIA_CDN_URL ||
    DEFAULT_PUBLIC_MEDIA_BASE
  ).replace(/\/+$/, "");
}

export function getRawConfiguredMediaBase(): string {
  return (
    process.env.NEXT_PUBLIC_MEDIA_URL ||
    process.env.NEXT_PUBLIC_MEDIA_CDN_URL ||
    DEFAULT_PUBLIC_MEDIA_BASE
  ).replace(/\/+$/, "");
}

export function getBackendBase(): string {
  return (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    DEFAULT_BACKEND_BASE
  ).replace(/\/+$/, "");
}

export function isCdnMediaUrl(url: string): boolean {
  if (!url) return false;
  const rawCdn = getRawConfiguredMediaBase();
  return url.startsWith(`${rawCdn}/api/upload/file/`) || url.startsWith("https://media.naashyol.com/api/upload/file/");
}

/**
 * Rewrites a media.naashyol.com URL directly to the backend origin (e.g. naashyol-backend.onrender.com)
 * so images still load cleanly when a visitor's ISP DNS cannot resolve media.naashyol.com.
 */
export function toBackendOriginMediaUrl(url: string): string {
  if (!url || typeof url !== "string") return url;
  const backendBase = getBackendBase();
  const match = url.match(
    /^(?:https?:\/\/(?:media\.naashyol\.com|naashyol-backend\.onrender\.com|localhost:5000|127\.0\.0\.1:5000))?\/?api\/upload\/file\/([^?#\s]+)(.*)$/i
  );
  if (match) {
    return `${backendBase}/api/upload/file/${match[1]}${match[2] || ""}`;
  }
  return url;
}

export function isPrivateMediaPath(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes("/api/upload/private/") || lower.includes("private_")) return true;
  return PRIVATE_DOC_EXT_RE.test(lower);
}

/**
 * Resolves any public media URL (product, variant, category, banner, blog, avatar, video)
 * to https://media.naashyol.com/api/upload/file/<filename> (or backend origin automatically
 * if the user's ISP DNS cannot resolve the CDN host), preserving exact filenames.
 * Private documents stay on the backend origin and are never routed through the public CDN.
 */
export function resolveMediaUrl(raw?: unknown): string {
  let str = "";
  if (typeof raw === "string") {
    str = raw.trim();
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const candidate = obj.url || obj.src || obj.image || obj.path || "";
    str = typeof candidate === "string" ? candidate.trim() : "";
  }
  if (!str) return "";
  if (str.startsWith("data:") || str.startsWith("blob:")) return str;

  const mediaBase = getPublicMediaBase();
  const backendBase = getBackendBase();

  // Keep private documents on backend origin (excluded from CDN)
  if (str.includes("/api/upload/private/")) {
    if (str.startsWith("/")) return `${backendBase}${str}`;
    return str.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
  }

  // Rewrite /api/upload/file/<filename> across legacy Render, localhost, CDN, or relative paths
  const uploadFileMatch = str.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|media\.naashyol\.com|localhost:5000|127\.0\.0\.1:5000))?\/?api\/upload\/file\/([^?#\s]+)(.*)$/i
  );
  if (uploadFileMatch) {
    const filename = uploadFileMatch[1];
    const suffix = uploadFileMatch[2] || "";
    if (isPrivateMediaPath(filename)) {
      return `${backendBase}/api/upload/private/${filename}${suffix}`;
    }
    return `${mediaBase}/api/upload/file/${filename}${suffix}`;
  }

  // Rewrite legacy /uploads/<filename>
  const uploadsMatch = str.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|localhost:5000|127\.0\.0\.1:5000))?\/?uploads\/([^?#\s]+)(.*)$/i
  );
  if (uploadsMatch) {
    const filename = uploadsMatch[1];
    const suffix = uploadsMatch[2] || "";
    if (isPrivateMediaPath(filename)) {
      return `${backendBase}/api/upload/private/${filename}${suffix}`;
    }
    return `${mediaBase}/api/upload/file/${filename}${suffix}`;
  }

  return str;
}

function isManagedUploadFileUrl(url: string): boolean {
  if (!url || isPrivateMediaPath(url)) return false;
  const mediaBase = getPublicMediaBase();
  const backendBase = getBackendBase();
  return (
    url.startsWith(`${mediaBase}/api/upload/file/`) ||
    url.startsWith(`${backendBase}/api/upload/file/`)
  );
}

/**
 * Builds responsive WebP srcset entries for public media hosted on CDN or backend origin.
 * Uses compact canonical width presets to maximize Cloudflare CDN cache hit ratios
 * and prevent oversized downloads on mobile product cards.
 */
export function buildResponsiveMediaSrcSet(
  resolvedUrl: string,
  preset: "card" | "hero" | "detail" = "card"
): string | undefined {
  if (!isManagedUploadFileUrl(resolvedUrl)) return undefined;
  if (!RASTER_IMAGE_EXT_RE.test(resolvedUrl)) return undefined;
  if (resolvedUrl.includes("?")) return undefined;

  const widths =
    preset === "hero"
      ? [640, 960, 1200]
      : preset === "detail"
      ? [480, 768, 1200]
      : [320, 480, 640];

  return widths
    .map((w) => `${resolvedUrl}?w=${w}&fmt=webp ${w}w`)
    .join(", ");
}

/**
 * Returns an optimized single WebP URL for cards/thumbnails so even the default `src`
 * downloads a small ~20KB WebP instead of a 2MB PNG.
 */
export function buildOptimizedMediaSrc(
  resolvedUrl: string,
  width: number = 640
): string {
  if (!isManagedUploadFileUrl(resolvedUrl)) return resolvedUrl;
  if (!RASTER_IMAGE_EXT_RE.test(resolvedUrl)) return resolvedUrl;
  if (resolvedUrl.includes("?")) return resolvedUrl;
  return `${resolvedUrl}?w=${width}&fmt=webp`;
}
