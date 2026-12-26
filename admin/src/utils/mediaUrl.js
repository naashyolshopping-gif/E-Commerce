const DEFAULT_MEDIA_CDN_URL = "https://media.naashyol.com";
const DEFAULT_BACKEND_URL = "https://naashyol-backend.onrender.com";

const PRIVATE_DOC_EXT_RE = /\.(pdf|docx?|xlsx?|csv|txt|zip|rar|7z|json|xml)(\?.*)?$/i;

export function getPublicMediaBase() {
  return (
    import.meta.env.VITE_MEDIA_URL ||
    import.meta.env.VITE_MEDIA_CDN_URL ||
    DEFAULT_MEDIA_CDN_URL
  ).replace(/\/+$/, "");
}

export function getBackendBase() {
  return (
    import.meta.env.VITE_BACKEND_URL ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
    DEFAULT_BACKEND_URL
  ).replace(/\/+$/, "");
}

export function isPrivateDocUrl(url = "") {
  const lower = String(url || "").toLowerCase();
  if (lower.includes("/api/upload/private/") || lower.includes("private_")) return true;
  return PRIVATE_DOC_EXT_RE.test(lower);
}

/**
 * Resolves public media URLs (product, variant, category, banner, blog, review images & videos)
 * to https://media.naashyol.com/api/upload/file/<filename>, preserving filenames.
 * Private documents stay on the backend origin and are excluded from CDN.
 */
export function resolvePublicMediaUrl(img) {
  if (!img || typeof img !== "string") return "";
  const trimmed = img.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;

  const mediaBase = getPublicMediaBase();
  const backendBase = getBackendBase();

  if (trimmed.includes("/api/upload/private/")) {
    if (trimmed.startsWith("/")) return `${backendBase}${trimmed}`;
    return trimmed.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
  }

  const uploadFileMatch = trimmed.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|media\.naashyol\.com|localhost:5000|127\.0\.0\.1:5000))?\/?api\/upload\/file\/([^?#\s]+)(.*)$/i
  );
  if (uploadFileMatch) {
    const filename = uploadFileMatch[1];
    const suffix = uploadFileMatch[2] || "";
    if (isPrivateDocUrl(filename)) {
      return `${backendBase}/api/upload/private/${filename}${suffix}`;
    }
    return `${mediaBase}/api/upload/file/${filename}${suffix}`;
  }

  const uploadsMatch = trimmed.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|localhost:5000|127\.0\.0\.1:5000))?\/?uploads\/([^?#\s]+)(.*)$/i
  );
  if (uploadsMatch) {
    const filename = uploadsMatch[1];
    const suffix = uploadsMatch[2] || "";
    if (isPrivateDocUrl(filename)) {
      return `${backendBase}/api/upload/private/${filename}${suffix}`;
    }
    return `${mediaBase}/api/upload/file/${filename}${suffix}`;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `${mediaBase}/${trimmed.replace(/^\/+/, "")}`;
}

/**
 * Resolves private documents (vendor KYC, invoices, PDFs) directly to backend origin (no CDN caching).
 */
export function resolvePrivateDocUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  const backendBase = getBackendBase();

  if (trimmed.includes("/api/upload/private/")) {
    if (trimmed.startsWith("/")) return `${backendBase}${trimmed}`;
    return trimmed.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
  }

  const match = trimmed.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|media\.naashyol\.com|localhost:5000|127\.0\.0\.1:5000))?\/?api\/upload\/file\/([^?#\s]+)(.*)$/i
  );
  if (match) {
    return `${backendBase}/api/upload/private/${match[1]}${match[2] || ""}`;
  }

  if (trimmed.includes("localhost:5000") || trimmed.includes("127.0.0.1:5000")) {
    return trimmed.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
  }
  if (trimmed.startsWith("/")) return `${backendBase}${trimmed}`;
  return trimmed;
}
