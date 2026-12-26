const DEFAULT_PUBLIC_MEDIA_BASE = "https://media.naashyol.com";
const DEFAULT_BACKEND_BASE = "https://naashyol-backend.onrender.com";

const PRIVATE_DOC_EXT_RE = /\.(pdf|docx?|xlsx?|csv|txt|zip|rar|7z|json|xml)(\?.*)?$/i;
const RASTER_IMAGE_EXT_RE = /\.(jpe?g|png|webp)(\?.*)?$/i;

export function getPublicMediaBase(): string {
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

export function isPrivateMediaPath(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes("/api/upload/private/") || lower.includes("private_")) return true;
  return PRIVATE_DOC_EXT_RE.test(lower);
}

/**
 * Resolves any public media URL (product, variant, category, banner, blog, avatar, video)
 * to https://media.naashyol.com/api/upload/file/<filename>, preserving exact filenames.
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

  // Rewrite /api/upload/file/<filename> across legacy Render, localhost, or relative paths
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

/**
 * Builds responsive WebP srcset entries for public media hosted on media.naashyol.com.
 */
export function buildResponsiveMediaSrcSet(resolvedUrl: string): string | undefined {
  if (!resolvedUrl || isPrivateMediaPath(resolvedUrl)) return undefined;
  const mediaBase = getPublicMediaBase();
  if (!resolvedUrl.startsWith(`${mediaBase}/api/upload/file/`)) return undefined;
  if (!RASTER_IMAGE_EXT_RE.test(resolvedUrl)) return undefined;
  if (resolvedUrl.includes("?")) return undefined;

  const widths = [320, 640, 960, 1200];
  return widths
    .map((w) => `${resolvedUrl}?w=${w}&fmt=webp ${w}w`)
    .join(", ");
}
