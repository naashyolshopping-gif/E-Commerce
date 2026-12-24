import { jsPDF } from "jspdf";

/**
 * Unified NAASHYOL TAX INVOICE data normalizer, single-page HTML printer, and single-page vector PDF generator (Client Storefront).
 * Guarantees strictly ONE 100mm x 150mm page under all conditions:
 * - Progressively shortens/omits secondary descriptions & metadata when content is lengthy
 * - NEVER removes any product name
 * - Dynamically scales when needed so neither print nor PDF ever spills onto page 2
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

export type InvoiceDensityTier = "normal" | "compact" | "dense" | "ultra";

export interface TaxInvoiceItem {
  description: string;
  sku: string;
  attributesText: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface CompactTaxInvoiceItem extends TaxInvoiceItem {
  displayName: string;
  displayMeta: string;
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

export interface CompactInvoiceLayout {
  tier: InvoiceDensityTier;
  items: CompactTaxInvoiceItem[];
  billToName: string;
  billToAddress: string;
  billToPhone: string;
  billToEmail: string;
  showDiscountRow: boolean;
  showCodRow: boolean;
  discountDetailsText: string;
  footerMetaText: string;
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

export const truncateText = (value: unknown, maxLen: number): string => {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!clean || !maxLen || clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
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

export function getClientInvoiceCompactLayout(
  inv: TaxInvoiceData,
  forcedTier?: InvoiceDensityTier
): CompactInvoiceLayout {
  const items = Array.isArray(inv.items) ? inv.items : [];
  const itemCount = items.length;
  const totalNameChars = items.reduce((sum, it) => sum + String(it.description || "").length, 0);
  const totalMetaChars = items.reduce(
    (sum, it) => sum + String(it.sku || "").length + String(it.attributesText || "").length,
    0
  );
  const addressLen = String(inv.billToAddress || "").length;

  let tier: InvoiceDensityTier = forcedTier || "normal";
  if (!forcedTier) {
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

  const tierLimits: Record<
    InvoiceDensityTier,
    {
      nameMax: number;
      metaMax: number;
      showItemMeta: boolean;
      addrMax: number;
      showEmail: boolean;
      showZeroDiscount: boolean;
      showZeroCod: boolean;
      showDiscountDetails: boolean;
      showFullFooterMeta: boolean;
      footerMetaMax: number;
    }
  > = {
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
  };

  const limits = tierLimits[tier];

  const compactItems: CompactTaxInvoiceItem[] = items.map((it) => {
    const metaParts: string[] = [];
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
        limits.showItemMeta && combinedMeta ? truncateText(combinedMeta, limits.metaMax) : "",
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

  const productTaxable = round2(Math.max(0, subtotal - totalDiscount));
  const fullOrderExVat = round2(Math.max(0, subtotal - totalDiscount + shippingFee + codFee));
  let vatRate = Number(order?.taxRate ?? 0);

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

  const layout = getClientInvoiceCompactLayout(inv);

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
      @page { size: 100mm 150mm; margin: 0; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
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
      .header-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 3mm; }
      .brand-col { display: flex; flex-direction: column; align-items: flex-start; }
      .brand-logo { height: 6.5mm; width: auto; max-width: 34mm; object-fit: contain; display: block; }
      .doc-title { font-size: 7.5pt; font-weight: 800; letter-spacing: 0.05em; color: #111827; margin-top: 1mm; }
      .company-col { text-align: right; font-size: 6.4pt; color: #374151; line-height: 1.32; }
      .company-name { font-weight: 700; color: #111827; font-size: 6.8pt; }
      .divider { border: none; border-top: 0.65px solid #e5e7eb; margin: 1.8mm 0; }
      .divider-bold { border: none; border-top: 1.15px solid #111827; margin: 1.6mm 0; }
      .meta-grid { display: grid; grid-template-columns: 0.92fr 1.08fr; gap: 1.2mm 3mm; }
      .meta-left { display: flex; flex-direction: column; gap: 1.3mm; }
      .meta-label { font-size: 5.6pt; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: #6b7280; line-height: 1.15; }
      .meta-value { font-size: 7.3pt; font-weight: 600; color: #111827; line-height: 1.25; word-break: break-word; }
      .meta-sub { font-size: 6.2pt; color: #4b5563; margin-top: 0.35mm; line-height: 1.25; word-break: break-word; }
      table.items-table { width: 100%; border-collapse: collapse; }
      table.items-table th { font-size: 6.9pt; font-weight: 700; color: #111827; padding: 0 0 1.2mm 0; border-bottom: 0.65px solid #e5e7eb; }
      table.items-table th.col-desc, table.items-table td.col-desc { text-align: left; }
      table.items-table th.col-qty, table.items-table td.col-qty { text-align: center; width: 9mm; }
      table.items-table th.col-amt, table.items-table td.col-amt { text-align: right; width: 21mm; white-space: nowrap; }
      table.items-table td { padding: 1.3mm 0; vertical-align: top; font-size: 7pt; color: #111827; line-height: 1.25; border-bottom: 0.45px solid #f3f4f6; }
      table.items-table tr:last-child td { border-bottom: none; }
      .item-title { font-weight: 600; color: #111827; padding-right: 1.5mm; word-break: break-word; }
      .item-meta { font-size: 5.9pt; color: #6b7280; margin-top: 0.35mm; line-height: 1.2; }
      .summary-row { display: flex; justify-content: space-between; align-items: baseline; padding: 0.55mm 0; font-size: 7.1pt; line-height: 1.25; color: #111827; }
      .summary-sub { font-size: 5.8pt; color: #6b7280; margin: -0.2mm 0 0.6mm 0; line-height: 1.2; }
      .grand-total-row { display: flex; justify-content: space-between; align-items: baseline; padding: 0.4mm 0 1mm 0; }
      .grand-total-label { font-size: 8pt; font-weight: 800; letter-spacing: 0.02em; color: #111827; }
      .grand-total-value { font-size: 10.8pt; font-weight: 800; color: #000000; }
      .paid-due-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 6.9pt; color: #374151; padding: 0.3mm 0; }
      .due-value { font-weight: 700; color: #111827; }
      .footer { text-align: center; font-size: 6.4pt; color: #4b5563; line-height: 1.35; margin-top: auto; }
      .footer-meta { font-size: 5.8pt; color: #6b7280; margin-top: 0.3mm; }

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
        html, body { width: 100mm; height: 150mm; max-height: 150mm; overflow: hidden; margin: 0; padding: 0; }
        .invoice-viewport { width: 100mm; height: 150mm; max-height: 150mm; }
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

        <div class="summary-row"><span>Subtotal</span><span>${formatMoney(inv.subtotal)}</span></div>
        ${
          layout.showDiscountRow
            ? `<div class="summary-row${Number(inv.discount || 0) <= 0 ? " row-optional-zero" : ""}"><span>Discount</span><span>${inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00"}</span></div>`
            : ""
        }
        ${discountSubHtml}
        <div class="summary-row"><span>Shipping fee</span><span>${formatMoney(inv.shippingFee)}</span></div>
        ${
          layout.showCodRow
            ? `<div class="summary-row${Number(inv.codFee || 0) <= 0 ? " row-optional-zero" : ""}"><span>COD fee</span><span>${formatMoney(inv.codFee)}</span></div>`
            : ""
        }
        <div class="summary-row"><span>Taxable amount</span><span>${formatMoney(inv.taxableAmount)}</span></div>
        <div class="summary-row"><span>VAT${inv.vatRate > 0 ? ` (${inv.vatRate}%)` : ""}</span><span>${formatMoney(inv.vatAmount)}</span></div>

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

/**
 * Pure single-page layout & render pass for jsPDF (100mm x 150mm).
 * When dryRun=true, computes the exact total height in mm without drawing anything.
 * NEVER adds a second page.
 */
