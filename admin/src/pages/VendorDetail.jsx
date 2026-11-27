import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { vendorsAPI, productsAPI, ordersAPI, categoriesAPI, warehousesAPI, inventoryAPI } from "../services/api";
import { toast } from "sonner";
import { downloadCSV } from "../utils/exportCSV";
import {
  TrendingUp, Download, Pencil, Star, Package, DollarSign,
  Phone, Calendar, MapPin, Mail, CheckCircle, AlertCircle,
  Eye, Trash2, Plus, CreditCard, Upload, FileText, Menu, X, ShieldAlert
} from "lucide-react";

const initialProducts = [];
const paymentHistory = [];

const businessDocuments = [];

const categoryColors = {
  License: { bg: "#dbeafe", color: "#1d4ed8" },
  Tax:     { bg: "#fef9c3", color: "#a16207" },
  Banking: { bg: "#fce7f3", color: "#be185d" },
};
const statusStyle = {
  "Paid":           { bg: "#dcfce7", color: "#15803d" },
  "Partially Paid": { bg: "#ffedd5", color: "#c2410c" },
  "Pending":        { bg: "#fee2e2", color: "#b91c1c" },
};

/* ─────────────────────────── Mobile Responsive CSS ─────────────────────────── */
const STYLES = `
  *{box-sizing:border-box;margin:0;padding:0;}
  .vd2-page{font-family:'Segoe UI',system-ui,sans-serif;background:#f8f8f8;min-height:100vh;}

  /* nav */
  .vd2-nav{background:#fff;border-bottom:1px solid #e5e7eb;padding:12px 24px;
    display:flex;align-items:center;justify-content:space-between;
    position:sticky;top:0;z-index:10;flex-wrap:wrap;gap:10px;}
  .vd2-nav-actions{display:flex;gap:10px;flex-wrap:wrap;}

  /* body */
  .vd2-body{max-width:1080px;margin:0 auto;padding:24px;display:flex;flex-direction:column;gap:20px;}

  /* vendor card */
  .vd2-info-meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 32px;}
  .vd2-info-stats{display:flex;align-items:center;gap:20px;flex-wrap:wrap;}

  /* stat grid */
  .vd2-stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;}

  /* tabs */
  .vd2-tabs{display:flex;gap:4px;background:#fff;border-radius:12px;
    border:1px solid #e5e7eb;padding:4px;width:fit-content;flex-wrap:wrap;}

  /* table wrapper — horizontal scroll on mobile */
  .vd2-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -20px;padding:0 20px;}
  .vd2-tbl{width:100%;border-collapse:collapse;min-width:600px;}
  .vd2-th{text-align:left;padding:12px 16px;font-size:12px;color:#9ca3af;font-weight:600;border-bottom:1px solid #f3f4f6;}
  .vd2-td{padding:14px 16px;font-size:13px;}
  .vd2-tr{border-bottom:1px solid #f9fafb;}
  .vd2-tr:last-child{border-bottom:none;}
  .vd2-tr:hover{background:#fafafa;}

  /* business grid */
  .vd2-biz-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;}

  /* modal */
  .vd2-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.4);
    display:flex;align-items:center;justify-content:center;z-index:1000;padding:16px;}
  .vd2-modal{background:#fff;border-radius:20px;padding:28px;width:100%;
    max-width:500px;box-shadow:0 24px 60px rgba(0,0,0,0.18);
    max-height:90vh;overflow-y:auto;}
  .vd2-modal-sm{max-width:380px;}
  .vd2-modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;}

  /* form */
  .vd2-inp{width:100%;border:1px solid #e5e7eb;border-radius:10px;
    padding:12px 14px;font-size:14px;outline:none;font-family:inherit;background:#fff;}
  .vd2-inp:focus{border-color:#f97316;box-shadow:0 0 0 3px rgba(249,115,22,0.15);}
  .vd2-inp-hi{border-color:#f97316;box-shadow:0 0 0 3px rgba(249,115,22,0.15);}
  .vd2-inp-disabled{background:#f9fafb;color:#6b7280;cursor:default;}
  .vd2-lbl{display:block;margin-bottom:5px;font-size:13px;font-weight:600;color:#374151;}
  .vd2-select{width:100%;border:1px solid #e5e7eb;border-radius:10px;
    padding:12px 14px;font-size:14px;outline:none;font-family:inherit;
    background:#fff;cursor:pointer;}
  .vd2-select:focus{border-color:#f97316;box-shadow:0 0 0 3px rgba(249,115,22,0.15);}

  /* btn */
  .vd2-btn-ghost{background:#fff;border:1px solid #e5e7eb;border-radius:10px;
    padding:10px 16px;cursor:pointer;font-weight:500;font-size:13px;
    display:flex;align-items:center;gap:6px;font-family:inherit;color:#374151;}
  .vd2-btn-ghost:hover{background:#f9fafb;}
  .vd2-btn-primary{background:#f97316;color:#fff;border:none;border-radius:10px;
    padding:10px 16px;cursor:pointer;font-weight:700;font-size:13px;
    display:flex;align-items:center;gap:6px;font-family:inherit;}
  .vd2-btn-primary:hover{background:#ea6a0a;}
  .vd2-btn-cancel{background:#fff;border:1px solid #e5e7eb;border-radius:10px;
    padding:12px 20px;cursor:pointer;font-weight:600;font-size:14px;font-family:inherit;}
  .vd2-btn-cancel:hover{background:#f9fafb;}
  .vd2-btn-save{background:#f97316;color:#fff;border:none;border-radius:10px;
    padding:12px 20px;cursor:pointer;font-weight:700;font-size:14px;font-family:inherit;}
  .vd2-btn-save:hover{background:#ea6a0a;}
  .vd2-btn-save:disabled{opacity:0.5;cursor:not-allowed;}

  /* Mobile Action Menu */
  .vd2-mobile-menu-btn{display:none;}
  .vd2-mobile-action-menu{display:none;}

  /* ═══════════ MOBILE FIRST RESPONSIVE ═══════════ */
  @media(max-width:768px){
    .vd2-nav{padding:12px 16px;}
    .vd2-nav-actions{width:100%;}
    .vd2-nav-actions button{flex:1;justify-content:center;}
    .vd2-body{padding:16px;}
    
    /* Vendor Info */
    .vd2-info-meta{grid-template-columns:1fr;gap:8px;}
    .vd2-info-stats{gap:12px;}
    .vd2-info-stats span{display:none;}
    
    /* Stat Cards */
    .vd2-stat-grid{grid-template-columns:1fr;gap:12px;}
    
    /* Tabs */
    .vd2-tabs{width:100%;}
    .vd2-tabs button{flex:1;text-align:center;padding:10px 8px;font-size:12px;}
    
    /* Business Grid */
    .vd2-biz-grid{grid-template-columns:1fr;gap:16px;}
    
    /* Modals */
    .vd2-modal{padding:20px;max-height:85vh;}
    .vd2-modal-grid{grid-template-columns:1fr;gap:12px;}
    .vd2-modal-footer{flex-direction:column;}
    .vd2-modal-footer button{width:100%;}
    
    /* Vendor Hero */
    .vd2-vendor-hero{flex-direction:column;align-items:flex-start !important;}
    .vd2-vendor-hero > div:first-child{margin-bottom:8px;}
    
    /* Mobile Action Menu - Show on Mobile */
    .vd2-mobile-menu-btn{
      display:flex;
      position:fixed;
      bottom:20px;
      right:20px;
      width:56px;
      height:56px;
      border-radius:28px;
      background:#f97316;
      color:#fff;
      border:none;
      align-items:center;
      justify-content:center;
      box-shadow:0 4px 12px rgba(249,115,22,0.4);
      z-index:100;
      cursor:pointer;
    }
    
    .vd2-mobile-action-menu{
      display:block;
      position:fixed;
      bottom:90px;
      right:20px;
      background:#fff;
      border-radius:16px;
      box-shadow:0 4px 20px rgba(0,0,0,0.15);
      padding:8px;
      z-index:101;
      min-width:200px;
    }
    
    .vd2-mobile-action-menu button{
      display:flex;
      align-items:center;
      gap:12px;
      width:100%;
      padding:14px 16px;
      border:none;
      background:none;
      text-align:left;
      font-size:14px;
      font-weight:500;
      color:#374151;
      border-radius:10px;
      cursor:pointer;
    }
    
    .vd2-mobile-action-menu button:hover,
    .vd2-mobile-action-menu button:active{
      background:#f3f4f6;
    }
    
    .vd2-mobile-action-menu hr{
      margin:8px 0;
      border:none;
      border-top:1px solid #e5e7eb;
    }

    /* Hide desktop actions on mobile */
    .vd2-desktop-actions{display:none !important;}
  }

  @media(min-width:480px) and (max-width:768px){
    .vd2-stat-grid{grid-template-columns:1fr 1fr;}
  }

  @media(min-width:769px){
    .vd2-mobile-menu-btn{display:none !important;}
    .vd2-mobile-action-menu{display:none !important;}
  }
`;

/* ─────────────────────────── helpers ─────────────────────────── */
function Badge({ label, bg, color, border }) {
  let text = label;
  if (typeof label === "object" && label !== null) {
    text = label.name || label.title || label.label || String(label);
  } else {
    text = String(label ?? "");
  }
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", padding: "4px 12px",
      borderRadius: 20, fontSize: 11, fontWeight: 600,
      background: bg, color, border: border ? `1px solid ${color}` : "none",
      whiteSpace: "nowrap"
    }}>{text}</span>
  );
}

function IconBtn({ icon, color, onClick, title }) {
  return (
    <button title={title} onClick={onClick}
      style={{ background: "none", border: "none", cursor: "pointer", color: color || "#9ca3af", padding: "8px", display: "flex", alignItems: "center", borderRadius: 6 }}
      onMouseEnter={e => e.currentTarget.style.background = "#f3f4f6"}
      onMouseLeave={e => e.currentTarget.style.background = "none"}>
      {icon}
    </button>
  );
}

function FormField({ label, error, children }) {
  return (
    <div>
      <label className="vd2-lbl">{label}</label>
      {children}
      {error && <span style={{ color: "#ef4444", fontSize: 12, marginTop: 4, display: "block" }}>{error}</span>}
    </div>
  );
}

/* ─────────────────────────── Modals ─────────────────────────── */

