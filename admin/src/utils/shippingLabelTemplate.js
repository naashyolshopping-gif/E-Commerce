/**
 * NAASHYOL Official A5 Shipping Label & Itemized Billing Summary
 * (Thermal Printer + Real Single-Page A5 PDF Download).
 * - Uses original NAASHYOL logo (/naashyol-invoice-logo.png)
 * - Lists all ordered products with quantities, unit prices, and line amounts
 * - Displays itemized Subtotal, Discount (if any), VAT/Tax (if any),
 *   Delivery/Shipping Charge, COD Charge (if applicable), Total Amount, & Amount to Collect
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

export function buildCode128Svg(text, heightPx = 56) {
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

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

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

const cleanProductDisplayName = (rawName = "") => {
  const s = String(rawName || "").trim();
  if (!s) return "Product";
  // Strip noisy trailing parenthesized SKU codes like "(SKU-INV-238898-BLUE)" for cleaner readability
  return s.replace(/\s*\(SKU-[^)]+\)\s*$/i, "").trim() || s;
};

const truncateText = (val, maxLen) => {
  const clean = String(val || "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
};

/**
 * Normalizes a NAASHYOL Shipment document (with populated order & customs items) into label + invoice fields.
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

  // Build itemized product list from populated Order.items first, falling back to Shipment.customs.items
  const rawOrderItems = Array.isArray(order.items) && order.items.length > 0 ? order.items : [];
  const rawCustomsItems =
    Array.isArray(shipment.customs?.items) && shipment.customs.items.length > 0
      ? shipment.customs.items
      : [];

  const lineItems = (rawOrderItems.length > 0 ? rawOrderItems : rawCustomsItems).map((it) => {
    const qty = Math.max(1, Number(it.quantity ?? it.qty ?? 1) || 1);
    const unitPrice = round2(Number(it.price ?? it.unitValue ?? 0));
    const lineTotal = round2(
      it.totalValue !== undefined && rawOrderItems.length === 0
        ? Number(it.totalValue)
        : unitPrice * qty
    );
    const baseName = cleanProductDisplayName(it.title || it.name || it.description || "Product");
    const attrs = Array.isArray(it.attributes)
      ? it.attributes
          .filter((a) => a && a.value)
          .map((a) => String(a.value).trim())
          .filter(Boolean)
          .join(", ")
      : "";
    return {
      name: attrs ? `${baseName} (${attrs})` : baseName,
      sku: String(it.sku || "").trim(),
      qty,
      unitPrice,
      lineTotal,
    };
  });

  // Billing breakdown (exact customer-facing figures)
  const itemsSubtotal = round2(
    lineItems.length > 0
      ? lineItems.reduce((s, it) => s + it.lineTotal, 0)
      : Number(shipment.customs?.declaredValue || 0)
  );

  const couponDiscount = round2(Number(order.couponDiscount || 0));
  const productReferralDiscount = round2(Number(order.productReferralDiscount || 0));
  const referralDiscount = round2(Number(order.referralDiscount || order.pointsUsed || 0));
  const explicitDiscount = round2(Number(order.discountAmount || 0));
  const totalDiscount = round2(
    couponDiscount + productReferralDiscount + referralDiscount > 0
      ? couponDiscount + productReferralDiscount + referralDiscount
      : explicitDiscount + referralDiscount
  );

  const rawShippingCharge = round2(Math.max(0, Number(order.shippingCharge || 0)));
  const rawDeliveryCharge = round2(Math.max(0, Number(order.deliveryCharge || 0)));
  const rawCodFee = round2(Math.max(0, Number(order.codFee || 0)));

  const shippingCharge =
    rawShippingCharge > 0
      ? rawShippingCharge
      : !isCod && rawDeliveryCharge > 0
        ? rawDeliveryCharge
        : 0;
  const codFee = isCod
    ? rawCodFee > 0
      ? rawCodFee
      : round2(Math.max(0, rawDeliveryCharge - shippingCharge))
    : 0;
  const taxAmount = round2(Math.max(0, Number(order.taxAmount || 0)));
  const taxRate = Number(order.taxRate || 0);

  const computedTotal = round2(
    Math.max(0, itemsSubtotal - totalDiscount + taxAmount + shippingCharge + codFee)
  );
  const grandTotal = round2(
    Number(order.totalAmount || 0) > 0
      ? Number(order.totalAmount)
      : isCod && Number(shipment.codAmount || 0) > 0
        ? Number(shipment.codAmount)
        : computedTotal
  );

  const amountToCollect = isCod
    ? round2(Number(shipment.codAmount || grandTotal || 0))
    : 0;
  const amountDisplay = isCod
    ? `${currency} ${formatMoney(amountToCollect)}`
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
  const addr2DuplicatesCity =
    rawAddr2 &&
    senderCity &&
    rawAddr2.toLowerCase().includes(senderCity.toLowerCase()) &&
    /(uae|united arab emirates)/i.test(rawAddr2);
  const senderAddress = [rawAddr1, addr2DuplicatesCity ? "" : rawAddr2].filter(Boolean).join(", ");
  const senderCityCountry = [senderCity, senderCountry].filter(Boolean).join(", ");
  const senderContactLine = "www.naashyol.com";

  return {
    currency,
    orderNumber,
    orderDate,
    isCod,
    paymentBadge,
    paymentMethodLabel,
    paymentSubLabel,
    lineItems,
    itemsSubtotal,
    totalDiscount,
    taxAmount,
    taxRate,
    shippingCharge,
    codFee,
    grandTotal,
    amountToCollect,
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
 * Builds the exact single-page A5 (148mm x 210mm) thermal-printer-ready HTML document
 * containing shipping details, itemized products & prices, billing breakdown, and Code-128B barcode.
 */
