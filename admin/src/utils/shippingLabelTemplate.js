/**
 * NAASHYOL Official A5 Shipping Label Generator (Thermal Printer + Real A5 PDF Download).
 * - Uses original NAASHYOL logo (/naashyol-invoice-logo.png)
 * - Generates a real, scannable ISO/IEC 15417 Code-128B barcode for the SkyNet AWB
 * - Supports:
 *     1) printThermalA5ShippingLabel(shipment) -> Direct A5 (148mm x 210mm) thermal print iframe
 *     2) downloadShippingLabelPdf(shipment)     -> Genuine binary PDF-1.4 (A5 MediaBox 419.53 x 595.28 pt)
 */

const LOGO_PATH = "/naashyol-invoice-logo.png";

// Standard ISO/IEC 15417 Code 128 bar/space width patterns (indices 0..106)
const CODE128_PATTERNS = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112",
];

/**
 * Encodes an ASCII string into Code 128B modules (array of 0/1 bits).
 */
export function encodeCode128B(rawText) {
  const text = String(rawText || "").replace(/[^\x20-\x7E]/g, "").trim() || "0000000000";
  const codes = [104]; // Start Code B
  let checksum = 104;

  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop pattern

  const modules = [];
  for (const code of codes) {
    const pat = CODE128_PATTERNS[code];
    if (!pat) continue;
    let isBar = true;
    for (let j = 0; j < pat.length; j++) {
      const width = Number(pat[j]);
      for (let k = 0; k < width; k++) modules.push(isBar ? 1 : 0);
      isBar = !isBar;
    }
  }
  return modules;
}

