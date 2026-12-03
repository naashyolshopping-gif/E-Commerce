import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { dashboardAPI, referralsAPI } from "../services/api";
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
} from "recharts";

const styles = `
  .rs-page { background: #f8f9fb; min-height: 100vh; padding: 44px 56px; font-family: 'Segoe UI', sans-serif; box-sizing: border-box; }
  .rs-stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; margin-bottom: 30px; }
  .rs-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 30px; }
  .rs-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  .rs-referrer-stats { display: flex; gap: 46px; align-items: center; }
  .rs-referrer-row { display: flex; align-items: center; gap: 18px; padding: 17px 0; }

  @media (max-width: 1024px) {
    .rs-stats { grid-template-columns: repeat(3, 1fr); }
    .rs-charts { grid-template-columns: 1fr; }
  }

  @media (max-width: 768px) {
    .rs-page { padding: 24px 20px; }
    .rs-stats { grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .rs-charts { grid-template-columns: 1fr; gap: 16px; }
    .rs-form-grid { grid-template-columns: 1fr; gap: 12px; }
    .rs-referrer-stats { gap: 20px; }
    .rs-referrer-row { flex-wrap: wrap; gap: 12px; }
  }

  @media (max-width: 480px) {
    .rs-page { padding: 16px 14px; }
    .rs-stats { grid-template-columns: 1fr 1fr; gap: 10px; }
    .rs-referrer-stats { gap: 14px; }
    .rs-referrer-stats p:first-child { font-size: 18px !important; }
  }
`;

function Toggle({ enabled, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      style={{
        width: 44,
        height: 24,
        borderRadius: 12,
        background: enabled ? "#f97316" : "#94a3b8",
        border: enabled ? "1px solid #ea580c" : "1px solid #64748b",
        cursor: "pointer",
        position: "relative",
        transition: "background 0.2s ease",
        flexShrink: 0,
        padding: 0,
        outline: "none",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: enabled ? 22 : 2,
          width: 20,
          height: 20,
          borderRadius: "50%",
          background: "#fff",
          transition: "left 0.2s ease",
          boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
        }}
      />
    </button>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: "13px 17px", boxShadow: "0 4px 14px rgba(0,0,0,0.09)", minWidth: 195 }}>
        <p style={{ fontWeight: 700, fontSize: 16, color: "#1f2937", margin: "0 0 8px 0" }}>{label}</p>
        <p style={{ fontSize: 14, color: "#3b82f6", margin: "0 0 5px 0" }}>Total Referrals : {payload[0]?.value}</p>
        <p style={{ fontSize: 14, color: "#f97316", margin: 0 }}>Conversions : {payload[1]?.value}</p>
      </div>
    );
  }
  return null;
}

function CustomLegend() {
  return (
    <div style={{ display: "flex", gap: 32, justifyContent: "center", marginTop: 18, flexWrap: "wrap" }}>
      {[{ color: "#3b82f6", label: "Total Referrals" }, { color: "#f97316", label: "Conversions" }].map(({ color, label }) => (
        <span key={label} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16 }}>
          <span style={{ display: "inline-block", width: 34, height: 3, background: color, borderRadius: 2 }} />
          <span style={{ color }}>{label}</span>
        </span>
      ))}
    </div>
  );
}

function BarLegend() {
  return (
    <div style={{ display: "flex", gap: 32, justifyContent: "center", marginTop: 18 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, color: "#374151" }}>
        <span style={{ display: "inline-block", width: 22, height: 22, background: "#10b981", borderRadius: 4 }} />
        Coupons Generated
      </span>
    </div>
  );
}

