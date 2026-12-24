import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ordersAPI } from "../services/api";
import { toast } from "sonner";
import {
  ArrowLeft, User, Truck, CreditCard, Package, Pencil, X, Check, ChevronDown, Printer, Download, FileText
} from "lucide-react";
import {
  COMPANY_INFO,
  formatMoney,
  getInvoiceCompactLayout,
  normalizeAdminOrderForInvoice,
  printTaxInvoice,
} from "../utils/invoiceTemplate";

/* ══════════════════════════════════════
   STYLES
══════════════════════════════════════ */
const STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .od-page {
    font-family: 'Segoe UI', system-ui, sans-serif;
    background: #f5f5f5;
    min-height: 100vh;
    padding: 0;
  }

  /* ── top nav bar ── */
  .od-nav {
    background: #f5f5f5;
    padding: 16px 32px;
    display: flex;
    align-items: center;
    border-bottom: 1px solid #e5e7eb;
  }
  .od-back {
    display: inline-flex; align-items: center; gap: 8px;
    font-size: 14px; color: #374151; background: none; border: none;
    cursor: pointer; font-family: inherit; font-weight: 500;
  }
  .od-back:hover { color: #111; }

  /* ── body ── */
  .od-body { padding: 28px 32px; }

  /* ── header ── */
  .od-header {
    display: flex; justify-content: space-between;
    align-items: flex-start; margin-bottom: 24px;
  }
  .od-title { font-size: 30px; font-weight: 800; color: #111; letter-spacing: -0.5px; }
  .od-date  { font-size: 14px; color: #6b7280; margin-top: 5px; }

  /* ── delivery status badge in header ── */
  .od-status-badge {
    display: inline-flex; align-items: center;
    padding: 6px 16px; border-radius: 20px;
    font-size: 13px; font-weight: 700; white-space: nowrap;
    margin-top: 4px;
  }
  .od-badge-shipped    { background: #3b82f6; color: #fff; }
  .od-badge-delivered  { background: #10b981; color: #fff; }
  .od-badge-processing { background: #f97316; color: #fff; }
  .od-badge-pending    { background: #f97316; color: #fff; }
  .od-badge-cancelled  { background: #6b7280; color: #fff; }

  /* ── 2-col layout ── */
  .od-grid {
    display: grid;
    grid-template-columns: 1fr 380px;
    gap: 20px;
    align-items: start;
  }

  /* ── cards ── */
  .od-card {
    background: #fff;
    border-radius: 16px;
    border: 1px solid #e5e7eb;
    overflow: hidden;
  }
  .od-card-hdr {
    display: flex; justify-content: space-between; align-items: center;
    padding: 18px 22px; border-bottom: 1px solid #f0f0f0;
  }
  .od-card-hdr-left { display: flex; align-items: center; gap: 10px; }
  .od-card-hdr-title { font-size: 15px; font-weight: 700; color: #111; }
  .od-card-body { padding: 8px 22px 16px; }

  /* ══════════════════════════════════════
     ORDER ITEMS
  ══════════════════════════════════════ */
  .od-item {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 16px 0;
    border-bottom: 1px solid #f3f4f6;
  }
  .od-item:last-child { border-bottom: none; }

  .od-item-thumb {
    width: 60px;
    height: 60px;
    border-radius: 12px;
    background: #f3f4f6;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
    flex-shrink: 0;
    border: 1px solid #e5e7eb;
    overflow: hidden;
    position: relative;
  }

  .od-item-info { flex: 1; min-width: 0; }
  .od-item-name {
    font-size: 14px; font-weight: 600; color: #111;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .od-item-qty  { font-size: 13px; color: #9ca3af; margin-top: 3px; }
  .od-item-price {
    font-size: 15px; font-weight: 700; color: #111;
    flex-shrink: 0; margin-left: 8px;
  }

  /* ── customer card ── */
  .od-cust-name  { font-size: 15px; font-weight: 700; color: #111; }

  /* ── delivery card ── */
  .od-edit-btn {
    display: inline-flex; align-items: center; gap: 6px;
    font-size: 13px; color: #374151; background: none;
    border: 1px solid #e5e7eb; border-radius: 8px;
    padding: 6px 12px; cursor: pointer; font-family: inherit; font-weight: 500;
  }
  .od-edit-btn:hover { background: #f3f4f6; }

  /* ── Image 2 style: stacked delivery rows ── */
  .od-del-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 0;
    border-bottom: 1px solid #f3f4f6;
  }
  .od-del-row:last-child { border-bottom: none; }
  .od-del-label { font-size: 13px; color: #9ca3af; }
  .od-del-value { font-size: 14px; font-weight: 700; color: #111; }
  .od-del-tracking { font-size: 14px; font-weight: 700; color: #f97316; }

  /* delivery status mini badge */
  .od-del-badge {
    display: inline-flex; align-items: center;
    padding: 4px 14px; border-radius: 20px;
    font-size: 12px; font-weight: 700;
    align-self: flex-start;
  }

  /* ── payment card ── */
  .od-pay-row {
    display: flex; justify-content: space-between;
    align-items: center; padding: 8px 0;
  }
  .od-pay-total {
    display: flex; justify-content: space-between; align-items: center;
    padding: 12px 0 0; border-top: 1px solid #f0f0f0; margin-top: 8px;
  }

  /* ══════════════════════════════════════
     UPDATE DELIVERY MODAL
  ══════════════════════════════════════ */
  .od-overlay {
    position: fixed; inset: 0; background: rgba(0,0,0,0.45);
    display: flex; align-items: center; justify-content: center;
    z-index: 100; padding: 16px;
  }
  .od-modal {
    background: #fff; border-radius: 20px; padding: 32px;
    width: 100%; max-width: 500px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.18);
    max-height: 90vh; overflow-y: auto;
  }
  .od-modal-hdr  { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px; }
  .od-modal-title{ font-size: 22px; font-weight: 800; color: #111; line-height: 1.2; }
  .od-modal-div  { border: none; border-top: 1px solid #f0f0f0; margin: 18px 0; }
  .od-modal-body { display: flex; flex-direction: column; gap: 16px; }
  .od-modal-foot { display: flex; justify-content: flex-end; gap: 10px; margin-top: 24px; }
  .od-lbl { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 600; color: #374151; }

  .od-inp {
    width: 100%; border: 1px solid #e5e7eb; border-radius: 10px;
    padding: 11px 14px; font-size: 14px; outline: none;
    font-family: inherit; background: #fff; color: #111;
  }
  .od-inp:focus { border-color: #f97316; box-shadow: 0 0 0 3px rgba(249,115,22,0.1); }

  .od-date-wrap { position: relative; }
  .od-date-inp {
    width: 100%; border: 1px solid #e5e7eb; border-radius: 10px;
    padding: 11px 44px 11px 14px; font-size: 14px; outline: none;
    font-family: inherit; background: #fff; color: #111;
  }
  .od-date-inp:focus { border-color: #f97316; box-shadow: 0 0 0 3px rgba(249,115,22,0.1); }
  .od-date-icon {
    position: absolute; right: 12px; top: 50%; transform: translateY(-50%);
    color: #9ca3af; display: flex; align-items: center; pointer-events: none;
  }

  .od-sel-wrap { position: relative; }
  .od-sel-btn {
    width: 100%; border: 1px solid #e5e7eb; border-radius: 10px;
    padding: 11px 44px 11px 14px; font-size: 14px;
    font-family: inherit; background: #fff; color: #111;
    cursor: pointer; text-align: left; outline: none;
    display: flex; justify-content: space-between; align-items: center;
  }
  .od-sel-btn:focus { border-color: #f97316; box-shadow: 0 0 0 3px rgba(249,115,22,0.1); }
  .od-sel-chevron { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); color: #9ca3af; pointer-events: none; display: flex; }
  .od-sel-menu {
    position: absolute; left: 0; right: 0; top: calc(100% + 5px);
    background: #fff; border: 1px solid #e5e7eb; border-radius: 12px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.1); z-index: 200; padding: 5px;
  }
  .od-sel-opt {
    display: flex; align-items: center; justify-content: space-between;
    padding: 9px 14px; border-radius: 8px; cursor: pointer;
    font-size: 14px; color: #374151;
  }
  .od-sel-opt:hover { background: #fff7ed; }
  .od-sel-opt.sel  { background: #fff7ed; font-weight: 600; color: #111; }
  .od-sel-check { color: #f97316; display: flex; align-items: center; }

  .od-btn-cancel {
    background: #fff; border: 1px solid #e5e7eb; border-radius: 10px;
    padding: 10px 22px; cursor: pointer; font-weight: 600;
    font-size: 14px; font-family: inherit; color: #374151;
  }
  .od-btn-cancel:hover { background: #f9fafb; }
  .od-btn-save {
    background: #f97316; color: #fff; border: none; border-radius: 10px;
    padding: 10px 22px; cursor: pointer; font-weight: 700;
    font-size: 14px; font-family: inherit;
    display: inline-flex; align-items: center; gap: 8px;
  }
  .od-btn-save:hover { background: #ea6a0a; }
  .od-cls {
    background: none; border: none; cursor: pointer; color: #9ca3af;
    padding: 2px; display: inline-flex; flex-shrink: 0; margin-left: 8px;
  }
  .od-cls:hover { color: #374151; }

  /* ══ RESPONSIVE ══ */
  @media(max-width: 900px) {
    .od-grid { grid-template-columns: 1fr; }
  }
  @media(max-width: 600px) {
    .od-nav   { padding: 12px 16px; }
    .od-body  { padding: 14px; }
    .od-title { font-size: 22px; }
    .od-header { flex-wrap: wrap; gap: 8px; }
    .od-card-hdr { padding: 14px 16px; }
    .od-card-body { padding: 6px 16px 14px; }
    .od-item { gap: 12px; padding: 14px 0; }
    .od-item-thumb { width: 50px; height: 50px; font-size: 22px; }
    .od-item-name { font-size: 13px; }
    .od-modal { padding: 20px; }
    .od-modal-title { font-size: 19px; }
    .od-modal-foot { flex-direction: column; }
    .od-modal-foot .od-btn-cancel,
    .od-modal-foot .od-btn-save { width: 100%; justify-content: center; }
  }
`;

/* ── SelectField ── */
function SelectField({ label, value, onChange, options }) {
  const normalizedValue = options.find(o => o.toLowerCase() === String(value || "").toLowerCase()) || options[0];
  return (
    <div>
      <label className="od-lbl">{label}</label>
      <div style={{ position: "relative" }}>
        <select
          value={normalizedValue}
          onChange={(e) => onChange(e.target.value)}
          className="od-inp"
          style={{
            cursor: "pointer",
            background: "#fff",
            appearance: "auto",
            WebkitAppearance: "menulist",
            fontWeight: 500,
            color: "#111827",
            paddingRight: "14px",
          }}
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/* ── DeliveryBadge ── */
function DeliveryBadge({ status }) {
  const norm = String(status || "Pending").toLowerCase();
  const cls = {
    shipped: "od-del-badge od-badge-shipped",
    delivered: "od-del-badge od-badge-delivered",
    processing: "od-del-badge od-badge-processing",
    pending: "od-del-badge od-badge-pending",
    cancelled: "od-del-badge od-badge-cancelled",
    returned: "od-del-badge od-badge-cancelled",
    replaced: "od-del-badge od-badge-processing",
    refunded: "od-del-badge od-badge-cancelled",
  };
  return <span className={cls[norm] || "od-del-badge"}>{status || "Pending"}</span>;
}

/* ── UpdateDeliveryModal ── */
function UpdateDeliveryModal({ order, onClose, onSave }) {
  const initialStatus = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled", "Returned", "Replaced", "Refunded"].find(
    s => s.toLowerCase() === String(order.tracking?.status || order.delivery || order.orderStatus || "").toLowerCase()
  ) || "Pending";

  const initialCarrier = ["FedEx", "UPS", "DHL", "USPS", "Aramex", "Other"].find(
    c => c.toLowerCase() === String(order.tracking?.carrier || order.carrier || "").toLowerCase()
  ) || "FedEx";

  const [form, setForm] = useState({
    status: initialStatus,
    carrier: initialCarrier,
    trackingNo: order.tracking?.trackingNo || order.trackingNumber || "",
    estimatedDelivery: order.tracking?.estimatedDelivery || (order.estimatedDelivery ? new Date(order.estimatedDelivery).toISOString().slice(0, 10) : ""),
  });
  const [saving, setSaving] = useState(false);
  const s = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (_) {
      // keep open on error
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="od-overlay" onClick={onClose}>
      <div className="od-modal" onClick={e => e.stopPropagation()}>
        <div className="od-modal-hdr">
          <div>
            <div className="od-modal-title">Update Delivery Information</div>
            <div style={{ fontSize: 13, color: "#9ca3af", marginTop: 6 }}>
              Update delivery status and tracking details for this order
            </div>
          </div>
          <button className="od-cls" onClick={onClose}><X size={20} /></button>
        </div>
        <hr className="od-modal-div" />
        <div className="od-modal-body">
          <SelectField
            label="Delivery Status *"
            value={form.status}
            onChange={v => s("status", v)}
            options={["Pending", "Processing", "Shipped", "Delivered", "Cancelled", "Returned", "Replaced", "Refunded"]}
          />
          <SelectField
            label="Carrier"
            value={form.carrier}
            onChange={v => s("carrier", v)}
            options={["FedEx", "UPS", "DHL", "USPS", "Aramex", "Other"]}
          />
          <div>
            <label className="od-lbl">Tracking Number</label>
            <input
              value={form.trackingNo}
              onChange={e => s("trackingNo", e.target.value)}
              placeholder="e.g. FDX1234567890"
              className="od-inp"
            />
          </div>
          <div>
            <label className="od-lbl">Estimated Delivery Date (Calendar)</label>
            <input
              type="date"
              value={form.estimatedDelivery ? String(form.estimatedDelivery).slice(0, 10) : ""}
              onChange={e => s("estimatedDelivery", e.target.value)}
              className="od-inp"
            />
          </div>
        </div>
        <div className="od-modal-foot">
          <button className="od-btn-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="od-btn-save" onClick={handleSubmit} disabled={saving}>
            <Check size={15} /> {saving ? "Updating..." : "Update Delivery"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Official NAASHYOL TAX INVOICE Component (Guaranteed Single Page 10×15 cm) ── */
function ThermalReceiptCard({
  order,
  subtotal,
  couponDiscount,
  productReferralDiscount,
  shippingCharge,
  codFee,
  referralDiscount,
  pointsUsed,
  taxRate,
  tax,
  total,
}) {
  const inv = normalizeAdminOrderForInvoice(order, {
    subtotal,
    couponDiscount,
    productReferralDiscount,
    shippingCharge,
    codFee,
    referralDiscount,
    pointsUsed,
    taxRate,
    tax,
    total,
  });

  const layout = getInvoiceCompactLayout(inv);
  const isDense = layout.tier === "dense" || layout.tier === "ultra";
  const isUltra = layout.tier === "ultra";

  const sheetRef = useRef(null);
  const [previewScale, setPreviewScale] = useState(1);

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.transform = "none";
    const maxH = 543; // 567px (15cm) minus 24px vertical padding
    const naturalH = el.scrollHeight;
    if (naturalH > maxH) {
      setPreviewScale(Math.max(0.35, maxH / naturalH));
    } else {
      setPreviewScale(1);
    }
  }, [inv.invoiceNumber, inv.items.length, inv.grandTotal, layout.tier]);

  const handlePrintOrPDF = () => {
    printTaxInvoice(inv);
  };

  return (
    <div className="od-card" style={{ marginTop: 20 }}>
      <div className="od-card-hdr">
        <div className="od-card-hdr-left">
          <FileText size={17} color="#6b7280" />
          <span className="od-card-hdr-title">Tax Invoice ({inv.invoiceNumber} · 10×15 cm · 1 Page)</span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={handlePrintOrPDF}
            className="od-edit-btn"
            style={{ background: "#f97316", color: "#fff", borderColor: "#f97316", fontWeight: 600 }}
          >
            <Printer size={13} /> Print Invoice (1 Page)
          </button>
          <button
            type="button"
            onClick={handlePrintOrPDF}
            className="od-edit-btn"
            style={{ fontWeight: 600 }}
          >
            <Download size={13} /> Save / Download PDF
          </button>
        </div>
      </div>

      <div className="od-card-body" style={{ display: "flex", justifyContent: "center", background: "#f8fafc", padding: "20px 16px" }}>
        {/* Fixed Single-Page 10 cm × 15 cm Viewport (378px × 567px) */}
        <div
          id="thermal-slip-view"
          style={{
            width: "100%",
            maxWidth: "378px",
            height: "567px",
            overflow: "hidden",
            background: "#ffffff",
            border: "1px solid #e5e7eb",
            borderRadius: "8px",
            padding: "12px 13px",
            boxShadow: "0 4px 16px rgba(0,0,0,0.06)",
            fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
            fontSize: isUltra ? "8.5px" : isDense ? "9px" : "9.8px",
            color: "#111827",
            lineHeight: isUltra ? 1.2 : 1.32,
          }}
        >
          <div
            ref={sheetRef}
            style={{
              width: "100%",
              minHeight: previewScale < 1 ? "auto" : "543px",
              display: "flex",
              flexDirection: "column",
              transform: previewScale < 1 ? `scale(${previewScale})` : "none",
              transformOrigin: "top center",
            }}
          >
            {/* Compact Side-by-Side Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div>
                <img
                  src={COMPANY_INFO.logoPath}
                  alt={COMPANY_INFO.brand}
                  style={{ height: isUltra ? 18 : isDense ? 20 : 24, width: "auto", maxWidth: 128, objectFit: "contain", display: "block" }}
                />
                <div style={{ fontSize: isUltra ? 9 : 10, fontWeight: 800, letterSpacing: "0.05em", color: "#111827", marginTop: 3 }}>
                  {COMPANY_INFO.documentTitle}
                </div>
              </div>
              <div style={{ textAlign: "right", fontSize: isUltra ? 8 : 8.8, color: "#374151", lineHeight: 1.32 }}>
                <div style={{ fontWeight: 700, color: "#111827", fontSize: isUltra ? 8.5 : 9.3 }}>{COMPANY_INFO.legalName}</div>
                <div>{COMPANY_INFO.location}</div>
                <div>TRN: {COMPANY_INFO.trn}</div>
              </div>
            </div>

            <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: isUltra ? "5px 0" : "7px 0" }} />

            {/* Compact 2-Column Metadata Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "0.92fr 1.08fr", gap: "5px 10px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: isUltra ? 3 : 4 }}>
                <div>
                  <div style={{ fontSize: 7.5, fontWeight: 700, letterSpacing: "0.04em", color: "#6b7280", textTransform: "uppercase" }}>
                    INVOICE NUMBER
                  </div>
                  <div style={{ fontSize: isUltra ? 9 : 9.8, fontWeight: 600, color: "#111827", wordBreak: "break-word" }}>
                    {inv.invoiceNumber}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 7.5, fontWeight: 700, letterSpacing: "0.04em", color: "#6b7280", textTransform: "uppercase" }}>
                    ORDER NUMBER
                  </div>
                  <div style={{ fontSize: isUltra ? 9 : 9.8, fontWeight: 600, color: "#111827" }}>
                    {inv.orderNumber}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 7.5, fontWeight: 700, letterSpacing: "0.04em", color: "#6b7280", textTransform: "uppercase" }}>
                    INVOICE DATE
                  </div>
                  <div style={{ fontSize: isUltra ? 9 : 9.8, fontWeight: 600, color: "#111827" }}>
                    {inv.invoiceDate}
                  </div>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 7.5, fontWeight: 700, letterSpacing: "0.04em", color: "#6b7280", textTransform: "uppercase" }}>
                  BILL TO
                </div>
                <div style={{ fontSize: isUltra ? 9 : 9.8, fontWeight: 600, color: "#111827" }}>
                  {layout.billToName}
                </div>
                {layout.billToAddress && (
                  <div style={{ fontSize: 8.3, color: "#4b5563", marginTop: 1, lineHeight: 1.25 }}>
                    {layout.billToAddress}
                  </div>
                )}
                {layout.billToPhone && (
                  <div style={{ fontSize: 8.3, color: "#4b5563", marginTop: 1 }}>{layout.billToPhone}</div>
                )}
                {layout.billToEmail && (
                  <div style={{ fontSize: 8.3, color: "#4b5563", marginTop: 1, wordBreak: "break-all" }}>{layout.billToEmail}</div>
                )}
              </div>
            </div>

            <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: isUltra ? "5px 0" : "7px 0" }} />

            {/* Items Table (Product Name Always Kept) */}
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", fontSize: isUltra ? 8.5 : 9.3, fontWeight: 700, color: "#111827", paddingBottom: 4, borderBottom: "1px solid #e5e7eb" }}>
                    Description
                  </th>
                  <th style={{ textAlign: "center", fontSize: isUltra ? 8.5 : 9.3, fontWeight: 700, color: "#111827", paddingBottom: 4, borderBottom: "1px solid #e5e7eb", width: 32 }}>
                    Qty
                  </th>
                  <th style={{ textAlign: "right", fontSize: isUltra ? 8.5 : 9.3, fontWeight: 700, color: "#111827", paddingBottom: 4, borderBottom: "1px solid #e5e7eb", width: 78, whiteSpace: "nowrap" }}>
                    Amount (AED)
                  </th>
                </tr>
              </thead>
              <tbody>
                {layout.items.map((it, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: isUltra ? "2.5px 6px 2.5px 0" : isDense ? "3.5px 6px 3.5px 0" : "5px 6px 5px 0", verticalAlign: "top", borderBottom: idx < layout.items.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                      <div
                        style={{
                          fontWeight: 600,
                          color: "#111827",
                          ...(isDense
                            ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "215px" }
                            : {}),
                        }}
                      >
                        {it.displayName}
                      </div>
                      {it.displayMeta && (
                        <div style={{ fontSize: 8, color: "#6b7280", marginTop: 1 }}>{it.displayMeta}</div>
                      )}
                    </td>
                    <td style={{ padding: isUltra ? "2.5px 0" : isDense ? "3.5px 0" : "5px 0", textAlign: "center", verticalAlign: "top", borderBottom: idx < layout.items.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                      {it.qty}
                    </td>
                    <td style={{ padding: isUltra ? "2.5px 0" : isDense ? "3.5px 0" : "5px 0", textAlign: "right", verticalAlign: "top", whiteSpace: "nowrap", borderBottom: idx < layout.items.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                      {formatMoney(it.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: isUltra ? "5px 0" : "7px 0" }} />

            {/* Compact Financial Summary */}
            <div style={{ display: "flex", flexDirection: "column", gap: isUltra ? 1.5 : 2.5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Subtotal</span>
                <span>{formatMoney(inv.subtotal)}</span>
              </div>
              {layout.showDiscountRow && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Discount</span>
                  <span>{inv.discount > 0 ? `-${formatMoney(inv.discount)}` : "0.00"}</span>
                </div>
              )}
              {layout.discountDetailsText && (
                <div style={{ fontSize: 8, color: "#6b7280", marginTop: -1 }}>
                  {layout.discountDetailsText}
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Shipping fee</span>
                <span>{formatMoney(inv.shippingFee)}</span>
              </div>
              {layout.showCodRow && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>COD fee</span>
                  <span>{formatMoney(inv.codFee)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Taxable amount</span>
                <span>{formatMoney(inv.taxableAmount)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>VAT{inv.vatRate > 0 ? ` (${inv.vatRate}%)` : ""}</span>
                <span>{formatMoney(inv.vatAmount)}</span>
              </div>
            </div>

            <hr style={{ border: "none", borderTop: "1.5px solid #111827", margin: isUltra ? "5px 0" : "7px 0" }} />

            {/* Grand Total + Inline Paid/Due */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
              <span style={{ fontSize: isUltra ? 9.5 : 10.8, fontWeight: 800, letterSpacing: "0.02em", color: "#111827" }}>
                GRAND TOTAL
              </span>
              <span style={{ fontSize: isUltra ? 12.5 : 14.5, fontWeight: 800, color: "#000000" }}>
                AED {formatMoney(inv.grandTotal)}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: isUltra ? 8.3 : 9.3, color: "#374151" }}>
              <span>Paid: <strong>AED {formatMoney(inv.amountPaid)}</strong></span>
              <span>Due: <strong style={{ color: "#111827" }}>AED {formatMoney(inv.amountDue)}</strong></span>
            </div>

            <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: isUltra ? "5px 0" : "7px 0" }} />

            {/* Compact Footer */}
            <div style={{ textAlign: "center", fontSize: isUltra ? 8 : 8.8, color: "#4b5563", lineHeight: 1.38, marginTop: "auto" }}>
              <div>Payment: {inv.paymentMethodLabel}</div>
              {layout.footerMetaText && (
                <div style={{ fontSize: 7.8, color: "#6b7280", marginTop: 1 }}>
                  {layout.footerMetaText}
                </div>
              )}
              <div style={{ marginTop: 1 }}>{COMPANY_INFO.footerNotice}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════
   ORDER DETAIL PAGE
══════════════════════════════════════ */
export default function OrderDetail({ order: orderProp, onBack, onUpdateOrder }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const emptyOrder = {
    id: id || "N/A",
    customer: "N/A",
    email: "N/A",
    date: "N/A",
    delivery: "pending",
    amount: 0,
    tax: 0,
    products: [],
    tracking: {
      status: "Pending",
      carrier: "",
      trackingNo: "",
      estimatedDelivery: "",
    },
  };

  const [order, setOrder] = useState(orderProp || emptyOrder);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (id && !orderProp) {
      ordersAPI.getById(id).then((res) => {
        const shortCode = (res._id || id || "").slice(-6).toUpperCase();
        const ordNum = res.orderNumber || `ORD-${shortCode}`;
        const invNum = res.invoiceNumber || `INV-${shortCode}`;
        setOrder({
          id: ordNum,
          orderNumber: ordNum,
          invoiceNumber: invNum,
          customer: res.user?.name || res.address?.fullName || "N/A",
          email: res.user?.email || "N/A",
          phone: res.address?.phone || res.user?.phone || "",
          address: res.address || {},
          createdAt: res.createdAt,
          date: res.createdAt ? new Date(res.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "N/A",
          delivery: (res.orderStatus || "pending").toLowerCase(),
          amount: res.totalAmount || 0,
          deliveryCharge: res.deliveryCharge || 0,
          shippingCharge: res.shippingCharge !== undefined ? res.shippingCharge : (res.paymentMethod === "cod" ? 0 : res.deliveryCharge || 0),
          actualShippingCharge: Number(res.actualShippingCharge ?? res.shippingCharge ?? 0),
          shippingCustomerPercentage:
            res.shippingCustomerPercentage !== undefined && res.shippingCustomerPercentage !== null
              ? Number(res.shippingCustomerPercentage)
              : 100,
          shippingSubsidyAmount: Number(res.shippingSubsidyAmount || 0),
          codFee: res.codFee !== undefined ? res.codFee : (res.paymentMethod === "cod" ? res.deliveryCharge || 0 : 0),
          discountAmount: res.discountAmount || 0,
          couponDiscount: res.couponDiscount,
          productReferralDiscount: res.productReferralDiscount,
          referralDiscount: res.referralDiscount || 0,
          pointsUsed: res.pointsUsed || 0,
          couponCode: res.couponCode || "",
          paymentMethod: res.paymentMethod || "card",
          payment: res.paymentStatus || "pending",
          paymentId: res.paymentId || "",
          taxRate: res.taxRate || 0,
          tax: res.taxAmount || 0,
          products: (res.items || []).map((item) => ({
            name: item.title || item.productId?.title || "N/A",
            sku: item.sku || item.productId?.sku || "",
            qty: item.quantity || 1,
            price: item.price || 0,
            img: item.image || item.productId?.images?.[0] || item.productId?.image || "📦",
            attributes: item.attributes || [],
          })),
          tracking: {
            status: res.orderStatus || "Pending",
            carrier: res.carrier || "N/A",
            trackingNo: res.trackingNumber || "N/A",
            estimatedDelivery: res.estimatedDelivery ? new Date(res.estimatedDelivery).toLocaleDateString() : "N/A"
          }
        });
      }).catch(() => { });
    }
  }, [id, orderProp]);

  const handleSave = async (data) => {
    const rawId = order._id || orderProp?._id || id;
    try {
      if (onUpdateOrder) {
        await onUpdateOrder(orderProp?.id || order.id || rawId, data);
      } else if (rawId) {
        await ordersAPI.updateStatus(rawId, {
          orderStatus: data.status.toLowerCase(),
          status: data.status.toLowerCase(),
          carrier: data.carrier,
          trackingNo: data.trackingNo,
          trackingNumber: data.trackingNo,
          estimatedDelivery: data.estimatedDelivery,
        });
        toast.success("Delivery status updated successfully!");
      }
      setOrder(prev => ({
        ...prev,
        delivery: data.status.toLowerCase(),
        orderStatus: data.status.toLowerCase(),
        carrier: data.carrier,
        trackingNumber: data.trackingNo,
        tracking: {
          ...prev.tracking,
          status: data.status,
          carrier: data.carrier,
          trackingNo: data.trackingNo,
          estimatedDelivery: data.estimatedDelivery,
        },
      }));
    } catch (err) {
      toast.error("Failed to update status: " + (err.message || "Unknown error"));
      throw err;
    }
  };

  // ── Pricing logic (same as client OrderSuccessPage → formatOrder) ──
  const isCod = (order.paymentMethod || "").toLowerCase() === "cod" || (order.paymentMethod || "").toLowerCase().includes("cash");

  const subtotal = (order.products || []).reduce((sum, p) => sum + (Number(p.price) || 0) * (Number(p.qty) || 1), 0);
  const discountAmount = Number(order.discountAmount ?? 0);
  const hasExplicitDiscountSplit = order.couponDiscount !== undefined || order.productReferralDiscount !== undefined;
  const couponDiscount = hasExplicitDiscountSplit
    ? Number(order.couponDiscount || 0)
    : (order.couponCode ? discountAmount : 0);
  const productReferralDiscount = hasExplicitDiscountSplit
    ? Number(order.productReferralDiscount || 0)
    : (!order.couponCode ? discountAmount : 0);
  const effectiveCouponDiscount = Math.min(discountAmount, subtotal);
  const productSubtotalAfterCoupon = Math.max(0, subtotal - effectiveCouponDiscount);
  const codFee = isCod
    ? Number(order.codFee ?? order.deliveryCharge ?? 0)
    : 0;
  const shippingCharge = Number(order.shippingCharge || 0);
  const actualShippingCharge = Number(order.actualShippingCharge ?? shippingCharge) || 0;
  const shippingCustomerPercentage =
    order.shippingCustomerPercentage !== undefined && order.shippingCustomerPercentage !== null
      ? Number(order.shippingCustomerPercentage)
      : 100;
  const shippingSubsidyAmount =
    order.shippingSubsidyAmount !== undefined && order.shippingSubsidyAmount !== null
      ? Number(order.shippingSubsidyAmount)
      : Math.max(0, Math.round((actualShippingCharge - shippingCharge) * 100) / 100);
  const hasShippingShareSplit = actualShippingCharge > 0 && (shippingCustomerPercentage < 100 || shippingSubsidyAmount > 0.005);
  const taxRate = Number(order.taxRate || 0);
  const tax = Number(order.tax ?? order.taxAmount ?? 0);

  const rawTotal = Number(order.amount ?? order.totalAmount ?? 0);
  const beforeReferral = productSubtotalAfterCoupon + shippingCharge + codFee + tax;
  let referralDiscount = Number(order.referralDiscount ?? 0);
  let pointsUsed = Number(order.pointsUsed ?? 0);

  if (referralDiscount === 0 && rawTotal > 0 && beforeReferral > rawTotal + 0.01) {
    referralDiscount = Math.round((beforeReferral - rawTotal) * 100) / 100;
    pointsUsed = referralDiscount;
  }
  if (pointsUsed === 0 && referralDiscount > 0) {
    pointsUsed = referralDiscount;
  }

  const total = rawTotal > 0 ? rawTotal : Math.max(0, beforeReferral - referralDiscount);

  return (
    <div className="od-page">
      <style>{STYLES}</style>

      {/* ── NAV ── */}
      <div className="od-nav">
        <button className="od-back" onClick={onBack || (() => navigate("/orders"))}>
          <ArrowLeft size={16} /> Back to Orders
        </button>
      </div>

      <div className="od-body">
        {/* ── PAGE HEADER ── */}
        <div className="od-header">
          <div>
            <h1 className="od-title">Order #{order.id}</h1>
            <p className="od-date">Order placed on {order.date}</p>
          </div>
          <span className="bg-blue-500 text-white px-4 py-1 rounded-full text-sm font-semibold capitalize">
            {order.tracking?.status || order.delivery || "Pending"}
          </span>
        </div>

        {/* ── 2-COL GRID ── */}
        <div className="od-grid">

          {/* ── LEFT col ── */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="od-card">
            <div className="od-card-hdr">
              <div className="od-card-hdr-left">
                <Package size={17} color="#6b7280" />
                <span className="od-card-hdr-title">Order Items</span>
              </div>
            </div>
            <div className="od-card-body">
              {(order.products || []).length === 0 ? (
                <div style={{ padding: "20px 0", color: "#9ca3af", fontSize: 14 }}>No items found in this order.</div>
              ) : (
                order.products.map((p, i) => (
                  <div key={i} className="od-item">
                    <div className="od-item-thumb">
                      {p.img && typeof p.img === "string" && (p.img.startsWith("http") || p.img.startsWith("/") || p.img.startsWith("data:")) ? (
                        <img
                          src={p.img}
                          alt={p.name || "Product"}
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                            if (e.currentTarget.parentElement) {
                              e.currentTarget.parentElement.innerText = "📦";
                            }
                          }}
                        />
                      ) : (
                        <span>{p.img || "📦"}</span>
                      )}
                    </div>
                    <div className="od-item-info">
                      <div className="od-item-name">{p.name}</div>
                      <div className="od-item-qty">Quantity: {p.qty}</div>
                      {p.attributes && p.attributes.length > 0 && (
                        <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                          {p.attributes.map((a, idx) => (
                            <span key={idx} style={{ fontSize: '10px', background: '#f3f4f6', padding: '2px 6px', borderRadius: '4px', color: '#4b5563', border: '1px solid #e5e7eb' }}>
                              {a.name}: {a.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="od-item-price">AED {(p.price || 0).toFixed(2)}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* ── LEFT — Thermal Printer Bill (80mm POS) ── */}
          <ThermalReceiptCard
            order={order}
            subtotal={subtotal}
            couponDiscount={couponDiscount}
            productReferralDiscount={productReferralDiscount}
            effectiveCouponDiscount={effectiveCouponDiscount}
            productSubtotalAfterCoupon={productSubtotalAfterCoupon}
            shippingCharge={shippingCharge}
            codFee={codFee}
            referralDiscount={referralDiscount}
            pointsUsed={pointsUsed}
            taxRate={taxRate}
            tax={tax}
            total={total}
          />
        </div>

          {/* ── RIGHT col ── */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            {/* Customer */}
            <div className="od-card">
              <div className="od-card-hdr">
                <div className="od-card-hdr-left">
                  <User size={17} color="#6b7280" />
                  <span className="od-card-hdr-title">Customer</span>
                </div>
              </div>
              <div className="od-card-body">
                <div className="od-cust-name">{order.customer}</div>
                <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>{order.email}</div>
              </div>
            </div>

            {/* Delivery  */}
            <div className="od-card">
              <div className="od-card-hdr">
                <div className="od-card-hdr-left">
                  <Truck size={17} color="#6b7280" />
                  <span className="od-card-hdr-title">Delivery</span>
                </div>
                <button className="od-edit-btn" onClick={() => setShowModal(true)}>
                  <Pencil size={13} /> Edit
                </button>
              </div>
              <div className="od-card-body">
                <div className="od-del-row">
                  <span className="od-del-label">Status</span>
                  <DeliveryBadge status={order.tracking?.status || order.delivery || order.orderStatus || "Pending"} />
                </div>
                <div className="od-del-row">
                  <span className="od-del-label">Carrier</span>
                  <span className="od-del-value">{order.tracking?.carrier || order.carrier || "—"}</span>
                </div>
                <div className="od-del-row">
                  <span className="od-del-label">Tracking Number</span>
                  <span className="od-del-tracking">{order.tracking?.trackingNo || order.trackingNumber || "—"}</span>
                </div>
                <div className="od-del-row">
                  <span className="od-del-label">Estimated Delivery</span>
                  <span className="od-del-value">
                    {(() => {
                      const rawEta =
                        order.tracking?.estimatedDelivery ||
                        order.estimatedDelivery ||
                        order.shipment?.estimatedDeliveryAt ||
                        "";
                      if (!rawEta) return "—";
                      const d = new Date(rawEta);
                      return Number.isNaN(d.getTime())
                        ? String(rawEta)
                        : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                    })()}
                  </span>
                </div>
              </div>
            </div>

            {/* Payment */}
            <div className="od-card">
              <div className="od-card-hdr">
                <div className="od-card-hdr-left">
                  <CreditCard size={17} color="#6b7280" />
                  <span className="od-card-hdr-title">Payment Information</span>
                </div>
              </div>
              <div className="od-card-body">
                <div className="od-pay-row">
                  <span style={{ fontSize: 14, color: "#6b7280" }}>Method:</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "#111", textTransform: "capitalize" }}>
                    {order.paymentMethod?.toLowerCase() === "cod"
                      ? "COD"
                      : order.paymentMethod?.toLowerCase() === "card"
                        ? "Card"
                        : order.paymentMethod}
                    {(order.payment === "paid" || order.paymentStatus === "paid") && (
                      <span style={{ marginLeft: 6, fontSize: 11, background: "#d1fae5", color: "#065f46", padding: "2px 6px", borderRadius: 4, fontWeight: 700 }}>
                        Paid
                      </span>
                    )}
                    {order.payment !== "paid" && order.paymentStatus !== "paid" && (
                      <span style={{ marginLeft: 6, fontSize: 11, background: "#fef3c7", color: "#92400e", padding: "2px 6px", borderRadius: 4, fontWeight: 700 }}>
                        Pending
                      </span>
                    )}
                  </span>
                </div>
                {order.paymentId && (
                  <div className="od-pay-row">
                    <span style={{ fontSize: 14, color: "#6b7280" }}>Payment Reference / ID:</span>
                    <span style={{ fontSize: 13, fontFamily: "monospace", color: "#374151" }}>{order.paymentId}</span>
                  </div>
                )}
                <div className="od-pay-row">
                  <span style={{ fontSize: 14, color: "#6b7280" }}>Product Price (Subtotal):</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "#111" }}>AED {subtotal.toFixed(2)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="od-pay-row" style={{ background: "#f0fdf4", padding: "6px 10px", borderRadius: 8, margin: "4px 0" }}>
                    <span style={{ fontSize: 13, color: "#15803d", fontWeight: 600 }}>
                      Coupon Discount{order.couponCode ? ` (${order.couponCode})` : ""} [Applied to Product Price Only]:
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#15803d" }}>-AED {couponDiscount.toFixed(2)}</span>
                  </div>
                )}
                {productReferralDiscount > 0 && (
                  <div className="od-pay-row" style={{ background: "#f0fdf4", padding: "6px 10px", borderRadius: 8, margin: "4px 0" }}>
                    <span style={{ fontSize: 13, color: "#15803d", fontWeight: 600 }}>
                      🎁 Product Referral Discount [Applied to Product Price Only]:
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#15803d" }}>-AED {productReferralDiscount.toFixed(2)}</span>
                  </div>
                )}
                {effectiveCouponDiscount > 0 && (
                  <div className="od-pay-row" style={{ borderBottom: "1px dashed #e5e7eb", paddingBottom: 6, marginBottom: 4 }}>
                    <span style={{ fontSize: 13, color: "#4b5563", fontWeight: 600 }}>Net Product Amount:</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#111" }}>AED {productSubtotalAfterCoupon.toFixed(2)}</span>
                  </div>
                )}
                {hasShippingShareSplit ? (
                  <>
                    <div className="od-pay-row">
                      <span style={{ fontSize: 14, color: "#6b7280" }}>Actual Shipping Charge (Full Carrier Rate):</span>
                      <span style={{ fontSize: 14, fontWeight: 700, color: "#111" }}>AED {actualShippingCharge.toFixed(2)}</span>
                    </div>
                    <div className="od-pay-row">
                      <span style={{ fontSize: 14, color: "#6b7280" }}>
                        Customer Paid Shipping ({shippingCustomerPercentage}%):
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#111" }}>+AED {shippingCharge.toFixed(2)}</span>
                    </div>
                    <div
                      style={{
                        background: "#fff7ed",
                        border: "1px solid #fed7aa",
                        borderRadius: 8,
                        padding: "8px 10px",
                        margin: "6px 0 8px",
                        fontSize: 12,
                        color: "#9a3412",
                        lineHeight: 1.45,
                      }}
                    >
                      <strong>Shipping Share Note:</strong> Actual shipping cost is{" "}
                      <strong>AED {actualShippingCharge.toFixed(2)}</strong>. Customer paid{" "}
                      <strong>{shippingCustomerPercentage}%</strong> (<strong>AED {shippingCharge.toFixed(2)}</strong>);
                      store absorbs <strong>AED {shippingSubsidyAmount.toFixed(2)}</strong> (
                      {Math.round((100 - shippingCustomerPercentage) * 100) / 100}%). Order total reflects the
                      customer-paid amount.
                    </div>
                  </>
                ) : shippingCharge > 0 ? (
                  <div className="od-pay-row">
                    <span style={{ fontSize: 14, color: "#6b7280" }}>Shipping Charge:</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#111" }}>+AED {shippingCharge.toFixed(2)}</span>
                  </div>
                ) : null}
                {codFee > 0 && (
                  <div className="od-pay-row">
                    <span style={{ fontSize: 14, color: "#6b7280" }}>COD Fee:</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#111" }}>+AED {codFee.toFixed(2)}</span>
                  </div>
                )}
                {(referralDiscount > 0 || pointsUsed > 0) && (
                  <div className="od-pay-row">
                    <span style={{ fontSize: 14, color: "#ea580c", fontWeight: 600 }}>
                      🎁 Referral Points Used ({pointsUsed || referralDiscount} Pts):
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#ea580c" }}>-AED {(referralDiscount || pointsUsed).toFixed(2)}</span>
                  </div>
                )}
                {tax > 0 && (
                  <div className="od-pay-row">
                    <span style={{ fontSize: 14, color: "#6b7280" }}>Tax{taxRate ? ` (VAT ${taxRate}%)` : ""}:</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#111" }}>AED {tax.toFixed(2)}</span>
                  </div>
                )}
                <div className="od-pay-total">
                  <span style={{ fontSize: 15, fontWeight: 700, color: "#111" }}>Total Amount:</span>
                  <span style={{ fontSize: 18, fontWeight: 800, color: "#f97316" }}>AED {total.toFixed(2)}</span>
                </div>
              </div>
            </div>

          </div>{/* end right col */}
        </div>{/* end grid */}
      </div>{/* end body */}

      {/* ── MODAL ── */}
      {showModal && (
        <UpdateDeliveryModal
          order={order}
          onClose={() => setShowModal(false)}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
