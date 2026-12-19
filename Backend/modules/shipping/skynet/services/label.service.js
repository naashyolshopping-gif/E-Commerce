import fs from "fs/promises";
import path from "path";
import axios from "axios";
import {
  isR2Configured,
  uploadToR2,
  getFileFromR2,
} from "../../../../services/cloudflareR2Service.js";
import { getSkyNetRuntimeConfig } from "../client/endpoint.config.js";
import { SkyNetError } from "../utils/error.handler.js";

/**
 * Official SkyNet v12 Label Generation & Storage Service.
 * Verified PrintDoc endpoint from GETOnline Label Generation Element docs:
 *   https://ws01.ffdx.net/v4/printdoc/[labelFile]?accessid=[entityId]&shipno=[connote]&format=pic
 *
 * Supported official label designs:
 *   - docConnoteStyle2.aspx?qr=1  (4x6 label with QR — default)
 *   - docConnoteStyle1.aspx?qr=1  (A4 label with QR)
 *   - docConnoteStyle3.aspx       (4x6 Style 3)
 *   - docCommercialInvoice_pcs.aspx (Commercial Invoice with piece info)
 *
 * Server fetches the official label using EntityID (never exposed to browser) and persists
 * to Cloudflare R2 (or local uploads/skynet-labels fallback). NEVER fabricates fake labels.
 */
const ALLOWED_LABEL_FILES = new Set([
  "docConnoteStyle1.aspx?qr=1",
  "docConnoteStyle2.aspx?qr=1",
  "docConnoteStyle3.aspx",
  "docConnoteStyle3.aspx?level=item",
  "docCommercialInvoice_pcs.aspx",
  "docCommercialInvoice.aspx",
  "docSecurityDeclaration.aspx",
]);

const sanitizeFileSegment = (val) =>
  String(val || "shipment")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 60) || "shipment";

export const buildOfficialPrintDocUrl = ({
  entityId,
  connoteNumber,
  labelFile = "docConnoteStyle2.aspx?qr=1",
  format = "pic",
}) => {
  const safeFile = ALLOWED_LABEL_FILES.has(labelFile) ? labelFile : "docConnoteStyle2.aspx?qr=1";
  const base = String(process.env.SKYNET_PRINTDOC_BASE_URL || "https://ws01.ffdx.net/v4/printdoc").replace(/\/+$/, "");
  const sep = safeFile.includes("?") ? "&" : "?";
  const fmtPart = format ? `&format=${encodeURIComponent(format)}` : "";
  return `${base}/${safeFile}${sep}accessid=${encodeURIComponent(entityId)}&shipno=${encodeURIComponent(connoteNumber)}${fmtPart}`;
};

const detectLabelFormat = (buffer, contentType = "", fallbackFormat = "png") => {
  if (buffer && buffer.length >= 4) {
    const head = buffer.subarray(0, 4).toString("ascii");
    if (head === "%PDF") return { format: "pdf", mimeType: "application/pdf", ext: "pdf" };
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return { format: "png", mimeType: "image/png", ext: "png" };
    }
  }
  const ct = String(contentType || "").toLowerCase();
  if (ct.includes("pdf")) return { format: "pdf", mimeType: "application/pdf", ext: "pdf" };
  if (ct.includes("png")) return { format: "png", mimeType: "image/png", ext: "png" };
  if (ct.includes("html")) return { format: "html", mimeType: "text/html; charset=utf-8", ext: "html" };
  const f = String(fallbackFormat || "png").toLowerCase();
  if (f === "pdf") return { format: "pdf", mimeType: "application/pdf", ext: "pdf" };
  if (f === "epl") return { format: "epl", mimeType: "application/octet-stream", ext: "epl" };
  return { format: "png", mimeType: "image/png", ext: "png" };
};

