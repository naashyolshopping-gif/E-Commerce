import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { referralsAPI } from "../services/api";


/* ── useWindowWidth hook ── */
function useWindowWidth() {
  const [w, setW] = useState(typeof window !== "undefined" ? window.innerWidth : 1024);
  useEffect(() => {
    const handler = () => setW(window.innerWidth);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);
  return w;
}

/* ── SVG Icons ── */
const IcUsers = ({ s = 20, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>);
const IcTrendUp = ({ s = 20, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>);
const IcGift = ({ s = 20, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>);
const IcUserMinus = ({ s = 20, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="23" y1="11" x2="17" y2="11"/></svg>);
const IcDollar = ({ s = 20, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>);
const IcCheckCircle = ({ s = 20, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>);
const IcCopy = ({ s = 14, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>);
const IcExtLink = ({ s = 14, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>);
const IcArrowLeft = ({ s = 15, c = "currentColor" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>);
const IcSearch = ({ s = 16, c = "#9ca3af" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>);
const IcChevronDown = ({ s = 14, c = "#6b7280" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>);
const IcCheck = ({ s = 14, c = "#f59e0b" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>);
const IcCalendar = ({ s = 13, c = "#9ca3af" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>);
const IcMail = ({ s = 13, c = "#9ca3af" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>);
const IcPhone = ({ s = 13, c = "#9ca3af" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.5 2 2 0 0 1 3.6 1.36h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L7.91 9a16 16 0 0 0 6 6l.92-.92a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>);
const IcTag = ({ s = 14, c = "#f59e0b" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>);
const IcPlus = ({ s = 15, c = "#fff" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>);
const IcX = ({ s = 17, c = "#9ca3af" }) => (<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>);

const lbl = { display: "block", fontSize: "14px", fontWeight: "500", color: "#374151", marginBottom: "6px" };
const inp = { width: "100%", padding: "10px 13px", border: "1px solid #e5e7eb", borderRadius: "8px", fontSize: "14px", color: "#374151", outline: "none", boxSizing: "border-box", background: "#fff" };

/* ── Custom Select ── */
function CustomSelect({ value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState(null);
  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen(o => !o)} style={{ width: "100%", padding: "10px 36px 10px 13px", border: "1px solid #e5e7eb", borderRadius: "8px", fontSize: "14px", color: "#374151", background: "#fff", outline: "none", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", justifyContent: "space-between", boxSizing: "border-box" }}>
        <span>{value}</span>
        <span style={{ pointerEvents: "none", display: "flex", flexShrink: 0 }}><IcChevronDown /></span>
      </button>
      {open && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 1099 }} onClick={() => setOpen(false)} />
          <div className="admin-dropdown-scroll" style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: "#fff", border: "1px solid #e5e7eb", borderRadius: "10px", boxShadow: "0 8px 24px rgba(0,0,0,0.12)", zIndex: 1100, maxHeight: 240, overflowY: "auto" }}>
            {options.map(opt => {
              const isSel = value === opt, isHov = hov === opt;
              return (
                <button key={opt} onClick={() => { onChange(opt); setOpen(false); }} onMouseEnter={() => setHov(opt)} onMouseLeave={() => setHov(null)}
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", border: "none", cursor: "pointer", fontSize: "14px", textAlign: "left", background: isSel || isHov ? "#fff7ed" : "#fff", color: isSel || isHov ? "#f59e0b" : "#374151", fontWeight: isSel ? "600" : "400", transition: "background 0.12s, color 0.12s" }}>
                  {opt}
                  {isSel && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Modal ── */
function GenerateCouponModal({ referrer, onClose, onSuccess }) {
  const [couponType, setCouponType] = useState("General Referral Reward");
  const [valueType, setValueType] = useState("Percentage (%)");
  const [value, setValue] = useState("5");
  const [expiry, setExpiry] = useState("30");
  const [notes, setNotes] = useState("");
  const [expiryFocused, setExpiryFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isMobile = useWindowWidth() < 640;

  const handleGenerate = async () => {
    if (!value) return toast.error("Value is required");
    setSubmitting(true);
    try {
      await referralsAPI.generateCoupon({
        referrerId: referrer.id || referrer._id,
        couponType,
        valueType,
        value: Number(value),
        expiry: Number(expiry),
        notes,
      });
      toast.success("Reward coupon generated successfully!");
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      toast.error("Failed to generate coupon: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ background: "#fff", borderRadius: isMobile ? "16px 16px 0 0" : "14px", padding: isMobile ? "24px 20px" : "30px 32px", width: isMobile ? "100%" : "480px", maxWidth: "100%", boxShadow: "0 25px 60px rgba(0,0,0,0.16)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "22px" }}>
          <div>
            <h2 style={{ fontSize: "18px", fontWeight: "700", color: "#111", margin: 0 }}>Generate Reward Coupon</h2>
            <p style={{ fontSize: "13px", color: "#6b7280", margin: "5px 0 0" }}>Create a new coupon reward for {referrer.name}</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", padding: "2px", display: "flex" }}><IcX /></button>
        </div>
        <div style={{ marginBottom: "16px" }}>
          <label style={lbl}>Coupon Type</label>
          <CustomSelect value={couponType} onChange={setCouponType} options={["General Referral Reward", "Product Referral Reward"]} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: "14px", marginBottom: "16px" }}>
          <div>
            <label style={lbl}>Value Type</label>
            <CustomSelect value={valueType} onChange={setValueType} options={["Percentage (%)", "Fixed Amount (AED)"]} />
          </div>
          <div>
            <label style={lbl}>Value</label>
            <input type="text" value={value} onChange={e => setValue(e.target.value)} style={inp} />
          </div>
        </div>
        <div style={{ marginBottom: "16px" }}>
          <label style={lbl}>Expiry (Days)</label>
          <input type="number" value={expiry} onChange={e => setExpiry(e.target.value)} onFocus={() => setExpiryFocused(true)} onBlur={() => setExpiryFocused(false)}
            style={{ ...inp, border: `1px solid ${expiryFocused ? "#f59e0b" : "#e5e7eb"}`, boxShadow: expiryFocused ? "0 0 0 3px rgba(245,158,11,0.12)" : "none", transition: "border-color 0.15s, box-shadow 0.15s" }} />
        </div>
        <div style={{ marginBottom: "26px" }}>
          <label style={lbl}>Notes (Optional)</label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Reward for referring 5 customers in February..." rows={3}
            style={{ ...inp, resize: "vertical", fontFamily: "inherit", lineHeight: "1.55" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button onClick={onClose} style={{ padding: "10px 22px", border: "1px solid #e5e7eb", borderRadius: "8px", background: "#fff", color: "#374151", fontSize: "14px", fontWeight: "500", cursor: "pointer" }}>Cancel</button>
          <button onClick={handleGenerate} disabled={submitting} style={{ padding: "10px 22px", border: "none", borderRadius: "8px", background: "#f59e0b", color: "#fff", fontSize: "14px", fontWeight: "600", cursor: "pointer", opacity: submitting ? 0.7 : 1 }}>
            {submitting ? "Generating..." : "Generate Coupon"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Referrer Detail ── */
function ReferrerDetail({ referrer, onBack, onRefresh }) {
  const navigate = useNavigate();
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const isMobile = useWindowWidth() < 768;
  const isTablet = useWindowWidth() < 1024;
  const [detailReferrer, setDetailReferrer] = useState(referrer);
  const [history, setHistory] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(true);

  const loadDetail = () => {
    setLoadingDetail(true);
    referralsAPI.getDetail(referrer.id || referrer._id)
      .then((res) => {
        if (res) {
          if (res.referrer) setDetailReferrer((prev) => ({ ...prev, ...res.referrer }));
          setHistory(res.referralHistory || []);
          setCoupons(res.earnedCoupons || []);
        }
      })
      .catch((err) => console.error("Error loading referrer detail:", err))
      .finally(() => setLoadingDetail(false));
  };

  useEffect(() => {
    setDetailReferrer(referrer);
    loadDetail();
  }, [referrer]);

  const activeRef = detailReferrer || referrer;
  const initials = (activeRef.name || "R").split(" ").map(n => n[0]).join("");

  const handleCopyCode = () => {
    navigator.clipboard.writeText(referrer.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  return (
    <div style={{ background: "#f5f6fa", minHeight: "100vh", fontFamily: "'Segoe UI',-apple-system,sans-serif" }}>
      {showModal && <GenerateCouponModal referrer={referrer} onClose={() => setShowModal(false)} onSuccess={() => { loadDetail(); if (onRefresh) onRefresh(); }} />}
      <div style={{ padding: isMobile ? "20px 16px" : "32px 36px" }}>

        {/* Header */}
        <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "space-between", alignItems: isMobile ? "flex-start" : "flex-start", gap: isMobile ? "16px" : "0", marginBottom: "24px" }}>
          <div>
            <button onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "none", border: "none", cursor: "pointer", color: "#6b7280", fontSize: "14px", padding: 0, marginBottom: "10px" }}>
              <IcArrowLeft /> Back to Referrers
            </button>
            <h1 style={{ fontSize: isMobile ? "28px" : "42px", fontWeight: "700", color: "#111", margin: 0, letterSpacing: "-0.5px" }}>{referrer.name}</h1>
            <p style={{ fontSize: "14px", color: "#9ca3af", margin: "5px 0 0" }}>Referrer details and performance tracking</p>
          </div>
          <button onClick={() => setShowModal(true)} style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "12px 18px", background: "#f59e0b", color: "#fff", border: "none", borderRadius: "9px", fontSize: "14px", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", alignSelf: isMobile ? "flex-start" : "center" }}>
            <IcPlus /> Generate Reward Coupon
          </button>
        </div>

        {/* Profile Card */}
        <div style={{ background: "#fff", borderRadius: "13px", padding: isMobile ? "20px 16px" : "30px 32px", marginBottom: "18px", border: "1px solid #eef0f3" }}>
          <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "space-between", alignItems: isMobile ? "flex-start" : "center", gap: isMobile ? "20px" : "0" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "16px" }}>
              <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "#f59e0b", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", fontWeight: "700", color: "#fff", flexShrink: 0 }}>{initials}</div>
              <div>
                <h2 style={{ fontSize: isMobile ? "18px" : "22px", fontWeight: "700", color: "#111", margin: "0 0 5px" }}>{referrer.name}</h2>
                <span style={{ display: "inline-block", background: referrer.status === "active" ? "#10b981" : "#ef4444", color: "#fff", fontSize: "11px", fontWeight: "600", padding: "2px 10px", borderRadius: "20px", marginBottom: "10px" }}>{referrer.status}</span>
                <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: isMobile ? "6px" : "24px", fontSize: "13px", color: "#6b7280", marginBottom: "6px" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><IcMail s={13} />{referrer.email}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><IcPhone s={13} />{referrer.phone}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#6b7280" }}>
                  <IcCalendar s={13} />Joined {referrer.joinedDate}
                </div>
              </div>
            </div>
            {/* Referral Code */}
            <div style={{ alignSelf: isMobile ? "flex-start" : "auto" }}>
              <div style={{ fontSize: "12px", color: "#9ca3af", marginBottom: "6px", fontWeight: "500" }}>Referral Code</div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div style={{ border: "2px solid #f59e0b", borderRadius: "9px", padding: isMobile ? "8px 16px" : "12px 24px", fontSize: isMobile ? "16px" : "20px", fontWeight: "700", color: "#f59e0b", letterSpacing: "1.5px", background: "#fffbeb" }}>{referrer.code}</div>
                <button onClick={handleCopyCode} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "7px", padding: "8px 12px", cursor: "pointer", fontSize: "13px", color: copied ? "#16a34a" : "#374151", fontWeight: "500", transition: "color 0.2s", whiteSpace: "nowrap" }}>
                  {copied ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg> : <IcCopy c="#374151" s={14} />}
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : isTablet ? "repeat(3,1fr)" : "repeat(5,1fr)", gap: "12px", marginBottom: "18px" }}>
          {[
            {
              label: "Total Referrals",
              val: activeRef.referrals ?? 0,
              sub: `${activeRef.generalReferrals ?? 0} Website · ${activeRef.productReferrals ?? 0} Product`,
              icon: <IcUsers s={20} c="#4b9ce2" />,
              bg: "#eff6ff",
            },
            {
              label: "Conversion Rate",
              val: `${activeRef.referrals ? Math.round(((activeRef.conversions || 0) / activeRef.referrals) * 100) : 0}%`,
              icon: <IcTrendUp s={20} c="#10b981" />,
              bg: "#ecfdf5",
            },
            {
              label: "Total Rewards",
              val: activeRef.reward || "AED 0.00",
              sub: `Web: AED ${Number(activeRef.generalReferralPoints || 0).toFixed(2)} · Prod: AED ${Number(activeRef.productReferralPoints || 0).toFixed(2)}`,
              icon: <span style={{ fontSize: "11px", fontWeight: "800", color: "#d97706", letterSpacing: "0.3px" }}>AED</span>,
              bg: "#fffbeb",
            },
            { label: "Available Coupons", val: coupons.filter(c => c.status === "active").length, icon: <IcGift s={20} c="#10b981" />, bg: "#ecfdf5", vc: "#10b981" },
            { label: "Used Coupons", val: coupons.filter(c => c.status === "used").length, icon: <IcCheckCircle s={20} c="#4b9ce2" />, bg: "#eff6ff" },
          ].map((s, i) => (
            <div key={i} style={{ background: "#fff", borderRadius: "12px", padding: "16px 14px", border: "1px solid #eef0f3", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "11px", color: "#9ca3af", marginBottom: "8px" }}>{s.label}</div>
                <div style={{ fontSize: isMobile ? "20px" : "24px", fontWeight: "700", color: s.vc || "#111" }}>{s.val}</div>
                {s.sub && <div style={{ fontSize: "10.5px", color: "#6b7280", marginTop: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.sub}</div>}
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: s.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{s.icon}</div>
            </div>
          ))}
        </div>

        {/* Referral History */}
        <div style={{ background: "#fff", borderRadius: "13px", padding: isMobile ? "16px" : "22px 26px", marginBottom: "18px", border: "1px solid #eef0f3" }}>
          <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#111", marginBottom: "16px" }}>Referral History</h3>
          {history.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px 0", color: "#9ca3af", fontSize: "14px" }}>No referral history recorded yet.</div>
          ) : isMobile ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {history.map((row, i) => (
                <div key={i} style={{ border: "1px solid #f3f4f6", borderRadius: "10px", padding: "14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", marginBottom: "8px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "2px" }}>
                        <span style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>{row.customer}</span>
                        <span style={{ fontSize: "10px", fontWeight: "700", padding: "2px 8px", borderRadius: "999px", background: row.type === "product" ? "#f3e8ff" : "#dbeafe", color: row.type === "product" ? "#7e22ce" : "#1d4ed8" }}>
                          {row.type === "product" ? "Product" : "Website"}
                        </span>
                      </div>
                      <div style={{ fontSize: "11px", color: "#9ca3af" }}>{row.email}</div>
                    </div>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "4px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: "600", background: row.rewardStatus === "Rewarded" ? "#10b981" : "#f59e0b", color: "#fff", flexShrink: 0 }}>
                      {row.rewardStatus === "Rewarded" ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> : <IcGift s={11} c="#fff" />}
                      {row.rewardStatus}
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", fontSize: "12px", color: "#6b7280" }}>
                    <div><span style={{ color: "#9ca3af" }}>Order: </span>{row.orderId}</div>
                    <div><span style={{ color: "#9ca3af" }}>Value: </span><span style={{ color: "#111", fontWeight: "600" }}>{row.orderValue}</span></div>
                    <div><span style={{ color: "#9ca3af" }}>Discount: </span><span style={{ color: "#ef4444", fontWeight: "600" }}>{row.discount}</span></div>
                    <div><span style={{ color: "#9ca3af" }}>Reward: </span><span style={{ color: "#10b981", fontWeight: "700" }}>{row.rewardEarned || "—"}</span></div>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}><IcCalendar s={11} />{row.date}</div>
                  </div>
                  {row.realOrderId && (
                    <button onClick={() => navigate(`/orders/${row.realOrderId}`)} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "none", border: "1px solid #fde68a", borderRadius: "7px", padding: "6px 12px", cursor: "pointer", color: "#f59e0b", fontSize: "12px", fontWeight: "600", marginTop: "10px" }}>
                      <IcExtLink c="#f59e0b" s={13} /> View Order
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "740px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #f3f4f6" }}>
                    {["Customer", "Type", "Order ID", "Order Value", "Discount Given", "Reward Earned", "Date", "Reward Status", "Actions"].map(h => (
                      <th key={h} style={{ textAlign: "left", fontSize: "12px", color: "#9ca3af", fontWeight: "500", padding: "0 10px 11px" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {history.map((row, i) => (
                    <tr key={i} style={{ borderBottom: i < history.length - 1 ? "1px solid #f9fafb" : "none" }}>
                      <td style={{ padding: "13px 10px" }}>
                        <div style={{ fontSize: "13px", fontWeight: "500", color: "#111" }}>{row.customer}</div>
                        <div style={{ fontSize: "11px", color: "#9ca3af" }}>{row.email}</div>
                      </td>
                      <td style={{ padding: "13px 10px" }}>
                        <span style={{ display: "inline-block", fontSize: "11px", fontWeight: "700", padding: "3px 10px", borderRadius: "999px", background: row.type === "product" ? "#f3e8ff" : "#dbeafe", color: row.type === "product" ? "#7e22ce" : "#1d4ed8", whiteSpace: "nowrap" }}>
                          {row.type === "product" ? "Product" : "Website"}
                        </span>
                      </td>
                      <td style={{ padding: "13px 10px", fontSize: "13px", color: row.realOrderId ? "#374151" : "#9ca3af" }}>{row.orderId}</td>
                      <td style={{ padding: "13px 10px", fontSize: "13px", color: "#111", fontWeight: "500" }}>{row.orderValue}</td>
                      <td style={{ padding: "13px 10px", fontSize: "13px", color: row.discount !== "—" ? "#ef4444" : "#9ca3af", fontWeight: "500" }}>{row.discount}</td>
                      <td style={{ padding: "13px 10px", fontSize: "13px", color: "#10b981", fontWeight: "700" }}>{row.rewardEarned || "—"}</td>
                      <td style={{ padding: "13px 10px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#6b7280" }}><IcCalendar />{row.date}</span></td>
                      <td style={{ padding: "13px 10px" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "5px 13px", borderRadius: "20px", fontSize: "12px", fontWeight: "600", background: row.rewardStatus === "Rewarded" ? "#10b981" : "#f59e0b", color: "#fff" }}>
                          {row.rewardStatus === "Rewarded" ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> : <IcGift s={12} c="#fff" />}
                          {row.rewardStatus}
                        </span>
                      </td>
                      <td style={{ padding: "13px 10px" }}>
                        {row.realOrderId ? (
                          <button onClick={() => navigate(`/orders/${row.realOrderId}`)} title="View Order" style={{ background: "none", border: "none", cursor: "pointer", display: "flex" }}>
                            <IcExtLink c="#f59e0b" />
                          </button>
                        ) : (
                          <span style={{ fontSize: "12px", color: "#d1d5db" }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Earned Coupons */}
        <div style={{ background: "#fff", borderRadius: "13px", padding: isMobile ? "16px" : "22px 26px", border: "1px solid #eef0f3" }}>
          <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#111", marginBottom: "16px" }}>Earned Coupons</h3>
          {coupons.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px 0", color: "#9ca3af", fontSize: "14px" }}>No coupons earned yet.</div>
          ) : isMobile ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {coupons.map((c, i) => (
                <div key={i} style={{ border: "1px solid #f3f4f6", borderRadius: "10px", padding: "14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "13px", fontWeight: "600", color: "#374151" }}><IcTag />{c.code}</span>
                    <span style={{ background: c.status === "active" ? "#10b981" : "#9ca3af", color: "#fff", fontSize: "11px", fontWeight: "600", padding: "3px 10px", borderRadius: "20px" }}>{c.status}</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", fontSize: "12px", color: "#6b7280" }}>
                    <div><span style={{ background: c.typeColor, color: "#fff", fontSize: "11px", fontWeight: "600", padding: "2px 8px", borderRadius: "20px" }}>{c.type}</span></div>
                    <div><span style={{ color: "#9ca3af" }}>Value: </span><span style={{ color: "#111", fontWeight: "600" }}>{c.value}</span></div>
                    <div style={{ display: "flex", alignItems: "center", gap: "3px" }}><IcCalendar s={11} />{c.expires}</div>
                    <div><span style={{ color: "#9ca3af" }}>Used: </span>{c.usedDate}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "500px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #f3f4f6" }}>
                    {["Coupon Code", "Type", "Value", "Status", "Expires", "Used Date"].map(h => (
                      <th key={h} style={{ textAlign: "left", fontSize: "12px", color: "#9ca3af", fontWeight: "500", padding: "0 10px 11px" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {coupons.map((c, i) => (
                    <tr key={i} style={{ borderBottom: i < coupons.length - 1 ? "1px solid #f9fafb" : "none" }}>
                      <td style={{ padding: "13px 10px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "600", color: "#374151" }}><IcTag />{c.code}</span></td>
                      <td style={{ padding: "13px 10px" }}><span style={{ background: c.typeColor, color: "#fff", fontSize: "12px", fontWeight: "600", padding: "5px 13px", borderRadius: "20px", display: "inline-block" }}>{c.type}</span></td>
                      <td style={{ padding: "13px 10px", fontSize: "13px", fontWeight: "600", color: "#111" }}>{c.value}</td>
                      <td style={{ padding: "13px 10px" }}><span style={{ fontSize: "12px", fontWeight: "600", padding: "5px 13px", borderRadius: "20px", display: "inline-block", background: c.status === "active" ? "#10b981" : "#9ca3af", color: "#fff" }}>{c.status}</span></td>
                      <td style={{ padding: "13px 10px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#6b7280" }}><IcCalendar />{c.expires}</span></td>
                      <td style={{ padding: "13px 10px", fontSize: "12px", color: "#6b7280" }}>{c.usedDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Dropdown Item ── */
function DropdownItem({ opt, selected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const bg = selected || hovered ? "#fff7ed" : "#fff";
  const color = selected || hovered ? "#f59e0b" : "#374151";
  return (
    <button onClick={onClick} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 15px", background: bg, border: "none", cursor: "pointer", fontSize: "13px", color, fontWeight: selected ? "600" : "400", textAlign: "left", transition: "background 0.15s, color 0.15s" }}>
      <span style={{ display: "flex", alignItems: "center", gap: "7px" }}>
        {(hovered || selected) && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        )}
        {!hovered && !selected && <span style={{ width: "12px", display: "inline-block" }} />}
        {opt}
      </span>
      {selected && <IcCheck />}
    </button>
  );
}

/* ── Main Page ── */
const SORT_OPTIONS = [
  "Referrals: High to Low",
  "Referrals: Low to High",
  "Rewards: High to Low",
  "Rewards: Low to High",
  "Name: A to Z",
  "Name: Z to A",
  "Last Active: Newest",
  "Last Active: Oldest",
];

const TYPE_FILTER_OPTIONS = [
  "All Referrals",
  "General / Website",
  "Product Referrals",
];

export default function ReferrersPage() {
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [showDropdown, setShowDropdown] = useState(false);
  const [sortBy, setSortBy] = useState("Referrals: High to Low");
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [typeFilter, setTypeFilter] = useState("All Referrals");
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedReferrer, setSelectedReferrer] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const [toastVisible, setToastVisible] = useState(false);
  const [referrersList, setReferrersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const isMobile = useWindowWidth() < 768;
  const isTablet = useWindowWidth() < 1024;

  const loadReferrers = () => {
    setLoading(true);
    referralsAPI.getAll()
      .then((res) => {
        setReferrersList(Array.isArray(res) ? res : []);
      })
      .catch((err) => console.error("Error loading referrers:", err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReferrers();
  }, []);

  if (selectedReferrer) return <ReferrerDetail referrer={selectedReferrer} onBack={() => setSelectedReferrer(null)} onRefresh={loadReferrers} />;

  const customerReferrers = referrersList.filter(r => {
    const roleLower = (r.role || "").toLowerCase();
    const nameLower = (r.name || "").toLowerCase();
    const emailLower = (r.email || "").toLowerCase();
    const isCustomer = !["admin", "superadmin", "vendor"].includes(roleLower) &&
                       !nameLower.startsWith("admin") &&
                       !emailLower.includes("admin");
    return isCustomer;
  });

  const getDisplayedReferrals = (r) => {
    if (typeFilter === "General / Website") return Number(r.generalReferrals || 0);
    if (typeFilter === "Product Referrals") return Number(r.productReferrals || 0);
    return Number(r.referrals || 0);
  };

  const getDisplayedReward = (r) => {
    if (typeFilter === "General / Website") return Number(r.generalReferralPoints || 0);
    if (typeFilter === "Product Referrals") return Number(r.productReferralPoints || 0);
    return Number(r.rewardNum || (typeof r.reward === "number" ? r.reward : 0) || 0);
  };

  const getActiveTime = (r) => {
    if (r.lastActiveTimestamp) return Number(r.lastActiveTimestamp);
    const parsed = Date.parse(r.lastActive || r.joinedDate || "");
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  const filtered = customerReferrers
    .filter(r => {
      const ms = statusFilter === "All Status" || r.status === statusFilter.toLowerCase();
      const mq = (r.name || "").toLowerCase().includes(search.toLowerCase()) || (r.email || "").toLowerCase().includes(search.toLowerCase()) || (r.code || "").toLowerCase().includes(search.toLowerCase());
      return ms && mq;
    })
    .sort((a, b) => {
      const refA = getDisplayedReferrals(a);
      const refB = getDisplayedReferrals(b);
      const rewA = getDisplayedReward(a);
      const rewB = getDisplayedReward(b);
      const nameA = (a.name || "").toLowerCase();
      const nameB = (b.name || "").toLowerCase();
      const timeA = getActiveTime(a);
      const timeB = getActiveTime(b);

      switch (sortBy) {
        case "Referrals: Low to High":
          return refA !== refB ? refA - refB : rewA - rewB;
        case "Rewards: High to Low":
          return rewB !== rewA ? rewB - rewA : refB - refA;
        case "Rewards: Low to High":
          return rewA !== rewB ? rewA - rewB : refA - refB;
        case "Name: A to Z":
          return nameA.localeCompare(nameB);
        case "Name: Z to A":
          return nameB.localeCompare(nameA);
        case "Last Active: Newest":
          return timeB - timeA;
        case "Last Active: Oldest":
          return timeA - timeB;
        case "Referrals: High to Low":
        default:
          return refB !== refA ? refB - refA : rewB - rewA;
      }
    });

  const toggleColumnSort = (column) => {
    if (column === "Referrer") {
      setSortBy(sortBy === "Name: A to Z" ? "Name: Z to A" : "Name: A to Z");
    } else if (column === "Total Referrals") {
      setSortBy(sortBy === "Referrals: High to Low" ? "Referrals: Low to High" : "Referrals: High to Low");
    } else if (column === "Rewards Earned") {
      setSortBy(sortBy === "Rewards: High to Low" ? "Rewards: Low to High" : "Rewards: High to Low");
    } else if (column === "Last Active") {
      setSortBy(sortBy === "Last Active: Newest" ? "Last Active: Oldest" : "Last Active: Newest");
    }
  };

  const getSortIndicator = (column) => {
    if (column === "Referrer") return sortBy === "Name: A to Z" ? " ↑" : sortBy === "Name: Z to A" ? " ↓" : "";
    if (column === "Total Referrals") return sortBy === "Referrals: Low to High" ? " ↑" : sortBy === "Referrals: High to Low" ? " ↓" : "";
    if (column === "Rewards Earned") return sortBy === "Rewards: Low to High" ? " ↑" : sortBy === "Rewards: High to Low" ? " ↓" : "";
    if (column === "Last Active") return sortBy === "Last Active: Oldest" ? " ↑" : sortBy === "Last Active: Newest" ? " ↓" : "";
    return "";
  };

  const handleCopy = code => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      setToastVisible(true);
      setTimeout(() => { setCopiedCode(null); setToastVisible(false); }, 2000);
    });
  };

  const referralStats = {
    referrers: customerReferrers.length,
    referrals: customerReferrers.reduce((acc, r) => acc + (r.referrals || 0), 0),
    rewards: customerReferrers.reduce((acc, r) => acc + (r.rewardNum || (typeof r.reward === "number" ? r.reward : 0) || 0), 0),
  };

  return (
    <div style={{ background: "#f5f6fa", minHeight: "100vh", fontFamily: "'Segoe UI',-apple-system,sans-serif" }}>
      <div style={{ padding: isMobile ? "20px 16px" : "36px 40px" }}>

        {/* Title */}
        <div style={{ marginBottom: "20px" }}>
          <h1 style={{ fontSize: isMobile ? "22px" : "24px", fontWeight: "700", color: "#111", margin: "0 0 3px" }}>Referrers</h1>
          <p style={{ fontSize: "13px", color: "#9ca3af", margin: 0 }}>Manage customers and their auto-generated referral codes</p>
        </div>

        {/* Info card */}
        <div style={{ background: "#f0f7ff", border: "1px solid #dbeafe", borderRadius: "13px", padding: isMobile ? "16px" : "20px 24px", marginBottom: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "9px", marginBottom: "12px" }}>
            <IcUsers s={18} c="#3b82f6" />
            <h2 style={{ fontSize: "14px", fontWeight: "700", color: "#2563eb", margin: 0 }}>Referrer Management</h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
            {[
              "Every new customer automatically gets a unique referral code when they sign up on the ecommerce platform",
              "They share their code with friends → friends get a discount when using it",
              <span key="b"><strong>You generate and distribute coupon rewards</strong> to referrers for successful referrals</span>,
              "Track each referrer's performance and manually create their reward coupons",
            ].map((item, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", fontSize: "13px", color: "#374151" }}>
                <span style={{ color: "#10b981", fontWeight: "700", flexShrink: 0 }}>✓</span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : isTablet ? "repeat(2,1fr)" : "repeat(4,1fr)", gap: "12px", marginBottom: "20px" }}>
          {[
            { label: "Total Referrers", value: String(referralStats.referrers), sub: "From backend leaderboard", subC: "#4b9ce2", icon: <IcUsers s={20} c="#4b9ce2" />, bg: "#eff6ff" },
            { label: "Total Referrals", value: String(referralStats.referrals), sub: "From backend", subC: "#10b981", icon: <IcTrendUp s={20} c="#f87171" />, bg: "#fff1f2" },
            { label: "Rewards Distributed", value: `AED ${referralStats.rewards.toFixed(2)}`, sub: "Referral rewards", subC: "#6b7280", icon: <IcGift s={20} c="#10b981" />, bg: "#ecfdf5" },
            { label: "Avg. Referrals", value: referralStats.referrers ? (referralStats.referrals / referralStats.referrers).toFixed(1) : "0", sub: "Calculated", subC: "#6b7280", icon: <IcUserMinus s={20} c="#f97316" />, bg: "#fff7ed" },
          ].map((s, i) => (
            <div key={i} style={{ background: "#fff", borderRadius: "13px", padding: "16px 14px", border: "1px solid #eef0f3", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: "12px", color: "#9ca3af", marginBottom: "10px" }}>{s.label}</div>
                <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: "700", color: "#111", marginBottom: "3px" }}>{s.value}</div>
                <div style={{ fontSize: "11px", color: s.subC, fontWeight: "500" }}>{s.sub}</div>
              </div>
              <div style={{ width: "42px", height: "42px", borderRadius: "11px", background: s.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{s.icon}</div>
            </div>
          ))}
        </div>

        {/* Table */}
        <div style={{ background: "#fff", borderRadius: "13px", border: "1px solid #eef0f3", padding: isMobile ? "16px" : "22px 26px" }}>
          {/* Table Header */}
          <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "space-between", alignItems: isMobile ? "stretch" : "center", gap: "12px", marginBottom: "16px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#111", margin: 0 }}>All Referrers</h3>
              <span style={{ fontSize: "12px", fontWeight: "600", color: "#6b7280", background: "#f3f4f6", padding: "2px 10px", borderRadius: "999px" }}>
                {filtered.length}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: "10px", flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "7px", border: "1px solid #e5e7eb", borderRadius: "8px", padding: "8px 13px", background: "#fff" }}>
                <IcSearch />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name, email, or code..."
                  style={{ border: "none", outline: "none", fontSize: "13px", color: "#374151", width: isMobile ? "100%" : "200px", background: "transparent", minWidth: 0 }} />
              </div>

              {/* Referral Type Filter */}
              <div style={{ position: "relative" }}>
                <button onClick={() => { setShowTypeDropdown(!showTypeDropdown); setShowSortDropdown(false); setShowDropdown(false); }}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "space-between", gap: "7px", border: typeFilter !== "All Referrals" ? "1px solid #f59e0b" : "1px solid #e5e7eb", borderRadius: "8px", padding: "8px 13px", background: typeFilter !== "All Referrals" ? "#fffbeb" : "#fff", cursor: "pointer", fontSize: "13px", color: typeFilter !== "All Referrals" ? "#d97706" : "#374151", fontWeight: "500", width: isMobile ? "100%" : "auto", whiteSpace: "nowrap" }}>
                  {typeFilter} <IcChevronDown />
                </button>
                {showTypeDropdown && (
                  <>
                    <div style={{ position: "fixed", inset: 0, zIndex: 99 }} onClick={() => setShowTypeDropdown(false)} />
                    <div className="admin-dropdown-scroll" style={{ position: "absolute", top: "calc(100% + 5px)", right: 0, left: isMobile ? 0 : "auto", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "10px", boxShadow: "0 8px 28px rgba(0,0,0,0.12)", zIndex: 100, minWidth: "180px", maxHeight: 240, overflowY: "auto" }}>
                      {TYPE_FILTER_OPTIONS.map(opt => (
                        <DropdownItem key={opt} opt={opt} selected={typeFilter === opt} onClick={() => { setTypeFilter(opt); setShowTypeDropdown(false); }} />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Sort Filter */}
              <div style={{ position: "relative" }}>
                <button onClick={() => { setShowSortDropdown(!showSortDropdown); setShowDropdown(false); setShowTypeDropdown(false); }}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "space-between", gap: "7px", border: "1px solid #e5e7eb", borderRadius: "8px", padding: "8px 13px", background: "#fff", cursor: "pointer", fontSize: "13px", color: "#374151", fontWeight: "500", width: isMobile ? "100%" : "auto", whiteSpace: "nowrap" }}>
                  <span>Sort: {sortBy}</span> <IcChevronDown />
                </button>
                {showSortDropdown && (
                  <>
                    <div style={{ position: "fixed", inset: 0, zIndex: 99 }} onClick={() => setShowSortDropdown(false)} />
                    <div className="admin-dropdown-scroll" style={{ position: "absolute", top: "calc(100% + 5px)", right: 0, left: isMobile ? 0 : "auto", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "10px", boxShadow: "0 8px 28px rgba(0,0,0,0.12)", zIndex: 100, minWidth: "210px", maxHeight: 240, overflowY: "auto" }}>
                      {SORT_OPTIONS.map(opt => (
                        <DropdownItem key={opt} opt={opt} selected={sortBy === opt} onClick={() => { setSortBy(opt); setShowSortDropdown(false); }} />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Status Filter */}
              <div style={{ position: "relative" }}>
                <button onClick={() => { setShowDropdown(!showDropdown); setShowSortDropdown(false); setShowTypeDropdown(false); }}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "space-between", gap: "7px", border: "1px solid #e5e7eb", borderRadius: "8px", padding: "8px 13px", background: "#fff", cursor: "pointer", fontSize: "13px", color: "#374151", fontWeight: "500", width: isMobile ? "100%" : "auto", whiteSpace: "nowrap" }}>
                  {statusFilter} <IcChevronDown />
                </button>
                {showDropdown && (
                  <>
                    <div style={{ position: "fixed", inset: 0, zIndex: 99 }} onClick={() => setShowDropdown(false)} />
                    <div className="admin-dropdown-scroll" style={{ position: "absolute", top: "calc(100% + 5px)", right: 0, left: isMobile ? 0 : "auto", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "10px", boxShadow: "0 8px 28px rgba(0,0,0,0.12)", zIndex: 100, minWidth: "152px", maxHeight: 240, overflowY: "auto" }}>
                      {["All Status", "Active", "Inactive"].map(opt => (
                        <DropdownItem key={opt} opt={opt} selected={statusFilter === opt} onClick={() => { setStatusFilter(opt); setShowDropdown(false); }} />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Mobile: Cards / Desktop: Table */}
          {isMobile ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {filtered.map(r => (
                <div key={r.id || r._id} style={{ border: "1px solid #f3f4f6", borderRadius: "12px", padding: "16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
                    <div>
                      <div style={{ fontSize: "15px", fontWeight: "700", color: "#111" }}>{r.name}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#9ca3af", marginTop: "2px" }}><IcMail s={11} />{r.email}</div>
                    </div>
                    <span style={{ display: "inline-block", padding: "4px 12px", borderRadius: "20px", fontSize: "12px", fontWeight: "600", background: r.status === "active" ? "#10b981" : "#6b7280", color: "#fff" }}>{r.status}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                    <span style={{ background: "#fff1e6", color: "#f59e0b", fontWeight: "700", fontSize: "12px", padding: "3px 9px", borderRadius: "6px" }}>{r.code}</span>
                    <button onClick={() => handleCopy(r.code)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex" }}>
                      <IcCopy c={copiedCode === r.code ? "#10b981" : "#9ca3af"} s={14} />
                    </button>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "13px" }}>
                    <div>
                      <div style={{ color: "#9ca3af", fontSize: "11px", marginBottom: "2px" }}>
                        {typeFilter === "General / Website" ? "Website Referrals" : typeFilter === "Product Referrals" ? "Product Referrals" : "Total Referrals"}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <span style={{ fontSize: "18px", fontWeight: "700", color: "#111" }}>{getDisplayedReferrals(r)}</span>
                        {getDisplayedReferrals(r) > 0 && <IcTrendUp s={13} c="#10b981" />}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: "#9ca3af", fontSize: "11px", marginBottom: "2px" }}>Rewards Earned</div>
                      <div style={{ fontSize: "14px", fontWeight: "600", color: "#10b981" }}>AED {getDisplayedReward(r).toFixed(2)}</div>
                    </div>
                    <div>
                      <div style={{ color: "#9ca3af", fontSize: "11px", marginBottom: "2px" }}>Coupons</div>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "13px", color: "#374151" }}><IcGift s={13} c="#f59e0b" />{r.earnedCoupons ?? 0}</div>
                    </div>
                    <div>
                      <div style={{ color: "#9ca3af", fontSize: "11px", marginBottom: "2px" }}>Last Active</div>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#6b7280" }}><IcCalendar s={11} />{r.lastActive || r.joinedDate || "Recently"}</div>
                    </div>
                  </div>
                  <button onClick={() => setSelectedReferrer(r)} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "none", border: "1px solid #fde68a", borderRadius: "7px", padding: "7px 14px", cursor: "pointer", color: "#f59e0b", fontSize: "13px", fontWeight: "600", marginTop: "12px", width: "100%", justifyContent: "center" }}>
                    <IcExtLink c="#f59e0b" s={14} /> View Details
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "750px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #f3f4f6" }}>
                    {[
                      { key: "Referrer", label: "Referrer", sortable: true },
                      { key: "Referral Code", label: "Referral Code", sortable: false },
                      { key: "Total Referrals", label: typeFilter === "General / Website" ? "Website Referrals" : typeFilter === "Product Referrals" ? "Product Referrals" : "Total Referrals", sortable: true },
                      { key: "Rewards Earned", label: "Rewards Earned", sortable: true },
                      { key: "Available Coupons", label: "Available Coupons", sortable: false },
                      { key: "Last Active", label: "Last Active", sortable: true },
                      { key: "Status", label: "Status", sortable: false },
                      { key: "Actions", label: "Actions", sortable: false },
                    ].map(col => (
                      <th
                        key={col.key}
                        onClick={col.sortable ? () => toggleColumnSort(col.key) : undefined}
                        style={{
                          textAlign: "left",
                          fontSize: "13px",
                          color: getSortIndicator(col.key) ? "#f59e0b" : "#374151",
                          fontWeight: getSortIndicator(col.key) ? "700" : "500",
                          padding: "14px 12px",
                          whiteSpace: "nowrap",
                          cursor: col.sortable ? "pointer" : "default",
                          userSelect: "none",
                        }}
                        title={col.sortable ? `Click to sort by ${col.label}` : undefined}
                      >
                        {col.label}{col.sortable ? getSortIndicator(col.key) : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(r => (
                    <tr key={r.id || r._id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "16px 12px" }}>
                        <div style={{ fontSize: "15px", fontWeight: "600", color: "#111" }}>{r.name}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#9ca3af", marginTop: "3px" }}><IcMail s={12} />{r.email}</div>
                      </td>
                      <td style={{ padding: "16px 12px" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ background: "#fff1e6", color: "#f59e0b", fontWeight: "700", fontSize: "13px", padding: "4px 10px", borderRadius: "6px", letterSpacing: "0.3px" }}>{r.code}</span>
                          <button onClick={() => handleCopy(r.code)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex" }}>
                            <IcCopy c={copiedCode === r.code ? "#10b981" : "#9ca3af"} s={15} />
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: "16px 12px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontSize: "22px", fontWeight: "700", color: "#111" }}>{getDisplayedReferrals(r)}</span>
                          {getDisplayedReferrals(r) > 0 && <IcTrendUp s={16} c="#10b981" />}
                        </div>
                      </td>
                      <td style={{ padding: "16px 12px", fontSize: "14px", color: "#10b981", fontWeight: "600" }}>AED {getDisplayedReward(r).toFixed(2)}</td>
                      <td style={{ padding: "16px 12px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "14px", color: "#374151" }}><IcGift s={15} c="#f59e0b" />{r.earnedCoupons ?? 0}</span></td>
                      <td style={{ padding: "16px 12px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "13px", color: "#6b7280" }}><IcCalendar s={13} />{r.lastActive || r.joinedDate || "Recently"}</span></td>
                      <td style={{ padding: "16px 12px" }}>
                        <span style={{ display: "inline-block", padding: "5px 16px", borderRadius: "20px", fontSize: "13px", fontWeight: "600", background: r.status === "active" ? "#10b981" : "#6b7280", color: "#fff" }}>{r.status}</span>
                      </td>
                      <td style={{ padding: "16px 12px" }}>
                        <button onClick={() => setSelectedReferrer(r)} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "none", border: "none", cursor: "pointer", color: "#f59e0b", fontSize: "13px", fontWeight: "600" }}>
                          <IcExtLink c="#f59e0b" s={15} /> View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Toast */}
      {toastVisible && (
        <div style={{ position: "fixed", bottom: "32px", right: "32px", display: "flex", alignItems: "center", gap: "10px", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "10px", padding: "13px 20px", boxShadow: "0 8px 28px rgba(0,0,0,0.13)", zIndex: 9999 }}>
          <div style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <span style={{ fontSize: "14px", fontWeight: "500", color: "#111" }}>Referral code copied to clipboard!</span>
        </div>
      )}
    </div>
  );
}