function renderSinglePageInvoicePdf(
  pdf: jsPDF,
  inv: TaxInvoiceData,
  logoDataUrl: string | null,
  tier: InvoiceDensityTier,
  scale: number,
  dryRun: boolean
): number {
  const layout = getClientInvoiceCompactLayout(inv, tier);
  const pageWidth = 100;
  const margin = 4.2;
  const contentWidth = pageWidth - margin * 2; // 91.6mm
  const rightX = pageWidth - margin;
  const col2X = margin + contentWidth * 0.48;
  const s = Math.max(0.32, Math.min(1, scale));
  const f = (pt: number) => Math.max(3.6, pt * s);
  const sp = (mm: number) => mm * s;

  const isDense = tier === "dense" || tier === "ultra";
  const isUltra = tier === "ultra";

  let y = 4.2;

  const drawLightDivider = () => {
    if (!dryRun) {
      pdf.setDrawColor(229, 231, 235);
      pdf.setLineWidth(0.2);
      pdf.line(margin, y, rightX, y);
    }
  };

  const drawBoldDivider = () => {
    if (!dryRun) {
      pdf.setDrawColor(17, 24, 39);
      pdf.setLineWidth(0.4);
      pdf.line(margin, y, rightX, y);
    }
  };

  // Side-by-side Header (Logo + TAX INVOICE on left; Company info on right)
  const headerStartY = y;
  const logoH = sp(isUltra ? 4.4 : isDense ? 5.2 : 6.2);
  const logoW = logoH * 3.2289;
  if (logoDataUrl) {
    if (!dryRun) {
      pdf.addImage(logoDataUrl, "PNG", margin, headerStartY, logoW, logoH);
    }
  } else {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(f(12));
    if (!dryRun) {
      pdf.setTextColor(0, 0, 0);
      pdf.text(COMPANY_INFO.brand, margin, headerStartY + sp(4));
    }
  }

  const titleY = headerStartY + logoH + sp(2.7);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(f(isUltra ? 6.8 : 7.5));
  if (!dryRun) {
    pdf.setTextColor(17, 24, 39);
    pdf.text(COMPANY_INFO.documentTitle, margin, titleY);
  }

  let compY = headerStartY + sp(2.2);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(f(isUltra ? 6.1 : 6.7));
  if (!dryRun) {
    pdf.setTextColor(17, 24, 39);
    pdf.text(COMPANY_INFO.legalName, rightX, compY, { align: "right" });
  }
  compY += sp(2.9);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(f(isUltra ? 5.7 : 6.2));
  if (!dryRun) {
    pdf.setTextColor(55, 65, 81);
    pdf.text(COMPANY_INFO.location, rightX, compY, { align: "right" });
  }
  compY += sp(2.9);
  if (!dryRun) {
    pdf.text(`TRN: ${COMPANY_INFO.trn}`, rightX, compY, { align: "right" });
  }

  y = Math.max(titleY, compY) + sp(2.4);
  drawLightDivider();
  y += sp(2.8);

  // Compact 2-Column Meta Grid
  let leftY = y;
  const drawMetaPair = (label: string, val: string) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(f(5.5));
    if (!dryRun) {
      pdf.setTextColor(107, 114, 128);
      pdf.text(label, margin, leftY);
    }
    leftY += sp(2.4);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(f(isUltra ? 6.5 : 7.2));
    if (!dryRun) {
      pdf.setTextColor(17, 24, 39);
      pdf.text(val, margin, leftY);
    }
    leftY += sp(3.3);
  };
  drawMetaPair("INVOICE NUMBER", inv.invoiceNumber);
  drawMetaPair("ORDER NUMBER", inv.orderNumber);
  drawMetaPair("INVOICE DATE", inv.invoiceDate);

  let rightY = y;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(f(5.5));
  if (!dryRun) {
    pdf.setTextColor(107, 114, 128);
    pdf.text("BILL TO", col2X, rightY);
  }
  rightY += sp(2.4);

  const col2MaxW = rightX - col2X;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(f(isUltra ? 6.5 : 7.2));
  if (!dryRun) {
    pdf.setTextColor(17, 24, 39);
    pdf.text(layout.billToName, col2X, rightY);
  }
  rightY += sp(2.8);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(f(isUltra ? 5.6 : 6.1));
  if (layout.billToAddress) {
    const addrLines: string[] = pdf.splitTextToSize(layout.billToAddress, col2MaxW).slice(0, isUltra ? 2 : 3);
    addrLines.forEach((line) => {
      if (!dryRun) {
        pdf.setTextColor(75, 85, 99);
        pdf.text(line, col2X, rightY);
      }
      rightY += sp(2.55);
    });
  }
  if (layout.billToPhone) {
    if (!dryRun) {
      pdf.setTextColor(75, 85, 99);
      pdf.text(layout.billToPhone, col2X, rightY);
    }
    rightY += sp(2.55);
  }
  if (layout.billToEmail) {
    const emailLines: string[] = pdf.splitTextToSize(layout.billToEmail, col2MaxW).slice(0, 1);
    if (emailLines[0]) {
      if (!dryRun) {
        pdf.setTextColor(75, 85, 99);
        pdf.text(emailLines[0], col2X, rightY);
      }
      rightY += sp(2.55);
    }
  }

  y = Math.max(leftY - sp(1), rightY) + sp(1.6);
  drawLightDivider();
  y += sp(2.8);

  // Items Table Header
  const qtyColX = margin + contentWidth * 0.67;
  const descMaxWidth = contentWidth * 0.61;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(f(isUltra ? 6.2 : 6.9));
  if (!dryRun) {
    pdf.setTextColor(17, 24, 39);
    pdf.text("Description", margin, y);
    pdf.text("Qty", qtyColX, y, { align: "center" });
    pdf.text("Amount (AED)", rightX, y, { align: "right" });
  }
  y += sp(1.6);
  drawLightDivider();
  y += sp(2.8);

  // Items Rows — EVERY product name is ALWAYS rendered (never removed)
  const itemFontPt = isUltra ? 6.0 : isDense ? 6.3 : 6.9;
  const maxNameLines = isDense ? 1 : 2;
  const lineStep = sp(isUltra ? 2.45 : isDense ? 2.65 : 2.9);

  layout.items.forEach((it) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(f(itemFontPt));
    let nameLines: string[] = pdf.splitTextToSize(it.displayName, descMaxWidth);
    if (nameLines.length > maxNameLines) {
      const last = nameLines[maxNameLines - 1];
      nameLines = nameLines.slice(0, maxNameLines);
      nameLines[maxNameLines - 1] = truncateText(last, Math.max(8, last.length - 1));
    }

    if (!dryRun) {
      pdf.setTextColor(17, 24, 39);
      pdf.text(nameLines[0] || it.displayName, margin, y);
      pdf.setFont("helvetica", "normal");
      pdf.text(String(it.qty), qtyColX, y, { align: "center" });
      pdf.text(formatMoney(it.amount), rightX, y, { align: "right" });
    }

    for (let i = 1; i < nameLines.length; i += 1) {
      y += lineStep;
      if (!dryRun) {
        pdf.setFont("helvetica", "bold");
        pdf.text(nameLines[i], margin, y);
      }
    }

    if (it.displayMeta) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(f(isUltra ? 5.2 : 5.7));
      const metaLines: string[] = pdf.splitTextToSize(it.displayMeta, descMaxWidth).slice(0, 1);
      if (metaLines[0]) {
        y += sp(2.35);
        if (!dryRun) {
          pdf.setTextColor(107, 114, 128);
          pdf.text(metaLines[0], margin, y);
        }
      }
    }

    y += sp(isUltra ? 2.6 : isDense ? 2.9 : 3.4);
  });

  y += sp(0.3);
  drawLightDivider();
  y += sp(2.8);

  // Summary Rows
  const sumFontPt = isUltra ? 6.1 : isDense ? 6.5 : 7.0;
  const sumStep = sp(isUltra ? 2.6 : isDense ? 2.85 : 3.2);
  const drawSummaryRow = (label: string, value: string, boldVal = false) => {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(f(sumFontPt));
    if (!dryRun) {
      pdf.setTextColor(17, 24, 39);
      pdf.text(label, margin, y);
      pdf.setFont("helvetica", boldVal ? "bold" : "normal");
      pdf.text(value, rightX, y, { align: "right" });
    }
    y += sumStep;
  };

  drawSummaryRow("Subtotal", formatMoney(inv.subtotal));
  if (layout.showDiscountRow) {
    drawSummaryRow("Discount", inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00");
  }
  if (layout.discountDetailsText) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(f(5.6));
    const subLines: string[] = pdf.splitTextToSize(layout.discountDetailsText, contentWidth).slice(0, 1);
    if (subLines[0]) {
      if (!dryRun) {
        pdf.setTextColor(107, 114, 128);
        pdf.text(subLines[0], margin, y - sp(0.7));
      }
      y += sp(2.2);
    }
  }

  drawSummaryRow("Shipping fee", formatMoney(inv.shippingFee));
  if (layout.showCodRow) {
    drawSummaryRow("COD fee", formatMoney(inv.codFee));
  }
  drawSummaryRow("Taxable amount", formatMoney(inv.taxableAmount));
  drawSummaryRow(`VAT${inv.vatRate > 0 ? ` (${inv.vatRate}%)` : ""}`, formatMoney(inv.vatAmount));

  y += sp(0.4);
  drawBoldDivider();
  y += sp(3.4);

  // Grand Total
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(f(isUltra ? 7.2 : 8.0));
  if (!dryRun) {
    pdf.setTextColor(17, 24, 39);
    pdf.text("GRAND TOTAL", margin, y);
  }
  pdf.setFontSize(f(isUltra ? 9.4 : 10.6));
  if (!dryRun) {
    pdf.setTextColor(0, 0, 0);
    pdf.text(`AED ${formatMoney(inv.grandTotal)}`, rightX, y, { align: "right" });
  }
  y += sp(3.6);

  // Inline Paid & Due
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(f(isUltra ? 6.0 : 6.7));
  if (!dryRun) {
    pdf.setTextColor(55, 65, 81);
    pdf.text(`Paid: AED ${formatMoney(inv.amountPaid)}`, margin, y);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(17, 24, 39);
    pdf.text(`Due: AED ${formatMoney(inv.amountDue)}`, rightX, y, { align: "right" });
  }
  y += sp(2.6);

  drawLightDivider();
  y += sp(2.8);

  // Footer
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(f(isUltra ? 5.8 : 6.3));
  if (!dryRun) {
    pdf.setTextColor(75, 85, 99);
    pdf.text(`Payment: ${inv.paymentMethodLabel}`, pageWidth / 2, y, { align: "center" });
  }

  if (layout.footerMetaText && !isUltra) {
    y += sp(2.6);
    pdf.setFontSize(f(5.6));
    const metaLines: string[] = pdf.splitTextToSize(layout.footerMetaText, contentWidth).slice(0, 1);
    if (metaLines[0] && !dryRun) {
      pdf.setTextColor(107, 114, 128);
      pdf.text(metaLines[0], pageWidth / 2, y, { align: "center" });
    }
  }

  y += sp(2.7);
  pdf.setFontSize(f(isUltra ? 5.6 : 6.1));
  if (!dryRun) {
    pdf.setTextColor(75, 85, 99);
    pdf.text(COMPANY_INFO.footerNotice, pageWidth / 2, y, { align: "center" });
  }

  return y + 1.5;
}

