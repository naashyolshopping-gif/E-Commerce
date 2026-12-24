import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Eye, Pencil, Navigation, RotateCcw, Download, Search, X, Check, ChevronDown, Calendar, Filter
} from "lucide-react";
import OrderDetail from "./OrderDetail";
import { ordersAPI, returnsAPI } from "../services/api";
import { downloadCSV } from "../utils/exportCSV";
import { useRealtimeOrders } from "../context/SocketContext";


/* ═══════════════════════════════════════════
   DATA
═══════════════════════════════════════════ */


/* ═══════════════════════════════════════════
   CSS
═══════════════════════════════════════════ */
const STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  .op { font-family: 'Segoe UI', system-ui, sans-serif; background: #f5f5f5; min-height: 100vh; padding: 32px 40px; }
  .op-hdr { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; }
  .op-hdr h1 { font-size: 34px; font-weight: 700; color: #111; letter-spacing: -0.5px; }
  .op-hdr p { margin-top: 5px; font-size: 14px; color: #6b7280; }
  .op-export { display: inline-flex; align-items: center; gap: 7px; border: 1px solid #e5e7eb; background: #fff; border-radius: 10px; padding: 9px 18px; font-size: 14px; font-weight: 500; cursor: pointer; font-family: inherit; color: #374151; }
  .op-export:hover { background: #f9fafb; }
  .op-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 20px; }
  .op-stat { background: #fff; border-radius: 14px; border: 1px solid #e5e7eb; padding: 22px 24px; }
  .op-card { background: #fff; border-radius: 16px; border: 1px solid #e5e7eb; }
  .op-card-top { display: flex; justify-content: space-between; align-items: center; padding: 18px 24px; border-bottom: 1px solid #f3f4f6; flex-wrap: wrap; gap: 12px; }
  .op-filters { display: flex; gap: 10px; flex-wrap: wrap; }
  .op-srch-wrap { position: relative; }
  .op-srch-icon { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: #9ca3af; display: flex; align-items: center; pointer-events: none; }
  .op-srch { border: 1px solid #e5e7eb; border-radius: 10px; padding: 9px 14px 9px 35px; font-size: 14px; outline: none; font-family: inherit; width: 210px; background: #fff; }
  .op-srch:focus { border-color: #f97316; box-shadow: 0 0 0 3px rgba(249,115,22,0.1); }
  .op-tbl-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
  .op-tbl { width: 100%; border-collapse: collapse; min-width: 720px; }
  .op-th { text-align: left; padding: 12px 20px; font-size: 12px; color: #9ca3af; font-weight: 600; border-bottom: 1px solid #f3f4f6; white-space: nowrap; }
  .op-td { padding: 16px 20px; font-size: 13px; border-bottom: 1px solid #f9fafb; }
  .op-tr:last-child .op-td { border-bottom: none; }
  .op-tr { cursor: pointer; }
  .op-tr:hover .op-td { background: #fafafa; }
  .op-id-wrap { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .op-id { font-size: 12px; color: #6b7280; white-space: nowrap; }
  .op-ref { display: inline-flex; align-items: center; gap: 4px; background: #f97316; color: #fff; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 20px; white-space: nowrap; }
  .op-ref-cancelled { display: inline-flex; align-items: center; gap: 4px; background: #e5e7eb; color: #6b7280; font-size: 10px; font-weight: 600; padding: 3px 8px; border-radius: 20px; white-space: nowrap; text-decoration: line-through; }
  .op-acts { display: flex; align-items: center; gap: 2px; }
  .op-act { background: none; border: none; cursor: pointer; padding: 6px; border-radius: 6px; display: inline-flex; align-items: center; color: #9ca3af; transition: all 0.15s; }
  .op-act:hover { background: #f3f4f6; }
  .op-act.v:hover { color: #3b82f6; }
  .op-act.e:hover { color: #f97316; }
  .op-act.a:hover { color: #10b981; }
  .op-act.r:hover { color: #ef4444; }
  .bdg { display: inline-flex; align-items: center; padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: 700; white-space: nowrap; }
  .bdg-paid { background: #10b981; color: #fff; }
  .bdg-pending { background: #f97316; color: #fff; }
  .bdg-failed { background: #ef4444; color: #fff; }
  .bdg-delivered { background: #10b981; color: #fff; }
  .bdg-shipped { background: #3b82f6; color: #fff; }
  .bdg-processing { background: #f97316; color: #fff; }
  .bdg-cancelled { background: #6b7280; color: #fff; }
  .bdg-active { background: #f97316; color: #fff; }
  .bdg-returned { background: #8b5cf6; color: #fff; }
  .bdg-replaced { background: #0ea5e9; color: #fff; }
  .bdg-refund { background: #ec4899; color: #fff; }
  .op-mob { display: none; }
  .op-mob-card { background: #fff; border-radius: 14px; padding: 16px; margin-bottom: 12px; border: 1px solid #e5e7eb; cursor: pointer; }
  .op-mob-card:hover { background: #fafafa; }
  .op-mob-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
  .op-mob-badges { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
  .op-mob-acts { display: flex; gap: 6px; justify-content: flex-end; }
  .op-ov { position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px; }
  .op-modal { background: #fff; border-radius: 20px; padding: 28px; width: 100%; max-width: 460px; box-shadow: 0 24px 60px rgba(0,0,0,0.18); max-height: 90vh; overflow-y: auto; }
  .op-mhdr { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px; }
  .op-mdiv { border: none; border-top: 1px solid #f0f0f0; margin: 16px 0; }
  .op-mbody { display: flex; flex-direction: column; gap: 14px; }
  .op-mfoot { display: flex; justify-content: flex-end; gap: 10px; margin-top: 22px; }
  .op-lbl { display: block; margin-bottom: 5px; font-size: 13px; font-weight: 600; color: #374151; }
  .op-inp { width: 100%; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px 14px; font-size: 14px; outline: none; font-family: inherit; background: #fff; }
  .op-inp:focus { border-color: #f97316; box-shadow: 0 0 0 3px rgba(249,115,22,0.1); }
  .op-inp-hi { border-color: #f97316 !important; }
  .op-ta { resize: none; }
  .op-sel { width: 100%; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px 14px; font-size: 14px; outline: none; font-family: inherit; background: #fff; cursor: pointer; }
  .op-sel:focus { border-color: #f97316; box-shadow: 0 0 0 3px rgba(249,115,22,0.1); }
  .op-btn-cancel { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 9px 22px; cursor: pointer; font-weight: 600; font-size: 14px; font-family: inherit; }
  .op-btn-cancel:hover { background: #f9fafb; }
  .op-btn-ok { background: #f97316; color: #fff; border: none; border-radius: 10px; padding: 9px 22px; cursor: pointer; font-weight: 700; font-size: 14px; font-family: inherit; }
  .op-btn-ok:hover { background: #ea6a0a; }
  .op-cls { background: none; border: none; cursor: pointer; color: #9ca3af; padding: 2px; line-height: 1; flex-shrink: 0; margin-left: 8px; display: inline-flex; }
  .op-cls:hover { color: #374151; }
  .op-dd { position: relative; }
  .op-dd-btn { display: inline-flex; align-items: center; gap: 8px; border: 1px solid #e5e7eb; border-radius: 10px; padding: 9px 14px; font-size: 14px; font-weight: 500; cursor: pointer; font-family: inherit; background: #fff; color: #374151; white-space: nowrap; min-width: 130px; justify-content: space-between; }
  .op-dd-btn:hover { background: #f9fafb; }
  .op-dd-menu { position: absolute; right: 0; top: calc(100% + 6px); background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.12); z-index: 50; min-width: 160px; padding: 6px; max-height: 260px; overflow-y: auto; }
  .op-dd-item { display: flex; align-items: center; justify-content: space-between; padding: 9px 14px; font-size: 14px; border-radius: 8px; cursor: pointer; color: #374151; }
  .op-dd-item:hover { background: #fff7ed; }
  .op-dd-item.selected { background: #fff7ed; font-weight: 600; color: #111; }
  .op-dd-check { color: #f97316; display: flex; align-items: center; }
  @media(max-width: 1100px) { .op-stats { grid-template-columns: 1fr 1fr; } }
  @media(max-width: 767px) {
    .op { padding: 14px; }
    .op-hdr { flex-direction: column; gap: 12px; align-items: stretch; }
    .op-hdr h1 { font-size: 26px; }
    .op-export { width: 100%; justify-content: center; }
    .op-stats { grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .op-stat { padding: 14px 16px; }
    .op-card-top { flex-direction: column; align-items: stretch; }
    .op-filters { flex-direction: column; }
    .op-srch { width: 100% !important; }
    .op-dd { width: 100%; }
    .op-dd-btn { width: 100%; }
    .op-dd-menu { left: 0; right: 0; min-width: unset; }
    .op-desk { display: none; }
    .op-mob { display: block; padding: 12px; }
    .op-modal { padding: 18px; }
    .op-mfoot { flex-direction: column; }
    .op-mfoot .op-btn-cancel,
    .op-mfoot .op-btn-ok { width: 100%; text-align: center; }
  }
  @media(max-width: 480px) { .op-stats { grid-template-columns: 1fr; } }
`;

/* helpers */
function Badge({ status }) {
  const s = (status || "").toLowerCase();
  const cls = {
    paid: "bdg bdg-paid",
    pending: "bdg bdg-pending",
    failed: "bdg bdg-failed",
    delivered: "bdg bdg-delivered",
    shipped: "bdg bdg-shipped",
    processing: "bdg bdg-processing",
    confirmed: "bdg bdg-processing",
    cancelled: "bdg bdg-cancelled",
    active: "bdg bdg-active",
    returned: "bdg bdg-returned",
    return_requested: "bdg bdg-returned",
    replaced: "bdg bdg-replaced",
    exchange: "bdg bdg-replaced",
    refund: "bdg bdg-refund",
    refunded: "bdg bdg-refund",
  };
  return <span className={cls[s] || "bdg"}>{status}</span>;
}
function F({ label, children }) {
  return <div><label className="op-lbl">{label}</label>{children}</div>;
}

/* ─── MODAL 1 — Assign to Delivery ─── */
function AssignDeliveryModal({ order, onClose, onSave }) {
  const matchedStatus = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled", "Returned", "Replaced", "Refunded"].find(
    v => v.toLowerCase() === String(order.tracking?.status || order.delivery || "").toLowerCase()
  ) || "Pending";

  const [form, setForm] = useState({
    status: matchedStatus,
    trackingNo: order.tracking?.trackingNo || "",
    carrier: order.tracking?.carrier || "",
    estimatedDelivery: order.tracking?.estimatedDelivery
      ? String(order.tracking.estimatedDelivery).slice(0, 10)
      : order.estimatedDelivery
      ? String(order.estimatedDelivery).slice(0, 10)
      : "",
    location: order.tracking?.location || "",
    notes: order.tracking?.notes || "",
  });
  const s = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="op-ov" onClick={onClose}>
      <div className="op-modal" onClick={e => e.stopPropagation()}>
        <div className="op-mhdr">
          <div>
            <div style={{ fontSize: 19, fontWeight: 800, color: "#111" }}>Assign Order to Delivery</div>
            <div style={{ fontSize: 13, color: "#9ca3af", marginTop: 5 }}>Assign the order to the delivery section with tracking details.</div>
          </div>
          <button className="op-cls" onClick={onClose}><X size={20} /></button>
        </div>
        <hr className="op-mdiv" />
        <div className="op-mbody">
          <F label="Delivery Status">
            <select value={form.status} onChange={e => s("status", e.target.value)} className="op-sel">
              {["Pending", "Processing", "Shipped", "Delivered", "Cancelled", "Returned", "Replaced", "Refunded"].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </F>
          <F label="Tracking Number">
            <input value={form.trackingNo} onChange={e => s("trackingNo", e.target.value)} placeholder="FDX1234567890" className="op-inp" />
          </F>
          <F label="Delivery Partner / Carrier">
            <input value={form.carrier} onChange={e => s("carrier", e.target.value)} placeholder="FedEx / DHL / Aramex" className="op-inp" />
          </F>
          <F label="Estimated Delivery Date (Calendar)">
            <input type="date" value={form.estimatedDelivery} onChange={e => s("estimatedDelivery", e.target.value)} className="op-inp" />
          </F>
          <F label="Current Location">
            <input value={form.location} onChange={e => s("location", e.target.value)} placeholder="Dubai Hub Warehouse" className="op-inp" />
          </F>
          <F label="Delivery Notes">
            <textarea value={form.notes} onChange={e => s("notes", e.target.value)} rows={3} className="op-inp op-ta" placeholder="Delivery instructions or notes..." />
          </F>
        </div>
        <div className="op-mfoot">
          <button className="op-btn-cancel" onClick={onClose}>Cancel</button>
          <button className="op-btn-ok" onClick={() => { onSave(form); onClose(); }}>Assign Delivery</button>
        </div>
      </div>
    </div>
  );
}

/* ─── MODAL 2 — Force Return / Refund & Exchange ─── */
function ForceReturnRefundModal({ order, onClose, onSuccess }) {
  const today = new Date().toISOString().slice(0, 10);
  const productsList = order.products || [];
  const [selectedProductIndex, setSelectedProductIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    reason: "",
    type: "Return",
    amount: (order.amount || 0).toFixed(2),
    notes: "",
    requestDate: today,
  });

  const s = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    if (!form.reason.trim()) {
      toast.error("Please provide a reason for force return / refund");
      return;
    }
    setSubmitting(true);
    try {
      const chosenProd = productsList[selectedProductIndex] || productsList[0];
      const prodName = typeof chosenProd === "string" ? chosenProd : chosenProd?.name || "Product";
      const prodImage = typeof chosenProd === "string" ? "" : chosenProd?.img || "";
      const prodId = chosenProd?.productId || order._id;

      await returnsAPI.create({
        orderId: order._id,
        items: [
          {
            productId: prodId,
            quantity: chosenProd?.qty || 1,
            reason: form.reason,
            condition: "used",
          },
        ],
        reason: form.reason,
        type: form.type === "Exchange" ? "Force Exchange" : "Force Return / Refund",
        isForce: true,
        tag: "Force Return / Refund",
        requestDate: form.requestDate,
        amount: Number(form.amount) || order.amount,
        adminNotes: form.notes || `Force action [${form.type}] initiated by administrator for ${prodName}`,
        productName: prodName,
        productImage: prodImage,
      });

      toast.success(`Order transferred to Returns & Refunds tagged as 'Force Return / Refund'`);
      onSuccess?.();
      onClose();
    } catch (err) {
      console.error("Force return error:", err);
      toast.error(err.message || "Failed to process force return");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="op-ov" onClick={onClose}>
      <div className="op-modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
        <div className="op-mhdr">
          <div>
            <div style={{ fontSize: 19, fontWeight: 800, color: "#111" }}>Force Return, Refund & Exchange</div>
            <div style={{ fontSize: 13, color: "#9ca3af", marginTop: 5 }}>
              Transfers order to Return & Refund tagged as <b>"Force Return / Refund"</b>. Exchange is enabled via force return.
            </div>
          </div>
          <button className="op-cls" onClick={onClose}><X size={20} /></button>
        </div>
        <hr className="op-mdiv" />
        <div className="op-mbody">
          {/* Product Visibility Section */}
          <div style={{ marginBottom: 16 }}>
            <label className="op-lbl">Select Product to Return</label>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 180, overflowY: "auto", border: "1px solid #e5e7eb", borderRadius: 12, padding: 8, background: "#f9fafb" }}>
              {productsList.length === 0 ? (
                <div style={{ fontSize: 13, color: "#6b7280", padding: 8 }}>Order #{order.id} - Standard Product</div>
              ) : (
                productsList.map((p, idx) => {
                  const pName = typeof p === "string" ? p : p.name;
                  const pPrice = typeof p === "string" ? 0 : p.price;
                  const pQty = typeof p === "string" ? 1 : p.qty;
                  const isSelected = selectedProductIndex === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setSelectedProductIndex(idx)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "8px 12px",
                        borderRadius: 8,
                        cursor: "pointer",
                        background: isSelected ? "#fff7ed" : "#fff",
                        border: isSelected ? "1.5px solid #f97316" : "1px solid #e5e7eb",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <input
                        type="radio"
                        checked={isSelected}
                        onChange={() => setSelectedProductIndex(idx)}
                        style={{ accentColor: "#f97316" }}
                      />
                      <div style={{ width: 36, height: 36, borderRadius: 6, background: "#f3f4f6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, overflow: "hidden", flexShrink: 0 }}>
                        {p.img && p.img.startsWith("http") ? (
                          <img src={p.img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          <span>📦</span>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#111", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pName}</div>
                        <div style={{ fontSize: 11, color: "#6b7280" }}>Qty: {pQty} {pPrice > 0 ? `• AED ${pPrice.toFixed(2)} each` : ""}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <F label="Action Type *">
            <select value={form.type} onChange={e => s("type", e.target.value)} className="op-sel">
              <option value="Return">Force Return</option>
              <option value="Refund">Force Refund</option>
              <option value="Exchange">Force Exchange (Exchange via Force Return)</option>
            </select>
          </F>

          <F label="Reason for Force Action *">
            <input
              value={form.reason}
              onChange={e => s("reason", e.target.value)}
              placeholder="e.g. Defective item, customer request, exchange authorization"
              className={`op-inp ${form.reason ? "op-inp-hi" : ""}`}
              autoFocus
            />
          </F>

          <F label="Force Return / Refund Date (Calendar) *">
            <input
              type="date"
              value={form.requestDate}
              onChange={e => s("requestDate", e.target.value)}
              className="op-inp"
            />
          </F>

          <F label="Refund Amount (AED)">
            <input
              value={form.amount}
              onChange={e => s("amount", e.target.value)}
              type="number"
              step="0.01"
              className="op-inp"
            />
          </F>

          <F label="Admin Notes & Exchange Instructions">
            <textarea
              value={form.notes}
              onChange={e => s("notes", e.target.value)}
              rows={2}
              className="op-inp op-ta"
              placeholder="Additional internal audit notes or exchange tracking details..."
            />
          </F>
        </div>
        <div className="op-mfoot">
          <button className="op-btn-cancel" onClick={onClose} disabled={submitting}>Cancel</button>
          <button className="op-btn-ok" onClick={handleSubmit} disabled={submitting}>
            {submitting ? "Processing..." : "Transfer to Return & Refund"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Filter Constants ─── */
const FILTER_OPTIONS = [
  "All Status",
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Returned",
  "Replaced",
  "Refund",
];

const DATE_OPTIONS = [
  "All Dates",
  "Today",
  "Yesterday",
  "Last 7 Days",
  "Last 30 Days",
  "This Month",
  "Last Month",
  "This Year",
  "Custom Range",
];

/* ─── Status Filter Dropdown ─── */
function FilterDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div className="op-dd" ref={ref}>
      <button
        className="op-dd-btn"
        onClick={() => setOpen(o => !o)}
        style={{
          borderColor: value !== "All Status" ? "#f97316" : "#e5e7eb",
          color: value !== "All Status" ? "#c2410c" : "#374151",
          background: value !== "All Status" ? "#fff7ed" : "#fff",
        }}
      >
        <span>{value}</span><ChevronDown size={14} />
      </button>
      {open && (
        <div className="op-dd-menu admin-dropdown-scroll">
          {FILTER_OPTIONS.map(opt => (
            <div key={opt} className={`op-dd-item ${value === opt ? "selected" : ""}`}
              onClick={() => { onChange(opt); setOpen(false); }}>
              <span>{opt}</span>
              {value === opt && <span className="op-dd-check"><Check size={14} /></span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Date Filter Dropdown ─── */
function DateFilterDropdown({ value, onChange, customStart, setCustomStart, customEnd, setCustomEnd }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const displayLabel = value === "Custom Range" && (customStart || customEnd)
    ? `${customStart || "Start"} - ${customEnd || "End"}`
    : value;

  return (
    <div className="op-dd" ref={ref}>
      <button
        className="op-dd-btn"
        onClick={() => setOpen(o => !o)}
        style={{
          borderColor: value !== "All Dates" ? "#f97316" : "#e5e7eb",
          color: value !== "All Dates" ? "#c2410c" : "#374151",
          background: value !== "All Dates" ? "#fff7ed" : "#fff",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Calendar size={14} color={value !== "All Dates" ? "#f97316" : "#9ca3af"} />
          <span>{displayLabel}</span>
        </span>
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="op-dd-menu admin-dropdown-scroll" style={{ minWidth: 200, right: 0 }}>
          {DATE_OPTIONS.map(opt => (
            <div
              key={opt}
              className={`op-dd-item ${value === opt ? "selected" : ""}`}
              onClick={() => {
                onChange(opt);
                if (opt !== "Custom Range") setOpen(false);
              }}
            >
              <span>{opt}</span>
              {value === opt && <span className="op-dd-check"><Check size={14} /></span>}
            </div>
          ))}

          {value === "Custom Range" && (
            <div
              style={{
                borderTop: "1px solid #f3f4f6",
                marginTop: 6,
                paddingTop: 8,
                paddingLeft: 8,
                paddingRight: 8,
              }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ marginBottom: 6 }}>
                <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6b7280", marginBottom: 2 }}>From Date</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={e => setCustomStart(e.target.value)}
                  style={{ width: "100%", padding: "5px 8px", border: "1px solid #e5e7eb", borderRadius: 6, fontSize: 12, outline: "none" }}
                />
              </div>
              <div style={{ marginBottom: 8 }}>
                <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6b7280", marginBottom: 2 }}>To Date</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={e => setCustomEnd(e.target.value)}
                  style={{ width: "100%", padding: "5px 8px", border: "1px solid #e5e7eb", borderRadius: 6, fontSize: 12, outline: "none" }}
                />
              </div>
              <button
                onClick={() => setOpen(false)}
                style={{
                  width: "100%",
                  padding: "6px 12px",
                  background: "#f97316",
                  color: "#fff",
                  border: "none",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Apply Range
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   MAIN
═══════════════════════════════════════════ */
export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All Status");
  const [dateFilter, setDateFilter] = useState("All Dates");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [modal, setModal] = useState(null);
  const [detailOrder, setDetailOrder] = useState(null);

  const exportOrders = () => {
    downloadCSV(
      `orders-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Order ID", "Customer", "Vendor", "Amount", "Items", "Payment Status", "Delivery Status", "Date"],
      filtered.map((order) => [order.id, order.customer, order.vendor, order.amount, order.items, order.payment, order.delivery, order.date])
    );
    toast.success(`Exported ${filtered.length} order${filtered.length === 1 ? "" : "s"}`);
  };

  const fetchOrders = () => {
    ordersAPI.getAll()
      .then((res) => {
        const data = res.orders || res || [];
        if (Array.isArray(data)) {
          const mapped = data.map((o) => {
            const shortCode = (o._id || "").slice(-6).toUpperCase();
            const orderNum = o.orderNumber || `ORD-${shortCode}`;
            const invNum = o.invoiceNumber || `INV-${shortCode}`;
            // ── Pricing logic (same as client OrderSuccessPage → formatOrder) ──
            const isCod = (o.paymentMethod || "").toLowerCase() === "cod" || (o.paymentMethod || "").toLowerCase().includes("cash");
            const itemsSubtotal = (o.items || []).reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
            const discountAmount = Number(o.discountAmount ?? 0);
            const effectiveCoupon = Math.min(discountAmount, itemsSubtotal);
            const netProduct = Math.max(0, itemsSubtotal - effectiveCoupon);
            const codFee = isCod ? Number(o.codFee ?? o.deliveryCharge ?? 0) : 0;
            const shippingCharge = Number(o.shippingCharge || 0);
            const taxAmount = Number(o.taxAmount || 0);
            const taxRate = Number(o.taxRate || 0);

            const rawTotal = Number(o.totalAmount ?? o.amount ?? 0);
            const beforeReferral = netProduct + shippingCharge + codFee + taxAmount;
            let referralDiscount = Number(o.referralDiscount ?? 0);
            let pointsUsed = Number(o.pointsUsed ?? 0);

            if (referralDiscount === 0 && rawTotal > 0 && beforeReferral > rawTotal + 0.01) {
              referralDiscount = Math.round((beforeReferral - rawTotal) * 100) / 100;
              pointsUsed = referralDiscount;
            }
            if (pointsUsed === 0 && referralDiscount > 0) {
              pointsUsed = referralDiscount;
            }

            const calcTotal = rawTotal > 0 ? rawTotal : Math.max(0, beforeReferral - referralDiscount);
            const hasProductReferral =
              Number(o.productReferralDiscount || 0) > 0 ||
              (o.items || []).some((it) => Boolean(it.productReferralCode || it.productReferrer));

            return {
              id: orderNum,
              orderNumber: orderNum,
              invoiceNumber: invNum,
              _id: o._id,
              referral: !!o.couponCode || referralDiscount > 0 || pointsUsed > 0 || hasProductReferral,
              customer: o.user?.name || o.address?.fullName || "Customer",
              vendor: o.items?.[0]?.vendorId?.storeName || "",
              amount: calcTotal,
              shippingCharge,
              actualShippingCharge: Number(o.actualShippingCharge ?? shippingCharge) || 0,
              shippingCustomerPercentage:
                o.shippingCustomerPercentage !== undefined && o.shippingCustomerPercentage !== null
                  ? Number(o.shippingCustomerPercentage)
                  : 100,
              shippingSubsidyAmount: Number(o.shippingSubsidyAmount || 0),
              codFee,
              deliveryCharge: o.deliveryCharge || 0,
              discountAmount,
              couponDiscount: o.couponDiscount,
              productReferralDiscount: o.productReferralDiscount,
              referralDiscount,
              pointsUsed,
              couponCode: o.couponCode || "",
              items: o.items?.length || 1,
              payment: o.paymentStatus || "pending",
              paymentMethod: o.paymentMethod || "card",
              paymentId: o.paymentId || "",
              delivery: o.orderStatus || "pending",
              orderStatus: o.orderStatus || "pending",
              returnStatus: o.returnStatus || o.returnId?.status || "none",
              returnType: (o.returnId?.type || o.returnType || o.returnTag || "").toLowerCase(),
              createdAt: o.createdAt,
              rawDate: o.createdAt ? new Date(o.createdAt) : new Date(),
              date: new Date(o.createdAt || Date.now()).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
              email: o.user?.email || "",
              phone: o.address?.phone || o.user?.phone || "",
              address: o.address || {},
              taxRate,
              tax: taxAmount,
              taxAmount,
              carrier: o.carrier || "",
              trackingNumber: o.trackingNumber || "",
              estimatedDelivery: o.estimatedDelivery || o.shipment?.estimatedDeliveryAt || "",
              shipment: o.shipment || null,
              tracking: {
                status: o.orderStatus,
                trackingNo: o.trackingNumber || o.shipment?.awbNumber || "",
                carrier: o.carrier || (o.shipment?.awbNumber ? "SkyNet Worldwide Express" : ""),
                estimatedDelivery: o.estimatedDelivery || o.shipment?.estimatedDeliveryAt || "",
              },
              products: (o.items || []).map((it) => ({
                name: it.title || it.productId?.title || "Product Item",
                sku: it.sku || it.productId?.sku || "",
                qty: it.quantity || 1,
                price: it.price || 0,
                img: it.image || it.productId?.images?.[0] || it.productId?.image || "📦",
                productId: it.productId?._id || it.productId,
                attributes: it.attributes || [],
              })),
            };
          });
          setOrders(mapped);
        }
      })
      .catch((err) => console.error("Orders fetch error:", err));
  };

  useEffect(() => {
    fetchOrders();

    const handleLiveOrderUpdate = () => {
      fetchOrders();
    };

    window.addEventListener("admin_order_updated", handleLiveOrderUpdate);
    const interval = setInterval(fetchOrders, 15000); // Live fallback polling

    return () => {
      window.removeEventListener("admin_order_updated", handleLiveOrderUpdate);
      clearInterval(interval);
    };
  }, []);

  useRealtimeOrders({
    onCreated: () => {
      fetchOrders();
    },
    onStatusChanged: () => {
      fetchOrders();
    },
    onCancelled: () => {
      fetchOrders();
    },
    onReturnRequested: () => {
      fetchOrders();
    },
  });

  const processingCount = orders.filter(o => o.delivery.toLowerCase() === "processing" || o.delivery.toLowerCase() === "shipped").length;
  const completedCount = orders.filter(o => o.delivery.toLowerCase() === "delivered").length;
  const pendingPaymentCount = orders.filter(o => o.payment.toLowerCase() === "pending").length;

  const filtered = orders.filter(o => {
    // 1. Search Query
    const q = search.trim().toLowerCase();
    const mq = !q || (
      (o.id || "").toLowerCase().includes(q) ||
      (o.customer || "").toLowerCase().includes(q) ||
      (o.vendor || "").toLowerCase().includes(q) ||
      (o.email || "").toLowerCase().includes(q)
    );

    // 2. Status Filter
    let ms = true;
    if (filter !== "All Status") {
      const f = filter.toLowerCase();
      const del = (o.delivery || "").toLowerCase();
      const ord = (o.orderStatus || "").toLowerCase();
      const pay = (o.payment || "").toLowerCase();
      const ret = (o.returnStatus || "").toLowerCase();
      const retType = (o.returnType || "").toLowerCase();

      if (f === "cancelled") {
        ms = del === "cancelled" || ord === "cancelled";
      } else if (f === "delivered") {
        ms = del === "delivered" || ord === "delivered";
      } else if (f === "returned") {
        ms = del === "returned" || ord === "returned" || del === "return_requested" || ord === "return_requested" || ret === "approved" || ret === "returned" || retType.includes("return");
      } else if (f === "replaced") {
        ms = del === "replaced" || ord === "replaced" || del === "exchange" || ord === "exchange" || retType.includes("exchange") || retType.includes("replace");
      } else if (f === "refund" || f === "refunded") {
        ms = del === "refund" || del === "refunded" || ord === "refund" || ord === "refunded" || pay === "refunded" || ret === "refunded" || retType.includes("refund");
      } else if (f === "pending") {
        ms = del === "pending" || ord === "pending" || pay === "pending";
      } else if (f === "processing") {
        ms = del === "processing" || ord === "processing" || del === "confirmed" || ord === "confirmed";
      } else if (f === "shipped") {
        ms = del === "shipped" || ord === "shipped";
      } else {
        ms = del === f || ord === f || pay === f;
      }
    }

    // 3. Date Filter
    let md = true;
    if (dateFilter !== "All Dates") {
      const orderDate = o.rawDate instanceof Date && !isNaN(o.rawDate) ? o.rawDate : new Date(o.createdAt || o.date);
      if (!isNaN(orderDate.getTime())) {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

        let start = null;
        let end = null;

        if (dateFilter === "Today") {
          start = startOfToday;
          end = endOfToday;
        } else if (dateFilter === "Yesterday") {
          start = new Date(startOfToday);
          start.setDate(start.getDate() - 1);
          end = new Date(endOfToday);
          end.setDate(end.getDate() - 1);
        } else if (dateFilter === "Last 7 Days") {
          start = new Date(startOfToday);
          start.setDate(start.getDate() - 6);
          end = endOfToday;
        } else if (dateFilter === "Last 30 Days") {
          start = new Date(startOfToday);
          start.setDate(start.getDate() - 29);
          end = endOfToday;
        } else if (dateFilter === "This Month") {
          start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
          end = endOfToday;
        } else if (dateFilter === "Last Month") {
          start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
          end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        } else if (dateFilter === "This Year") {
          start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
          end = endOfToday;
        } else if (dateFilter === "Custom Range") {
          if (customStart) {
            start = new Date(customStart + "T00:00:00");
          }
          if (customEnd) {
            end = new Date(customEnd + "T23:59:59.999");
          }
        }

        if (start && orderDate < start) md = false;
        if (end && orderDate > end) md = false;
      }
    }

    return mq && ms && md;
  });

  const updateTracking = async (orderId, data) => {
    const targetOrder = orders.find(o => o.id === orderId || o._id === orderId || o.orderNumber === orderId);
    const rawId = targetOrder?._id || orderId;
    if (!rawId) return;
    try {
      if (data.status) {
        await ordersAPI.updateStatus(rawId, {
          orderStatus: data.status.toLowerCase(),
          status: data.status.toLowerCase(),
          carrier: data.carrier,
          trackingNo: data.trackingNo,
          trackingNumber: data.trackingNo,
          estimatedDelivery: data.estimatedDelivery,
        });
      }
      const updatedStatus = data.status.toLowerCase();
      setOrders(prev => prev.map(o =>
        (o.id !== orderId && o._id !== orderId && o.orderNumber !== orderId)
          ? o
          : {
              ...o,
              delivery: updatedStatus,
              orderStatus: updatedStatus,
              carrier: data.carrier,
              trackingNumber: data.trackingNo,
              estimatedDelivery: data.estimatedDelivery,
              tracking: {
                ...o.tracking,
                status: data.status,
                carrier: data.carrier,
                trackingNo: data.trackingNo,
                estimatedDelivery: data.estimatedDelivery,
              },
            }
      ));
      if (detailOrder?.id === orderId || detailOrder?._id === orderId || detailOrder?.orderNumber === orderId) {
        setDetailOrder(prev => ({
          ...prev,
          delivery: updatedStatus,
          orderStatus: updatedStatus,
          carrier: data.carrier,
          trackingNumber: data.trackingNo,
          estimatedDelivery: data.estimatedDelivery,
          tracking: {
            ...prev.tracking,
            status: data.status,
            carrier: data.carrier,
            trackingNo: data.trackingNo,
            estimatedDelivery: data.estimatedDelivery,
          },
        }));
      }
      toast.success("Order status updated successfully");
      fetchOrders();
    } catch (err) {
      toast.error("Failed to update status: " + err.message);
    }
  };

  const navigate = useNavigate();
  const openModal = (type, order, e) => { e.stopPropagation(); setModal({ type, order }); };

  const goToDetail = (o, e) => {
    if (e) e.stopPropagation();
    setDetailOrder(o);
  };

  const ActionBtns = ({ o }) => (
    <>
      <button className="op-act v" title="View Order" onClick={e => goToDetail(o, e)}>
        <Eye size={15} />
      </button>
      <button className="op-act a" title="Assign to Delivery" onClick={e => openModal("assign", o, e)}><Navigation size={15} /></button>
      <button className="op-act r" title="Force Return / Refund & Exchange" onClick={e => openModal("refund", o, e)}><RotateCcw size={15} /></button>
    </>
  );

  /* ── OrderDetail view ── */
  if (detailOrder) {
    return (
      <OrderDetail
        order={detailOrder}
        onBack={() => { setDetailOrder(null); fetchOrders(); }}
        onUpdateOrder={updateTracking}
      />
    );
  }

  return (
    <div className="op">
      <style>{STYLES}</style>

      {/* HEADER */}
      <div className="op-hdr">
        <div>
          <h1>Orders</h1>
          <p>Manage and track all marketplace orders</p>
        </div>
        <button className="op-export" onClick={exportOrders}><Download size={15} /> Export Orders</button>
      </div>

      {/* STAT CARDS */}
      <div className="op-stats">
        <div className="op-stat">
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>Total Orders</p>
          <p style={{ fontSize: 34, fontWeight: 600, color: "#111", lineHeight: 1, marginBottom: 8 }}>{orders.length}</p>
          <p style={{ fontSize: 13, color: "#16a34a", fontWeight: 500 }}>Live Orders</p>
        </div>
        <div className="op-stat">
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>Processing</p>
          <p style={{ fontSize: 34, fontWeight: 600, color: "#111", lineHeight: 1, marginBottom: 8 }}>{processingCount}</p>
          <span className="bdg bdg-active">Active</span>
        </div>
        <div className="op-stat">
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>Completed</p>
          <p style={{ fontSize: 34, fontWeight: 600, color: "#111", lineHeight: 1, marginBottom: 8 }}>{completedCount}</p>
          <p style={{ fontSize: 13, color: "#6b7280", fontWeight: 500 }}>{orders.length > 0 ? `${Math.round((completedCount / orders.length) * 100)}% completion rate` : "0% completion rate"}</p>
        </div>
        <div className="op-stat">
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}>Pending Payment</p>
          <p style={{ fontSize: 34, fontWeight: 600, color: "#111", lineHeight: 1, marginBottom: 8 }}>{pendingPaymentCount}</p>
        </div>
      </div>

      {/* TABLE CARD */}
      <div className="op-card">
        <div className="op-card-top">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: "#111", margin: 0 }}>All Orders</h2>
            <span style={{ fontSize: 12, fontWeight: 600, color: "#6b7280", background: "#f3f4f6", padding: "2px 8px", borderRadius: 12 }}>
              {filtered.length} {filtered.length === 1 ? "order" : "orders"}
            </span>
          </div>
          <div className="op-filters" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div className="op-srch-wrap">
              <span className="op-srch-icon"><Search size={15} /></span>
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search orders..." className="op-srch" />
            </div>
            <DateFilterDropdown
              value={dateFilter}
              onChange={setDateFilter}
              customStart={customStart}
              setCustomStart={setCustomStart}
              customEnd={customEnd}
              setCustomEnd={setCustomEnd}
            />
            <FilterDropdown value={filter} onChange={setFilter} />
            {(filter !== "All Status" || dateFilter !== "All Dates" || search || customStart || customEnd) && (
              <button
                onClick={() => {
                  setFilter("All Status");
                  setDateFilter("All Dates");
                  setSearch("");
                  setCustomStart("");
                  setCustomEnd("");
                }}
                style={{
                  background: "#f3f4f6",
                  border: "none",
                  borderRadius: 10,
                  padding: "9px 12px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#6b7280",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4
                }}
                title="Reset all filters"
              >
                <X size={14} /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="op-desk">
          <div className="op-tbl-wrap">
            <table className="op-tbl">
              <thead>
                <tr>
                  {["Order ID", "Customer", "Amount", "Payment", "Delivery", "Date", "Actions"].map(h => (
                    <th key={h} className="op-th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(o => (
                  <tr key={o.id} className="op-tr" onClick={() => setDetailOrder(o)}>
                    <td className="op-td">
                      <div className="op-id-wrap">
                        <span className="op-id">{o.id}</span>
                        {o.referral && (
  <span className={(o.delivery || "").toLowerCase() === "cancelled" ? "op-ref-cancelled" : "op-ref"}>
    🎁 Referral
  </span>
)}
                      </div>
                    </td>
                    <td className="op-td" style={{ fontWeight: 700, color: "#111" }}>{o.customer}</td>
                    <td className="op-td">
                      <div style={{ fontWeight: 700, color: "#111" }}>AED {o.amount.toFixed(2)}</div>
                      <div style={{ fontSize: 12, color: "#9ca3af" }}>{o.items} items</div>
                      {(o.pointsUsed > 0 || o.referralDiscount > 0) && (
                        <div style={{ fontSize: 11, color: "#ea580c", fontWeight: 600, marginTop: 2, display: "flex", alignItems: "center", gap: 3 }}>
                          <span>🎁</span>
                          <span>{o.pointsUsed || o.referralDiscount} Pts Used</span>
                        </div>
                      )}
                    </td>
                    <td className="op-td">
                      <div style={{ marginBottom: 4 }}><Badge status={o.payment} /></div>
                      <div style={{ fontSize: 12, color: "#6b7280", textTransform: "capitalize" }}>
                        {o.paymentMethod?.toLowerCase() === "cod" ? "COD" : o.paymentMethod?.toLowerCase() === "card" ? "Card" : o.paymentMethod}
                      </div>
                    </td>
                    <td className="op-td"><Badge status={o.delivery} /></td>
                    <td className="op-td" style={{ color: "#6b7280" }}>{o.date}</td>
                    <td className="op-td" onClick={e => e.stopPropagation()}>
                      <div className="op-acts"><ActionBtns o={o} /></div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: "center", padding: 48, color: "#9ca3af" }}>No orders found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="op-mob">
          {filtered.map(o => (
            <div key={o.id} className="op-mob-card" onClick={() => setDetailOrder(o)}>
              <div className="op-mob-top">
                <div>
                  <div className="op-id-wrap" style={{ marginBottom: 4 }}>
                    <span className="op-id">{o.id}</span>
                    {o.referral && (
  <span className={(o.delivery || "").toLowerCase() === "cancelled" ? "op-ref-cancelled" : "op-ref"}>
    🎁 Referral
  </span>
)}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#111" }}>{o.customer}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 700, fontSize: 16, color: "#111" }}>AED {o.amount.toFixed(2)}</div>
                  <div style={{ fontSize: 12, color: "#9ca3af" }}>{o.items} items</div>
                  {(o.pointsUsed > 0 || o.referralDiscount > 0) && (
                    <div style={{ fontSize: 11, color: "#ea580c", fontWeight: 600, marginTop: 2 }}>
                      🎁 {o.pointsUsed || o.referralDiscount} Pts Used
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>{o.date}</div>
                </div>
              </div>
              <div className="op-mob-badges">
                <div>
                  <span style={{ fontSize: 11, color: "#9ca3af", display: "block", marginBottom: 2 }}>
                    Payment ({o.paymentMethod?.toLowerCase() === "cod" ? "COD" : "Card"})
                  </span>
                  <Badge status={o.payment} />
                </div>
                <div><span style={{ fontSize: 11, color: "#9ca3af", display: "block", marginBottom: 2 }}>Delivery</span><Badge status={o.delivery} /></div>
              </div>
              <div className="op-mob-acts" onClick={e => e.stopPropagation()}>
                <div className="op-acts"><ActionBtns o={o} /></div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div style={{ textAlign: "center", padding: 40, color: "#9ca3af" }}>No orders found</div>
          )}
        </div>
      </div>

      {/* MODALS */}
      {modal?.type === "assign" && (
        <AssignDeliveryModal
          order={modal.order}
          onClose={() => setModal(null)}
          onSave={data => updateTracking(modal.order.id, data)}
        />
      )}
      {modal?.type === "refund" && (
        <ForceReturnRefundModal
          order={modal.order}
          onClose={() => setModal(null)}
          onSuccess={fetchOrders}
        />
      )}
    </div>
  );
}