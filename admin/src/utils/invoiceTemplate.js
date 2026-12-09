/**
 * Unified NAASHYOL TAX INVOICE data normalizer & printable HTML generator (Admin Panel).
 * Matches the official NAASHYOL TAX INVOICE template while preserving all additional
 * order details (address, contact, discounts breakdown, variant attributes, payment & tracking metadata).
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
  if (lower === "card" || lower === "stripe" || lower.includes("online") || lower.includes("credit") || lower.includes("debit")) {
    return "Card / Online Payment";
  }
  if (lower.includes("bank")) return "Bank Transfer";
  if (lower.includes("wallet")) return "Wallet";
  return raw;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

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

  const derivedTaxable = round2(
    Math.max(0, subtotal - totalDiscount + shippingFee + codFee)
  );
  // Ensure Taxable amount + VAT aligns with Grand Total when tax is present
  const taxableAmount =
    vatAmount > 0 && Math.abs(derivedTaxable + vatAmount - grandTotal) <= 0.05
      ? derivedTaxable
      : vatAmount > 0
        ? round2(Math.max(0, grandTotal - vatAmount))
        : derivedTaxable;

  let vatRate = Number(computed.taxRate ?? order.taxRate ?? 0);
  if (!vatRate && vatAmount > 0 && taxableAmount > 0) {
    vatRate = Math.round((vatAmount / taxableAmount) * 1000) / 10;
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

  const itemRowsHtml = (inv.items || [])
    .map(
      (it) => `
      <tr class="item-row">
        <td class="col-desc">
          <div class="item-title">${escapeHtml(it.description)}</div>
          ${it.sku ? `<div class="item-meta">SKU: ${escapeHtml(it.sku)}</div>` : ""}
          ${it.attributesText ? `<div class="item-meta">${escapeHtml(it.attributesText)}</div>` : ""}
          ${it.qty > 1 ? `<div class="item-meta">Unit: AED ${formatMoney(it.unitPrice)}</div>` : ""}
        </td>
        <td class="col-qty">${escapeHtml(it.qty)}</td>
        <td class="col-amt">${formatMoney(it.amount)}</td>
      </tr>`
    )
    .join("");

  const discountSubHtml =
    inv.discountDetails && inv.discountDetails.length > 0
      ? `<div class="summary-sub">${inv.discountDetails.map(escapeHtml).join(" &nbsp;·&nbsp; ")}</div>`
      : "";

  const extraMetaItems = [
    inv.paymentStatus ? `Payment: ${inv.paymentStatus}` : "",
    inv.orderStatus ? `Status: ${inv.orderStatus}` : "",
    inv.paymentId ? `Ref: ${inv.paymentId}` : "",
    inv.trackingNumber ? `Tracking: ${inv.trackingNumber}${inv.carrier ? ` (${inv.carrier})` : ""}` : "",
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(inv.invoiceNumber)} - ${escapeHtml(COMPANY_INFO.brand)} ${escapeHtml(COMPANY_INFO.documentTitle)}</title>
    <style>
      @page {
        size: 100mm 150mm;
        margin: 4mm;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html, body {
        width: 100mm;
        min-height: 150mm;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: #ffffff;
        color: #111827;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      body {
        padding: 4mm;
      }
      .invoice-sheet {
        width: 92mm;
        min-height: 142mm;
        margin: 0 auto;
        background: #ffffff;
        border: 1px solid #e5e7eb;
        border-radius: 4px;
        padding: 4.5mm 4.5mm;
        display: flex;
        flex-direction: column;
      }
      .brand-logo-wrap {
        margin-bottom: 2.2mm;
      }
      .brand-logo {
        height: 8.5mm;
        width: auto;
        max-width: 42mm;
        object-fit: contain;
        display: block;
      }
      .doc-title {
        font-size: 8.5pt;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: #111827;
        margin-bottom: 1.5mm;
      }
      .company-line {
        font-size: 7.5pt;
        color: #1f2937;
        line-height: 1.45;
      }
      .divider {
        border: none;
        border-top: 0.75px solid #e5e7eb;
        margin: 2.8mm 0;
      }
      .divider-bold {
        border: none;
        border-top: 1.25px solid #111827;
        margin: 2.5mm 0;
      }
      .meta-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 2.2mm 4mm;
      }
      .meta-label {
        font-size: 6.2pt;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #6b7280;
        margin-bottom: 0.5mm;
      }
      .meta-value {
        font-size: 8pt;
        font-weight: 500;
        color: #111827;
        word-break: break-word;
      }
      .meta-sub {
        font-size: 6.6pt;
        color: #4b5563;
        margin-top: 0.4mm;
        line-height: 1.3;
        word-break: break-word;
      }
      table.items-table {
        width: 100%;
        border-collapse: collapse;
      }
      table.items-table th {
        font-size: 7.5pt;
        font-weight: 700;
        color: #111827;
        padding: 0 0 1.8mm 0;
        border-bottom: 0.75px solid #e5e7eb;
      }
      table.items-table th.col-desc,
      table.items-table td.col-desc {
        text-align: left;
      }
      table.items-table th.col-qty,
      table.items-table td.col-qty {
        text-align: center;
        width: 11mm;
      }
      table.items-table th.col-amt,
      table.items-table td.col-amt {
        text-align: right;
        width: 24mm;
        white-space: nowrap;
      }
      table.items-table td {
        padding: 2mm 0;
        vertical-align: top;
        font-size: 7.6pt;
        color: #111827;
        border-bottom: 0.5px solid #f3f4f6;
      }
      table.items-table tr:last-child td {
        border-bottom: none;
      }
      .item-title {
        font-weight: 500;
        color: #111827;
        padding-right: 2mm;
      }
      .item-meta {
        font-size: 6.5pt;
        color: #6b7280;
        margin-top: 0.7mm;
      }
      .summary-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 0.9mm 0;
        font-size: 7.6pt;
        color: #111827;
      }
      .summary-sub {
        font-size: 6.3pt;
        color: #6b7280;
        margin: -0.3mm 0 1mm 0;
      }
      .grand-total-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 0.6mm 0 1.6mm 0;
      }
      .grand-total-label {
        font-size: 8.5pt;
        font-weight: 700;
        letter-spacing: 0.02em;
        color: #111827;
      }
      .grand-total-value {
        font-size: 11.5pt;
        font-weight: 800;
        color: #000000;
      }
      .due-value {
        font-weight: 700;
        color: #111827;
      }
      .footer {
        text-align: center;
        font-size: 7pt;
        color: #4b5563;
        line-height: 1.5;
        margin-top: auto;
      }
      .footer-meta {
        font-size: 6.2pt;
        color: #6b7280;
        margin-top: 0.5mm;
      }
      @media print {
        html, body {
          width: 100mm;
          min-height: 150mm;
          padding: 0;
          margin: 0;
        }
        .invoice-sheet {
          width: 100%;
          min-height: 142mm;
          border: none;
          border-radius: 0;
          padding: 0.5mm 0.5mm;
        }
      }
    </style>
  </head>
  <body>
    <div class="invoice-sheet">
      <div class="brand-logo-wrap">
        <img class="brand-logo" src="${escapeHtml(resolvedLogoSrc)}" alt="${escapeHtml(COMPANY_INFO.brand)}" />
      </div>
      <div class="doc-title">${escapeHtml(COMPANY_INFO.documentTitle)}</div>
      <div class="company-line">${escapeHtml(COMPANY_INFO.legalName)}</div>
      <div class="company-line">${escapeHtml(COMPANY_INFO.location)}</div>
      <div class="company-line" style="margin-top: 1mm;">TRN: ${escapeHtml(COMPANY_INFO.trn)}</div>

      <hr class="divider" />

      <div class="meta-grid">
        <div>
          <div class="meta-label">INVOICE NUMBER</div>
          <div class="meta-value">${escapeHtml(inv.invoiceNumber)}</div>
        </div>
        <div>
          <div class="meta-label">INVOICE DATE</div>
          <div class="meta-value">${escapeHtml(inv.invoiceDate)}</div>
        </div>
        <div>
          <div class="meta-label">ORDER NUMBER</div>
          <div class="meta-value">${escapeHtml(inv.orderNumber)}</div>
        </div>
        <div>
          <div class="meta-label">BILL TO</div>
          <div class="meta-value">${escapeHtml(inv.billToName)}</div>
          ${inv.billToAddress ? `<div class="meta-sub">${escapeHtml(inv.billToAddress)}</div>` : ""}
          ${inv.billToPhone ? `<div class="meta-sub">${escapeHtml(inv.billToPhone)}</div>` : ""}
          ${inv.billToEmail ? `<div class="meta-sub">${escapeHtml(inv.billToEmail)}</div>` : ""}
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
      <div class="summary-row">
        <span>Discount</span>
        <span>${inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00"}</span>
      </div>
      ${discountSubHtml}
      <div class="summary-row">
        <span>Shipping fee</span>
        <span>${formatMoney(inv.shippingFee)}</span>
      </div>
      <div class="summary-row">
        <span>COD fee</span>
        <span>${formatMoney(inv.codFee)}</span>
      </div>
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
      <div class="summary-row">
        <span>Amount paid</span>
        <span>AED ${formatMoney(inv.amountPaid)}</span>
      </div>
      <div class="summary-row">
        <span>Amount due</span>
        <span class="due-value">AED ${formatMoney(inv.amountDue)}</span>
      </div>

      <hr class="divider" />

      <div class="footer">
        <div>Payment method: ${escapeHtml(inv.paymentMethodLabel)}</div>
        ${extraMetaItems.length > 0 ? `<div class="footer-meta">${extraMetaItems.map(escapeHtml).join(" &nbsp;·&nbsp; ")}</div>` : ""}
        <div style="margin-top: 0.5mm;">${escapeHtml(COMPANY_INFO.footerNotice)}</div>
      </div>
    </div>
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
