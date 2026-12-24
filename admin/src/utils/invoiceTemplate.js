/**
 * Unified NAASHYOL TAX INVOICE data normalizer & guaranteed single-page printable HTML generator (Admin Panel).
 * Fits strictly on ONE 100mm x 150mm page under all conditions:
 * - Progressively shortens/omits secondary descriptions & metadata when content is lengthy
 * - NEVER removes any product name
 * - Dynamically scales to guarantee zero page overflow when printing or saving as PDF
 */

export const COMPANY_INFO = {
  brand: "NAASHYOL",
  logoPath: "/naashyol-invoice-logo.png",
  documentTitle: "TAX INVOICE",
  legalName: "Nashyol E-Commerce LLC",
  location: "Dubai, United Arab Emirates",
  trn: "100482910300003",
  footerNotice: "Please retain this invoice for returns and warranty claims.",
};

export const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const formatMoney = (val) => {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const truncateText = (value, maxLen) => {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!clean || !maxLen || clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
};

export const formatInvoiceDate = (rawDate) => {
  if (!rawDate) {
    return new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const parsed = rawDate instanceof Date ? rawDate : new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return String(rawDate);
  }
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const formatPaymentMethodLabel = (method) => {
  const raw = String(method || "").trim();
  const lower = raw.toLowerCase();
  if (!lower || lower === "cod" || lower.includes("cash")) return "Cash on Delivery";
  if (
    lower === "card" ||
    lower === "stripe" ||
    lower.includes("online") ||
    lower.includes("credit") ||
    lower.includes("debit")
  ) {
    return "Card / Online Payment";
  }
  if (lower.includes("bank")) return "Bank Transfer";
  if (lower.includes("wallet")) return "Wallet";
  return raw;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Computes adaptive compact presentation data for the invoice so that
 * lengthy orders shorten secondary details & long descriptions while ALWAYS keeping every product name.
 */
export function getInvoiceCompactLayout(inv = {}, forcedTier = null) {
  const items = Array.isArray(inv.items) ? inv.items : [];
  const itemCount = items.length;
  const totalNameChars = items.reduce((sum, it) => sum + String(it.description || "").length, 0);
  const totalMetaChars = items.reduce(
    (sum, it) =>
      sum + String(it.sku || "").length + String(it.attributesText || "").length,
    0
  );
  const addressLen = String(inv.billToAddress || "").length;

  let tier = forcedTier;
  if (!tier) {
    if (itemCount >= 11 || totalNameChars > 480) {
      tier = "ultra";
    } else if (itemCount >= 7 || totalNameChars > 300 || (itemCount >= 5 && totalMetaChars > 180)) {
      tier = "dense";
    } else if (itemCount >= 4 || totalNameChars > 170 || addressLen > 95) {
      tier = "compact";
    } else {
      tier = "normal";
    }
  }

  const limits = {
    normal: {
      nameMax: 68,
      metaMax: 58,
      showItemMeta: true,
      addrMax: 84,
      showEmail: true,
      showZeroDiscount: true,
      showZeroCod: true,
      showDiscountDetails: true,
      showFullFooterMeta: true,
      footerMetaMax: 110,
    },
    compact: {
      nameMax: 48,
      metaMax: 38,
      showItemMeta: true,
      addrMax: 56,
      showEmail: true,
      showZeroDiscount: false,
      showZeroCod: false,
      showDiscountDetails: true,
      showFullFooterMeta: true,
      footerMetaMax: 78,
    },
    dense: {
      nameMax: 38,
      metaMax: 0,
      showItemMeta: false,
      addrMax: 42,
      showEmail: false,
      showZeroDiscount: false,
      showZeroCod: false,
      showDiscountDetails: false,
      showFullFooterMeta: false,
      footerMetaMax: 56,
    },
    ultra: {
      nameMax: 30,
      metaMax: 0,
      showItemMeta: false,
      addrMax: 32,
      showEmail: false,
      showZeroDiscount: false,
      showZeroCod: false,
      showDiscountDetails: false,
      showFullFooterMeta: false,
      footerMetaMax: 40,
    },
  }[tier] || {};

  const compactItems = items.map((it) => {
    const metaParts = [];
    if (it.sku) metaParts.push(`SKU: ${it.sku}`);
    if (it.attributesText) metaParts.push(it.attributesText);
    if (it.qty > 1 && tier === "normal") {
      metaParts.push(`AED ${formatMoney(it.unitPrice)}/ea`);
    }
    const combinedMeta = metaParts.join(" · ");

    return {
      ...it,
      // Product name is NEVER removed; only shortened cleanly when lengthy
      displayName: truncateText(it.description || "Product", limits.nameMax),
      displayMeta:
        limits.showItemMeta && combinedMeta
          ? truncateText(combinedMeta, limits.metaMax)
          : "",
    };
  });

  const extraMetaItems = [
    inv.paymentStatus ? `Payment: ${inv.paymentStatus}` : "",
    inv.orderStatus ? `Status: ${inv.orderStatus}` : "",
    limits.showFullFooterMeta && inv.paymentId ? `Ref: ${truncateText(inv.paymentId, 20)}` : "",
    inv.trackingNumber
      ? `AWB: ${inv.trackingNumber}${limits.showFullFooterMeta && inv.carrier ? ` (${inv.carrier})` : ""}`
      : "",
  ].filter(Boolean);

  return {
    tier,
    limits,
    items: compactItems,
    billToName: truncateText(inv.billToName || "Customer", tier === "ultra" ? 26 : 40),
    billToAddress: truncateText(inv.billToAddress || "", limits.addrMax),
    billToPhone: truncateText(inv.billToPhone || "", 24),
    billToEmail: limits.showEmail ? truncateText(inv.billToEmail || "", 36) : "",
    showDiscountRow: Number(inv.discount || 0) > 0 || limits.showZeroDiscount,
    showCodRow: Number(inv.codFee || 0) > 0 || limits.showZeroCod,
    discountDetailsText:
      limits.showDiscountDetails && Array.isArray(inv.discountDetails) && inv.discountDetails.length > 0
        ? truncateText(inv.discountDetails.join(" · "), 88)
        : "",
    footerMetaText: truncateText(extraMetaItems.join(" · "), limits.footerMetaMax),
  };
}

export function normalizeAdminOrderForInvoice(order = {}, computed = {}) {
  const rawOrderId = String(order.orderNumber || order.id || "").trim();
  const fallbackSuffix = String(order._id || rawOrderId || Date.now()).slice(-6).toUpperCase();
  const orderNumber = rawOrderId || `ORD-${fallbackSuffix}`;
  const invoiceNumber =
    String(order.invoiceNumber || "").trim() ||
    `INV-${orderNumber.replace(/^#?ORD-?/i, "") || fallbackSuffix}`;

  const invoiceDate = formatInvoiceDate(order.createdAt || order.rawDate || order.date);

  const items = (order.products || order.items || []).map((item) => {
    const qty = Math.max(1, Number(item.qty ?? item.quantity ?? 1) || 1);
    const unitPrice = Number(item.price || 0);
    const attrs = Array.isArray(item.attributes)
      ? item.attributes
          .filter((a) => a && (a.name || a.value))
          .map((a) => `${a.name}: ${a.value}`)
          .join(" · ")
      : "";
    return {
      description: item.name || item.title || "Product",
      sku: String(item.sku || "").trim(),
      attributesText: attrs,
      qty,
      unitPrice: round2(unitPrice),
      amount: round2(unitPrice * qty),
    };
  });

  const subtotal = round2(
    computed.subtotal !== undefined
      ? computed.subtotal
      : items.reduce((s, it) => s + it.amount, 0)
  );

  const couponDiscount = round2(computed.couponDiscount ?? order.couponDiscount ?? 0);
  const productReferralDiscount = round2(
    computed.productReferralDiscount ?? order.productReferralDiscount ?? 0
  );
  const referralDiscount = round2(
    computed.referralDiscount ?? order.referralDiscount ?? computed.pointsUsed ?? order.pointsUsed ?? 0
  );
  const pointsUsed = round2(computed.pointsUsed ?? order.pointsUsed ?? 0);
  const rawDiscountTotal = round2(
    couponDiscount + productReferralDiscount + referralDiscount
  );
  const fallbackDiscount = round2(Number(order.discountAmount || 0) + referralDiscount);
  const totalDiscount = rawDiscountTotal > 0 ? rawDiscountTotal : fallbackDiscount;

  const isCod =
    String(order.paymentMethod || "").toLowerCase() === "cod" ||
    String(order.paymentMethod || "").toLowerCase().includes("cash");

  const shippingFee = round2(computed.shippingCharge ?? order.shippingCharge ?? 0);
  const codFee = round2(
    computed.codFee !== undefined
      ? computed.codFee
      : isCod
        ? Number(order.codFee ?? order.deliveryCharge ?? 0)
        : 0
  );

  const vatAmount = round2(computed.tax ?? order.tax ?? order.taxAmount ?? 0);
  const grandTotal = round2(
    computed.total !== undefined
      ? computed.total
      : Number(order.amount ?? order.totalAmount ?? 0) ||
          Math.max(0, subtotal - totalDiscount + shippingFee + codFee + vatAmount)
  );

  const productTaxable = round2(Math.max(0, subtotal - totalDiscount));
  const fullOrderExVat = round2(
    Math.max(0, subtotal - totalDiscount + shippingFee + codFee)
  );
  let vatRate = Number(computed.taxRate ?? order.taxRate ?? 0);

  let taxableAmount = productTaxable;
  if (vatAmount > 0 && vatRate > 0) {
    const expectedProductVat = round2((productTaxable * vatRate) / 100);
    const expectedFullVat = round2((fullOrderExVat * vatRate) / 100);
    if (Math.abs(expectedProductVat - vatAmount) <= 0.05) {
      taxableAmount = productTaxable;
    } else if (Math.abs(expectedFullVat - vatAmount) <= 0.05) {
      taxableAmount = fullOrderExVat;
    } else {
      taxableAmount = productTaxable;
    }
  } else if (vatAmount > 0 && !vatRate && productTaxable > 0) {
    vatRate = Math.round((vatAmount / productTaxable) * 1000) / 10;
    taxableAmount = productTaxable;
  }

  const paymentStatusLower = String(order.payment || order.paymentStatus || "pending").toLowerCase();
  const orderStatusLower = String(order.tracking?.status || order.delivery || order.orderStatus || "pending").toLowerCase();

  let amountPaid = 0;
  let amountDue = grandTotal;
  if (paymentStatusLower === "paid") {
    amountPaid = grandTotal;
    amountDue = 0;
  } else if (paymentStatusLower === "refunded") {
    amountPaid = 0;
    amountDue = 0;
  } else if (orderStatusLower === "cancelled") {
    amountPaid = 0;
    amountDue = 0;
  }

  const addr = order.address || order.shippingAddress || {};
  const addressParts = [
    addr.street || addr.address || "",
    addr.city || "",
    addr.state || "",
    addr.pincode || addr.zip || "",
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);

  const discountDetails = [];
  if (couponDiscount > 0) {
    discountDetails.push(
      `Coupon${order.couponCode ? ` (${order.couponCode})` : ""}: -AED ${formatMoney(couponDiscount)}`
    );
  }
  if (productReferralDiscount > 0) {
    discountDetails.push(`Product Referral: -AED ${formatMoney(productReferralDiscount)}`);
  }
  if (referralDiscount > 0) {
    discountDetails.push(
      `Reward Points${pointsUsed > 0 ? ` (${pointsUsed} pts)` : ""}: -AED ${formatMoney(referralDiscount)}`
    );
  }

  return {
    invoiceNumber,
    orderNumber,
    invoiceDate,
    billToName: order.customer || addr.fullName || addr.name || "Customer",
    billToEmail: order.email && order.email !== "N/A" ? order.email : "",
    billToPhone: addr.phone || order.phone || "",
    billToAddress: addressParts.join(", "),
    items,
    subtotal,
    discount: totalDiscount,
    discountDetails,
    shippingFee,
    codFee,
    taxableAmount,
    vatRate,
    vatAmount,
    grandTotal,
    amountPaid,
    amountDue,
    paymentMethodLabel: formatPaymentMethodLabel(order.paymentMethod),
    paymentStatus: paymentStatusLower.charAt(0).toUpperCase() + paymentStatusLower.slice(1),
    orderStatus: String(order.tracking?.status || order.delivery || order.orderStatus || "Pending")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    paymentId: order.paymentId || "",
    trackingNumber:
      order.tracking?.trackingNo && order.tracking.trackingNo !== "N/A"
        ? order.tracking.trackingNo
        : order.trackingNumber || "",
    carrier:
      order.tracking?.carrier && order.tracking.carrier !== "N/A"
        ? order.tracking.carrier
        : order.carrier || "",
  };
}

export function buildTaxInvoiceHtml(inv, logoSrc) {
  const resolvedLogoSrc =
    logoSrc ||
    (typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}${COMPANY_INFO.logoPath}`
      : COMPANY_INFO.logoPath);

  const layout = getInvoiceCompactLayout(inv);

  const itemRowsHtml = layout.items
    .map(
      (it) => `
      <tr class="item-row">
        <td class="col-desc">
          <div class="item-title" data-full-name="${escapeHtml(it.description)}">${escapeHtml(it.displayName)}</div>
          ${it.displayMeta ? `<div class="item-meta">${escapeHtml(it.displayMeta)}</div>` : ""}
        </td>
        <td class="col-qty">${escapeHtml(it.qty)}</td>
        <td class="col-amt">${formatMoney(it.amount)}</td>
      </tr>`
    )
    .join("");

  const discountSubHtml = layout.discountDetailsText
    ? `<div class="summary-sub">${escapeHtml(layout.discountDetailsText)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(inv.invoiceNumber)} - ${escapeHtml(COMPANY_INFO.brand)} ${escapeHtml(COMPANY_INFO.documentTitle)}</title>
    <style>
      @page {
        size: 100mm 150mm;
        margin: 0;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html, body {
        width: 100mm;
        height: 150mm;
        max-height: 150mm;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: #ffffff;
        color: #111827;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .invoice-viewport {
        width: 100mm;
        height: 150mm;
        max-height: 150mm;
        padding: 3.5mm;
        overflow: hidden;
        page-break-before: avoid;
        page-break-after: avoid;
        break-inside: avoid;
        display: flex;
        align-items: flex-start;
        justify-content: center;
      }
      .invoice-sheet {
        width: 93mm;
        min-height: 143mm;
        background: #ffffff;
        padding: 0.5mm 0.5mm;
        display: flex;
        flex-direction: column;
        transform-origin: top left;
      }

      /* ── Header (side-by-side compact) ── */
      .header-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 3mm;
      }
      .brand-col {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
      }
      .brand-logo {
        height: 6.5mm;
        width: auto;
        max-width: 34mm;
        object-fit: contain;
        display: block;
      }
      .doc-title {
        font-size: 7.5pt;
        font-weight: 800;
        letter-spacing: 0.05em;
        color: #111827;
        margin-top: 1mm;
      }
      .company-col {
        text-align: right;
        font-size: 6.4pt;
        color: #374151;
        line-height: 1.32;
      }
      .company-name {
        font-weight: 700;
        color: #111827;
        font-size: 6.8pt;
      }

      .divider {
        border: none;
        border-top: 0.65px solid #e5e7eb;
        margin: 1.8mm 0;
      }
      .divider-bold {
        border: none;
        border-top: 1.15px solid #111827;
        margin: 1.6mm 0;
      }

      /* ── Meta Grid ── */
      .meta-grid {
        display: grid;
        grid-template-columns: 0.92fr 1.08fr;
        gap: 1.2mm 3mm;
      }
      .meta-left {
        display: flex;
        flex-direction: column;
        gap: 1.3mm;
      }
      .meta-label {
        font-size: 5.6pt;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #6b7280;
        line-height: 1.15;
      }
      .meta-value {
        font-size: 7.3pt;
        font-weight: 600;
        color: #111827;
        line-height: 1.25;
        word-break: break-word;
      }
      .meta-sub {
        font-size: 6.2pt;
        color: #4b5563;
        margin-top: 0.35mm;
        line-height: 1.25;
        word-break: break-word;
      }

      /* ── Items Table ── */
      table.items-table {
        width: 100%;
        border-collapse: collapse;
      }
      table.items-table th {
        font-size: 6.9pt;
        font-weight: 700;
        color: #111827;
        padding: 0 0 1.2mm 0;
        border-bottom: 0.65px solid #e5e7eb;
      }
      table.items-table th.col-desc,
      table.items-table td.col-desc {
        text-align: left;
      }
      table.items-table th.col-qty,
      table.items-table td.col-qty {
        text-align: center;
        width: 9mm;
      }
      table.items-table th.col-amt,
      table.items-table td.col-amt {
        text-align: right;
        width: 21mm;
        white-space: nowrap;
      }
      table.items-table td {
        padding: 1.3mm 0;
        vertical-align: top;
        font-size: 7pt;
        color: #111827;
        line-height: 1.25;
        border-bottom: 0.45px solid #f3f4f6;
      }
      table.items-table tr:last-child td {
        border-bottom: none;
      }
      .item-title {
        font-weight: 600;
        color: #111827;
        padding-right: 1.5mm;
        word-break: break-word;
      }
      .item-meta {
        font-size: 5.9pt;
        color: #6b7280;
        margin-top: 0.35mm;
        line-height: 1.2;
      }

      /* ── Summary ── */
      .summary-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 0.55mm 0;
        font-size: 7.1pt;
        line-height: 1.25;
        color: #111827;
      }
      .summary-sub {
        font-size: 5.8pt;
        color: #6b7280;
        margin: -0.2mm 0 0.6mm 0;
        line-height: 1.2;
      }
      .grand-total-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 0.4mm 0 1mm 0;
      }
      .grand-total-label {
        font-size: 8pt;
        font-weight: 800;
        letter-spacing: 0.02em;
        color: #111827;
      }
      .grand-total-value {
        font-size: 10.8pt;
        font-weight: 800;
        color: #000000;
      }
      .paid-due-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        font-size: 6.9pt;
        color: #374151;
        padding: 0.3mm 0;
      }
      .due-value {
        font-weight: 700;
        color: #111827;
      }

      /* ── Footer ── */
      .footer {
        text-align: center;
        font-size: 6.4pt;
        color: #4b5563;
        line-height: 1.35;
        margin-top: auto;
      }
      .footer-meta {
        font-size: 5.8pt;
        color: #6b7280;
        margin-top: 0.3mm;
      }

      /* ── Adaptive Compact / Dense / Ultra Tiers (triggered automatically if needed) ── */
      .invoice-sheet[data-density="compact"] .brand-logo { height: 5.6mm; }
      .invoice-sheet[data-density="compact"] .divider { margin: 1.3mm 0; }
      .invoice-sheet[data-density="compact"] .divider-bold { margin: 1.2mm 0; }
      .invoice-sheet[data-density="compact"] table.items-table td { padding: 0.9mm 0; font-size: 6.6pt; }
      .invoice-sheet[data-density="compact"] .item-meta { font-size: 5.5pt; }
      .invoice-sheet[data-density="compact"] .summary-row { padding: 0.4mm 0; font-size: 6.7pt; }
      .invoice-sheet[data-density="compact"] .row-optional-zero { display: none; }

      .invoice-sheet[data-density="dense"] .brand-logo { height: 5mm; }
      .invoice-sheet[data-density="dense"] .divider { margin: 1mm 0; }
      .invoice-sheet[data-density="dense"] .divider-bold { margin: 1mm 0; }
      .invoice-sheet[data-density="dense"] table.items-table td { padding: 0.7mm 0; font-size: 6.3pt; line-height: 1.18; }
      .invoice-sheet[data-density="dense"] .item-meta,
      .invoice-sheet[data-density="dense"] .summary-sub,
      .invoice-sheet[data-density="dense"] .meta-email,
      .invoice-sheet[data-density="dense"] .row-optional-zero { display: none; }
      .invoice-sheet[data-density="dense"] .item-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60mm; }
      .invoice-sheet[data-density="dense"] .summary-row { padding: 0.35mm 0; font-size: 6.4pt; }
      .invoice-sheet[data-density="dense"] .grand-total-value { font-size: 9.8pt; }

      .invoice-sheet[data-density="ultra"] .brand-logo { height: 4.4mm; }
      .invoice-sheet[data-density="ultra"] .doc-title { font-size: 6.8pt; margin-top: 0.5mm; }
      .invoice-sheet[data-density="ultra"] .company-col { font-size: 5.8pt; line-height: 1.2; }
      .invoice-sheet[data-density="ultra"] .divider { margin: 0.8mm 0; }
      .invoice-sheet[data-density="ultra"] .divider-bold { margin: 0.8mm 0; }
      .invoice-sheet[data-density="ultra"] .meta-value { font-size: 6.6pt; }
      .invoice-sheet[data-density="ultra"] .meta-sub { font-size: 5.6pt; }
      .invoice-sheet[data-density="ultra"] table.items-table th { font-size: 6.2pt; padding-bottom: 0.7mm; }
      .invoice-sheet[data-density="ultra"] table.items-table td { padding: 0.5mm 0; font-size: 6pt; line-height: 1.15; }
      .invoice-sheet[data-density="ultra"] .item-meta,
      .invoice-sheet[data-density="ultra"] .summary-sub,
      .invoice-sheet[data-density="ultra"] .meta-email,
      .invoice-sheet[data-density="ultra"] .footer-meta,
      .invoice-sheet[data-density="ultra"] .row-optional-zero { display: none; }
      .invoice-sheet[data-density="ultra"] .item-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60mm; }
      .invoice-sheet[data-density="ultra"] .summary-row { padding: 0.25mm 0; font-size: 6.1pt; }
      .invoice-sheet[data-density="ultra"] .grand-total-label { font-size: 7.2pt; }
      .invoice-sheet[data-density="ultra"] .grand-total-value { font-size: 9.2pt; }
      .invoice-sheet[data-density="ultra"] .paid-due-row { font-size: 6.1pt; }
      .invoice-sheet[data-density="ultra"] .footer { font-size: 5.8pt; line-height: 1.2; }

      @media print {
        html, body {
          width: 100mm;
          height: 150mm;
          max-height: 150mm;
          overflow: hidden;
          margin: 0;
          padding: 0;
        }
        .invoice-viewport {
          width: 100mm;
          height: 150mm;
          max-height: 150mm;
        }
      }
    </style>
  </head>
  <body>
    <div class="invoice-viewport" id="invoice-viewport">
      <div class="invoice-sheet" id="invoice-sheet" data-density="${escapeHtml(layout.tier)}">
        <div class="header-row">
          <div class="brand-col">
            <img class="brand-logo" src="${escapeHtml(resolvedLogoSrc)}" alt="${escapeHtml(COMPANY_INFO.brand)}" />
            <div class="doc-title">${escapeHtml(COMPANY_INFO.documentTitle)}</div>
          </div>
          <div class="company-col">
            <div class="company-name">${escapeHtml(COMPANY_INFO.legalName)}</div>
            <div>${escapeHtml(COMPANY_INFO.location)}</div>
            <div>TRN: ${escapeHtml(COMPANY_INFO.trn)}</div>
          </div>
        </div>

        <hr class="divider" />

        <div class="meta-grid">
          <div class="meta-left">
            <div>
              <div class="meta-label">INVOICE NUMBER</div>
              <div class="meta-value">${escapeHtml(inv.invoiceNumber)}</div>
            </div>
            <div>
              <div class="meta-label">ORDER NUMBER</div>
              <div class="meta-value">${escapeHtml(inv.orderNumber)}</div>
            </div>
            <div>
              <div class="meta-label">INVOICE DATE</div>
              <div class="meta-value">${escapeHtml(inv.invoiceDate)}</div>
            </div>
          </div>
          <div>
            <div class="meta-label">BILL TO</div>
            <div class="meta-value">${escapeHtml(layout.billToName)}</div>
            ${layout.billToAddress ? `<div class="meta-sub">${escapeHtml(layout.billToAddress)}</div>` : ""}
            ${layout.billToPhone ? `<div class="meta-sub">${escapeHtml(layout.billToPhone)}</div>` : ""}
            ${layout.billToEmail ? `<div class="meta-sub meta-email">${escapeHtml(layout.billToEmail)}</div>` : ""}
          </div>
        </div>

        <hr class="divider" />

        <table class="items-table">
          <thead>
            <tr>
              <th class="col-desc">Description</th>
              <th class="col-qty">Qty</th>
              <th class="col-amt">Amount (AED)</th>
            </tr>
          </thead>
          <tbody>
            ${itemRowsHtml}
          </tbody>
        </table>

        <hr class="divider" />

        <div class="summary-row">
          <span>Subtotal</span>
          <span>${formatMoney(inv.subtotal)}</span>
        </div>
        ${
          layout.showDiscountRow
            ? `<div class="summary-row${Number(inv.discount || 0) <= 0 ? " row-optional-zero" : ""}">
          <span>Discount</span>
          <span>${inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00"}</span>
        </div>`
            : ""
        }
        ${discountSubHtml}
        <div class="summary-row">
          <span>Shipping fee</span>
          <span>${formatMoney(inv.shippingFee)}</span>
        </div>
        ${
          layout.showCodRow
            ? `<div class="summary-row${Number(inv.codFee || 0) <= 0 ? " row-optional-zero" : ""}">
          <span>COD fee</span>
          <span>${formatMoney(inv.codFee)}</span>
        </div>`
            : ""
        }
        <div class="summary-row">
          <span>Taxable amount</span>
          <span>${formatMoney(inv.taxableAmount)}</span>
        </div>
        <div class="summary-row">
          <span>VAT${inv.vatRate > 0 ? ` (${inv.vatRate}%)` : ""}</span>
          <span>${formatMoney(inv.vatAmount)}</span>
        </div>

        <hr class="divider-bold" />

        <div class="grand-total-row">
          <span class="grand-total-label">GRAND TOTAL</span>
          <span class="grand-total-value">AED ${formatMoney(inv.grandTotal)}</span>
        </div>
        <div class="paid-due-row">
          <span>Paid: <strong>AED ${formatMoney(inv.amountPaid)}</strong></span>
          <span>Due: <span class="due-value">AED ${formatMoney(inv.amountDue)}</span></span>
        </div>

        <hr class="divider" />

        <div class="footer">
          <div>Payment: ${escapeHtml(inv.paymentMethodLabel)}</div>
          ${layout.footerMetaText ? `<div class="footer-meta">${escapeHtml(layout.footerMetaText)}</div>` : ""}
          <div style="margin-top: 0.3mm;">${escapeHtml(COMPANY_INFO.footerNotice)}</div>
        </div>
      </div>
    </div>

    <script>
      (function () {
        function fitToSinglePage() {
          var vp = document.getElementById("invoice-viewport");
          var sheet = document.getElementById("invoice-sheet");
          if (!vp || !sheet) return;

          var vpStyle = window.getComputedStyle(vp);
          var padY = (parseFloat(vpStyle.paddingTop) || 0) + (parseFloat(vpStyle.paddingBottom) || 0);
          var padX = (parseFloat(vpStyle.paddingLeft) || 0) + (parseFloat(vpStyle.paddingRight) || 0);
          var maxH = vp.clientHeight - padY;
          var maxW = vp.clientWidth - padX;
          if (maxH <= 20 || maxW <= 20) return;

          // Reset transform before measuring natural content height
          sheet.style.transform = "";
          sheet.style.width = maxW + "px";
          sheet.style.minHeight = "0px";

          var tiers = ["normal", "compact", "dense", "ultra"];
          var currentIdx = Math.max(0, tiers.indexOf(sheet.getAttribute("data-density") || "normal"));

          while (sheet.scrollHeight > maxH && currentIdx < tiers.length - 1) {
            currentIdx += 1;
            sheet.setAttribute("data-density", tiers[currentIdx]);
          }

          if (sheet.scrollHeight > maxH) {
            var scale = Math.max(0.32, (maxH - 1) / sheet.scrollHeight);
            sheet.style.transformOrigin = "top center";
            sheet.style.transform = "scale(" + scale.toFixed(4) + ")";
          } else {
            sheet.style.minHeight = maxH + "px";
          }
        }

        window.__fitInvoiceToSinglePage = fitToSinglePage;
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", fitToSinglePage);
        } else {
          fitToSinglePage();
        }
        window.addEventListener("load", fitToSinglePage);
        window.addEventListener("beforeprint", fitToSinglePage);
      })();
    </script>
  </body>
</html>`;
}

export function printTaxInvoice(inv) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const html = buildTaxInvoiceHtml(inv);
  const existing = document.getElementById("nashyol-admin-invoice-print-frame");
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

  const iframe = document.createElement("iframe");
  iframe.id = "nashyol-admin-invoice-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "100mm";
  iframe.style.height = "150mm";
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
      if (typeof frameWin.__fitInvoiceToSinglePage === "function") {
        frameWin.__fitInvoiceToSinglePage();
      }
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
