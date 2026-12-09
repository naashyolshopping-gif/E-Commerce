import { jsPDF } from "jspdf";

/**
 * Unified NAASHYOL TAX INVOICE data normalizer, HTML printer, and vector PDF generator (Client Storefront).
 * Matches the official NAASHYOL TAX INVOICE template identically across Admin & Client while preserving
 * all additional order details (address, contact, discounts breakdown, variant attributes, payment & tracking metadata).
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

let cachedLogoDataUrl: string | null = null;

async function loadInvoiceLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch(`${window.location.origin}${COMPANY_INFO.logoPath}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

export interface TaxInvoiceItem {
  description: string;
  sku: string;
  attributesText: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface TaxInvoiceData {
  invoiceNumber: string;
  orderNumber: string;
  invoiceDate: string;
  billToName: string;
  billToEmail: string;
  billToPhone: string;
  billToAddress: string;
  items: TaxInvoiceItem[];
  subtotal: number;
  discount: number;
  discountDetails: string[];
  shippingFee: number;
  codFee: number;
  taxableAmount: number;
  vatRate: number;
  vatAmount: number;
  grandTotal: number;
  amountPaid: number;
  amountDue: number;
  paymentMethodLabel: string;
  paymentStatus: string;
  orderStatus: string;
  paymentId: string;
  trackingNumber: string;
  carrier: string;
}

export const escapeHtml = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const formatMoney = (val: unknown): string => {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const formatInvoiceDate = (rawDate: unknown): string => {
  if (!rawDate) {
    return new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const parsed = rawDate instanceof Date ? rawDate : new Date(String(rawDate));
  if (Number.isNaN(parsed.getTime())) {
    return String(rawDate);
  }
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const formatPaymentMethodLabel = (method: unknown): string => {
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

const round2 = (n: unknown): number => Math.round((Number(n) || 0) * 100) / 100;

export function normalizeClientOrderForInvoice(order: any, fallbackEmail = ""): TaxInvoiceData {
  const rawOrderNum = String(order?.orderNumber || order?.id || "").trim();
  const fallbackSuffix = String(order?.rawId || order?._id || order?.orderId || rawOrderNum || Date.now())
    .slice(-6)
    .toUpperCase();
  const orderNumber = rawOrderNum || `ORD-${fallbackSuffix}`;
  const invoiceNumber =
    String(order?.invoiceNumber || "").trim() ||
    `INV-${orderNumber.replace(/^#?ORD-?/i, "") || fallbackSuffix}`;

  const invoiceDate = formatInvoiceDate(order?.dateTime || order?.createdAt || order?.date);

  const rawItems = Array.isArray(order?.items) ? order.items : [];
  const items: TaxInvoiceItem[] = rawItems.map((it: any) => {
    const qty = Math.max(1, Number(it?.quantity ?? it?.qty ?? 1) || 1);
    const unitPrice = Number(it?.price || 0);
    const attrs = Array.isArray(it?.attributes)
      ? it.attributes
          .filter((a: any) => a && (a.name || a.value))
          .map((a: any) => `${a.name}: ${a.value}`)
          .join(" · ")
      : "";
    return {
      description: String(it?.name || it?.title || "Product"),
      sku: String(it?.sku || "").trim(),
      attributesText: attrs,
      qty,
      unitPrice: round2(unitPrice),
      amount: round2(unitPrice * qty),
    };
  });

  const subtotal = round2(
    order?.productAmount !== undefined
      ? Number(order.productAmount)
      : items.reduce((sum, it) => sum + it.amount, 0)
  );

  const couponDiscount = round2(order?.couponDiscount ?? 0);
  const productReferralDiscount = round2(order?.productReferralDiscount ?? 0);
  const referralDiscount = round2(order?.referralDiscount ?? 0);
  const pointsUsed = round2(order?.pointsUsed ?? 0);

  const explicitDiscounts = round2(couponDiscount + productReferralDiscount + referralDiscount);
  const fallbackDiscount = round2(Number(order?.discountAmount || 0) + referralDiscount);
  const totalDiscount = explicitDiscounts > 0 ? explicitDiscounts : fallbackDiscount;

  const isCod =
    String(order?.paymentMethod || "").toLowerCase() === "cod" ||
    String(order?.paymentMethod || "").toLowerCase().includes("cash");

  const shippingFee = round2(order?.shippingCharge ?? 0);
  const codFee = round2(
    order?.codCharge !== undefined
      ? order.codCharge
      : order?.codFee !== undefined
        ? order.codFee
        : isCod
          ? Number(order?.deliveryCharge ?? 0)
          : 0
  );

  const vatAmount = round2(order?.taxAmount ?? order?.tax ?? 0);
  const grandTotal = round2(
    Number(order?.total ?? order?.amount ?? order?.totalAmount ?? 0) ||
      Math.max(0, subtotal - totalDiscount + shippingFee + codFee + vatAmount)
  );

  const derivedTaxable = round2(Math.max(0, subtotal - totalDiscount + shippingFee + codFee));
  const taxableAmount =
    vatAmount > 0 && Math.abs(derivedTaxable + vatAmount - grandTotal) <= 0.05
      ? derivedTaxable
      : vatAmount > 0
        ? round2(Math.max(0, grandTotal - vatAmount))
        : derivedTaxable;

  let vatRate = Number(order?.taxRate ?? 0);
  if (!vatRate && vatAmount > 0 && taxableAmount > 0) {
    vatRate = Math.round((vatAmount / taxableAmount) * 1000) / 10;
  }

  const paymentStatusLower = String(order?.paymentStatus || (isCod ? "pending" : "paid")).toLowerCase();
  const orderStatusLower = String(order?.orderStatus || order?.status || "pending").toLowerCase();

  let amountPaid = 0;
  let amountDue = grandTotal;
  if (paymentStatusLower === "paid") {
    amountPaid = grandTotal;
    amountDue = 0;
  } else if (paymentStatusLower === "refunded" || orderStatusLower === "cancelled") {
    amountPaid = 0;
    amountDue = 0;
  }

  const addr = order?.shippingAddress || order?.address || {};
  const addressParts = [
    addr.address || addr.street || "",
    addr.city || "",
    addr.state || "",
    addr.zip || addr.pincode || "",
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);

  const discountDetails: string[] = [];
  if (couponDiscount > 0) {
    discountDetails.push(
      `Coupon${order?.couponCode ? ` (${order.couponCode})` : ""}: -AED ${formatMoney(couponDiscount)}`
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
    billToName: String(addr.name || addr.fullName || order?.customer || order?.user?.name || "Customer"),
    billToEmail: String(addr.email || order?.email || fallbackEmail || ""),
    billToPhone: String(addr.phone || order?.phone || ""),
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
    paymentMethodLabel: formatPaymentMethodLabel(order?.paymentMethod),
    paymentStatus: paymentStatusLower.charAt(0).toUpperCase() + paymentStatusLower.slice(1),
    orderStatus: String(order?.status || order?.orderStatus || "Pending")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    paymentId: String(order?.paymentId || ""),
    trackingNumber: String(order?.trackingNumber || ""),
    carrier: String(order?.carrier || ""),
  };
}

export function buildClientTaxInvoiceHtml(inv: TaxInvoiceData, logoSrc?: string): string {
  const resolvedLogoSrc =
    logoSrc ||
    (typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}${COMPANY_INFO.logoPath}`
      : COMPANY_INFO.logoPath);

  const itemRowsHtml = (inv.items || [])
    .map(
      (it) => `
      <tr>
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
    inv.discountDetails.length > 0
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
      @page { size: 100mm 150mm; margin: 4mm; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100mm;
        min-height: 150mm;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: #ffffff;
        color: #111827;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      body { padding: 4mm; }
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
      .brand-logo-wrap { margin-bottom: 2.2mm; }
      .brand-logo { height: 8.5mm; width: auto; max-width: 42mm; object-fit: contain; display: block; }
      .doc-title { font-size: 8.5pt; font-weight: 700; letter-spacing: 0.03em; color: #111827; margin-bottom: 1.5mm; }
      .company-line { font-size: 7.5pt; color: #1f2937; line-height: 1.45; }
      .divider { border: none; border-top: 0.75px solid #e5e7eb; margin: 2.8mm 0; }
      .divider-bold { border: none; border-top: 1.25px solid #111827; margin: 2.5mm 0; }
      .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2.2mm 4mm; }
      .meta-label { font-size: 6.2pt; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: #6b7280; margin-bottom: 0.5mm; }
      .meta-value { font-size: 8pt; font-weight: 500; color: #111827; word-break: break-word; }
      .meta-sub { font-size: 6.6pt; color: #4b5563; margin-top: 0.4mm; line-height: 1.3; word-break: break-word; }
      table.items-table { width: 100%; border-collapse: collapse; }
      table.items-table th { font-size: 7.5pt; font-weight: 700; color: #111827; padding: 0 0 1.8mm 0; border-bottom: 0.75px solid #e5e7eb; }
      table.items-table th.col-desc, table.items-table td.col-desc { text-align: left; }
      table.items-table th.col-qty, table.items-table td.col-qty { text-align: center; width: 11mm; }
      table.items-table th.col-amt, table.items-table td.col-amt { text-align: right; width: 24mm; white-space: nowrap; }
      table.items-table td { padding: 2mm 0; vertical-align: top; font-size: 7.6pt; color: #111827; border-bottom: 0.5px solid #f3f4f6; }
      table.items-table tr:last-child td { border-bottom: none; }
      .item-title { font-weight: 500; color: #111827; padding-right: 2mm; }
      .item-meta { font-size: 6.5pt; color: #6b7280; margin-top: 0.7mm; }
      .summary-row { display: flex; justify-content: space-between; align-items: baseline; padding: 0.9mm 0; font-size: 7.6pt; color: #111827; }
      .summary-sub { font-size: 6.3pt; color: #6b7280; margin: -0.3mm 0 1mm 0; }
      .grand-total-row { display: flex; justify-content: space-between; align-items: baseline; padding: 0.6mm 0 1.6mm 0; }
      .grand-total-label { font-size: 8.5pt; font-weight: 700; letter-spacing: 0.02em; color: #111827; }
      .grand-total-value { font-size: 11.5pt; font-weight: 800; color: #000000; }
      .due-value { font-weight: 700; color: #111827; }
      .footer { text-align: center; font-size: 7pt; color: #4b5563; line-height: 1.5; margin-top: auto; }
      .footer-meta { font-size: 6.2pt; color: #6b7280; margin-top: 0.5mm; }
      @media print {
        html, body { width: 100mm; min-height: 150mm; padding: 0; margin: 0; }
        .invoice-sheet { width: 100%; min-height: 142mm; border: none; border-radius: 0; padding: 0.5mm 0.5mm; }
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

      <div class="summary-row"><span>Subtotal</span><span>${formatMoney(inv.subtotal)}</span></div>
      <div class="summary-row"><span>Discount</span><span>${inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00"}</span></div>
      ${discountSubHtml}
      <div class="summary-row"><span>Shipping fee</span><span>${formatMoney(inv.shippingFee)}</span></div>
      <div class="summary-row"><span>COD fee</span><span>${formatMoney(inv.codFee)}</span></div>
      <div class="summary-row"><span>Taxable amount</span><span>${formatMoney(inv.taxableAmount)}</span></div>
      <div class="summary-row"><span>VAT${inv.vatRate > 0 ? ` (${inv.vatRate}%)` : ""}</span><span>${formatMoney(inv.vatAmount)}</span></div>

      <hr class="divider-bold" />

      <div class="grand-total-row">
        <span class="grand-total-label">GRAND TOTAL</span>
        <span class="grand-total-value">AED ${formatMoney(inv.grandTotal)}</span>
      </div>
      <div class="summary-row"><span>Amount paid</span><span>AED ${formatMoney(inv.amountPaid)}</span></div>
      <div class="summary-row"><span>Amount due</span><span class="due-value">AED ${formatMoney(inv.amountDue)}</span></div>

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

export async function downloadTaxInvoicePdf(inv: TaxInvoiceData): Promise<void> {
  // Exact 10cm width x 15cm height (100mm x 150mm) portrait bill format
  const pdf = new jsPDF({ unit: "mm", format: [100, 150], orientation: "portrait" });
  const pageWidth = 100;
  const pageHeight = 150;
  const margin = 5.5;
  const contentWidth = pageWidth - margin * 2; // 89mm
  const rightX = pageWidth - margin; // 94.5mm
  const col2X = margin + contentWidth * 0.51;
  let y = 6;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 7) {
      pdf.addPage([100, 150], "portrait");
      y = 7;
    }
  };

  const drawLightDivider = () => {
    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.22);
    pdf.line(margin, y, rightX, y);
  };

  const drawBoldDivider = () => {
    pdf.setDrawColor(17, 24, 39);
    pdf.setLineWidth(0.45);
    pdf.line(margin, y, rightX, y);
  };

  // Original NAASHYOL Logo (aspect ratio 917/284 = 3.2289)
  const logoDataUrl = await loadInvoiceLogoDataUrl();
  if (logoDataUrl) {
    const logoW = 28;
    const logoH = logoW / 3.2289; // ~8.67mm
    pdf.addImage(logoDataUrl, "PNG", margin, y, logoW, logoH);
    y += logoH + 3.2;
  } else {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.setTextColor(0, 0, 0);
    pdf.text(COMPANY_INFO.brand, margin, y + 4.5);
    y += 8.5;
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(17, 24, 39);
  pdf.text(COMPANY_INFO.documentTitle, margin, y);
  y += 3.8;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(31, 41, 55);
  pdf.text(COMPANY_INFO.legalName, margin, y);
  y += 3.5;
  pdf.text(COMPANY_INFO.location, margin, y);
  y += 4;
  pdf.text(`TRN: ${COMPANY_INFO.trn}`, margin, y);
  y += 3.5;

  drawLightDivider();
  y += 4.2;

  // 2-Column Metadata Grid
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6.2);
  pdf.setTextColor(107, 114, 128);
  pdf.text("INVOICE NUMBER", margin, y);
  pdf.text("INVOICE DATE", col2X, y);
  y += 3.1;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(17, 24, 39);
  pdf.text(inv.invoiceNumber, margin, y);
  pdf.text(inv.invoiceDate, col2X, y);
  y += 4.6;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6.2);
  pdf.setTextColor(107, 114, 128);
  pdf.text("ORDER NUMBER", margin, y);
  pdf.text("BILL TO", col2X, y);
  y += 3.1;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(17, 24, 39);
  pdf.text(inv.orderNumber, margin, y);
  pdf.text(inv.billToName, col2X, y);

  let rightBlockY = y;
  pdf.setFontSize(6.6);
  pdf.setTextColor(75, 85, 99);
  const col2MaxW = rightX - col2X;
  if (inv.billToAddress) {
    const addrLines = pdf.splitTextToSize(inv.billToAddress, col2MaxW);
    addrLines.forEach((line: string) => {
      rightBlockY += 3;
      pdf.text(line, col2X, rightBlockY);
    });
  }
  if (inv.billToPhone) {
    rightBlockY += 3;
    pdf.text(inv.billToPhone, col2X, rightBlockY);
  }
  if (inv.billToEmail) {
    const emailLines = pdf.splitTextToSize(inv.billToEmail, col2MaxW);
    emailLines.forEach((line: string) => {
      rightBlockY += 3;
      pdf.text(line, col2X, rightBlockY);
    });
  }

  y = Math.max(y, rightBlockY) + 3.8;
  drawLightDivider();
  y += 4.2;

  // Items Table Header
  const qtyColX = margin + contentWidth * 0.61;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(17, 24, 39);
  pdf.text("Description", margin, y);
  pdf.text("Qty", qtyColX, y, { align: "center" });
  pdf.text("Amount (AED)", rightX, y, { align: "right" });
  y += 2;
  drawLightDivider();
  y += 3.8;

  // Items Rows
  (inv.items || []).forEach((it) => {
    ensureSpace(12);
    const descMaxWidth = contentWidth * 0.54;
    const titleLines = pdf.splitTextToSize(it.description, descMaxWidth);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.6);
    pdf.setTextColor(17, 24, 39);
    pdf.text(titleLines[0] || it.description, margin, y);
    pdf.text(String(it.qty), qtyColX, y, { align: "center" });
    pdf.text(formatMoney(it.amount), rightX, y, { align: "right" });

    for (let i = 1; i < titleLines.length; i += 1) {
      y += 3.2;
      pdf.text(titleLines[i], margin, y);
    }

    pdf.setFontSize(6.5);
    pdf.setTextColor(107, 114, 128);
    if (it.sku) {
      y += 3.1;
      pdf.text(`SKU: ${it.sku}`, margin, y);
    }
    if (it.attributesText) {
      y += 2.9;
      const attrLines = pdf.splitTextToSize(it.attributesText, descMaxWidth);
      attrLines.forEach((line: string, idx: number) => {
        if (idx > 0) y += 2.8;
        pdf.text(line, margin, y);
      });
    }
    if (it.qty > 1) {
      y += 2.9;
      pdf.text(`Unit: AED ${formatMoney(it.unitPrice)}`, margin, y);
    }

    y += 4;
  });

  ensureSpace(46);
  drawLightDivider();
  y += 4;

  // Summary Rows
  const drawSummaryRow = (label: string, value: string, boldVal = false) => {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.6);
    pdf.setTextColor(17, 24, 39);
    pdf.text(label, margin, y);
    pdf.setFont("helvetica", boldVal ? "bold" : "normal");
    pdf.text(value, rightX, y, { align: "right" });
    y += 3.9;
  };

  drawSummaryRow("Subtotal", formatMoney(inv.subtotal));
  drawSummaryRow("Discount", inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00");

  if (inv.discountDetails.length > 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.3);
    pdf.setTextColor(107, 114, 128);
    const subLines = pdf.splitTextToSize(inv.discountDetails.join(" · "), contentWidth);
    subLines.forEach((line: string) => {
      pdf.text(line, margin, y - 1);
      y += 2.8;
    });
  }

  drawSummaryRow("Shipping fee", formatMoney(inv.shippingFee));
  drawSummaryRow("COD fee", formatMoney(inv.codFee));
  drawSummaryRow("Taxable amount", formatMoney(inv.taxableAmount));
  drawSummaryRow(`VAT${inv.vatRate > 0 ? ` (${inv.vatRate}%)` : ""}`, formatMoney(inv.vatAmount));

  y += 0.6;
  drawBoldDivider();
  y += 4.8;

  // Grand Total
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(17, 24, 39);
  pdf.text("GRAND TOTAL", margin, y);
  pdf.setFontSize(11.5);
  pdf.setTextColor(0, 0, 0);
  pdf.text(`AED ${formatMoney(inv.grandTotal)}`, rightX, y, { align: "right" });
  y += 5;

  // Amount Paid & Amount Due
  drawSummaryRow("Amount paid", `AED ${formatMoney(inv.amountPaid)}`);
  drawSummaryRow("Amount due", `AED ${formatMoney(inv.amountDue)}`, true);

  y += 0.8;
  drawLightDivider();
  y += 4.2;

  // Footer
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(75, 85, 99);
  pdf.text(`Payment method: ${inv.paymentMethodLabel}`, pageWidth / 2, y, { align: "center" });

  const extraMeta = [
    inv.paymentStatus ? `Payment: ${inv.paymentStatus}` : "",
    inv.orderStatus ? `Status: ${inv.orderStatus}` : "",
    inv.paymentId ? `Ref: ${inv.paymentId}` : "",
    inv.trackingNumber ? `Tracking: ${inv.trackingNumber}${inv.carrier ? ` (${inv.carrier})` : ""}` : "",
  ].filter(Boolean);

  if (extraMeta.length > 0) {
    y += 3.2;
    pdf.setFontSize(6.2);
    pdf.setTextColor(107, 114, 128);
    const metaLines = pdf.splitTextToSize(extraMeta.join(" · "), contentWidth);
    metaLines.forEach((line: string, idx: number) => {
      if (idx > 0) y += 2.7;
      pdf.text(line, pageWidth / 2, y, { align: "center" });
    });
  }

  y += 3.3;
  pdf.setFontSize(7);
  pdf.setTextColor(75, 85, 99);
  pdf.text(COMPANY_INFO.footerNotice, pageWidth / 2, y, { align: "center" });

  const safeFile = inv.invoiceNumber.replace(/[^a-z0-9_-]/gi, "-");
  pdf.save(`NAASHYOL-Tax-Invoice-${safeFile}.pdf`);
}