export function buildA5ShippingLabelHtml(shipment) {
  const data = normalizeShipmentForLabel(shipment);
  const compact = data.lineItems.length >= 4;
  const barcodeSvg = buildCode128Svg(data.awbNumber, compact ? 44 : 52);
  const logoUrl =
    typeof window !== "undefined" ? `${window.location.origin}${LOGO_PATH}` : LOGO_PATH;

  const billingRows = [
    {
      label: "Items Subtotal",
      value: `${data.currency} ${formatMoney(data.itemsSubtotal)}`,
    },
    ...(data.totalDiscount > 0
      ? [{ label: "Discount", value: `-${data.currency} ${formatMoney(data.totalDiscount)}` }]
      : []),
    ...(data.taxAmount > 0
      ? [
          {
            label: data.taxRate > 0 ? `VAT (${data.taxRate}%)` : "VAT / Tax",
            value: `${data.currency} ${formatMoney(data.taxAmount)}`,
          },
        ]
      : []),
    {
      label: "Delivery Charge",
      value:
        data.shippingCharge > 0
          ? `${data.currency} ${formatMoney(data.shippingCharge)}`
          : "FREE",
    },
    ...(data.codFee > 0
      ? [{ label: "COD Charge", value: `${data.currency} ${formatMoney(data.codFee)}` }]
      : []),
  ];

  const itemsHtml =
    data.lineItems.length > 0
      ? data.lineItems
          .map(
            (it) => `
            <tr>
              <td class="item-name">${escapeHtml(truncateText(it.name, compact ? 44 : 56))}</td>
              <td class="num">${it.qty}</td>
              <td class="num">${formatMoney(it.unitPrice)}</td>
              <td class="num bold">${formatMoney(it.lineTotal)}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="item-name">Order Items</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Shipping Label ${escapeHtml(data.orderNumber)}</title>
    <style>
      @page {
        size: A5 portrait;
        margin: 3.5mm;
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
        padding: 2mm 3.5mm 1.5mm;
        display: flex;
        flex-direction: column;
        background: #ffffff;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4mm;
        padding-bottom: 2.2mm;
      }
      .brand-block {
        display: flex;
        flex-direction: column;
        gap: 0.6mm;
      }
      .brand-logo {
        height: 8mm;
        width: auto;
        max-width: 56mm;
        object-fit: contain;
        object-position: left center;
        display: block;
      }
      .brand-subtitle {
        font-size: 7pt;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #374151;
        text-transform: uppercase;
      }
      .payment-badge {
        border: 1.8px solid #000000;
        padding: 1.2mm 3.5mm;
        font-size: 9.5pt;
        font-weight: 800;
        letter-spacing: 0.06em;
        color: #000000;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .rule {
        border: 0;
        border-top: 1.2px solid #000000;
        width: 100%;
        margin: 0;
      }
      .rule-thin {
        border: 0;
        border-top: 0.7px solid #9ca3af;
        width: 100%;
        margin: 1.5mm 0;
      }
      .section {
        padding: ${compact ? "1.8mm 0" : "2.2mm 0"};
      }
      .order-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 4mm;
      }
      .micro-label {
        font-size: 6.5pt;
        font-weight: 700;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        color: #4b5563;
        margin-bottom: 0.7mm;
      }
      .val-lg {
        font-size: 10pt;
        font-weight: 800;
        color: #000000;
      }
      .val-md {
        font-size: 8.8pt;
        font-weight: 700;
        color: #000000;
      }
      .addr-name {
        font-size: 10pt;
        font-weight: 800;
        color: #000000;
        margin-bottom: 0.6mm;
      }
      .addr-line {
        font-size: 8pt;
        line-height: 1.3;
        color: #111827;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4mm;
        align-items: start;
      }
      .grid-3 {
        display: grid;
        grid-template-columns: 0.68fr 0.78fr 1.54fr;
        gap: 3mm;
        align-items: start;
      }
      .sub-note {
        font-size: 7.2pt;
        color: #4b5563;
        margin-top: 0.4mm;
      }
      .amount-val {
        font-size: 11pt;
        font-weight: 800;
        color: #000000;
      }
      table.items-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 0.8mm;
      }
      table.items-table th {
        font-size: 6.5pt;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #374151;
        text-align: left;
        border-bottom: 1px solid #000000;
        padding: 0.8mm 0.8mm;
      }
      table.items-table th.num,
      table.items-table td.num {
        text-align: right;
        white-space: nowrap;
      }
      table.items-table td {
        font-size: ${compact ? "7.2pt" : "7.8pt"};
        padding: ${compact ? "0.7mm 0.8mm" : "1mm 0.8mm"};
        border-bottom: 0.5px solid #e5e7eb;
        vertical-align: top;
        color: #111827;
      }
      table.items-table td.item-name {
        font-weight: 600;
        color: #000000;
      }
      table.items-table td.bold {
        font-weight: 700;
        color: #000000;
      }
      .billing-box {
        margin-top: 1.5mm;
        padding-top: 1mm;
        display: flex;
        flex-direction: column;
        gap: 0.6mm;
      }
      .bill-row {
        display: flex;
        justify-content: space-between;
        font-size: 7.6pt;
        color: #1f2937;
      }
      .bill-row.total {
        margin-top: 0.8mm;
        padding-top: 1mm;
        border-top: 1px solid #000000;
        font-size: 9pt;
        font-weight: 800;
        color: #000000;
      }
      .barcode-section {
        padding: ${compact ? "1.8mm 0" : "2.2mm 0"};
        text-align: center;
      }
      .barcode-wrap {
        margin: 1.2mm auto 1.2mm;
        width: 84%;
        max-width: 112mm;
        padding: 0.4mm 1mm;
        background: #ffffff;
      }
      .awb-text {
        font-size: 10pt;
        font-weight: 800;
        font-family: "Consolas", "Courier New", monospace;
        letter-spacing: 0.14em;
        color: #000000;
      }
      .awb-caption {
        font-size: 6.8pt;
        color: #4b5563;
      }
      .footer {
        padding-top: 1.8mm;
        text-align: center;
        font-size: 7.2pt;
        font-weight: 700;
        letter-spacing: 0.08em;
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
      <!-- Header -->
      <div class="header-row">
        <div class="brand-block">
          <img src="${escapeHtml(logoUrl)}" alt="NAASHYOL" class="brand-logo" />
          <div class="brand-subtitle">SHIPPING LABEL &amp; INVOICE</div>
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
        <div class="addr-line">City / State: ${escapeHtml(data.receiverCityState || "—")}${data.receiverCountry ? `, <strong>${escapeHtml(data.receiverCountry)}</strong>` : ""}</div>
      </div>

      <hr class="rule" />

      <!-- Itemized Products & Customer Billing Summary -->
      <div class="section">
        <div class="micro-label">ORDER ITEMS &amp; BILLING (${escapeHtml(data.currency)})</div>
        <table class="items-table">
          <thead>
            <tr>
              <th>Product</th>
              <th class="num">Qty</th>
              <th class="num">Price</th>
              <th class="num">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>
        <div class="billing-box">
          ${billingRows
            .map(
              (r) => `<div class="bill-row"><span>${escapeHtml(r.label)}</span><span>${escapeHtml(r.value)}</span></div>`
            )
            .join("")}
          <div class="bill-row total">
            <span>TOTAL ORDER AMOUNT</span>
            <span>${escapeHtml(data.currency)} ${formatMoney(data.grandTotal)}</span>
          </div>
        </div>
      </div>

      <hr class="rule" />

      <!-- Payment & Amount to Collect -->
      <div class="section grid-2">
        <div>
          <div class="micro-label">PAYMENT METHOD</div>
          <div class="val-md">${escapeHtml(data.paymentMethodLabel)}</div>
          <div class="sub-note">${escapeHtml(data.paymentSubLabel)}</div>
        </div>
        <div class="text-right">
          <div class="micro-label">${data.isCod ? "COD AMOUNT TO COLLECT" : "AMOUNT TO COLLECT"}</div>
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
        <div class="val-md" style="margin-bottom:0.5mm;">${escapeHtml(data.senderCompany)}</div>
        <div class="addr-line">${escapeHtml([data.senderAddress, data.senderCityCountry].filter(Boolean).join(", "))}</div>
        <div class="addr-line">${escapeHtml(data.senderContactLine)}</div>
      </div>

      <hr class="rule" />
      <div class="footer">THANK YOU FOR SHOPPING WITH NAASHYOL</div>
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
 * Renders the complete single-page A5 NAASHYOL Shipping Label & Itemized Invoice
 * (with original logo, product names + unit prices, billing summary, and real Code-128B barcode)
 * into a genuine downloadable A5 .pdf file.
 */
export async function downloadShippingLabelPdf(shipment) {
  const data = normalizeShipmentForLabel(shipment);
  const compact = data.lineItems.length >= 4;

  // A5 portrait at ~210 DPI (1240 x 1754 px)
  const W = 1240;
  const H = 1754;
  const M = 64;
  const contentW = W - M * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const fontBase = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  const drawRule = (yPos, width = 2.6, color = "#000000") => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(M, yPos);
    ctx.lineTo(W - M, yPos);
    ctx.stroke();
  };

  let y = M - 8;

  // ── 1. Header: Original NAASHYOL Logo + COD/PREPAID Box ──
  const logoImg = await loadImage(
    typeof window !== "undefined" ? `${window.location.origin}${LOGO_PATH}` : LOGO_PATH
  );
  if (logoImg && logoImg.naturalWidth > 0) {
    const logoH = 66;
    const logoW = Math.min(380, Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH));
    ctx.drawImage(logoImg, M, y, logoW, logoH);
  } else {
    ctx.fillStyle = "#000000";
    ctx.font = `800 48px ${fontBase}`;
    ctx.fillText("NAASHYOL", M, y + 50);
  }

  ctx.fillStyle = "#374151";
  ctx.font = `700 22px ${fontBase}`;
  ctx.fillText("SHIPPING LABEL & INVOICE", M, y + 96);

  ctx.font = `800 28px ${fontBase}`;
  const badgeW = Math.max(122, Math.ceil(ctx.measureText(data.paymentBadge).width) + 46);
  const badgeH = 62;
  const badgeX = W - M - badgeW;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 3.5;
  ctx.strokeRect(badgeX, y + 6, badgeW, badgeH);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.fillText(data.paymentBadge, badgeX + badgeW / 2, y + 48);
  ctx.textAlign = "left";

  y += 116;
  drawRule(y);

  // ── 2. Order Number & Order Date ──
  y += 32;
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText("ORDER NUMBER", M, y);
  ctx.textAlign = "right";
  ctx.fillText("ORDER DATE", W - M, y);

  y += 34;
  ctx.fillStyle = "#000000";
  ctx.font = `800 30px ${fontBase}`;
  ctx.textAlign = "left";
  ctx.fillText(data.orderNumber, M, y);
  ctx.textAlign = "right";
  ctx.fillText(data.orderDate, W - M, y);
  ctx.textAlign = "left";

  y += 22;
  drawRule(y);

  // ── 3. Ship To / Delivery Address ──
  y += 30;
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText("SHIP TO / DELIVERY ADDRESS", M, y);

  y += 34;
  ctx.fillStyle = "#000000";
  ctx.font = `800 30px ${fontBase}`;
  ctx.fillText(data.receiverName, M, y);

  ctx.fillStyle = "#111827";
  ctx.font = `400 24px ${fontBase}`;
  const shipToLines = [
    ...(data.receiverPhone ? [`Mobile: ${data.receiverPhone}`] : []),
    ...(data.receiverAddr2 ? [`Building / Unit: ${data.receiverAddr2}`] : []),
    `Street / Area: ${data.receiverAddr1 || "—"}`,
    `City / State: ${data.receiverCityState || "—"}${data.receiverCountry ? `, ${data.receiverCountry}` : ""}`,
  ];
  y += 32;
  for (const rawLine of shipToLines) {
    const wrapped = wrapCanvasText(ctx, rawLine, contentW);
    for (const wl of wrapped) {
      ctx.fillText(wl, M, y);
      y += 31;
    }
  }

  y += 4;
  drawRule(y);

  // ── 4. Itemized Products & Billing Summary ──
  y += 30;
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText(`ORDER ITEMS & BILLING (${data.currency})`, M, y);

  // Table header
  y += 28;
  const colQtyX = W - M - 310;
  const colUnitX = W - M - 165;
  const colTotX = W - M;
  const nameMaxW = colQtyX - M - 40;

  ctx.fillStyle = "#374151";
  ctx.font = `700 18px ${fontBase}`;
  ctx.fillText("PRODUCT", M, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY", colQtyX, y);
  ctx.fillText("PRICE", colUnitX, y);
  ctx.fillText("TOTAL", colTotX, y);
  ctx.textAlign = "left";

  y += 10;
  drawRule(y, 1.8, "#000000");

  // Rows (cap gracefully if huge order so everything fits cleanly on 1 A5 page)
  const maxVisibleItems = 6;
  const visibleItems = data.lineItems.slice(0, maxVisibleItems);
  const hiddenCount = Math.max(0, data.lineItems.length - visibleItems.length);
  const rowFontPx = compact ? 20 : 22;
  const rowStep = compact ? 28 : 32;

  for (const it of visibleItems) {
    y += rowStep;
    const labelName = truncateText(it.name, compact ? 38 : 44);
    ctx.fillStyle = "#000000";
    ctx.font = `600 ${rowFontPx}px ${fontBase}`;
    const wrappedName = wrapCanvasText(ctx, labelName, nameMaxW).slice(0, 2);
    ctx.fillText(wrappedName[0] || "Product", M, y);

    ctx.textAlign = "right";
    ctx.font = `500 ${rowFontPx}px ${fontBase}`;
    ctx.fillText(String(it.qty), colQtyX, y);
    ctx.fillText(formatMoney(it.unitPrice), colUnitX, y);
    ctx.font = `700 ${rowFontPx}px ${fontBase}`;
    ctx.fillText(formatMoney(it.lineTotal), colTotX, y);
    ctx.textAlign = "left";

    if (wrappedName[1]) {
      y += rowFontPx + 4;
      ctx.font = `600 ${rowFontPx - 1}px ${fontBase}`;
      ctx.fillText(wrappedName[1], M, y);
    }

    y += 10;
    drawRule(y, 1, "#e5e7eb");
  }

  if (hiddenCount > 0) {
    y += 24;
    ctx.fillStyle = "#4b5563";
    ctx.font = `italic 19px ${fontBase}`;
    ctx.fillText(`+ ${hiddenCount} more item(s) — see full tax invoice`, M, y);
    y += 8;
  }

  // Billing Summary rows
  const billingRows = [
    { label: "Items Subtotal", value: `${data.currency} ${formatMoney(data.itemsSubtotal)}` },
    ...(data.totalDiscount > 0
      ? [{ label: "Discount", value: `-${data.currency} ${formatMoney(data.totalDiscount)}` }]
      : []),
    ...(data.taxAmount > 0
      ? [
          {
            label: data.taxRate > 0 ? `VAT (${data.taxRate}%)` : "VAT / Tax",
            value: `${data.currency} ${formatMoney(data.taxAmount)}`,
          },
        ]
      : []),
    {
      label: "Delivery Charge",
      value:
        data.shippingCharge > 0
          ? `${data.currency} ${formatMoney(data.shippingCharge)}`
          : "FREE",
    },
    ...(data.codFee > 0
      ? [{ label: "COD Charge", value: `${data.currency} ${formatMoney(data.codFee)}` }]
      : []),
  ];

  y += 6;
  ctx.font = `500 22px ${fontBase}`;
  for (const row of billingRows) {
    y += 28;
    ctx.fillStyle = "#1f2937";
    ctx.textAlign = "left";
    ctx.fillText(row.label, M, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#000000";
    ctx.fillText(row.value, W - M, y);
  }

  y += 14;
  drawRule(y, 2, "#000000");

  y += 34;
  ctx.fillStyle = "#000000";
  ctx.font = `800 27px ${fontBase}`;
  ctx.textAlign = "left";
  ctx.fillText("TOTAL ORDER AMOUNT", M, y);
  ctx.textAlign = "right";
  ctx.fillText(`${data.currency} ${formatMoney(data.grandTotal)}`, W - M, y);
  ctx.textAlign = "left";

  y += 18;
  drawRule(y);

  // ── 5. Payment Method & COD Amount to Collect ──
  y += 30;
  const col2X = M + Math.round(contentW * 0.5);
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText("PAYMENT METHOD", M, y);
  ctx.textAlign = "right";
  ctx.fillText(data.isCod ? "COD AMOUNT TO COLLECT" : "AMOUNT TO COLLECT", W - M, y);
  ctx.textAlign = "left";

  y += 34;
  ctx.fillStyle = "#000000";
  ctx.font = `700 27px ${fontBase}`;
  ctx.fillText(data.paymentMethodLabel, M, y);
  ctx.textAlign = "right";
  ctx.font = `800 32px ${fontBase}`;
  ctx.fillText(data.amountDisplay, W - M, y);
  ctx.textAlign = "left";

  y += 24;
  ctx.fillStyle = "#4b5563";
  ctx.font = `400 20px ${fontBase}`;
  ctx.fillText(data.paymentSubLabel, M, y);

  y += 20;
  drawRule(y);

  // ── 6. Package / Weight / Courier ──
  y += 30;
  const c2X = M + Math.round(contentW * 0.22);
  const c3X = M + Math.round(contentW * 0.46);
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText("PACKAGE", M, y);
  ctx.fillText("WEIGHT", c2X, y);
  ctx.fillText("COURIER", c3X, y);

  y += 32;
  ctx.fillStyle = "#000000";
  ctx.font = `700 25px ${fontBase}`;
  ctx.fillText(data.packageText, M, y);
  ctx.fillText(data.weightDisplay, c2X, y);
  const courierLines = wrapCanvasText(ctx, data.courierLabel, W - M - c3X);
  let cy = y;
  for (const cl of courierLines) {
    ctx.fillText(cl, c3X, cy);
    cy += 28;
  }

  y = Math.max(y + 22, cy + 4);
  drawRule(y);

  // ── 7. Air Waybill / Tracking Number + Real Code-128B Barcode ──
  const footerRuleY = H - M - 46;
  const shipFromReserve = 165;
  const availableForBarcode = Math.max(150, footerRuleY - shipFromReserve - y);
  const barH = Math.min(130, Math.max(82, availableForBarcode - 108));

  y += 30;
  ctx.textAlign = "center";
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText("AIR WAYBILL / TRACKING NUMBER", W / 2, y);

  y += 16;
  const modules = encodeCode128B(data.awbNumber);
  const maxBarW = contentW - 80;
  const modW = Math.max(3, Math.floor(maxBarW / modules.length));
  const barTotalW = modW * modules.length;
  const barStartX = Math.round((W - barTotalW) / 2);

  ctx.fillStyle = "#000000";
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] === 1) {
      ctx.fillRect(barStartX + i * modW, y, modW, barH);
    }
  }

  y += barH + 34;
  ctx.fillStyle = "#000000";
  ctx.font = `800 31px "Consolas", "Courier New", monospace`;
  ctx.fillText(data.awbNumber, W / 2, y);

  y += 24;
  ctx.fillStyle = "#4b5563";
  ctx.font = `400 19px ${fontBase}`;
  ctx.fillText("SkyNet Worldwide Express AWB", W / 2, y);
  ctx.textAlign = "left";

  y += 20;
  drawRule(y);

  // ── 8. Ship From / Return Address ──
  y += 30;
  ctx.fillStyle = "#4b5563";
  ctx.font = `700 19px ${fontBase}`;
  ctx.fillText("SHIP FROM / RETURN ADDRESS", M, y);

  y += 30;
  ctx.fillStyle = "#000000";
  ctx.font = `700 25px ${fontBase}`;
  ctx.fillText(data.senderCompany, M, y);

  ctx.fillStyle = "#111827";
  ctx.font = `400 22px ${fontBase}`;
  y += 28;
  const combinedSenderAddr = [data.senderAddress, data.senderCityCountry].filter(Boolean).join(", ");
  const fromLines = [
    ...(combinedSenderAddr ? [combinedSenderAddr] : []),
    data.senderContactLine,
  ];
  for (const fl of fromLines) {
    const wrapped = wrapCanvasText(ctx, fl, contentW);
    for (const wl of wrapped) {
      if (y < footerRuleY - 12) {
        ctx.fillText(wl, M, y);
        y += 28;
      }
    }
  }

  // ── 9. Footer pinned cleanly at bottom of A5 page ──
  drawRule(footerRuleY);
  ctx.textAlign = "center";
  ctx.fillStyle = "#111827";
  ctx.font = `700 21px ${fontBase}`;
  ctx.fillText("THANK YOU FOR SHOPPING WITH NAASHYOL", W / 2, footerRuleY + 34);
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
