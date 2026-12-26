import fs from "fs";
import path from "path";
import { isR2Configured, uploadToR2, getFileFromR2 } from "../services/cloudflareR2Service.js";
import {
  buildPublicMediaUrl,
  buildPrivateDocumentUrl,
  getBackendOriginUrl,
  isPrivateDocumentFilename,
  isPrivateDocumentUpload,
  rewritePublicMediaUrl,
  getFileExtension,
} from "../utils/mediaUrl.js";

let sharpModulePromise = null;
async function getSharp() {
  if (!sharpModulePromise) {
    sharpModulePromise = import("sharp")
      .then((m) => {
        const s = m.default || m;
        // Keep libvips memory footprint lean on constrained Render dynos
        try {
          if (typeof s.concurrency === "function") s.concurrency(2);
          if (typeof s.cache === "function") s.cache({ memory: 32, files: 10, items: 50 });
        } catch (_) {}
        return s;
      })
      .catch(() => null);
  }
  return sharpModulePromise;
}

// ── Bounded LRU cache + in-flight coalescing + concurrency cap for on-the-fly WebP transforms ──
const MAX_TRANSFORM_CACHE_BYTES = Math.max(
  5 * 1024 * 1024,
  Number(process.env.MEDIA_TRANSFORM_CACHE_MB || 32) * 1024 * 1024
);
const MAX_CONCURRENT_SHARP = Math.max(1, Number(process.env.MEDIA_SHARP_CONCURRENCY || 3));
const MAX_SHARP_QUEUE_WAITERS = 10;

const transformCache = new Map(); // key -> { buf, contentType, etag, bytes }
let transformCacheBytes = 0;
const inFlightTransforms = new Map(); // key -> Promise<{ buf, contentType, etag } | null>
let activeSharpJobs = 0;
const sharpWaitQueue = [];

function getTransformCached(key) {
  const entry = transformCache.get(key);
  if (!entry) return null;
  // Refresh LRU order
  transformCache.delete(key);
  transformCache.set(key, entry);
  return entry;
}

function setTransformCached(key, entry) {
  if (!entry || !entry.buf || entry.bytes > 2 * 1024 * 1024) return; // Don't cache >2MB single blobs
  if (transformCache.has(key)) {
    transformCacheBytes -= transformCache.get(key).bytes;
    transformCache.delete(key);
  }
  while (transformCacheBytes + entry.bytes > MAX_TRANSFORM_CACHE_BYTES && transformCache.size > 0) {
    const oldestKey = transformCache.keys().next().value;
    const oldest = transformCache.get(oldestKey);
    transformCache.delete(oldestKey);
    if (oldest) transformCacheBytes -= oldest.bytes;
  }
  transformCache.set(key, entry);
  transformCacheBytes += entry.bytes;
}

function acquireSharpSlot() {
  if (activeSharpJobs < MAX_CONCURRENT_SHARP) {
    activeSharpJobs += 1;
    return Promise.resolve(true);
  }
  if (sharpWaitQueue.length >= MAX_SHARP_QUEUE_WAITERS) {
    // Queue saturated: gracefully fall back to streaming the original R2 asset immediately
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    sharpWaitQueue.push(resolve);
  });
}

function releaseSharpSlot() {
  if (sharpWaitQueue.length > 0) {
    const nextResolve = sharpWaitQueue.shift();
    nextResolve(true);
  } else {
    activeSharpJobs = Math.max(0, activeSharpJobs - 1);
  }
}

function pipeStreamSafely(readable, res) {
  if (!readable) {
    if (!res.headersSent) return res.status(404).json({ message: "File stream unavailable" });
    return res.end();
  }
  const cleanup = () => {
    try {
      if (typeof readable.destroy === "function" && !readable.destroyed) {
        readable.destroy();
      }
    } catch (_) {}
  };
  readable.on("error", (streamErr) => {
    console.warn("Media stream error:", streamErr?.message);
    if (!res.headersSent) {
      res.status(502).json({ message: "Upstream media stream error" });
    } else if (!res.writableEnded) {
      res.end();
    }
    cleanup();
  });
  res.on("close", cleanup);
  return readable.pipe(res);
}