export const fetchAndStoreOfficialSkyNetLabel = async ({
  shipment,
  labelFile = "docConnoteStyle2.aspx?qr=1",
  format = "pic",
  configOverride = null,
}) => {
  if (!shipment?.awbNumber) {
    throw new SkyNetError("Cannot retrieve SkyNet label without an assigned AWB/Connote number.", {
      code: "SKYNET_LABEL_NO_AWB",
      statusCode: 400,
    });
  }
  const cfg = configOverride || (await getSkyNetRuntimeConfig());
  if (!cfg.entityId) {
    throw new SkyNetError("SKYNET_ENTITY_ID is required to generate official SkyNet labels.", {
      code: "SKYNET_LABEL_NO_ENTITY_ID",
      statusCode: 503,
    });
  }

  const officialUrl = buildOfficialPrintDocUrl({
    entityId: cfg.entityId,
    connoteNumber: shipment.awbNumber,
    labelFile,
    format,
  });

  const res = await axios.get(officialUrl, {
    responseType: "arraybuffer",
    timeout: cfg.timeoutMs || 20000,
    validateStatus: () => true,
  });

  if (res.status >= 400) {
    throw new SkyNetError(`SkyNet PrintDoc label service returned HTTP ${res.status}`, {
      code: `SKYNET_LABEL_HTTP_${res.status}`,
      statusCode: 502,
    });
  }

  const buffer = Buffer.from(res.data);
  return storeOfficialSkyNetLabel({
    shipment,
    buffer,
    contentType: res.headers["content-type"] || "",
    fallbackFormat: format === "pic" ? "png" : format || "html",
  });
};

export const storeOfficialSkyNetLabel = async ({
  shipment,
  buffer = null,
  labelBase64 = "",
  labelUrl = "",
  contentType = "",
  fallbackFormat = "pdf",
}) => {
  let finalBuf = buffer;

  if (!finalBuf && labelBase64 && String(labelBase64).trim()) {
    const cleanB64 = String(labelBase64).replace(/^data:[^;]+;base64,/i, "").replace(/\s+/g, "");
    finalBuf = Buffer.from(cleanB64, "base64");
  } else if (!finalBuf && labelUrl && /^https?:\/\//i.test(String(labelUrl).trim())) {
    const res = await axios.get(String(labelUrl).trim(), {
      responseType: "arraybuffer",
      timeout: 15000,
    });
    finalBuf = Buffer.from(res.data);
    contentType = res.headers["content-type"] || contentType;
  }

  if (!finalBuf || finalBuf.length < 16) {
    throw new SkyNetError("SkyNet response did not contain valid official label data.", {
      code: "SKYNET_LABEL_DATA_MISSING",
      statusCode: 502,
    });
  }

  const { format, mimeType, ext } = detectLabelFormat(finalBuf, contentType, fallbackFormat);
  const awbClean = sanitizeFileSegment(shipment.awbNumber || shipment.internalReference);
  const filename = `skynet-labels/${awbClean}-${Date.now()}.${ext}`;

  if (isR2Configured()) {
    const url = await uploadToR2(finalBuf, filename, mimeType);
    return {
      storageProvider: "r2",
      storageKey: filename,
      url,
      format,
      mimeType,
      generatedAt: new Date(),
    };
  }

  const labelsDir = path.join(process.cwd(), "uploads", "skynet-labels");
  await fs.mkdir(labelsDir, { recursive: true });
  const localFile = `${awbClean}-${Date.now()}.${ext}`;
  const fullPath = path.join(labelsDir, localFile);
  await fs.writeFile(fullPath, finalBuf);

  return {
    storageProvider: "local",
    storageKey: `skynet-labels/${localFile}`,
    url: `/uploads/skynet-labels/${localFile}`,
    format,
    mimeType,
    generatedAt: new Date(),
  };
};

export const fetchStoredLabelStream = async (shipment) => {
  const label = shipment?.label;
  if (!label || !label.storageKey) {
    throw new SkyNetError(
      "No official SkyNet label is stored for this shipment yet. Complete booking with SkyNet first.",
      { code: "SKYNET_LABEL_NOT_FOUND", statusCode: 404 }
    );
  }

  const safeFilename = `${sanitizeFileSegment(shipment.awbNumber || shipment.internalReference)}.${label.format || "png"}`;
  const mimeType = label.mimeType || "image/png";

  if (label.storageProvider === "r2") {
    const r2Obj = await getFileFromR2(label.storageKey);
    if (!r2Obj || !r2Obj.Body) {
      throw new SkyNetError("Stored label could not be retrieved from Cloudflare R2.", {
        code: "SKYNET_LABEL_STORAGE_READ_ERROR",
        statusCode: 404,
      });
    }
    return {
      stream: r2Obj.Body,
      mimeType,
      filename: safeFilename,
    };
  }

  const fullPath = path.join(process.cwd(), "uploads", label.storageKey);
  const data = await fs.readFile(fullPath);
  return {
    buffer: data,
    mimeType,
    filename: safeFilename,
  };
};