export function buildCode128Svg(text, heightPx = 84) {
  const modules = encodeCode128B(text);
  const quiet = 10;
  const totalWidth = modules.length + quiet * 2;
  let rects = "";
  let i = 0;
  while (i < modules.length) {
    if (modules[i] === 1) {
      let run = 1;
      while (i + run < modules.length && modules[i + run] === 1) run++;
      rects += `<rect x="${i + quiet}" y="0" width="${run}" height="${heightPx}" fill="#000000"/>`;
      i += run;
    } else {
      i++;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${heightPx}" preserveAspectRatio="none" style="width:100%;height:${heightPx}px;display:block;shape-rendering:crispEdges;"><rect width="${totalWidth}" height="${heightPx}" fill="#ffffff"/>${rects}</svg>`;
}

const escapeHtml = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatMoney = (val) => {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatLabelDate = (rawDate) => {
  const d = rawDate ? new Date(rawDate) : new Date();
  if (Number.isNaN(d.getTime())) return String(rawDate || "");
  return d
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();
};

/**
 * Normalizes a NAASHYOL Shipment document (with optional populated order) into template fields.
 */
export function normalizeShipmentForLabel(shipment = {}) {
  const order = shipment.order && typeof shipment.order === "object" ? shipment.order : {};
  const receiver = shipment.receiver || {};
  const sender = shipment.sender || {};
  const currency = String(shipment.customs?.currency || "AED").trim().toUpperCase();

  const orderNumber =
    String(shipment.orderNumber || order.orderNumber || shipment.internalReference || "—").trim();
  const orderDate = formatLabelDate(order.createdAt || shipment.createdAt);

  const paymentMethodRaw = String(order.paymentMethod || (shipment.isCod ? "cod" : "card")).toLowerCase();
  const isCod = Boolean(shipment.isCod || paymentMethodRaw === "cod");
  const paymentStatusRaw = String(order.paymentStatus || (isCod ? "pending" : "paid")).toLowerCase();

  const paymentBadge = isCod ? "COD" : "PREPAID";
  const paymentMethodLabel = isCod ? "Cash on Delivery" : "Online / Card Payment";
  const paymentSubLabel = isCod
    ? paymentStatusRaw === "paid"
      ? "Paid"
      : "Payment pending"
    : "Payment received";

  const amountToCollect = isCod
    ? Number(shipment.codAmount || order.totalAmount || 0)
    : 0;
  const amountDisplay = isCod
    ? `${currency} ${formatMoney(amountToCollect)}*`
    : `${currency} 0.00 (PREPAID)`;

  const isReturnShipment = shipment.shipmentType === "return";
  const receiverName = String(receiver.contactName || receiver.companyName || "Customer").trim();
  const rawReceiverPhone = String(receiver.phone || "").trim();
  const isNaashyolPhone = (val) => String(val || "").replace(/[^\d]/g, "").endsWith("581199632");
  const receiverPhone =
    isReturnShipment || isNaashyolPhone(rawReceiverPhone) ? "" : rawReceiverPhone || "—";
  const receiverAddr1 = String(receiver.addressLine1 || "").trim();
  const receiverAddr2 = String(receiver.addressLine2 || "").trim();
  const receiverCityState = [receiver.city, receiver.state, receiver.postalCode]
    .map((x) => String(x || "").trim())
    .filter(Boolean)
    .join(", ");
  const receiverCountry = String(receiver.country || receiver.countryCode || "").trim();

  const packageCount = Math.max(1, Number(shipment.packageCount || shipment.packages?.length || 1));
  const weightKg = Number(shipment.totalWeightKg || 0);
  const weightDisplay = weightKg > 0 ? `${Number(weightKg.toFixed(3))} kg` : "—";

  const serviceSuffix = shipment.serviceCode ? ` (${shipment.serviceCode})` : "";
  const courierLabel = `SkyNet Worldwide Express${serviceSuffix}`;
  const awbNumber = String(shipment.awbNumber || shipment.internalReference || "").trim();

  const senderCompany = String(sender.companyName || "Naashyol – Fulfillment Center").trim();
  const rawAddr1 = String(sender.addressLine1 || "").trim();
  const rawAddr2 = String(sender.addressLine2 || "").trim();
  const senderCity = String(sender.city || "").trim();
  const senderCountry = String(sender.country || "United Arab Emirates").trim();
  // Avoid duplicating city/UAE if addressLine2 only repeats city/country (e.g. "Al Sharjah, UAE")
  const addr2DuplicatesCity =
    rawAddr2 &&
    senderCity &&
    rawAddr2.toLowerCase().includes(senderCity.toLowerCase()) &&
    /(uae|united arab emirates)/i.test(rawAddr2);
  const senderAddress = [rawAddr1, addr2DuplicatesCity ? "" : rawAddr2].filter(Boolean).join(", ");
  const senderCityCountry = [senderCity, senderCountry].filter(Boolean).join(", ");
  // Do not print NAASHYOL's phone number on shipping bills/labels
  const senderContactLine = "www.naashyol.com";

  return {
    orderNumber,
    orderDate,
    isCod,
    paymentBadge,
    paymentMethodLabel,
    paymentSubLabel,
    amountDisplay,
    receiverName,
    receiverPhone,
    receiverAddr1,
    receiverAddr2,
    receiverCityState,
    receiverCountry,
    packageText: `1 of ${packageCount}`,
    weightDisplay,
    courierLabel,
    awbNumber,
    senderCompany,
    senderAddress,
    senderCityCountry,
    senderContactLine,
  };
}

/**
 * Builds the exact A5 (148mm x 210mm) thermal-printer-ready HTML document.
 */
export function buildA5ShippingLabelHtml(shipment) {
  const data = normalizeShipmentForLabel(shipment);
  const barcodeSvg = buildCode128Svg(data.awbNumber, 66);
  const logoUrl =
    typeof window !== "undefined" ? `${window.location.origin}${LOGO_PATH}` : LOGO_PATH;

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Shipping Label ${escapeHtml(data.orderNumber)}</title>
    <style>
      @page {
        size: A5 portrait;
        margin: 4mm;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html, body {
        width: 100%;
        height: auto;
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #000000;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .label-sheet {
        width: 100%;
        padding: 3mm 4mm 2mm;
        display: flex;
        flex-direction: column;
        background: #ffffff;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .label-body {
        display: flex;
        flex-direction: column;
      }
      .header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5mm;
        padding-bottom: 3mm;
      }
      .brand-block {
        display: flex;
        flex-direction: column;
        gap: 1mm;
      }
      .brand-logo {
        height: 9.5mm;
        width: auto;
        max-width: 64mm;
        object-fit: contain;
        object-position: left center;
        display: block;
      }
      .brand-subtitle {
        font-size: 8pt;
        font-weight: 600;
        letter-spacing: 0.1em;
        color: #4b5563;
        text-transform: uppercase;
      }
      .payment-badge {
        border: 2px solid #000000;
        padding: 1.8mm 4.5mm;
        font-size: 10.5pt;
        font-weight: 800;
        letter-spacing: 0.06em;
        color: #000000;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .rule {
        border: 0;
        border-top: 1.3px solid #000000;
        width: 100%;
        margin: 0;
      }
      .section {
        padding: 3mm 0;
      }
      .order-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 5mm;
      }
      .micro-label {
        font-size: 7.2pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #4b5563;
        margin-bottom: 1mm;
      }
      .val-lg {
        font-size: 11pt;
        font-weight: 800;
        color: #000000;
      }
      .val-md {
        font-size: 10pt;
        font-weight: 700;
        color: #000000;
      }
      .addr-name {
        font-size: 11.5pt;
        font-weight: 800;
        color: #000000;
        margin-bottom: 1.2mm;
      }
      .addr-line {
        font-size: 9.2pt;
        line-height: 1.38;
        color: #111827;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5mm;
        align-items: start;
      }
      .grid-3 {
        display: grid;
        grid-template-columns: 0.7fr 0.85fr 1.65fr;
        gap: 3.5mm;
        align-items: start;
      }
      .sub-note {
        font-size: 8pt;
        color: #4b5563;
        margin-top: 0.6mm;
      }
      .amount-val {
        font-size: 12.5pt;
        font-weight: 800;
        color: #000000;
      }
      .barcode-section {
        padding: 3.5mm 0;
        text-align: center;
      }
      .barcode-wrap {
        margin: 2mm auto 2.2mm;
        width: 86%;
        max-width: 116mm;
        padding: 0.5mm 1.5mm;
        background: #ffffff;
      }
      .awb-text {
        font-size: 11.5pt;
        font-weight: 800;
        font-family: "Consolas", "Courier New", monospace;
        letter-spacing: 0.14em;
        color: #000000;
        margin-bottom: 0.6mm;
      }
      .awb-caption {
        font-size: 7.5pt;
        color: #4b5563;
      }
      .label-footer {
        margin-top: 1mm;
      }
      .footer {
        padding-top: 2.5mm;
        text-align: center;
        font-size: 7.8pt;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: #111827;
        text-transform: uppercase;
      }
      .text-right {
        text-align: right;
      }
    </style>
  </head>
  <body>
    <div class="label-sheet">
      <div class="label-body">
        <!-- Header -->
        <div class="header-row">
          <div class="brand-block">
            <img src="${escapeHtml(logoUrl)}" alt="NAASHYOL" class="brand-logo" />
            <div class="brand-subtitle">SHIPPING LABEL</div>
          </div>
          <div class="payment-badge">${escapeHtml(data.paymentBadge)}</div>
        </div>

        <hr class="rule" />

        <!-- Order Info -->
        <div class="section order-row">
          <div>
            <div class="micro-label">ORDER NUMBER</div>
            <div class="val-lg">${escapeHtml(data.orderNumber)}</div>
          </div>
          <div class="text-right">
            <div class="micro-label">ORDER DATE</div>
            <div class="val-lg">${escapeHtml(data.orderDate)}</div>
          </div>
        </div>

        <hr class="rule" />

        <!-- Ship To -->
        <div class="section">
          <div class="micro-label">SHIP TO / DELIVERY ADDRESS</div>
          <div class="addr-name">${escapeHtml(data.receiverName)}</div>
          ${data.receiverPhone ? `<div class="addr-line">Mobile: ${escapeHtml(data.receiverPhone)}</div>` : ""}
          ${data.receiverAddr2 ? `<div class="addr-line">Building / Unit: ${escapeHtml(data.receiverAddr2)}</div>` : ""}
          <div class="addr-line">Street / Area: ${escapeHtml(data.receiverAddr1 || "—")}</div>
          <div class="addr-line">City / State: ${escapeHtml(data.receiverCityState || "—")}</div>
          ${data.receiverCountry ? `<div class="addr-line" style="font-weight:600;">${escapeHtml(data.receiverCountry)}</div>` : ""}
        </div>

        <hr class="rule" />

        <!-- Payment -->
        <div class="section grid-2">
          <div>
            <div class="micro-label">PAYMENT METHOD</div>
            <div class="val-md">${escapeHtml(data.paymentMethodLabel)}</div>
            <div class="sub-note">${escapeHtml(data.paymentSubLabel)}</div>
          </div>
          <div>
            <div class="micro-label">AMOUNT TO COLLECT</div>
            <div class="amount-val">${escapeHtml(data.amountDisplay)}</div>
          </div>
        </div>

        <hr class="rule" />

        <!-- Package / Weight / Courier -->
        <div class="section grid-3">
          <div>
            <div class="micro-label">PACKAGE</div>
            <div class="val-md">${escapeHtml(data.packageText)}</div>
          </div>
          <div>
            <div class="micro-label">WEIGHT</div>
            <div class="val-md">${escapeHtml(data.weightDisplay)}</div>
          </div>
          <div>
            <div class="micro-label">COURIER</div>
            <div class="val-md">${escapeHtml(data.courierLabel)}</div>
          </div>
        </div>

        <hr class="rule" />

        <!-- AWB Barcode -->
        <div class="barcode-section">
          <div class="micro-label">AIR WAYBILL / TRACKING NUMBER</div>
          <div class="barcode-wrap">${barcodeSvg}</div>
          <div class="awb-text">${escapeHtml(data.awbNumber)}</div>
          <div class="awb-caption">SkyNet Worldwide Express AWB</div>
        </div>

        <hr class="rule" />

        <!-- Ship From -->
        <div class="section">
          <div class="micro-label">SHIP FROM / RETURN ADDRESS</div>
          <div class="val-md" style="margin-bottom:1.5mm;">${escapeHtml(data.senderCompany)}</div>
          ${data.senderAddress ? `<div class="addr-line">${escapeHtml(data.senderAddress)}</div>` : ""}
          <div class="addr-line">${escapeHtml(data.senderCityCountry)}</div>
          <div class="addr-line">${escapeHtml(data.senderContactLine)}</div>
        </div>
      </div>

      <div class="label-footer">
        <hr class="rule" />
        <div class="footer">THANK YOU FOR SHOPPING WITH NAASHYOL</div>
      </div>
    </div>
  </body>
</html>`;
}

/**
 * Opens the A5 (148mm x 210mm) thermal-printer-ready print dialog cleanly inside a hidden iframe.
 */
export function printThermalA5ShippingLabel(shipment) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const html = buildA5ShippingLabelHtml(shipment);
  const existing = document.getElementById("nashyol-a5-shipping-label-print-frame");
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

  const iframe = document.createElement("iframe");
  iframe.id = "nashyol-a5-shipping-label-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  const frameWin = iframe.contentWindow;
  const frameDoc = frameWin?.document;
  if (!frameWin || !frameDoc) {
    iframe.remove();
    return;
  }

  const cleanup = () => {
    try {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    } catch {
      /* ignore */
    }
  };

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      frameWin.onafterprint = cleanup;
      frameWin.focus();
      frameWin.print();
    } finally {
      setTimeout(cleanup, 60000);
    }
  };

  const logoEl = frameDoc.querySelector("img.brand-logo");
  if (logoEl && !logoEl.complete) {
    logoEl.onload = () => setTimeout(triggerPrint, 60);
    logoEl.onerror = () => setTimeout(triggerPrint, 60);
    setTimeout(triggerPrint, 1200);
  } else {
    setTimeout(triggerPrint, 140);
  }
}

// ── Binary A5 PDF-1.4 Builder (Zero Dependencies) ──

const loadImage = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const wrapCanvasText = (ctx, text, maxWidth) => {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
};

/**
 * Wraps a raw JPEG Uint8Array into a valid, standards-compliant single-page A5 PDF-1.4 document.
 * A5 portrait dimensions: 148mm x 210mm = 419.53 x 595.28 PDF points.
 */
function buildSinglePageA5PdfFromJpeg(jpegBytes, imgWidthPx, imgHeightPx) {
  const encoder = new TextEncoder();
  const pageW = 419.53;
  const pageH = 595.28;

  const chunks = [];
  const offsets = [0];
  let byteLength = 0;

  const pushStr = (s) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLength += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    byteLength += b.length;
  };
  const startObj = (num) => {
    offsets[num] = byteLength;
    pushStr(`${num} 0 obj\n`);
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // 1: Catalog
  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page (A5)
  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode JPEG)
  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Page Content Stream
  const contentStr = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStr);
  startObj(5);
  pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr("endstream\nendobj\n");

  // Cross-reference table
  const xrefOffset = byteLength;
  pushStr("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(byteLength);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return new Blob([out], { type: "application/pdf" });
}

/**
 * Renders the exact A5 NAASHYOL Shipping Label (with original logo & real Code-128B barcode)
 * into a genuine downloadable A5 .pdf file.
 */
export async function downloadShippingLabelPdf(shipment) {
  const data = normalizeShipmentForLabel(shipment);

  // A5 portrait at ~210 DPI (1240 x 1754 px) — razor-sharp & fast
  const W = 1240;
  const H = 1754;
  const M = 76; // margin
  const contentW = W - M * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Pure white thermal-friendly background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const fontBase = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  const drawRule = (yPos) => {
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(M, yPos);
    ctx.lineTo(W - M, yPos);
    ctx.stroke();
  };

  let y = M;

  // ── 1. Header: Original NAASHYOL Logo + COD/PREPAID Box ──
  const logoImg = await loadImage(
    typeof window !== "undefined" ? `${window.location.origin}${LOGO_PATH}` : LOGO_PATH
  );
  if (logoImg && logoImg.naturalWidth > 0) {
    const logoH = 82;
    const logoW = Math.min(460, Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH));
    ctx.drawImage(logoImg, M, y, logoW, logoH);
  } else {
    ctx.fillStyle = "#000000";
    ctx.font = `800 54px ${fontBase}`;
    ctx.fillText("NAASHYOL", M, y + 58);
  }

  ctx.fillStyle = "#4b5563";
  ctx.font = `600 26px ${fontBase}`;
  ctx.fillText("SHIPPING LABEL", M, y + 118);

  // Payment badge box (top right)
  ctx.font = `800 32px ${fontBase}`;
  const badgeW = Math.max(132, Math.ceil(ctx.measureText(data.paymentBadge).width) + 56);
  const badgeH = 74;
  const badgeX = W - M - badgeW;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 4;
  ctx.strokeRect(badgeX, y + 6, badgeW, badgeH);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.fillText(data.paymentBadge, badgeX + badgeW / 2, y + 54);
  ctx.textAlign = "left";

  y += 148;
  drawRule(y);

  // ── 2. Order Number & Order Date ──
  y += 46;
  ctx.fillStyle = "#4b5563";
  ctx.font = `600 23px ${fontBase}`;
  ctx.fillText("ORDER NUMBER", M, y);
  ctx.textAlign = "right";
  ctx.fillText("ORDER DATE", W - M, y);

  y += 44;
  ctx.fillStyle = "#000000";
  ctx.font = `800 36px ${fontBase}`;
  ctx.textAlign = "left";
  ctx.fillText(data.orderNumber, M, y);
  ctx.textAlign = "right";
  ctx.fillText(data.orderDate, W - M, y);
  ctx.textAlign = "left";

  y += 38;
  drawRule(y);

  // ── 3. Ship To / Delivery Address ──
  y += 46;
  ctx.fillStyle = "#4b5563";
  ctx.font = `600 23px ${fontBase}`;
  ctx.fillText("SHIP TO / DELIVERY ADDRESS", M, y);

  y += 46;
  ctx.fillStyle = "#000000";
  ctx.font = `800 38px ${fontBase}`;
  ctx.fillText(data.receiverName, M, y);

  ctx.fillStyle = "#111827";
  ctx.font = `400 30px ${fontBase}`;
  const shipToLines = [
    ...(data.receiverPhone ? [`Mobile: ${data.receiverPhone}`] : []),
    ...(data.receiverAddr2 ? [`Building / Unit: ${data.receiverAddr2}`] : []),
    `Street / Area: ${data.receiverAddr1 || "—"}`,
    `City / State: ${data.receiverCityState || "—"}`,
  ];
  y += 44;
  for (const rawLine of shipToLines) {
    const wrapped = wrapCanvasText(ctx, rawLine, contentW);
    for (const wl of wrapped) {
      ctx.fillText(wl, M, y);
      y += 42;
    }
  }
  if (data.receiverCountry) {
    ctx.font = `600 31px ${fontBase}`;
    ctx.fillStyle = "#000000";
    ctx.fillText(data.receiverCountry, M, y + 2);
    y += 42;
  }

  y += 14;
  drawRule(y);

  // ── 4. Payment Method & Amount to Collect ──
  y += 46;
  const col2X = M + Math.round(contentW * 0.5);
  ctx.fillStyle = "#4b5563";
  ctx.font = `600 23px ${fontBase}`;
  ctx.fillText("PAYMENT METHOD", M, y);
  ctx.fillText("AMOUNT TO COLLECT", col2X, y);

  y += 44;
  ctx.fillStyle = "#000000";
  ctx.font = `700 33px ${fontBase}`;
  ctx.fillText(data.paymentMethodLabel, M, y);
  ctx.font = `800 40px ${fontBase}`;
  ctx.fillText(data.amountDisplay, col2X, y);

  y += 34;
  ctx.fillStyle = "#4b5563";
  ctx.font = `400 25px ${fontBase}`;
  ctx.fillText(data.paymentSubLabel, M, y);

  y += 34;
  drawRule(y);

  // ── 5. Package / Weight / Courier ──
  y += 46;
  const c2X = M + Math.round(contentW * 0.24);
  const c3X = M + Math.round(contentW * 0.48);
  ctx.fillStyle = "#4b5563";
  ctx.font = `600 23px ${fontBase}`;
  ctx.fillText("PACKAGE", M, y);
  ctx.fillText("WEIGHT", c2X, y);
  ctx.fillText("COURIER", c3X, y);

  y += 44;
  ctx.fillStyle = "#000000";
  ctx.font = `700 31px ${fontBase}`;
  ctx.fillText(data.packageText, M, y);
  ctx.fillText(data.weightDisplay, c2X, y);
  const courierLines = wrapCanvasText(ctx, data.courierLabel, W - M - c3X);
  let cy = y;
  for (const cl of courierLines) {
    ctx.fillText(cl, c3X, cy);
    cy += 38;
  }

  y = Math.max(y + 42, cy + 12);
  drawRule(y);

  // ── 6. Air Waybill / Tracking Number + Real Code 128B Barcode ──
  y += 48;
  ctx.textAlign = "center";
  ctx.fillStyle = "#4b5563";
  ctx.font = `600 24px ${fontBase}`;
  ctx.fillText("AIR WAYBILL / TRACKING NUMBER", W / 2, y);

  y += 28;
  const modules = encodeCode128B(data.awbNumber);
  const maxBarW = contentW - 80;
  const modW = Math.max(3, Math.floor(maxBarW / modules.length));
  const barTotalW = modW * modules.length;
  const barStartX = Math.round((W - barTotalW) / 2);
  const barH = 190;

  ctx.fillStyle = "#000000";
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] === 1) {
      ctx.fillRect(barStartX + i * modW, y, modW, barH);
    }
  }

  y += barH + 46;
  ctx.fillStyle = "#000000";
  ctx.font = `800 38px "Consolas", "Courier New", monospace`;
  ctx.fillText(data.awbNumber, W / 2, y);

  y += 34;
  ctx.fillStyle = "#4b5563";
  ctx.font = `400 24px ${fontBase}`;
  ctx.fillText("SkyNet Worldwide Express AWB", W / 2, y);
  ctx.textAlign = "left";

  y += 38;
  drawRule(y);

  // ── 7. Ship From / Return Address ──
  y += 46;
  ctx.fillStyle = "#4b5563";
  ctx.font = `600 23px ${fontBase}`;
  ctx.fillText("SHIP FROM / RETURN ADDRESS", M, y);

  y += 44;
  ctx.fillStyle = "#000000";
  ctx.font = `700 33px ${fontBase}`;
  ctx.fillText(data.senderCompany, M, y);

  ctx.fillStyle = "#111827";
  ctx.font = `400 28px ${fontBase}`;
  y += 40;
  const fromLines = [
    ...(data.senderAddress ? [data.senderAddress] : []),
    data.senderCityCountry,
    data.senderContactLine,
  ];
  for (const fl of fromLines) {
    const wrapped = wrapCanvasText(ctx, fl, contentW);
    for (const wl of wrapped) {
      ctx.fillText(wl, M, y);
      y += 38;
    }
  }

  // ── 8. Footer pinned cleanly near bottom of A5 page ──
  const footerRuleY = H - M - 58;
  drawRule(footerRuleY);
  ctx.textAlign = "center";
  ctx.fillStyle = "#111827";
  ctx.font = `700 24px ${fontBase}`;
  ctx.fillText("THANK YOU FOR SHOPPING WITH NAASHYOL", W / 2, footerRuleY + 42);
  ctx.textAlign = "left";

  // Convert canvas to JPEG bytes and wrap into a valid A5 PDF-1.4 file
  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.96);
  const b64 = jpegDataUrl.split(",")[1];
  const binStr = atob(b64);
  const jpegBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) jpegBytes[i] = binStr.charCodeAt(i);

  const pdfBlob = buildSinglePageA5PdfFromJpeg(jpegBytes, W, H);
  const safeRef = (data.awbNumber || data.orderNumber || "label").replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `NAASHYOL-Shipping-Label-${safeRef}.pdf`;

  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return filename;
}