export async function downloadTaxInvoicePdf(inv: TaxInvoiceData): Promise<void> {
  // Strictly ONE 10cm x 15cm (100mm x 150mm) page — never calls pdf.addPage()
  const pdf = new jsPDF({ unit: "mm", format: [100, 150], orientation: "portrait" });
  const maxPageY = 146; // Leaves safe 4mm bottom margin inside 150mm page
  const logoDataUrl = await loadInvoiceLogoDataUrl();

  const allTiers: InvoiceDensityTier[] = ["normal", "compact", "dense", "ultra"];
  const initialTier = getClientInvoiceCompactLayout(inv).tier;
  const startIdx = Math.max(0, allTiers.indexOf(initialTier));

  let chosenTier: InvoiceDensityTier = allTiers[startIdx];
  let chosenScale = 1;

  // 1) Pick the richest density tier that fits naturally within 1 page
  let fitsAtFullScale = false;
  for (let idx = startIdx; idx < allTiers.length; idx += 1) {
    const candidateTier = allTiers[idx];
    const measuredY = renderSinglePageInvoicePdf(pdf, inv, logoDataUrl, candidateTier, 1, true);
    chosenTier = candidateTier;
    if (measuredY <= maxPageY) {
      fitsAtFullScale = true;
      break;
    }
  }

  // 2) If even ultra density overflows (e.g., 20-50+ items), compute exact proportional scale to fit 1 page
  if (!fitsAtFullScale) {
    let low = 0.32;
    let high = 1.0;
    for (let step = 0; step < 8; step += 1) {
      const mid = (low + high) / 2;
      const measuredY = renderSinglePageInvoicePdf(pdf, inv, logoDataUrl, chosenTier, mid, true);
      if (measuredY <= maxPageY) {
        chosenScale = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
    chosenScale = Math.min(chosenScale, low);
  }

  renderSinglePageInvoicePdf(pdf, inv, logoDataUrl, chosenTier, chosenScale, false);

  const safeFile = inv.invoiceNumber.replace(/[^a-z0-9_-]/gi, "-");
  pdf.save(`NAASHYOL-Tax-Invoice-${safeFile}.pdf`);
}
