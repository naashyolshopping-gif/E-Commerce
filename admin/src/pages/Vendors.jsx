import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import VendorDetail from "./VendorDetail";
import { TrendingUp, Download, Pencil, Star, 
  Package, 
  DollarSign, 
  Phone, 
  Calendar, 
  MapPin, 
  Mail , CheckCircle, AlertCircle ,Eye, Trash2, Plus, CreditCard} from "lucide-react";
  import { Search } from "lucide-react";
import { downloadCSV } from "../utils/exportCSV";


const AMBER = "#d97706";
const GREEN = "#16a34a";
const RED = "#dc2626";

function Avatar({ name }) {
  return (
    <div style={{
      width: 44, height: 44, borderRadius: "50%", background: AMBER,
      color: "#fff", fontWeight: 400, fontSize: 18,
      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
    }}>
      {(name || "V").charAt(0)}
    </div>
  );
}

function StatusBadge({ status }) {
  const s = String(status || "").toLowerCase();
  const isVerified = s === "verified" || s === "approved" || s === "active";
  const isSuspended = s === "suspended" || s === "rejected";
  const isUnverified = s === "unverified" || s === "pending";

  const baseStyle = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "5px 14px",
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 600,
    whiteSpace: "nowrap"
  };

  if (isVerified) {
    return (
      <span style={{
        ...baseStyle,
        background: "#10b981",
        color: "#fff"
      }}>
        <span style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          border: "2px solid #fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 10
        }}>
          ✓
        </span>
        Verified
      </span>
    );
  }

  if (isUnverified) {
    return (
      <span style={{
        ...baseStyle,
        background: "#fff",
        color: "#f97316",
        border: "1.5px solid #f97316"
      }}>
        <span style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          border: "1.5px solid #f97316",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 10
        }}>
          ×
        </span>
        Unverified
      </span>
    );
  }

  if (isSuspended) {
    return (
      <span style={{
        ...baseStyle,
        background: "#ef4444",
        color: "#fff"
      }}>
        <span style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          border: "2px solid #fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 10
        }}>
          !
        </span>
        Suspended
      </span>
    );
  }

  return null;
}

function MenuItem({ icon, label, onClick, color = "#374151" }) {
  const [hover, setHover] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        padding: "11px 16px",
        background: hover ? "#f3f4f6" : "none",
        border: "none",
        textAlign: "left",
        cursor: "pointer",
        fontSize: 14,
        color,
        fontFamily: "inherit",
        fontWeight: 600
      }}
    >
      <span style={{ fontSize: 15, opacity: 0.7 }}>
        {icon}
      </span>
      {label}
    </button>
  );
}

const inp = {
  width: "100%", boxSizing: "border-box", border: "1px solid #e5e7eb",
  borderRadius: 8, padding: "10px 14px", fontSize: 14, outline: "none",
  fontFamily: "inherit", background: "#fff"
};
const lbl = { display: "block", marginBottom: 6, fontSize: 13, fontWeight: 600, color: "#374151" };
const overlay = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000
};
const modalBox = {
  background: "#fff", borderRadius: 16, padding: 32,
  width: "100%", maxWidth: 580, boxShadow: "0 24px 60px rgba(0,0,0,0.18)"
};

import { vendorsAPI } from "../services/api";

