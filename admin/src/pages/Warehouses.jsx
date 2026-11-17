import { useState, useEffect } from "react";
import { toast } from "sonner";
import { 
  Building, 
  Warehouse as WarehouseIcon, 
  Search, 
  MapPin, 
  Phone, 
  Mail, 
  User, 
  Package, 
  CheckCircle, 
  AlertCircle, 
  AlertTriangle,
  Trash2, 
  Eye, 
  Plus, 
  Download 
} from "lucide-react";
import { warehousesAPI } from "../services/api";
import { downloadCSV } from "../utils/exportCSV";

const AMBER = "#d97706";
const GREEN = "#16a34a";
const RED = "#dc2626";

function WarehouseAvatar({ name }) {
  return (
    <div style={{
      width: 44, height: 44, borderRadius: 12, background: "#fff7ed",
      border: "1.5px solid #fed7aa", color: AMBER, fontWeight: 700, fontSize: 18,
      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
    }}>
      <WarehouseIcon size={22} color={AMBER} />
    </div>
  );
}

function StatusBadge({ status }) {
  const isActive = status === "active";
  const isMaintenance = status === "maintenance";

  const baseStyle = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "5px 14px",
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 600,
    whiteSpace: "nowrap"
  };

  if (isActive) {
    return (
      <span style={{
        ...baseStyle,
        background: "#10b981",
        color: "#fff"
      }}>
        <span style={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          border: "2px solid #fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 9
        }}>
          ✓
        </span>
        Active
      </span>
    );
  }

  if (isMaintenance) {
    return (
      <span style={{
        ...baseStyle,
        background: "#fff",
        color: "#f59e0b",
        border: "1.5px solid #f59e0b"
      }}>
        <span style={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          border: "1.5px solid #f59e0b",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 9
        }}>
          !
        </span>
        Maintenance
      </span>
    );
  }

  return (
    <span style={{
      ...baseStyle,
      background: "#fff",
      color: "#ef4444",
      border: "1.5px solid #ef4444"
    }}>
      <span style={{
        width: 14,
        height: 14,
        borderRadius: "50%",
        border: "1.5px solid #ef4444",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 9
      }}>
        ×
      </span>
      Inactive
    </span>
  );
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
  width: "100%", maxWidth: 620, boxShadow: "0 24px 60px rgba(0,0,0,0.18)",
  maxHeight: "90vh", overflowY: "auto"
};