const USER_UPLOAD_FOLDERS = new Set(["reviews", "support", "avatars", "returns", "disputes"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB maximum size for all image uploads site-wide
const ALLOWED_USER_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const OPTIMIZABLE_RASTER_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_RESIZE_WIDTHS = [160, 240, 320, 480, 640, 768, 960, 1200, 1600, 1920];

const EXT_TO_MIME = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  pdf: "application/pdf",
};

function sanitizeFilename(raw = "") {
  return path.basename(String(raw || "").trim());
}

function snapResizeWidth(rawWidth) {
  const w = Number(rawWidth);
  if (!Number.isFinite(w) || w <= 0) return null;
  for (const allowed of ALLOWED_RESIZE_WIDTHS) {
    if (w <= allowed) return allowed;
  }
  return ALLOWED_RESIZE_WIDTHS[ALLOWED_RESIZE_WIDTHS.length - 1];
}

async function streamToBuffer(readable) {
  const chunks = [];
  for await (const chunk of readable) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function setPublicMediaCacheHeaders(res, { contentType, etag, contentLength } = {}) {
  if (contentType) res.setHeader("Content-Type", contentType);
  if (etag) res.setHeader("ETag", etag);
  if (contentLength) res.setHeader("Content-Length", String(contentLength));
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("CDN-Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("Cloudflare-CDN-Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
}

function setPrivateNoCacheHeaders(res, { contentType, contentLength } = {}) {
  if (contentType) res.setHeader("Content-Type", contentType);
  if (contentLength) res.setHeader("Content-Length", String(contentLength));
  res.setHeader("Cache-Control", "private, no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Cloudflare-CDN-Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
}

export const uploadImage = async (req, res) => {
  try {
    let buffer = null;
    let ext = "png";
    let mimeType = "image/png";
    const { image, folder, isPrivate: bodyPrivate, preserveFormat } = req.body || {};

    if (req.file) {
      buffer = req.file.buffer || fs.readFileSync(req.file.path);
      mimeType = req.file.mimetype || "image/png";
      ext = (req.file.originalname?.split(".").pop() || "png").toLowerCase();
    } else if (typeof image === "string" && image.startsWith("data:")) {
      const matches = image.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        mimeType = matches[1] || "application/octet-stream";
        const subType = mimeType.split("/")[1] || "bin";
        ext = subType === "svg+xml"
          ? "svg"
          : subType === "vnd.openxmlformats-officedocument.wordprocessingml.document"
            ? "docx"
            : subType === "msword"
              ? "doc"
              : subType === "plain"
                ? "txt"
                : subType.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "bin";
        buffer = Buffer.from(matches[2], "base64");
      }
    } else if (typeof image === "string" && (image.startsWith("http://") || image.startsWith("https://"))) {
      return res.status(200).json({ url: rewritePublicMediaUrl(image) });
    }

    if (!buffer) {
      return res.status(400).json({ message: "No valid image provided" });
    }

    const lowerMime = String(mimeType || "").toLowerCase();
    const isImageMime = lowerMime.startsWith("image/");
    const folderKey = typeof folder === "string" ? folder.trim().toLowerCase() : "";

    if (USER_UPLOAD_FOLDERS.has(folderKey) && !ALLOWED_USER_IMAGE_MIMES.has(lowerMime)) {
      return res.status(400).json({ message: "Only JPG, PNG, and WebP images are allowed" });
    }

    if (isImageMime && buffer.length > MAX_IMAGE_BYTES) {
      return res.status(400).json({ message: "Image size must be 5MB or less" });
    }

    const isPrivateDoc = isPrivateDocumentUpload({
      folder: folderKey,
      mimeType: lowerMime,
      filename: req.file?.originalname || `upload.${ext}`,
      isPrivate: bodyPrivate === true || bodyPrivate === "true" || req.query?.private === "true",
    });

    // Optimize public raster images into compressed WebP (preserving transparency & orientation)
    const shouldOptimizeToWebp =
      !isPrivateDoc &&
      preserveFormat !== true &&
      preserveFormat !== "true" &&
      OPTIMIZABLE_RASTER_MIMES.has(lowerMime);

    if (shouldOptimizeToWebp) {
      const sharp = await getSharp();
      if (sharp) {
        try {
          const optimized = await sharp(buffer)
            .rotate()
            .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
            .webp({ quality: 80, effort: 3 })
            .toBuffer();

          if (optimized && optimized.length > 0 && optimized.length <= buffer.length * 1.05) {
            buffer = optimized;
            mimeType = "image/webp";
            ext = "webp";
          }
        } catch (optErr) {
          console.warn("WebP optimization skipped for upload:", optErr?.message);
        }
      }
    }

    const prefix = isPrivateDoc ? "private_" : "upload_";
    const filename = `${prefix}${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;

    // Upload to Cloudflare R2 if configured
    if (isR2Configured()) {
      try {
        const url = await uploadToR2(buffer, filename, mimeType, { isPrivate: isPrivateDoc });
        return res.status(200).json({
          url,
          filename,
          storage: "cloudflare_r2",
          isPrivate: isPrivateDoc,
          optimizedWebp: mimeType === "image/webp",
        });
      } catch (r2Err) {
        console.error("Cloudflare R2 upload error, falling back to local:", r2Err);
      }
    }

    // Fallback: Local storage
    const uploadDir = path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    fs.writeFileSync(path.join(uploadDir, filename), buffer);
    // Local fallback files live on this backend instance, NOT on media.naashyol.com R2
    const url = isPrivateDoc
      ? buildPrivateDocumentUrl(filename)
      : `${getBackendOriginUrl()}/api/upload/file/${filename}`;

    return res.status(200).json({
      url,
      filename,
      storage: "local",
      isPrivate: isPrivateDoc,
      optimizedWebp: mimeType === "image/webp",
    });
  } catch (err) {
    console.error("Upload error:", err);
    return res.status(500).json({ message: "Failed to upload image" });
  }
};

async function serveMediaInternal(req, res, { forcePrivate = false } = {}) {
  try {
    const filename = sanitizeFilename(req.params.filename);

    if (!filename) {
      return res.status(400).json({ message: "Filename is required" });
    }

    const isPrivate = forcePrivate || isPrivateDocumentFilename(filename);
    const ext = getFileExtension(filename);
    const fallbackMime = EXT_TO_MIME[ext] || "application/octet-stream";

    // Optional on-the-fly responsive resize / WebP conversion for public raster images
    const requestedWidth = !isPrivate ? snapResizeWidth(req.query?.w) : null;
    const requestedWebp = !isPrivate && String(req.query?.fmt || "").toLowerCase() === "webp";
    const requestedQuality = Math.min(90, Math.max(55, Number(req.query?.q) || 78));
    const wantsTransform = !isPrivate && Boolean(requestedWidth || requestedWebp);
    const transformCacheKey = wantsTransform
      ? `${filename}|w=${requestedWidth || 0}|webp=${requestedWebp ? 1 : 0}|q=${requestedQuality}`
      : null;

    // 0. Fast-path: Serve already-transformed WebP thumbnail directly from bounded RAM LRU (<2ms)
    if (transformCacheKey) {
      const memHit = getTransformCached(transformCacheKey);
      if (memHit) {
        if (memHit.etag && req.headers["if-none-match"] === memHit.etag) {
          setPublicMediaCacheHeaders(res, { etag: memHit.etag });
          res.setHeader("X-Media-Cache", "HIT-RAM");
          return res.status(304).end();
        }
        setPublicMediaCacheHeaders(res, {
          contentType: memHit.contentType,
          etag: memHit.etag,
          contentLength: memHit.bytes,
        });
        res.setHeader("X-Media-Cache", "HIT-RAM");
        if (req.method === "HEAD") return res.status(200).end();
        return res.send(memHit.buf);
      }
    }

    // 1. Try fetching from Cloudflare R2 first
    if (isR2Configured()) {
      // Coalesce concurrent requests for the same transformed variant so R2 + sharp run only ONCE
      if (transformCacheKey && inFlightTransforms.has(transformCacheKey)) {
        const coalesced = await inFlightTransforms.get(transformCacheKey);
        if (coalesced) {
          if (coalesced.etag && req.headers["if-none-match"] === coalesced.etag) {
            setPublicMediaCacheHeaders(res, { etag: coalesced.etag });
            return res.status(304).end();
          }
          setPublicMediaCacheHeaders(res, {
            contentType: coalesced.contentType,
            etag: coalesced.etag,
            contentLength: coalesced.bytes,
          });
          res.setHeader("X-Media-Cache", "COALESCED");
          if (req.method === "HEAD") return res.status(200).end();
          return res.send(coalesced.buf);
        }
      }

      const fileData = await getFileFromR2(filename);
      if (fileData && fileData.Body) {
        const sourceMime = String(fileData.ContentType || fallbackMime).toLowerCase();
        const canTransform =
          wantsTransform &&
          OPTIMIZABLE_RASTER_MIMES.has(sourceMime);

        if (canTransform) {
          const sharp = await getSharp();
          if (sharp) {
            const cleanBaseEtag = fileData.ETag ? String(fileData.ETag).replace(/"/g, "") : filename;
            const outMimeExpected = requestedWebp || sourceMime === "image/webp" ? "image/webp" : sourceMime;
            const computedEtag = `"${cleanBaseEtag}-w${requestedWidth || 0}-q${requestedQuality}-${outMimeExpected}"`;

            if (req.headers["if-none-match"] === computedEtag) {
              try { fileData.Body.destroy?.(); } catch (_) {}
              setPublicMediaCacheHeaders(res, { etag: computedEtag });
              return res.status(304).end();
            }

            const slotAcquired = await acquireSharpSlot();
            if (slotAcquired) {
              const workPromise = (async () => {
                try {
                  const rawBuf = await streamToBuffer(fileData.Body);
                  let pipeline = sharp(rawBuf).rotate();
                  if (requestedWidth) {
                    pipeline = pipeline.resize({ width: requestedWidth, withoutEnlargement: true });
                  }
                  let outMime = sourceMime;
                  if (requestedWebp || sourceMime === "image/webp") {
                    pipeline = pipeline.webp({ quality: requestedQuality, effort: 2 });
                    outMime = "image/webp";
                  }
                  const outBuf = await pipeline.toBuffer();
                  const entry = {
                    buf: outBuf,
                    contentType: outMime,
                    etag: computedEtag,
                    bytes: outBuf.length,
                  };
                  setTransformCached(transformCacheKey, entry);
                  return entry;
                } catch (transformErr) {
                  console.warn("Image transform fallback to original:", transformErr?.message);
                  return null;
                } finally {
                  releaseSharpSlot();
                }
              })();

              inFlightTransforms.set(transformCacheKey, workPromise);
              const transformed = await workPromise.finally(() => {
                inFlightTransforms.delete(transformCacheKey);
              });

              if (transformed) {
                setPublicMediaCacheHeaders(res, {
                  contentType: transformed.contentType,
                  etag: transformed.etag,
                  contentLength: transformed.bytes,
                });
                res.setHeader("X-Media-Cache", "MISS-TRANSFORM");
                if (req.method === "HEAD") return res.status(200).end();
                return res.send(transformed.buf);
              }

              // Re-fetch stream cleanly for original fallback if sharp failed
              const origRetry = await getFileFromR2(filename);
              if (origRetry && origRetry.Body) {
                setPublicMediaCacheHeaders(res, {
                  contentType: sourceMime,
                  etag: origRetry.ETag,
                  contentLength: origRetry.ContentLength,
                });
                if (req.method === "HEAD") {
                  try { origRetry.Body.destroy?.(); } catch (_) {}
                  return res.status(200).end();
                }
                return pipeStreamSafely(origRetry.Body, res);
              }
            }
          }
        }

        if (isPrivate) {
          setPrivateNoCacheHeaders(res, {
            contentType: sourceMime,
            contentLength: fileData.ContentLength,
          });
        } else {
          if (fileData.ETag && req.headers["if-none-match"] === fileData.ETag) {
            try { fileData.Body.destroy?.(); } catch (_) {}
            setPublicMediaCacheHeaders(res, { etag: fileData.ETag });
            return res.status(304).end();
          }
          setPublicMediaCacheHeaders(res, {
            contentType: sourceMime,
            etag: fileData.ETag,
            contentLength: fileData.ContentLength,
          });
        }

        if (req.method === "HEAD") {
          try { fileData.Body.destroy?.(); } catch (_) {}
          return res.status(200).end();
        }
        return pipeStreamSafely(fileData.Body, res);
      }
    }

    // 2. Fallback to local uploads folder
    const localPath = path.join(process.cwd(), "uploads", filename);
    if (fs.existsSync(localPath)) {
      if (isPrivate) {
        setPrivateNoCacheHeaders(res, { contentType: fallbackMime });
      } else {
        setPublicMediaCacheHeaders(res, { contentType: fallbackMime });
      }
      return res.sendFile(localPath);
    }

    return res.status(404).json({ message: "File not found" });
  } catch (err) {
    console.error("Error serving file:", err);
    return res.status(500).json({ message: "Failed to serve file" });
  }
}

// Public CDN-cached media route (automatically disables caching if a private document is ever requested here)
export const serveFile = async (req, res) => {
  return serveMediaInternal(req, res, { forcePrivate: false });
};

// Dedicated private document route (strictly excluded from Cloudflare CDN and browser caching)
export const servePrivateFile = async (req, res) => {
  return serveMediaInternal(req, res, { forcePrivate: true });
};