export default function VendorDashboard() {
  const navigate = useNavigate();

  const [vendors, setVendors] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [form, setForm] = useState({ storeName: "", ownerName: "", email: "", phone: "", license: "", taxId: "", address: "" });
  const [editForm, setEditForm] = useState({ id: "", storeName: "", ownerName: "", email: "", phone: "", license: "", taxId: "", address: "" });
  const [formErrors, setFormErrors] = useState({});
  const [editErrors, setEditErrors] = useState({});

  const validateVendorData = (data) => {
    const errors = {};
    if (!data.storeName || !data.storeName.trim()) {
      errors.storeName = "Store name is required.";
    } else if (data.storeName.trim().length < 2) {
      errors.storeName = "Store name must be at least 2 characters.";
    }

    if (!data.ownerName || !data.ownerName.trim()) {
      errors.ownerName = "Owner name is required.";
    } else if (data.ownerName.trim().length < 2) {
      errors.ownerName = "Owner name must be at least 2 characters.";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!data.email || !data.email.trim()) {
      errors.email = "Email address is required.";
    } else if (!emailRegex.test(data.email.trim())) {
      errors.email = "Please enter a valid email address.";
    }

    if (data.phone && data.phone.trim()) {
      const cleanPhone = data.phone.trim().replace(/[\s\-()]/g, "");
      if (cleanPhone.length < 7 || !/^[+]?\d+$/.test(cleanPhone)) {
        errors.phone = "Please enter a valid phone number (at least 7 digits).";
      }
    }

    if (data.taxId && data.taxId.trim() && data.taxId.trim().length < 3) {
      errors.taxId = "Tax ID must be at least 3 characters.";
    }

    return errors;
  };

  const loadVendors = () => {
    vendorsAPI.getAll()
      .then((res) => {
        const data = res.vendors || res || [];
        if (Array.isArray(data)) {
          const mapped = data.map((v) => ({
            id: v._id,
            name: v.storeName || "Supplier",
            owner: v.owner?.name || v.ownerName || "Vendor",
            email: v.email || v.owner?.email || "vendor@supplier.com",
            products: v.productCount ?? v.productsCount ?? 0,
            status: v.approvalStatus === "approved" ? "verified" : (v.approvalStatus === "rejected" || v.approvalStatus === "suspended" ? "suspended" : "unverified"),
            sales: v.totalSales ?? v.totalRevenue ?? 0,
            phone: v.phone || "N/A",
            license: v.license || "",
            taxId: v.taxId || "",
            address: v.address || "N/A",
          }));
          setVendors(mapped);
        }
      })
      .catch((err) => console.error("Vendors fetch error:", err));
  };

  useEffect(() => {
    loadVendors();
  }, []);

  const totalVendors = vendors.length;
  const activeVendors = vendors.filter(v => v.status === "verified").length;
  const pendingCount = vendors.filter(v => v.status === "unverified").length;
  const activeRate = totalVendors > 0 ? ((activeVendors / totalVendors) * 100).toFixed(1) : "0.0";

  const filtered = vendors.filter(v => {
    const q = search.toLowerCase();
    const matchSearch = v.name.toLowerCase().includes(q) || v.owner.toLowerCase().includes(q) || v.email.toLowerCase().includes(q);
    const sf = statusFilter.toLowerCase();
    const matchStatus =
      statusFilter === "All Status" ||
      v.status === sf ||
      (sf === "pending" && v.status === "unverified");
    return matchSearch && matchStatus;
  });

  const exportVendors = () => {
    downloadCSV(
      `vendors-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Store Name", "Owner", "Email", "Status", "Products", "Total Sales", "Phone", "Address"],
      filtered.map((vendor) => [vendor.name, vendor.owner, vendor.email, vendor.status, vendor.products, vendor.sales, vendor.phone, vendor.address])
    );
  };

  const handleAdd = async () => {
    const errs = validateVendorData(form);
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      toast.error(Object.values(errs)[0]);
      return;
    }
    setFormErrors({});
    try {
      await vendorsAPI.create({
        storeName: form.storeName.trim(),
        ownerName: form.ownerName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        license: form.license.trim(),
        taxId: form.taxId.trim(),
        address: form.address.trim(),
      });
      toast.success("Vendor created successfully!");
      setForm({ storeName: "", ownerName: "", email: "", phone: "", license: "", taxId: "", address: "" });
      setShowAdd(false);
      loadVendors();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Failed to add vendor");
    }
  };

  const handleEditSave = async () => {
    if (!editForm.id) return;
    const errs = validateVendorData(editForm);
    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      toast.error(Object.values(errs)[0]);
      return;
    }
    setEditErrors({});
    try {
      await vendorsAPI.update(editForm.id, {
        storeName: editForm.storeName.trim(),
        ownerName: editForm.ownerName.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        license: editForm.license.trim(),
        taxId: editForm.taxId.trim(),
        address: editForm.address.trim(),
      });
      toast.success("Vendor updated successfully!");
      setShowEdit(false);
      loadVendors();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Failed to update vendor");
    }
  };

  const handleAction = async (action, id) => {
    setOpenMenu(null);
    if (action === "view") {
      navigate(`/vendorsdetails/${id}`);
      return;
    }
    try {
      if (action === "unverify") {
        await vendorsAPI.updateStatus(id, "pending");
      } else if (action === "verify") {
        await vendorsAPI.updateStatus(id, "approved");
      } else if (action === "suspend") {
        await vendorsAPI.updateStatus(id, "suspended");
      } else if (action === "delete") {
        if (window.confirm("Are you sure you want to delete this vendor account?")) {
          await vendorsAPI.delete(id);
          toast.success("Vendor deleted successfully");
          loadVendors();
        }
        return;
      }
      toast.success("Vendor status updated");
      loadVendors();
    } catch (err) {
      toast.error("Failed to update status: " + err.message);
    }
  };

  const detailVendor = vendors.find(v => v.id === detailId);

  return (
    <div style={{ fontFamily: "'Segoe UI', system-ui, sans-serif", background: "#f5f5f5", minHeight: "100vh", padding: "32px 40px" }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 }}>
        <div>
          <h1
  style={{
    margin: 0,
    fontSize: 40,          // bigger
    fontWeight: 500,       // extra bold
    color: "#000",         // pure black
    letterSpacing: "-0.5px"
  }}
>
  Vendors
</h1>

<p
  style={{
    margin: "8px 0 0",
    color: "#6b7280",
    fontSize: 16
  }}
>
  Manage vendor accounts and store verification
</p>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <button onClick={exportVendors} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: "10px 20px", cursor: "pointer", fontWeight: 500, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
            ↓ Export
          </button>
          <button onClick={() => { setFormErrors({}); setShowAdd(true); }} style={{ background: AMBER, color: "#fff", border: "none", borderRadius: 10, padding: "10px 20px", cursor: "pointer", fontWeight: 700, fontSize: 15 }}>
            + Add Vendor
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20, marginBottom: 28 }}>
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "#6b7280" }}>Total Vendors</p>
          <p style={{ margin: "0 0 8px", fontSize: 42, fontWeight: 500, color: "#111", lineHeight: 1 }}>{totalVendors}</p>
          <p style={{ margin: 0, fontSize: 13, color: GREEN, fontWeight: 500 }}>Live backend count</p>
        </div>
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "#6b7280" }}>Active Vendors</p>
          <p style={{ margin: "0 0 8px", fontSize: 42, fontWeight: 500, color: "#111", lineHeight: 1 }}>{activeVendors}</p>
          <p style={{ margin: 0, fontSize: 13, color: GREEN, fontWeight: 500 }}>{activeRate}% active rate</p>
        </div>
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "#6b7280" }}>Pending Verification</p>
          <p style={{ margin: "0 0 8px", fontSize: 42, fontWeight: 500, color: "#111", lineHeight: 1 }}>{pendingCount}</p>
          <span style={{ background: AMBER, color: "#fff", padding: "4px 14px", borderRadius: 20, fontSize: 13, fontWeight: 600 }}>Backend count</span>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: "#fff", borderRadius: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.06)", overflow: "visible" }}>
        <div style={{ padding: "20px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f3f4f6" }}>
          <h2 style={{ 
  margin: 0, 
  fontSize: 18, 
  fontWeight: 600, 
  color: "#111827" 
}}>
  All Vendors
</h2>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ position: "relative" }}>
              <span
  style={{
    position: "absolute",
    left: 14,
    top: "50%",
    transform: "translateY(-50%)",
    color: "#9ca3af",
    display: "flex",
    alignItems: "center"
  }}
>
  <Search size={18} strokeWidth={1.5} />
</span>
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search vendors..."
                style={{ ...inp, width: 220, paddingLeft: 36 }} />
            </div>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              style={{ ...inp, width: 140, cursor: "pointer" }}>
              {["All Status", "Verified", "Pending", "Suspended"].map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Store Name", "Owner", "Status", "Total Sales", "Actions"].map(h => (
                <th key={h} style={{ textAlign: "left", padding: "14px 24px", fontSize: 13, color: "#9ca3af", fontWeight: 600, borderBottom: "1px solid #f3f4f6" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(v => (
              <tr
                key={v.id}
                style={{ borderBottom: "1px solid #f9fafb", cursor: "pointer" }}
                onClick={() => navigate(`/vendorsdetails/${v.id}`, { state: { vendor: v } })}
                onMouseEnter={e => e.currentTarget.style.background = "#fafafa"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <td style={{ padding: "16px 24px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <Avatar name={v.name} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15, color: "#111" }}>{v.name}</div>
                      <div style={{ fontSize: 13, color: "#9ca3af", marginTop: 2 }}>{v.products} products</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding: "16px 24px" }}>
                  <div style={{ fontWeight: 500, fontSize: 15, color: "#374151" }}>{v.owner}</div>
                  <div style={{ fontSize: 13, color: "#9ca3af", marginTop: 2 }}>{v.email}</div>
                </td>
                <td style={{ padding: "16px 24px" }}><StatusBadge status={v.status} /></td>
                <td style={{ padding: "16px 24px", fontWeight: 700, fontSize: 16, color: "#111" }}>AED {v.sales.toLocaleString()}</td>
                <td style={{ padding: "16px 24px", position: "relative" }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation(); 
                      setOpenMenu(openMenu === v.id ? null : v.id);
                    }}
                    style={{ background: "none", border: "none", cursor: "pointer", fontSize: 22, color: "#9ca3af", padding: "4px 10px", borderRadius: 6 }}>
                    ⋮
                  </button>
                  {openMenu === v.id && (
                    <div style={{
                      position: "absolute", right: 20, top: 52,
                      background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12,
                      boxShadow: "0 8px 30px rgba(0,0,0,0.12)", zIndex: 300, minWidth: 195, overflow: "hidden"
                    }}>
                     <MenuItem
  icon="👁"
  label="View Details"
  onClick={(e) => {
  e.stopPropagation();
  navigate(`/vendorsdetails/${v.id}`, { state: { vendor: v } });
}}
/>
                     <MenuItem
  icon="✏️"
  label="Edit Vendor"
  onClick={(e) => {
    e.stopPropagation();
    setOpenMenu(null);
    setEditErrors({});
    setEditForm({
      id: v.id,
      storeName: v.name,
      ownerName: v.owner,
      email: v.email,
      phone: v.phone !== "N/A" ? v.phone : "",
      license: v.license || "",
      taxId: v.taxId || "",
      address: v.address !== "N/A" ? v.address : "",
    });
    setShowEdit(true);
  }}
/>
                      {v.status === "verified"
                        ? <MenuItem icon="✓" label="Unverify Vendor" onClick={(e) => { e.stopPropagation(); handleAction("unverify", v.id); }} />
                        : <MenuItem icon="✓" label="Verify Vendor" onClick={(e) => { e.stopPropagation(); handleAction("verify", v.id); }} />}
                      {v.status !== "suspended" &&
                        <MenuItem icon="✕" label="Suspend Account" onClick={(e) => { e.stopPropagation(); handleAction("suspend", v.id); }} color={RED} />}
                      <MenuItem icon="🗑" label="Delete Vendor" onClick={(e) => { e.stopPropagation(); handleAction("delete", v.id); }} color={RED} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: "center", padding: 48, color: "#9ca3af" }}>No vendors found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {openMenu && <div style={{ position: "fixed", inset: 0, zIndex: 200 }} onClick={() => setOpenMenu(null)} />}

      {/* Add Vendor Modal */}
      {showAdd && (
        <div style={overlay} onClick={() => setShowAdd(false)}>
          <div style={modalBox} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#111" }}>Add New Vendor</h2>
                <p style={{ margin: "6px 0 0", color: "#9ca3af", fontSize: 14 }}>Create a new vendor account and store profile</p>
              </div>
              <button onClick={() => setShowAdd(false)} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af" }}>✕</button>
            </div>
            <div style={{ borderTop: "1px solid #f3f4f6", margin: "20px 0" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
              <div>
                <label style={lbl}>Store Name *</label>
                <input
                  value={form.storeName}
                  onChange={e => {
                    setForm({ ...form, storeName: e.target.value });
                    if (formErrors.storeName) setFormErrors({ ...formErrors, storeName: "" });
                  }}
                  placeholder="Enter store name"
                  style={{
                    ...inp,
                    borderColor: formErrors.storeName ? "#ef4444" : (form.storeName ? AMBER : "#e5e7eb"),
                    boxShadow: formErrors.storeName ? "0 0 0 3px rgba(239,68,68,0.12)" : (form.storeName ? "0 0 0 3px rgba(217,119,6,0.12)" : "none"),
                  }}
                />
                {formErrors.storeName && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{formErrors.storeName}</span>
                )}
              </div>
              <div>
                <label style={lbl}>Owner Name *</label>
                <input
                  value={form.ownerName}
                  onChange={e => {
                    setForm({ ...form, ownerName: e.target.value });
                    if (formErrors.ownerName) setFormErrors({ ...formErrors, ownerName: "" });
                  }}
                  placeholder="Enter owner name"
                  style={{
                    ...inp,
                    borderColor: formErrors.ownerName ? "#ef4444" : "#e5e7eb",
                    boxShadow: formErrors.ownerName ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {formErrors.ownerName && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{formErrors.ownerName}</span>
                )}
              </div>
              <div>
                <label style={lbl}>Email Address *</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={e => {
                    setForm({ ...form, email: e.target.value });
                    if (formErrors.email) setFormErrors({ ...formErrors, email: "" });
                  }}
                  placeholder="Enter email"
                  style={{
                    ...inp,
                    borderColor: formErrors.email ? "#ef4444" : "#e5e7eb",
                    boxShadow: formErrors.email ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {formErrors.email && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{formErrors.email}</span>
                )}
              </div>
              <div>
                <label style={lbl}>Phone Number</label>
                <input
                  value={form.phone}
                  onChange={e => {
                    setForm({ ...form, phone: e.target.value });
                    if (formErrors.phone) setFormErrors({ ...formErrors, phone: "" });
                  }}
                  placeholder="Enter phone number (e.g. +971 50 123 4567)"
                  style={{
                    ...inp,
                    borderColor: formErrors.phone ? "#ef4444" : "#e5e7eb",
                    boxShadow: formErrors.phone ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {formErrors.phone && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{formErrors.phone}</span>
                )}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
              <div>
                <label style={lbl}>Business License Number</label>
                <input
                  value={form.license}
                  onChange={e => setForm({ ...form, license: e.target.value })}
                  placeholder="Enter license number"
                  style={inp}
                />
              </div>
              <div>
                <label style={lbl}>Tax ID</label>
                <input
                  value={form.taxId}
                  onChange={e => {
                    setForm({ ...form, taxId: e.target.value });
                    if (formErrors.taxId) setFormErrors({ ...formErrors, taxId: "" });
                  }}
                  placeholder="Enter Tax ID (e.g., TAX-12345)"
                  style={{
                    ...inp,
                    borderColor: formErrors.taxId ? "#ef4444" : "#e5e7eb",
                    boxShadow: formErrors.taxId ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {formErrors.taxId && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{formErrors.taxId}</span>
                )}
              </div>
            </div>
            <div style={{ marginBottom: 28 }}>
              <label style={lbl}>Business Address</label>
              <input
                value={form.address}
                onChange={e => setForm({ ...form, address: e.target.value })}
                placeholder="Enter business address"
                style={inp}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <button onClick={() => setShowAdd(false)}
                style={{ padding: "11px 28px", border: "1px solid #e5e7eb", borderRadius: 10, background: "#fff", cursor: "pointer", fontWeight: 600, fontSize: 15 }}>
                Cancel
              </button>
              <button onClick={handleAdd}
                style={{
                  padding: "11px 28px", background: AMBER, color: "#fff", border: "none",
                  borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 15,
                  opacity: (!form.storeName || !form.ownerName || !form.email) ? 0.7 : 1
                }}>
                Add Vendor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Vendor Modal */}
      {showEdit && (
        <div style={overlay} onClick={() => setShowEdit(false)}>
          <div style={modalBox} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#111" }}>Edit Vendor</h2>
                <p style={{ margin: "6px 0 0", color: "#9ca3af", fontSize: 14 }}>Update vendor information and store profile</p>
              </div>
              <button onClick={() => setShowEdit(false)} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af" }}>✕</button>
            </div>
            <div style={{ borderTop: "1px solid #f3f4f6", margin: "20px 0" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
              <div>
                <label style={lbl}>Store Name *</label>
                <input
                  value={editForm.storeName}
                  onChange={e => {
                    setEditForm({ ...editForm, storeName: e.target.value });
                    if (editErrors.storeName) setEditErrors({ ...editErrors, storeName: "" });
                  }}
                  placeholder="Enter store name"
                  style={{
                    ...inp,
                    borderColor: editErrors.storeName ? "#ef4444" : (editForm.storeName ? AMBER : "#e5e7eb"),
                    boxShadow: editErrors.storeName ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {editErrors.storeName && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{editErrors.storeName}</span>
                )}
              </div>
              <div>
                <label style={lbl}>Owner Name *</label>
                <input
                  value={editForm.ownerName}
                  onChange={e => {
                    setEditForm({ ...editForm, ownerName: e.target.value });
                    if (editErrors.ownerName) setEditErrors({ ...editErrors, ownerName: "" });
                  }}
                  placeholder="Enter owner name"
                  style={{
                    ...inp,
                    borderColor: editErrors.ownerName ? "#ef4444" : "#e5e7eb",
                    boxShadow: editErrors.ownerName ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {editErrors.ownerName && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{editErrors.ownerName}</span>
                )}
              </div>
              <div>
                <label style={lbl}>Email Address *</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={e => {
                    setEditForm({ ...editForm, email: e.target.value });
                    if (editErrors.email) setEditErrors({ ...editErrors, email: "" });
                  }}
                  placeholder="Enter email"
                  style={{
                    ...inp,
                    borderColor: editErrors.email ? "#ef4444" : "#e5e7eb",
                    boxShadow: editErrors.email ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {editErrors.email && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{editErrors.email}</span>
                )}
              </div>
              <div>
                <label style={lbl}>Phone Number</label>
                <input
                  value={editForm.phone}
                  onChange={e => {
                    setEditForm({ ...editForm, phone: e.target.value });
                    if (editErrors.phone) setEditErrors({ ...editErrors, phone: "" });
                  }}
                  placeholder="Enter phone number"
                  style={{
                    ...inp,
                    borderColor: editErrors.phone ? "#ef4444" : "#e5e7eb",
                    boxShadow: editErrors.phone ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {editErrors.phone && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{editErrors.phone}</span>
                )}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
              <div>
                <label style={lbl}>Business License Number</label>
                <input
                  value={editForm.license}
                  onChange={e => setEditForm({ ...editForm, license: e.target.value })}
                  placeholder="Enter license number"
                  style={inp}
                />
              </div>
              <div>
                <label style={lbl}>Tax ID</label>
                <input
                  value={editForm.taxId}
                  onChange={e => {
                    setEditForm({ ...editForm, taxId: e.target.value });
                    if (editErrors.taxId) setEditErrors({ ...editErrors, taxId: "" });
                  }}
                  placeholder="Enter Tax ID"
                  style={{
                    ...inp,
                    borderColor: editErrors.taxId ? "#ef4444" : "#e5e7eb",
                    boxShadow: editErrors.taxId ? "0 0 0 3px rgba(239,68,68,0.12)" : "none",
                  }}
                />
                {editErrors.taxId && (
                  <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{editErrors.taxId}</span>
                )}
              </div>
            </div>
            <div style={{ marginBottom: 28 }}>
              <label style={lbl}>Business Address</label>
              <input
                value={editForm.address}
                onChange={e => setEditForm({ ...editForm, address: e.target.value })}
                placeholder="Enter business address"
                style={inp}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <button onClick={() => setShowEdit(false)}
                style={{ padding: "11px 28px", border: "1px solid #e5e7eb", borderRadius: 10, background: "#fff", cursor: "pointer", fontWeight: 600, fontSize: 15 }}>
                Cancel
              </button>
              <button onClick={handleEditSave}
                style={{
                  padding: "11px 28px", background: AMBER, color: "#fff", border: "none",
                  borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 15,
                  opacity: (!editForm.storeName || !editForm.ownerName || !editForm.email) ? 0.7 : 1
                }}>
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Detail Modal */}
      {detailVendor && (
        <div style={overlay} onClick={() => setDetailId(null)}>
          <div style={{ ...modalBox, maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Vendor Details</h2>
              <button onClick={() => setDetailId(null)} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af" }}>✕</button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, background: "#f9fafb", borderRadius: 12, padding: 16, marginBottom: 20 }}>
              <Avatar name={detailVendor.name} />
              <div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{detailVendor.name}</div>
                <div style={{ marginTop: 6 }}><StatusBadge status={detailVendor.status} /></div>
              </div>
            </div>
            {[
              ["Owner", detailVendor.owner],
              ["Email", detailVendor.email],
              ["Products", detailVendor.products],
              ["Total Sales", `AED ${detailVendor.sales.toLocaleString()}`],
              ...(detailVendor.phone ? [["Phone", detailVendor.phone]] : []),
              ...(detailVendor.license ? [["License No.", detailVendor.license]] : []),
              ...(detailVendor.address ? [["Address", detailVendor.address]] : []),
            ].map(([k, val]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #f3f4f6" }}>
                <span style={{ color: "#6b7280", fontSize: 14 }}>{k}</span>
                <span style={{ fontWeight: 600, color: "#111", fontSize: 14 }}>{val}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
              <button onClick={() => setDetailId(null)}
                style={{ padding: "11px 28px", background: AMBER, color: "#fff", border: "none", borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 15 }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}