/** Edit Purchased Product from Vendor modal (Items 6, 7) */
function EditProductModal({ product, vendorName, categories = [], warehouses = [], onClose, onSave }) {
  const [form, setForm] = useState({
    name: product.name,
    sku: product.sku,
    category: product.category,
    subCategory: product.subCategory || "",
    warehouse: product.warehouse || (warehouses[0]?.name || ""),
    price: product.price,
    stock: product.stock,
    paidAmount: product.paidAmount || "",
    paymentMethod: product.paymentMethod || "Bank Transfer",
    description: product.description || ""
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const valid = form.name && form.sku && form.category && form.price !== "" && form.stock !== "";

  const selectedCatObj = categories.find(c => c.name === form.category || c._id === form.category);
  const subCats = selectedCatObj?.subCategories || [];

  return (
    <div className="vd2-overlay" onClick={onClose}>
      <div className="vd2-modal" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#111" }}>Edit Purchased Product from Vendor</h2>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9ca3af" }}>Update purchased product details for {vendorName}</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af", padding: "4px 8px" }}>✕</button>
        </div>
        <div style={{ borderTop: "1px solid #f3f4f6", margin: "16px 0" }} />

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <FormField label="Purchased Product Name *">
            <input value={form.name} onChange={e => set("name", e.target.value)}
              placeholder="Enter product name"
              className={`vd2-inp ${form.name ? "vd2-inp-hi" : ""}`} />
          </FormField>

          <div className="vd2-modal-grid">
            <FormField label="SKU *">
              <input value={form.sku} onChange={e => set("sku", e.target.value)}
                placeholder="e.g., WBH-001" className="vd2-inp" />
            </FormField>
            <FormField label="Category *">
              <select value={form.category} onChange={e => { set("category", e.target.value); set("subCategory", ""); }} className="vd2-select">
                <option value="">Select category</option>
                {categories.map(c => <option key={c._id || c.name} value={c.name}>{c.name}</option>)}
              </select>
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Subcategory">
              <select value={form.subCategory} onChange={e => set("subCategory", e.target.value)} className="vd2-select">
                <option value="">Select subcategory</option>
                {subCats.map(sc => <option key={sc._id || sc.name} value={sc.name}>{sc.name}</option>)}
              </select>
            </FormField>
            <FormField label="Warehouse (Destination) *">
              <select value={form.warehouse} onChange={e => set("warehouse", e.target.value)} className="vd2-select">
                <option value="">Select warehouse</option>
                {warehouses.map(w => <option key={w._id || w.name} value={w.name}>{w.name} ({w.code})</option>)}
              </select>
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Price (AED) *">
              <input value={form.price} onChange={e => set("price", e.target.value)}
                placeholder="e.g., 89.99" type="number" className="vd2-inp" />
            </FormField>
            <FormField label="Stock *">
              <input value={form.stock} onChange={e => set("stock", e.target.value)}
                placeholder="e.g., 100" type="number" className="vd2-inp" />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Paid Amount to Vendor (AED)">
              <input value={form.paidAmount} onChange={e => set("paidAmount", e.target.value)}
                placeholder="e.g., 30.00" type="number" className="vd2-inp" />
            </FormField>
            <FormField label="Payment Method">
              <select value={form.paymentMethod} onChange={e => set("paymentMethod", e.target.value)} className="vd2-select">
                <option value="In Hand">In Hand</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash & Cheques">Cash & Cheques</option>
                <option value="Credit">Credit</option>
              </select>
            </FormField>
          </div>

          <FormField label="Product Description">
            <textarea value={form.description} onChange={e => set("description", e.target.value)}
              placeholder="Enter product description (optional)" rows={3}
              className="vd2-inp" style={{ resize: "none" }} />
          </FormField>
        </div>

        <div className="vd2-modal-footer" style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
          <button className="vd2-btn-cancel" onClick={onClose}>Cancel</button>
          <button className="vd2-btn-save" disabled={!valid}
            onClick={() => { onSave({ ...product, ...form, price: parseFloat(form.price), stock: parseInt(form.stock) }); onClose(); }}>
            Update Purchased Product
          </button>
        </div>
      </div>
    </div>
  );
}

/** View Purchased Product details modal (Item 11) */
function ViewProductModal({ product, onClose }) {
  if (!product) return null;
  return (
    <div className="vd2-overlay" onClick={onClose}>
      <div className="vd2-modal" style={{ width: 720, maxWidth: "95%", maxHeight: "90vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#111" }}>Purchased Product Details</h2>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9ca3af" }}>Information on vendor purchased item & variant breakdown</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af", padding: "4px 8px" }}>✕</button>
        </div>
        <div style={{ borderTop: "1px solid #f3f4f6", margin: "16px 0" }} />

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[
            ["Product Name", product.name],
            ["SKU", product.sku],
            ["Category", product.category],
            ["Subcategory", product.subCategory || "—"],
            ["Warehouse", product.warehouse || "Central Warehouse"],
            ["Unit Price / Pricing", product.priceDisplay || `AED ${(Number(product.price) || 0).toFixed(2)}`],
            ["Purchased Quantity", `${product.purchasedQty || product.purchasedStock || product.stock || 0} units`],
            ["Current In-Stock", `${product.stock} units`],
            ["Units Sold", `${product.sold || 0} units`],
            ["Total Value", product.total || `AED ${((product.price || 0) * (product.stock || 0)).toFixed(2)}`],
            ["Paid Amount to Vendor", `AED ${(Number(product.paidAmount) || 0).toFixed(2)}`],
            ["Pending Balance", `AED ${(Number(product.pendingAmount) || 0).toFixed(2)}`],
            ["Payment Status", product.paymentStatus || "Pending"],
            ["Payment Method", product.paymentMethod || "Bank Transfer"],
            ["Description", product.description || "No description provided"],
          ].map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #f9fafb" }}>
              <span style={{ fontSize: 13, color: "#6b7280" }}>{k}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111", maxWidth: 360, textAlign: "right" }}>{v}</span>
            </div>
          ))}
        </div>

        {/* Product Variants Breakdown */}
        {Array.isArray(product.variants) && product.variants.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#111" }}>
                Product Variants Breakdown ({product.variants.length})
              </h4>
              <span style={{ fontSize: 11, background: "#fff7ed", color: "#c2410c", padding: "2px 8px", borderRadius: 10, fontWeight: 600 }}>
                Total Allocated: {product.stock} units
              </span>
            </div>
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden", maxHeight: 260, overflowY: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                <thead style={{ background: "#f9fafb", position: "sticky", top: 0, zIndex: 1 }}>
                  <tr style={{ borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontSize: 11, textTransform: "uppercase" }}>
                    <th style={{ padding: "8px 12px" }}>Variant / SKU</th>
                    <th style={{ padding: "8px 12px" }}>Attributes</th>
                    <th style={{ padding: "8px 12px" }}>Price (AED)</th>
                    <th style={{ padding: "8px 12px" }}>Stock</th>
                    <th style={{ padding: "8px 12px" }}>Subtotal</th>
                    <th style={{ padding: "8px 12px" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {product.variants.map((v, vIdx) => {
                    const vStock = Number(v.currentStock || 0);
                    const vPrice = Number(v.sellingPrice != null ? v.sellingPrice : product.price || 0);
                    const vTotal = vStock * vPrice;
                    const attrStr = Array.isArray(v.attributes) && v.attributes.length > 0
                      ? v.attributes.map(a => `${a.name}: ${a.value}`).join(" | ")
                      : v.combinationKey || "Standard";
                    return (
                      <tr key={v._id || v.sku || vIdx} style={{ borderBottom: "1px solid #f3f4f6" }}>
                        <td style={{ padding: "8px 12px", fontFamily: "monospace", fontWeight: 600, color: "#111" }}>
                          {v.sku}
                        </td>
                        <td style={{ padding: "8px 12px", color: "#4b5563" }}>
                          {attrStr}
                        </td>
                        <td style={{ padding: "8px 12px", fontWeight: 600, color: "#111" }}>
                          AED {vPrice.toFixed(2)}
                        </td>
                        <td style={{ padding: "8px 12px", fontWeight: 700, color: vStock === 0 ? "#ef4444" : "#111" }}>
                          {vStock}
                        </td>
                        <td style={{ padding: "8px 12px", fontWeight: 600, color: "#16a34a" }}>
                          AED {vTotal.toFixed(2)}
                        </td>
                        <td style={{ padding: "8px 12px" }}>
                          <span style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: "2px 6px",
                            borderRadius: 10,
                            background: v.isActive !== false ? "#dcfce7" : "#f3f4f6",
                            color: v.isActive !== false ? "#166534" : "#6b7280",
                          }}>
                            {v.isActive !== false ? "Active" : "Inactive"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Vendor Purchase & Supplier Shipment History */}
        {Array.isArray(product.movements) && product.movements.filter(m => m.type === "in").length > 0 && (
          <div style={{ marginTop: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#111" }}>
                Purchase & Supplier Shipment History ({product.movements.filter(m => m.type === "in").length})
              </h4>
              <span style={{ fontSize: 11, background: "#f0fdf4", color: "#166534", padding: "2px 8px", borderRadius: 10, fontWeight: 600 }}>
                Total Purchased: {product.purchasedQty || product.purchasedStock || product.stock || 0} units
              </span>
            </div>
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden", maxHeight: 220, overflowY: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                <thead style={{ background: "#f9fafb", position: "sticky", top: 0, zIndex: 1 }}>
                  <tr style={{ borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontSize: 11, textTransform: "uppercase" }}>
                    <th style={{ padding: "8px 12px" }}>Date</th>
                    <th style={{ padding: "8px 12px" }}>Intake / Reason</th>
                    <th style={{ padding: "8px 12px" }}>Units Added</th>
                    <th style={{ padding: "8px 12px" }}>Recorded By</th>
                  </tr>
                </thead>
                <tbody>
                  {product.movements.filter(m => m.type === "in").map((m, mIdx) => (
                    <tr key={m._id || mIdx} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "8px 12px", color: "#6b7280" }}>
                        {m.date ? new Date(m.date).toLocaleDateString() : "—"}
                      </td>
                      <td style={{ padding: "8px 12px", fontWeight: 600, color: "#111" }}>
                        {m.reason || "Supplier shipment"}
                      </td>
                      <td style={{ padding: "8px 12px", fontWeight: 700, color: "#16a34a" }}>
                        +{m.units} units
                      </td>
                      <td style={{ padding: "8px 12px", color: "#6b7280" }}>
                        {m.by || "Admin User"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}>
          <button className="vd2-btn-save" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

/** Edit Vendor Details Modal (Item 5) */
function EditVendorModal({ vendorData, onClose, onSave }) {
  const [form, setForm] = useState({
    storeName: vendorData?.storeName || vendorData?.name || "",
    ownerName: vendorData?.ownerName || vendorData?.owner?.name || "",
    email: vendorData?.email || vendorData?.owner?.email || "",
    phone: vendorData?.phone || "",
    license: vendorData?.license || "",
    taxId: vendorData?.taxId || "",
    address: vendorData?.address || "",
    paymentMethod: vendorData?.paymentMethod || "Bank Transfer",
    bankAccount: vendorData?.bankAccount || "",
  });
  const [errors, setErrors] = useState({});

  const validate = () => {
    const errs = {};
    if (!form.storeName || !form.storeName.trim()) {
      errs.storeName = "Store name is required.";
    } else if (form.storeName.trim().length < 2) {
      errs.storeName = "Store name must be at least 2 characters.";
    }

    if (!form.ownerName || !form.ownerName.trim()) {
      errs.ownerName = "Owner name is required.";
    } else if (form.ownerName.trim().length < 2) {
      errs.ownerName = "Owner name must be at least 2 characters.";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!form.email || !form.email.trim()) {
      errs.email = "Email address is required.";
    } else if (!emailRegex.test(form.email.trim())) {
      errs.email = "Please enter a valid email address.";
    }

    if (form.phone && form.phone.trim()) {
      const cleanPhone = form.phone.trim().replace(/[\s\-()]/g, "");
      if (cleanPhone.length < 7 || !/^[+]?\d+$/.test(cleanPhone)) {
        errs.phone = "Please enter a valid phone number (at least 7 digits).";
      }
    }

    if (form.taxId && form.taxId.trim() && form.taxId.trim().length < 3) {
      errs.taxId = "Tax ID must be at least 3 characters.";
    }

    return errs;
  };

  const set = (k, v) => {
    setForm(f => ({ ...f, [k]: v }));
    if (errors[k]) setErrors(prev => ({ ...prev, [k]: "" }));
  };

  const handleSave = () => {
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      toast.error(Object.values(errs)[0]);
      return;
    }
    onSave({
      ...form,
      storeName: form.storeName.trim(),
      ownerName: form.ownerName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      license: form.license.trim(),
      taxId: form.taxId.trim(),
      address: form.address.trim(),
      bankAccount: form.bankAccount.trim(),
    });
    onClose();
  };

  return (
    <div className="vd2-overlay" onClick={onClose}>
      <div className="vd2-modal" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#111" }}>Edit Vendor Profile</h2>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9ca3af" }}>Update store information, license, and tax info</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af", padding: "4px 8px" }}>✕</button>
        </div>
        <div style={{ borderTop: "1px solid #f3f4f6", margin: "16px 0" }} />

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="vd2-modal-grid">
            <FormField label="Store Name *" error={errors.storeName}>
              <input
                value={form.storeName}
                onChange={e => set("storeName", e.target.value)}
                className="vd2-inp"
                style={{ borderColor: errors.storeName ? "#ef4444" : undefined }}
              />
            </FormField>
            <FormField label="Owner Name *" error={errors.ownerName}>
              <input
                value={form.ownerName}
                onChange={e => set("ownerName", e.target.value)}
                className="vd2-inp"
                style={{ borderColor: errors.ownerName ? "#ef4444" : undefined }}
              />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Email Address *" error={errors.email}>
              <input
                type="email"
                value={form.email}
                onChange={e => set("email", e.target.value)}
                className="vd2-inp"
                style={{ borderColor: errors.email ? "#ef4444" : undefined }}
              />
            </FormField>
            <FormField label="Phone Number" error={errors.phone}>
              <input
                value={form.phone}
                onChange={e => set("phone", e.target.value)}
                className="vd2-inp"
                style={{ borderColor: errors.phone ? "#ef4444" : undefined }}
              />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Business License">
              <input value={form.license} onChange={e => set("license", e.target.value)} className="vd2-inp" />
            </FormField>
            <FormField label="Tax ID" error={errors.taxId}>
              <input
                value={form.taxId}
                onChange={e => set("taxId", e.target.value)}
                className="vd2-inp"
                style={{ borderColor: errors.taxId ? "#ef4444" : undefined }}
              />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Default Payment Method">
              <select value={form.paymentMethod} onChange={e => set("paymentMethod", e.target.value)} className="vd2-select">
                <option value="In Hand">In Hand</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash & Cheques">Cash & Cheques</option>
                <option value="Credit">Credit</option>
              </select>
            </FormField>
            <FormField label="Bank Account Details">
              <input value={form.bankAccount} onChange={e => set("bankAccount", e.target.value)} placeholder="IBAN / Account Number" className="vd2-inp" />
            </FormField>
          </div>

          <FormField label="Business Address">
            <input value={form.address} onChange={e => set("address", e.target.value)} className="vd2-inp" />
          </FormField>
        </div>

        <div className="vd2-modal-footer" style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
          <button className="vd2-btn-cancel" onClick={onClose}>Cancel</button>
          <button className="vd2-btn-save" onClick={handleSave}>
            Save Vendor Profile
          </button>
        </div>
      </div>
    </div>
  );
}

/** Add Payment modal for specific product */
function AddPaymentModal({ product, onClose, onSave }) {
  const totalAmount = (Number(product.price) || 0) * (Number(product.stock) || 1);
  const currentPaid = Number(product.paidAmount) || 0;
  const balance = Math.max(0, totalAmount - currentPaid);
  const [payAmt, setPayAmt] = useState(balance > 0 ? String(balance) : "");
  const [payMethod, setPayMethod] = useState(product.paymentMethod || "Bank Transfer");
  const [refNo, setRefNo] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!payAmt || parseFloat(payAmt) <= 0 || submitting) return;
    setSubmitting(true);
    try {
      await onSave({
        amount: parseFloat(payAmt),
        productId: product._id || product.id,
        paymentMethod: payMethod,
        referenceNumber: refNo || `VP-${Date.now().toString().slice(-6)}`,
        paymentDate: payDate,
        notes: notes || `Payment for ${product.name}`,
      });
      onClose();
    } catch (_) {
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vd2-overlay" onClick={onClose}>
      <div className="vd2-modal vd2-modal-sm" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#111" }}>Add Payment to Vendor</h2>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9ca3af" }}>Record payment for "{product.name}"</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af", padding: "4px 8px" }}>✕</button>
        </div>
        <div style={{ borderTop: "1px solid #f3f4f6", margin: "16px 0" }} />

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <FormField label="Purchased Product">
            <input value={`${product.name} (${product.sku || "SKU"})`} disabled className="vd2-inp vd2-inp-disabled" />
          </FormField>
          
          <div className="vd2-modal-grid">
            <FormField label="Total Cost">
              <input value={`AED ${totalAmount.toFixed(2)}`} disabled className="vd2-inp vd2-inp-disabled" />
            </FormField>
            <FormField label="Already Paid">
              <input value={`AED ${currentPaid.toFixed(2)}`} disabled className="vd2-inp vd2-inp-disabled" />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Outstanding Balance">
              <input value={`AED ${balance.toFixed(2)}`} disabled className="vd2-inp vd2-inp-disabled" style={{ color: "#ea580c", fontWeight: 700 }} />
            </FormField>
            <FormField label="Payment Amount (AED) *">
              <input value={payAmt} onChange={e => setPayAmt(e.target.value)}
                placeholder="Enter payment amount" type="number" min="0.01" step="any"
                className={`vd2-inp ${payAmt ? "vd2-inp-hi" : ""}`} />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Payment Method *">
              <select value={payMethod} onChange={e => setPayMethod(e.target.value)} className="vd2-select">
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="In Hand">In Hand</option>
                <option value="Cash & Cheques">Cash & Cheques</option>
                <option value="Credit">Credit</option>
                <option value="Card">Card</option>
                <option value="Cheque">Cheque</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
            <FormField label="Payment Date *">
              <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} className="vd2-inp" />
            </FormField>
          </div>

          <FormField label="Reference / Cheque #">
            <input value={refNo} onChange={e => setRefNo(e.target.value)} placeholder="e.g. UTR-0987654321" className="vd2-inp" />
          </FormField>
        </div>

        <div className="vd2-modal-footer" style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
          <button className="vd2-btn-cancel" onClick={onClose} disabled={submitting}>Cancel</button>
          <button className="vd2-btn-save" disabled={!payAmt || parseFloat(payAmt) <= 0 || submitting} onClick={handleSubmit}>
            {submitting ? "Recording..." : "Record Payment"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Record General / Allocated Payment to Vendor modal */
function RecordPaymentModal({ vendorName, products = [], pendingAmount = 0, onClose, onSave }) {
  const [amount, setAmount] = useState(pendingAmount > 0 ? String(pendingAmount) : "");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedProd = products.find(p => String(p.id || p._id) === String(selectedProductId));
  const prodPending = selectedProd
    ? Math.max(0, ((Number(selectedProd.price) || 0) * (Number(selectedProd.stock) || 0)) - (Number(selectedProd.paidAmount) || 0))
    : pendingAmount;

  const valid = amount && parseFloat(amount) > 0;

  const handleSubmit = async () => {
    if (!valid || submitting) return;
    setSubmitting(true);
    try {
      await onSave({
        amount: parseFloat(amount),
        productId: selectedProductId || null,
        paymentMethod,
        referenceNumber: referenceNumber || `VP-${Date.now().toString().slice(-6)}`,
        paymentDate,
        notes,
      });
      onClose();
    } catch (_) {
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vd2-overlay" onClick={onClose}>
      <div className="vd2-modal vd2-modal-sm" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#111" }}>Record Payment to Vendor</h2>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9ca3af" }}>Log a payment made to {vendorName}</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#9ca3af", padding: "4px 8px" }}>✕</button>
        </div>
        <div style={{ borderTop: "1px solid #f3f4f6", margin: "16px 0" }} />

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <FormField label="Allocate Payment Towards">
            <select
              value={selectedProductId}
              onChange={e => {
                setSelectedProductId(e.target.value);
                const p = products.find(prod => String(prod.id || prod._id) === String(e.target.value));
                if (p) {
                  const bal = Math.max(0, ((Number(p.price) || 0) * (Number(p.stock) || 0)) - (Number(p.paidAmount) || 0));
                  setAmount(bal > 0 ? String(bal) : "");
                } else {
                  setAmount(pendingAmount > 0 ? String(pendingAmount) : "");
                }
              }}
              className="vd2-select"
            >
              <option value="">General Balance (Auto-distribute across pending items)</option>
              {products.map(p => (
                <option key={p.id || p._id} value={p.id || p._id}>
                  {p.name} (Pending: AED {Math.max(0, ((Number(p.price) || 0) * (Number(p.stock) || 0)) - (Number(p.paidAmount) || 0)).toFixed(2)})
                </option>
              ))}
            </select>
          </FormField>

          <div className="vd2-modal-grid">
            <FormField label="Target Outstanding Balance">
              <input
                value={`AED ${Number(prodPending || 0).toFixed(2)}`}
                disabled
                className="vd2-inp vd2-inp-disabled"
              />
            </FormField>
            <FormField label="Payment Amount (AED) *">
              <input
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="e.g. 500.00"
                type="number"
                min="0.01"
                step="any"
                className={`vd2-inp ${amount ? "vd2-inp-hi" : ""}`}
              />
            </FormField>
          </div>

          <div className="vd2-modal-grid">
            <FormField label="Payment Method *">
              <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="vd2-select">
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="In Hand">In Hand</option>
                <option value="Cash & Cheques">Cash & Cheques</option>
                <option value="Credit">Credit</option>
                <option value="Card">Card</option>
                <option value="Cheque">Cheque</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
            <FormField label="Payment Date *">
              <input
                type="date"
                value={paymentDate}
                onChange={e => setPaymentDate(e.target.value)}
                className="vd2-inp"
              />
            </FormField>
          </div>

          <FormField label="Reference / Cheque #">
            <input
              value={referenceNumber}
              onChange={e => setReferenceNumber(e.target.value)}
              placeholder="e.g., UTR-12345678 or Cheque #004"
              className="vd2-inp"
            />
          </FormField>

          <FormField label="Notes / Description (Optional)">
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add payment notes or receipt details..."
              rows={2}
              className="vd2-inp"
              style={{ resize: "none" }}
            />
          </FormField>
        </div>

        <div className="vd2-modal-footer" style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
          <button className="vd2-btn-cancel" onClick={onClose} disabled={submitting}>Cancel</button>
          <button className="vd2-btn-save" disabled={!valid || submitting} onClick={handleSubmit}>
            {submitting ? "Recording Payment..." : "Record Payment"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── Main Component ─────────────────────────── */
export default function VendorDetail({ initialTab }) {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryTab = new URLSearchParams(location.search).get("tab");
  const [activeTab, setActiveTab] = useState(initialTab || location.state?.tab || queryTab || "products");
  const [vendorData, setVendorData] = useState(location.state?.vendor || null);
  const [products, setProducts] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [vendorStatus, setVendorStatus] = useState("active");
  const [categories, setCategories] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [savingProduct, setSavingProduct] = useState(false);
  const [stats, setStats] = useState({
    totalPurchases: 0,
    totalRevenue: 0,
    paidAmount: 0,
    pendingAmount: 0,
    partiallyPaidAmount: 0,
    salesCount: 0,
    paidPaymentsCount: 0,
    pendingPaymentsCount: 0,
  });

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadVendorDetails = useCallback(async () => {
    try {
      let currentVendor = location.state?.vendor;
      const targetVendorId = id || currentVendor?._id || currentVendor?.id;
      if (targetVendorId) {
        const res = await vendorsAPI.getById(targetVendorId).catch(() => null);
        if (res) {
          currentVendor = res;
          if (isMountedRef.current) {
            setVendorData(res);
            setVendorStatus(res.approvalStatus || res.status || "active");
          }
        }
      }

      // 1. Fetch vendor payments & financial overview from backend
      const paymentsRes = targetVendorId ? await vendorsAPI.getPayments(targetVendorId).catch(() => null) : null;

      // 2. Fetch products, orders & inventory to calculate real stats & list
      const [allProdsRes, allOrdersRes, allInvsRes] = await Promise.allSettled([
        productsAPI.getAll({ limit: 1000 }),
        ordersAPI.getAll(),
        inventoryAPI.getAll({ limit: 1000 }),
      ]);

      const rawProducts = allProdsRes.status === "fulfilled"
        ? (Array.isArray(allProdsRes.value) ? allProdsRes.value : allProdsRes.value?.products || [])
        : [];

      const rawOrders = allOrdersRes.status === "fulfilled"
        ? (Array.isArray(allOrdersRes.value) ? allOrdersRes.value : allOrdersRes.value?.orders || [])
        : [];

      const rawInvs = allInvsRes.status === "fulfilled"
        ? (Array.isArray(allInvsRes.value) ? allInvsRes.value : allInvsRes.value?.inventory || allInvsRes.value?.items || allInvsRes.value?.data || [])
        : [];

      const getStrId = (val) => {
        if (!val) return "";
        if (typeof val === "string") return val;
        if (typeof val === "object") return String(val._id || val.id || val.storeName || val.name || "");
        return String(val);
      };

      const vendorIdStr = getStrId(targetVendorId).toLowerCase();
      const vendorNameStr = getStrId(currentVendor?.storeName || currentVendor?.name).toLowerCase();

      // Filter products for this vendor
      const vendorProds = (rawProducts || []).filter((p) => {
        if (!p) return false;
        const pVendorStr = getStrId(p.vendor).toLowerCase();
        const pBrandStr = getStrId(p.brand).toLowerCase();
        const pVendorIdStr = getStrId(p.vendorId || p.vendor?._id).toLowerCase();

        const hasMatchingVariant = (p.variants || []).some((v) => {
          const vVendorId = getStrId(v?.currentVendor).toLowerCase();
          const vVendorName = getStrId(v?.vendorName || v?.vendor).toLowerCase();
          return (
            (vendorIdStr && vVendorId === vendorIdStr) ||
            (vendorNameStr && (vVendorId === vendorNameStr || vVendorName === vendorNameStr))
          );
        });

        return (
          hasMatchingVariant ||
          (vendorIdStr && (pVendorIdStr === vendorIdStr || pVendorStr === vendorIdStr)) ||
          (vendorNameStr && (pVendorStr === vendorNameStr || pBrandStr === vendorNameStr))
        );
      }).map((p, idx) => {
        const variants = Array.isArray(p?.variants) && p.variants.length > 0 ? p.variants : [];
        let totalStock = 0;
        let totalPurchaseValue = 0;
        let minPrice = Infinity;
        let maxPrice = -Infinity;

        if (variants.length > 0) {
          variants.forEach((v) => {
            const vStock = Number(v.currentStock || 0);
            const vPrice = Number(v.sellingPrice != null ? v.sellingPrice : p?.price || 0);
            totalStock += vStock;
            totalPurchaseValue += vPrice * vStock;
            if (vPrice < minPrice) minPrice = vPrice;
            if (vPrice > maxPrice) maxPrice = vPrice;
          });
        } else {
          const pPrice = Number(p?.price || 0);
          const pStock = Number(p?.stock ?? p?.currentStock ?? 0);
          totalStock = pStock;
          totalPurchaseValue = pPrice * pStock;
          minPrice = pPrice;
          maxPrice = pPrice;
        }

        if (minPrice === Infinity) {
          minPrice = Number(p?.price || 0);
          maxPrice = Number(p?.price || 0);
        }

        const priceDisplay = minPrice === maxPrice
          ? `AED ${minPrice.toFixed(2)}`
          : `AED ${minPrice.toFixed(2)} - ${maxPrice.toFixed(2)}`;

        const purchasedQty = Number(
          p?.purchasedStock != null && p?.purchasedStock > 0
            ? p.purchasedStock
            : (p?.initialStock != null && p?.initialStock > 0
                ? p.initialStock
                : (p?.maxStock != null && p?.maxStock > 0
                    ? p.maxStock
                    : totalStock))
        );

        if (purchasedQty > 0 && totalStock > 0 && purchasedQty !== totalStock) {
          const avgPrice = totalPurchaseValue / totalStock;
          totalPurchaseValue = Math.round(avgPrice * purchasedQty * 100) / 100;
        } else if (purchasedQty > 0 && totalStock === 0 && minPrice > 0) {
          totalPurchaseValue = Math.round(minPrice * purchasedQty * 100) / 100;
        }

        const sold = Number(p?.soldCount || 0) || 0;
        const paidAmount = Number(p?.paidAmount || 0) || 0;
        const pendingAmount = Math.max(0, totalPurchaseValue - paidAmount);
        const paymentStatus = paidAmount >= totalPurchaseValue && totalPurchaseValue > 0
          ? "Paid"
          : paidAmount > 0
            ? "Partially Paid"
            : "Pending";
        const categoryStr = typeof p?.category === "object" && p?.category !== null
          ? (p?.category?.name || p?.category?.title || "General")
          : String(p?.category || "General");

        return {
          id: p?._id || p?.id || `p-${idx}`,
          _id: p?._id || p?.id,
          name: typeof p?.title === "object" ? (p?.title?.name || "Product") : String(p?.title || p?.name || "Product"),
          sku: String(variants[0]?.sku || p?.sku || `SKU-${String(p?._id || "").slice(-4)}`),
          category: categoryStr,
          subCategory: p?.subCategory || "",
          warehouse: p?.warehouse || variants[0]?.warehouse || "Central Warehouse",
          price: minPrice,
          priceDisplay,
          minPrice,
          maxPrice,
          stock: totalStock,
          purchasedQty,
          purchasedStock: purchasedQty,
          sold: sold,
          total: `AED ${totalPurchaseValue.toFixed(2)}`,
          totalValue: totalPurchaseValue,
          hasPay: true,
          paidAmount: paidAmount,
          pendingAmount: pendingAmount,
          paymentStatus: paymentStatus,
          paymentMethod: p?.paymentMethod || "Bank Transfer",
          description: p?.description || "",
          variants,
          attributes: Array.isArray(p?.attributes) ? p.attributes : [],
          images: Array.isArray(p?.images) ? p.images : [],
          movements: (Array.isArray(p?.movements) && p.movements.length > 0)
            ? p.movements
            : ((rawInvs || []).find(i => getStrId(i._id) === getStrId(p?.inventory) || (i.sku && i.sku === p?.sku))?.movements || []),
        };
      });

      // Also include inventory-only items created for this vendor (e.g. through Inventory + Add Product)
      const invOnlyItems = (rawInvs || []).filter((inv) => {
        if (!inv) return false;
        const invVendorStr = getStrId(inv.vendor || inv.vendorId).toLowerCase();
        const invBrandStr = getStrId(inv.brand).toLowerCase();
        const matchesVendor = (vendorIdStr && (invVendorStr === vendorIdStr || invBrandStr === vendorIdStr)) ||
                              (vendorNameStr && (invVendorStr === vendorNameStr || invBrandStr === vendorNameStr));
        if (!matchesVendor) return false;
        const alreadyInProds = (rawProducts || []).some((p) => {
          const pInvId = getStrId(p?.inventory || p?.inventoryId);
          const invId = getStrId(inv._id || inv.id);
          const pSku = String(p?.sku || p?.variants?.[0]?.sku || "");
          const invSku = String(inv.sku || "");
          return (pInvId && invId && pInvId === invId) || (pSku && invSku && pSku === invSku);
        });
        return !alreadyInProds;
      }).map((inv, idx) => {
        const initialIntake = inv.movements?.find(m => m.type === "in" && (m.reason?.toLowerCase().includes("initial") || m.reason?.toLowerCase().includes("intake") || m.reason?.toLowerCase().includes("supplier shipment")));
        const purchasedQty = Number(inv.purchasedStock || initialIntake?.units || inv.currentStock || 0);
        const invPrice = Number(inv.price || 0);
        const totalPurchaseValue = invPrice * purchasedQty;
        const paidAmount = Number(inv.paidAmount || 0);
        const pendingAmount = Math.max(0, totalPurchaseValue - paidAmount);
        const paymentStatus = paidAmount >= totalPurchaseValue && totalPurchaseValue > 0
          ? "Paid"
          : paidAmount > 0
            ? "Partially Paid"
            : "Pending";
        const categoryStr = typeof inv.category === "object" && inv.category !== null
          ? (inv.category?.name || "General")
          : String(inv.categoryName || inv.category || "General");

        return {
          id: inv._id || inv.id || `inv-${idx}`,
          _id: inv._id || inv.id,
          name: inv.title || inv.name || "Product",
          sku: inv.sku || `SKU-${String(inv._id || "").slice(-4)}`,
          category: categoryStr,
          subCategory: inv.subCategory || "",
          warehouse: inv.warehouse || "Central Warehouse",
          price: invPrice,
          priceDisplay: `AED ${invPrice.toFixed(2)}`,
          minPrice: invPrice,
          maxPrice: invPrice,
          stock: Number(inv.currentStock || 0),
          purchasedQty,
          purchasedStock: purchasedQty,
          sold: 0,
          total: `AED ${totalPurchaseValue.toFixed(2)}`,
          totalValue: totalPurchaseValue,
          hasPay: true,
          paidAmount,
          pendingAmount,
          paymentStatus,
          paymentMethod: "Bank Transfer",
          description: inv.description || "",
          variants: [],
          attributes: [],
          images: Array.isArray(inv.images) ? inv.images : [],
          movements: Array.isArray(inv.movements) ? inv.movements : [],
          isInventoryItem: true,
        };
      });

      const allCombinedVendorProducts = [...vendorProds, ...invOnlyItems];

      if (isMountedRef.current) setProducts(allCombinedVendorProducts);

      // Filter customer orders for sales revenue tracking
      let totRev = 0;
      let totSalesCount = 0;
      (rawOrders || []).forEach((o) => {
        if (!o) return;
        (o.items || []).forEach((it) => {
          if (!it) return;
          const itemVendorId = getStrId(it.vendorId || it.vendorId?._id).toLowerCase();
          const itemVendorName = getStrId(it.vendorId?.storeName || it.vendorName).toLowerCase();
          if ((vendorIdStr && itemVendorId === vendorIdStr) || (vendorNameStr && itemVendorName === vendorNameStr)) {
            const p = Number(it.price) || 0;
            const q = Number(it.quantity) || 1;
            totRev += p * q;
            totSalesCount += q;
          }
        });
      });

      // Financial balance calculations across all products & inventory items
      const totalPurchases = allCombinedVendorProducts.reduce((sum, p) => sum + (p.totalValue || 0), 0);
      const productPaidSum = allCombinedVendorProducts.reduce((sum, p) => sum + (p.paidAmount || 0), 0);

      let paymentsList = [];
      if (paymentsRes?.payments && Array.isArray(paymentsRes.payments)) {
        paymentsList = paymentsRes.payments.map((pm, pmIdx) => ({
          id: pm.referenceNumber || `VP-${String(pm._id || pmIdx).slice(-6).toUpperCase()}`,
          _id: pm._id,
          date: pm.paymentDate ? new Date(pm.paymentDate).toLocaleDateString() : new Date().toLocaleDateString(),
          total: `AED ${(Number(pm.amount) || 0).toFixed(2)}`,
          paid: `AED ${(Number(pm.amount) || 0).toFixed(2)}`,
          amount: Number(pm.amount) || 0,
          method: pm.paymentMethod || "Bank Transfer",
          productName: pm.productName || "General Vendor Stock Payout",
          sku: pm.sku || "—",
          orders: pm.productName ? `${pm.productName} (${pm.sku || "SKU"})` : "General Stock Payout",
          status: pm.status || "Paid",
          notes: pm.notes || "",
        }));
      }

      const totalRecordedPayments = paymentsList.reduce((sum, pm) => sum + pm.amount, 0);
      const totalPaid = Math.max(totalRecordedPayments, productPaidSum);
      const totalPending = Math.max(0, totalPurchases - totalPaid);

      if (isMountedRef.current) {
        setStats({
          totalPurchases: totalPurchases,
          totalRevenue: totRev || currentVendor?.totalSales || currentVendor?.totalRevenue || 0,
          paidAmount: totalPaid,
          pendingAmount: totalPending,
          partiallyPaidAmount: totalPending,
          salesCount: totSalesCount || currentVendor?.salesCount || 0,
          paidPaymentsCount: paymentsList.length || (totalPaid > 0 ? 1 : 0),
          pendingPaymentsCount: totalPending > 0 ? 1 : 0,
        });
        setPaymentHistory(paymentsList);
      }
    } catch (err) {
      console.error("Vendor details fetch error:", err);
    }
  }, [id, location.state]);

  useEffect(() => {
    categoriesAPI.getAll().then(res => {
      if (!isMountedRef.current) return;
      const list = Array.isArray(res) ? res : (res?.data || res?.categories || []);
      setCategories(list.filter(c => c.status !== "disabled" && c.status !== "inactive" && c.isActive !== false));
    }).catch(() => {});

    warehousesAPI.getAll().then(res => {
      if (!isMountedRef.current) return;
      const list = Array.isArray(res) ? res : (res?.data || res?.warehouses || []);
      setWarehouses(list.filter(w => w.status === "active" || !w.status));
    }).catch(() => {});

    loadVendorDetails();
  }, [loadVendorDetails]);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const vendor = {
    name:         typeof vendorData?.storeName === "object" ? (vendorData?.storeName?.name || "") : String(vendorData?.storeName || vendorData?.name || "N/A"),
    initial:      String(vendorData?.storeName || vendorData?.name || "N").charAt(0).toUpperCase(),
    owner:        typeof vendorData?.ownerName === "object" ? (vendorData?.ownerName?.name || "") : String(vendorData?.ownerName || vendorData?.owner?.name || "N/A"),
    email:        typeof vendorData?.email === "object" ? (vendorData?.email?.email || "") : String(vendorData?.email || vendorData?.owner?.email || "N/A"),
    phone:        typeof vendorData?.phone === "object" ? (vendorData?.phone?.phone || "") : String(vendorData?.phone || "N/A"),
    address:      typeof vendorData?.address === "object" && vendorData?.address !== null ? Object.values(vendorData.address).filter(Boolean).join(", ") : String(vendorData?.address || "N/A"),
    joined:       vendorData?.createdAt ? new Date(vendorData.createdAt).toLocaleDateString() : "N/A",
    rating:       vendorData?.rating ?? 4.8,
    reviews:      vendorData?.reviewsCount ?? 12,
    products:     products.length > 0 ? products.length : (vendorData?.productsCount || vendorData?.productCount || 0),
    totalSales:   (stats.totalRevenue || 0) > 0 ? `AED ${Number(stats.totalRevenue).toLocaleString("en-IN")}` : `AED ${Number(vendorData?.totalSales || vendorData?.totalRevenue || 0).toLocaleString("en-IN")}`,
    verified:     vendorData?.approvalStatus === "approved" || vendorData?.status === "verified",
    status:       typeof vendorStatus === "object" && vendorStatus !== null ? (vendorStatus?.name || String(vendorStatus)) : String(vendorStatus || vendorData?.approvalStatus || vendorData?.status || "active"),
  };

  const isVendorDisabled = vendorStatus === "pending" || vendorStatus === "suspended" || vendorStatus === "rejected";

  const [docs,             setDocs]             = useState(businessDocuments);

  // modal states
  const [showStatusModal,  setShowStatusModal]  = useState(false);
  const [showAddProduct,   setShowAddProduct]   = useState(false);
  const [showEditProduct,  setShowEditProduct]  = useState(false);
  const [showViewProduct,  setShowViewProduct]  = useState(false);
  const [showEditVendor,   setShowEditVendor]   = useState(false);
  const [showPayment,      setShowPayment]      = useState(false);
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [showUploadDoc,    setShowUploadDoc]    = useState(false);
  const [selectedProduct,  setSelectedProduct]  = useState(null);
  const [selectedStatus,   setSelectedStatus]   = useState(vendorStatus);
  const [uploadFile,       setUploadFile]       = useState(null);
  const [uploadCategory,   setUploadCategory]   = useState("");
  const [newProduct,       setNewProduct]       = useState({
    name: "", sku: "", category: "", subCategory: "", warehouse: "", price: "", stock: "", paidAmount: "", paymentMethod: "Bank Transfer", description: ""
  });

  // handlers
  const handleUpdateStatus = async () => {
    try {
      const backendStatus = selectedStatus === "verified" || selectedStatus === "active" ? "approved" : (selectedStatus === "suspended" ? "rejected" : "pending");
      await vendorsAPI.updateStatus(id || vendorData?.id || vendorData?._id, backendStatus);
      setVendorStatus(selectedStatus);
      setShowStatusModal(false);
      toast.success("Vendor status updated successfully");
    } catch (e) {
      console.error("Failed to update status:", e);
      toast.error("Failed to update status");
    }
  };

  const handleEditVendorSave = async (formData) => {
    try {
      await vendorsAPI.update(id || vendorData?._id, formData);
      toast.success("Vendor profile updated successfully");
      setVendorData(prev => ({ ...prev, ...formData, storeName: formData.storeName, ownerName: formData.ownerName }));
    } catch (err) {
      toast.error("Failed to update vendor profile: " + (err.message || "Unknown error"));
    }
  };

  const handleAddProduct = async () => {
    if (isVendorDisabled) {
      toast.error(`Vendor is ${vendorStatus}. Cannot add products or record payments.`);
      return;
    }
    if (!newProduct.name || !newProduct.sku || !newProduct.category || !newProduct.price || !newProduct.stock) {
      toast.error("Please fill in all required fields");
      return;
    }
    const pPrice = parseFloat(newProduct.price) || 0;
    const pStock = parseInt(newProduct.stock) || 0;
    const pPaid = parseFloat(newProduct.paidAmount) || 0;
    const selectedWh = newProduct.warehouse || (warehouses[0]?.name || "Central Warehouse");
    const vendorId = id || vendorData?._id || vendorData?.id;
    const vendorName = vendorData?.storeName || vendorData?.name || vendor?.name || "Vendor";

    const catObj = categories.find(c => c.name === newProduct.category || c._id === newProduct.category);
    const categoryId = catObj?._id || newProduct.category;

    setSavingProduct(true);
    try {
      // 1. Create in Inventory (User requirement: purchased vendor products must appear in Inventory first, and only be available on client side after manually added to Products catalog)
      const invRes = await inventoryAPI.create({
        title: newProduct.name,
        sku: newProduct.sku,
        brand: vendorName,
        vendor: vendorId,
        category: categoryId,
        categoryName: newProduct.category,
        subCategory: newProduct.subCategory || "",
        warehouse: selectedWh,
        currentStock: pStock,
        purchasedStock: pStock,
        price: pPrice,
        paidAmount: pPaid,
        description: newProduct.description || "",
        reason: `Supplier shipment from ${vendorName}`,
      });
      const invId = invRes?.item?._id || invRes?._id || null;

      // 2. Record initial advance payment to vendor if paidAmount > 0
      if (pPaid > 0 && vendorId) {
        try {
          await vendorsAPI.recordPayment(vendorId, {
            amount: pPaid,
            productId: invId,
            paymentMethod: newProduct.paymentMethod || "Bank Transfer",
            referenceNumber: `INIT-VP-${Date.now().toString().slice(-6)}`,
            notes: `Initial advance payment on purchase of ${newProduct.name}`,
          }).catch(() => {});
        } catch (_) {}
      }

      // 3. Update warehouse occupancy automatically
      if (selectedWh) {
        try {
          const whObj = warehouses.find(w => w.name === selectedWh || w._id === selectedWh);
          if (whObj) {
            await warehousesAPI.update(whObj._id, {
              currentOccupancy: (whObj.currentOccupancy || 0) + pStock
            }).catch(() => {});
          }
        } catch (whErr) {
          console.warn("Failed to sync warehouse occupancy:", whErr);
        }
      }

      toast.success("Purchased product recorded to Inventory successfully! Go to Products page to add it to catalog.");
      setNewProduct({ name:"", sku:"", category:"", subCategory:"", warehouse:"", price:"", stock:"", paidAmount:"", paymentMethod:"Bank Transfer", description:"" });
      setShowAddProduct(false);

      // 4. Reload from database so state is permanently synchronized
      await loadVendorDetails();
    } catch (err) {
      toast.error("Failed to save purchased product: " + (err.message || "Unknown error"));
    } finally {
      setSavingProduct(false);
    }
  };

  const handleEditSave = async (updated) => {
    try {
      const prodId = updated._id || updated.id;
      if (prodId) {
        if (updated.isInventoryItem) {
          await inventoryAPI.update(prodId, {
            title: updated.name,
            warehouse: updated.warehouse,
            price: Number(updated.price) || 0,
            paidAmount: Number(updated.paidAmount) || 0,
            currentStock: Number(updated.stock) || 0,
            purchasedStock: Number(updated.purchasedStock || updated.stock || 0),
          });
          toast.success("Purchased inventory product updated successfully");
          await loadVendorDetails();
          return;
        }

        const hasMultipleVariants = Array.isArray(updated.variants) && updated.variants.length > 1;
        await productsAPI.update(prodId, {
          title: updated.name,
          category: updated.category,
          subCategory: updated.subCategory,
          warehouse: updated.warehouse,
          price: Number(updated.price) || 0,
          paidAmount: Number(updated.paidAmount) || 0,
          paymentMethod: updated.paymentMethod || "Bank Transfer",
          purchasedStock: Number(updated.purchasedStock || updated.purchasedQty || updated.stock || 0),
          ...(hasMultipleVariants ? {} : {
            variants: [
              {
                sku: updated.sku,
                sellingPrice: Number(updated.price) || 0,
                currentStock: Number(updated.stock) || 0,
                currentVendor: id || vendorData?._id,
                warehouse: updated.warehouse,
              }
            ]
          })
        });

        // Also sync linked inventory item if present
        try {
          if (updated.sku) {
            const invData = await inventoryAPI.getAll({ search: updated.sku });
            const matchingInv = (invData.items || invData || []).find(i => i.sku === updated.sku);
            if (matchingInv) {
              await inventoryAPI.update(matchingInv._id, {
                title: updated.name,
                warehouse: updated.warehouse,
                currentStock: Number(updated.stock) || 0,
                price: Number(updated.price) || 0,
                paidAmount: Number(updated.paidAmount) || 0,
              });
            }
          }
        } catch (_) {}

        toast.success("Purchased product updated successfully");
        await loadVendorDetails();
      }
    } catch (err) {
      toast.error("Failed to update product: " + (err.message || "Unknown error"));
    }
  };

  const handlePaymentSave = async (paymentData) => {
    if (isVendorDisabled) {
      toast.error(`Vendor is ${vendorStatus}. Cannot add payments.`);
      return;
    }
    const vendorId = id || vendorData?._id || vendorData?.id;
    try {
      await vendorsAPI.recordPayment(vendorId, paymentData);
      toast.success("Payment recorded successfully");
      await loadVendorDetails();
    } catch (err) {
      toast.error("Failed to record payment: " + (err.message || "Unknown error"));
    }
  };

  const handleRecordPayment = async (paymentData) => {
    if (isVendorDisabled) {
      toast.error(`Vendor is ${vendorStatus}. Cannot record payments.`);
      return;
    }
    const vendorId = id || vendorData?._id || vendorData?.id;
    try {
      await vendorsAPI.recordPayment(vendorId, paymentData);
      toast.success(`Payment of AED ${Number(paymentData.amount).toFixed(2)} recorded successfully`);
      await loadVendorDetails();
    } catch (err) {
      toast.error("Failed to record payment: " + (err.message || "Unknown error"));
      throw err;
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!window.confirm("Are you sure you want to delete this payment record? This will adjust vendor and product balances.")) return;
    const vendorId = id || vendorData?._id || vendorData?.id;
    try {
      await vendorsAPI.deletePayment(vendorId, paymentId);
      toast.success("Payment record deleted and balances adjusted.");
      await loadVendorDetails();
    } catch (err) {
      toast.error("Failed to delete payment: " + (err.message || "Unknown error"));
    }
  };

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Are you sure you want to delete "${prod.name}"?`)) return;
    try {
      const prodId = prod._id || prod.id;
      if (prodId) {
        if (prod.isInventoryItem) {
          await inventoryAPI.delete(prodId);
        } else {
          await productsAPI.delete(prodId);
        }
        toast.success("Purchased product deleted from database");
        await loadVendorDetails();
      }
    } catch (err) {
      toast.error("Failed to delete product: " + (err.message || "Unknown error"));
    }
  };

  const handleUpload = () => {
    if (!uploadFile || !uploadCategory) return;
    setDocs(prev => [...prev, {
      name: uploadFile.name, category: uploadCategory, type: "PDF",
      size: `${(uploadFile.size/1024/1024).toFixed(1)} MB`,
      date: new Date().toISOString().slice(0,10),
    }]);
    setUploadFile(null); setUploadCategory(""); setShowUploadDoc(false);
  };

  const activeCount   = products.filter(p => p.stock > 0).length;
  const inactiveCount = products.filter(p => p.stock === 0).length;

  const exportVendorProducts = () => {
    downloadCSV(
      `vendor-products-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Product", "SKU", "Category", "Unit Price", "Purchased Stock", "Total Value", "Paid to Vendor", "Pending Amount", "Payment Status"],
      products.map((product) => [
        product.name,
        product.sku,
        product.category,
        product.price,
        product.stock,
        product.total,
        product.paidAmount,
        product.pendingAmount,
        product.paymentStatus
      ])
    );
  };

  const exportPayments = () => {
    downloadCSV(
      `vendor-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Transaction / Ref", "Date", "Allocated To", "Method", "Amount Paid", "Status", "Notes"],
      paymentHistory.map((p) => [
        p.id,
        p.date,
        p.productName || p.orders || "General Stock Payout",
        p.method,
        p.total || p.paid,
        p.status,
        p.notes || ""
      ])
    );
  };

  const statusBadgeStyle = {
    verified:  { bg:"#10b981", color:"#fff" },
    active:    { bg:"#10b981", color:"#fff" },
    pending:   { bg:"#f59e0b", color:"#fff" },
    suspended: { bg:"#ef4444", color:"#fff" },
  }[vendorStatus] || { bg:"#9ca3af", color:"#fff" };

  return (
    <div className="vd2-page">
      <style>{STYLES}</style>

      {/* ── Top Nav ── */}
      <div className="vd2-nav">
        <button className="vd2-btn-ghost" onClick={() => navigate("/vendors")}>
          ← Back
        </button>
        <div className="vd2-nav-actions vd2-desktop-actions">
          <button
            className="vd2-btn-ghost"
            onClick={() => setActiveTab(activeTab === "payments" ? "products" : "payments")}
            style={activeTab === "payments" ? { borderColor: "#f97316", color: "#f97316", fontWeight: 700 } : {}}
          >
            <DollarSign size={15} />
            {activeTab === "payments" ? "View Products" : "Amount Paid & Pending"}
          </button>
          <button className="vd2-btn-ghost" onClick={() => { setSelectedStatus(vendorStatus); setShowStatusModal(true); }}>
            <TrendingUp size={15} /> Change Status
          </button>
          <button className="vd2-btn-ghost" onClick={activeTab === "payments" ? exportPayments : exportVendorProducts}>
            <Download size={15} /> Export
          </button>
          <button className="vd2-btn-primary" onClick={() => setShowEditVendor(true)}><Pencil size={15} /> Edit Vendor</button>
        </div>
      </div>

      {/* Mobile Action Button */}
      <button className="vd2-mobile-menu-btn" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
        {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Mobile Action Menu */}
      {isMobileMenuOpen && (
        <div className="vd2-mobile-action-menu">
          <button onClick={() => { setActiveTab(activeTab === "payments" ? "products" : "payments"); setIsMobileMenuOpen(false); }}>
            <DollarSign size={18} color="#f97316" /> {activeTab === "payments" ? "View Products" : "Amount Paid & Pending"}
          </button>
          <button onClick={() => { setSelectedStatus(vendorStatus); setShowStatusModal(true); setIsMobileMenuOpen(false); }}>
            <TrendingUp size={18} color="#f97316" /> Change Status
          </button>
          <button onClick={() => { setShowEditVendor(true); setIsMobileMenuOpen(false); }}>
            <Pencil size={18} color="#f97316" /> Edit Vendor
          </button>
          <button onClick={() => { activeTab === "payments" ? exportPayments() : exportVendorProducts(); setIsMobileMenuOpen(false); }}>
            <Download size={18} color="#6b7280" /> Export Report
          </button>
          <hr />
          <button disabled={isVendorDisabled} onClick={() => {
            if (isVendorDisabled) {
              toast.error(`Vendor is ${vendorStatus}. Cannot add products or payments.`);
              return;
            }
            setShowRecordPayment(true);
            setIsMobileMenuOpen(false);
          }}>
            <DollarSign size={18} color="#16a34a" /> Record Payment
          </button>
          <button disabled={isVendorDisabled} onClick={() => {
            if (isVendorDisabled) {
              toast.error(`Vendor is ${vendorStatus}. Cannot add products or record payments.`);
              return;
            }
            setShowAddProduct(true);
            setIsMobileMenuOpen(false);
          }}>
            <Plus size={18} color="#f97316" /> Add Purchased Product
          </button>
          <button onClick={() => { setShowUploadDoc(true); setIsMobileMenuOpen(false); }}>
            <Upload size={18} color="#f97316" /> Upload Document
          </button>
        </div>
      )}

      <div className="vd2-body">

        {/* ── Vendor Info Card ── */}
        <div style={{ background:"#fff", borderRadius:18, border:"1px solid #f0f0f0", boxShadow:"0 1px 6px rgba(0,0,0,0.06)", padding:"20px" }}>
          <div className="vd2-vendor-hero" style={{ display:"flex", alignItems:"flex-start", gap:18 }}>
            <div style={{ width:60, height:60, borderRadius:"50%", background:"#f97316", color:"#fff", fontSize:24, fontWeight:700, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
              {vendor.initial}
            </div>
            <div style={{ flex:1, width:"100%" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap", marginBottom:8 }}>
                <h1 style={{ margin:0, fontSize:22, fontWeight:800, color:"#111" }}>{vendor.name}</h1>
                {vendor.verified && <Badge label="✓ Verified" bg="#10b981" color="#fff" />}
                <Badge label={vendorStatus === "verified" ? "active" : vendorStatus} bg={statusBadgeStyle.bg} color={statusBadgeStyle.color} />
              </div>
              <p style={{ margin:"0 0 12px", fontSize:13, color:"#6b7280" }}>Owner: {vendor.owner}</p>
              <div className="vd2-info-meta">
                <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, color:"#4b5563", padding:"4px 0" }}><Mail size={14}/>{vendor.email}</div>
                <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, color:"#4b5563", padding:"4px 0" }}><Phone size={14}/>{vendor.phone}</div>
                <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, color:"#4b5563", padding:"4px 0" }}><MapPin size={14}/>{vendor.address}</div>
                <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, color:"#4b5563", padding:"4px 0" }}><Calendar size={14}/>Joined: {vendor.joined}</div>
              </div>
              <div className="vd2-info-stats" style={{ marginTop:12 }}>
                <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:13 }}><Star size={14} style={{color:"#f59e0b"}}/><span><strong>{vendor.rating}</strong> ({vendor.reviews} reviews)</span></div>
                <span style={{color:"#e5e7eb"}}>|</span>
                <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:13 }}><Package size={14}/><strong>{vendor.products} Purchased Items</strong></div>
                <span style={{color:"#e5e7eb"}}>|</span>
                <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:13 }}><DollarSign size={14}/><strong>{vendor.totalSales} Revenue</strong></div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Stat Cards ── */}
        <div className="vd2-stat-grid">
          {[
            {
              label: "Total Purchases Value",
              value: `AED ${stats.totalPurchases.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              sub: `From ${products.length} purchased products`,
              subColor: "#4b5563",
              icon: <Package size={22} color="#fff" />,
              iconBg: "#3b82f6"
            },
            {
              label: "Paid Amount to Vendor",
              value: `AED ${stats.paidAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              sub: <Badge label={`${paymentHistory.length} payments recorded`} bg="#dcfce7" color="#15803d" />,
              icon: <CheckCircle size={22} color="#16a34a" />,
              iconBg: "#dcfce7"
            },
            {
              label: "Pending Amount to Pay",
              value: `AED ${stats.pendingAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              sub: <Badge label={stats.pendingAmount > 0 ? "Payment Due" : "Settled"} bg={stats.pendingAmount > 0 ? "#ffedd5" : "#dcfce7"} color={stats.pendingAmount > 0 ? "#c2410c" : "#15803d"} />,
              icon: <AlertCircle size={22} color="#d97706" />,
              iconBg: "#fef9c3"
            },
          ].map(c => (
            <div key={c.label} style={{ background:"#fff", borderRadius:18, border:"1px solid #f0f0f0", boxShadow:"0 1px 6px rgba(0,0,0,0.06)", padding:"20px", display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div>
                <p style={{ margin:"0 0 6px", fontSize:13, color:"#6b7280" }}>{c.label}</p>
                <p style={{ margin:"0 0 8px", fontSize:26, fontWeight:800, color:"#111", lineHeight:1 }}>{c.value}</p>
                {typeof c.sub === "string"
                  ? <p style={{ margin:0, fontSize:12, color:c.subColor, fontWeight:500 }}>{c.sub}</p>
                  : c.sub}
              </div>
              <div style={{ width:46, height:46, borderRadius:14, background:c.iconBg, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                {c.icon}
              </div>
            </div>
          ))}
        </div>

        {/* ── Tabs ── */}
        <div className="vd2-tabs">
          {[
            { key:"products", label:`Purchased Products (${products.length})` },
            { key:"payments", label:`Amount Paid & Pending (${paymentHistory.length})` },
            { key:"business", label:"Business Info" },
            { key:"documents", label:`Documents (${docs.length})` },
          ].map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
              style={{
                padding:"10px 16px", fontSize:13, borderRadius:8, border:"none", cursor:"pointer",
                fontFamily:"inherit", transition:"all 0.15s",
                background: activeTab===t.key ? "#f3f4f6" : "transparent",
                fontWeight: activeTab===t.key ? 700 : 400,
                color: activeTab===t.key ? "#111" : "#6b7280",
                whiteSpace:"nowrap"
              }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ══════════ PRODUCTS TAB ══════════ */}
        {activeTab === "products" && (
          <div style={{ background:"#fff", borderRadius:18, border:"1px solid #f0f0f0", boxShadow:"0 1px 6px rgba(0,0,0,0.06)" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"16px 20px", borderBottom:"1px solid #f3f4f6", flexWrap:"wrap", gap:10 }}>
              <div>
                <h2 style={{ margin:0, fontSize:16, fontWeight:700, color:"#111" }}>Purchased Products from Vendor</h2>
                <p style={{ margin:"4px 0 0", fontSize:12, color:"#6b7280" }}>
                  Product financials automatically update based on purchase and payment history
                </p>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
                <Badge label={`${activeCount} In Stock`} bg="#dcfce7" color="#15803d" />
                <Badge label={`${inactiveCount} Out of Stock`} bg="#f3f4f6" color="#4b5563" />
                <button
                  className="vd2-btn-primary"
                  disabled={isVendorDisabled}
                  style={isVendorDisabled ? { opacity: 0.5, cursor: "not-allowed" } : {}}
                  onClick={() => {
                    if (isVendorDisabled) {
                      toast.error(`Vendor is ${vendorStatus}. Cannot add products or record payments.`);
                      return;
                    }
                    setShowAddProduct(true);
                  }}>
                  <Plus size={15} /> Add Purchased Product
                </button>
              </div>
            </div>
            <div className="vd2-tbl-wrap">
              <table className="vd2-tbl">
                <thead>
                  <tr>
                    {[
                      "Purchased Product from Vendor",
                      "Category",
                      "Purchased Qty",
                      "Total Cost",
                      "Payment Status",
                      "Actions"
                    ].map(h=>(
                      <th key={h} className="vd2-th">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {products.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: "30px", color: "#9ca3af" }}>
                        No purchased products found for this vendor.
                      </td>
                    </tr>
                  ) : (
                    products.map(p => (
                      <tr key={p.id} className="vd2-tr">
                        <td className="vd2-td">
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span style={{ fontWeight:600, color:"#111" }}>{p.name}</span>
                            {p.isInventoryItem ? (
                              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe" }}>
                                In Inventory
                              </span>
                            ) : (
                              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0" }}>
                                In Catalog
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize:11, color:"#9ca3af" }}>{p.warehouse} • SKU: {p.sku}</div>
                        </td>
                        <td className="vd2-td">
                          <Badge label={p.category}
                            bg="#eff6ff"
                            color="#1d4ed8" />
                        </td>
                        <td className="vd2-td" style={{ fontWeight:700, color:"#111" }}>
                          {p.purchasedQty || p.purchasedStock || p.stock || 0}
                        </td>
                        <td className="vd2-td" style={{ fontWeight:700, color:"#111" }}>
                          AED {(Number(p.totalValue || (p.price * (p.purchasedQty || p.stock))) || 0).toFixed(2)}
                        </td>
                        <td className="vd2-td">
                          <Badge
                            label={p.paymentStatus || (p.paidAmount >= (p.price * (p.purchasedQty || p.stock)) ? "Paid" : p.paidAmount > 0 ? "Partially Paid" : "Pending")}
                            bg={statusStyle[p.paymentStatus]?.bg || "#fee2e2"}
                            color={statusStyle[p.paymentStatus]?.color || "#b91c1c"}
                          />
                        </td>
                        <td className="vd2-td">
                          <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                            {p.isInventoryItem && (
                              <button
                                type="button"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  background: "#f97316",
                                  color: "#fff",
                                  border: "none",
                                  borderRadius: 6,
                                  padding: "4px 8px",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  whiteSpace: "nowrap"
                                }}
                                title="Add this purchased product to the Store Catalog"
                                onClick={() => navigate("/products", { state: { addInventoryId: p.id } })}
                              >
                                <Plus size={12} /> Add to Catalog
                              </button>
                            )}
                            <IconBtn icon={<Eye size={16}/>} title="View Details"
                              onClick={() => { setSelectedProduct(p); setShowViewProduct(true); }} />
                            <IconBtn icon={<Pencil size={16}/>} title="Edit Product"
                              onClick={() => { setSelectedProduct(p); setShowEditProduct(true); }} />
                            <IconBtn icon={<DollarSign size={16}/>} color={isVendorDisabled ? "#9ca3af" : "#f97316"} title="Add Payment to Vendor"
                              onClick={() => {
                                if (isVendorDisabled) {
                                  toast.error(`Vendor is ${vendorStatus}. Cannot record payments.`);
                                  return;
                                }
                                setSelectedProduct(p);
                                setShowPayment(true);
                              }} />
                            <IconBtn icon={<Trash2 size={16}/>} color="#ef4444" title="Delete"
                              onClick={() => handleDeleteProduct(p)} />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══════════ AMOUNT PAID & PENDING TAB (NEW PAGE/VIEW) ══════════ */}
        {activeTab === "payments" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Financial Overview Card */}
            <div style={{ background: "#fff", borderRadius: 18, border: "1px solid #f0f0f0", boxShadow: "0 1px 6px rgba(0,0,0,0.06)", padding: "24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16, marginBottom: 20 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#111" }}>Vendor Financials & Payout Settlement</h2>
                  <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6b7280" }}>
                    Track payments made to {vendor.name} and view outstanding balance needed to be paid
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <button className="vd2-btn-ghost" onClick={exportPayments}>
                    <Download size={14} /> Export Payments CSV
                  </button>
                  <button
                    className="vd2-btn-primary"
                    disabled={isVendorDisabled}
                    style={isVendorDisabled ? { opacity: 0.5, cursor: "not-allowed" } : {}}
                    onClick={() => {
                      if (isVendorDisabled) {
                        toast.error(`Vendor is ${vendorStatus}. Cannot record payments.`);
                        return;
                      }
                      setShowRecordPayment(true);
                    }}
                  >
                    <Plus size={15} /> Record Payment
                  </button>
                </div>
              </div>

              {/* 3 KPI Blocks */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                <div style={{ background: "#f8fafc", borderRadius: 14, padding: "16px", border: "1px solid #e2e8f0" }}>
                  <p style={{ margin: "0 0 4px", fontSize: 12, color: "#64748b", fontWeight: 600 }}>TOTAL PURCHASE VALUE</p>
                  <p style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>
                    AED {stats.totalPurchases.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>From {products.length} purchased products</p>
                </div>

                <div style={{ background: "#f0fdf4", borderRadius: 14, padding: "16px", border: "1px solid #bbf7d0" }}>
                  <p style={{ margin: "0 0 4px", fontSize: 12, color: "#166534", fontWeight: 600 }}>TOTAL AMOUNT PAID</p>
                  <p style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 800, color: "#15803d" }}>
                    AED {stats.paidAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p style={{ margin: 0, fontSize: 12, color: "#166534" }}>{paymentHistory.length} payment(s) recorded</p>
                </div>

                <div style={{ background: stats.pendingAmount > 0 ? "#fff7ed" : "#f0fdf4", borderRadius: 14, padding: "16px", border: `1px solid ${stats.pendingAmount > 0 ? "#fed7aa" : "#bbf7d0"}` }}>
                  <p style={{ margin: "0 0 4px", fontSize: 12, color: stats.pendingAmount > 0 ? "#c2410c" : "#166534", fontWeight: 600 }}>
                    PENDING AMOUNT TO PAY
                  </p>
                  <p style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 800, color: stats.pendingAmount > 0 ? "#ea580c" : "#15803d" }}>
                    AED {stats.pendingAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p style={{ margin: 0, fontSize: 12, color: stats.pendingAmount > 0 ? "#c2410c" : "#166534", fontWeight: 600 }}>
                    {stats.pendingAmount > 0 ? "Outstanding balance due" : "All purchases fully settled"}
                  </p>
                </div>
              </div>

              {/* Settlement Progress Bar */}
              {stats.totalPurchases > 0 && (
                <div style={{ marginTop: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, fontSize: 12 }}>
                    <span style={{ fontWeight: 600, color: "#475569" }}>Settlement Progress</span>
                    <span style={{ fontWeight: 700, color: "#0f172a" }}>
                      {Math.min(100, Math.round((stats.paidAmount / stats.totalPurchases) * 100))}% Settled
                    </span>
                  </div>
                  <div style={{ width: "100%", height: 8, background: "#e2e8f0", borderRadius: 4, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${Math.min(100, (stats.paidAmount / stats.totalPurchases) * 100)}%`,
                        height: "100%",
                        background: stats.pendingAmount === 0 ? "#10b981" : "#f97316",
                        transition: "width 0.3s ease"
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Product-wise Balance & Status Breakdown */}
            <div style={{ background: "#fff", borderRadius: 18, border: "1px solid #f0f0f0", boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
              <div style={{ padding: "16px 20px", borderBottom: "1px solid #f3f4f6", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Purchased Products Settlement Breakdown</h3>
                  <p style={{ margin: "4px 0 0", fontSize: 12, color: "#9ca3af" }}>Automatic status update per purchased inventory item</p>
                </div>
                <Badge label={`${products.filter(p => p.pendingAmount === 0).length}/${products.length} Settled`} bg="#dcfce7" color="#15803d" />
              </div>
              <div className="vd2-tbl-wrap">
                <table className="vd2-tbl">
                  <thead>
                    <tr>
                      {["Purchased Product", "SKU", "Total Cost", "Paid to Vendor", "Pending Amount", "Status", "Action"].map(h => (
                        <th key={h} className="vd2-th">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: "center", padding: "24px", color: "#9ca3af" }}>
                          No purchased products recorded yet.
                        </td>
                      </tr>
                    ) : (
                      products.map(p => (
                        <tr key={p.id} className="vd2-tr">
                          <td className="vd2-td" style={{ fontWeight: 600, color: "#111" }}>{p.name}</td>
                          <td className="vd2-td" style={{ color: "#6b7280", fontFamily: "monospace", fontSize: 12 }}>{p.sku}</td>
                          <td className="vd2-td" style={{ fontWeight: 600 }}>
                            AED {(Number(p.totalValue || (p.price * p.stock)) || 0).toFixed(2)}
                          </td>
                          <td className="vd2-td" style={{ fontWeight: 600, color: "#16a34a" }}>
                            AED {(Number(p.paidAmount) || 0).toFixed(2)}
                          </td>
                          <td className="vd2-td" style={{ fontWeight: 600, color: (p.pendingAmount || 0) > 0 ? "#ea580c" : "#16a34a" }}>
                            AED {(Number(p.pendingAmount) || 0).toFixed(2)}
                          </td>
                          <td className="vd2-td">
                            <Badge
                              label={p.paymentStatus || (p.paidAmount >= (p.price * p.stock) ? "Paid" : p.paidAmount > 0 ? "Partially Paid" : "Pending")}
                              bg={statusStyle[p.paymentStatus]?.bg || "#fee2e2"}
                              color={statusStyle[p.paymentStatus]?.color || "#b91c1c"}
                            />
                          </td>
                          <td className="vd2-td">
                            {(p.pendingAmount || 0) > 0 ? (
                              <button
                                className="vd2-btn-ghost"
                                style={{ padding: "6px 12px", fontSize: 12, color: "#f97316", borderColor: "#fed7aa" }}
                                onClick={() => {
                                  setSelectedProduct(p);
                                  setShowPayment(true);
                                }}
                              >
                                + Pay Balance
                              </button>
                            ) : (
                              <span style={{ fontSize: 12, color: "#16a34a", fontWeight: 600 }}>✓ Settled</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Complete Payment History */}
            <div style={{ background: "#fff", borderRadius: 18, border: "1px solid #f0f0f0", boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid #f3f4f6", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#111" }}>Payment History Log</h3>
                  <p style={{ margin: "4px 0 0", fontSize: 12, color: "#9ca3af" }}>Historical record of payments made to vendor</p>
                </div>
                <Badge label={`${paymentHistory.length} Records`} bg="#f3f4f6" color="#374151" />
              </div>
              <div className="vd2-tbl-wrap">
                <table className="vd2-tbl">
                  <thead>
                    <tr>
                      {["Transaction / Ref #", "Date", "Allocated To", "Method", "Amount Paid", "Status", "Notes", "Actions"].map(h => (
                        <th key={h} className="vd2-th">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {paymentHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "#9ca3af" }}>
                          No payment records found. Click <strong>Record Payment</strong> to record payments made to this vendor.
                        </td>
                      </tr>
                    ) : (
                      paymentHistory.map(t => (
                        <tr key={t.id} className="vd2-tr">
                          <td className="vd2-td" style={{ color: "#4b5563", fontFamily: "monospace", fontSize: 12, fontWeight: 600 }}>
                            {t.id}
                          </td>
                          <td className="vd2-td">{t.date}</td>
                          <td className="vd2-td" style={{ fontWeight: 500, color: "#111" }}>
                            {t.productName || t.orders || "General Stock Payout"}
                          </td>
                          <td className="vd2-td">
                            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#4b5563" }}>
                              <CreditCard size={14} style={{ color: "#9ca3af" }} />
                              {t.method}
                            </div>
                          </td>
                          <td className="vd2-td" style={{ fontWeight: 700, color: "#16a34a" }}>
                            {t.total || t.paid}
                          </td>
                          <td className="vd2-td">
                            <Badge
                              label={t.status}
                              bg={statusStyle[t.status]?.bg || "#dcfce7"}
                              color={statusStyle[t.status]?.color || "#15803d"}
                            />
                          </td>
                          <td className="vd2-td" style={{ color: "#6b7280", fontSize: 12, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {t.notes || "—"}
                          </td>
                          <td className="vd2-td">
                            {t._id && (
                              <IconBtn
                                icon={<Trash2 size={15} />}
                                color="#ef4444"
                                title="Delete / Reverse Payment"
                                onClick={() => handleDeletePayment(t._id)}
                              />
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════ BUSINESS DETAILS TAB ══════════ */}
        {activeTab === "business" && (
          <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
            <div className="vd2-biz-grid">
              {/* Business Info */}
              <div style={{ background:"#fff", borderRadius:18, border:"1px solid #e5e7eb", overflow:"hidden" }}>
                <div style={{ padding:"16px 20px", borderBottom:"1px solid #e5e7eb" }}>
                  <h3 style={{ margin:0, fontSize:16, fontWeight:700 }}>Business Info</h3>
                </div>
                <div style={{ padding:"20px", display:"flex", flexDirection:"column", gap:16 }}>
                  {[
                    ["Business License", vendorData?.license || "BL-2025-0012345"],
                    ["Tax ID", vendorData?.taxId || "TAX-123456789"],
                    ["Business Address", vendor.address],
                    ["Registration Date", vendor.joined],
                  ].map(([k,v])=>(
                    <div key={k}>
                      <p style={{ margin:"0 0 4px", fontSize:12, color:"#6b7280" }}>{k}</p>
                      <p style={{ margin:0, fontSize:14, fontWeight:600, color:"#111" }}>{v}</p>
                    </div>
                  ))}
                </div>
              </div>
              {/* Payment Info */}
              <div style={{ background:"#fff", borderRadius:18, border:"1px solid #e5e7eb", overflow:"hidden" }}>
                <div style={{ padding:"16px 20px", borderBottom:"1px solid #e5e7eb" }}>
                  <h3 style={{ margin:0, fontSize:16, fontWeight:700 }}>Payment Info</h3>
                </div>
                <div style={{ padding:"20px", display:"flex", flexDirection:"column", gap:16 }}>
                  {[
                    ["Payment Method", vendorData?.paymentMethod || "Bank Transfer"],
                    ["Bank Account", vendorData?.bankAccount || "IBAN-AE0987654321"],
                  ].map(([k,v])=>(
                    <div key={k}>
                      <p style={{ margin:"0 0 4px", fontSize:12, color:"#6b7280" }}>{k}</p>
                      <p style={{ margin:0, fontSize:14, fontWeight:600, color:"#111" }}>{v}</p>
                    </div>
                  ))}
                  <div>
                    <p style={{ margin:"0 0 4px", fontSize:12, color:"#6b7280" }}>Total Paid to Vendor</p>
                    <p style={{ margin:0, fontSize:24, fontWeight:800, color:"#16a34a" }}>AED {(Number(stats.paidAmount) || 0).toFixed(2)}</p>
                  </div>
                  <div>
                    <p style={{ margin:"0 0 4px", fontSize:12, color:"#6b7280" }}>Outstanding Balance</p>
                    <p style={{ margin:0, fontSize:24, fontWeight:800, color:"#f97316" }}>AED {(Number(stats.pendingAmount) || 0).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════ DOCUMENTS TAB ══════════ */}
        {activeTab === "documents" && (
          <div style={{ background:"#fff", borderRadius:18, border:"1px solid #f0f0f0", boxShadow:"0 1px 6px rgba(0,0,0,0.06)" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"16px 20px", borderBottom:"1px solid #f3f4f6", flexWrap:"wrap", gap:10 }}>
              <div>
                <h3 style={{ margin:0, fontSize:16, fontWeight:700 }}>Documents</h3>
                <p style={{ margin:"4px 0 0", fontSize:12, color:"#9ca3af" }}>Upload business documents</p>
              </div>
              <button className="vd2-btn-primary" onClick={() => setShowUploadDoc(true)}>
                <Upload size={15}/> Upload
              </button>
            </div>
            <div className="vd2-tbl-wrap">
              <table className="vd2-tbl">
                <thead>
                  <tr>{["Document","Category","Type","Size","Date","Actions"].map(h=><th key={h} className="vd2-th">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {docs.map((d,i)=>(
                    <tr key={i} className="vd2-tr">
                      <td className="vd2-td">
                        <div style={{ display:"flex", alignItems:"center", gap:8, color:"#374151" }}>
                          <FileText size={15} style={{color:"#9ca3af", flexShrink:0}}/>{d.name}
                        </div>
                      </td>
                      <td className="vd2-td">
                        <Badge label={d.category}
                          bg={categoryColors[d.category]?.bg||"#f3f4f6"}
                          color={categoryColors[d.category]?.color||"#374151"} />
                      </td>
                      <td className="vd2-td">
                        <span style={{ background:"#f3f4f6", color:"#374151", fontSize:11, padding:"4px 10px", borderRadius:6, fontWeight:600 }}>{d.type}</span>
                      </td>
                      <td className="vd2-td" style={{ color:"#6b7280" }}>{d.size}</td>
                      <td className="vd2-td" style={{ color:"#6b7280" }}>{d.date}</td>
                      <td className="vd2-td">
                        <div style={{ display:"flex", gap:4 }}>
                          <IconBtn icon={<Download size={15}/>}/>
                          <IconBtn icon={<Trash2 size={15}/>} color="#ef4444"/>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ══════════ MODALS ══════════ */}

      {/* Record Payment to Vendor Modal */}
      {showRecordPayment && (
        <RecordPaymentModal
          vendorName={vendor.name}
          products={products}
          pendingAmount={stats.pendingAmount}
          onClose={() => setShowRecordPayment(false)}
          onSave={handleRecordPayment}
        />
      )}

      {/* Edit Vendor Modal (Item 5) */}
      {showEditVendor && (
        <EditVendorModal
          vendorData={vendorData}
          onClose={() => setShowEditVendor(false)}
          onSave={handleEditVendorSave}
        />
      )}

      {/* View Product Details Modal (Item 11) */}
      {showViewProduct && selectedProduct && (
        <ViewProductModal
          product={selectedProduct}
          onClose={() => setShowViewProduct(false)}
        />
      )}

      {/* Edit Product Modal (Items 6, 7) */}
      {showEditProduct && selectedProduct && (
        <EditProductModal
          product={selectedProduct}
          vendorName={vendor.name}
          categories={categories}
          warehouses={warehouses}
          onClose={() => setShowEditProduct(false)}
          onSave={handleEditSave}
        />
      )}

      {/* Add Payment Modal (Items 7, 13) */}
      {showPayment && selectedProduct && (
        <AddPaymentModal
          product={selectedProduct}
          onClose={() => setShowPayment(false)}
          onSave={handlePaymentSave}
        />
      )}

      {/* Change Status Modal */}
      {showStatusModal && (
        <div className="vd2-overlay" onClick={() => setShowStatusModal(false)}>
          <div className="vd2-modal vd2-modal-sm" onClick={e=>e.stopPropagation()}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
              <div style={{ flex:1 }}>
                <h2 style={{ margin:0, fontSize:18, fontWeight:800, color:"#111" }}>Change Status</h2>
                <p style={{ margin:"6px 0 0", fontSize:13, color:"#9ca3af" }}>Update status for {vendor.name}</p>
              </div>
              <button onClick={() => setShowStatusModal(false)} style={{ background:"none", border:"none", fontSize:20, cursor:"pointer", color:"#9ca3af", padding:"4px 8px" }}>✕</button>
            </div>
            <div style={{ borderTop:"1px solid #f3f4f6", margin:"16px 0" }} />
            <div style={{ marginBottom:16 }}>
              <label className="vd2-lbl">Select Status</label>
              <select value={selectedStatus} onChange={e=>setSelectedStatus(e.target.value)} className="vd2-select">
                <option value="active">🟢 Active</option>
                <option value="pending">🟡 Pending</option>
                <option value="suspended">🔴 Suspended</option>
              </select>
            </div>
            <div style={{ background:"#f9fafb", borderRadius:10, padding:"14px", marginBottom:20, fontSize:13, color:"#4b5563" }}>
              <strong>Note:</strong> Changing vendor status affects their ability to manage products and receive payments.
            </div>
            <div className="vd2-modal-footer" style={{ display:"flex", justifyContent:"flex-end", gap:12 }}>
              <button className="vd2-btn-cancel" onClick={() => setShowStatusModal(false)}>Cancel</button>
              <button className="vd2-btn-save" onClick={handleUpdateStatus}>Update</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Purchased Product Modal (Items 6, 7, 8) */}
      {showAddProduct && (
        <div className="vd2-overlay" onClick={() => setShowAddProduct(false)}>
          <div className="vd2-modal" onClick={e=>e.stopPropagation()}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
              <div style={{ flex:1 }}>
                <h2 style={{ margin:0, fontSize:18, fontWeight:800, color:"#111" }}>Add Purchased Product from Vendor</h2>
                <p style={{ margin:"6px 0 0", fontSize:13, color:"#9ca3af" }}>Record new purchased inventory from {vendor.name}</p>
              </div>
              <button onClick={() => setShowAddProduct(false)} style={{ background:"none", border:"none", fontSize:20, cursor:"pointer", color:"#9ca3af", padding:"4px 8px" }}>✕</button>
            </div>
            <div style={{ borderTop:"1px solid #f3f4f6", margin:"16px 0" }} />
            <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
              <FormField label="Purchased Product Name *">
                <input value={newProduct.name} onChange={e=>setNewProduct({...newProduct,name:e.target.value})}
                  placeholder="Enter product name" className={`vd2-inp ${newProduct.name?"vd2-inp-hi":""}`} />
              </FormField>
              <div className="vd2-modal-grid">
                <FormField label="SKU *">
                  <input value={newProduct.sku} onChange={e=>setNewProduct({...newProduct,sku:e.target.value})}
                    placeholder="e.g., WBH-001" className="vd2-inp" />
                </FormField>
                <FormField label="Category *">
                  <select value={newProduct.category}
                    onChange={e => setNewProduct({...newProduct, category: e.target.value, subCategory: ""})}
                    className="vd2-select">
                    <option value="">Select category</option>
                    {categories.map(c => <option key={c._id || c.name} value={c.name}>{c.name}</option>)}
                  </select>
                </FormField>
              </div>
              <div className="vd2-modal-grid">
                <FormField label="Subcategory">
                  <select value={newProduct.subCategory}
                    onChange={e => setNewProduct({...newProduct, subCategory: e.target.value})}
                    className="vd2-select">
                    <option value="">Select subcategory</option>
                    {(categories.find(c => c.name === newProduct.category || c._id === newProduct.category)?.subCategories || []).map(sc => (
                      <option key={sc._id || sc.name} value={sc.name}>{sc.name}</option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Warehouse (Destination) *">
                  <select value={newProduct.warehouse}
                    onChange={e => setNewProduct({...newProduct, warehouse: e.target.value})}
                    className="vd2-select">
                    <option value="">Select warehouse</option>
                    {warehouses.map(w => <option key={w._id || w.name} value={w.name}>{w.name} ({w.code})</option>)}
                  </select>
                </FormField>
              </div>
              <div className="vd2-modal-grid">
                <FormField label="Price (AED) *">
                  <input value={newProduct.price} onChange={e=>setNewProduct({...newProduct,price:e.target.value})}
                    placeholder="89.99" type="number" className="vd2-inp" />
                </FormField>
                <FormField label="Stock *">
                  <input value={newProduct.stock} onChange={e=>setNewProduct({...newProduct,stock:e.target.value})}
                    placeholder="100" type="number" className="vd2-inp" />
                </FormField>
              </div>
              <div className="vd2-modal-grid">
                <FormField label="Paid Amount to Vendor (AED)">
                  <input value={newProduct.paidAmount} onChange={e=>setNewProduct({...newProduct,paidAmount:e.target.value})}
                    placeholder="30.00" type="number" className="vd2-inp" />
                </FormField>
                <FormField label="Payment Method">
                  <select value={newProduct.paymentMethod} onChange={e=>setNewProduct({...newProduct,paymentMethod:e.target.value})} className="vd2-select">
                    <option value="In Hand">In Hand</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash & Cheques">Cash & Cheques</option>
                    <option value="Credit">Credit</option>
                  </select>
                </FormField>
              </div>
              <FormField label="Description">
                <textarea value={newProduct.description} onChange={e=>setNewProduct({...newProduct,description:e.target.value})}
                  placeholder="Enter product description (optional)" rows={3}
                  className="vd2-inp" style={{ resize:"none" }} />
              </FormField>
            </div>
            <div className="vd2-modal-footer" style={{ display:"flex", justifyContent:"flex-end", gap:12, marginTop:20 }}>
              <button className="vd2-btn-cancel" onClick={() => setShowAddProduct(false)} disabled={savingProduct}>Cancel</button>
              <button className="vd2-btn-save"
                disabled={savingProduct || !newProduct.name || !newProduct.sku || !newProduct.category || !newProduct.price || !newProduct.stock}
                onClick={handleAddProduct}>
                {savingProduct ? "Recording Product..." : "Record Purchased Product"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      {showUploadDoc && (
        <div className="vd2-overlay" onClick={() => setShowUploadDoc(false)}>
          <div className="vd2-modal vd2-modal-sm" onClick={e=>e.stopPropagation()}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
              <div style={{ flex:1 }}>
                <h2 style={{ margin:0, fontSize:18, fontWeight:800, color:"#111" }}>Upload Document</h2>
                <p style={{ margin:"6px 0 0", fontSize:13, color:"#9ca3af" }}>Upload document for {vendor.name}</p>
              </div>
              <button onClick={() => setShowUploadDoc(false)} style={{ background:"none", border:"none", fontSize:20, cursor:"pointer", color:"#9ca3af", padding:"4px 8px" }}>✕</button>
            </div>
            <div style={{ borderTop:"1px solid #f3f4f6", margin:"16px 0" }} />
            <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
              <FormField label="Select File *">
                <input type="file" onChange={e=>setUploadFile(e.target.files[0])}
                  className="vd2-inp" style={{ padding:"10px" }} />
              </FormField>
              <FormField label="Document Category *">
                <select value={uploadCategory} onChange={e=>setUploadCategory(e.target.value)} className="vd2-select">
                  <option value="">Select category</option>
                  <option value="License">License</option>
                  <option value="Tax">Tax</option>
                  <option value="Banking">Banking</option>
                  <option value="Other">Other</option>
                </select>
              </FormField>
            </div>
            <div className="vd2-modal-footer" style={{ display:"flex", justifyContent:"flex-end", gap:12, marginTop:24 }}>
              <button className="vd2-btn-cancel" onClick={() => setShowUploadDoc(false)}>Cancel</button>
              <button className="vd2-btn-save" disabled={!uploadFile||!uploadCategory} onClick={handleUpload}>Upload</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}