export default function Warehouses() {
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const [detailWarehouse, setDetailWarehouse] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [editingWarehouseId, setEditingWarehouseId] = useState(null);
  const [moveStockModalWarehouse, setMoveStockModalWarehouse] = useState(null);
  const [selectedTargetWarehouseId, setSelectedTargetWarehouseId] = useState("");
  const [transferringStock, setTransferringStock] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [form, setForm] = useState({
    name: "",
    code: "",
    contactPerson: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    capacity: 25000,
    status: "active"
  });

  const loadWarehouses = () => {
    setLoading(true);
    warehousesAPI.getAll()
      .then((res) => {
        const data = res.warehouses || res || [];
        setWarehouses(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        console.error("Warehouses fetch error:", err);
        toast.error("Failed to load warehouses");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadWarehouses();
  }, []);

  const totalWarehouses = warehouses.length;
  const activeWarehouses = warehouses.filter(w => w.status === "active").length;
  const totalCapacity = warehouses.reduce((sum, w) => sum + (Number(w.capacity) || 0), 0);
  const totalOccupied = warehouses.reduce((sum, w) => sum + (Number(w.currentOccupancy) || 0), 0);
  const activeRate = totalWarehouses > 0 ? ((activeWarehouses / totalWarehouses) * 100).toFixed(1) : "0.0";
  const occupiedRate = totalCapacity > 0 ? ((totalOccupied / totalCapacity) * 100).toFixed(1) : "0.0";

  const filtered = warehouses.filter(w => {
    const q = search.toLowerCase();
    const matchSearch =
      (w.name || "").toLowerCase().includes(q) ||
      (w.code || "").toLowerCase().includes(q) ||
      (w.city || "").toLowerCase().includes(q) ||
      (w.contactPerson || "").toLowerCase().includes(q);
    const matchStatus = statusFilter === "All Status" || (w.status || "").toLowerCase() === statusFilter.toLowerCase();
    return matchSearch && matchStatus;
  });

  const exportWarehouses = () => {
    downloadCSV(
      `warehouses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Warehouse Name", "Code", "Contact Person", "Phone", "Email", "City", "State", "Capacity", "Status"],
      filtered.map((w) => [
        w.name,
        w.code,
        w.contactPerson,
        w.phone,
        w.email,
        w.city,
        w.state,
        w.capacity,
        w.status
      ])
    );
  };

  // Phone input: only digits and optional leading '+'
  const handlePhoneChange = (e) => {
    let val = e.target.value;
    const hasPlus = val.startsWith("+");
    const digitsOnly = val.replace(/\D/g, "");
    const formatted = (hasPlus ? "+" : "") + digitsOnly;
    if (digitsOnly.length > 15) return;
    setForm(prev => ({ ...prev, phone: formatted }));
    if (formErrors.phone) {
      setFormErrors(prev => ({ ...prev, phone: "" }));
    }
  };

  const handlePhoneKeyDown = (e) => {
    const allowed = ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Tab", "Enter"];
    if (allowed.includes(e.key)) return;
    // Allow '+' only at the start
    if (e.key === "+" && e.target.selectionStart === 0 && !e.target.value.includes("+")) return;
    if (!/^[0-9]$/.test(e.key)) {
      e.preventDefault();
    }
  };

  // Capacity input: positive integers only
  const handleCapacityChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "");
    setForm(prev => ({ ...prev, capacity: digits === "" ? "" : Number(digits) }));
    if (formErrors.capacity) {
      setFormErrors(prev => ({ ...prev, capacity: "" }));
    }
  };

  // Pincode input: numbers only (up to 10 digits)
  const handlePincodeChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
    setForm(prev => ({ ...prev, pincode: digits }));
    if (formErrors.pincode) {
      setFormErrors(prev => ({ ...prev, pincode: "" }));
    }
  };

  // Code input: uppercase alphanumeric and hyphens/underscores only
  const handleCodeChange = (e) => {
    const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9\-_]/g, "");
    setForm(prev => ({ ...prev, code: clean }));
    if (formErrors.code) {
      setFormErrors(prev => ({ ...prev, code: "" }));
    }
  };

  // Comprehensive validation across all fields
  const validateForm = () => {
    const errs = {};
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    // Warehouse Name: required, min 2 chars
    if (!form.name || !form.name.trim()) {
      errs.name = "Warehouse name is required";
    } else if (form.name.trim().length < 2) {
      errs.name = "Warehouse name must be at least 2 characters";
    }

    // Warehouse Code: required, alphanumeric/hyphens/underscores (2 to 20 chars)
    if (!form.code || !form.code.trim()) {
      errs.code = "Warehouse code is required";
    } else if (!/^[A-Z0-9\-_]{2,20}$/.test(form.code.trim())) {
      errs.code = "Code must contain 2-20 alphanumeric characters, hyphens or underscores (e.g. WH-DXB-01)";
    }

    // Contact Phone: if entered, digits only (7 to 15 digits)
    if (form.phone && form.phone.trim()) {
      const cleanPhone = form.phone.replace(/[\s\-\(\)]/g, "");
      if (!/^\+?[0-9]{7,15}$/.test(cleanPhone)) {
        errs.phone = "Phone number must be digits only (7 to 15 digits, e.g. +971501234567)";
      }
    }

    // Email Address: if entered, MUST be valid format with @ and domain
    if (form.email && form.email.trim()) {
      if (!emailRegex.test(form.email.trim())) {
        errs.email = "Please enter a valid email address with '@' and a domain (e.g. warehouse@nashyol.com)";
      }
    }

    // Storage Capacity: must be a positive number greater than 0
    if (form.capacity === "" || isNaN(Number(form.capacity)) || Number(form.capacity) <= 0) {
      errs.capacity = "Storage capacity must be a positive number greater than 0";
    }

    // Pincode: if entered, must be at least 3 digits
    if (form.pincode && form.pincode.trim() && form.pincode.trim().length < 3) {
      errs.pincode = "Pincode must be at least 3 digits";
    }

    setFormErrors(errs);
    return errs;
  };

  const handleAdd = async () => {
    const errs = validateForm();
    const firstKey = Object.keys(errs)[0];
    if (firstKey) {
      toast.error(errs[firstKey]);
      return;
    }

    const payload = {
      ...form,
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      contactPerson: form.contactPerson ? form.contactPerson.trim() : "",
      phone: form.phone ? form.phone.trim() : "",
      email: form.email ? form.email.trim().toLowerCase() : "",
      address: form.address ? form.address.trim() : "",
      city: form.city ? form.city.trim() : "",
      state: form.state ? form.state.trim() : "",
      pincode: form.pincode ? form.pincode.trim() : "",
      capacity: Number(form.capacity) || 10000,
    };

    try {
      if (editingWarehouseId) {
        await warehousesAPI.update(editingWarehouseId, payload);
        toast.success("Warehouse updated successfully!");
      } else {
        await warehousesAPI.create(payload);
        toast.success("Warehouse added successfully!");
      }
      setForm({
        name: "",
        code: "",
        contactPerson: "",
        phone: "",
        email: "",
        address: "",
        city: "",
        state: "",
        pincode: "",
        capacity: 25000,
        status: "active"
      });
      setFormErrors({});
      setEditingWarehouseId(null);
      setShowAdd(false);
      loadWarehouses();
    } catch (err) {
      toast.error(err.message || "Operation failed");
    }
  };

  const handleMoveStockAndDelete = async () => {
    if (!moveStockModalWarehouse) return;
    if (!selectedTargetWarehouseId) {
      toast.error("Please select a destination warehouse to transfer the stock.");
      return;
    }
    setTransferringStock(true);
    try {
      const res = await warehousesAPI.delete(moveStockModalWarehouse._id, {
        targetWarehouseId: selectedTargetWarehouseId,
      });
      toast.success(res?.message || "Stock transferred and warehouse deleted successfully.");
      setMoveStockModalWarehouse(null);
      setSelectedTargetWarehouseId("");
      loadWarehouses();
    } catch (err) {
      toast.error(err.message || "Failed to transfer stock and delete warehouse");
    } finally {
      setTransferringStock(false);
    }
  };

  const handleAction = async (action, warehouse) => {
    setOpenMenu(null);
    if (action === "view") {
      setDetailWarehouse(warehouse);
      return;
    }
    try {
      if (action === "activate") {
        await warehousesAPI.update(warehouse._id, { status: "active" });
        toast.success("Warehouse activated");
      } else if (action === "deactivate") {
        await warehousesAPI.update(warehouse._id, { status: "inactive" });
        toast.success("Warehouse deactivated");
      } else if (action === "maintenance") {
        await warehousesAPI.update(warehouse._id, { status: "maintenance" });
        toast.success("Warehouse status set to Maintenance");
      } else if (action === "delete") {
        if ((warehouse.currentOccupancy || 0) > 0) {
          setMoveStockModalWarehouse(warehouse);
          const others = warehouses.filter(w => w._id !== warehouse._id && w.status !== "inactive");
          setSelectedTargetWarehouseId(others[0]?._id || "");
          return;
        }
        if (window.confirm(`Are you sure you want to delete "${warehouse.name}"?`)) {
          await warehousesAPI.delete(warehouse._id);
          toast.success("Warehouse deleted successfully");
        } else {
          return;
        }
      }
      loadWarehouses();
    } catch (err) {
      toast.error("Operation failed: " + err.message);
    }
  };

  return (
    <div style={{ fontFamily: "'Segoe UI', system-ui, sans-serif", background: "#f5f5f5", minHeight: "100vh", padding: "32px 40px" }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 }}>
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 40,
              fontWeight: 500,
              color: "#000",
              letterSpacing: "-0.5px"
            }}
          >
            Warehouses
          </h1>
          <p
            style={{
              margin: "8px 0 0",
              color: "#6b7280",
              fontSize: 16
            }}
          >
            Manage fulfillment centers, inventory storage hubs, and facility locations
          </p>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <button onClick={exportWarehouses} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: "10px 20px", cursor: "pointer", fontWeight: 500, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
            <Download size={16} /> Export
          </button>
          <button onClick={() => {
            setEditingWarehouseId(null);
            setForm({
              name: "",
              code: "",
              contactPerson: "",
              phone: "",
              email: "",
              address: "",
              city: "",
              state: "",
              pincode: "",
              capacity: 25000,
              status: "active"
            });
            setFormErrors({});
            setShowAdd(true);
          }} style={{ background: AMBER, color: "#fff", border: "none", borderRadius: 10, padding: "10px 20px", cursor: "pointer", fontWeight: 700, fontSize: 15, display: "flex", alignItems: "center", gap: 6 }}>
            <Plus size={18} /> Add Warehouse
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20, marginBottom: 28 }}>
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "#6b7280" }}>Total Warehouses</p>
          <p style={{ margin: "0 0 8px", fontSize: 42, fontWeight: 500, color: "#111", lineHeight: 1 }}>{totalWarehouses}</p>
          <p style={{ margin: 0, fontSize: 13, color: GREEN, fontWeight: 500 }}>Live registered hubs</p>
        </div>
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "#6b7280" }}>Active Warehouses</p>
          <p style={{ margin: "0 0 8px", fontSize: 42, fontWeight: 500, color: "#111", lineHeight: 1 }}>{activeWarehouses}</p>
          <p style={{ margin: 0, fontSize: 13, color: GREEN, fontWeight: 500 }}>{activeRate}% active rate</p>
        </div>
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "#6b7280" }}>Total Storage Capacity</p>
          <p style={{ margin: "0 0 8px", fontSize: 42, fontWeight: 500, color: "#111", lineHeight: 1 }}>{totalCapacity.toLocaleString()}</p>
          <span style={{ background: AMBER, color: "#fff", padding: "4px 14px", borderRadius: 20, fontSize: 13, fontWeight: 600 }}>
            {totalOccupied.toLocaleString()} units stored ({occupiedRate}% used)
          </span>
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
            All Warehouses & Distribution Centers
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
                placeholder="Search warehouses..."
                style={{ ...inp, width: 240, paddingLeft: 38 }} />
            </div>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              style={{ ...inp, width: 140, cursor: "pointer" }}>
              {["All Status", "Active", "Inactive", "Maintenance"].map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Warehouse Name & Code", "Location", "Contact Person", "Capacity", "Status", "Actions"].map(h => (
                <th key={h} style={{ textAlign: "left", padding: "14px 24px", fontSize: 13, color: "#9ca3af", fontWeight: 600, borderBottom: "1px solid #f3f4f6" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(w => (
              <tr
                key={w._id}
                style={{ borderBottom: "1px solid #f9fafb", cursor: "pointer" }}
                onClick={() => setDetailWarehouse(w)}
                onMouseEnter={e => e.currentTarget.style.background = "#fafafa"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <td style={{ padding: "16px 24px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <WarehouseAvatar name={w.name} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15, color: "#111" }}>{w.name}</div>
                      <div style={{ fontSize: 13, color: AMBER, fontWeight: 600, marginTop: 2 }}>{w.code}</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding: "16px 24px" }}>
                  <div style={{ fontWeight: 500, fontSize: 14, color: "#374151" }}>
                    {w.city ? `${w.city}, ${w.state || ""}` : (w.address || "Location pending")}
                  </div>
                  <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>PIN: {w.pincode || "N/A"}</div>
                </td>
                <td style={{ padding: "16px 24px" }}>
                  <div style={{ fontWeight: 500, fontSize: 14, color: "#374151" }}>{w.contactPerson || "Manager Assigned"}</div>
                  <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>{w.phone || w.email || "No direct phone"}</div>
                </td>
                <td style={{ padding: "16px 24px" }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 5 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, color: "#111" }}>
                      {(w.currentOccupancy || 0).toLocaleString()}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 500, color: "#6b7280" }}>
                      / {(w.capacity || 0).toLocaleString()} units
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5 }}>
                    <div style={{ width: 85, height: 6, borderRadius: 3, background: "#e5e7eb", overflow: "hidden", flexShrink: 0 }}>
                      <div
                        style={{
                          width: `${Math.min(100, Math.max((w.currentOccupancy || 0) > 0 ? 3 : 0, (((w.currentOccupancy || 0) / (w.capacity || 1)) * 100)))}%`,
                          height: "100%",
                          background:
                            ((w.currentOccupancy || 0) / (w.capacity || 1)) > 0.9 ? "#ef4444" :
                            ((w.currentOccupancy || 0) / (w.capacity || 1)) > 0.7 ? "#f59e0b" : "#10b981",
                          borderRadius: 3,
                          transition: "width 0.3s ease"
                        }}
                      />
                    </div>
                    <span style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: ((w.currentOccupancy || 0) / (w.capacity || 1)) > 0.9 ? "#dc2626" : "#6b7280"
                    }}>
                      {(w.currentOccupancy || 0) > 0 && ((w.currentOccupancy || 0) / (w.capacity || 1)) < 0.001
                        ? "<0.1% used"
                        : `${(((w.currentOccupancy || 0) / (w.capacity || 1)) * 100).toFixed(1)}% used`}
                    </span>
                  </div>
                </td>
                <td style={{ padding: "16px 24px" }}>
                  <StatusBadge status={w.status} />
                </td>
                <td style={{ padding: "16px 24px", position: "relative" }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation(); 
                      setOpenMenu(openMenu === w._id ? null : w._id);
                    }}
                    style={{ background: "none", border: "none", cursor: "pointer", fontSize: 22, color: "#9ca3af", padding: "4px 10px", borderRadius: 6 }}>
                    ⋮
                  </button>
                  {openMenu === w._id && (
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
                          setOpenMenu(null);
                          setDetailWarehouse(w);
                        }}
                      />
                      <MenuItem
                        icon="✏️"
                        label="Edit Warehouse"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenu(null);
                          setEditingWarehouseId(w._id);
                          setForm({
                            name: w.name || "",
                            code: w.code || "",
                            contactPerson: w.contactPerson || "",
                            phone: w.phone || "",
                            email: w.email || "",
                            address: w.address || "",
                            city: w.city || "",
                            state: w.state || "",
                            pincode: w.pincode || "",
                            capacity: w.capacity ?? 25000,
                            status: w.status || "active",
                          });
                          setFormErrors({});
                          setShowAdd(true);
                        }}
                        color={AMBER}
                      />
                      {w.status === "active" ? (
                        <MenuItem
                          icon="✕"
                          label="Deactivate"
                          onClick={(e) => { e.stopPropagation(); handleAction("deactivate", w); }}
                          color={RED}
                        />
                      ) : (
                        <MenuItem
                          icon="✓"
                          label="Activate"
                          onClick={(e) => { e.stopPropagation(); handleAction("activate", w); }}
                          color={GREEN}
                        />
                      )}
                      <MenuItem
                        icon="⚠️"
                        label="Set Maintenance"
                        onClick={(e) => { e.stopPropagation(); handleAction("maintenance", w); }}
                        color={AMBER}
                      />
                      <MenuItem
                        icon="🗑"
                        label="Delete Warehouse"
                        onClick={(e) => { e.stopPropagation(); handleAction("delete", w); }}
                        color={RED}
                      />
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: 48, color: "#9ca3af" }}>No warehouses found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {openMenu && <div style={{ position: "fixed", inset: 0, zIndex: 200 }} onClick={() => setOpenMenu(null)} />}

      {/* Add Warehouse Modal */}
      {showAdd && (
        <div style={overlay} onClick={() => { setShowAdd(false); setEditingWarehouseId(null); }}>
          <div style={modalBox} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#111" }}>
                  {editingWarehouseId ? "Edit Warehouse" : "Add New Warehouse"}
                </h2>
                <p style={{ margin: "6px 0 0", color: "#9ca3af", fontSize: 14 }}>
                  {editingWarehouseId ? "Update storage hub or fulfillment center details" : "Add a new storage hub or fulfillment center to the network"}
                </p>
              </div>
              <button onClick={() => { setShowAdd(false); setEditingWarehouseId(null); }} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af" }}>✕</button>
            </div>
            <div style={{ borderTop: "1px solid #f3f4f6", margin: "20px 0" }} />
            
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 16, marginBottom: 16 }}>
              <div>
                <label style={lbl}>Warehouse Name *</label>
                <input
                  value={form.name}
                  onChange={e => {
                    setForm({ ...form, name: e.target.value });
                    if (formErrors.name) setFormErrors({ ...formErrors, name: "" });
                  }}
                  placeholder="e.g. West Coast Distribution Hub"
                  style={{ ...inp, borderColor: formErrors.name ? RED : form.name ? AMBER : "#e5e7eb" }}
                />
                {formErrors.name && <div style={{ color: RED, fontSize: 12, marginTop: 4 }}>{formErrors.name}</div>}
              </div>
              <div>
                <label style={lbl}>Warehouse Code *</label>
                <input
                  value={form.code}
                  onChange={handleCodeChange}
                  placeholder="e.g. WH-PUN-04"
                  style={{ ...inp, textTransform: "uppercase", borderColor: formErrors.code ? RED : "#e5e7eb" }}
                />
                {formErrors.code && <div style={{ color: RED, fontSize: 12, marginTop: 4 }}>{formErrors.code}</div>}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
              <div>
                <label style={lbl}>Contact Person Name</label>
                <input
                  value={form.contactPerson}
                  onChange={e => setForm({ ...form, contactPerson: e.target.value.replace(/[^a-zA-Z\s.'-]/g, "") })}
                  placeholder="Manager / Supervisor Name"
                  style={inp}
                />
              </div>
              <div>
                <label style={lbl}>Contact Phone</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={form.phone}
                  onChange={handlePhoneChange}
                  onKeyDown={handlePhoneKeyDown}
                  placeholder="+971 50 123 4567"
                  style={{ ...inp, borderColor: formErrors.phone ? RED : "#e5e7eb" }}
                />
                {formErrors.phone && <div style={{ color: RED, fontSize: 12, marginTop: 4 }}>{formErrors.phone}</div>}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 16, marginBottom: 16 }}>
              <div>
                <label style={lbl}>Email Address</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={e => {
                    setForm({ ...form, email: e.target.value });
                    if (formErrors.email) setFormErrors({ ...formErrors, email: "" });
                  }}
                  placeholder="warehouse@nashyol.com"
                  style={{ ...inp, borderColor: formErrors.email ? RED : "#e5e7eb" }}
                />
                {formErrors.email && <div style={{ color: RED, fontSize: 12, marginTop: 4 }}>{formErrors.email}</div>}
              </div>
              <div>
                <label style={lbl}>Storage Capacity (Units) *</label>
                <input
                  type="number"
                  min="1"
                  value={form.capacity}
                  onChange={handleCapacityChange}
                  placeholder="25000"
                  style={{ ...inp, borderColor: formErrors.capacity ? RED : "#e5e7eb" }}
                />
                {formErrors.capacity && <div style={{ color: RED, fontSize: 12, marginTop: 4 }}>{formErrors.capacity}</div>}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 16 }}>
              <div>
                <label style={lbl}>City</label>
                <input
                  value={form.city}
                  onChange={e => setForm({ ...form, city: e.target.value.replace(/[^a-zA-Z\s.'-]/g, "") })}
                  placeholder="e.g. Pune"
                  style={inp}
                />
              </div>
              <div>
                <label style={lbl}>State</label>
                <input
                  value={form.state}
                  onChange={e => setForm({ ...form, state: e.target.value.replace(/[^a-zA-Z\s.'-]/g, "") })}
                  placeholder="e.g. Maharashtra"
                  style={inp}
                />
              </div>
              <div>
                <label style={lbl}>Pincode</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.pincode}
                  onChange={handlePincodeChange}
                  placeholder="411001"
                  style={{ ...inp, borderColor: formErrors.pincode ? RED : "#e5e7eb" }}
                />
                {formErrors.pincode && <div style={{ color: RED, fontSize: 12, marginTop: 4 }}>{formErrors.pincode}</div>}
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={lbl}>Full Street Address</label>
              <textarea value={form.address} onChange={e => setForm({ ...form, address: e.target.value })}
                rows={2} placeholder="Industrial Park, Plot No., Landmark..." style={{ ...inp, resize: "none" }} />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={lbl}>Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} style={{ ...inp, cursor: "pointer" }}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <button onClick={() => { setShowAdd(false); setEditingWarehouseId(null); }}
                style={{ padding: "11px 28px", border: "1px solid #e5e7eb", borderRadius: 10, background: "#fff", cursor: "pointer", fontWeight: 600, fontSize: 15 }}>
                Cancel
              </button>
              <button onClick={handleAdd}
                style={{
                  padding: "11px 28px", background: AMBER, color: "#fff", border: "none",
                  borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 15,
                  opacity: (!form.name || !form.code) ? 0.55 : 1
                }}>
                {editingWarehouseId ? "Save Changes" : "Add Warehouse"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Detail Modal */}
      {detailWarehouse && (
        <div style={overlay} onClick={() => setDetailWarehouse(null)}>
          <div style={{ ...modalBox, maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Warehouse Details</h2>
              <button onClick={() => setDetailWarehouse(null)} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af" }}>✕</button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, background: "#f9fafb", borderRadius: 12, padding: 16, marginBottom: 20 }}>
              <WarehouseAvatar name={detailWarehouse.name} />
              <div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{detailWarehouse.name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 13, color: AMBER, fontWeight: 700 }}>{detailWarehouse.code}</span>
                  <StatusBadge status={detailWarehouse.status} />
                </div>
              </div>
            </div>
            {[
              ["Contact Person", detailWarehouse.contactPerson || "Not specified"],
              ["Phone", detailWarehouse.phone || "Not specified"],
              ["Email", detailWarehouse.email || "Not specified"],
              ["Storage Capacity", `${(detailWarehouse.capacity || 0).toLocaleString()} units`],
              ["Current Occupancy", `${(detailWarehouse.currentOccupancy || 0).toLocaleString()} units (${(((detailWarehouse.currentOccupancy || 0) / (detailWarehouse.capacity || 1)) * 100).toFixed(1)}% used)`],
              ["Available Space", `${Math.max(0, (detailWarehouse.capacity || 0) - (detailWarehouse.currentOccupancy || 0)).toLocaleString()} units`],
              ["City / State", `${detailWarehouse.city || ""} ${detailWarehouse.state ? `, ${detailWarehouse.state}` : ""}`.trim() || "N/A"],
              ["Pincode", detailWarehouse.pincode || "N/A"],
              ["Address", detailWarehouse.address || "N/A"],
            ].map(([k, val]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #f3f4f6" }}>
                <span style={{ color: "#6b7280", fontSize: 14 }}>{k}</span>
                <span style={{ fontWeight: 600, color: "#111", fontSize: 14, maxWidth: "60%", textAlign: "right" }}>{val}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}>
              <button onClick={() => setDetailWarehouse(null)}
                style={{ padding: "11px 28px", background: AMBER, color: "#fff", border: "none", borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 15 }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Stock & Delete Warehouse Modal */}
      {moveStockModalWarehouse && (
        <div style={overlay} onClick={() => !transferringStock && setMoveStockModalWarehouse(null)}>
          <div style={{ ...modalBox, maxWidth: 540 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: "#fef3c7", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <AlertTriangle size={22} color="#d97706" />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#111" }}>Move Stock & Delete Warehouse</h2>
                  <p style={{ margin: "2px 0 0", fontSize: 13, color: "#6b7280" }}>Stock must be relocated before this facility can be deleted</p>
                </div>
              </div>
              <button
                disabled={transferringStock}
                onClick={() => setMoveStockModalWarehouse(null)}
                style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af" }}
              >
                ✕
              </button>
            </div>

            {/* Warning callout */}
            <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 12, padding: "16px 18px", marginBottom: 20 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#92400e", marginBottom: 4 }}>
                Warehouse Holds Active Stock
              </div>
              <p style={{ margin: 0, fontSize: 13, color: "#b45309", lineHeight: 1.5 }}>
                <b>{moveStockModalWarehouse.name} ({moveStockModalWarehouse.code})</b> currently holds{" "}
                <span style={{ fontWeight: 800, textDecoration: "underline" }}>
                  {(moveStockModalWarehouse.currentOccupancy || 0).toLocaleString()} units
                </span>{" "}
                of inventory. You cannot delete a warehouse with existing stock. Select an active destination warehouse below to transfer all items before deletion.
              </p>
            </div>

            {/* Destination Warehouse Selector */}
            {(() => {
              const availableDestinations = warehouses.filter(w => w._id !== moveStockModalWarehouse._id && w.status !== "inactive");
              if (availableDestinations.length === 0) {
                return (
                  <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 12, padding: 16, marginBottom: 20, color: "#b91c1c", fontSize: 13 }}>
                    <b>No destination warehouse available!</b>
                    <p style={{ margin: "4px 0 0" }}>
                      There are no other active warehouses to receive this stock. Please create or activate another warehouse first.
                    </p>
                  </div>
                );
              }

              return (
                <div style={{ marginBottom: 24 }}>
                  <label style={{ display: "block", fontSize: 14, fontWeight: 700, color: "#374151", marginBottom: 8 }}>
                    Select Destination Warehouse <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <select
                    value={selectedTargetWarehouseId}
                    onChange={e => setSelectedTargetWarehouseId(e.target.value)}
                    disabled={transferringStock}
                    style={{
                      width: "100%",
                      padding: "12px 14px",
                      borderRadius: 10,
                      border: "1.5px solid #d1d5db",
                      background: "#fff",
                      fontSize: 14,
                      fontWeight: 500,
                      color: "#111",
                      outline: "none",
                      cursor: "pointer"
                    }}
                  >
                    <option value="">-- Choose destination warehouse --</option>
                    {availableDestinations.map(dw => {
                      const freeCapacity = Math.max(0, (dw.capacity || 0) - (dw.currentOccupancy || 0));
                      return (
                        <option key={dw._id} value={dw._id}>
                          {dw.name} ({dw.code}) — {freeCapacity.toLocaleString()} units free capacity
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })()}

            {/* Action buttons */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <button
                type="button"
                disabled={transferringStock}
                onClick={() => setMoveStockModalWarehouse(null)}
                style={{
                  padding: "10px 20px",
                  background: "#f3f4f6",
                  color: "#374151",
                  border: "none",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: 14
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedTargetWarehouseId || transferringStock}
                onClick={handleMoveStockAndDelete}
                style={{
                  padding: "10px 22px",
                  background: !selectedTargetWarehouseId || transferringStock ? "#9ca3af" : RED,
                  color: "#fff",
                  border: "none",
                  borderRadius: 10,
                  cursor: !selectedTargetWarehouseId || transferringStock ? "not-allowed" : "pointer",
                  fontWeight: 700,
                  fontSize: 14,
                  display: "flex",
                  alignItems: "center",
                  gap: 8
                }}
              >
                {transferringStock ? (
                  <>
                    <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #fff", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                    Moving Stock & Deleting...
                  </>
                ) : (
                  <>Move Stock & Delete Warehouse</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
