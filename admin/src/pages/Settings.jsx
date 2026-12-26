import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { settingsAPI } from "../services/api";

function CustomSelect({ label, options, value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} style={{ position: "relative", minWidth: 200, opacity: disabled ? 0.7 : 1 }}>
      {label && <div style={{ fontSize: 15, color: "#888", marginBottom: 8, fontWeight: 500 }}>{label}</div>}
      <div
        onClick={() => {
          if (!disabled) setOpen(!open);
        }}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          border: "1px solid #e0e0e0",
          borderRadius: 11,
          padding: "14px 18px",
          background: disabled ? "#f9fafb" : "#fff",
          cursor: disabled ? "not-allowed" : "pointer",
          fontSize: 15,
          color: "#333",
          userSelect: "none",
        }}
      >
        <span style={{ fontWeight: 500 }}>{value}</span>
        {!disabled && (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#aaa" strokeWidth="2">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        )}
      </div>
      {open && !disabled && (
        <div
          className="admin-dropdown-scroll"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            background: "#fff",
            border: "1px solid #e8e8e8",
            borderRadius: 12,
            boxShadow: "0 8px 24px rgba(0,0,0,0.10)",
            zIndex: 999,
            maxHeight: 240,
            overflowY: "auto",
          }}
        >
          {options.map((opt) => (
            <div
              key={opt}
              onClick={() => {
                onChange(opt);
                setOpen(false);
              }}
              style={{
                padding: "12px 18px",
                fontSize: 14,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: value === opt ? "#fff8ee" : "#fff",
                color: value === opt ? "#e07b00" : "#333",
                fontWeight: value === opt ? 600 : 400,
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) => {
                if (value !== opt) e.currentTarget.style.background = "#f7f7f7";
              }}
              onMouseLeave={(e) => {
                if (value !== opt) e.currentTarget.style.background = "#fff";
              }}
            >
              <span>{opt}</span>
              {value === opt && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e07b00" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Toggle({ checked, onChange }) {
  return (
    <div
      onClick={() => onChange(!checked)}
      style={{
        width: 50,
        height: 28,
        borderRadius: 14,
        cursor: "pointer",
        background: checked ? "#f97316" : "#d1d5db",
        position: "relative",
        transition: "background 0.2s",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 3,
          left: checked ? 25 : 3,
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: "#fff",
          boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
          transition: "left 0.2s",
        }}
      />
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #f0f0f0",
        borderRadius: 16,
        padding: "32px 36px",
        marginBottom: 24,
        boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function OrangeBtn({ children, small, onClick, icon, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        background: "#f97316",
        color: "#fff",
        border: "none",
        borderRadius: 10,
        padding: small ? "10px 20px" : "13px 26px",
        fontSize: small ? 14 : 15,
        fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.6 : 1,
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        boxShadow: "0 2px 6px rgba(249,115,22,0.2)",
      }}
    >
      {icon && <span>{icon}</span>}
      {children}
    </button>
  );
}

function InputField({ label, value, onChange, placeholder = "", type = "text" }) {
  return (
    <div>
      {label && <div style={{ fontSize: 14, color: "#6b7280", marginBottom: 6, fontWeight: 500 }}>{label}</div>}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: "100%",
          border: "1px solid #e5e7eb",
          borderRadius: 10,
          padding: "12px 16px",
          fontSize: 15,
          color: "#111827",
          outline: "none",
          boxSizing: "border-box",
          background: "#fff",
        }}
      />
    </div>
  );
}

function Divider() {
  return <div style={{ borderTop: "1px solid #f3f4f6", margin: "20px 0" }} />;
}

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // General Settings
  const [platformName, setPlatformName] = useState("NAASHYOL");
  const [supportEmail, setSupportEmail] = useState("support@naashyol.com");
  const [language, setLanguage] = useState("English");
  const [timezone, setTimezone] = useState("Asia/Dubai (GST +04:00)");
  const [maintenance, setMaintenance] = useState(false);

  // Single VAT / Tax Rate Configuration
  const [taxRate, setTaxRate] = useState("5");

  // Rewards Point Conversion Rate (AED value of 1 Reward Point) & Toggle
  const [rewardPointsEnabled, setRewardPointsEnabled] = useState(true);
  const [rewardPointValue, setRewardPointValue] = useState("1");

  // Cash on Delivery & Shipping Rules
  const [codOn, setCodOn] = useState(true);
  const [codCharge, setCodCharge] = useState("0");
  const [shippingOn, setShippingOn] = useState(true);
  const [shippingCharge, setShippingCharge] = useState("10");
  const [freeShippingThreshold, setFreeShippingThreshold] = useState("100");
  const [customerShippingPercentage, setCustomerShippingPercentage] = useState("100");
  const [minimumCheckoutValue, setMinimumCheckoutValue] = useState("0");

  // Security & GDPR
  const [gdpr, setGdpr] = useState(true);

  const TIMEZONE_OPTIONS = [
    "Asia/Dubai (GST +04:00)",
    "Asia/Kolkata (IST +05:30)",
    "UTC",
    "America/New_York (EST -05:00)",
    "Europe/London (GMT +00:00)",
    "Asia/Singapore (SGT +08:00)",
    "Asia/Tokyo (JST +09:00)",
  ];

  useEffect(() => {
    settingsAPI
      .get()
      .then((res) => {
        if (!res) return;
        if (res.platformName !== undefined) setPlatformName(res.platformName);
        if (res.supportEmail !== undefined || res.footerEmail !== undefined) {
          setSupportEmail(res.supportEmail || res.footerEmail || "");
        }
        if (res.language !== undefined) setLanguage(res.language);
        if (res.timezone !== undefined) setTimezone(res.timezone);
        if (res.maintenance !== undefined) setMaintenance(Boolean(res.maintenance));
        if (res.taxRate !== undefined) setTaxRate(String(res.taxRate));
        if (res.rewardPointsEnabled !== undefined) {
          setRewardPointsEnabled(res.rewardPointsEnabled !== false);
        }
        if (res.rewardPointValue !== undefined && Number(res.rewardPointValue) > 0) {
          setRewardPointValue(String(res.rewardPointValue));
        }
        if (res.codOn !== undefined) setCodOn(res.codOn !== false);
        if (res.codCharge !== undefined) setCodCharge(String(res.codCharge));
        if (res.shippingOn !== undefined) setShippingOn(res.shippingOn !== false);
        if (res.shippingCharge !== undefined) setShippingCharge(String(res.shippingCharge));
        if (res.freeShippingThreshold !== undefined) setFreeShippingThreshold(String(res.freeShippingThreshold));
        if (res.customerShippingPercentage !== undefined) {
          setCustomerShippingPercentage(String(res.customerShippingPercentage));
        }
        if (res.minimumCheckoutValue !== undefined) {
          setMinimumCheckoutValue(String(res.minimumCheckoutValue));
        }
        if (res.gdpr !== undefined) setGdpr(res.gdpr !== false);
      })
      .catch((err) =>
        toast.error("Failed to load settings: " + err.message, {
          id: "settings-load-error",
        })
      )
      .finally(() => setLoading(false));
  }, []);

  const handleSaveSettings = async () => {
    const parsedPointRate = Number(rewardPointValue);
    if (rewardPointsEnabled && (isNaN(parsedPointRate) || parsedPointRate <= 0)) {
      toast.error("Rewards point conversion rate must be greater than 0 AED");
      return;
    }
    const safePointRate = !isNaN(parsedPointRate) && parsedPointRate > 0 ? parsedPointRate : 1;
    const parsedShipPct = Number(customerShippingPercentage);
    if (isNaN(parsedShipPct) || parsedShipPct < 0 || parsedShipPct > 100) {
      toast.error("Customer shipping charge percentage must be between 0% and 100%");
      return;
    }
    const safeShipPct = Math.round(parsedShipPct * 100) / 100;
    const parsedMinCheckout = Number(minimumCheckoutValue);
    if (isNaN(parsedMinCheckout) || parsedMinCheckout < 0) {
      toast.error("Minimum checkout value must be 0 or greater");
      return;
    }
    const safeMinCheckout = Math.round(parsedMinCheckout * 100) / 100;
    setSaving(true);
    try {
      await settingsAPI.update({
        platformName,
        supportEmail,
        footerEmail: supportEmail,
        language: "English",
        currency: "AED",
        timezone,
        maintenance,
        taxRate: Number(taxRate) || 0,
        rewardPointsEnabled,
        rewardPointValue: safePointRate,
        codOn,
        codCharge: Number(codCharge) || 0,
        shippingOn,
        shippingCharge: Number(shippingCharge) || 0,
        freeShippingThreshold: Number(freeShippingThreshold) || 0,
        customerShippingPercentage: safeShipPct,
        minimumCheckoutValue: safeMinCheckout,
        gdpr,
      });
      toast.success("Settings saved successfully!");
    } catch (err) {
      toast.error("Failed to save settings: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "'Inter', sans-serif", padding: "40px 0" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "0 24px" }}>
        {/* Header */}
        <div style={{ marginBottom: 32, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h1 style={{ fontWeight: 800, fontSize: 30, color: "#0f172a", margin: 0 }}>System Settings</h1>
            <p style={{ fontSize: 14, color: "#64748b", marginTop: 4, margin: 0 }}>
              Manage general configuration, UAE tax rates, shipping rules, and security
            </p>
          </div>
          <OrangeBtn onClick={handleSaveSettings} disabled={saving}>
            {saving ? "Saving Changes..." : "Save All Settings"}
          </OrangeBtn>
        </div>

        {/* 1. General Settings */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: 19, color: "#0f172a", marginBottom: 20 }}>
            General Settings
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
            <InputField label="Platform Name" value={platformName} onChange={setPlatformName} />
            <InputField label="Support Email" value={supportEmail} onChange={setSupportEmail} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20, marginBottom: 20 }}>
            {/* Currency is fixed strictly to AED for UAE market */}
            <div>
              <div style={{ fontSize: 14, color: "#6b7280", marginBottom: 6, fontWeight: 500 }}>Currency (Fixed)</div>
              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: 10,
                  padding: "12px 16px",
                  background: "#f1f5f9",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#0f172a",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span>AED - UAE Dirham</span>
                <span style={{ fontSize: 11, background: "#e2e8f0", color: "#475569", padding: "2px 8px", borderRadius: 4 }}>
                  UAE Region
                </span>
              </div>
            </div>

            {/* Language English Only */}
            <CustomSelect
              label="Language"
              value="English (Only)"
              onChange={() => {}}
              options={["English (Only)"]}
              disabled={true}
            />

            {/* Timezone Change */}
            <CustomSelect
              label="System Timezone"
              value={timezone}
              onChange={setTimezone}
              options={TIMEZONE_OPTIONS}
            />
          </div>

          {/* Maintenance Mode Toggle with User Side Sync */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: maintenance ? "#fff7ed" : "#f8fafc",
              border: `1px solid ${maintenance ? "#fed7aa" : "#e2e8f0"}`,
              borderRadius: 12,
              padding: "16px 20px",
              marginTop: 10,
            }}
          >
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: maintenance ? "#c2410c" : "#0f172a" }}>
                Maintenance Mode {maintenance ? "(Active on Storefront)" : "(Inactive)"}
              </div>
              <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
                When enabled, storefront visitors see a maintenance screen while admin access remains intact.
              </div>
            </div>
            <Toggle checked={maintenance} onChange={setMaintenance} />
          </div>
        </Card>

        {/* 2. Simplified Tax Configuration */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: 19, color: "#0f172a", marginBottom: 8 }}>
            Tax Configuration
          </div>
          <p style={{ fontSize: 13, color: "#64748b", marginBottom: 20 }}>
            Simplified single tax rate applied uniformly across all orders (e.g. Standard UAE 5% VAT rate).
          </p>
          <div style={{ maxWidth: 360 }}>
            <label style={{ display: "block", fontSize: 14, fontWeight: 500, color: "#374151", marginBottom: 6 }}>
              Standard VAT / Tax Rate (%)
            </label>
            <div style={{ position: "relative" }}>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                placeholder="5"
                style={{
                  width: "100%",
                  borderRadius: 10,
                  border: "1px solid #d1d5db",
                  padding: "12px 38px 12px 16px",
                  fontSize: 15,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              <span style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)", color: "#6b7280", fontWeight: 600 }}>
                %
              </span>
            </div>
            <div style={{ marginTop: 6, fontSize: 12, color: "#6b7280" }}>
              Standard UAE VAT is 5.0%. Orders will calculate tax based on this single percentage.
            </div>
          </div>
        </Card>

        {/* 2b. Rewards Point Conversion Rate */}
        <Card>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: rewardPointsEnabled ? 20 : 12 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 19, color: "#0f172a" }}>
                  Rewards Point Conversion Rate
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "2px 10px",
                    borderRadius: 999,
                    background: rewardPointsEnabled ? "#dcfce7" : "#f1f5f9",
                    color: rewardPointsEnabled ? "#15803d" : "#64748b",
                  }}
                >
                  {rewardPointsEnabled ? "ON" : "OFF"}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
                Set the AED value of 1 Reward Point when customers redeem points at checkout. Toggle off to disable reward point redemption for customers.
              </p>
            </div>
            <Toggle checked={rewardPointsEnabled} onChange={setRewardPointsEnabled} />
          </div>

          {rewardPointsEnabled ? (
            <div style={{ maxWidth: 420 }}>
              <label style={{ display: "block", fontSize: 14, fontWeight: 500, color: "#374151", marginBottom: 6 }}>
                1 Reward Point Equals (AED)
              </label>
              <div style={{ position: "relative" }}>
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={rewardPointValue}
                  onChange={(e) => setRewardPointValue(e.target.value)}
                  placeholder="1"
                  className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  style={{
                    width: "100%",
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    padding: "12px 58px 12px 16px",
                    fontSize: 15,
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                <span style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)", color: "#6b7280", fontWeight: 700, fontSize: 13 }}>
                  AED
                </span>
              </div>
              <div
                style={{
                  marginTop: 10,
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "#fff7ed",
                  border: "1px solid #fed7aa",
                  fontSize: 12.5,
                  color: "#9a3412",
                  fontWeight: 500,
                }}
              >
                {Number(rewardPointValue) > 0 ? (
                  <>
                    <strong>Preview:</strong> 1 Reward Point = <strong>AED {Number(rewardPointValue)}</strong> · 100 Reward Points ={" "}
                    <strong>AED {(100 * Number(rewardPointValue)).toFixed(2)}</strong> checkout discount.
                  </>
                ) : (
                  "Enter a value greater than 0 (e.g. 0.5, 1, or 2)."
                )}
              </div>
            </div>
          ) : (
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 10,
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                fontSize: 13,
                color: "#64748b",
              }}
            >
              Reward point redemption is currently turned <strong>OFF</strong>. Customers will not be able to apply reward points during checkout until turned back on.
            </div>
          )}
        </Card>

        {/* 3. Cash on Delivery & Shipping Rules */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: 19, color: "#0f172a", marginBottom: 20 }}>
            Delivery & COD Settings
          </div>

          {/* Cash on Delivery */}
          <div
            style={{
              border: "1px solid #e5e7eb",
              borderRadius: 12,
              padding: 20,
              marginBottom: 20,
              background: "#fafafa",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 15, color: "#0f172a" }}>Cash on Delivery (COD)</div>
                <div style={{ fontSize: 13, color: "#64748b" }}>Enable or disable cash on delivery option at checkout</div>
              </div>
              <Toggle checked={codOn} onChange={setCodOn} />
            </div>
            {codOn && (
              <div style={{ marginTop: 14, maxWidth: 300 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "#4b5563", marginBottom: 4 }}>
                  Additional COD Handling Charge (AED)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={codCharge}
                  onChange={(e) => setCodCharge(e.target.value)}
                  style={{ width: "100%", borderRadius: 8, border: "1px solid #d1d5db", padding: "8px 12px", fontSize: 14 }}
                />
              </div>
            )}
          </div>

          {/* Shipping Charges */}
          <div
            style={{
              border: "1px solid #e5e7eb",
              borderRadius: 12,
              padding: 20,
              background: "#fafafa",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 15, color: "#0f172a" }}>Shipping Rate Calculator & Free Shipping</div>
                <div style={{ fontSize: 13, color: "#64748b" }}>Orders at or above the threshold ship free; orders below it activate the live SkyNet shipping rate calculator</div>
              </div>
              <Toggle checked={shippingOn} onChange={setShippingOn} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "#4b5563", marginBottom: 4 }}>
                  Fallback Flat Shipping Charge (AED)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={shippingCharge}
                  onChange={(e) => setShippingCharge(e.target.value)}
                  style={{ width: "100%", borderRadius: 8, border: "1px solid #d1d5db", padding: "8px 12px", fontSize: 14, boxSizing: "border-box" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "#4b5563", marginBottom: 4 }}>
                  Free Shipping Threshold — FREE Delivery At &amp; Above (AED)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={freeShippingThreshold}
                  onChange={(e) => setFreeShippingThreshold(e.target.value)}
                  style={{ width: "100%", borderRadius: 8, border: "1px solid #d1d5db", padding: "8px 12px", fontSize: 14, boxSizing: "border-box" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "#4b5563", marginBottom: 4 }}>
                  Customer Shipping Charge Share (%)
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={customerShippingPercentage}
                    onChange={(e) => setCustomerShippingPercentage(e.target.value)}
                    placeholder="100"
                    style={{ width: "100%", borderRadius: 8, border: "1px solid #d1d5db", padding: "8px 34px 8px 12px", fontSize: 14, boxSizing: "border-box" }}
                  />
                  <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "#6b7280", fontWeight: 700, fontSize: 13 }}>
                    %
                  </span>
                </div>
              </div>
            </div>

            {(() => {
              const pctNum = Math.max(0, Math.min(100, Number(customerShippingPercentage) || 0));
              const sampleActual = 50;
              const sampleCustomer = Math.round(((sampleActual * pctNum) / 100) * 100) / 100;
              const sampleStore = Math.round((sampleActual - sampleCustomer) * 100) / 100;
              return (
                <div
                  style={{
                    marginTop: 14,
                    padding: "11px 14px",
                    borderRadius: 10,
                    background: pctNum < 100 ? "#fff7ed" : "#f8fafc",
                    border: pctNum < 100 ? "1px solid #fed7aa" : "1px solid #e2e8f0",
                    fontSize: 12.5,
                    color: pctNum < 100 ? "#9a3412" : "#475569",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Customer Shipping Display Preview ({pctNum}%):</strong>{" "}
                  If the actual shipping charge is <strong>AED {sampleActual.toFixed(2)}</strong>, the customer is shown &amp; billed{" "}
                  <strong>AED {sampleCustomer.toFixed(2)}</strong>
                  {pctNum < 100 ? (
                    <>
                      {" "}and the store absorbs <strong>AED {sampleStore.toFixed(2)}</strong> ({Math.round((100 - pctNum) * 100) / 100}%).
                      Customers only see the final shipping charge — never this percentage split. Admin order details show both amounts with a calculation note.
                    </>
                  ) : (
                    <> (100% — full carrier shipping charge shown to customers).</>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Minimum Checkout Value Rule */}
          <div style={{ marginTop: 16, padding: 16, borderRadius: 12, border: "1px solid #e2e8f0", background: "#fffbeb" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                  Minimum Checkout Value (AED)
                </div>
                <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
                  Customers cannot proceed to checkout or place an order if their cart subtotal is below this amount. Set to <strong>0</strong> to allow any order value.
                </div>
              </div>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: Number(minimumCheckoutValue) > 0 ? "#f97316" : "#e2e8f0",
                  color: Number(minimumCheckoutValue) > 0 ? "#ffffff" : "#475569",
                }}
              >
                {Number(minimumCheckoutValue) > 0
                  ? `Active: AED ${Number(minimumCheckoutValue).toFixed(2)}`
                  : "Disabled (No Minimum)"}
              </span>
            </div>
            <div style={{ maxWidth: 320 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#4b5563", marginBottom: 4 }}>
                Minimum Order Subtotal Required (AED)
              </label>
              <div style={{ position: "relative" }}>
                <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#6b7280", fontWeight: 700, fontSize: 13 }}>
                  AED
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={minimumCheckoutValue}
                  onChange={(e) => setMinimumCheckoutValue(e.target.value)}
                  placeholder="0"
                  style={{ width: "100%", borderRadius: 8, border: "1px solid #d1d5db", padding: "9px 12px 9px 48px", fontSize: 14, fontWeight: 600, background: "#ffffff", boxSizing: "border-box" }}
                />
              </div>
            </div>
          </div>
        </Card>

        {/* 4. Security & GDPR */}
        <Card>
          <div style={{ fontWeight: 700, fontSize: 19, color: "#0f172a", marginBottom: 8 }}>
            Privacy & Compliance
          </div>
          <p style={{ fontSize: 13, color: "#64748b", marginBottom: 20 }}>
            Manage customer data privacy and compliance features.
          </p>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0" }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: "#0f172a" }}>Data Privacy & Compliance (GDPR)</div>
              <div style={{ fontSize: 13, color: "#64748b" }}>Enable personal data export (JSON) in user profile (Account deletion remains permanently available)</div>
            </div>
            <Toggle checked={gdpr} onChange={setGdpr} />
          </div>
        </Card>

        {/* Bottom Save Action */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
          <OrangeBtn onClick={handleSaveSettings} disabled={saving}>
            {saving ? "Saving Changes..." : "Save All Settings"}
          </OrangeBtn>
        </div>
      </div>
    </div>
  );
}
