const DEFAULT_MEDIA_CDN_URL = "https://media.naashyol.com";
const DEFAULT_BACKEND_URL = "https://naashyol-backend.onrender.com";

export const PRIVATE_UPLOAD_FOLDERS = new Set([
  "private",
  "documents",
  "vendor-docs",
  "vendor_documents",
  "kyc",
  "invoices",
  "receipts",
  "support",
  "disputes",
  "returns",
]);

export const PRIVATE_DOC_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "csv",
  "txt",
  "zip",
  "rar",
  "7z",
  "json",
  "xml",
]);

export const PUBLIC_MEDIA_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "avif",
  "gif",
  "svg",
  "ico",
  "bmp",
  "mp4",
  "webm",
  "mov",
  "m4v",
  "ogg",
]);

export function getPublicMediaBaseUrl() {
  return (
    process.env.MEDIA_CDN_URL ||
    process.env.PUBLIC_MEDIA_URL ||
    DEFAULT_MEDIA_CDN_URL
  ).replace(/\/+$/, "");
}

export function getBackendOriginUrl() {
  return (process.env.BACKEND_URL || DEFAULT_BACKEND_URL).replace(/\/+$/, "");
}

export function getFileExtension(filename = "") {
  const clean = String(filename || "").split("?")[0].split("#")[0];
  const lastDot = clean.lastIndexOf(".");
  if (lastDot === -1) return "";
  return clean.slice(lastDot + 1).toLowerCase();
}

export function isPrivateDocumentFilename(filename = "") {
  const clean = String(filename || "").trim().toLowerCase();
  if (!clean) return false;
  if (clean.startsWith("private_") || clean.includes("/private/")) return true;
  const ext = getFileExtension(clean);
  if (PRIVATE_DOC_EXTENSIONS.has(ext)) return true;
  return false;
}

export function isPrivateDocumentUpload({ folder = "", mimeType = "", filename = "", isPrivate = false } = {}) {
  if (isPrivate === true || isPrivate === "true") return true;
  const folderKey = String(folder || "").trim().toLowerCase();
  if (PRIVATE_UPLOAD_FOLDERS.has(folderKey)) return true;
  const lowerMime = String(mimeType || "").trim().toLowerCase();
  if (lowerMime && !lowerMime.startsWith("image/") && !lowerMime.startsWith("video/")) {
    return true;
  }
  return isPrivateDocumentFilename(filename);
}

export function buildPublicMediaUrl(filename) {
  const cleanName = String(filename || "").replace(/^\/+/, "");
  return `${getPublicMediaBaseUrl()}/api/upload/file/${cleanName}`;
}

export function buildPrivateDocumentUrl(filename) {
  const cleanName = String(filename || "").replace(/^\/+/, "");
  return `${getBackendOriginUrl()}/api/upload/private/${cleanName}`;
}

/**
 * Rewrites legacy public media URLs (Render backend, localhost:5000, relative /api/upload/file/ or /uploads/)
 * to https://media.naashyol.com/api/upload/file/<filename>, preserving exact filenames.
 * Private documents are NEVER rewritten to the public CDN domain.
 */
export function rewritePublicMediaUrl(value) {
  if (typeof value !== "string" || !value) return value;
  const trimmed = value.trim();
  if (!trimmed) return value;

  // Never rewrite data URLs or private routes
  if (trimmed.startsWith("data:") || trimmed.includes("/api/upload/private/")) {
    return trimmed;
  }

  // Match /api/upload/file/<filename> on legacy origins or relative paths
  const uploadFileMatch = trimmed.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|media\.naashyol\.com|localhost:5000|127\.0\.0\.1:5000))?\/?api\/upload\/file\/([^?#\s]+)(.*)$/i
  );
  if (uploadFileMatch) {
    const filename = uploadFileMatch[1];
    const suffix = uploadFileMatch[2] || "";
    if (isPrivateDocumentFilename(filename)) {
      return `${getBackendOriginUrl()}/api/upload/private/${filename}${suffix}`;
    }
    return `${getPublicMediaBaseUrl()}/api/upload/file/${filename}${suffix}`;
  }

  // Match legacy /uploads/<filename>
  const uploadsMatch = trimmed.match(
    /^(?:https?:\/\/(?:naashyol-backend\.onrender\.com|localhost:5000|127\.0\.0\.1:5000))?\/?uploads\/([^?#\s]+)(.*)$/i
  );
  if (uploadsMatch) {
    const filename = uploadsMatch[1];
    const suffix = uploadsMatch[2] || "";
    if (isPrivateDocumentFilename(filename)) {
      return `${getBackendOriginUrl()}/api/upload/private/${filename}${suffix}`;
    }
    return `${getPublicMediaBaseUrl()}/api/upload/file/${filename}${suffix}`;
  }

  return trimmed;
}

/**
 * Deeply rewrites public media URLs inside plain JSON response payloads
 * without mutating Mongoose documents or private document URLs.
 */
export function rewriteMediaUrlsDeep(input, depth = 0) {
  if (depth > 14 || input == null) return input;

  if (typeof input === "string") {
    if (
      input.includes("/api/upload/file/") ||
      input.includes("/uploads/")
    ) {
      return rewritePublicMediaUrl(input);
    }
    return input;
  }

  if (Array.isArray(input)) {
    let changed = false;
    const out = input.map((item) => {
      const next = rewriteMediaUrlsDeep(item, depth + 1);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? out : input;
  }

  if (typeof input === "object") {
    if (input instanceof Date || Buffer.isBuffer(input)) return input;
    // Handle Mongoose documents safely
    const plain = typeof input.toJSON === "function" ? input.toJSON() : input;
    if (plain === null || typeof plain !== "object") return plain;
    if (Array.isArray(plain)) return rewriteMediaUrlsDeep(plain, depth + 1);

    let changed = false;
    const out = {};
    for (const key of Object.keys(plain)) {
      const val = plain[key];
      const next = rewriteMediaUrlsDeep(val, depth + 1);
      if (next !== val) changed = true;
      out[key] = next;
    }
    return changed ? out : plain;
  }

  return input;
}