export default function ReferralSystem() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("general");

  // General Referral Settings
  const [generalEnabled, setGeneralEnabled] = useState(true);
  const [generalDiscountType, setGeneralDiscountType] = useState("Percentage (%)");
  const [generalDiscountValue, setGeneralDiscountValue] = useState(5);
  const [generalRewardType, setGeneralRewardType] = useState("Points");
  const [generalRewardValue, setGeneralRewardValue] = useState(100);

  // Product Referral Settings
  const [productEnabled, setProductEnabled] = useState(true);
  const [productDiscountType, setProductDiscountType] = useState("Percentage (%)");
  const [productDiscountValue, setProductDiscountValue] = useState(0);

  // Product Referrer Reward: ONLY ONE can be activated at a time: "percentage" or "fixed"
  const [productRewardType, setProductRewardType] = useState("percentage"); // "percentage" | "fixed"
  const [productRewardPercent, setProductRewardPercent] = useState(5); // % of product price
  const [productRewardFixed, setProductRewardFixed] = useState(25); // AED fixed amount

  const [isSavingGeneral, setIsSavingGeneral] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  const [referralData, setReferralData] = useState([]);
  const [referralStats, setReferralStats] = useState({ referrals: 0, conversions: 0, revenue: 0, activeCoupons: 0 });
  const [activeReferrers, setActiveReferrers] = useState(0);
  const [couponsDistributed, setCouponsDistributed] = useState(0);
  const [allReferrers, setAllReferrers] = useState([]);

  useEffect(() => {
    // Load Settings
    referralsAPI.getSettings().then((s) => {
      if (s) {
        setGeneralEnabled(s.generalEnabled !== false);
        setGeneralDiscountType(s.customerDiscountType || "Percentage (%)");
        setGeneralDiscountValue(s.customerDiscountValue !== undefined ? s.customerDiscountValue : 5);
        setGeneralRewardType(s.referrerRewardType || "Points");
        setGeneralRewardValue(s.referrerRewardValue !== undefined ? s.referrerRewardValue : 100);

        setProductEnabled(s.productEnabled !== false);
        setProductDiscountType(s.productCustomerDiscountType || "Percentage (%)");
        setProductDiscountValue(s.productCustomerDiscountValue !== undefined ? s.productCustomerDiscountValue : 0);

        const isFix = String(s.productReferrerRewardType || "").toLowerCase().includes("fix");
        setProductRewardType(isFix ? "fixed" : "percentage");
        if (isFix) {
          setProductRewardFixed(s.productReferrerRewardValue !== undefined ? s.productReferrerRewardValue : 25);
        } else {
          setProductRewardPercent(s.productReferrerRewardValue !== undefined ? s.productReferrerRewardValue : 5);
        }
      }
    }).catch(console.error);

    dashboardAPI.getAdminStats().then((response) => {
      const referrals = response?.stats?.referrals || 0;
      const conversionCount = (response?.charts?.referrals || []).reduce((sum, month) => sum + (month.conversions || 0), 0);
      setReferralStats(prev => ({
        referrals: referrals || prev.referrals,
        conversions: conversionCount || prev.conversions,
        revenue: response?.stats?.referralRevenue || prev.revenue,
        activeCoupons: response?.stats?.activeCoupons || prev.activeCoupons,
      }));
      if (response?.charts?.referrals && response.charts.referrals.length > 0) {
        setReferralData((response.charts.referrals || []).map((month) => ({
          month: month._id,
          referrals: month.totalReferrals || 0,
          conversions: month.conversions || 0,
          coupons: month.coupons || 0,
        })));
      }
    }).catch(() => {});

    referralsAPI.getAll().then((res) => {
      if (Array.isArray(res) && res.length > 0) {
        setActiveReferrers(res.filter(r => r.status === "active").length || res.length);
        const totalCoupons = res.reduce((sum, r) => sum + (r.earnedCoupons || 0), 0);
        setCouponsDistributed(totalCoupons);
        const totalReferrals = res.reduce((sum, r) => sum + (r.referrals || 0), 0);
        const totalConversions = res.reduce((sum, r) => sum + (r.conversions || 0), 0);
        const totalRewards = res.reduce((sum, r) => sum + (r.rewardNum || (typeof r.reward === "number" ? r.reward : 0) || 0), 0);

        setReferralStats(prev => ({
          referrals: totalReferrals || prev.referrals,
          conversions: totalConversions || prev.conversions,
          revenue: totalRewards || prev.revenue,
          activeCoupons: totalCoupons || prev.activeCoupons,
        }));

        setAllReferrers(res);
      }
    }).catch(console.error);
  }, []);

  const topReferrers = useMemo(() => {
    if (!Array.isArray(allReferrers) || allReferrers.length === 0) return [];
    const isProduct = activeTab === "product";
    const mapped = allReferrers.map((r) => {
      const count = isProduct
        ? Number(r.productReferrals || 0)
        : Number(r.generalReferrals !== undefined ? r.generalReferrals : r.referrals || 0);
      const conversions = isProduct
        ? Number(r.productConversions || 0)
        : Number(r.generalConversions !== undefined ? r.generalConversions : r.conversions || 0);
      const coupons = isProduct
        ? Number(r.productCoupons || 0)
        : Number(r.generalCoupons !== undefined ? r.generalCoupons : r.earnedCoupons || 0);
      const earned = isProduct
        ? Number(r.productReferralPoints || 0)
        : Number(r.generalReferralPoints || 0);
      const conversionRate = count > 0 ? Math.min(100, Math.round((conversions / count) * 100)) : 0;

      return {
        id: r.id || r._id,
        name: r.name || "Referrer",
        code: r.code || "",
        referrals: count,
        coupons,
        earned,
        conversion: conversionRate,
      };
    });

    const withActivity = mapped.filter((m) => m.referrals > 0);

    return [...withActivity]
      .sort((a, b) => {
        if (b.referrals !== a.referrals) return b.referrals - a.referrals;
        if (b.earned !== a.earned) return b.earned - a.earned;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 5);
  }, [allReferrers, activeTab]);

  const handleToggleGeneral = async () => {
    const nextVal = !generalEnabled;
    setGeneralEnabled(nextVal);
    try {
      await referralsAPI.updateSettings({ generalEnabled: nextVal });
      toast.success(`General referrals ${nextVal ? "enabled" : "disabled"}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleProduct = async () => {
    const nextVal = !productEnabled;
    setProductEnabled(nextVal);
    try {
      await referralsAPI.updateSettings({ productEnabled: nextVal });
      toast.success(`Product referrals ${nextVal ? "enabled" : "disabled"}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveGeneral = async () => {
    setIsSavingGeneral(true);
    try {
      await referralsAPI.updateSettings({
        generalEnabled,
        customerDiscountType: generalDiscountType,
        customerDiscountValue: Number(generalDiscountValue) || 0,
        referrerRewardType: generalRewardType,
        referrerRewardValue: Number(generalRewardValue) || 0,
      });
      toast.success("General referral settings saved successfully!");
    } catch (err) {
      toast.error(err.message || "Failed to save general settings");
    } finally {
      setIsSavingGeneral(false);
    }
  };

  const handleSaveProduct = async () => {
    setIsSavingProduct(true);
    try {
      const activeValue = productRewardType === "fixed" ? (Number(productRewardFixed) || 0) : (Number(productRewardPercent) || 0);
      await referralsAPI.updateSettings({
        productEnabled,
        productCustomerDiscountType: productDiscountType,
        productCustomerDiscountValue: Number(productDiscountValue) || 0,
        productReferrerRewardType: productRewardType, // "percentage" or "fixed"
        productReferrerRewardValue: activeValue,
      });
      toast.success("Product referral settings saved successfully!");
    } catch (err) {
      toast.error(err.message || "Failed to save product settings");
    } finally {
      setIsSavingProduct(false);
    }
  };

  return (
    <>
      <style>{styles}</style>
      <div className="rs-page">

        {/* PAGE HEADER */}
        <div style={{ marginBottom: 30 }}>
          <h1 style={{ fontSize: 32, fontWeight: 700, color: "#1a1a2e", margin: 0 }}>Referral System</h1>
          <p style={{ color: "#6b7280", marginTop: 6, fontSize: 16 }}>Configure and monitor automated referral rewards</p>
        </div>

        {/* OVERVIEW BOX */}
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: "26px 30px", marginBottom: 30 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 15 }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L13.5 8.5L20 10L13.5 11.5L12 18L10.5 11.5L4 10L10.5 8.5L12 2Z" fill="#3b82f6" />
              <path d="M19 15L19.8 17.2L22 18L19.8 18.8L19 21L18.2 18.8L16 18L18.2 17.2L19 15Z" fill="#3b82f6" opacity="0.5" />
            </svg>
            <h3 style={{ color: "#3b82f6", fontWeight: 700, fontSize: 17, margin: 0 }}>Referral System Overview</h3>
          </div>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 13px 0", display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { label: "Auto-Generated Codes:", desc: "Customers automatically get unique referral codes when they register" },
              { label: "Customer Sharing:", desc: "Customers share their codes to bring in new customers who get discounts" },
              { label: "Product-Specific Referrals:", desc: "Customers can share product links and earn a percentage or fixed AED reward per sale" },
              { label: "Admin-Controlled Activation:", desc: "Enable or disable general and product referrals at any time" },
            ].map((item, i) => (
              <li key={i} style={{ fontSize: 14.5 }}>
                <span style={{ color: "#374151", fontWeight: 700 }}>✓ {item.label}</span>
                <span style={{ color: "#6b7280" }}> {item.desc}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* STATS */}
        <div className="rs-stats">
          <StatCard title="Total Referrals" value={String(referralStats.referrals)} sub="From backend" subColor="#10b981"
            icon={<svg width="38" height="38" viewBox="0 0 24 24" fill="none">
              <circle cx="9" cy="7" r="3" stroke="#3b82f6" strokeWidth="1.5" fill="none"/>
              <circle cx="16" cy="8" r="2.5" stroke="#3b82f6" strokeWidth="1.5" fill="none" opacity="0.5"/>
              <path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
              <path d="M16 13c2.2 0 4 1.8 4 4" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.5"/>
            </svg>}
          />
          <StatCard title="Active Referrers" value={String(activeReferrers)} sub="Active referrers" subColor="#10b981"
            icon={<svg width="38" height="38" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="10" width="4" height="10" rx="1" fill="#f97316" opacity="0.4"/>
              <rect x="10" y="6" width="4" height="14" rx="1" fill="#f97316" opacity="0.7"/>
              <rect x="16" y="2" width="4" height="18" rx="1" fill="#f97316"/>
            </svg>}
          />
          <StatCard title="Conversion Rate" value={`${referralStats.referrals ? ((referralStats.conversions / referralStats.referrals) * 100).toFixed(1) : 0}%`} sub="Calculated from rewards" subColor="#10b981"
            icon={<svg width="38" height="38" viewBox="0 0 24 24" fill="none">
              <polyline points="3,17 8,12 12,14 17,7 21,9" stroke="#10b981" strokeWidth="2" fill="none" strokeLinecap="round"/>
              <polyline points="17,7 21,7 21,11" stroke="#10b981" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>}
          />
          <StatCard title="Coupons Distributed" value={String(couponsDistributed || referralStats.activeCoupons || 0)} sub="Reward coupons" subColor="#10b981"
            icon={<svg width="38" height="38" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="#3b82f6" strokeWidth="1.5" fill="none"/>
              <path d="M9 12l2 2 4-4" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>}
          />
          <StatCard title="Coupon Value" value={`AED ${referralStats.revenue.toLocaleString()}`} sub="Referral rewards" subColor="#6b7280"
            icon={<svg width="38" height="38" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.5"/>
              <text x="12" y="16.5" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#f59e0b">AED</text>
            </svg>}
          />
        </div>

        {/* CHARTS */}
        <div className="rs-charts">
          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "26px 30px" }}>
            <h3 style={{ fontWeight: 700, color: "#1f2937", fontSize: 17, marginBottom: 20, marginTop: 0 }}>Referral Trends</h3>
            <ResponsiveContainer width="100%" height={285}>
              <LineChart data={referralData} margin={{ top: 5, right: 10, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 13, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 13, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" dataKey="referrals" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 4.5, fill: "#3b82f6" }} />
                <Line type="monotone" dataKey="conversions" stroke="#f97316" strokeWidth={2.5} dot={{ r: 4.5, fill: "#f97316" }} />
              </LineChart>
            </ResponsiveContainer>
            <CustomLegend />
          </div>

          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "26px 30px" }}>
            <h3 style={{ fontWeight: 700, color: "#1f2937", fontSize: 17, marginBottom: 20, marginTop: 0 }}>Coupons Earned</h3>
            <ResponsiveContainer width="100%" height={285}>
              <BarChart data={referralData} margin={{ top: 5, right: 10, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 13, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 13, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e5e7eb", fontSize: 15, padding: "12px 16px" }} formatter={(value) => [value, "Coupons Generated"]} />
                <Bar dataKey="coupons" name="Coupons Generated" fill="#10b981" radius={[0, 0, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <BarLegend />
          </div>
        </div>

        {/* REFERRAL CONFIGURATION */}
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "30px", marginBottom: 30 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 5 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="3" stroke="#f97316" strokeWidth="1.5"/>
              <path d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            <h3 style={{ fontWeight: 700, fontSize: 18, color: "#1f2937", margin: 0 }}>Referral Configuration</h3>
          </div>
          <p style={{ fontSize: 14, color: "#6b7280", marginBottom: 22, marginTop: 5 }}>Configure automated reward rules for the ecommerce platform</p>

          {/* Tabs */}
          <div style={{ display: "inline-flex", marginBottom: 24, border: "1.5px solid #d1d5db", borderRadius: 20, overflow: "hidden", width: "fit-content" }}>
            {["general", "product"].map((tab, i) => (
              <button key={tab} type="button" onClick={() => setActiveTab(tab)} style={{
                padding: "8px 20px", fontSize: 13.5,
                fontWeight: activeTab === tab ? 700 : 500,
                background: activeTab === tab ? "#f97316" : "#fff",
                border: "none",
                borderLeft: i === 1 ? "1.5px solid #d1d5db" : "none",
                color: activeTab === tab ? "#fff" : "#6b7280",
                cursor: "pointer",
                transition: "all 0.2s ease"
              }}>
                {tab === "general" ? "General Referrals" : "Product Referrals"}
              </button>
            ))}
          </div>

          {activeTab === "general" ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, background: "#f8fafc", padding: "16px 20px", borderRadius: 12 }}>
                <div>
                  <p style={{ fontWeight: 700, fontSize: 16, color: "#1f2937", margin: 0 }}>Enable General Referrals</p>
                  <p style={{ fontSize: 13.5, color: "#6b7280", margin: "4px 0 0 0" }}>Rewards for customers who refer friends that register and purchase</p>
                </div>
                <Toggle enabled={generalEnabled} onToggle={handleToggleGeneral} />
              </div>

              {generalEnabled && (
                <>
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: "20px 24px", marginBottom: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 17 }}>
                      <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
                        <circle cx="9" cy="7" r="3" stroke="#10b981" strokeWidth="1.5" fill="none"/>
                        <path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                        <circle cx="17" cy="9" r="2" stroke="#10b981" strokeWidth="1.5" fill="none"/>
                        <path d="M17 15c1.7 0 3 1.3 3 3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                      </svg>
                      <span style={{ color: "#10b981", fontWeight: 600, fontSize: 16 }}>Customer Discount (for people using the code)</span>
                    </div>
                    <div className="rs-form-grid">
                      <div>
                        <label style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>Discount Type</label>
                        <select
                          value={generalDiscountType}
                          onChange={(e) => setGeneralDiscountType(e.target.value)}
                          style={{ width: "100%", border: "1px solid #d1fae5", borderRadius: 9, padding: "11px 14px", marginTop: 6, fontSize: 14.5, background: "#fff", color: "#1f2937" }}
                        >
                          <option value="Percentage (%)">Percentage (%)</option>
                          <option value="Fixed Amount (AED)">Fixed Amount (AED)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>Discount Value</label>
                        <input
                          value={generalDiscountValue}
                          onChange={(e) => setGeneralDiscountValue(e.target.value)}
                          style={{ width: "100%", border: "1px solid #d1fae5", borderRadius: 9, padding: "11px 14px", marginTop: 6, fontSize: 14.5, boxSizing: "border-box" }}
                          type="number"
                          min="0"
                        />
                      </div>
                    </div>
                  </div>

                  <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 12, padding: "20px 24px", marginBottom: 26 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 17 }}>
                      <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
                        <rect x="3" y="8" width="18" height="13" rx="2" stroke="#f97316" strokeWidth="1.5" fill="none"/>
                        <path d="M12 8V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3v2" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                        <path d="M12 8V6a3 3 0 0 1 3-3 3 3 0 0 1 3 3v2" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                        <line x1="12" y1="13" x2="12" y2="17" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="10" y1="15" x2="14" y2="15" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                      <span style={{ color: "#f97316", fontWeight: 600, fontSize: 16 }}>Referrer Reward (Points earned per referral)</span>
                    </div>
                    <div className="rs-form-grid">
                      <div>
                        <label style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>Reward Type</label>
                        <select
                          value={generalRewardType}
                          onChange={(e) => setGeneralRewardType(e.target.value)}
                          style={{ width: "100%", border: "1px solid #fed7aa", borderRadius: 9, padding: "11px 14px", marginTop: 6, fontSize: 14.5, background: "#fff", color: "#1f2937" }}
                        >
                          <option value="Points">Points</option>
                          <option value="Fixed Amount (AED)">Fixed Amount (AED)</option>
                          <option value="Percentage (%)">Percentage (%)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>Referral Points per Referral</label>
                        <input
                          value={generalRewardValue}
                          onChange={(e) => setGeneralRewardValue(e.target.value)}
                          style={{ width: "100%", border: "1px solid #fed7aa", borderRadius: 9, padding: "11px 14px", marginTop: 6, fontSize: 14.5, boxSizing: "border-box" }}
                          type="number"
                          min="0"
                          placeholder="e.g. 100"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  disabled={isSavingGeneral}
                  onClick={handleSaveGeneral}
                  style={{
                    background: "#f97316",
                    color: "#fff",
                    border: "none",
                    borderRadius: 10,
                    padding: "10px 24px",
                    fontWeight: 700,
                    fontSize: 14,
                    cursor: isSavingGeneral ? "not-allowed" : "pointer",
                    opacity: isSavingGeneral ? 0.7 : 1,
                    boxShadow: "0 2px 6px rgba(249,115,22,0.3)"
                  }}
                >
                  {isSavingGeneral ? "Saving..." : "Save General Settings"}
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Product-Specific Referrals Header & Toggle */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, background: "#f8fafc", padding: "16px 20px", borderRadius: 12 }}>
                <div>
                  <p style={{ fontWeight: 700, fontSize: 16, color: "#1f2937", margin: 0 }}>Enable Product-Specific Referrals</p>
                  <p style={{ fontSize: 13.5, color: "#6b7280", margin: "4px 0 0 0" }}>Rewards for customers who share specific product links when friends purchase</p>
                </div>
                <Toggle enabled={productEnabled} onToggle={handleToggleProduct} />
              </div>

              {productEnabled && (
                <>
                  {/* Default Customer Discount */}
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: "20px 24px", marginBottom: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 17 }}>
                      <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
                        <circle cx="9" cy="7" r="3" stroke="#10b981" strokeWidth="1.5" fill="none"/>
                        <path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                        <circle cx="17" cy="9" r="2" stroke="#10b981" strokeWidth="1.5" fill="none"/>
                        <path d="M17 15c1.7 0 3 1.3 3 3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                      </svg>
                      <span style={{ color: "#10b981", fontWeight: 600, fontSize: 16 }}>Default Customer Discount (per product)</span>
                    </div>
                    <div className="rs-form-grid">
                      <div>
                        <label style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>Discount Type</label>
                        <select
                          value={productDiscountType}
                          onChange={(e) => setProductDiscountType(e.target.value)}
                          style={{ width: "100%", border: "1px solid #d1fae5", borderRadius: 9, padding: "11px 14px", marginTop: 6, fontSize: 14.5, background: "#fff", color: "#1f2937" }}
                        >
                          <option value="Percentage (%)">Percentage (%)</option>
                          <option value="Fixed Amount (AED)">Fixed Amount (AED)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 13.5, color: "#374151", fontWeight: 500 }}>Discount Value</label>
                        <input
                          value={productDiscountValue}
                          onChange={(e) => setProductDiscountValue(e.target.value)}
                          style={{ width: "100%", border: "1px solid #d1fae5", borderRadius: 9, padding: "11px 14px", marginTop: 6, fontSize: 14.5, boxSizing: "border-box" }}
                          type="number"
                          min="0"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Referrer Reward: Either Percentage OR Fixed Amount (Only one active at a time) */}
                  <div style={{ background: "#fff7ed", border: "1.5px solid #fed7aa", borderRadius: 14, padding: "24px", marginBottom: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                        <rect x="3" y="8" width="18" height="13" rx="2" stroke="#f97316" strokeWidth="1.5" fill="none"/>
                        <path d="M12 8V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3v2" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                        <path d="M12 8V6a3 3 0 0 1 3-3 3 3 0 0 1 3 3v2" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                        <line x1="12" y1="13" x2="12" y2="17" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="10" y1="15" x2="14" y2="15" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                      <div>
                        <h4 style={{ color: "#c2410c", fontWeight: 700, fontSize: 16.5, margin: 0 }}>
                          Referrer Reward Mode (Per Product Sale)
                        </h4>
                        <p style={{ margin: "2px 0 0 0", fontSize: 13, color: "#9a3412" }}>
                          Choose whether the referrer gets a <strong>Percentage (%)</strong> of the product price or a <strong>Fixed Amount (AED)</strong>. Only one is active at a time.
                        </p>
                      </div>
                    </div>

                    {/* Mode Selector Buttons */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 16, marginBottom: 20 }}>
                      <button
                        type="button"
                        onClick={() => setProductRewardType("percentage")}
                        style={{
                          padding: "16px 18px",
                          borderRadius: 12,
                          border: productRewardType === "percentage" ? "2.5px solid #f97316" : "1.5px solid #e5e7eb",
                          background: productRewardType === "percentage" ? "#fff" : "#fbfbfb",
                          cursor: "pointer",
                          textAlign: "left",
                          boxShadow: productRewardType === "percentage" ? "0 4px 14px rgba(249,115,22,0.15)" : "none",
                          transition: "all 0.2s ease"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: productRewardType === "percentage" ? "#ea580c" : "#374151" }}>
                            Percentage (%) of Price
                          </span>
                          {productRewardType === "percentage" ? (
                            <span style={{ background: "#ea580c", color: "#fff", fontSize: 10.5, fontWeight: 800, padding: "3px 9px", borderRadius: 10, letterSpacing: 0.5 }}>
                              ✓ ACTIVE
                            </span>
                          ) : (
                            <span style={{ color: "#9ca3af", fontSize: 12 }}>Click to activate</span>
                          )}
                        </div>
                        <p style={{ margin: 0, fontSize: 12.5, color: "#6b7280", lineHeight: 1.4 }}>
                          Referrer earns a percentage of the referred product's price for each purchase.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setProductRewardType("fixed")}
                        style={{
                          padding: "16px 18px",
                          borderRadius: 12,
                          border: productRewardType === "fixed" ? "2.5px solid #f97316" : "1.5px solid #e5e7eb",
                          background: productRewardType === "fixed" ? "#fff" : "#fbfbfb",
                          cursor: "pointer",
                          textAlign: "left",
                          boxShadow: productRewardType === "fixed" ? "0 4px 14px rgba(249,115,22,0.15)" : "none",
                          transition: "all 0.2s ease"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: productRewardType === "fixed" ? "#ea580c" : "#374151" }}>
                            Fixed Amount (AED)
                          </span>
                          {productRewardType === "fixed" ? (
                            <span style={{ background: "#ea580c", color: "#fff", fontSize: 10.5, fontWeight: 800, padding: "3px 9px", borderRadius: 10, letterSpacing: 0.5 }}>
                              ✓ ACTIVE
                            </span>
                          ) : (
                            <span style={{ color: "#9ca3af", fontSize: 12 }}>Click to activate</span>
                          )}
                        </div>
                        <p style={{ margin: 0, fontSize: 12.5, color: "#6b7280", lineHeight: 1.4 }}>
                          Referrer earns a flat fixed AED reward for each product unit purchased.
                        </p>
                      </button>
                    </div>

                    {/* Active Reward Input Field */}
                    {productRewardType === "percentage" ? (
                      <div style={{ background: "#fff", border: "1px solid #fed7aa", borderRadius: 10, padding: "18px 20px" }}>
                        <label style={{ fontSize: 14, color: "#1f2937", fontWeight: 700, display: "block", marginBottom: 6 }}>
                          Reward Percentage (% of product selling price)
                        </label>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, maxWidth: 320 }}>
                          <input
                            value={productRewardPercent}
                            onChange={(e) => setProductRewardPercent(e.target.value)}
                            style={{
                              flex: 1,
                              border: "1.5px solid #fdba74",
                              borderRadius: 8,
                              padding: "10px 14px",
                              fontSize: 16,
                              fontWeight: 700,
                              color: "#ea580c",
                              boxSizing: "border-box"
                            }}
                            type="number"
                            min="0"
                            max="100"
                            placeholder="e.g. 5"
                          />
                          <span style={{ fontWeight: 800, fontSize: 16, color: "#ea580c" }}>%</span>
                        </div>
                        <p style={{ fontSize: 12.5, color: "#6b7280", margin: "8px 0 0 0" }}>
                          ℹ️ Example: If set to <strong>{productRewardPercent || 5}%</strong>, when a friend buys an item priced at AED 200, the referrer earns <strong>AED {((200 * (Number(productRewardPercent) || 5)) / 100).toFixed(2)}</strong> in referral points.
                        </p>
                      </div>
                    ) : (
                      <div style={{ background: "#fff", border: "1px solid #fed7aa", borderRadius: 10, padding: "18px 20px" }}>
                        <label style={{ fontSize: 14, color: "#1f2937", fontWeight: 700, display: "block", marginBottom: 6 }}>
                          Fixed Reward Amount (AED per item purchased)
                        </label>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, maxWidth: 320 }}>
                          <span style={{ fontWeight: 800, fontSize: 14.5, color: "#ea580c" }}>AED</span>
                          <input
                            value={productRewardFixed}
                            onChange={(e) => setProductRewardFixed(e.target.value)}
                            style={{
                              flex: 1,
                              border: "1.5px solid #fdba74",
                              borderRadius: 8,
                              padding: "10px 14px",
                              fontSize: 16,
                              fontWeight: 700,
                              color: "#ea580c",
                              boxSizing: "border-box"
                            }}
                            type="number"
                            min="0"
                            placeholder="e.g. 25"
                          />
                        </div>
                        <p style={{ fontSize: 12.5, color: "#6b7280", margin: "8px 0 0 0" }}>
                          ℹ️ Example: If set to <strong>AED {productRewardFixed || 25}</strong>, when a friend purchases 2 units of this product, the referrer earns <strong>AED {((Number(productRewardFixed) || 25) * 2).toFixed(2)}</strong> in referral points.
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  disabled={isSavingProduct}
                  onClick={handleSaveProduct}
                  style={{
                    background: "#f97316",
                    color: "#fff",
                    border: "none",
                    borderRadius: 10,
                    padding: "10px 24px",
                    fontWeight: 700,
                    fontSize: 14,
                    cursor: isSavingProduct ? "not-allowed" : "pointer",
                    opacity: isSavingProduct ? 0.7 : 1,
                    boxShadow: "0 2px 6px rgba(249,115,22,0.3)"
                  }}
                >
                  {isSavingProduct ? "Saving..." : "Save Product Settings"}
                </button>
              </div>
            </>
          )}
        </div>

        {/* TOP REFERRERS */}
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "30px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3 style={{ fontWeight: 700, fontSize: 18, color: "#1f2937", margin: 0 }}>
                {activeTab === "product" ? "Top Product Referrers" : "Top General / Website Referrers"}
              </h3>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: 999,
                  background: activeTab === "product" ? "#f3e8ff" : "#fff7ed",
                  color: activeTab === "product" ? "#7e22ce" : "#c2410c",
                  border: activeTab === "product" ? "1px solid #d8b4fe" : "1px solid #fed7aa",
                }}
              >
                {activeTab === "product" ? "Product Referrals" : "General Referrals"}
              </span>
            </div>
            <span onClick={() => navigate("/referrers")} style={{ fontSize: 14.5, color: "#3b82f6", cursor: "pointer" }}>View All Referrers</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            {topReferrers.length === 0 ? (
              <div style={{ textAlign: "center", padding: "32px 16px", color: "#9ca3af", fontSize: 14 }}>
                {activeTab === "product"
                  ? "No product referrals recorded yet."
                  : "No general/website referrals recorded yet."}
              </div>
            ) : (
              topReferrers.map((user, index) => (
                <div key={user.id || index} className="rs-referrer-row" style={{ borderBottom: index < topReferrers.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                  <div style={{ width: 42, height: 42, borderRadius: "50%", background: activeTab === "product" ? "#9333ea" : "#f97316", color: "#fff", fontWeight: 700, fontSize: 13.5, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    #{index + 1}
                  </div>
                  <div style={{ flex: 1, minWidth: 100 }}>
                    <p style={{ fontWeight: 600, fontSize: 16, color: "#1f2937", margin: 0 }}>{user.name}</p>
                    <p style={{ fontSize: 12.5, color: "#9ca3af", margin: "3px 0 0 0", letterSpacing: 0.5 }}>{user.code}</p>
                  </div>
                  <div className="rs-referrer-stats">
                    <div style={{ textAlign: "center" }}>
                      <p style={{ fontWeight: 700, fontSize: 23, color: "#1f2937", margin: 0 }}>{user.referrals}</p>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "3px 0 0 0" }}>
                        {activeTab === "product" ? "Product Referrals" : "Website Referrals"}
                      </p>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <p style={{ fontWeight: 700, fontSize: 23, color: "#10b981", margin: 0 }}>
                        AED {Number(user.earned || 0).toFixed(2)}
                      </p>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "3px 0 0 0" }}>Rewards Earned</p>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <p style={{ fontWeight: 700, fontSize: 23, color: "#3b82f6", margin: 0 }}>{user.conversion}%</p>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "3px 0 0 0" }}>Conversion</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </>
  );
}

function StatCard({ title, value, sub, icon, subColor }) {
  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "20px 22px", display: "flex", flexDirection: "column", gap: 8 }}>
      <p style={{ fontSize: 13.5, color: "#6b7280", margin: 0 }}>{title}</p>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h2 style={{ fontSize: 30, fontWeight: 700, color: "#1f2937", margin: 0 }}>{value}</h2>
          {sub && <p style={{ fontSize: 12.5, color: subColor || "#6b7280", margin: "5px 0 0 0" }}>{sub}</p>}
        </div>
        <div style={{ marginTop: 2 }}>{icon}</div>
      </div>
    </div>
  );
}
