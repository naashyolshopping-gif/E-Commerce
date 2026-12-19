"use client";
import { Fragment, useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";

import {
  Search, Download, Plus, MoreVertical, Package, X, Upload,
  Eye, Pencil, Trash2, Star, ShoppingCart, DollarSign,
  TrendingUp, Copy, Edit2, ChevronLeft,
  Heart, Share2, ShoppingBag, CheckCircle, XCircle, Check, ChevronDown, ChevronRight,
  Tag, Store, BarChart2, Box, AlertCircle, Loader2, List, HelpCircle,
  Sparkles, RefreshCw, Layers, Sliders, CheckSquare,
  ArrowUp, ArrowDown, Palette, LayoutGrid,
} from "lucide-react";
import { useProducts, useProduct, useProductMutations } from "../hooks/useProducts";
import { useRealtimeProducts, useRealtimeInventory } from "../context/SocketContext";
import { productsAPI, uploadAPI, categoriesAPI, vendorsAPI, inventoryAPI, warehousesAPI } from "../services/api";
import { computeDropdownMenuStyle } from "../utils/dropdownPosition";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from "recharts";


// ─────────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────────
const productStatusBadge = (s) => {
  if (s === "approved") return { bg: "#10b981", label: "approved" };
  if (s === "pending") return { bg: "#f59e0b", label: "pending" };
  if (s === "out-of-stock") return { bg: "#374151", label: "out-of-stock" };
  return { bg: "#9ca3af", label: s ?? "unknown" };
};

const couponStatusStyle = (s) => {
  if (s === "Active") return { bg: "#10b981", color: "#fff" };
  if (s === "Used") return { bg: "#ef4444", color: "#fff" };
  if (s === "Expired") return { bg: "#6b7280", color: "#fff" };
  return { bg: "#e5e7eb", color: "#374151" };
};

const COLOR_HEX_MAP = {
  black: "#111827",
  white: "#f9fafb",
  blue: "#2563eb",
  navy: "#0f172a",
  red: "#dc2626",
  green: "#16a34a",
  grey: "#6b7280",
  gray: "#6b7280",
  silver: "#cbd5e1",
  gold: "#eab308",
  yellow: "#eab308",
  orange: "#ea580c",
  purple: "#9333ea",
  brown: "#78350f",
  coffee: "#6f4e37",
  beige: "#f5f5dc",
};

const DISPLAY_TYPES = [
  { id: "image-swatch", label: "Image Swatch", icon: "🖼️", desc: "Photo cards with selected border (e.g. mobile colors, vehicle finishes)" },
  { id: "color-swatch", label: "Color Swatch", icon: "🎨", desc: "Circular / square color swatches with hex palette (e.g. fashion, covers)" },
  { id: "button", label: "Button Selector", icon: "🔲", desc: "Rectangular chip buttons with strikethrough (e.g. sizes S/M/L, shoes)" },
  { id: "price-card", label: "Price Card", icon: "🏷️", desc: "Cards with title, live price & discount % (e.g. 128GB + 8GB RAM, TV sizes)" },
  { id: "dropdown", label: "Dropdown", icon: "▾", desc: "Select dropdown for attributes with many choices (e.g. weight, capacity)" },
  { id: "thumbnail", label: "Thumbnail", icon: "🔲", desc: "Compact clickable product image thumbnails (e.g. watches, furniture)" },
  { id: "text-label", label: "Text Label", icon: "🏷️", desc: "Smooth rounded text tags (e.g. material, fabric, flavor, pack size)" },
  { id: "image-text-card", label: "Image + Text Card", icon: "📰", desc: "Horizontal card with image, title & price (e.g. combos, bundles)" },
];

export const PRESET_COLORS = [
  { name: "Black", hex: "#111827" },
  { name: "White", hex: "#FFFFFF" },
  { name: "Red", hex: "#EF4444" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Navy", hex: "#1E3A8A" },
  { name: "Green", hex: "#10B981" },
  { name: "Emerald", hex: "#059669" },
  { name: "Yellow", hex: "#FACC15" },
  { name: "Orange", hex: "#F97316" },
  { name: "Purple", hex: "#A855F7" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Gold", hex: "#EAB308" },
  { name: "Silver", hex: "#E5E7EB" },
  { name: "Grey", hex: "#6B7280" },
  { name: "Dark Grey", hex: "#374151" },
  { name: "Brown", hex: "#78350F" },
  { name: "Beige", hex: "#F5F5DC" },
];

const formatRevenue = (n) =>
  n >= 1000 ? `AED ${(n / 1000).toFixed(1)}k` : `AED ${n}`;

const escapeCSV = (value) => {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const getImageUrl = (img) => {
  if (!img) return "https://placehold.co/300x300?text=No+Image";
  const backendBase = (
    import.meta.env.VITE_BACKEND_URL ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
    "https://naashyol-backend.onrender.com"
  ).replace(/\/+$/, "");
  if (img.includes("localhost:5000") || img.includes("127.0.0.1:5000")) {
    return img.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
  }
  if (img.startsWith("http://") || img.startsWith("https://") || img.startsWith("data:")) return img;
  return `${backendBase}${img.startsWith("/") ? "" : "/"}${img}`;
};

/** Normalise backend product shape → UI-friendly shape */
const normalise = (p) => {
  const firstVar = p.variants?.find((v) => v.isActive !== false) || p.variants?.[0] || {};
  const sellingPrice = Number(firstVar.sellingPrice ?? p.offerPrice ?? p.price ?? 0);
  const rawOriginal = Number(
    firstVar.compareAtPrice ??
    p.originalPrice ??
    (p.offerPrice && p.price > p.offerPrice ? p.price : 0)
  );
  const originalPrice = rawOriginal > sellingPrice ? rawOriginal : null;
  const discountPercent =
    originalPrice && originalPrice > sellingPrice
      ? Math.round(((originalPrice - sellingPrice) / originalPrice) * 100)
      : 0;

  return {
    ...p,
    id: p._id,
    name: p.title,
    sku: firstVar.sku ?? p._id,
    category: p.category?.name ?? p.category ?? "—",
    subCategory: p.subCategory ?? p.subcategory ?? "",
    vendor: p.brand || firstVar.currentVendor?.storeName || "—",
    price: sellingPrice,
    originalPrice,
    discountedPrice: originalPrice ? sellingPrice : null,
    discountPercent,
    stock: p.variants?.length > 0
      ? p.variants.filter(v => v.isActive !== false).reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0)
      : (Number(p.stock) || 0),
    inventoryStock: p.inventoryStock != null ? Number(p.inventoryStock) : null,
    purchasePrice: p.purchasePrice != null ? Number(p.purchasePrice) : null,
    status: p.isActive
      ? (p.variants?.some(v => v.currentStock > 0) ? "approved" : "out-of-stock")
      : "pending",
    image: getImageUrl(p.images?.[0] || p.image),
    description: p.description ?? "",
    paidAmount: Number(p.paidAmount) || 0,
    pendingAmount: Number(p.pendingAmount ?? 0),
    paymentStatus: p.paymentStatus || "Unpaid",
    sellingValuation: Number(p.sellingValuation ?? p.valuation?.sellingValuation ?? 0),
    purchaseCostValuation: Number(p.purchaseCostValuation ?? p.valuation?.purchaseCostValuation ?? 0),
    priceDisplay: p.priceDisplay || `AED ${sellingPrice.toFixed(2)}`,
    valuation: p.valuation || null,
    deliveryCharge: Number(p.deliveryCharge) || 0,
    weight: p.weight ?? "",
    weightUnit: p.weightUnit || "kg",
    dimensions: p.dimensions || { length: "", width: "", height: "", unit: "cm" },
    fragile: Boolean(p.fragile),
    packageSize: p.packageSize || "",
    referralCoupons: p.referralCoupons ?? [],
    productReferral: {
      enabled: Boolean(p.productReferral?.enabled),
      customerDiscountType: p.productReferral?.customerDiscountType || "Percentage (%)",
      customerDiscountValue: Number(p.productReferral?.customerDiscountValue ?? 0),
      referrerRewardType: p.productReferral?.referrerRewardType || "Percentage (%)",
      referrerRewardValue: Number(p.productReferral?.referrerRewardValue ?? 5),
    },
    specifications: Array.isArray(p.specifications) ? p.specifications : [],
    faqs: Array.isArray(p.faqs) ? p.faqs : [],
    analytics: p.analytics ?? null,
    rating: p.rating ?? p.averageRating ?? null,
    reviewsCount: p.reviewsCount ?? p.numReviews ?? 0,
  };
};

// ─────────────────────────────────────────────────
//  Inline CSS
// ─────────────────────────────────────────────────
const globalCSS = `
  *, *::before, *::after { box-sizing: border-box; }
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: #f1f5f9; }
  ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
  .page-wrap::-webkit-scrollbar { display: none !important; }
  .page-wrap { scrollbar-width: none !important; }
  .tabs-bar::-webkit-scrollbar { display:none!important; width:0!important; height:0!important; }
  .tabs-bar { scrollbar-width:none!important; -ms-overflow-style:none!important; background:#fff; }
  .prog-fill { transition: width 0.4s ease; }

  .modal-input:focus,.modal-select:focus,.modal-textarea:focus,
  .add-modal-input:focus,.add-modal-select:focus,.add-modal-textarea:focus,
  .search-input:focus {
    border-color:#f97316!important;
    box-shadow:0 0 0 3px rgba(249,115,22,0.15)!important;
    outline:none!important;
  }
  .modal-input:hover,.modal-select:hover,.modal-textarea:hover,
  .add-modal-input:hover,.add-modal-select:hover,.add-modal-textarea:hover,
  .search-input:hover { border-color:#fdba74!important; }

  .custom-dd-btn:hover { border-color:#fdba74!important; }
  .custom-dd-btn.open  { border-color:#f97316!important; box-shadow:0 0 0 3px rgba(249,115,22,0.15)!important; }

  .three-dots-btn { background:none; border:none; cursor:pointer; color:#9ca3af; padding:4px 6px; border-radius:6px; display:flex; font-family:inherit; transition:background .15s,color .15s; }
  .three-dots-btn:hover { background:#fff7ed!important; color:#f97316!important; }
  .three-dots-btn:hover svg { stroke:#f97316!important; }

  .export-btn { display:flex; align-items:center; gap:7px; padding:9px 18px; border:1.5px solid #d1d5db; border-radius:9px; background:#fff; font-size:13px; font-weight:500; color:#374151; cursor:pointer; font-family:inherit; transition:border-color .18s,color .18s,background .18s,box-shadow .18s; }
  .export-btn:hover { border-color:#f97316!important; color:#f97316!important; background:#fff7ed!important; box-shadow:0 0 0 3px rgba(249,115,22,0.10)!important; }

  @keyframes spin { to { transform: rotate(360deg); } }
  .spin { animation: spin 0.8s linear infinite; }

  @media (max-width:767px) {
    .page-wrap                { padding:14px!important; }
    .page-header              { flex-direction:column!important; align-items:flex-start!important; gap:10px!important; }
    .kpi-list-grid            { grid-template-columns:1fr 1fr!important; gap:10px!important; margin-bottom:14px!important; }
    .toolbar-row              { flex-direction:column!important; gap:10px!important; }
    .filters-wrap             { flex-direction:column!important; gap:8px!important; width:100%!important; }
    .filters-wrap > *         { width:100%!important; }
    .table-scroll             { overflow-x:auto!important; }
    table.prod-table          { min-width:620px!important; }
    .detail-topbar            { flex-direction:column!important; align-items:flex-start!important; gap:10px!important; }
    .hero-card                { flex-direction:column!important; }
    .hero-meta-grid           { grid-template-columns:1fr 1fr!important; }
    .kpi-detail-grid          { grid-template-columns:1fr 1fr!important; }
    .modal-grid               { grid-template-columns:1fr!important; }
    .preview-layout           { flex-direction:column!important; }
    .preview-img              { width:100%!important; height:200px!important; }
  }
  @media (min-width:1024px) {
    .kpi-detail-grid  { grid-template-columns:repeat(4,1fr)!important; }
    .kpi-list-grid    { grid-template-columns:repeat(4,1fr)!important; }
    .hero-meta-grid   { grid-template-columns:repeat(4,1fr)!important; }
    table.prod-table  { min-width:unset!important; }
  }
`;

// ─────────────────────────────────────────────────
//  Shared sub-components
// ─────────────────────────────────────────────────
function Spinner({ size = 18, color = "#f97316" }) {
  return <Loader2 size={size} color={color} className="spin" />;
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 20px", background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 12, marginBottom: 20, gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#dc2626" }}>
        <AlertCircle size={16} /> {message}
      </div>
      {onRetry && (
        <button onClick={onRetry} style={{ fontSize: 12, fontWeight: 600, color: "#dc2626", background: "none", border: "1px solid #fca5a5", borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontFamily: "inherit" }}>Retry</button>
      )}
    </div>
  );
}

function CustomDropdown({ value, onChange, options, minWidth = 150 }) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({});
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const openMenu = () => {
    if (btnRef.current) {
      setMenuStyle(
        computeDropdownMenuStyle(btnRef.current, {
          minWidth: Math.max(minWidth, 160),
          maxHeight: 260,
          offset: 4,
          zIndex: 99999,
        })
      );
    }
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const close = (e) => {
      if (btnRef.current && !btnRef.current.contains(e.target) && menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      setIsOpen(false);
    };
    const handleResize = () => setIsOpen(false);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [isOpen]);

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button ref={btnRef} className={`custom-dd-btn${isOpen ? " open" : ""}`} onClick={() => isOpen ? setIsOpen(false) : openMenu()} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 14px", border: "1px solid #d1d5db", borderRadius: 8, background: "#fff", fontSize: 13, color: "#374151", cursor: "pointer", fontFamily: "inherit", minWidth, whiteSpace: "nowrap" }}>
        <span>{value}</span>
        <ChevronDown size={15} color="#9ca3af" style={{ transition: "transform .2s", transform: isOpen ? "rotate(180deg)" : "rotate(0deg)", flexShrink: 0 }} />
      </button>
      {isOpen && (
        <div
          ref={menuRef}
          className="admin-dropdown-scroll"
          style={{ ...menuStyle, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.14)", padding: "4px 0" }}
        >
          {options.map((opt) => {
            const selected = value === opt;
            return (
              <button key={opt} onClick={() => { onChange(opt); setIsOpen(false); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "9px 16px", background: selected ? "#fff7ed" : "#fff", border: "none", cursor: "pointer", fontSize: 13, fontFamily: "inherit", color: selected ? "#f97316" : "#374151", fontWeight: selected ? 600 : 400, textAlign: "left" }} onMouseEnter={e => { if (!selected) e.currentTarget.style.background = "#f9fafb"; }} onMouseLeave={e => { if (!selected) e.currentTarget.style.background = "#fff"; }}>
                <span>{opt}</span>
                {selected && <Check size={14} color="#f97316" strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────
//  Product Details Page (real data via useProduct)
// ─────────────────────────────────────────────────
function ProductDetailsPage({ productId, rawProduct, onBack, onEdit, onDelete, onToggleStatus }) {
  const { product: fetched, loading, error, refetch: refetchDetails } = useProduct(productId);
  const product = fetched ? normalise(fetched) : rawProduct;

  const handleRealtimeDetailRefresh = useCallback(() => {
    refetchDetails?.();
  }, [refetchDetails]);

  useRealtimeInventory(handleRealtimeDetailRefresh);
  useRealtimeProducts({
    onUpdated: handleRealtimeDetailRefresh,
  });
  const [activeTab, setActiveTab] = useState("specifications");
  const [refEnabled, setRefEnabled] = useState(Boolean(product?.productReferral?.enabled));
  const [refCustDiscountType, setRefCustDiscountType] = useState(
    product?.productReferral?.customerDiscountType || "Percentage (%)"
  );
  const [refCustDiscountValue, setRefCustDiscountValue] = useState(
    String(product?.productReferral?.customerDiscountValue ?? 0)
  );
  const [refRewardType, setRefRewardType] = useState(
    product?.productReferral?.referrerRewardType || "Percentage (%)"
  );
  const [refRewardValue, setRefRewardValue] = useState(
    String(product?.productReferral?.referrerRewardValue ?? 5)
  );
  const [savingReferral, setSavingReferral] = useState(false);
  const [togglingReferral, setTogglingReferral] = useState(false);
  const [analyticsMetric, setAnalyticsMetric] = useState("sales");

  useEffect(() => {
    if (!product) return;
    setRefEnabled(Boolean(product.productReferral?.enabled));
    setRefCustDiscountType(product.productReferral?.customerDiscountType || "Percentage (%)");
    setRefCustDiscountValue(String(product.productReferral?.customerDiscountValue ?? 0));
    setRefRewardType(product.productReferral?.referrerRewardType || "Percentage (%)");
    setRefRewardValue(String(product.productReferral?.referrerRewardValue ?? 5));
  }, [
    product?.id,
    product?.productReferral?.enabled,
    product?.productReferral?.customerDiscountType,
    product?.productReferral?.customerDiscountValue,
    product?.productReferral?.referrerRewardType,
    product?.productReferral?.referrerRewardValue,
  ]);

  const buildReferralPayload = (overrideEnabled) => {
    const custVal = Math.max(0, Number(refCustDiscountValue) || 0);
    const rewVal = Math.max(0, Number(refRewardValue) || 0);
    return {
      enabled: overrideEnabled !== undefined ? Boolean(overrideEnabled) : Boolean(refEnabled),
      customerDiscountType: refCustDiscountType,
      customerDiscountValue: refCustDiscountType.toLowerCase().includes("percent") ? Math.min(100, custVal) : custVal,
      referrerRewardType: refRewardType,
      referrerRewardValue: refRewardType.toLowerCase().includes("percent") ? Math.min(100, rewVal) : rewVal,
    };
  };

  const handleToggleProductReferral = async () => {
    if (!product?.id || togglingReferral) return;
    const nextEnabled = !refEnabled;
    setRefEnabled(nextEnabled);
    setTogglingReferral(true);
    try {
      await productsAPI.update(product.id, {
        productReferral: buildReferralPayload(nextEnabled),
      });
      toast.success(
        nextEnabled
          ? `Product Referral enabled for "${product.name}"`
          : `Product Referral disabled for "${product.name}"`
      );
      refetchDetails?.();
    } catch (err) {
      setRefEnabled(!nextEnabled);
      toast.error(err.message || "Failed to update Product Referral status");
    } finally {
      setTogglingReferral(false);
    }
  };

  const handleSaveProductReferral = async () => {
    if (!product?.id) return;
    const custVal = Number(refCustDiscountValue);
    const rewVal = Number(refRewardValue);
    if (isNaN(custVal) || custVal < 0) {
      toast.error("Customer discount must be 0 or greater");
      return;
    }
    if (refCustDiscountType.toLowerCase().includes("percent") && custVal > 100) {
      toast.error("Customer percentage discount cannot exceed 100%");
      return;
    }
    if (isNaN(rewVal) || rewVal < 0) {
      toast.error("Referrer reward must be 0 or greater");
      return;
    }
    if (refRewardType.toLowerCase().includes("percent") && rewVal > 100) {
      toast.error("Referrer percentage reward cannot exceed 100%");
      return;
    }

    setSavingReferral(true);
    try {
      await productsAPI.update(product.id, {
        productReferral: buildReferralPayload(),
      });
      toast.success("Product referral settings saved!");
      refetchDetails?.();
    } catch (err) {
      toast.error(err.message || "Failed to save product referral settings");
    } finally {
      setSavingReferral(false);
    }
  };

  const tabs = [
    { id: "specifications", Icon: List, label: "Specifications" },
    { id: "faqs", Icon: HelpCircle, label: "Product FAQs" },
    { id: "referral", Icon: Share2, label: "Product Referral" },
    { id: "analytics", Icon: BarChart2, label: "Analytics" },
    { id: "inventory", Icon: Box, label: "Inventory" },
    { id: "reviews", Icon: Star, label: "Reviews" },
  ];

  if (loading) return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 300 }}>
      <Spinner size={32} />
    </div>
  );
  if (error) return <ErrorBanner message={error} onRetry={() => window.location.reload()} />;
  if (!product) return null;

  const badge = productStatusBadge(product.status);

  return (
    <div className="page-wrap" style={{ background: "#f3f4f6", padding: "28px 32px" }}>
      {/* Top bar */}
      <div className="detail-topbar" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#6b7280", fontWeight: 500, background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit" }}>
          <ChevronLeft size={16} /> Back to Products
        </button>
        <div className="topbar-right" style={{ display: "flex", gap: 10 }}>
          {onToggleStatus && (
            product.isActive ? (
              <button onClick={() => onToggleStatus(product, false)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", fontSize: 13, fontWeight: 500, color: "#dc2626", border: "1px solid #fca5a5", borderRadius: 8, background: "#fff", cursor: "pointer", fontFamily: "inherit" }}><XCircle size={14} color="#dc2626" /> Deactivate</button>
            ) : (
              <button onClick={() => onToggleStatus(product, true)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", fontSize: 13, fontWeight: 600, color: "#16a34a", border: "1px solid #86efac", borderRadius: 8, background: "#f0fdf4", cursor: "pointer", fontFamily: "inherit" }}><CheckCircle size={14} color="#16a34a" /> Approve & Activate</button>
            )
          )}
          <button onClick={() => onEdit?.(product)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", fontSize: 13, fontWeight: 500, color: "#374151", border: "1px solid #d1d5db", borderRadius: 8, background: "#fff", cursor: "pointer", fontFamily: "inherit" }}><Edit2 size={14} /> Edit Product</button>
          <button onClick={() => onDelete?.(product)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", fontSize: 13, fontWeight: 500, color: "#ef4444", border: "1px solid #fca5a5", borderRadius: 8, background: "#fff", cursor: "pointer", fontFamily: "inherit" }}><Trash2 size={14} /> Delete</button>
        </div>
      </div>

      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: "#111827", margin: 0 }}>Product Details</h1>
        <p style={{ fontSize: 13, color: "#9ca3af", margin: "4px 0 0" }}>Manage product information and settings</p>
      </div>

      {/* Hero card */}
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: 24, marginBottom: 18, boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
        <div className="hero-card" style={{ display: "flex", gap: 24 }}>
          <img src={product.image} alt={product.name} style={{ width: 130, height: 130, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "#111827", margin: "0 0 10px" }}>{product.name}</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <span style={{ background: "#f97316", color: "#fff", fontSize: 11, fontWeight: 700, fontFamily: "monospace", padding: "3px 10px", borderRadius: 9999 }}>{product.sku}</span>
              <span style={{ background: badge.bg, color: "#fff", fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 9999 }}>{badge.label}</span>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.65, margin: "0 0 20px" }}>{product.description}</p>
            <div className="hero-meta-grid" style={{ display: "grid", gap: 16 }}>
              {[
                { Icon: Tag, label: "Category", val: product.subCategory ? `${product.category} › ${product.subCategory}` : product.category },
                { Icon: Store, label: "Vendor", val: product.vendor },
                {
                  Icon: DollarSign,
                  label: "Price",
                  val: product.originalPrice && product.originalPrice > product.price ? (
                    <span style={{ display: "inline-flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "#15803d", fontSize: 13, fontWeight: 800 }}>↓{product.discountPercent}%</span>
                      <span style={{ color: "#9ca3af", fontSize: 13, fontWeight: 500, textDecoration: "line-through" }}>
                        AED {Number(product.originalPrice).toFixed(2)}
                      </span>
                      <span>AED {Number(product.price).toFixed(2)}</span>
                    </span>
                  ) : (
                    `AED ${Number(product.price || 0).toFixed(2)}`
                  ),
                },
                { Icon: Box, label: "Stock", val: product.stock },
              ].map(m => (
                <div key={m.label}>
                  <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 6 }}><m.Icon size={13} color="#9ca3af" strokeWidth={1.8} /><span style={{ fontSize: 12, color: "#9ca3af" }}>{m.label}</span></div>
                  <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#111827" }}>{m.val}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, boxShadow: "0 1px 3px rgba(0,0,0,0.05)", overflow: "hidden" }}>
        <div className="tabs-bar" style={{ borderBottom: "1px solid #e5e7eb", paddingLeft: 24, paddingRight: 24, overflowX: "auto" }}>
          <div style={{ display: "flex", minWidth: "max-content" }}>
            {tabs.map(t => {
              const active = activeTab === t.id;
              return (
                <button key={t.id} onClick={() => setActiveTab(t.id)} style={{ display: "flex", alignItems: "center", gap: 7, padding: "14px 16px", fontSize: 13, fontWeight: active ? 600 : 500, background: "none", border: "none", cursor: "pointer", borderBottom: active ? "2px solid #f97316" : "2px solid transparent", color: active ? "#f97316" : "#6b7280", marginBottom: -1, whiteSpace: "nowrap", fontFamily: "inherit" }}>
                  <t.Icon size={15} color={active ? "#f97316" : "#6b7280"} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
        <div style={{ padding: 24 }}>
          {activeTab === "specifications" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111827", margin: "0 0 4px" }}>Product Specifications</h3>
                  <p style={{ fontSize: 13, color: "#9ca3af", margin: 0 }}>Key-value specifications displayed on the product details page</p>
                </div>
                {onEdit && (
                  <button onClick={() => onEdit?.(product)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", background: "#fff", border: "1px solid #d1d5db", borderRadius: 7, fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer", fontFamily: "inherit" }}>
                    <Edit2 size={13} /> Edit Specs
                  </button>
                )}
              </div>
              {(!product.specifications || product.specifications.length === 0) ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: "#9ca3af", fontSize: 13, background: "#f9fafb", borderRadius: 10, border: "1px dashed #e5e7eb" }}>
                  No specifications defined for this product yet. Click "Edit Product" to add specifications.
                </div>
              ) : (
                <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "#f3f4f6" }}>
                        <th style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#9ca3af", letterSpacing: "0.05em", width: "35%" }}>SPECIFICATION KEY</th>
                        <th style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#9ca3af", letterSpacing: "0.05em" }}>VALUE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {product.specifications.map((spec, i) => (
                        <tr key={i} style={{ borderBottom: i < product.specifications.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                          <td style={{ padding: "12px 16px", fontWeight: 600, color: "#111827", background: "#fbfbfb" }}>{spec.key}</td>
                          <td style={{ padding: "12px 16px", color: "#4b5563" }}>{spec.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {activeTab === "faqs" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111827", margin: "0 0 4px" }}>Product FAQs</h3>
                  <p style={{ fontSize: 13, color: "#9ca3af", margin: 0 }}>Questions and answers displayed on this product's customer detail page</p>
                </div>
                {onEdit && (
                  <button onClick={() => onEdit?.(product)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", background: "#fff", border: "1px solid #d1d5db", borderRadius: 7, fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer", fontFamily: "inherit" }}>
                    <Edit2 size={13} /> Edit FAQs
                  </button>
                )}
              </div>
              {(!product.faqs || product.faqs.length === 0) ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: "#9ca3af", fontSize: 13, background: "#f9fafb", borderRadius: 10, border: "1px dashed #e5e7eb" }}>
                  No FAQs defined for this product yet. Click "Edit Product" to add questions & answers.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {product.faqs.map((f, i) => (
                    <div key={i} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 16, background: "#fff" }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 6 }}>
                        <span style={{ color: "#ea580c", marginRight: 6 }}>Q:</span>{f.question}
                      </div>
                      <div style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.5, paddingLeft: 22 }}>
                        {f.answer}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {activeTab === "referral" && (() => {
            const samplePrice = Number(product.price) || 0;
            const custValNum = Math.max(0, Number(refCustDiscountValue) || 0);
            const isCustPct = refCustDiscountType.toLowerCase().includes("percent");
            const previewBuyerDiscount = isCustPct
              ? Math.round(((samplePrice * Math.min(100, custValNum)) / 100) * 100) / 100
              : Math.min(custValNum, samplePrice);

            const rewValNum = Math.max(0, Number(refRewardValue) || 0);
            const isRewPct = refRewardType.toLowerCase().includes("percent");
            const previewReferrerReward = isRewPct
              ? Math.round(((samplePrice * Math.min(100, rewValNum)) / 100) * 100) / 100
              : rewValNum;

            return (
              <div style={{ maxWidth: 820 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: "0 0 4px" }}>
                      Product Referral Configuration
                    </h3>
                    <p style={{ fontSize: 13, color: "#6b7280", margin: 0 }}>
                      Enable or configure individual product referral settings for <strong>{product.name}</strong>. Disabled by default.
                    </p>
                  </div>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "4px 12px",
                      borderRadius: 9999,
                      fontSize: 12,
                      fontWeight: 700,
                      background: refEnabled ? "#ecfdf5" : "#f3f4f6",
                      color: refEnabled ? "#059669" : "#6b7280",
                      border: `1px solid ${refEnabled ? "#a7f3d0" : "#e5e7eb"}`,
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: refEnabled ? "#10b981" : "#9ca3af",
                      }}
                    />
                    {refEnabled ? "Referral Active" : "Referral Off"}
                  </span>
                </div>

                {/* Master Per-Product ON/OFF Toggle Card */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                    padding: "18px 20px",
                    borderRadius: 12,
                    border: `1.5px solid ${refEnabled ? "#fdba74" : "#e5e7eb"}`,
                    background: refEnabled ? "#fff7ed" : "#f9fafb",
                    marginBottom: 20,
                    transition: "all 0.2s ease",
                  }}
                >
                  <div>
                    <p style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 700, color: "#111827" }}>
                      Enable Product Referral for this Product
                    </p>
                    <p style={{ margin: 0, fontSize: 12.5, color: "#6b7280", lineHeight: 1.5 }}>
                      {refEnabled
                        ? "Customers can share a referral link for this product. Friends who buy through that link receive the buyer discount and the referrer earns points."
                        : "Product referral is currently OFF. This product will not show Refer & Earn on the store and will not apply product referral discounts or rewards."}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={refEnabled}
                    disabled={togglingReferral}
                    onClick={handleToggleProductReferral}
                    style={{
                      width: 52,
                      height: 28,
                      borderRadius: 14,
                      border: "none",
                      background: refEnabled ? "#f97316" : "#d1d5db",
                      position: "relative",
                      cursor: togglingReferral ? "not-allowed" : "pointer",
                      transition: "background 0.2s ease",
                      flexShrink: 0,
                      opacity: togglingReferral ? 0.7 : 1,
                    }}
                    title={refEnabled ? "Turn OFF product referral" : "Turn ON product referral"}
                  >
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        background: "#fff",
                        position: "absolute",
                        top: 3,
                        left: refEnabled ? 27 : 3,
                        transition: "left 0.2s ease",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                      }}
                    />
                  </button>
                </div>

                {/* Individual Per-Product Referral Settings */}
                <div
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: 12,
                    padding: 20,
                    background: "#fff",
                    opacity: refEnabled ? 1 : 0.65,
                    transition: "opacity 0.2s ease",
                  }}
                >
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
                    {/* Customer Discount */}
                    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 }}>
                      <p style={{ margin: "0 0 4px", fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
                        Buyer Discount (Referred Friend)
                      </p>
                      <p style={{ margin: "0 0 14px", fontSize: 12, color: "#6b7280" }}>
                        Discount given to customers who purchase via a referral link.
                      </p>
                      <div style={{ marginBottom: 12 }}>
                        <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                          Discount Type
                        </label>
                        <select
                          value={refCustDiscountType}
                          onChange={(e) => setRefCustDiscountType(e.target.value)}
                          style={{
                            width: "100%",
                            borderRadius: 8,
                            border: "1px solid #d1d5db",
                            padding: "9px 12px",
                            fontSize: 13,
                            background: "#fff",
                            color: "#111827",
                            outline: "none",
                            fontFamily: "inherit",
                          }}
                        >
                          <option value="Percentage (%)">Percentage (%)</option>
                          <option value="Fixed Amount (AED)">Fixed Amount (AED)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                          Discount Value {isCustPct ? "(%)" : "(AED)"}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={isCustPct ? "100" : undefined}
                          step="any"
                          value={refCustDiscountValue}
                          onChange={(e) => setRefCustDiscountValue(e.target.value)}
                          placeholder={isCustPct ? "e.g. 5" : "e.g. 20"}
                          style={{
                            width: "100%",
                            borderRadius: 8,
                            border: "1px solid #d1d5db",
                            padding: "9px 12px",
                            fontSize: 13,
                            background: "#fff",
                            color: "#111827",
                            outline: "none",
                            fontFamily: "inherit",
                          }}
                        />
                      </div>
                    </div>

                    {/* Referrer Reward */}
                    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 }}>
                      <p style={{ margin: "0 0 4px", fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
                        Referrer Reward (Link Sharer)
                      </p>
                      <p style={{ margin: "0 0 14px", fontSize: 12, color: "#6b7280" }}>
                        Reward points credited to the referrer when the referred order is paid/delivered.
                      </p>
                      <div style={{ marginBottom: 12 }}>
                        <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                          Reward Type
                        </label>
                        <select
                          value={refRewardType}
                          onChange={(e) => setRefRewardType(e.target.value)}
                          style={{
                            width: "100%",
                            borderRadius: 8,
                            border: "1px solid #d1d5db",
                            padding: "9px 12px",
                            fontSize: 13,
                            background: "#fff",
                            color: "#111827",
                            outline: "none",
                            fontFamily: "inherit",
                          }}
                        >
                          <option value="Percentage (%)">Percentage (%) of Price</option>
                          <option value="Fixed Amount (AED)">Fixed Amount (AED)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                          Reward Value {isRewPct ? "(%)" : "(AED)"}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={isRewPct ? "100" : undefined}
                          step="any"
                          value={refRewardValue}
                          onChange={(e) => setRefRewardValue(e.target.value)}
                          placeholder={isRewPct ? "e.g. 10" : "e.g. 25"}
                          style={{
                            width: "100%",
                            borderRadius: 8,
                            border: "1px solid #d1d5db",
                            padding: "9px 12px",
                            fontSize: 13,
                            background: "#fff",
                            color: "#111827",
                            outline: "none",
                            fontFamily: "inherit",
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Live Preview */}
                  <div
                    style={{
                      marginTop: 16,
                      padding: "12px 16px",
                      borderRadius: 10,
                      background: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      fontSize: 12.5,
                      color: "#1e40af",
                      lineHeight: 1.6,
                    }}
                  >
                    <strong>Preview (Product Price: AED {samplePrice.toFixed(2)}):</strong>{" "}
                    Referred buyer gets <strong>AED {previewBuyerDiscount.toFixed(2)}</strong> off{" "}
                    {isCustPct ? `(${custValNum}%)` : "(Fixed)"} · Referrer earns{" "}
                    <strong>AED {previewReferrerReward.toFixed(2)}</strong> in wallet points{" "}
                    {isRewPct ? `(${rewValNum}%)` : "(Fixed per unit)"}.
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
                    <button
                      type="button"
                      onClick={handleSaveProductReferral}
                      disabled={savingReferral}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "9px 20px",
                        borderRadius: 8,
                        border: "none",
                        background: "#f97316",
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: savingReferral ? "not-allowed" : "pointer",
                        opacity: savingReferral ? 0.7 : 1,
                        fontFamily: "inherit",
                      }}
                    >
                      {savingReferral ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      {savingReferral ? "Saving..." : "Save Referral Settings"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
          {activeTab === "analytics" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0 }}>Product Performance Analytics</h3>
                  <p style={{ fontSize: 12, color: "#9ca3af", margin: "4px 0 0" }}>Real-time sales revenue, inventory status, and order performance for this product</p>
                </div>
              </div>

              {/* KPI Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginBottom: 24 }}>
                <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: "18px 20px" }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#6b7280", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: "0.03em" }}>Total Sales Revenue</p>
                  <p style={{ fontSize: 24, fontWeight: 800, color: "#10b981", margin: "0 0 4px" }}>
                    AED {(product.analytics?.totalRevenue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p style={{ fontSize: 11, color: "#9ca3af", margin: 0 }}>
                    {product.analytics?.totalUnitsSold ?? 0} units sold in {product.analytics?.totalOrdersCount ?? 0} orders
                  </p>
                </div>

                <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: "18px 20px" }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#6b7280", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: "0.03em" }}>Available Stock Units</p>
                  <p style={{ fontSize: 24, fontWeight: 800, color: (product.stock || 0) <= 10 ? "#ef4444" : "#f97316", margin: "0 0 4px" }}>
                    {product.stock || 0}
                  </p>
                  <p style={{ fontSize: 11, color: "#9ca3af", margin: 0 }}>
                    Across {(product.variants || []).length} active variant{(product.variants || []).length === 1 ? "" : "s"}
                  </p>
                </div>

                <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: "18px 20px" }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#6b7280", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: "0.03em" }}>Customer Rating</p>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6, margin: "0 0 4px" }}>
                    {(product.analytics?.totalReviews > 0 || product.reviewsCount > 0) ? (
                      <>
                        <span style={{ fontSize: 24, fontWeight: 800, color: "#f59e0b" }}>
                          ★ {product.analytics?.averageRating || product.rating || "5.0"}
                        </span>
                        <span style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}>
                          ({product.analytics?.totalReviews || product.reviewsCount} review{(product.analytics?.totalReviews || product.reviewsCount) === 1 ? "" : "s"})
                        </span>
                      </>
                    ) : (
                      <span style={{ fontSize: 18, fontWeight: 600, color: "#9ca3af" }}>No reviews yet</span>
                    )}
                  </div>
                  <p style={{ fontSize: 11, color: "#9ca3af", margin: 0 }}>
                    {(product.analytics?.totalReviews > 0 || product.reviewsCount > 0) ? "Based on verified customer reviews" : "Waiting for first customer review"}
                  </p>
                </div>
              </div>

              {/* Sales Report Bar Chart Container */}
              <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "20px 22px", marginBottom: 24 }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: "#111827", margin: 0 }}>Monthly Sales Report</h4>
                    <p style={{ fontSize: 12, color: "#9ca3af", margin: "2px 0 0" }}>Historical performance over the last 6 months</p>
                  </div>
                  {/* Metric Toggle */}
                  <div style={{ display: "flex", background: "#f3f4f6", borderRadius: 8, padding: 3 }}>
                    <button
                      type="button"
                      onClick={() => setAnalyticsMetric("sales")}
                      style={{
                        padding: "5px 12px",
                        fontSize: 12,
                        fontWeight: 600,
                        border: "none",
                        borderRadius: 6,
                        cursor: "pointer",
                        background: analyticsMetric === "sales" ? "#fff" : "transparent",
                        color: analyticsMetric === "sales" ? "#f97316" : "#6b7280",
                        boxShadow: analyticsMetric === "sales" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                        transition: "all 0.15s ease",
                      }}
                    >
                      Units Sold
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyticsMetric("revenue")}
                      style={{
                        padding: "5px 12px",
                        fontSize: 12,
                        fontWeight: 600,
                        border: "none",
                        borderRadius: 6,
                        cursor: "pointer",
                        background: analyticsMetric === "revenue" ? "#fff" : "transparent",
                        color: analyticsMetric === "revenue" ? "#f97316" : "#6b7280",
                        boxShadow: analyticsMetric === "revenue" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                        transition: "all 0.15s ease",
                      }}
                    >
                      Revenue (AED)
                    </button>
                  </div>
                </div>

                <div style={{ height: 260, width: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={product.analytics?.salesReport || []}
                      margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6b7280" }} axisLine={{ stroke: "#e5e7eb" }} />
                      <YAxis
                        tick={{ fontSize: 12, fill: "#6b7280" }}
                        axisLine={{ stroke: "#e5e7eb" }}
                        allowDecimals={false}
                        tickFormatter={(v) => analyticsMetric === "revenue" ? `AED ${v}` : `${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#1f2937",
                          borderRadius: 8,
                          border: "none",
                          color: "#fff",
                          fontSize: 12,
                          boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
                        }}
                        itemStyle={{ color: "#fdba74" }}
                        formatter={(val) => [
                          analyticsMetric === "revenue" ? `AED ${Number(val).toLocaleString()}` : `${val} units`,
                          analyticsMetric === "revenue" ? "Revenue" : "Sales Volume",
                        ]}
                      />
                      <Bar
                        dataKey={analyticsMetric}
                        fill="#f97316"
                        radius={[6, 6, 0, 0]}
                        barSize={38}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Recent Orders Breakdown */}
              <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e7eb", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: "#111827", margin: 0 }}>Recent Orders for this Product</h4>
                    <p style={{ fontSize: 12, color: "#9ca3af", margin: "2px 0 0" }}>Last customer transactions containing this item</p>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#6b7280" }}>
                    Total Orders: {product.analytics?.totalOrdersCount ?? (product.analytics?.recentOrders?.length || 0)}
                  </span>
                </div>

                {(!product.analytics?.recentOrders || product.analytics.recentOrders.length === 0) ? (
                  <div style={{ textAlign: "center", padding: "36px 20px", color: "#9ca3af", fontSize: 13, background: "#f9fafb" }}>
                    No customer orders have been placed for this product yet.
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                      <thead>
                        <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb" }}>
                          <th style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#6b7280", letterSpacing: "0.04em" }}>ORDER #</th>
                          <th style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#6b7280", letterSpacing: "0.04em" }}>CUSTOMER</th>
                          <th style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#6b7280", letterSpacing: "0.04em" }}>DATE</th>
                          <th style={{ padding: "10px 16px", textAlign: "center", fontSize: 11, fontWeight: 700, color: "#6b7280", letterSpacing: "0.04em" }}>QTY</th>
                          <th style={{ padding: "10px 16px", textAlign: "right", fontSize: 11, fontWeight: 700, color: "#6b7280", letterSpacing: "0.04em" }}>AMOUNT</th>
                          <th style={{ padding: "10px 16px", textAlign: "center", fontSize: 11, fontWeight: 700, color: "#6b7280", letterSpacing: "0.04em" }}>STATUS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {product.analytics.recentOrders.map((ord, idx) => (
                          <tr key={ord.orderId || idx} style={{ borderBottom: "1px solid #f3f4f6" }}>
                            <td style={{ padding: "12px 16px", fontWeight: 600, color: "#f97316", fontFamily: "monospace" }}>
                              {ord.orderNumber}
                            </td>
                            <td style={{ padding: "12px 16px", color: "#111827" }}>
                              <div style={{ fontWeight: 600 }}>{ord.customerName}</div>
                              {ord.customerEmail && <div style={{ fontSize: 11, color: "#9ca3af" }}>{ord.customerEmail}</div>}
                            </td>
                            <td style={{ padding: "12px 16px", color: "#6b7280", whiteSpace: "nowrap" }}>
                              {new Date(ord.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            </td>
                            <td style={{ padding: "12px 16px", textAlign: "center", fontWeight: 600, color: "#111827" }}>
                              {ord.quantity}
                            </td>
                            <td style={{ padding: "12px 16px", textAlign: "right", fontWeight: 700, color: "#10b981" }}>
                              AED {Number(ord.revenue).toFixed(2)}
                            </td>
                            <td style={{ padding: "12px 16px", textAlign: "center" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "3px 10px",
                                  borderRadius: 9999,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  textTransform: "capitalize",
                                  background:
                                    ord.status === "delivered" ? "#dcfce7" :
                                      ord.status === "shipped" ? "#e0f2fe" :
                                        ord.status === "cancelled" ? "#fee2e2" : "#fef3c7",
                                  color:
                                    ord.status === "delivered" ? "#16a34a" :
                                      ord.status === "shipped" ? "#0284c7" :
                                        ord.status === "cancelled" ? "#dc2626" : "#d97706",
                                }}
                              >
                                {ord.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
          {activeTab === "inventory" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111827", margin: 0 }}>Variants, Stock & Valuation</h3>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12, fontWeight: 700, background: "#eff6ff", color: "#1d4ed8", padding: "4px 10px", borderRadius: 8 }}>
                    Valuation: AED {Number(fetched?.sellingValuation ?? fetched?.valuation?.sellingValuation ?? (fetched?.variants || []).reduce((s, v) => s + (Number(v.currentStock || 0) * Number(v.sellingPrice || 0)), 0)).toFixed(2)}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, background: "#f0fdf4", color: "#15803d", padding: "4px 10px", borderRadius: 8 }}>
                    Paid: AED {Number(fetched?.paidAmount ?? product?.paidAmount ?? 0).toFixed(2)}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, background: "#fff7ed", color: "#c2410c", padding: "4px 10px", borderRadius: 8 }}>
                    Pending: AED {Number(fetched?.pendingAmount ?? product?.pendingAmount ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>
              {(fetched?.variants ?? []).length === 0 ? (
                <div style={{ textAlign: "center", padding: "32px 0", color: "#9ca3af", fontSize: 13 }}>No variants found.</div>
              ) : (
                <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr style={{ background: "#f3f4f6" }}>{["SKU", "ATTRIBUTES", "VENDOR PURCHASE PRICE", "ORIGINAL PRICE", "SELLING PRICE", "STOCK", "SUBTOTAL", "STATUS"].map(h => <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#9ca3af", letterSpacing: "0.05em" }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {(fetched?.variants ?? []).map((v, i) => {
                        const vHasDisc = v.compareAtPrice && Number(v.compareAtPrice) > Number(v.sellingPrice || 0);
                        const vPct = vHasDisc ? Math.round(((Number(v.compareAtPrice) - Number(v.sellingPrice)) / Number(v.compareAtPrice)) * 100) : 0;
                        const vSubtotal = (Number(v.currentStock || 0) * Number(v.sellingPrice || 0));
                        const vVendorCost =
                          v.currentVendorPrice != null && v.currentVendorPrice !== ""
                            ? Number(v.currentVendorPrice)
                            : (fetched?.purchasePrice != null ? Number(fetched.purchasePrice) : null);
                        return (
                          <tr key={v._id || i} style={{ borderBottom: i < (fetched?.variants?.length - 1) ? "1px solid #f3f4f6" : "none" }}>
                            <td style={{ padding: "12px 16px", fontFamily: "monospace", fontSize: 11, color: "#64748b" }}>{v.sku}</td>
                            <td style={{ padding: "12px 16px", fontSize: 12, color: "#374151" }}>{v.attributes?.map(a => `${a.name}: ${a.value}`).join(", ") || "—"}</td>
                            <td style={{ padding: "12px 16px", fontSize: 12, fontWeight: 700, color: "#c2410c" }}>
                              {vVendorCost != null ? `AED ${vVendorCost.toFixed(2)}` : "—"}
                            </td>
                            <td style={{ padding: "12px 16px", fontSize: 12, color: vHasDisc ? "#9ca3af" : "#6b7280", textDecoration: vHasDisc ? "line-through" : "none" }}>
                              {v.compareAtPrice ? `AED ${Number(v.compareAtPrice).toFixed(2)}` : "—"}
                            </td>
                            <td style={{ padding: "12px 16px", fontWeight: 700, color: "#111827" }}>
                              <span>AED {Number(v.sellingPrice || 0).toFixed(2)}</span>
                              {vHasDisc && (
                                <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: "#15803d" }}>↓{vPct}%</span>
                              )}
                            </td>
                            <td style={{ padding: "12px 16px", fontWeight: 700, color: v.currentStock === 0 ? "#ef4444" : v.currentStock < 10 ? "#f97316" : "#10b981" }}>{v.currentStock ?? 0}</td>
                            <td style={{ padding: "12px 16px", fontWeight: 700, color: "#15803d" }}>AED {vSubtotal.toFixed(2)}</td>
                            <td style={{ padding: "12px 16px" }}><span style={{ background: v.isActive ? "#d1fae5" : "#fee2e2", color: v.isActive ? "#065f46" : "#991b1b", fontSize: 11, fontWeight: 600, padding: "2px 10px", borderRadius: 9999 }}>{v.isActive ? "Active" : "Inactive"}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {activeTab === "reviews" && (
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111827", margin: "0 0 16px" }}>Customer Reviews & Ratings</h3>
              <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 20, background: "#fff" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                  <div style={{ fontSize: 28, fontWeight: 800, color: "#111827" }}>N/A</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 2, color: "#f59e0b" }}>
                    <Star size={18} fill="#f59e0b" />
                    <Star size={18} fill="#f59e0b" />
                    <Star size={18} fill="#f59e0b" />
                    <Star size={18} fill="#f59e0b" />
                    <Star size={18} fill="#f59e0b" />
                  </div>
                  <span style={{ fontSize: 13, color: "#6b7280" }}>(Verified Customer Feedback)</span>
                </div>
                <div style={{ borderTop: "1px solid #f3f4f6", paddingTop: 16, display: "flex", flexDirection: "column", gap: 14 }}>
                  {[].map((rev, idx) => (
                    <div key={idx} style={{ background: "#f9fafb", borderRadius: 8, padding: 14, border: "1px solid #f3f4f6" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{rev.user}</span>
                        <span style={{ fontSize: 12, color: "#9ca3af" }}>{rev.date}</span>
                      </div>
                      <div style={{ display: "flex", gap: 2, color: "#f59e0b", marginBottom: 6 }}>
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} size={13} fill="#f59e0b" />
                        ))}
                      </div>
                      <p style={{ margin: 0, fontSize: 13, color: "#4b5563" }}>{rev.comment}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
//  Variant Combination Helpers
// ─────────────────────────────────────────────────
const buildCombinationKey = (attrs) => {
  if (!Array.isArray(attrs) || attrs.length === 0) return "";
  return [...attrs]
    .map((a) => ({
      name: String(a?.name || "").trim().toLowerCase(),
      value: String(a?.value || "").trim().toLowerCase(),
    }))
    .filter((a) => a.name && a.value)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => `${a.name}:${a.value}`)
    .join("|");
};

const buildVariantIdSignature = (attrs) => {
  if (!Array.isArray(attrs) || attrs.length === 0) return "";
  if (!attrs.every((a) => a && a._attrId && a._valId)) return "";
  return attrs
    .map((a) => `${a._attrId}:${a._valId}`)
    .sort()
    .join("|");
};

const linkVariantsToAttributeIds = (variants, attributes) => {
  if (!Array.isArray(variants) || variants.length === 0) return [];
  const attrsList = Array.isArray(attributes) ? attributes : [];
  return variants.map((v) => {
    const rawAttrs = Array.isArray(v.attributes) ? v.attributes : [];
    const linkedAttrs = rawAttrs.map((a) => {
      const aName = String(a?.name || "").trim().toLowerCase();
      const aVal = String(a?.value || "").trim().toLowerCase();
      const matchedAttr = attrsList.find(
        (attr) =>
          (a?._attrId && attr.id === a._attrId) ||
          (attr.name && aName && String(attr.name).trim().toLowerCase() === aName)
      );
      const matchedVal = matchedAttr
        ? (matchedAttr.values || []).find((val) => {
            const valId = typeof val === "object" ? val.id : "";
            const valText = typeof val === "object" ? String(val.value || val.label || "") : String(val || "");
            return (
              (a?._valId && valId && valId === a._valId) ||
              (valText && aVal && valText.trim().toLowerCase() === aVal)
            );
          })
        : null;
      return {
        ...a,
        _attrId: matchedAttr?.id || a?._attrId || "",
        _valId: (typeof matchedVal === "object" ? matchedVal?.id : "") || a?._valId || "",
      };
    });
    return {
      ...v,
      attributes: linkedAttrs,
      combinationKey: buildCombinationKey(linkedAttrs) || v.combinationKey || "",
    };
  });
};

const cartesianHelper = (lists) => {
  if (!lists || lists.length === 0) return [];
  return lists.reduce((acc, list) => {
    const res = [];
    acc.forEach((c) => {
      list.forEach((item) => res.push([...c, item]));
    });
    return res;
  }, [[]]);
};

// ─────────────────────────────────────────────────
//  Add / Edit Product Modal
// ─────────────────────────────────────────────────
function ProductFormModal({ product, onClose, onSuccess, initialInventoryId }) {
  const isEdit = !!product;
  const navigate = useNavigate();
  const { createProduct, updateProduct, loading, error } = useProductMutations({ onSuccess });

  const getInitialCategory = () => {
    if (!product?.category) return "";
    if (typeof product.category === "string" && product.category !== "—") return product.category;
    return product.category?.name || "";
  };

  const getInitialSubCategory = () => {
    return product?.subCategory || product?.subcategory || "";
  };

  const initialSellingPrice =
    product?.variants?.[0]?.sellingPrice ??
    product?.price ??
    null;
  const initialCompareAt =
    product?.variants?.[0]?.compareAtPrice ??
    product?.originalPrice ??
    null;
  const hasInitialDiscount =
    initialCompareAt != null &&
    initialSellingPrice != null &&
    Number(initialCompareAt) > Number(initialSellingPrice);

  const [form, setForm] = useState({
    title: product?.name ?? product?.title ?? "",
    brand: product?.brand || (product?.vendor && product.vendor !== "—" ? product.vendor : "") || "",
    category: getInitialCategory(),
    subCategory: getInitialSubCategory(),
    warehouse: product?.warehouse || product?.variants?.[0]?.warehouse || "",
    description: product?.description ?? "",
    originalPrice: hasInitialDiscount
      ? String(initialCompareAt)
      : (initialSellingPrice != null ? String(initialSellingPrice) : ""),
    discountedPrice: hasInitialDiscount ? String(initialSellingPrice) : "",
    price: initialSellingPrice != null ? String(initialSellingPrice) : "",
    stock: product?.stock?.toString() ?? "",
    paidAmount: product?.paidAmount?.toString() ?? "",
    deliveryCharge: product?.deliveryCharge?.toString() ?? "",
    weight: product?.weight != null ? String(product.weight) : "",
    weightUnit: product?.weightUnit || "kg",
    dimLength: product?.dimensions?.length != null ? String(product.dimensions.length) : "",
    dimWidth: product?.dimensions?.width != null ? String(product.dimensions.width) : "",
    dimHeight: product?.dimensions?.height != null ? String(product.dimensions.height) : "",
    dimUnit: product?.dimensions?.unit || "cm",
    fragile: Boolean(product?.fragile),
    packageSize: product?.packageSize || "",
    status: !product ? "Approved" : product?.status === "approved" ? "Approved" : product?.status === "pending" ? "Pending" : "Out of Stock",
  });
  const [images, setImages] = useState(() => {
    const raw = product?.images || (product?.image ? [product.image] : []);
    return (Array.isArray(raw) ? raw : [raw]).filter(img => img && typeof img === "string" && !img.includes("placehold.co"));
  });
  const [randomImageSelection, setRandomImageSelection] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [specifications, setSpecifications] = useState(
    Array.isArray(product?.specifications) && product.specifications.length > 0
      ? product.specifications.map(s => ({ key: s.key || "", value: s.value || "" }))
      : [{ key: "", value: "" }]
  );
  const [faqs, setFaqs] = useState(
    Array.isArray(product?.faqs) && product.faqs.length > 0
      ? product.faqs.map(f => ({ question: f.question || "", answer: f.answer || "" }))
      : [{ question: "", answer: "" }]
  );
  const [categoriesData, setCategoriesData] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [vendorLoading, setVendorLoading] = useState(true);
  const [warehouseOptions, setWarehouseOptions] = useState([]);

  // Dynamic Product Attributes & Variants (Flipkart / Universal E-Commerce Architecture)
  const getInitialAttributes = () => {
    if (Array.isArray(product?.attributes) && product.attributes.length > 0) {
      return product.attributes.map((a, aIdx) => {
        const rawVals = Array.isArray(a.values) ? a.values : (a.rawValues || []);
        const normVals = rawVals.map((v, vIdx) => {
          if (typeof v === "object" && v !== null) {
            const valStr = String(v.value || v.label || "").trim();
            return {
              id: v.id || `val-${aIdx}-${vIdx}`,
              value: valStr,
              label: valStr,
              image: v.image || "",
              colorCode: v.colorCode || COLOR_HEX_MAP[valStr.toLowerCase()] || "",
              secondaryColorCode: v.secondaryColorCode || "",
              isActive: v.isActive !== false,
              displayOrder: Number(v.displayOrder ?? vIdx),
            };
          }
          const valStr = String(v).trim();
          return {
            id: `val-${aIdx}-${vIdx}`,
            value: valStr,
            label: valStr,
            image: "",
            colorCode: COLOR_HEX_MAP[valStr.toLowerCase()] || "",
            secondaryColorCode: "",
            isActive: true,
            displayOrder: vIdx,
          };
        }).filter(v => v.value);

        const lowerName = (a.name || "").toLowerCase();
        const hasImg = normVals.some(v => v.image);
        const hasColor = normVals.some(v => v.colorCode) || ["color", "colour", "shade"].includes(lowerName);
        const fallbackDisplay = hasImg ? "image-swatch" : hasColor ? "color-swatch" : "button";

        return {
          id: a.id || `attr-${aIdx}`,
          name: a.name || "",
          label: a.label || a.name || "",
          displayType: a.displayType || fallbackDisplay,
          displayOrder: Number(a.displayOrder ?? aIdx),
          required: a.required !== false,
          controlsGallery: a.controlsGallery !== false,
          isFilterable: a.isFilterable !== false,
          isVariant: a.isVariant !== false,
          values: normVals,
        };
      });
    }

    if (Array.isArray(product?.variants) && product.variants.length > 0) {
      const attrMap = {};
      product.variants.forEach(v => {
        (v.attributes || []).forEach(a => {
          if (a?.name && a?.value) {
            if (!attrMap[a.name]) attrMap[a.name] = new Map();
            if (!attrMap[a.name].has(a.value)) {
              attrMap[a.name].set(a.value, {
                value: a.value,
                label: a.value,
                image: v.image || (Array.isArray(v.images) ? v.images[0] : "") || "",
              });
            }
          }
        });
      });
      const inferred = Object.keys(attrMap).map((name, aIdx) => {
        const isColor = ["color", "colour", "shade"].includes(name.toLowerCase());
        const values = Array.from(attrMap[name].values()).map((item, vIdx) => ({
          id: `val-${aIdx}-${vIdx}`,
          value: item.value,
          label: item.label,
          image: item.image,
          colorCode: isColor ? COLOR_HEX_MAP[item.value.toLowerCase()] || "#9ca3af" : "",
          secondaryColorCode: "",
          isActive: true,
          displayOrder: vIdx,
        }));
        return {
          id: `attr-${aIdx}`,
          name,
          label: name,
          displayType: isColor ? "color-swatch" : "button",
          displayOrder: aIdx,
          required: true,
          controlsGallery: isColor,
          isFilterable: true,
          isVariant: true,
          values,
        };
      });
      if (inferred.length > 0) return inferred;
    }
    return [];
  };

  const getInitialVariants = (attrsForLinking = []) => {
    if (Array.isArray(product?.variants) && product.variants.length > 0) {
      const hasAnyAttrs = product.variants.some(v => v.attributes && v.attributes.length > 0);
      if (hasAnyAttrs) {
        const mapped = product.variants.map((v, idx) => {
          const vSell = v.sellingPrice != null ? Number(v.sellingPrice) : (form.price ? Number(form.price) : 0);
          const vComp = v.compareAtPrice != null && v.compareAtPrice !== "" ? Number(v.compareAtPrice) : null;
          const vHasDisc = vComp != null && vComp > vSell && vSell > 0;
          const vVendorCost =
            v.currentVendorPrice != null && v.currentVendorPrice !== ""
              ? String(v.currentVendorPrice)
              : (product?.purchasePrice != null ? String(product.purchasePrice) : "");
          return {
            _id: v._id,
            sku: v.sku || `SKU-VAR-${idx + 1}`,
            attributes: Array.isArray(v.attributes) ? v.attributes : [],
            combinationKey: v.combinationKey || buildCombinationKey(v.attributes),
            currentVendorPrice: vVendorCost,
            originalPrice: vHasDisc ? String(vComp) : (vSell ? String(vSell) : ""),
            discountedPrice: vHasDisc ? String(vSell) : "",
            sellingPrice: String(vSell),
            compareAtPrice: vHasDisc ? String(vComp) : "",
            currentStock: v.currentStock != null ? String(v.currentStock) : (form.stock || "10"),
            image: v.image || (Array.isArray(v.images) ? v.images[0] : "") || "",
            images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []),
            warehouse: v.warehouse || "",
            isActive: v.isActive !== false,
          };
        });
        return linkVariantsToAttributeIds(mapped, attrsForLinking);
      }
    }
    return [];
  };

  const [productAttributes, setProductAttributes] = useState(() => getInitialAttributes());
  const [productVariants, setProductVariants] = useState(() => getInitialVariants(getInitialAttributes()));
  const variantPricingRef = useRef(null);
  const [suggestedCategoryAttrs, setSuggestedCategoryAttrs] = useState([]);
  const [variantSearch, setVariantSearch] = useState("");
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkVendorPrice, setBulkVendorPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [bulkCompareAt, setBulkCompareAt] = useState("");
  const [bulkDiscountPct, setBulkDiscountPct] = useState("");
  const [newAttrValueInput, setNewAttrValueInput] = useState({});
  const [selectedColorFilter, setSelectedColorFilter] = useState("all");

  // Interactive Live Preview State for Storefront Preview
  const [previewSelectedAttrs, setPreviewSelectedAttrs] = useState({});

  // Auto-fetch suggested attributes for category
  useEffect(() => {
    if (!form.category) {
      setSuggestedCategoryAttrs([]);
      return;
    }
    const catObj = categoriesData.find(
      c => c.name?.toLowerCase() === form.category?.toLowerCase() || c._id === form.category
    );
    const catIdOrName = catObj?._id || form.category;
    categoriesAPI.getAttributes(catIdOrName)
      .then(res => {
        const raw = Array.isArray(res) ? res : (res?.data || []);
        setSuggestedCategoryAttrs(raw);
      })
      .catch(() => { });
  }, [form.category, categoriesData]);

  const addAttribute = (initialName = "", initialValues = [], displayType = "button") => {
    setProductAttributes(prev => {
      const idx = prev.length;
      const lower = initialName.toLowerCase();
      const resolvedDisplay = displayType || (["color", "colour", "shade"].includes(lower) ? "color-swatch" : "button");
      const normValues = (Array.isArray(initialValues) ? initialValues : []).map((v, vIdx) => {
        const valStr = typeof v === "object" ? String(v.value || v.label || "") : String(v);
        return {
          id: `val-${idx}-${vIdx}`,
          value: valStr,
          label: valStr,
          image: typeof v === "object" ? v.image || "" : "",
          colorCode: typeof v === "object" ? v.colorCode || COLOR_HEX_MAP[valStr.toLowerCase()] || "" : COLOR_HEX_MAP[valStr.toLowerCase()] || "",
          secondaryColorCode: "",
          isActive: true,
          displayOrder: vIdx,
        };
      }).filter(v => v.value);

      return [
        ...prev,
        {
          id: `attr-${Date.now()}-${idx}`,
          name: initialName,
          label: initialName,
          displayType: resolvedDisplay,
          displayOrder: idx,
          required: true,
          controlsGallery: ["color", "colour", "shade"].includes(lower),
          isFilterable: true,
          isVariant: true,
          values: normValues,
        }
      ];
    });
  };

  const removeAttribute = (attrIndex) => {
    setProductAttributes(prev => prev.filter((_, i) => i !== attrIndex));
  };

  const moveAttribute = (attrIndex, direction) => {
    setProductAttributes(prev => {
      const targetIndex = attrIndex + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(attrIndex, 1);
      copy.splice(targetIndex, 0, moved);
      return copy.map((a, i) => ({ ...a, displayOrder: i }));
    });
  };

  const handleAttributeFieldChange = (attrIndex, field, value) => {
    const targetAttr = productAttributes[attrIndex];
    const attrId = targetAttr?.id || "";
    const oldAttrName = String(targetAttr?.name || "").trim();

    setProductAttributes(prev => {
      const updated = [...prev];
      const prevAttr = updated[attrIndex];
      updated[attrIndex] = { ...prevAttr, [field]: value };
      if (field === "name" && (!prevAttr.label || prevAttr.label === prevAttr.name)) {
        updated[attrIndex].label = value;
      }
      return updated;
    });

    if (field === "name" && targetAttr) {
      setProductVariants(prevVars =>
        prevVars.map(v => {
          if (!Array.isArray(v.attributes) || v.attributes.length === 0) return v;
          let changed = false;
          const nextAttrs = v.attributes.map(a => {
            const matchById = attrId && a._attrId === attrId;
            const matchByName =
              !a._attrId &&
              oldAttrName &&
              String(a.name || "").trim().toLowerCase() === oldAttrName.toLowerCase();
            if (matchById || matchByName) {
              changed = true;
              return { ...a, name: value, _attrId: attrId || a._attrId || "" };
            }
            return a;
          });
          if (!changed) return v;
          return {
            ...v,
            attributes: nextAttrs,
            combinationKey: buildCombinationKey(nextAttrs),
          };
        })
      );

      if (oldAttrName && oldAttrName !== value) {
        setPreviewSelectedAttrs(prev => {
          if (!(oldAttrName in prev)) return prev;
          const next = { ...prev };
          next[value] = next[oldAttrName];
          delete next[oldAttrName];
          return next;
        });
      }
    }
  };

  const addAttributeValue = (attrIndex, val, colorCode = "", image = "") => {
    const clean = String(val || "").trim();
    if (!clean) return;
    setProductAttributes(prev => {
      const updated = [...prev];
      const curVals = updated[attrIndex].values || [];
      if (!curVals.some(v => v.value.toLowerCase() === clean.toLowerCase())) {
        const newVIdx = curVals.length;
        const autoHex = colorCode || COLOR_HEX_MAP[clean.toLowerCase()] || "";
        updated[attrIndex] = {
          ...updated[attrIndex],
          values: [
            ...curVals,
            {
              id: `val-${attrIndex}-${newVIdx}-${Date.now()}`,
              value: clean,
              label: clean,
              image: image || "",
              colorCode: autoHex,
              secondaryColorCode: "",
              isActive: true,
              displayOrder: newVIdx,
            }
          ],
        };
      }
      return updated;
    });
    setNewAttrValueInput(prev => ({ ...prev, [attrIndex]: "" }));
  };

  const handleValueFieldChange = (attrIndex, valIndex, field, value) => {
    const targetAttr = productAttributes[attrIndex];
    const existingVal = targetAttr?.values?.[valIndex] || {};
    const attrId = targetAttr?.id || "";
    const valId = typeof existingVal === "object" ? existingVal.id || "" : "";
    const attrName = String(targetAttr?.name || "").trim();
    const oldStr = String(typeof existingVal === "object" ? existingVal.value || "" : existingVal || "").trim();

    setProductAttributes(prev => {
      const updated = [...prev];
      const curAttr = updated[attrIndex];
      if (!curAttr) return prev;
      const curVals = [...(curAttr.values || [])];
      const curValObj = typeof curVals[valIndex] === "object" && curVals[valIndex] !== null
        ? curVals[valIndex]
        : { id: `val-${attrIndex}-${valIndex}`, value: String(curVals[valIndex] || ""), label: String(curVals[valIndex] || "") };
      const nextVal = { ...curValObj, [field]: value };

      if (field === "value") {
        const prevStr = String(curValObj.value || "").trim();
        const newStr = String(value || "").trim();
        nextVal.label = value;

        const oldAutoHex = COLOR_HEX_MAP[prevStr.toLowerCase()] || "";
        const newAutoHex = COLOR_HEX_MAP[newStr.toLowerCase()] || "";
        if (newAutoHex && (!curValObj.colorCode || curValObj.colorCode.toLowerCase() === oldAutoHex.toLowerCase())) {
          nextVal.colorCode = newAutoHex;
        }
      }

      curVals[valIndex] = nextVal;
      updated[attrIndex] = { ...curAttr, values: curVals };
      return updated;
    });

    if (field === "value" && targetAttr) {
      // Automatically propagate the renamed configured value to all matching variant combinations
      setProductVariants(prevVars =>
        prevVars.map(v => {
          if (!Array.isArray(v.attributes) || v.attributes.length === 0) return v;
          let changed = false;
          const nextAttrs = v.attributes.map(a => {
            const matchById = attrId && valId && a._attrId === attrId && a._valId === valId;
            const matchByNameAndVal =
              !a._valId &&
              attrName &&
              String(a.name || "").trim().toLowerCase() === attrName.toLowerCase() &&
              oldStr &&
              String(a.value || "").trim().toLowerCase() === oldStr.toLowerCase();
            if (matchById || matchByNameAndVal) {
              changed = true;
              return {
                ...a,
                value,
                _attrId: attrId || a._attrId || "",
                _valId: valId || a._valId || "",
              };
            }
            return a;
          });
          if (!changed) return v;
          return {
            ...v,
            attributes: nextAttrs,
            combinationKey: buildCombinationKey(nextAttrs),
          };
        })
      );

      if (attrName && oldStr) {
        setPreviewSelectedAttrs(prev => {
          const curSel = prev[attrName];
          if (curSel && curSel.toLowerCase() === oldStr.toLowerCase()) {
            return { ...prev, [attrName]: value };
          }
          return prev;
        });

        if (
          ["color", "colour", "shade"].includes(attrName.toLowerCase()) &&
          selectedColorFilter &&
          selectedColorFilter !== "all" &&
          selectedColorFilter.toLowerCase() === oldStr.toLowerCase()
        ) {
          setSelectedColorFilter(value || "all");
        }
      }
    }
  };

  const removeAttributeValue = (attrIndex, valIndex) => {
    const targetAttr = productAttributes[attrIndex];
    const targetVal = targetAttr?.values?.[valIndex];
    const attrId = targetAttr?.id || "";
    const valId = typeof targetVal === "object" ? targetVal?.id || "" : "";
    const attrName = String(targetAttr?.name || "").trim();
    const valStr = String(typeof targetVal === "object" ? targetVal?.value || "" : targetVal || "").trim();

    const matchesTargetVal = (v) =>
      (v.attributes || []).some((a) => {
        if (attrId && valId && a._attrId === attrId && a._valId === valId) return true;
        return (
          attrName &&
          valStr &&
          String(a.name || "").trim().toLowerCase() === attrName.toLowerCase() &&
          String(a.value || "").trim().toLowerCase() === valStr.toLowerCase()
        );
      });

    const stockedAffected = productVariants.filter(
      (v) => v._id && matchesTargetVal(v) && Number(v.currentStock || 0) > 0
    );
    if (stockedAffected.length > 0) {
      const totalUnits = stockedAffected.reduce((sum, v) => sum + Number(v.currentStock || 0), 0);
      toast.error(
        `Cannot remove "${valStr}" because ${stockedAffected.length} variant(s) still hold ${totalUnits} units in stock. Rename the value directly, or set their stock to 0 first.`
      );
      return;
    }

    setProductAttributes(prev => {
      const updated = [...prev];
      updated[attrIndex] = {
        ...updated[attrIndex],
        values: updated[attrIndex].values.filter((_, i) => i !== valIndex),
      };
      return updated;
    });

    // Automatically remove matching 0-stock combinations so combinations stay in sync
    if (attrName && (valId || valStr)) {
      setProductVariants(prevVars => prevVars.filter(v => !matchesTargetVal(v)));
    }
  };

  const handleValueImageUpload = async (attrIndex, valIndex, file) => {
    if (!file) return;
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) {
        handleValueFieldChange(attrIndex, valIndex, "image", res.url);
        toast.success("Image uploaded for variant option!");
      }
    } catch (err) {
      toast.error("Failed to upload image: " + err.message);
    }
  };

  const toggleAttributeIsVariant = (attrIndex) => {
    setProductAttributes(prev => {
      const updated = [...prev];
      updated[attrIndex] = {
        ...updated[attrIndex],
        isVariant: !updated[attrIndex].isVariant,
      };
      return updated;
    });
  };

  // Cartesian Combination Generator
  const generateCombinations = () => {
    const activeAttrs = productAttributes.filter(
      a => a.name.trim() && Array.isArray(a.values) && a.values.length > 0 && a.isVariant !== false
    );
    if (activeAttrs.length === 0) {
      toast.error("Please add at least one attribute with values (e.g. Colour, Size, RAM) to generate variants");
      return;
    }

    const totalCount = activeAttrs.reduce((acc, a) => acc * a.values.length, 1);
    if (totalCount > 150) {
      toast.error(`Total combinations (${totalCount}) exceeds maximum safety limit of 150. Please reduce attribute options.`);
      return;
    }

    const attrLists = activeAttrs.map(a =>
      a.values
        .map(val => ({
          name: a.name.trim(),
          value: typeof val === "object" ? String(val.value || val.label || "").trim() : String(val || "").trim(),
          image: typeof val === "object" ? val.image : "",
          _attrId: a.id || "",
          _valId: typeof val === "object" ? val.id || "" : "",
        }))
        .filter(item => item.value)
    ).filter(list => list.length > 0);

    if (attrLists.length === 0) {
      toast.error("Please enter at least one non-empty value for your variant attributes");
      return;
    }

    const rawCombinations = cartesianHelper(attrLists);

    // Existing variants indexed by BOTH stable (_attrId:_valId) signature and combinationKey
    const existingByIdSig = new Map();
    const existingMap = new Map();
    productVariants.forEach(v => {
      const idSig = buildVariantIdSignature(v.attributes);
      if (idSig) existingByIdSig.set(idSig, v);
      const key = buildCombinationKey(v.attributes) || v.combinationKey;
      if (key) existingMap.set(key, v);
    });

    const baseSkuClean = (selectedInventoryItem?.sku || form.title || "SKU")
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .slice(0, 14) || "PROD";

    const buildAttrSkuToken = (rawVal) => {
      const words = String(rawVal || "")
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      if (words.length === 0) return "";
      if (words.length === 1) return words[0].slice(0, 6);
      return words.map((w) => w.slice(0, 3)).join("").slice(0, 8);
    };

    const usedSkusLower = new Set();
    const claimUniqueSku = (candidate) => {
      const base = String(candidate || `${baseSkuClean}-VAR`).trim();
      let finalSku = base;
      let n = 2;
      while (usedSkusLower.has(finalSku.toLowerCase())) {
        finalSku = `${base}-${n}`;
        n += 1;
      }
      usedSkusLower.add(finalSku.toLowerCase());
      return finalSku;
    };

    // Reserve existing SKUs first so matched existing variants keep their original SKUs intact
    rawCombinations.forEach((combAttrsWithMeta) => {
      const combAttrs = combAttrsWithMeta.map(a => ({
        name: a.name,
        value: a.value,
        _attrId: a._attrId || "",
        _valId: a._valId || "",
      }));
      const idSig = buildVariantIdSignature(combAttrs);
      const key = buildCombinationKey(combAttrs);
      const existing = (idSig && existingByIdSig.get(idSig)) || existingMap.get(key);
      if (existing?.sku && !usedSkusLower.has(existing.sku.trim().toLowerCase())) {
        usedSkusLower.add(existing.sku.trim().toLowerCase());
      }
    });

    const claimedExistingSkus = new Set();
    const generated = rawCombinations.map((combAttrsWithMeta, idx) => {
      const combAttrs = combAttrsWithMeta.map(a => ({
        name: a.name,
        value: a.value,
        _attrId: a._attrId || "",
        _valId: a._valId || "",
      }));
      const idSig = buildVariantIdSignature(combAttrs);
      const key = buildCombinationKey(combAttrs);
      const existing = (idSig && existingByIdSig.get(idSig)) || existingMap.get(key);

      if (existing) {
        let keptSku = String(existing.sku || "").trim();
        if (!keptSku || claimedExistingSkus.has(keptSku.toLowerCase())) {
          const suffix = combAttrs.map(a => buildAttrSkuToken(a.value)).filter(Boolean).join("-");
          keptSku = claimUniqueSku(`${baseSkuClean}-${suffix || idx + 1}`);
        }
        claimedExistingSkus.add(keptSku.toLowerCase());
        return {
          ...existing,
          sku: keptSku,
          attributes: combAttrs,
          combinationKey: key,
        };
      }

      const suffix = combAttrs
        .map(a => buildAttrSkuToken(a.value))
        .filter(Boolean)
        .join("-");

      // Inherit images from value meta or any existing variant with matching color
      const valWithImg = combAttrsWithMeta.find(a => a.image);
      const colorAttr = combAttrs.find(a => ["colour", "color", "shade"].includes(a.name.toLowerCase()));
      let inheritedImages = valWithImg?.image ? [valWithImg.image] : [];
      if (inheritedImages.length === 0 && colorAttr) {
        for (const existingVar of productVariants) {
          const eColor = (existingVar.attributes || []).find(a => ["colour", "color", "shade"].includes(a.name.toLowerCase()));
          if (eColor && eColor.value.toLowerCase() === colorAttr.value.toLowerCase()) {
            const imgs = Array.isArray(existingVar.images) && existingVar.images.length > 0 ? existingVar.images : (existingVar.image ? [existingVar.image] : []);
            if (imgs.length > 0) {
              inheritedImages = imgs;
              break;
            }
          }
        }
      }
      const variantImgs = inheritedImages.length > 0 ? inheritedImages : (images[0] ? [images[0]] : []);

      const origPriceNum = form.originalPrice !== "" ? Number(form.originalPrice) : (form.price !== "" ? Number(form.price) : 0);
      const discPriceNum = form.discountedPrice !== "" ? Number(form.discountedPrice) : 0;
      const hasFormDisc = origPriceNum > 0 && discPriceNum > 0 && discPriceNum < origPriceNum;
      const genSelling = hasFormDisc ? String(discPriceNum) : (origPriceNum > 0 ? String(origPriceNum) : "0");
      const genCompare = hasFormDisc ? String(origPriceNum) : "";

      const defaultVendorCost =
        selectedInventoryItem?.purchaseCost != null && Number(selectedInventoryItem.purchaseCost) >= 0
          ? String(selectedInventoryItem.purchaseCost)
          : product?.purchasePrice != null && Number(product.purchasePrice) >= 0
            ? String(product.purchasePrice)
            : "";

      const uniqueSku = claimUniqueSku(`${baseSkuClean}-${suffix || idx + 1}`);
      claimedExistingSkus.add(uniqueSku.toLowerCase());

      return {
        sku: uniqueSku,
        attributes: combAttrs,
        combinationKey: key,
        currentVendorPrice: defaultVendorCost,
        originalPrice: origPriceNum > 0 ? String(origPriceNum) : "",
        discountedPrice: hasFormDisc ? String(discPriceNum) : "",
        sellingPrice: genSelling,
        compareAtPrice: genCompare,
        currentStock: totalCount === 1 ? (form.stock ? String(form.stock) : "0") : "0",
        image: variantImgs[0] || "",
        images: variantImgs,
        warehouse: form.warehouse || selectedInventoryItem?.warehouse || "",
        isActive: true,
      };
    });

    setProductVariants(generated);
    toast.success(`Generated ${generated.length} variant combinations!`);
  };

  const syncVariantDerivedPrices = (v) => {
    const orig = v.originalPrice !== "" && v.originalPrice != null ? Number(v.originalPrice) : 0;
    const disc = v.discountedPrice !== "" && v.discountedPrice != null ? Number(v.discountedPrice) : null;
    const validDisc = orig > 0 && disc !== null && disc > 0 && disc < orig;
    return {
      ...v,
      sellingPrice: validDisc ? String(disc) : (orig > 0 ? String(orig) : "0"),
      compareAtPrice: validDisc ? String(orig) : "",
    };
  };

  const handleVariantChange = (idx, field, val) => {
    setProductVariants(prev => {
      const updated = [...prev];
      const nextVar = syncVariantDerivedPrices({ ...updated[idx], [field]: val });
      updated[idx] = nextVar;
      // If only a single variant exists, keep top-level Original / Discounted inputs synced
      if (updated.length === 1 && (field === "originalPrice" || field === "discountedPrice")) {
        setForm(f => ({
          ...f,
          originalPrice: nextVar.originalPrice ?? "",
          discountedPrice: nextVar.discountedPrice ?? "",
          price: nextVar.sellingPrice ?? f.price,
        }));
      }
      return updated;
    });
  };

  const removeVariant = (idx) => {
    const targetVar = productVariants[idx];
    if (targetVar && Number(targetVar.currentStock || 0) > 0) {
      toast.error(`Variant "${targetVar.sku || "Selected"}" still has ${targetVar.currentStock} unit(s) in stock. Set stock to 0 before deleting.`);
      return;
    }
    setProductVariants(prev => {
      const remaining = prev.filter((_, i) => i !== idx);
      if (remaining.length === 1) {
        const only = remaining[0];
        setForm(f => ({
          ...f,
          originalPrice: only.originalPrice ?? f.originalPrice,
          discountedPrice: only.discountedPrice ?? "",
          price: only.sellingPrice ?? f.price,
        }));
      }
      return remaining;
    });
  };

  const applyBulkVendorPrice = () => {
    const num = Number(bulkVendorPrice);
    if (bulkVendorPrice === "" || isNaN(num) || num < 0) {
      toast.error("Please enter a valid non-negative Vendor Purchase Price");
      return;
    }
    setProductVariants(prev =>
      prev.map(v => ({ ...v, currentVendorPrice: String(num) }))
    );
    toast.success(`Applied Vendor Purchase Price AED ${num} to all ${productVariants.length} variants`);
  };

  const applyBulkOriginalPrice = () => {
    const num = Number(bulkCompareAt);
    if (!bulkCompareAt || isNaN(num) || num <= 0) {
      toast.error("Please enter a valid Original Price greater than 0");
      return;
    }
    setProductVariants(prev =>
      prev.map(v => syncVariantDerivedPrices({ ...v, originalPrice: String(num) }))
    );
    toast.success(`Applied Original Price AED ${num} to all ${productVariants.length} variants`);
  };

  const applyBulkDiscountedPrice = () => {
    if (bulkPrice === "") {
      setProductVariants(prev =>
        prev.map(v => syncVariantDerivedPrices({ ...v, discountedPrice: "" }))
      );
      toast.success(`Cleared discount on all ${productVariants.length} variants`);
      return;
    }
    const num = Number(bulkPrice);
    if (isNaN(num) || num <= 0) {
      toast.error("Please enter a valid Discounted Price (or leave blank to clear discounts)");
      return;
    }
    setProductVariants(prev =>
      prev.map(v => syncVariantDerivedPrices({ ...v, discountedPrice: String(num) }))
    );
    toast.success(`Applied Discounted Price AED ${num} to all ${productVariants.length} variants`);
  };

  const applyBulkPercentOff = () => {
    const pct = Number(bulkDiscountPct);
    if (bulkDiscountPct === "" || isNaN(pct) || pct <= 0 || pct >= 100) {
      toast.error("Enter a discount percentage between 1 and 99");
      return;
    }
    setProductVariants(prev =>
      prev.map(v => {
        const orig = Number(v.originalPrice || v.sellingPrice || 0);
        if (orig <= 0) return v;
        const discounted = Math.max(0.01, Math.round(orig * (1 - pct / 100) * 100) / 100);
        return syncVariantDerivedPrices({
          ...v,
          originalPrice: String(orig),
          discountedPrice: String(discounted),
        });
      })
    );
    toast.success(`Applied ${pct}% discount to all ${productVariants.length} variants!`);
  };

  const applyBulkStock = () => {
    const stockVal = Number(bulkStock);
    if (bulkStock === "" || isNaN(stockVal) || stockVal < 0) {
      toast.error("Please enter a valid non-negative stock quantity to apply to all variants");
      return;
    }
    const maxCap = Number(
      selectedInventoryItem?.currentStock ??
      product?.inventoryStock ??
      product?.stock ??
      selectedInventoryItem?.purchasedStock ??
      product?.purchasedStock ??
      form.stock ??
      0
    );
    const activeCount = productVariants.filter(v => v.isActive !== false).length;
    if (maxCap > 0 && stockVal * activeCount > maxCap) {
      toast.error(`Cannot apply ${stockVal} units to ${activeCount} variants (${stockVal * activeCount} total) — exceeds available inventory (${maxCap} units).`);
      return;
    }
    setProductVariants(prev => prev.map(v => ({ ...v, currentStock: String(stockVal) })));
    toast.success(`Applied stock of ${stockVal} to all ${productVariants.length} variants`);
  };

  const [bulkImageUrl, setBulkImageUrl] = useState("");
  const [imageLinkInput, setImageLinkInput] = useState("");
  const [variantUploadingIdx, setVariantUploadingIdx] = useState(null);

  const applyBulkImage = () => {
    const trimmed = (bulkImageUrl || "").trim();
    if (!trimmed) {
      toast.error("Please enter an image link to apply to all variants");
      return;
    }
    setProductVariants(prev => prev.map(v => ({ ...v, image: trimmed, images: [trimmed] })));
    toast.success(`Applied image to all ${productVariants.length} variants`);
    setBulkImageUrl("");
  };

  const handleAddImageLink = () => {
    const trimmed = (imageLinkInput || "").trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://") && !trimmed.startsWith("data:")) {
      toast.error("Please enter a valid image URL starting with http:// or https://");
      return;
    }
    setImages(prev => [...prev, trimmed]);
    setImageLinkInput("");
    toast.success("Image link added successfully!");
  };

  const handleVariantFileUpload = async (idx, e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setVariantUploadingIdx(idx);
    try {
      const uploadedUrls = [];
      for (const file of files) {
        const res = await uploadAPI.uploadImage(file);
        if (res?.url) uploadedUrls.push(res.url);
      }
      if (uploadedUrls.length > 0) {
        setProductVariants(prev => {
          const updated = [...prev];
          const curr = updated[idx] || {};
          const existingImages = Array.isArray(curr.images)
            ? [...curr.images]
            : (curr.image ? [curr.image] : []);
          const merged = [...existingImages, ...uploadedUrls];
          updated[idx] = {
            ...curr,
            image: merged[0] || "",
            images: merged,
          };
          return updated;
        });
        toast.success(`${uploadedUrls.length} image(s) uploaded for variant!`);
      }
    } catch (err) {
      toast.error("Failed to upload variant images: " + err.message);
    } finally {
      setVariantUploadingIdx(null);
      e.target.value = "";
    }
  };

  const handleAddVariantImageUrl = (idx, url) => {
    const trimmed = (url || "").trim();
    if (!trimmed) return;
    setProductVariants(prev => {
      const updated = [...prev];
      const curr = updated[idx] || {};
      const existingImages = Array.isArray(curr.images)
        ? [...curr.images]
        : (curr.image ? [curr.image] : []);
      const merged = [...existingImages, trimmed];
      updated[idx] = {
        ...curr,
        image: merged[0] || "",
        images: merged,
      };
      return updated;
    });
    toast.success("Image URL added to variant!");
  };

  const handleRemoveVariantImage = (variantIdx, imageIdx) => {
    setProductVariants(prev => {
      const updated = [...prev];
      const curr = updated[variantIdx] || {};
      const existingImages = Array.isArray(curr.images)
        ? [...curr.images]
        : (curr.image ? [curr.image] : []);
      const nextImages = existingImages.filter((_, i) => i !== imageIdx);
      updated[variantIdx] = {
        ...curr,
        image: nextImages[0] || "",
        images: nextImages,
      };
      return updated;
    });
  };

  // Helper: detect Color attribute from a variant
  const getColorAttr = (variant) => {
    return (variant?.attributes || []).find(a => ["colour", "color", "shade"].includes((a?.name || "").toLowerCase()));
  };

  // Helper: copy images from one variant to all variants sharing the same color
  const copyVariantImagesToColor = (colorValue, imagesToCopy) => {
    if (!colorValue) return;
    const cleanImages = Array.isArray(imagesToCopy) ? imagesToCopy.filter(Boolean) : (imagesToCopy ? [imagesToCopy] : []);
    if (cleanImages.length === 0) {
      toast.error(`No images to copy for color "${colorValue}"`);
      return;
    }
    setProductVariants(prev => prev.map(v => {
      const c = getColorAttr(v);
      if (c && c.value.toLowerCase() === colorValue.toLowerCase()) {
        return {
          ...v,
          image: cleanImages[0] || "",
          images: [...cleanImages],
        };
      }
      return v;
    }));
    toast.success(`Copied ${cleanImages.length} image(s) to all "${colorValue}" variants!`);
  };

  // Extract all images uploaded across all variant combinations
  const allVariantImages = useMemo(() => {
    const set = new Set();
    productVariants.forEach(v => {
      if (Array.isArray(v.images)) {
        v.images.forEach(img => {
          if (img && typeof img === "string" && !img.includes("placehold.co")) set.add(img);
        });
      }
      if (v.image && typeof v.image === "string" && !v.image.includes("placehold.co")) {
        set.add(v.image);
      }
    });
    return Array.from(set);
  }, [productVariants]);

  // Sync random standard image selection from variant photos
  useEffect(() => {
    if (allVariantImages.length > 0) {
      if (!randomImageSelection || !allVariantImages.includes(randomImageSelection)) {
        const randomIdx = Math.floor(Math.random() * allVariantImages.length);
        setRandomImageSelection(allVariantImages[randomIdx]);
      }
    } else {
      setRandomImageSelection("");
    }
  }, [allVariantImages, randomImageSelection]);

  const pickAnotherRandomImage = () => {
    if (allVariantImages.length <= 1) {
      toast("Only 1 variant image available", { icon: "ℹ️" });
      return;
    }
    const pool = allVariantImages.filter(img => img !== randomImageSelection);
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setRandomImageSelection(picked);
    toast.success("Random standard image updated!");
  };

  // Distinct colors list
  const distinctColors = useMemo(() => {
    const set = new Set();
    productVariants.forEach(v => {
      const c = getColorAttr(v);
      if (c && c.value) set.add(c.value);
    });
    return Array.from(set);
  }, [productVariants]);


  // Inventory Integration
  const [inventoryItems, setInventoryItems] = useState([]);
  const [inventoryLoading, setInventoryLoading] = useState(!isEdit);
  const [selectedInventoryId, setSelectedInventoryId] = useState(
    initialInventoryId || product?.inventory?._id || product?.inventory || ""
  );
  const [selectedInventoryItem, setSelectedInventoryItem] = useState(null);

  useEffect(() => {
    if (!isEdit) {
      setInventoryLoading(true);
      inventoryAPI.getAll({ availableOnly: "true" })
        .then((res) => {
          const items = Array.isArray(res) ? res : (res.inventory || res.items || res.data || res.available || []);
          setInventoryItems(items);
          const targetId = initialInventoryId || selectedInventoryId;
          if (targetId) {
            const match = items.find((i) => (i._id || i.id) === targetId);
            if (match) {
              handleSelectInventoryItem(targetId, items);
            }
          }
        })
        .catch((err) => {
          console.error("Failed to load inventory items:", err);
        })
        .finally(() => setInventoryLoading(false));
    } else if (selectedInventoryId) {
      // Load live linked inventory item during edit so stock cap reflects manual Stock In / Out adjustments immediately
      inventoryAPI.getById(selectedInventoryId)
        .then((res) => {
          const invItem = res?.item || res?.data || res;
          if (invItem && invItem._id) {
            setSelectedInventoryItem(invItem);
          }
        })
        .catch(() => { });
    }
  }, [isEdit, initialInventoryId, selectedInventoryId]);

  // Only show ready-to-add items (not already in product catalog)
  const readyInventoryItems = useMemo(() => {
    return (inventoryItems || []).filter((item) => !item.isAddedToProducts);
  }, [inventoryItems]);

  const handleSelectInventoryItem = (invId, overrideList) => {
    setSelectedInventoryId(invId);
    if (!invId) {
      setSelectedInventoryItem(null);
      return;
    }
    const itemsList = Array.isArray(overrideList) ? overrideList : inventoryItems;
    const item = itemsList.find((i) => (i._id || i.id) === invId);
    if (!item) return;
    setSelectedInventoryItem(item);

    // Check if this inventory item carries a preserved full Product draft snapshot (from prior removal)
    const draft = item.savedProductDraft && typeof item.savedProductDraft === "object" ? item.savedProductDraft : null;

    // Resolve category name matching categoriesData
    let resolvedCatName = "";
    const catSourceName = draft?.categoryName || item.categoryName;
    const catSourceObj = draft?.category || item.category;
    if (catSourceName) {
      resolvedCatName = catSourceName;
    } else if (catSourceObj && typeof catSourceObj === "object") {
      resolvedCatName = catSourceObj.name || "";
    } else if (catSourceObj) {
      const match = categoriesData.find(
        (c) => c._id === catSourceObj || c.name?.toLowerCase() === String(catSourceObj).toLowerCase()
      );
      resolvedCatName = match ? match.name : String(catSourceObj);
    }

    const invOrigPrice =
      draft?.originalPrice != null && Number(draft.originalPrice) > 0
        ? draft.originalPrice
        : (draft?.price != null && Number(draft.price) > 0
          ? draft.price
          : (item.originalPrice ?? (Number(item.price) > 0 ? item.price : null)));
    const invDiscPrice =
      draft?.offerPrice != null && Number(draft.offerPrice) > 0
        ? draft.offerPrice
        : (item.discountedPrice ?? item.offerPrice ?? null);
    const hasInvDiscount = invOrigPrice != null && invDiscPrice != null && Number(invDiscPrice) > 0 && Number(invDiscPrice) < Number(invOrigPrice);
    const liveStockNum = item.currentStock ?? item.stock ?? 0;

    setForm((prev) => ({
      ...prev,
      title: draft?.title || item.title || item.name || prev.title,
      brand: draft?.brand || item.brand || item.vendor || prev.brand,
      category: resolvedCatName || prev.category,
      subCategory: draft?.subCategory ?? item.subCategory ?? prev.subCategory,
      warehouse: draft?.warehouse || item.warehouse || prev.warehouse || "",
      originalPrice: invOrigPrice != null ? String(invOrigPrice) : "",
      discountedPrice: hasInvDiscount ? String(invDiscPrice) : "",
      price: hasInvDiscount ? String(invDiscPrice) : (invOrigPrice != null ? String(invOrigPrice) : ""),
      stock: item.currentStock != null ? String(item.currentStock) : (item.stock != null ? String(item.stock) : prev.stock),
      paidAmount: item.paidAmount != null ? String(item.paidAmount) : prev.paidAmount,
      deliveryCharge:
        draft?.deliveryCharge != null
          ? String(draft.deliveryCharge)
          : (item.deliveryCharge != null ? String(item.deliveryCharge) : prev.deliveryCharge),
      weight: draft?.weight != null ? String(draft.weight) : "",
      weightUnit: draft?.weightUnit || "kg",
      dimLength: draft?.dimensions?.length != null ? String(draft.dimensions.length) : "",
      dimWidth: draft?.dimensions?.width != null ? String(draft.dimensions.width) : "",
      dimHeight: draft?.dimensions?.height != null ? String(draft.dimensions.height) : "",
      dimUnit: draft?.dimensions?.unit || "cm",
      fragile: Boolean(draft?.fragile),
      packageSize: draft?.packageSize || "",
      description: draft?.description ?? item.description ?? prev.description,
      status: liveStockNum > 0 ? "Approved" : "Out of Stock",
    }));

    const sourceSpecs = Array.isArray(draft?.specifications) && draft.specifications.length > 0
      ? draft.specifications
      : (Array.isArray(item.specifications) ? item.specifications : []);
    if (sourceSpecs.length > 0) {
      setSpecifications(sourceSpecs.map((s) => ({ key: s.key || "", value: s.value || "" })));
    }

    const sourceFaqs = Array.isArray(draft?.faqs) && draft.faqs.length > 0
      ? draft.faqs
      : (Array.isArray(item.faqs) ? item.faqs : []);
    if (sourceFaqs.length > 0) {
      setFaqs(sourceFaqs.map((f) => ({ question: f.question || "", answer: f.answer || "" })));
    }

    const sourceImages = (Array.isArray(draft?.images) && draft.images.length > 0 ? draft.images : (Array.isArray(item.images) ? item.images : []))
      .filter((img) => typeof img === "string" && img.trim() && !img.includes("placehold.co"));
    if (sourceImages.length > 0) {
      setImages(sourceImages);
    }

    // Auto-populate dynamic attributes & variants (preferring preserved Product draft so UI display types, swatches & selling prices restore completely!)
    const sourceAttrs = Array.isArray(draft?.attributes) && draft.attributes.length > 0
      ? draft.attributes
      : (Array.isArray(item.attributes) ? item.attributes : []);
    let mappedInvAttrs = [];
    if (sourceAttrs.length > 0) {
      mappedInvAttrs = sourceAttrs.map((a, aIdx) => ({
        id: a.id || `attr-${aIdx}`,
        name: a.name || "",
        label: a.label || a.name || "",
        displayType: a.displayType || "button",
        displayOrder: a.displayOrder ?? aIdx,
        required: a.required !== false,
        controlsGallery: Boolean(a.controlsGallery),
        isFilterable: a.isFilterable !== false,
        isVariant: a.isVariant !== false,
        values: (Array.isArray(a.values) ? a.values : []).map((val, vIdx) => {
          if (typeof val === "object" && val !== null) {
            return {
              id: val.id || `val-${aIdx}-${vIdx}`,
              value: String(val.value || val.label || ""),
              label: String(val.label || val.value || ""),
              image: val.image || "",
              colorCode: val.colorCode || "",
              secondaryColorCode: val.secondaryColorCode || "",
              isActive: val.isActive !== false,
              displayOrder: val.displayOrder ?? vIdx,
            };
          }
          const s = String(val || "");
          return {
            id: `val-${aIdx}-${vIdx}`,
            value: s,
            label: s,
            image: "",
            colorCode: "",
            secondaryColorCode: "",
            isActive: true,
            displayOrder: vIdx,
          };
        }),
      }));
      setProductAttributes(mappedInvAttrs);
    } else {
      setProductAttributes([]);
    }

    const rawDraftVars = Array.isArray(draft?.variants) && draft.variants.length > 0 ? draft.variants : [];
    const hasDraftAttrs = rawDraftVars.some((v) => Array.isArray(v.attributes) && v.attributes.length > 0);
    const sourceVars = hasDraftAttrs
      ? rawDraftVars
      : (Array.isArray(item.variants) && item.variants.length > 0 ? item.variants : []);

    if (sourceVars.length > 0) {
      const mappedInvVars = sourceVars.map((v, vIdx) => {
        const vImgs = Array.isArray(v.images) && v.images.length > 0 ? v.images : (v.image ? [v.image] : []);
        const vVendor =
          v.currentVendorPrice != null && v.currentVendorPrice !== ""
            ? String(v.currentVendorPrice)
            : (item.purchaseCost != null ? String(item.purchaseCost) : "");
        const vSell = v.sellingPrice != null && Number(v.sellingPrice) > 0 ? Number(v.sellingPrice) : 0;
        const vComp = v.compareAtPrice != null && v.compareAtPrice !== "" && Number(v.compareAtPrice) > vSell ? Number(v.compareAtPrice) : null;
        const vHasDisc = vComp != null && vSell > 0;
        return {
          sku: v.sku || `${item.sku || "SKU"}-V${vIdx + 1}`,
          attributes: Array.isArray(v.attributes) ? v.attributes : [],
          combinationKey: v.combinationKey || buildCombinationKey(v.attributes),
          currentVendorPrice: vVendor,
          originalPrice: vHasDisc ? String(vComp) : (vSell > 0 ? String(vSell) : ""),
          discountedPrice: vHasDisc ? String(vSell) : "",
          sellingPrice: vSell > 0 ? String(vSell) : "0",
          compareAtPrice: vHasDisc ? String(vComp) : "",
          currentStock: v.currentStock != null ? String(v.currentStock) : "0",
          image: vImgs[0] || "",
          images: vImgs,
          warehouse: v.warehouse || item.warehouse || "",
          isActive: v.isActive !== false,
        };
      });
      setProductVariants(linkVariantsToAttributeIds(mappedInvVars, mappedInvAttrs));
    } else {
      setProductVariants([]);
    }

    toast.success(
      draft
        ? `Restored "${draft.title || item.title || item.name}" with all saved product details, images, variants & delivery/shipping info!`
        : Array.isArray(item.variants) && item.variants.length > 0
          ? `Loaded "${item.title || item.name}" with ${item.variants.length} variants & Vendor Purchase Prices! Set Original/Discounted prices to publish.`
          : `Loaded "${item.title || item.name}" from inventory! Details populated.`
    );
  };

  useEffect(() => {
    setCategoriesLoading(true);
    categoriesAPI.getAll()
      .then((res) => {
        const cats = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const activeCats = cats.filter(c => c.isActive !== false && c.status !== "disabled" && c.status !== "inactive");
        setCategoriesData(activeCats);
      })
      .catch((err) => {
        console.error("Failed to load categories for product form:", err);
      })
      .finally(() => setCategoriesLoading(false));
  }, []);

  useEffect(() => {
    setVendorLoading(true);
    vendorsAPI.getAll()
      .then((res) => {
        const vendors = Array.isArray(res) ? res : (Array.isArray(res?.vendors) ? res.vendors : []);
        const mapped = vendors
          .map((vendor) => ({
            id: vendor._id || vendor.id,
            name: vendor.storeName || vendor.name || "Vendor",
          }))
          .filter((vendor) => vendor.name && vendor.name.trim());

        setVendorOptions(mapped);
      })
      .catch((err) => {
        console.error("Failed to load vendors for product form:", err);
      })
      .finally(() => setVendorLoading(false));

    warehousesAPI.getAll()
      .then((res) => {
        const whs = Array.isArray(res) ? res : (Array.isArray(res?.warehouses) ? res.warehouses : []);
        const activeWhs = whs.filter((w) => {
          const st = String(w.status || "active").toLowerCase().trim();
          return st === "active";
        });
        setWarehouseOptions(activeWhs);
      })
      .catch(() => { });
  }, []);

  // Find category object matching current form.category
  const selectedCatObj = categoriesData.find(
    c => c.name?.toLowerCase() === form.category?.toLowerCase() || c._id === form.category
  );
  const availableSubcategories = (selectedCatObj?.subCategories || []).filter(
    sc => sc.isActive !== false && sc.status !== "disabled" && sc.status !== "inactive"
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => {
      const next = { ...p, [name]: value };
      if (name === "originalPrice" || name === "discountedPrice") {
        const orig = Number(next.originalPrice);
        const disc = Number(next.discountedPrice);
        next.price = next.discountedPrice !== "" && disc > 0 ? next.discountedPrice : (next.originalPrice !== "" && orig >= 0 ? next.originalPrice : next.price);
        // When only 1 variant exists, keep that single variant synced with top-level pricing
        if (productVariants.length === 1) {
          setProductVariants(prev =>
            prev.map((v, i) =>
              i === 0
                ? syncVariantDerivedPrices({
                  ...v,
                  originalPrice: next.originalPrice,
                  discountedPrice: next.discountedPrice,
                })
                : v
            )
          );
        }
      }
      return next;
    });
  };

  const handleCategoryChange = (e) => {
    const newCat = e.target.value;
    const catObj = categoriesData.find(
      c => c.name?.toLowerCase() === newCat?.toLowerCase() || c._id === newCat
    );
    // If current subcategory doesn't belong to the new category, clear it
    const hasCurrentSub = catObj?.subCategories?.some(
      sc => sc.name?.toLowerCase() === form.subCategory?.toLowerCase()
    );
    setForm(p => ({
      ...p,
      category: newCat,
      subCategory: hasCurrentSub ? p.subCategory : "",
    }));
  };

  const handleSpecChange = (index, field, val) => {
    setSpecifications(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: val };
      return updated;
    });
  };

  const addSpecification = () => {
    setSpecifications(prev => [...prev, { key: "", value: "" }]);
  };

  const removeSpecification = (index) => {
    setSpecifications(prev => {
      const updated = prev.filter((_, i) => i !== index);
      return updated.length > 0 ? updated : [{ key: "", value: "" }];
    });
  };

  const handleFaqChange = (index, field, val) => {
    setFaqs(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: val };
      return updated;
    });
  };

  const addFaq = () => {
    setFaqs(prev => [...prev, { question: "", answer: "" }]);
  };

  const removeFaq = (index) => {
    setFaqs(prev => {
      const updated = prev.filter((_, i) => i !== index);
      return updated.length > 0 ? updated : [{ question: "", answer: "" }];
    });
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImage(true);
    try {
      const uploadedUrls = [];
      for (const f of files) {
        const res = await uploadAPI.uploadImage(f);
        if (res?.url) uploadedUrls.push(res.url);
      }
      setImages(prev => [...prev, ...uploadedUrls]);
      toast.success("Images uploaded successfully");
    } catch (err) {
      toast.error("Image upload failed: " + err.message);
    } finally {
      setUploadingImage(false);
    }
  };

  const removeImage = (index) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!isEdit && !selectedInventoryId) {
      toast.error("Please select a product from Inventory first. Products must exist in inventory before adding to catalog.");
      return;
    }
    if (!form.title.trim()) {
      toast.error("Product name is required");
      return;
    }
    if (!form.category.trim()) {
      toast.error("Please select a category");
      return;
    }

    const isMultiVariant = productVariants.length > 1;
    const origPriceNum = form.originalPrice !== "" ? Number(form.originalPrice) : (form.price !== "" ? Number(form.price) : 0);
    const discPriceNum = form.discountedPrice !== "" ? Number(form.discountedPrice) : null;

    if (!isMultiVariant) {
      if (isNaN(origPriceNum) || origPriceNum <= 0) {
        toast.error("Please enter a valid Original Price greater than 0");
        return;
      }
      if (discPriceNum !== null) {
        if (isNaN(discPriceNum) || discPriceNum <= 0) {
          toast.error("Discounted Price must be greater than 0 (or leave it empty for no discount)");
          return;
        }
        if (discPriceNum >= origPriceNum) {
          toast.error("Discounted Price must be lower than the Original Price");
          return;
        }
      }
    }

    const effectiveBaseSellingPrice =
      discPriceNum !== null && discPriceNum > 0 && (origPriceNum <= 0 || discPriceNum < origPriceNum)
        ? discPriceNum
        : (origPriceNum > 0 ? origPriceNum : (Number(form.price) || 0));
    const effectiveBaseCompareAt =
      origPriceNum > 0 && discPriceNum !== null && discPriceNum > 0 && discPriceNum < origPriceNum
        ? origPriceNum
        : null;

    const cleanSpecs = specifications
      .map(s => ({ key: (s.key || "").trim(), value: (s.value || "").trim() }))
      .filter(s => s.key || s.value);

    const cleanFaqs = faqs
      .filter(f => f.question && f.question.trim() && f.answer && f.answer.trim())
      .map(f => ({ question: f.question.trim(), answer: f.answer.trim() }));

    let cleanVariants = [];
    let totalStockCalculated = 0;

    if (productVariants.length > 0) {
      const seenSkus = new Set();
      const seenCombKeys = new Set();

      for (let i = 0; i < productVariants.length; i++) {
        const v = productVariants[i];
        let skuTrimmed = (v.sku || "").trim();
        if (!skuTrimmed) {
          toast.error(`Variant #${i + 1} must have a valid SKU`);
          return;
        }
        // Auto-deduplicate colliding auto-generated SKUs (e.g. "Dusty Rose" vs "Dusty Mauve")
        if (seenSkus.has(skuTrimmed.toLowerCase())) {
          const baseDup = skuTrimmed;
          let suffixNum = 2;
          while (seenSkus.has(`${baseDup}-${suffixNum}`.toLowerCase())) {
            suffixNum += 1;
          }
          skuTrimmed = `${baseDup}-${suffixNum}`;
        }
        seenSkus.add(skuTrimmed.toLowerCase());

        const cleanAttrs = (Array.isArray(v.attributes) ? v.attributes : []).map((a) => ({
          name: String(a?.name || "").trim(),
          value: String(a?.value || "").trim(),
        }));
        if (cleanAttrs.some((a) => !a.name || !a.value)) {
          toast.error(`Variant #${i + 1} (${skuTrimmed}) has an empty attribute name or value. Please fill in all configured attribute values.`);
          return;
        }

        const combKey = buildCombinationKey(cleanAttrs);
        if (combKey && seenCombKeys.has(combKey)) {
          toast.error(`Duplicate variant combination detected for SKU "${skuTrimmed}"`);
          return;
        }
        if (combKey) seenCombKeys.add(combKey);

        const variantLabel = cleanAttrs.map(a => `${a.name}: ${a.value}`).join(", ") || skuTrimmed;
        const vOrig =
          v.originalPrice !== "" && v.originalPrice != null
            ? Number(v.originalPrice)
            : Number(v.sellingPrice);
        if (isNaN(vOrig) || vOrig <= 0) {
          toast.error(`Please enter a valid Original Price (> 0) for variant "${variantLabel}"`);
          return;
        }

        const vDisc =
          v.discountedPrice !== "" && v.discountedPrice != null
            ? Number(v.discountedPrice)
            : null;
        if (vDisc !== null) {
          if (isNaN(vDisc) || vDisc <= 0) {
            toast.error(`Discounted Price must be greater than 0 (or blank) for variant "${variantLabel}"`);
            return;
          }
          if (vDisc >= vOrig) {
            toast.error(`Discounted Price (AED ${vDisc}) must be lower than Original Price (AED ${vOrig}) for variant "${variantLabel}"`);
            return;
          }
        }

        const finalVarSelling = vDisc !== null && vDisc > 0 && vDisc < vOrig ? vDisc : vOrig;
        const finalVarCompareAt = vDisc !== null && vDisc > 0 && vDisc < vOrig ? vOrig : null;

        const vVendorRaw =
          v.currentVendorPrice !== "" && v.currentVendorPrice != null
            ? Number(v.currentVendorPrice)
            : null;
        if (vVendorRaw !== null && (isNaN(vVendorRaw) || vVendorRaw < 0)) {
          toast.error(`Please enter a valid Vendor Purchase Price (≥ 0) for variant "${variantLabel}"`);
          return;
        }

        const stockNum = Number(v.currentStock);
        if (isNaN(stockNum) || stockNum < 0) {
          toast.error(`Invalid stock quantity for variant "${variantLabel}"`);
          return;
        }

        if (v.isActive !== false) {
          totalStockCalculated += stockNum;
        }

        cleanVariants.push({
          _id: v._id || undefined,
          sku: skuTrimmed,
          attributes: cleanAttrs,
          combinationKey: combKey,
          ...(vVendorRaw !== null ? { currentVendorPrice: vVendorRaw } : {}),
          originalPrice: vOrig,
          discountedPrice: vDisc !== null && vDisc > 0 && vDisc < vOrig ? vDisc : null,
          sellingPrice: finalVarSelling,
          compareAtPrice: finalVarCompareAt,
          currentStock: stockNum,
          image: v.image || images[0] || "",
          images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []),
          warehouse: v.warehouse || form.warehouse || selectedInventoryItem?.warehouse || "",
          isActive: v.isActive !== false,
        });
      }

      const maxPurchasedStock = Number(
        selectedInventoryItem?.currentStock ??
        product?.inventoryStock ??
        product?.stock ??
        selectedInventoryItem?.purchasedStock ??
        product?.purchasedStock ??
        form.stock ??
        0
      );

      if ((maxPurchasedStock > 0 || selectedInventoryItem) && totalStockCalculated > maxPurchasedStock) {
        toast.error(`Cannot save: Total variant stock (${totalStockCalculated}) exceeds available allocatable inventory (${maxPurchasedStock}). Maximum allowed is ${maxPurchasedStock} units. Please reduce variant stock.`);
        return;
      }
    }

    const maxStockCap = Number(
      selectedInventoryItem?.currentStock ??
      product?.inventoryStock ??
      selectedInventoryItem?.purchasedStock ??
      product?.purchasedStock ??
      product?.stock ??
      form.stock ??
      0
    );

    let finalImages = [];
    if (images.length > 0) {
      finalImages = images;
    } else if (allVariantImages.length > 0) {
      const chosen = (randomImageSelection && allVariantImages.includes(randomImageSelection))
        ? randomImageSelection
        : allVariantImages[Math.floor(Math.random() * allVariantImages.length)];
      const remaining = allVariantImages.filter(img => img !== chosen);
      finalImages = [chosen, ...remaining];
    } else {
      finalImages = ["https://placehold.co/300x300?text=No+Image"];
    }

    const primaryCleanVariant = cleanVariants.find((v) => v.isActive !== false) || cleanVariants[0];
    const finalSellingPrice = primaryCleanVariant ? primaryCleanVariant.sellingPrice : effectiveBaseSellingPrice;
    const finalOriginalPrice = primaryCleanVariant
      ? (primaryCleanVariant.compareAtPrice && primaryCleanVariant.compareAtPrice > primaryCleanVariant.sellingPrice
        ? primaryCleanVariant.compareAtPrice
        : primaryCleanVariant.sellingPrice)
      : (effectiveBaseCompareAt || effectiveBaseSellingPrice);
    const finalOfferPrice = finalOriginalPrice > finalSellingPrice ? finalSellingPrice : null;

    const payload = {
      title: form.title,
      brand: form.brand,
      category: selectedCatObj?._id || form.category,
      subCategory: form.subCategory || "",
      warehouse: form.warehouse || selectedInventoryItem?.warehouse || "",
      price: finalSellingPrice,
      originalPrice: finalOriginalPrice,
      discountedPrice: finalOfferPrice,
      offerPrice: finalOfferPrice,
      compareAtPrice: finalOriginalPrice > finalSellingPrice ? finalOriginalPrice : null,
      stock: cleanVariants.length > 0 ? totalStockCalculated : (Number(form.stock) || 0),
      purchasedStock: maxStockCap,
      description: form.description,
      ...(isEdit ? {} : { paidAmount: Number(form.paidAmount) || 0 }),
      deliveryCharge: Number(form.deliveryCharge) || 0,
      weight: form.weight !== "" ? Number(form.weight) : null,
      weightUnit: form.weightUnit || "kg",
      dimensions: {
        length: form.dimLength !== "" ? Number(form.dimLength) : null,
        width: form.dimWidth !== "" ? Number(form.dimWidth) : null,
        height: form.dimHeight !== "" ? Number(form.dimHeight) : null,
        unit: form.dimUnit || "cm",
      },
      fragile: Boolean(form.fragile),
      packageSize: form.packageSize || "",
      isActive: form.status === "Approved",
      images: finalImages,
      specifications: cleanSpecs,
      faqs: cleanFaqs,
      inventoryId: selectedInventoryId || undefined,
      sku: selectedInventoryItem?.sku || undefined,
      attributes: productAttributes
        .filter(a => a.name.trim() && Array.isArray(a.values) && a.values.length > 0)
        .map((a, aIdx) => ({
          id: a.id || `attr-${aIdx}`,
          name: a.name.trim(),
          label: (a.label || a.name).trim(),
          displayType: a.displayType || "button",
          displayOrder: a.displayOrder ?? aIdx,
          controlsGallery: a.controlsGallery !== false,
          isFilterable: a.isFilterable !== false,
          isVariant: a.isVariant !== false,
          values: a.values.map((v, vIdx) => {
            if (typeof v === "object" && v !== null) {
              const valStr = String(v.value || v.label || "").trim();
              return {
                id: v.id || `val-${aIdx}-${vIdx}`,
                value: valStr,
                label: valStr,
                image: v.image || "",
                colorCode: v.colorCode || "",
                secondaryColorCode: v.secondaryColorCode || "",
                isActive: v.isActive !== false,
                displayOrder: v.displayOrder ?? vIdx,
              };
            }
            const valStr = String(v).trim();
            return {
              id: `val-${aIdx}-${vIdx}`,
              value: valStr,
              label: valStr,
              image: "",
              colorCode: "",
              secondaryColorCode: "",
              isActive: true,
              displayOrder: vIdx,
            };
          }).filter(v => v.value),
        })),
      variants: cleanVariants.length > 0 ? cleanVariants : [{
        sku: selectedInventoryItem?.sku || product?.variants?.[0]?.sku || `SKU-${Date.now()}`,
        attributes: [],
        combinationKey: "",
        currentStock: Number(form.stock) || 0,
        sellingPrice: effectiveBaseSellingPrice,
        compareAtPrice: effectiveBaseCompareAt,
        image: finalImages[0] || "",
        images: finalImages,
        isActive: true,
      }],
    };


    try {
      const targetId = product?.id || product?._id;
      if (isEdit) {
        const updated = await updateProduct(targetId, payload);
        onSuccess?.(updated);
      } else {
        const created = await createProduct(payload);
        toast.success("Product added to catalog and linked to inventory successfully!");
        onSuccess?.(created);
      }
    } catch (_) { /* error shown inline */ }
  };

  const iS = { width: "100%", borderRadius: 8, border: "1px solid #d1d5db", padding: "8px 12px", fontSize: 13, outline: "none", fontFamily: "inherit", background: "#fff", color: "#374151" };
  const lS = { display: "block", fontSize: 12, fontWeight: 500, color: "#4b5563", marginBottom: 4 };

  const formatInventoryOption = (item, maxTitleLen = 36) => {
    const rawTitle = (item.title || item.name || "Untitled").trim();
    const truncatedTitle = rawTitle.length > maxTitleLen ? `${rawTitle.slice(0, maxTitleLen).trim()}...` : rawTitle;
    const rawWh = (item.warehouse || "Warehouse").trim();
    const truncatedWh = rawWh.length > 18 ? `${rawWh.slice(0, 18).trim()}...` : rawWh;
    const stock = item.currentStock ?? item.stock ?? 0;
    return `[${item.sku || "NO-SKU"}] ${truncatedTitle} — ${truncatedWh} (Stock: ${stock})`;
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)" }} onClick={onClose} />
      <div style={{ position: "relative", zIndex: 10, width: "95vw", maxWidth: 1180, margin: "0 16px", background: "#fff", borderRadius: 18, boxShadow: "0 20px 60px rgba(0,0,0,0.2)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 24px", borderBottom: "1px solid #e5e7eb" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#111827" }}>{isEdit ? "Edit Product" : "Add New Product"}</h2>
            {!isEdit && (
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "#6b7280" }}>
                Step 2: Select from Inventory & publish to Product Catalog
              </p>
            )}
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", display: "flex" }}><X size={20} /></button>
        </div>

        <div style={{ padding: "20px 24px", maxHeight: "72vh", overflowY: "auto" }}>
          {error && <ErrorBanner message={error} />}

          {/* STEP 1: SELECT PRODUCT FROM INVENTORY (ONLY FOR NEW PRODUCTS) */}
          {!isEdit && (
            <div style={{
              background: "#f0fdf4",
              border: "1.5px solid #86efac",
              borderRadius: 12,
              padding: "16px 18px",
              marginBottom: 20
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ background: "#22c55e", color: "#fff", width: 24, height: 24, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>
                    1
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "#166534" }}>
                    Select Product from Inventory <span style={{ color: "#ef4444" }}>*</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => { onClose(); navigate("/inventory"); }}
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#15803d",
                    background: "#dcfce7",
                    border: "1px solid #bbf7d0",
                    borderRadius: 6,
                    padding: "4px 10px",
                    cursor: "pointer"
                  }}
                >
                  + Add to Inventory First
                </button>
              </div>

              <p style={{ margin: "0 0 10px", fontSize: 12, color: "#166534", lineHeight: 1.4 }}>
                Products must first exist in your inventory before being published. Select an item below to automatically fill its details.
              </p>

              {inventoryLoading ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#166534", padding: "8px 0" }}>
                  <Spinner size={14} color="#166534" /> Loading ready-to-add inventory items...
                </div>
              ) : readyInventoryItems.length === 0 ? (
                <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "12px 14px", marginTop: 8 }}>
                  <p style={{ margin: "0 0 6px", fontSize: 13, color: "#991b1b", fontWeight: 600 }}>
                    ⚠️ No ready-to-add products found in inventory!
                  </p>
                  <p style={{ margin: "0 0 10px", fontSize: 12, color: "#b91c1c" }}>
                    {inventoryItems.length > 0
                      ? "All current inventory items are already in your product catalog. Please add new products into the inventory first."
                      : "Please add your product into the inventory first before publishing it here."}
                  </p>
                  <button
                    type="button"
                    onClick={() => { onClose(); navigate("/inventory"); }}
                    style={{
                      background: "#dc2626",
                      color: "#fff",
                      border: "none",
                      borderRadius: 6,
                      padding: "6px 14px",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    Go to Inventory
                  </button>
                </div>
              ) : (
                <select
                  value={selectedInventoryId}
                  onChange={(e) => handleSelectInventoryItem(e.target.value)}
                  className="add-modal-select"
                  style={{
                    ...iS,
                    width: "100%",
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    borderColor: selectedInventoryId ? "#22c55e" : "#86efac",
                    background: "#fff",
                    fontWeight: selectedInventoryId ? 600 : 400,
                    fontSize: 13,
                    appearance: "none",
                    cursor: "pointer",
                    textOverflow: "ellipsis",
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                  }}
                >
                  <option value="">-- Choose a product from inventory ({readyInventoryItems.length} available) --</option>
                  {readyInventoryItems.map((item) => (
                    <option
                      key={item._id || item.id}
                      value={item._id || item.id}
                      title={`[${item.sku || "NO-SKU"}] ${item.title || item.name} — ${item.warehouse || "Warehouse"} (Stock: ${item.currentStock ?? item.stock ?? 0})`}
                    >
                      {formatInventoryOption(item)}
                    </option>
                  ))}
                </select>
              )}

              {selectedInventoryItem && (
                <div
                  style={{
                    marginTop: 10,
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    background: "#dcfce7",
                    borderRadius: 8,
                    padding: "10px 12px",
                    border: "1px solid #bbf7d0",
                    fontSize: 12,
                    color: "#166534",
                  }}
                >
                  <CheckCircle size={16} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>
                    <div style={{ fontWeight: 700, color: "#14532d", fontSize: 13, marginBottom: 3, lineHeight: 1.4 }}>
                      {selectedInventoryItem.title || selectedInventoryItem.name}
                    </div>
                    <div style={{ fontSize: 11, color: "#166534", display: "flex", flexWrap: "wrap", gap: "6px 14px" }}>
                      <span>SKU: <strong style={{ fontFamily: "monospace" }}>{selectedInventoryItem.sku || "N/A"}</strong></span>
                      <span>Warehouse: <strong>{selectedInventoryItem.warehouse || "Warehouse"}</strong></span>
                      <span>Stock: <strong>{selectedInventoryItem.currentStock ?? selectedInventoryItem.stock ?? 0} units</strong></span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div><label style={lS}>Product Name <span style={{ color: "#ef4444" }}>*</span></label><input name="title" value={form.title} onChange={handleChange} placeholder="Enter product name" className="add-modal-input" style={iS} /></div>
            <div>
              <label style={lS}>Brand / Vendor <span style={{ color: "#ef4444" }}>*</span></label>
              <input
                list="vendor-options-list"
                name="brand"
                value={form.brand}
                onChange={handleChange}
                placeholder={vendorLoading ? "Loading vendors..." : "Type vendor name"}
                className="add-modal-input"
                style={{ ...iS, width: "100%" }}
              />
              <datalist id="vendor-options-list">
                {vendorOptions.map((vendor) => (
                  <option key={vendor.id || vendor.name} value={vendor.name} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Category and Subcategory Selection */}
          <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>
                Parent Category <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <select
                name="category"
                value={form.category}
                onChange={handleCategoryChange}
                className="add-modal-select"
                style={{ ...iS, appearance: "none", cursor: "pointer" }}
              >
                <option value="">{categoriesLoading ? "Loading categories..." : "-- Select Category --"}</option>
                {categoriesData.map(cat => (
                  <option key={cat._id || cat.name} value={cat.name}>
                    {cat.icon ? `${cat.icon} ` : ""}{cat.name} {cat.subCategories?.length ? `(${cat.subCategories.length} subcategories)` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={lS}>
                Subcategory {availableSubcategories.length > 0 ? (
                  <span style={{ color: "#f97316", fontSize: 11, fontWeight: 600 }}>({availableSubcategories.length} available)</span>
                ) : null}
              </label>
              <select
                name="subCategory"
                value={form.subCategory}
                onChange={handleChange}
                disabled={!form.category || availableSubcategories.length === 0}
                className="add-modal-select"
                style={{
                  ...iS,
                  appearance: "none",
                  cursor: (!form.category || availableSubcategories.length === 0) ? "not-allowed" : "pointer",
                  background: (!form.category || availableSubcategories.length === 0) ? "#f9fafb" : "#fff",
                  color: (!form.category || availableSubcategories.length === 0) ? "#9ca3af" : "#374151",
                }}
              >
                {!form.category ? (
                  <option value="">Select parent category first</option>
                ) : availableSubcategories.length === 0 ? (
                  <option value="">No subcategories defined for {form.category}</option>
                ) : (
                  <>
                    <option value="">-- Select Subcategory --</option>
                    {availableSubcategories.map(sc => (
                      <option key={sc._id || sc.name} value={sc.name}>
                        {sc.name}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Pricing (Single Variant vs Multi-Variant Per-Variant Pricing) & Stock */}
          {(() => {
            const isMultiVariant = productVariants.length > 1;
            if (isMultiVariant) {
              const activeVars = productVariants.filter((v) => v.isActive !== false);
              const pool = activeVars.length > 0 ? activeVars : productVariants;
              const sellingPrices = pool
                .map((v) => {
                  const orig = Number(v.originalPrice || v.sellingPrice || 0);
                  const disc = v.discountedPrice !== "" && v.discountedPrice != null ? Number(v.discountedPrice) : null;
                  return disc !== null && disc > 0 && disc < orig ? disc : orig;
                })
                .filter((n) => n > 0);
              const minP = sellingPrices.length > 0 ? Math.min(...sellingPrices) : 0;
              const maxP = sellingPrices.length > 0 ? Math.max(...sellingPrices) : 0;
              const discountedVars = pool.filter((v) => {
                const orig = Number(v.originalPrice || 0);
                const disc = v.discountedPrice !== "" && v.discountedPrice != null ? Number(v.discountedPrice) : null;
                return orig > 0 && disc !== null && disc > 0 && disc < orig;
              });
              const maxPct = discountedVars.reduce((best, v) => {
                const orig = Number(v.originalPrice);
                const disc = Number(v.discountedPrice);
                return Math.max(best, Math.round(((orig - disc) / orig) * 100));
              }, 0);

              const vendorPrices = pool
                .map((v) =>
                  v.currentVendorPrice !== "" && v.currentVendorPrice != null
                    ? Number(v.currentVendorPrice)
                    : null
                )
                .filter((n) => n !== null && Number.isFinite(n) && n >= 0);
              const minVP = vendorPrices.length > 0 ? Math.min(...vendorPrices) : null;
              const maxVP = vendorPrices.length > 0 ? Math.max(...vendorPrices) : null;

              return (
                <div style={{ padding: 14, borderRadius: 12, background: "#eff6ff", border: "1.5px solid #bfdbfe", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a" }}>
                          Per-Variant Pricing & Discounts Active ({productVariants.length} Variants)
                        </span>
                        {maxPct > 0 && (
                          <span style={{ fontSize: 11, fontWeight: 800, color: "#15803d", background: "#dcfce7", padding: "2px 8px", borderRadius: 999 }}>
                            Up to ↓{maxPct}% OFF
                          </span>
                        )}
                      </div>
                      <p style={{ margin: 0, fontSize: 12, color: "#1e40af", lineHeight: 1.45 }}>
                        Configure each variant&apos;s Vendor Purchase Price, Original Price &amp; Discounted Price independently below. Vendor Purchase Price is displayed on the Vendors page and never alters customer selling prices.
                      </p>
                      <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: "6px 16px", fontSize: 12, color: "#1e3a8a" }}>
                        {minVP !== null && (
                          <span>
                            Vendor Purchase Range:{" "}
                            <strong style={{ color: "#c2410c" }}>
                              {minVP === maxVP
                                ? `AED ${minVP.toFixed(2)}`
                                : `AED ${minVP.toFixed(2)} – AED ${maxVP.toFixed(2)}`}
                            </strong>
                          </span>
                        )}
                        <span>
                          Selling Range:{" "}
                          <strong>
                            {minP === maxP
                              ? `AED ${minP.toFixed(2)}`
                              : `AED ${minP.toFixed(2)} – AED ${maxP.toFixed(2)}`}
                          </strong>
                        </span>
                        <span>
                          Discounted Variants:{" "}
                          <strong>{discountedVars.length} / {pool.length}</strong>
                        </span>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ width: 120 }}>
                        <label style={{ ...lS, color: "#1e3a8a" }}>Total Stock Cap</label>
                        <input
                          name="stock"
                          value={form.stock}
                          onChange={handleChange}
                          type="number"
                          min="0"
                          placeholder="0"
                          className="add-modal-input"
                          style={iS}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => variantPricingRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
                        style={{
                          marginTop: 18,
                          padding: "8px 14px",
                          borderRadius: 8,
                          border: "none",
                          background: "#2563eb",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Edit Variant Prices ↓
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            const origVal = Number(form.originalPrice);
            const discVal = form.discountedPrice !== "" ? Number(form.discountedPrice) : null;
            const hasValidDiscount = origVal > 0 && discVal !== null && discVal > 0 && discVal < origVal;
            const hasInvalidDiscount = origVal > 0 && discVal !== null && discVal >= origVal;
            const discountPct = hasValidDiscount ? Math.round(((origVal - discVal) / origVal) * 100) : 0;

            return (
              <div style={{ padding: 14, borderRadius: 12, background: "#fffbf5", border: "1px solid #fed7aa", marginBottom: 16 }}>
                <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={lS}>
                      Original Price (AED) <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <input
                      name="originalPrice"
                      value={form.originalPrice}
                      onChange={handleChange}
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="e.g. 749.00"
                      className="add-modal-input"
                      style={iS}
                    />
                  </div>
                  <div>
                    <label style={lS}>
                      Discounted Price (AED) <span style={{ fontSize: 10, color: "#6b7280", fontWeight: 400 }}>(Optional)</span>
                    </label>
                    <input
                      name="discountedPrice"
                      value={form.discountedPrice}
                      onChange={handleChange}
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="e.g. 659.00 (Selling price)"
                      className="add-modal-input"
                      style={{
                        ...iS,
                        borderColor: hasInvalidDiscount ? "#ef4444" : hasValidDiscount ? "#16a34a" : "#d1d5db",
                      }}
                    />
                  </div>
                  <div>
                    <label style={lS}>Stock Quantity</label>
                    <input
                      name="stock"
                      value={form.stock}
                      onChange={handleChange}
                      type="number"
                      min="0"
                      placeholder="0"
                      className="add-modal-input"
                      style={iS}
                    />
                  </div>
                </div>

                {/* Live Storefront Price Preview */}
                {hasValidDiscount && (
                  <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: "#ffffff", border: "1px solid #dcfce7", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#6b7280" }}>Customer Sees:</span>
                      <span style={{ fontSize: 14, fontWeight: 800, color: "#15803d" }}>↓{discountPct}%</span>
                      <span style={{ fontSize: 14, color: "#9ca3af", textDecoration: "line-through", fontWeight: 500 }}>
                        AED {origVal.toFixed(2)}
                      </span>
                      <span style={{ fontSize: 16, fontWeight: 800, color: "#111827" }}>
                        AED {discVal.toFixed(2)}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#15803d", background: "#dcfce7", padding: "2px 8px", borderRadius: 999 }}>
                      Saves AED {(origVal - discVal).toFixed(2)}
                    </span>
                  </div>
                )}

                {hasInvalidDiscount && (
                  <p style={{ margin: "8px 0 0", fontSize: 11, fontWeight: 600, color: "#dc2626" }}>
                    ⚠️ Discounted Price must be lower than Original Price (AED {origVal.toFixed(2)}) to apply a discount.
                  </p>
                )}

                {!hasValidDiscount && !hasInvalidDiscount && origVal > 0 && (
                  <p style={{ margin: "8px 0 0", fontSize: 11, color: "#6b7280" }}>
                    Leave Discounted Price blank to sell at Original Price (<strong>AED {origVal.toFixed(2)}</strong>) with no discount badge.
                  </p>
                )}
              </div>
            );
          })()}

          <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div><label style={lS}>Status</label><select name="status" value={form.status} onChange={handleChange} className="add-modal-select" style={{ ...iS, appearance: "none", cursor: "pointer" }}><option>Pending</option><option>Approved</option><option>Out of Stock</option></select></div>
            <div>
              <label style={lS}>Paid Amount to Vendor (AED) {isEdit ? "(Read-Only Ledger)" : ""}</label>
              <input
                name="paidAmount"
                value={isEdit ? Number(product?.paidAmount ?? form.paidAmount ?? 0).toFixed(2) : form.paidAmount}
                onChange={handleChange}
                readOnly={isEdit}
                disabled={isEdit}
                type="number"
                placeholder="0.00"
                className="add-modal-input"
                style={isEdit ? { ...iS, background: "#f3f4f6", color: "#4b5563", cursor: "not-allowed", fontWeight: 600 } : iS}
              />
              {isEdit && (
                <p style={{ margin: "4px 0 0", fontSize: 11, color: "#6b7280" }}>
                  Synced from Vendor Payments ledger{product?.pendingAmount != null ? ` · Pending: AED ${Number(product.pendingAmount).toFixed(2)}` : ""}.
                </p>
              )}
            </div>
          </div>

          <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Warehouse</label>
              <input
                list="warehouse-options-list"
                name="warehouse"
                value={form.warehouse}
                onChange={handleChange}
                placeholder="Warehouse location"
                className="add-modal-input"
                style={iS}
              />
              <datalist id="warehouse-options-list">
                {warehouseOptions.map((w) => (
                  <option key={w._id || w.code || w.name} value={w.name}>
                    {w.name}{w.code ? ` (${w.code})` : ""}
                  </option>
                ))}
              </datalist>
            </div>
            <div><label style={lS}>Cash on Delivery Charge (AED)</label><input name="deliveryCharge" value={form.deliveryCharge} onChange={handleChange} type="number" min="0" step="0.01" placeholder="0.00" className="add-modal-input" style={iS} /></div>
          </div>

          {/* Shipping & Delivery Logistics Fields */}
          <div style={{ padding: 14, borderRadius: 12, background: "#f8fafc", border: "1px solid #e2e8f0", marginBottom: 16 }}>
            <p style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 700, color: "#0f172a" }}>
              Delivery & Shipping Details (Weight is visible to customers; other fields are for logistics)
            </p>
            <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 100px 1fr", gap: 12, marginBottom: 12 }}>
              <div>
                <label style={lS}>Product Weight</label>
                <input name="weight" value={form.weight} onChange={handleChange} type="number" min="0" step="0.01" placeholder="e.g. 1.5" className="add-modal-input" style={iS} />
              </div>
              <div>
                <label style={lS}>Unit</label>
                <select name="weightUnit" value={form.weightUnit} onChange={handleChange} className="add-modal-select" style={{ ...iS, cursor: "pointer" }}>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="lb">lb</option>
                  <option value="oz">oz</option>
                </select>
              </div>
              <div>
                <label style={lS}>Package Size (Logistics)</label>
                <select name="packageSize" value={form.packageSize} onChange={handleChange} className="add-modal-select" style={{ ...iS, cursor: "pointer" }}>
                  <option value="">Select size...</option>
                  <option value="Small">Small</option>
                  <option value="Medium">Medium</option>
                  <option value="Large">Large</option>
                  <option value="Extra Large">Extra Large</option>
                  <option value="Oversized">Oversized</option>
                </select>
              </div>
            </div>
            <div className="modal-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 90px", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={lS}>Length</label>
                <input name="dimLength" value={form.dimLength} onChange={handleChange} type="number" min="0" step="0.1" placeholder="L" className="add-modal-input" style={iS} />
              </div>
              <div>
                <label style={lS}>Width</label>
                <input name="dimWidth" value={form.dimWidth} onChange={handleChange} type="number" min="0" step="0.1" placeholder="W" className="add-modal-input" style={iS} />
              </div>
              <div>
                <label style={lS}>Height</label>
                <input name="dimHeight" value={form.dimHeight} onChange={handleChange} type="number" min="0" step="0.1" placeholder="H" className="add-modal-input" style={iS} />
              </div>
              <div>
                <label style={lS}>Dim Unit</label>
                <select name="dimUnit" value={form.dimUnit} onChange={handleChange} className="add-modal-select" style={{ ...iS, cursor: "pointer" }}>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                  <option value="mm">mm</option>
                  <option value="m">m</option>
                </select>
              </div>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#334155", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={Boolean(form.fragile)}
                onChange={(e) => setForm((prev) => ({ ...prev, fragile: e.target.checked }))}
              />
              Mark as Fragile (Handle with care during delivery)
            </label>
          </div>

          <div style={{ marginBottom: 16 }}><label style={lS}>Description</label><textarea name="description" value={form.description} onChange={handleChange} rows={3} className="add-modal-textarea" style={{ ...iS, resize: "none" }} /></div>

          {/* Product Specifications */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <label style={{ ...lS, fontWeight: 600, margin: 0 }}>Product Specifications</label>
              <button
                type="button"
                onClick={addSpecification}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#f97316",
                  background: "#fff7ed",
                  border: "1px solid #fed7aa",
                  borderRadius: 6,
                  padding: "4px 10px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <Plus size={13} /> Add Specification
              </button>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 11, color: "#6b7280" }}>
              Add technical specs or features displayed on the product page (e.g. "Color": "Black", "Material": "Leather").
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {specifications.map((spec, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                  <input
                    type="text"
                    placeholder="Name / Key (e.g. Storage)"
                    value={spec.key}
                    onChange={(e) => handleSpecChange(idx, "key", e.target.value)}
                    className="add-modal-input"
                    style={iS}
                  />
                  <input
                    type="text"
                    placeholder="Value (e.g. 256GB SSD)"
                    value={spec.value}
                    onChange={(e) => handleSpecChange(idx, "value", e.target.value)}
                    className="add-modal-input"
                    style={iS}
                  />
                  <button
                    type="button"
                    onClick={() => removeSpecification(idx)}
                    title="Remove specification"
                    style={{
                      padding: 8,
                      borderRadius: 6,
                      border: "1px solid #fecaca",
                      background: "#fef2f2",
                      color: "#ef4444",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Product FAQs */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <label style={{ ...lS, fontWeight: 600, margin: 0 }}>Product FAQs (Questions & Answers)</label>
              <button
                type="button"
                onClick={addFaq}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#ea580c",
                  background: "#fff7ed",
                  border: "1px solid #ffedd5",
                  borderRadius: 6,
                  padding: "4px 10px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <Plus size={13} /> Add FAQ
              </button>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 11, color: "#6b7280" }}>
              Frequently asked questions specific to this product (e.g. warranty, material, care). Shown on product view details.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {faqs.map((faq, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                  <input
                    type="text"
                    placeholder="Question (e.g. Is this covered by warranty?)"
                    value={faq.question}
                    onChange={(e) => handleFaqChange(idx, "question", e.target.value)}
                    className="add-modal-input"
                    style={iS}
                  />
                  <input
                    type="text"
                    placeholder="Answer (e.g. Yes, 1-year official brand warranty.)"
                    value={faq.answer}
                    onChange={(e) => handleFaqChange(idx, "answer", e.target.value)}
                    className="add-modal-input"
                    style={iS}
                  />
                  <button
                    type="button"
                    onClick={() => removeFaq(idx)}
                    title="Remove FAQ"
                    style={{
                      padding: 8,
                      borderRadius: 6,
                      border: "1px solid #fecaca",
                      background: "#fef2f2",
                      color: "#ef4444",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Dynamic Product Attributes & Variants (Amazon & Flipkart Style) */}
          <div style={{
            marginBottom: 24,
            padding: "18px 20px",
            background: "#fafafa",
            borderRadius: 14,
            border: "1.5px solid #e5e7eb"
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Layers size={18} color="#f97316" />
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#111827" }}>
                    Dynamic Product Variants & Attributes
                  </h3>
                </div>
                <p style={{ margin: "2px 0 0", fontSize: 11, color: "#6b7280" }}>
                  Define dynamic attributes (e.g. Colour, Size, RAM, Storage) and automatically generate purchasable combinations.
                </p>
              </div>

              <button
                type="button"
                onClick={() => addAttribute("New Attribute", [])}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#ea580c",
                  background: "#fff7ed",
                  border: "1px solid #ffedd5",
                  borderRadius: 8,
                  padding: "6px 12px",
                  cursor: "pointer",
                }}
              >
                <Plus size={14} /> Add Custom Attribute
              </button>
            </div>

            {/* Category Suggested Attributes */}
            {suggestedCategoryAttrs.length > 0 && (
              <div style={{ background: "#fff", border: "1px dashed #fdba74", borderRadius: 10, padding: "10px 14px", marginBottom: 16 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#c2410c", display: "inline-flex", alignItems: "center", gap: 4, marginRight: 8 }}>
                  <Sparkles size={12} color="#ea580c" /> Category Suggestions:
                </span>
                <span style={{ fontSize: 11, color: "#6b7280", marginRight: 8 }}>Click to add:</span>
                <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 6 }}>
                  {suggestedCategoryAttrs.map((sAttr, sIdx) => {
                    const alreadyAdded = productAttributes.some(
                      (a) => a.name.toLowerCase() === (sAttr.name || "").toLowerCase()
                    );
                    return (
                      <button
                        key={sIdx}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => addAttribute(sAttr.name, sAttr.values || [])}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: 6,
                          border: alreadyAdded ? "1px solid #e5e7eb" : "1px solid #fed7aa",
                          background: alreadyAdded ? "#f3f4f6" : "#ffedd5",
                          color: alreadyAdded ? "#9ca3af" : "#9a3412",
                          cursor: alreadyAdded ? "not-allowed" : "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        {alreadyAdded ? "✓" : "+"} {sAttr.name}
                        {sAttr.values?.length ? ` (${sAttr.values.length})` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dynamic Attributes List */}
            {productAttributes.length === 0 ? (
              <div style={{
                padding: "20px",
                textAlign: "center",
                background: "#fff",
                borderRadius: 10,
                border: "1px dashed #d1d5db",
                marginBottom: 16
              }}>
                <Tag size={24} color="#9ca3af" style={{ margin: "0 auto 8px" }} />
                <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 600, color: "#4b5563" }}>
                  No dynamic attributes added yet
                </p>
                <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6b7280" }}>
                  Add attributes like Colour, Size, RAM, or Storage above to create multi-variant combinations.
                </p>
                <button
                  type="button"
                  onClick={() => addAttribute("Colour", ["Black", "White", "Blue"])}
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#ea580c",
                    background: "#fff7ed",
                    border: "1px solid #fdba74",
                    borderRadius: 8,
                    padding: "6px 14px",
                    cursor: "pointer",
                  }}
                >
                  + Add Example "Colour" Attribute
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 20 }}>
                {productAttributes.map((attr, aIdx) => (
                  <div
                    key={attr.id || aIdx}
                    style={{
                      background: "#fff",
                      border: "1.5px solid #e5e7eb",
                      borderRadius: 12,
                      padding: "16px 18px",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                    }}
                  >
                    {/* Attribute Card Header */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, flexWrap: "wrap", gap: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: "#fff", background: "#f97316", padding: "2px 7px", borderRadius: 6 }}>
                          #{aIdx + 1}
                        </span>

                        {/* Reorder Buttons */}
                        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                          <button
                            type="button"
                            disabled={aIdx === 0}
                            onClick={() => moveAttribute(aIdx, -1)}
                            title="Move attribute up"
                            style={{
                              padding: "4px 6px",
                              borderRadius: 4,
                              border: "1px solid #e5e7eb",
                              background: aIdx === 0 ? "#f9fafb" : "#fff",
                              color: aIdx === 0 ? "#d1d5db" : "#374151",
                              cursor: aIdx === 0 ? "not-allowed" : "pointer",
                              display: "flex",
                            }}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={aIdx === productAttributes.length - 1}
                            onClick={() => moveAttribute(aIdx, 1)}
                            title="Move attribute down"
                            style={{
                              padding: "4px 6px",
                              borderRadius: 4,
                              border: "1px solid #e5e7eb",
                              background: aIdx === productAttributes.length - 1 ? "#f9fafb" : "#fff",
                              color: aIdx === productAttributes.length - 1 ? "#d1d5db" : "#374151",
                              cursor: aIdx === productAttributes.length - 1 ? "not-allowed" : "pointer",
                              display: "flex",
                            }}
                          >
                            <ArrowDown size={13} />
                          </button>
                        </div>

                        {/* Attribute Internal Name */}
                        <div>
                          <input
                            type="text"
                            placeholder="Attribute Name (e.g. Color, RAM, Size)"
                            value={attr.name}
                            onChange={(e) => handleAttributeFieldChange(aIdx, "name", e.target.value)}
                            style={{
                              ...iS,
                              width: "auto",
                              minWidth: 170,
                              fontWeight: 700,
                              padding: "5px 10px",
                              fontSize: 13,
                              borderColor: "#fed7aa",
                            }}
                          />
                        </div>

                        {/* Customer-Facing Label */}
                        <div>
                          <input
                            type="text"
                            placeholder="Storefront Label (e.g. Select Color)"
                            value={attr.label || ""}
                            onChange={(e) => handleAttributeFieldChange(aIdx, "label", e.target.value)}
                            style={{
                              ...iS,
                              width: "auto",
                              minWidth: 170,
                              padding: "5px 10px",
                              fontSize: 12,
                            }}
                          />
                        </div>

                        {/* Display Type Selector (All 8 Flipkart-style UI options) */}
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280" }}>UI Display:</span>
                          <select
                            value={attr.displayType || "button"}
                            onChange={(e) => handleAttributeFieldChange(aIdx, "displayType", e.target.value)}
                            style={{
                              ...iS,
                              width: "auto",
                              padding: "5px 10px",
                              fontSize: 12,
                              fontWeight: 700,
                              color: "#c2410c",
                              background: "#fff7ed",
                              border: "1.5px solid #fdba74",
                            }}
                          >
                            {DISPLAY_TYPES.map(dt => (
                              <option key={dt.id} value={dt.id}>
                                {dt.icon} {dt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Attribute Options & Delete */}
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, color: "#4b5563", cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={attr.isVariant !== false}
                            onChange={() => toggleAttributeIsVariant(aIdx)}
                            style={{ accentColor: "#f97316" }}
                          />
                          <span>Creates Variants</span>
                        </label>

                        <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, color: "#4b5563", cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={attr.controlsGallery !== false}
                            onChange={(e) => handleAttributeFieldChange(aIdx, "controlsGallery", e.target.checked)}
                            style={{ accentColor: "#f97316" }}
                          />
                          <span>Controls Gallery</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => removeAttribute(aIdx)}
                          title="Remove attribute"
                          style={{
                            background: "none",
                            border: "none",
                            color: "#ef4444",
                            cursor: "pointer",
                            padding: 4,
                            display: "flex",
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Display Type Description Tip */}
                    <div style={{ marginBottom: 12, padding: "6px 10px", background: "#f8fafc", borderRadius: 6, fontSize: 11, color: "#64748b" }}>
                      💡 <strong>{DISPLAY_TYPES.find(d => d.id === (attr.displayType || "button"))?.label}:</strong>{" "}
                      {DISPLAY_TYPES.find(d => d.id === (attr.displayType || "button"))?.desc}
                    </div>

                    {/* Attribute Value Items */}
                    <div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "#374151" }}>
                          Configured Values ({attr.values?.length || 0}):
                        </label>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
                        {(attr.values || []).map((val, vIdx) => {
                          const valObj = typeof val === "object" ? val : { value: String(val), label: String(val), colorCode: "", image: "" };
                          const isColorType = attr.displayType === "color-swatch";
                          const isImageType = ["image-swatch", "thumbnail", "image-text-card"].includes(attr.displayType);

                          return (
                            <div
                              key={valObj.id || vIdx}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                padding: "6px 10px",
                                background: "#f9fafb",
                                border: "1px solid #e5e7eb",
                                borderRadius: 8,
                                flexWrap: "wrap",
                              }}
                            >
                              {/* Value Label / Text */}
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#9ca3af" }}>#{vIdx + 1}</span>
                                <input
                                  type="text"
                                  placeholder="Value (e.g. Red, 128 GB)"
                                  value={valObj.value}
                                  onChange={(e) => handleValueFieldChange(aIdx, vIdx, "value", e.target.value)}
                                  style={{ ...iS, width: 130, padding: "4px 8px", fontSize: 12, fontWeight: 600 }}
                                />
                              </div>

                              {/* If Color Swatch: Hex & Color Picker */}
                              {isColorType && (
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <label title="Color Picker" style={{ position: "relative", width: 26, height: 26, borderRadius: "50%", overflow: "hidden", cursor: "pointer", border: "1.5px solid #d1d5db", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                    <input
                                      type="color"
                                      value={valObj.colorCode || "#000000"}
                                      onChange={(e) => handleValueFieldChange(aIdx, vIdx, "colorCode", e.target.value)}
                                      style={{ position: "absolute", opacity: 0, width: "100%", height: "100%", cursor: "pointer" }}
                                    />
                                    <div style={{ width: "100%", height: "100%", backgroundColor: valObj.colorCode || "#9ca3af" }} />
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="#HEX"
                                    value={valObj.colorCode || ""}
                                    onChange={(e) => handleValueFieldChange(aIdx, vIdx, "colorCode", e.target.value)}
                                    style={{ ...iS, width: 85, padding: "4px 6px", fontSize: 11, fontFamily: "monospace" }}
                                  />
                                  {/* Quick Preset Palette */}
                                  <div style={{ display: "flex", gap: 3, alignItems: "center" }}>
                                    {PRESET_COLORS.slice(0, 7).map((pc) => (
                                      <button
                                        key={pc.name}
                                        type="button"
                                        onClick={() => handleValueFieldChange(aIdx, vIdx, "colorCode", pc.hex)}
                                        title={`${pc.name} (${pc.hex})`}
                                        style={{
                                          width: 14,
                                          height: 14,
                                          borderRadius: "50%",
                                          backgroundColor: pc.hex,
                                          border: "1px solid #d1d5db",
                                          cursor: "pointer",
                                          padding: 0,
                                        }}
                                      />
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* If Image Swatch / Thumbnail / Image Card: Image Upload & Preview */}
                              {isImageType && (
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  {valObj.image ? (
                                    <div style={{ position: "relative", width: 28, height: 28, borderRadius: 4, overflow: "hidden", border: "1px solid #fdba74", flexShrink: 0 }}>
                                      <img src={valObj.image} alt={valObj.value} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                    </div>
                                  ) : (
                                    <div style={{ width: 28, height: 28, borderRadius: 4, background: "#f3f4f6", border: "1px dashed #d1d5db", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#9ca3af" }}>
                                      📷
                                    </div>
                                  )}
                                  <input
                                    type="text"
                                    placeholder="Image URL or upload →"
                                    value={valObj.image || ""}
                                    onChange={(e) => handleValueFieldChange(aIdx, vIdx, "image", e.target.value)}
                                    style={{ ...iS, width: 170, padding: "4px 6px", fontSize: 11 }}
                                  />
                                  <label
                                    title="Upload image from device"
                                    style={{
                                      padding: "4px 8px",
                                      background: "#f3f4f6",
                                      border: "1px solid #d1d5db",
                                      borderRadius: 6,
                                      cursor: "pointer",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 3,
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: "#374151",
                                    }}
                                  >
                                    <Upload size={12} />
                                    <span>Upload</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      style={{ display: "none" }}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleValueImageUpload(aIdx, vIdx, file);
                                      }}
                                    />
                                  </label>
                                </div>
                              )}

                              {/* Remove Value Button */}
                              <button
                                type="button"
                                onClick={() => removeAttributeValue(aIdx, vIdx)}
                                title="Remove value"
                                style={{
                                  marginLeft: "auto",
                                  background: "none",
                                  border: "none",
                                  color: "#9ca3af",
                                  cursor: "pointer",
                                  padding: 4,
                                  display: "flex",
                                }}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {/* Add Value Input Row */}
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <input
                          type="text"
                          placeholder="Type new value & Enter..."
                          value={newAttrValueInput[aIdx] || ""}
                          onChange={(e) => setNewAttrValueInput(prev => ({ ...prev, [aIdx]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === ",") {
                              e.preventDefault();
                              addAttributeValue(aIdx, newAttrValueInput[aIdx]);
                            }
                          }}
                          style={{
                            ...iS,
                            width: 200,
                            padding: "5px 10px",
                            fontSize: 12,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => addAttributeValue(aIdx, newAttrValueInput[aIdx])}
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#16a34a",
                            background: "#f0fdf4",
                            border: "1px solid #bbf7d0",
                            borderRadius: 6,
                            padding: "5px 10px",
                            cursor: "pointer",
                          }}
                        >
                          + Add Value
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* LIVE CUSTOMER STOREFRONT PREVIEW (Interactive) */}
            {productAttributes.some(a => a.name.trim() && a.values?.length > 0) && (
              <div style={{
                background: "#ffffff",
                border: "2px solid #fdba74",
                borderRadius: 14,
                padding: "16px 20px",
                marginBottom: 20,
                boxShadow: "0 4px 12px rgba(234, 88, 12, 0.05)",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Eye size={17} color="#ea580c" />
                    <span style={{ fontSize: 13, fontWeight: 800, color: "#9a3412", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                      Customer Storefront Preview (Live Interactive)
                    </span>
                    <span style={{ fontSize: 10, fontWeight: 700, background: "#ffedd5", color: "#c2410c", padding: "2px 7px", borderRadius: 4 }}>
                      Realtime
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: "#6b7280" }}>
                    Click options below to preview how customers will interact with them
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  {productAttributes
                    .filter(a => a.name.trim() && a.values?.length > 0)
                    .map((attr, aIdx) => {
                      const displayType = attr.displayType || "button";
                      const currentSelected = previewSelectedAttrs[attr.name] || attr.values[0]?.value || "";

                      return (
                        <div key={aIdx} style={{ paddingBottom: 12, borderBottom: aIdx < productAttributes.length - 1 ? "1px dashed #e5e7eb" : "none" }}>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "#111827" }}>
                              {attr.label || attr.name}:
                            </span>
                            <span style={{ fontSize: 13, fontWeight: 800, color: "#ea580c" }}>
                              {currentSelected}
                            </span>
                            <span style={{ fontSize: 10, color: "#9ca3af", marginLeft: "auto", background: "#f3f4f6", padding: "1px 6px", borderRadius: 4 }}>
                              Type: {DISPLAY_TYPES.find(d => d.id === displayType)?.label}
                            </span>
                          </div>

                          {/* 1. Image Swatch */}
                          {displayType === "image-swatch" && (
                            <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    style={{
                                      display: "flex",
                                      flexDirection: "column",
                                      alignItems: "center",
                                      padding: 4,
                                      borderRadius: 8,
                                      border: isSel ? "2px solid #ea580c" : "1px solid #d1d5db",
                                      background: isSel ? "#fff7ed" : "#fff",
                                      cursor: "pointer",
                                    }}
                                  >
                                    <div style={{ width: 48, height: 60, borderRadius: 6, overflow: "hidden", background: "#f3f4f6", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                      {val.image ? (
                                        <img src={val.image} alt={val.value} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                      ) : (
                                        <div style={{ width: "100%", height: "100%", backgroundColor: val.colorCode || "#ea580c", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 10, fontWeight: 700 }}>
                                          {val.value.slice(0, 3)}
                                        </div>
                                      )}
                                    </div>
                                    <span style={{ fontSize: 10, fontWeight: isSel ? 700 : 500, color: isSel ? "#c2410c" : "#374151", marginTop: 4 }}>
                                      {val.value || val.label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 2. Color Swatch */}
                          {displayType === "color-swatch" && (
                            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                const colorHex = val.colorCode || COLOR_HEX_MAP[val.value.toLowerCase()] || "#9ca3af";
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    title={val.value}
                                    style={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: "50%",
                                      padding: 0,
                                      border: isSel ? "2px solid #ea580c" : "1.5px solid #d1d5db",
                                      outline: isSel ? "2px solid #fdba74" : "none",
                                      outlineOffset: 2,
                                      backgroundColor: colorHex,
                                      cursor: "pointer",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                    }}
                                  >
                                    {isSel && <Check size={14} color={colorHex.toLowerCase() === "#ffffff" ? "#000" : "#fff"} strokeWidth={3} />}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 3. Button Selector */}
                          {displayType === "button" && (
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    style={{
                                      padding: "6px 14px",
                                      borderRadius: 6,
                                      fontSize: 12,
                                      fontWeight: isSel ? 700 : 600,
                                      border: isSel ? "2px solid #ea580c" : "1px solid #d1d5db",
                                      background: isSel ? "#fff7ed" : "#fff",
                                      color: isSel ? "#ea580c" : "#374151",
                                      cursor: "pointer",
                                    }}
                                  >
                                    {val.value || val.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 4. Price Card */}
                          {displayType === "price-card" && (
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    style={{
                                      padding: "10px 12px",
                                      borderRadius: 10,
                                      textAlign: "left",
                                      border: isSel ? "2px solid #ea580c" : "1px solid #e5e7eb",
                                      background: isSel ? "#fff7ed" : "#fff",
                                      cursor: "pointer",
                                    }}
                                  >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                      <span style={{ fontSize: 13, fontWeight: 700, color: isSel ? "#ea580c" : "#111827" }}>
                                        {val.value || val.label}
                                      </span>
                                      <span style={{ fontSize: 10, fontWeight: 700, color: "#16a34a", background: "#dcfce7", padding: "1px 6px", borderRadius: 4 }}>
                                        In Stock
                                      </span>
                                    </div>
                                    <div style={{ fontSize: 12, fontWeight: 800, color: "#111827" }}>
                                      AED {form.price || "1,099"}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 5. Dropdown */}
                          {displayType === "dropdown" && (
                            <div style={{ maxWidth: 280 }}>
                              <select
                                value={currentSelected}
                                onChange={(e) => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: e.target.value }))}
                                style={{ ...iS, padding: "6px 10px", fontSize: 12, fontWeight: 600, borderColor: "#ea580c" }}
                              >
                                {attr.values.map((val, vIdx) => (
                                  <option key={vIdx} value={val.value}>
                                    {val.value || val.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* 6. Thumbnail */}
                          {displayType === "thumbnail" && (
                            <div style={{ display: "flex", gap: 8, alignItems: "center", overflowX: "auto" }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    style={{
                                      width: 44,
                                      height: 44,
                                      borderRadius: 6,
                                      border: isSel ? "2px solid #ea580c" : "1px solid #d1d5db",
                                      padding: 2,
                                      cursor: "pointer",
                                      background: "#fff",
                                    }}
                                  >
                                    {val.image ? (
                                      <img src={val.image} alt={val.value} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 4 }} />
                                    ) : (
                                      <span style={{ fontSize: 10, fontWeight: 700 }}>{val.value.slice(0, 3)}</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 7. Text Label */}
                          {displayType === "text-label" && (
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    style={{
                                      padding: "5px 12px",
                                      borderRadius: 20,
                                      fontSize: 12,
                                      fontWeight: 600,
                                      border: isSel ? "1.5px solid #ea580c" : "1px solid #d1d5db",
                                      background: isSel ? "#ea580c" : "#f9fafb",
                                      color: isSel ? "#fff" : "#374151",
                                      cursor: "pointer",
                                    }}
                                  >
                                    {val.value || val.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 8. Image + Text Card */}
                          {displayType === "image-text-card" && (
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                              {attr.values.map((val, vIdx) => {
                                const isSel = (currentSelected || "").toLowerCase() === val.value.toLowerCase();
                                return (
                                  <button
                                    key={vIdx}
                                    type="button"
                                    onClick={() => setPreviewSelectedAttrs(p => ({ ...p, [attr.name]: val.value }))}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 10,
                                      padding: "8px 10px",
                                      borderRadius: 8,
                                      border: isSel ? "2px solid #ea580c" : "1px solid #e5e7eb",
                                      background: isSel ? "#fff7ed" : "#fff",
                                      cursor: "pointer",
                                    }}
                                  >
                                    <div style={{ width: 36, height: 36, borderRadius: 6, overflow: "hidden", background: "#f3f4f6", flexShrink: 0 }}>
                                      {val.image ? (
                                        <img src={val.image} alt={val.value} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                      ) : (
                                        <div style={{ width: "100%", height: "100%", backgroundColor: val.colorCode || "#ea580c" }} />
                                      )}
                                    </div>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: isSel ? "#ea580c" : "#111827" }}>
                                      {val.value || val.label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Combination Generator Banner */}
            {productAttributes.filter(a => a.name.trim() && a.values?.length > 0 && a.isVariant !== false).length > 0 && (
              <div style={{
                background: "linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)",
                border: "1.5px solid #fdba74",
                borderRadius: 12,
                padding: "14px 18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
                marginBottom: 16,
              }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: "#9a3412" }}>
                    <Sparkles size={16} color="#ea580c" />
                    <span>
                      {productAttributes
                        .filter(a => a.name.trim() && a.values?.length > 0 && a.isVariant !== false)
                        .map(a => `${a.name} (${a.values.length})`)
                        .join(" × ")}{" "}
                      ={" "}
                      <strong style={{ color: "#ea580c", fontSize: 15 }}>
                        {productAttributes
                          .filter(a => a.name.trim() && a.values?.length > 0 && a.isVariant !== false)
                          .reduce((acc, a) => acc * a.values.length, 1)}{" "}
                        Combinations
                      </strong>
                    </span>
                  </div>
                  <p style={{ margin: "2px 0 0", fontSize: 11, color: "#c2410c" }}>
                    Regenerating automatically preserves your existing entered prices, stock counts, images, and custom SKUs!
                  </p>
                </div>

                <button
                  type="button"
                  onClick={generateCombinations}
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#fff",
                    background: "linear-gradient(135deg, #ea580c 0%, #c2410c 100%)",
                    border: "none",
                    borderRadius: 8,
                    padding: "8px 16px",
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(234, 88, 12, 0.3)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <RefreshCw size={14} />
                  {productVariants.length > 0 ? "Regenerate Combinations" : "Generate All Combinations"}
                </button>
              </div>
            )}

            {/* Generated Variants Configuration Table */}
            {productVariants.length > 0 && (
              <div
                ref={variantPricingRef}
                style={{
                  background: "#fff",
                  border: "1px solid #e5e7eb",
                  borderRadius: 12,
                  overflow: "hidden",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                }}
              >
                {/* Table Header Bar with Bulk Actions & Flipkart View Mode Switcher */}
                <div style={{ padding: "12px 16px", background: "#f9fafb", borderBottom: "1px solid #e5e7eb" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>
                        Variant Combinations ({productVariants.length})
                      </span>
                      <span style={{ fontSize: 11, background: "#dcfce7", color: "#166534", padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                        {productVariants.filter(v => v.isActive !== false).length} Active
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {/* Filter by Color */}
                      {distinctColors.length > 0 && (
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: "#6b7280" }}>Color:</span>
                          <select
                            value={selectedColorFilter}
                            onChange={(e) => setSelectedColorFilter(e.target.value)}
                            style={{
                              ...iS,
                              padding: "4px 8px",
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#111827",
                              background: "#fff",
                            }}
                          >
                            <option value="all">All Colors ({productVariants.length})</option>
                            {distinctColors.map(c => {
                              const count = productVariants.filter(v => getColorAttr(v)?.value?.toLowerCase() === c.toLowerCase()).length;
                              return <option key={c} value={c}>{c} ({count})</option>;
                            })}
                          </select>
                        </div>
                      )}

                      {/* Search Variants */}
                      <input
                        type="text"
                        placeholder="Filter combinations (e.g. Black)..."
                        value={variantSearch}
                        onChange={(e) => setVariantSearch(e.target.value)}
                        style={{
                          ...iS,
                          width: 180,
                          padding: "4px 8px",
                          fontSize: 12,
                        }}
                      />
                    </div>
                  </div>

                  {/* Bulk Actions Toolbar */}
                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                    padding: "8px 12px",
                    background: "#fff",
                    borderRadius: 8,
                    border: "1px solid #e5e7eb",
                    fontSize: 12,
                  }}>
                    <span style={{ fontWeight: 700, color: "#4b5563" }}>⚡ Global Bulk Apply:</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Vendor Price"
                        value={bulkVendorPrice}
                        onChange={(e) => setBulkVendorPrice(e.target.value)}
                        style={{ ...iS, width: 92, padding: "3px 6px", fontSize: 12, borderColor: "#fdba74" }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkVendorPrice}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#fff7ed", color: "#c2410c", border: "1px solid #fdba74", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Vendor Price
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        placeholder="Orig Price"
                        value={bulkCompareAt}
                        onChange={(e) => setBulkCompareAt(e.target.value)}
                        style={{ ...iS, width: 86, padding: "3px 6px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkOriginalPrice}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Original
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        placeholder="Disc Price"
                        value={bulkPrice}
                        onChange={(e) => setBulkPrice(e.target.value)}
                        style={{ ...iS, width: 86, padding: "3px 6px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkDiscountedPrice}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Discounted
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        min="1"
                        max="99"
                        placeholder="% Off"
                        value={bulkDiscountPct}
                        onChange={(e) => setBulkDiscountPct(e.target.value)}
                        style={{ ...iS, width: 64, padding: "3px 6px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkPercentOff}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#dcfce7", color: "#15803d", border: "1px solid #86efac", borderRadius: 6, cursor: "pointer" }}
                      >
                        Apply % Off
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        placeholder="Stock"
                        value={bulkStock}
                        onChange={(e) => setBulkStock(e.target.value)}
                        style={{ ...iS, width: 75, padding: "3px 6px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkStock}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Stocks
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                        <input
                          type="text"
                          placeholder="Paste image link or upload →"
                          value={bulkImageUrl}
                          onChange={(e) => setBulkImageUrl(e.target.value)}
                          style={{ ...iS, width: 210, padding: "3px 28px 3px 8px", fontSize: 12 }}
                        />
                        <label
                          title="Choose image from device to apply to all variants"
                          style={{
                            position: "absolute",
                            right: 3,
                            top: "50%",
                            transform: "translateY(-50%)",
                            width: 22,
                            height: 22,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#f3f4f6",
                            border: "1px solid #d1d5db",
                            borderRadius: 4,
                            cursor: "pointer",
                            color: "#374151",
                          }}
                        >
                          <Upload size={12} />
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const res = await uploadAPI.uploadImage(file);
                                if (res?.url) {
                                  setBulkImageUrl(res.url);
                                  setProductVariants(prev => prev.map(v => ({ ...v, image: res.url, images: [res.url] })));
                                  toast.success(`Applied device image to all ${productVariants.length} variants!`);
                                }
                              } catch (err) {
                                toast.error("Upload failed: " + err.message);
                              }
                            }}
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={applyBulkImage}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 10px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Images
                      </button>
                    </div>
                  </div>
                </div>

                {/* Stock Allocation & Live Inventory Stock Limit Indicator */}
                {(() => {
                  const maxPurchased = Number(
                    selectedInventoryItem?.currentStock ??
                    product?.inventoryStock ??
                    product?.stock ??
                    selectedInventoryItem?.purchasedStock ??
                    product?.purchasedStock ??
                    form.stock ??
                    0
                  );
                  const totalAllocated = productVariants
                    .filter(v => v.isActive !== false)
                    .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
                  const remaining = maxPurchased - totalAllocated;
                  const isExceeded = maxPurchased > 0 && totalAllocated > maxPurchased;

                  return (
                    <div style={{
                      padding: "10px 16px",
                      background: isExceeded ? "#fef2f2" : "#f8fafc",
                      borderBottom: isExceeded ? "1.5px solid #fecaca" : "1px solid #e2e8f0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 12,
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Purchased From Vendor:</span>
                          <span style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>{maxPurchased} units</span>
                        </div>
                        <span style={{ color: "#cbd5e1" }}>•</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Allocated in Variants:</span>
                          <span style={{ fontSize: 13, fontWeight: 800, color: isExceeded ? "#ef4444" : "#ea580c" }}>{totalAllocated} units</span>
                        </div>
                        <span style={{ color: "#cbd5e1" }}>•</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Remaining:</span>
                          <span style={{
                            fontSize: 12,
                            fontWeight: 800,
                            color: isExceeded ? "#dc2626" : remaining === 0 ? "#16a34a" : "#0284c7",
                            background: isExceeded ? "#fee2e2" : remaining === 0 ? "#dcfce7" : "#e0f2fe",
                            padding: "2px 8px",
                            borderRadius: 12,
                          }}>
                            {isExceeded ? `Exceeded by ${totalAllocated - maxPurchased} units!` : `${remaining} units unallocated`}
                          </span>
                        </div>
                      </div>

                      {isExceeded && (
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#dc2626", display: "flex", alignItems: "center", gap: 4 }}>
                          ⚠️ Variant stock exceeds purchased stock ({maxPurchased}). Adjust to save!
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* COMBINATIONS TABLE VIEW */}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                    <thead>
                      <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontWeight: 600, fontSize: 11, textTransform: "uppercase" }}>
                        <th style={{ padding: "8px 12px", width: "16%" }}>Combination</th>
                        <th style={{ padding: "8px 12px", width: "13%", color: "#c2410c" }}>Vendor Purchase Price</th>
                        <th style={{ padding: "8px 12px", width: "12%" }}>Original Price *</th>
                        <th style={{ padding: "8px 12px", width: "15%" }}>Discounted Price</th>
                        <th style={{ padding: "8px 12px", width: "8%" }}>Stock</th>
                        <th style={{ padding: "8px 12px", width: "25%" }}>Variant Images (Multi)</th>
                        <th style={{ padding: "8px 12px", width: "9%" }}>Status</th>
                        <th style={{ padding: "8px 12px", width: 36 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {productVariants
                        .filter(v => {
                          if (selectedColorFilter !== "all") {
                            const c = getColorAttr(v);
                            if (c && c.value.toLowerCase() !== selectedColorFilter.toLowerCase()) return false;
                          }
                          if (!variantSearch.trim()) return true;
                          const s = variantSearch.toLowerCase();
                          return (
                            (v.sku || "").toLowerCase().includes(s) ||
                            (v.attributes || []).some(a => (a.value || "").toLowerCase().includes(s) || (a.name || "").toLowerCase().includes(s))
                          );
                        })
                        .map((v, idx) => {
                          const realIdx = productVariants.findIndex(orig => orig === v);
                          const isActive = v.isActive !== false;
                          const colorVal = getColorAttr(v)?.value;
                          const variantImagesList = Array.isArray(v.images) && v.images.length > 0
                            ? v.images
                            : (v.image ? [v.image] : []);

                          return (
                            <tr
                              key={realIdx}
                              style={{
                                borderBottom: "1px solid #f3f4f6",
                                background: isActive ? "#fff" : "#fafafa",
                                opacity: isActive ? 1 : 0.6,
                              }}
                            >
                              <td style={{ padding: "8px 12px" }}>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                  {(v.attributes || []).map((a, aI) => (
                                    <span
                                      key={aI}
                                      style={{
                                        fontSize: 11,
                                        fontWeight: 600,
                                        background: "#eff6ff",
                                        color: "#1d4ed8",
                                        padding: "2px 6px",
                                        borderRadius: 4,
                                        border: "1px solid #dbeafe",
                                      }}
                                    >
                                      {a.name}: {a.value}
                                    </span>
                                  ))}
                                </div>
                              </td>

                              {/* Vendor Purchase Price (Shown on Vendors Page) */}
                              <td style={{ padding: "8px 12px" }}>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Vendor AED"
                                  value={v.currentVendorPrice ?? ""}
                                  onChange={(e) => handleVariantChange(realIdx, "currentVendorPrice", e.target.value)}
                                  style={{ ...iS, width: 92, padding: "5px 8px", fontSize: 12, fontWeight: 600, borderColor: "#fdba74", background: "#fffbf5" }}
                                />
                              </td>

                              {/* Original Price (Required) */}
                              <td style={{ padding: "8px 12px" }}>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Original AED"
                                  value={v.originalPrice ?? ""}
                                  onChange={(e) => handleVariantChange(realIdx, "originalPrice", e.target.value)}
                                  style={{ ...iS, width: 96, padding: "5px 8px", fontSize: 12, fontWeight: 600 }}
                                />
                              </td>

                              {/* Discounted Price (Optional) + Live Per-Variant Preview */}
                              <td style={{ padding: "8px 12px" }}>
                                {(() => {
                                  const vOrig = Number(v.originalPrice || 0);
                                  const vDisc = v.discountedPrice !== "" && v.discountedPrice != null ? Number(v.discountedPrice) : null;
                                  const vValidDisc = vOrig > 0 && vDisc !== null && vDisc > 0 && vDisc < vOrig;
                                  const vInvalidDisc = vOrig > 0 && vDisc !== null && vDisc >= vOrig;
                                  const vPct = vValidDisc ? Math.round(((vOrig - vDisc) / vOrig) * 100) : 0;
                                  return (
                                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="Optional"
                                        value={v.discountedPrice ?? ""}
                                        onChange={(e) => handleVariantChange(realIdx, "discountedPrice", e.target.value)}
                                        style={{
                                          ...iS,
                                          width: 96,
                                          padding: "5px 8px",
                                          fontSize: 12,
                                          borderColor: vInvalidDisc ? "#ef4444" : vValidDisc ? "#16a34a" : "#d1d5db",
                                        }}
                                      />
                                      {vValidDisc && (
                                        <div style={{ display: "flex", alignItems: "baseline", gap: 4, fontSize: 10, whiteSpace: "nowrap" }}>
                                          <span style={{ fontWeight: 800, color: "#15803d" }}>↓{vPct}%</span>
                                          <span style={{ color: "#9ca3af", textDecoration: "line-through" }}>{vOrig}</span>
                                          <span style={{ fontWeight: 700, color: "#111827" }}>AED {vDisc}</span>
                                        </div>
                                      )}
                                      {vInvalidDisc && (
                                        <span style={{ fontSize: 10, fontWeight: 700, color: "#dc2626" }}>
                                          Must be &lt; {vOrig}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>

                              {/* Stock */}
                              <td style={{ padding: "8px 12px" }}>
                                <input
                                  type="number"
                                  min="0"
                                  value={v.currentStock ?? ""}
                                  onChange={(e) => handleVariantChange(realIdx, "currentStock", e.target.value)}
                                  style={{ ...iS, width: 85, padding: "5px 8px", fontSize: 12 }}
                                />
                              </td>

                              {/* Variant Image (Multi-image support for device upload or link) */}
                              <td style={{ padding: "8px 12px" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                  {/* Thumbnails of all images attached to this variant */}
                                  {variantImagesList.length > 0 ? (
                                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                      {variantImagesList.map((imgUrl, imgIdx) => (
                                        <div
                                          key={imgIdx}
                                          style={{
                                            position: "relative",
                                            width: 34,
                                            height: 34,
                                            flexShrink: 0,
                                            borderRadius: 6,
                                            overflow: "visible",
                                          }}
                                        >
                                          <img
                                            src={imgUrl}
                                            alt={`variant-img-${imgIdx}`}
                                            style={{
                                              width: "100%",
                                              height: "100%",
                                              borderRadius: 6,
                                              objectFit: "cover",
                                              border: imgIdx === 0 ? "2px solid #f97316" : "1px solid #d1d5db",
                                            }}
                                            title={imgIdx === 0 ? "Primary Variant Image" : `Variant Image #${imgIdx + 1}`}
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveVariantImage(realIdx, imgIdx)}
                                            title="Remove this image"
                                            style={{
                                              position: "absolute",
                                              top: -4,
                                              right: -4,
                                              width: 14,
                                              height: 14,
                                              borderRadius: "50%",
                                              background: "#ef4444",
                                              color: "#fff",
                                              border: "none",
                                              display: "flex",
                                              alignItems: "center",
                                              justifyContent: "center",
                                              fontSize: 9,
                                              cursor: "pointer",
                                              lineHeight: 1,
                                              zIndex: 2,
                                            }}
                                          >
                                            ✕
                                          </button>
                                        </div>
                                      ))}
                                      <span style={{ fontSize: 11, color: "#9ca3af", fontWeight: 500 }}>
                                        ({variantImagesList.length} image{variantImagesList.length > 1 ? "s" : ""})
                                      </span>

                                      {/* Copy to all [Color] one-click button */}
                                      {colorVal && (
                                        <button
                                          type="button"
                                          onClick={() => copyVariantImagesToColor(colorVal, variantImagesList)}
                                          title={`Copy these ${variantImagesList.length} image(s) to all "${colorVal}" variants`}
                                          style={{
                                            fontSize: 10,
                                            fontWeight: 700,
                                            color: "#ea580c",
                                            background: "#fff7ed",
                                            border: "1px solid #fed7aa",
                                            borderRadius: 4,
                                            padding: "2px 6px",
                                            cursor: "pointer",
                                          }}
                                        >
                                          ⚡ Copy to all "{colorVal}"
                                        </button>
                                      )}
                                    </div>
                                  ) : null}

                                  {/* Input row: Paste URL (Enter to add) + Multi-file upload */}
                                  <div style={{ position: "relative", minWidth: 220, display: "flex", alignItems: "center" }}>
                                    <input
                                      type="text"
                                      placeholder="Paste URL (press Enter to add) →"
                                      defaultValue=""
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          if (e.target.value && e.target.value.trim()) {
                                            handleAddVariantImageUrl(realIdx, e.target.value.trim());
                                            e.target.value = "";
                                          }
                                        }
                                      }}
                                      onBlur={(e) => {
                                        if (e.target.value && e.target.value.trim()) {
                                          handleAddVariantImageUrl(realIdx, e.target.value.trim());
                                          e.target.value = "";
                                        }
                                      }}
                                      style={{
                                        ...iS,
                                        width: "100%",
                                        padding: "5px 36px 5px 8px",
                                        fontSize: 12,
                                        textOverflow: "ellipsis",
                                      }}
                                    />
                                    <label
                                      title="Upload one or multiple images from device"
                                      style={{
                                        position: "absolute",
                                        right: 3,
                                        top: "50%",
                                        transform: "translateY(-50%)",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        width: 28,
                                        height: 24,
                                        borderRadius: 4,
                                        background: variantUploadingIdx === realIdx ? "#fed7aa" : "#f3f4f6",
                                        border: "1px solid #d1d5db",
                                        cursor: variantUploadingIdx === realIdx ? "not-allowed" : "pointer",
                                        color: "#374151",
                                      }}
                                    >
                                      {variantUploadingIdx === realIdx ? (
                                        <Spinner size={12} />
                                      ) : (
                                        <Upload size={12} />
                                      )}
                                      <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        style={{ display: "none" }}
                                        disabled={variantUploadingIdx === realIdx}
                                        onChange={(e) => handleVariantFileUpload(realIdx, e)}
                                      />
                                    </label>
                                  </div>
                                </div>
                              </td>

                              <td style={{ padding: "8px 12px" }}>
                                <button
                                  type="button"
                                  onClick={() => handleVariantChange(realIdx, "isActive", !isActive)}
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: "3px 8px",
                                    borderRadius: 12,
                                    border: isActive ? "1px solid #86efac" : "1px solid #d1d5db",
                                    background: isActive ? "#f0fdf4" : "#f3f4f6",
                                    color: isActive ? "#166534" : "#6b7280",
                                    cursor: "pointer",
                                  }}
                                >
                                  {isActive ? "ACTIVE" : "INACTIVE"}
                                </button>
                              </td>

                              <td style={{ padding: "8px 12px" }}>
                                <button
                                  type="button"
                                  onClick={() => removeVariant(realIdx)}
                                  title="Exclude this variant combination"
                                  style={{
                                    background: "none",
                                    border: "none",
                                    color: "#ef4444",
                                    cursor: "pointer",
                                    padding: 4,
                                    display: "flex",
                                  }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                {/* Table Footer Summary */}
                <div style={{
                  padding: "10px 16px",
                  background: "#f9fafb",
                  borderTop: "1px solid #e5e7eb",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: 12,
                  color: "#4b5563",
                }}>
                  <div>
                    {(() => {
                      const maxPurchased = Number(
                        selectedInventoryItem?.purchasedStock ??
                        selectedInventoryItem?.currentStock ??
                        product?.purchasedStock ??
                        product?.stock ??
                        form.stock ??
                        0
                      );
                      const totalAllocated = productVariants
                        .filter(v => v.isActive !== false)
                        .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
                      const isOver = maxPurchased > 0 && totalAllocated > maxPurchased;
                      return (
                        <>
                          <span>Total Variants: <strong>{productVariants.length}</strong></span>
                          <span style={{ margin: "0 8px" }}>•</span>
                          <span>
                            Allocated Stock:{" "}
                            <strong style={{ color: isOver ? "#ef4444" : "#111827" }}>
                              {totalAllocated}
                            </strong>{" "}
                            / <strong>{maxPurchased}</strong> units purchased
                          </span>
                          {isOver && (
                            <span style={{ marginLeft: 8, color: "#dc2626", fontWeight: 700 }}>
                              (Exceeded by {totalAllocated - maxPurchased} units)
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const newSku = `${selectedInventoryItem?.sku || "SKU"}-CUSTOM-${productVariants.length + 1}`;
                      const baseOrig = form.originalPrice || form.price || "";
                      const baseDisc = form.discountedPrice || "";
                      setProductVariants(prev => [
                        ...prev,
                        syncVariantDerivedPrices({
                          sku: newSku,
                          attributes: [{ name: "Custom", value: `Option ${productVariants.length + 1}` }],
                          combinationKey: `custom:option-${productVariants.length + 1}`,
                          originalPrice: baseOrig ? String(baseOrig) : "",
                          discountedPrice: baseDisc ? String(baseDisc) : "",
                          currentStock: form.stock ? String(form.stock) : "10",
                          image: images[0] || "",
                          images: images[0] ? [images[0]] : [],
                          warehouse: form.warehouse || "",
                          isActive: true,
                        })
                      ]);
                    }}
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: "#16a34a",
                      background: "#f0fdf4",
                      border: "1px solid #bbf7d0",
                      borderRadius: 6,
                      padding: "4px 10px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Plus size={12} /> Add Single Custom Variant
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
              <div>
                <p style={{ ...lS, fontWeight: 700, margin: 0, fontSize: 13, color: "#111827" }}>
                  Product Standard Image
                </p>
                <p style={{ margin: "2px 0 0 0", fontSize: 12, color: "#6b7280" }}>
                  The primary photo shown on the store catalog. If no custom image is uploaded here, a random image from your uploaded variant combinations is automatically selected!
                </p>
              </div>

              {/* Action buttons if custom image or random image */}
              {images.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setImages([])}
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: "4px 10px",
                    background: "#eff6ff",
                    color: "#2563eb",
                    border: "1px solid #bfdbfe",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                  title="Clear custom images and use auto-selected random variant image instead"
                >
                  ↺ Reset & Use Random Variant Photo
                </button>
              ) : allVariantImages.length > 0 ? (
                <button
                  type="button"
                  onClick={pickAnotherRandomImage}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "4px 10px",
                    background: "#fff7ed",
                    color: "#ea580c",
                    border: "1px solid #fed7aa",
                    borderRadius: 6,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                  title="Pick another random image from uploaded variant photos"
                >
                  🎲 Pick Another Random Image ({allVariantImages.length} available)
                </button>
              ) : null}
            </div>

            {/* Standard Image Banner / Preview */}
            {images.length > 0 ? (
              /* Case 1: Custom Standard Image(s) Provided */
              <div style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: 12,
                marginBottom: 12,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div style={{
                    position: "relative",
                    width: 72,
                    height: 72,
                    borderRadius: 8,
                    overflow: "hidden",
                    border: "2px solid #2563eb",
                    boxShadow: "0 2px 6px rgba(37,99,235,0.2)",
                    flexShrink: 0,
                  }}>
                    <img src={images[0]} alt="Custom Standard" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <span style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: "rgba(37,99,235,0.9)",
                      color: "#fff",
                      fontSize: 8,
                      fontWeight: 800,
                      textAlign: "center",
                      padding: "1px 0",
                      textTransform: "uppercase",
                    }}>
                      Primary
                    </span>
                  </div>

                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#1e293b" }}>
                        Custom Standard Image
                      </span>
                      <span style={{ fontSize: 10, background: "#dbeafe", color: "#1e40af", padding: "1px 6px", borderRadius: 4, fontWeight: 700 }}>
                        Active Override
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 11, color: "#64748b" }}>
                      This custom photo will be used as the standard catalog image. ({images.length} custom image{images.length > 1 ? "s" : ""} uploaded)
                    </p>
                  </div>
                </div>

                {/* Additional custom images row if multiple */}
                {images.length > 1 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10, paddingTop: 10, borderTop: "1px dashed #e2e8f0" }}>
                    {images.map((url, idx) => (
                      <div key={idx} style={{ position: "relative", width: 50, height: 50, borderRadius: 6, overflow: "hidden", border: idx === 0 ? "2px solid #2563eb" : "1px solid #cbd5e1" }}>
                        <img src={url} alt={`img-${idx}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          style={{ position: "absolute", top: 2, right: 2, width: 16, height: 16, borderRadius: "50%", background: "rgba(0,0,0,0.6)", border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : allVariantImages.length > 0 ? (
              /* Case 2: Auto-selected Random Image from Variants */
              <div style={{
                background: "#fff7ed",
                border: "1px solid #fed7aa",
                borderRadius: 10,
                padding: 12,
                marginBottom: 12,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div style={{
                    position: "relative",
                    width: 72,
                    height: 72,
                    borderRadius: 8,
                    overflow: "hidden",
                    border: "2px solid #ea580c",
                    boxShadow: "0 2px 6px rgba(234,88,12,0.2)",
                    flexShrink: 0,
                  }}>
                    <img
                      src={randomImageSelection || allVariantImages[0]}
                      alt="Random Standard"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <span style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: "rgba(234,88,12,0.9)",
                      color: "#fff",
                      fontSize: 8,
                      fontWeight: 800,
                      textAlign: "center",
                      padding: "1px 0",
                      textTransform: "uppercase",
                    }}>
                      Random
                    </span>
                  </div>

                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#9a3412" }}>
                        🎲 Auto-Selected Standard Image (Random variant photo)
                      </span>
                      <span style={{ fontSize: 10, background: "#ffedd5", color: "#c2410c", padding: "1px 6px", borderRadius: 4, fontWeight: 700 }}>
                        Auto-Synced
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 11, color: "#7c2d12" }}>
                      Automatically picked from your {allVariantImages.length} variant photo{allVariantImages.length > 1 ? "s" : ""}. It will be saved as the product's standard display image.
                    </p>
                    <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
                      <button
                        type="button"
                        onClick={pickAnotherRandomImage}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: "3px 8px",
                          background: "#fff",
                          border: "1px solid #f97316",
                          color: "#ea580c",
                          borderRadius: 5,
                          cursor: "pointer",
                        }}
                      >
                        🎲 Pick Another Random Image
                      </button>
                      <span style={{ fontSize: 11, color: "#9a3412" }}>
                        Or upload below if you need a specific photo.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Case 3: No images yet anywhere */
              <div style={{
                background: "#f9fafb",
                border: "1px dashed #d1d5db",
                borderRadius: 10,
                padding: "10px 14px",
                marginBottom: 12,
                fontSize: 12,
                color: "#6b7280",
              }}>
                ℹ️ No images uploaded yet. Upload images in the Combinations Table above (a random photo will automatically become the standard catalog image), or upload a specific standard image below.
              </div>
            )}

            {/* Custom Upload / URL Controls */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              {/* Upload from Device */}
              <label style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 12, fontWeight: 600, color: "#374151", cursor: uploadingImage ? "not-allowed" : "pointer", background: "#fff" }}>
                {uploadingImage ? <Spinner size={13} /> : <Upload size={13} />}
                <span>{images.length > 0 ? "Upload Additional Image" : "Upload Custom Standard Image"}</span>
                <input type="file" multiple accept="image/*" style={{ display: "none" }} onChange={handleFiles} disabled={uploadingImage} />
              </label>

              {/* Paste Image URL Link */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="url"
                  placeholder="Or paste custom image URL..."
                  value={imageLinkInput}
                  onChange={(e) => setImageLinkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddImageLink();
                    }
                  }}
                  style={{ ...iS, width: 230, padding: "6px 10px", fontSize: 12 }}
                />
                <button
                  type="button"
                  onClick={handleAddImageLink}
                  style={{ padding: "6px 12px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
                >
                  + Add Link
                </button>
              </div>

              <span style={{ fontSize: 12, color: "#9ca3af" }}>
                {images.length > 0 ? `${images.length} custom image(s) set` : "No custom override"}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, padding: "16px 24px", borderTop: "1px solid #e5e7eb", background: "#f3f4f6" }}>
          <button onClick={onClose} style={{ padding: "8px 20px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", fontSize: 13, fontWeight: 500, color: "#374151", cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
          <button onClick={handleSubmit} disabled={loading || uploadingImage} style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: (loading || uploadingImage) ? "#fdba74" : "#f97316", fontSize: 13, fontWeight: 600, color: "#fff", cursor: (loading || uploadingImage) ? "not-allowed" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 6 }}>
            {loading && <Spinner size={14} color="#fff" />}
            {isEdit ? "Save Changes" : "Add Product"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
//  Delete Confirmation Modal
// ─────────────────────────────────────────────────
function DeleteModal({ product, onClose, onConfirm, loading }) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.45)" }} onClick={onClose} />
      <div style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: 400, margin: "0 16px", background: "#fff", borderRadius: 16, boxShadow: "0 20px 60px rgba(0,0,0,0.2)", padding: "28px 28px 20px", textAlign: "center" }}>
        <div style={{ width: 52, height: 52, borderRadius: "50%", background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}><Trash2 size={22} color="#ef4444" /></div>
        <h3 style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 700, color: "#111827" }}>Delete Product?</h3>
        <p style={{ margin: "0 0 24px", fontSize: 13, color: "#6b7280" }}>This will soft-delete <strong>{product.name}</strong> and hide it from the store.</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button onClick={onClose} style={{ padding: "9px 22px", borderRadius: 9, border: "1px solid #d1d5db", background: "#fff", fontSize: 13, fontWeight: 500, color: "#374151", cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
          <button onClick={onConfirm} disabled={loading} style={{ padding: "9px 22px", borderRadius: 9, border: "none", background: loading ? "#fca5a5" : "#ef4444", fontSize: 13, fontWeight: 600, color: "#fff", cursor: loading ? "not-allowed" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 6 }}>
            {loading && <Spinner size={14} color="#fff" />} Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
//  Main Products Page
// ─────────────────────────────────────────────────
export default function Products() {
  // ── State ──
  const [search, setSearch] = useState("");
  const [categoriesData, setCategoriesData] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [subcategoryFilter, setSubcategoryFilter] = useState("All Subcategories");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const location = useLocation();
  const [selectedProduct, setSelectedProduct] = useState(null); // { id, raw }
  const [showAddModal, setShowAddModal] = useState(false);
  const [initialInventoryId, setInitialInventoryId] = useState(null);

  useEffect(() => {
    if (location.state?.addInventoryId) {
      setInitialInventoryId(location.state.addInventoryId);
      setShowAddModal(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [expandedVariants, setExpandedVariants] = useState({});
  const [openMenuId, setOpenMenuId] = useState(null);
  const [actionMenuStyle, setActionMenuStyle] = useState({});
  const [exporting, setExporting] = useState(false);
  const menuRef = useRef(null);

  // ── API hooks ──
  const { products: raw, total, loading, error, params, updateParams, goToPage, refetch } = useProducts({ includeInactive: "true" });
  const { deleteProduct, updateProduct, loading: deleteLoading } = useProductMutations({ onSuccess: () => { setDeletingProduct(null); refetch(); } });

  const handleRealtimeListRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  useRealtimeProducts({
    onCreated: handleRealtimeListRefresh,
    onUpdated: handleRealtimeListRefresh,
    onDeleted: handleRealtimeListRefresh,
  });

  useRealtimeInventory(handleRealtimeListRefresh);

  const handleToggleStatus = async (product, newIsActive) => {
    try {
      await updateProduct(product.id || product._id, { isActive: newIsActive });
      toast.success(newIsActive ? `Product "${product.name}" approved & published` : `Product "${product.name}" marked inactive`);
      refetch();
    } catch (err) {
      toast.error(err.message || "Failed to update product status");
    }
  };

  // Normalise backend → UI shape
  const products = raw.map(normalise);

  // Load live categories
  useEffect(() => {
    categoriesAPI.getAll()
      .then((res) => {
        const cats = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const activeCats = cats.filter(c => c.isActive !== false && c.status !== "disabled" && c.status !== "inactive");
        setCategoriesData(activeCats);
      })
      .catch(() => { });
  }, []);

  // ── Category & Subcategory Filter Options ──
  const categoryOptions = [
    "All Categories",
    ...Array.from(new Set(categoriesData.filter(c => c.isActive !== false && c.status !== "disabled" && c.status !== "inactive").map(c => c.name).filter(Boolean)))
  ];

  const selectedCatForFilter = categoriesData.find(c => c.name?.toLowerCase() === categoryFilter?.toLowerCase());
  const subsFromCat = (selectedCatForFilter?.subCategories || [])
    .filter(sc => sc.isActive !== false && sc.status !== "disabled" && sc.status !== "inactive")
    .map(sc => sc.name);
  const subsFromProds = products
    .filter(p => categoryFilter === "All Categories" || p.category === categoryFilter)
    .map(p => p.subCategory)
    .filter(Boolean);
  const subcategoryOptions = [
    "All Subcategories",
    ...Array.from(new Set([...subsFromCat, ...subsFromProds]))
  ];

  const handleCategoryFilterChange = (val) => {
    setCategoryFilter(val);
    setSubcategoryFilter("All Subcategories");
  };

  // ── Derived filter values applied CLIENT-SIDE for instant UX ──
  const statusMap = { "All Status": null, "Approved": "approved", "Pending": "pending", "Out of Stock": "out-of-stock" };
  const filtered = products.filter(p => {
    const ms = statusMap[statusFilter];
    return (
      String(p.name || "").toLowerCase().includes(String(search || "").toLowerCase()) &&
      (categoryFilter === "All Categories" || p.category === categoryFilter) &&
      (subcategoryFilter === "All Subcategories" || (p.subCategory && String(p.subCategory).toLowerCase() === String(subcategoryFilter).toLowerCase())) &&
      (ms === null || p.status === ms)
    );
  });

  // ── Stats ──
  const activeListings = products.filter(p => p.status === "approved").length;
  const pendingCount = products.filter(p => p.status === "pending").length;
  const outOfStock = products.filter(p => p.stock === 0).length;

  // Close context menu on outside click
  useEffect(() => {
    const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenuId(null); };
    const closeOnScroll = () => setOpenMenuId(null);
    document.addEventListener("mousedown", h);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeOnScroll);
    return () => {
      document.removeEventListener("mousedown", h);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeOnScroll);
    };
  }, []);

  // ── Debounce search → push to API ──
  useEffect(() => {
    const t = setTimeout(() => updateParams({ search }), 350);
    return () => clearTimeout(t);
  }, [search]);

  const statusPillStyle = (s) => {
    if (s === "approved") return { background: "#10b981", color: "#fff", fontWeight: 700 };
    if (s === "pending") return { background: "#f59e0b", color: "#fff", fontWeight: 700 };
    if (s === "out-of-stock") return { background: "#374151", color: "#fff", fontWeight: 700 };
    return { background: "#f1f5f9", color: "#1e293b", border: "1px solid #cbd5e1", fontWeight: 700 };
  };
  const stockStyle = (n) => {
    if (n === 0) return { color: "#ef4444", fontWeight: 700 };
    if (n < 50) return { color: "#f97316", fontWeight: 700 };
    return { color: "#10b981", fontWeight: 700 };
  };

  const menuItem = (color = "#374151") => ({
    display: "flex", width: "100%", alignItems: "center", gap: 9, padding: "9px 14px", fontSize: 12, color, background: "none", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit",
  });

  const statusOptions = ["All Status", "Approved", "Pending", "Out of Stock"];

  const exportProducts = async () => {
    setExporting(true);
    try {
      const data = await productsAPI.getAll({
        includeInactive: "true",
        search,
        page: 1,
        limit: 10000,
      });
      const exportRows = (data.products ?? [])
        .map(normalise)
        .filter((product) => {
          const status = statusMap[statusFilter];
          return (
            (categoryFilter === "All Categories" || product.category === categoryFilter) &&
            (subcategoryFilter === "All Subcategories" || (product.subCategory && product.subCategory.toLowerCase() === subcategoryFilter.toLowerCase())) &&
            (status === null || product.status === status)
          );
        });
      const columns = ["Product ID", "Name", "SKU", "Category", "Subcategory", "Vendor", "Original Price", "Selling / Discounted Price", "Discount %", "Stock", "Status", "Active", "Created At"];
      const rows = exportRows.map((product) => [
        product.id,
        product.name,
        product.sku,
        product.category,
        product.subCategory || "",
        product.vendor,
        product.originalPrice ?? product.price,
        product.price,
        product.discountPercent ? `${product.discountPercent}%` : "0%",
        product.stock,
        product.status,
        product.isActive ? "Yes" : "No",
        product.createdAt ? new Date(product.createdAt).toLocaleString() : "",
      ]);
      const csv = [columns, ...rows].map((row) => row.map(escapeCSV).join(",")).join("\r\n");
      const blobUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
      toast.success(`Exported ${exportRows.length} product${exportRows.length === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(err.message || "Unable to export products");
    } finally {
      setExporting(false);
    }
  };

  // ── If viewing a product detail ──
  if (selectedProduct) {
    return (
      <>
        <style>{globalCSS}</style>
        {editingProduct && (
          <ProductFormModal
            product={editingProduct}
            onClose={() => setEditingProduct(null)}
            onSuccess={(updated) => {
              setEditingProduct(null);
              toast.success("Product updated successfully");
              if (updated) {
                setSelectedProduct(prev => prev ? { ...prev, raw: updated } : null);
              }
              refetch();
            }}
          />
        )}
        {deletingProduct && (
          <DeleteModal
            product={deletingProduct}
            loading={deleteLoading}
            onClose={() => setDeletingProduct(null)}
            onConfirm={async () => {
              try {
                await deleteProduct(deletingProduct.id || deletingProduct._id);
                toast.success("Product deleted successfully");
                setSelectedProduct(null);
                setDeletingProduct(null);
                refetch();
              } catch (err) {
                toast.error(err.message || "Failed to delete product");
              }
            }}
          />
        )}
        <ProductDetailsPage
          productId={selectedProduct.id}
          rawProduct={selectedProduct.raw}
          onBack={() => setSelectedProduct(null)}
          onEdit={(p) => {
            const prod = p || (selectedProduct.raw ? normalise(selectedProduct.raw) : selectedProduct);
            setEditingProduct(prod);
          }}
          onDelete={(p) => {
            const prod = p || (selectedProduct.raw ? normalise(selectedProduct.raw) : selectedProduct);
            setDeletingProduct(prod);
          }}
          onToggleStatus={async (p, newStatus) => {
            await handleToggleStatus(p, newStatus);
            setSelectedProduct(prev => prev ? { ...prev, raw: { ...prev.raw, isActive: newStatus } } : null);
          }}
        />
      </>
    );
  }

  return (
    <>
      <style>{globalCSS}</style>
      <div className="page-wrap" style={{ background: "#f3f4f6", minHeight: "100vh", padding: "28px 32px" }}>

        {/* Modals */}
        {showAddModal && (
          <ProductFormModal
            initialInventoryId={initialInventoryId}
            onClose={() => { setShowAddModal(false); setInitialInventoryId(null); }}
            onSuccess={() => { setShowAddModal(false); setInitialInventoryId(null); refetch(); }}
          />
        )}
        {editingProduct && (
          <ProductFormModal
            product={editingProduct}
            onClose={() => setEditingProduct(null)}
            onSuccess={() => {
              setEditingProduct(null);
              toast.success("Product updated successfully");
              refetch();
            }}
          />
        )}
        {deletingProduct && (
          <DeleteModal
            product={deletingProduct}
            loading={deleteLoading}
            onClose={() => setDeletingProduct(null)}
            onConfirm={async () => {
              try {
                await deleteProduct(deletingProduct.id || deletingProduct._id);
                toast.success("Product deleted successfully");
                setDeletingProduct(null);
                refetch();
              } catch (err) {
                toast.error(err.message || "Failed to delete product");
              }
            }}
          />
        )}

        {/* Header */}
        <div className="page-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: "#111827" }}>Products</h1>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9ca3af" }}>Manage product listings and inventory</p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="export-btn" onClick={exportProducts} disabled={exporting}>
              {exporting ? <Spinner size={15} /> : <Download size={15} />}
              {exporting ? "Exporting..." : "Export"}
            </button>
            <button onClick={() => setShowAddModal(true)} style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 20px", border: "none", borderRadius: 9, background: "#f97316", fontSize: 13, fontWeight: 600, color: "#fff", cursor: "pointer", fontFamily: "inherit" }}><Plus size={15} /> Add Product</button>
          </div>
        </div>

        {/* Error banner */}
        {error && <ErrorBanner message={error} onRetry={refetch} />}

        {/* KPI cards */}
        <div className="kpi-list-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16, marginBottom: 24 }}>
          {[
            { label: "Total Products", val: loading ? "—" : total, icon: <Package size={20} color="#fff" />, bg: "#f97316", valColor: "#111827" },
            { label: "Active Listings", val: loading ? "—" : activeListings, icon: <CheckCircle size={20} color="#fff" />, bg: "#10b981", valColor: "#10b981" },
            { label: "Pending Approval", val: loading ? "—" : pendingCount, icon: <AlertCircle size={20} color="#fff" />, bg: "#f59e0b", valColor: "#f97316" },
            { label: "Out of Stock", val: loading ? "—" : outOfStock, icon: <XCircle size={20} color="#fff" />, bg: "#ef4444", valColor: "#ef4444" },
          ].map(k => (
            <div key={k.label} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: "20px 22px", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                <div>
                  <p style={{ margin: "0 0 6px", fontSize: 13, color: "#6b7280" }}>{k.label}</p>
                  <p style={{ margin: 0, fontSize: 35, fontWeight: 700, color: k.valColor, lineHeight: 1 }}>
                    {loading ? <Spinner /> : k.val}
                  </p>
                </div>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: k.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{k.icon}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Table card (Item 61: minHeight 420px prevents menu clipping on 1-item tables) */}
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, boxShadow: "0 1px 3px rgba(0,0,0,0.05)", minHeight: "420px" }}>
          {/* Toolbar */}
          <div style={{ padding: "16px 24px", borderBottom: "1px solid #e5e7eb" }}>
            <div className="toolbar-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "#111827", whiteSpace: "nowrap" }}>
                All Products
                <span style={{ marginLeft: 8, fontSize: 13, fontWeight: 400, color: "#f97316" }}>({filtered.length} of {total})</span>
              </h2>
              <div className="filters-wrap" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#9ca3af", pointerEvents: "none" }} />
                  <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products..." className="search-input" style={{ paddingLeft: 32, paddingRight: 14, paddingTop: 8, paddingBottom: 8, border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, width: 210, fontFamily: "inherit", background: "#fff", color: "#374151" }} />
                </div>
                <CustomDropdown value={categoryFilter} onChange={handleCategoryFilterChange} options={categoryOptions} minWidth={160} />
                {subcategoryOptions.length > 1 && (
                  <CustomDropdown value={subcategoryFilter} onChange={setSubcategoryFilter} options={subcategoryOptions} minWidth={160} />
                )}
                <CustomDropdown value={statusFilter} onChange={setStatusFilter} options={statusOptions} minWidth={140} />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="table-scroll" style={{ overflowX: "auto", minHeight: "360px", paddingBottom: "110px" }}>
            <table className="prod-table" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <colgroup>
                <col style={{ width: "24%" }} /><col style={{ width: "12%" }} /><col style={{ width: "14%" }} /><col style={{ width: "12%" }} /><col style={{ width: "14%" }} /><col style={{ width: "9%" }} /><col style={{ width: "10%" }} /><col style={{ width: "5%" }} />
              </colgroup>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  {["Product", "SKU", "Category / Subcategory", "Vendor", "Price", "Stock", "Status", "Actions"].map(h => (
                    <th key={h} style={{ padding: "12px 12px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={8} style={{ textAlign: "center", padding: "48px 0" }}><Spinner size={24} /></td></tr>
                )}
                {!loading && filtered.map((product) => {
                  const ps = statusPillStyle(product.status);
                  const sc = stockStyle(product.stock);
                  const pVariants = Array.isArray(product.variants) ? product.variants : [];
                  const hasVariantsToShow = pVariants.length > 0 && (
                    pVariants.length > 1 ||
                    (Array.isArray(pVariants[0]?.attributes) && pVariants[0].attributes.length > 0)
                  );
                  const isExpanded = hasVariantsToShow && Boolean(expandedVariants[product.id]);
                  const activeSellingPrices = pVariants
                    .filter(v => v.isActive !== false)
                    .map(v => Number(v.sellingPrice || 0))
                    .filter(n => n > 0);
                  const minSell = activeSellingPrices.length > 0 ? Math.min(...activeSellingPrices) : Number(product.price || 0);
                  const maxSell = activeSellingPrices.length > 0 ? Math.max(...activeSellingPrices) : minSell;
                  const hasPriceRange = hasVariantsToShow && maxSell > minSell;

                  return (
                    <Fragment key={product.id}>
                      <tr style={{ borderBottom: isExpanded ? "none" : "1px solid #f3f4f6", transition: "background .12s", background: hasVariantsToShow ? "#fcfcfd" : undefined }} onMouseEnter={e => e.currentTarget.style.background = "#f9fafb"} onMouseLeave={e => e.currentTarget.style.background = hasVariantsToShow ? "#fcfcfd" : ""}>
                        <td style={{ padding: "14px 12px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            {hasVariantsToShow && (
                              <button
                                type="button"
                                onClick={() => setExpandedVariants(prev => ({ ...prev, [product.id]: !prev[product.id] }))}
                                title={isExpanded ? "Hide variants" : "Show all variants"}
                                style={{
                                  width: 24,
                                  height: 24,
                                  borderRadius: 6,
                                  border: isExpanded ? "1px solid #f97316" : "1px solid #e5e7eb",
                                  background: isExpanded ? "#fff7ed" : "#fff",
                                  color: isExpanded ? "#ea580c" : "#374151",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  cursor: "pointer",
                                  flexShrink: 0,
                                }}
                              >
                                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                              </button>
                            )}
                            <img
                              src={product.image}
                              alt={product.name}
                              onError={(e) => { e.currentTarget.src = "https://placehold.co/300x300?text=No+Image"; }}
                              style={{ width: 46, height: 46, borderRadius: 10, objectFit: "cover", flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{product.name}</div>
                              {hasVariantsToShow && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedVariants(prev => ({ ...prev, [product.id]: !prev[product.id] }))}
                                  style={{
                                    marginTop: 4,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    padding: "2px 9px",
                                    borderRadius: 999,
                                    border: isExpanded ? "1px solid #f97316" : "1px solid #fed7aa",
                                    background: isExpanded ? "#f97316" : "#fff7ed",
                                    color: isExpanded ? "#fff" : "#c2410c",
                                    cursor: "pointer",
                                  }}
                                >
                                  {pVariants.length} {pVariants.length === 1 ? "Variant" : "Variants"} {isExpanded ? "▴" : "▾"}
                                </button>
                              )}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: "14px 12px" }}><span style={{ background: "#f1f5f9", borderRadius: 6, padding: "2px 8px", fontFamily: "monospace", fontSize: 11, color: "#64748b" }}>{product.sku}</span></td>
                        <td style={{ padding: "14px 12px", fontSize: 13, color: "#6b7280" }}>
                          <div style={{ fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {product.category}
                          </div>
                          {product.subCategory ? (
                            <div style={{ marginTop: 3 }}>
                              <span style={{
                                display: "inline-block",
                                background: "#fff7ed",
                                border: "1px solid #fed7aa",
                                color: "#c2410c",
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "1px 8px",
                                borderRadius: 9999,
                                maxWidth: 140,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}>
                                {product.subCategory}
                              </span>
                            </div>
                          ) : null}
                        </td>
                        <td style={{ padding: "14px 12px", fontSize: 13, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{product.vendor}</td>
                        <td style={{ padding: "14px 12px", fontSize: 14, fontWeight: 600, color: "#111827", whiteSpace: "nowrap", minWidth: "130px" }}>
                          {hasPriceRange ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                              <span>AED {minSell.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} – {maxSell.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              <span style={{ fontSize: 11, color: "#6b7280", fontWeight: 500 }}>Per-variant pricing</span>
                            </div>
                          ) : product.originalPrice && product.originalPrice > product.price ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                              <span>AED {Number(product.price || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11 }}>
                                <span style={{ color: "#15803d", fontWeight: 800 }}>↓{product.discountPercent}%</span>
                                <span style={{ color: "#9ca3af", textDecoration: "line-through", fontWeight: 500 }}>
                                  AED {Number(product.originalPrice).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                            </div>
                          ) : (
                            `AED ${Number(product.price || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          )}
                        </td>
                        <td style={{ padding: "14px 12px", whiteSpace: "nowrap", minWidth: "70px" }}><span style={{ fontSize: 14, ...sc }}>{product.stock}</span></td>
                        <td style={{ padding: "14px 12px" }}>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(product, !product.isActive)}
                            title={`Click to ${product.isActive ? "Deactivate" : "Approve & Activate"}`}
                            style={{
                              ...ps,
                              borderRadius: 9999,
                              padding: "3px 12px",
                              fontSize: 11,
                              fontWeight: 600,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              border: "none",
                              cursor: "pointer",
                              transition: "opacity .15s",
                            }}
                            onMouseEnter={e => e.currentTarget.style.opacity = "0.85"}
                            onMouseLeave={e => e.currentTarget.style.opacity = "1"}
                          >
                            {product.status}
                          </button>
                        </td>
                        <td style={{ padding: "14px 12px" }}>
                          <div style={{ position: "relative" }} ref={openMenuId === product.id ? menuRef : null}>
                            <button
                              className="three-dots-btn"
                              onClick={(e) => {
                                if (openMenuId === product.id) {
                                  setOpenMenuId(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuWidth = 185;
                                const menuEstHeight = 185;
                                const topHeaderSafe = 84;
                                const spaceBelow = window.innerHeight - rect.bottom;
                                const spaceAbove = rect.top - topHeaderSafe;
                                const openUpward = spaceBelow < menuEstHeight && spaceAbove >= menuEstHeight;
                                const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
                                setActionMenuStyle({
                                  position: "fixed",
                                  left,
                                  width: menuWidth,
                                  zIndex: 99999,
                                  ...(openUpward
                                    ? { bottom: window.innerHeight - rect.top + 6 }
                                    : { top: Math.max(topHeaderSafe, rect.bottom + 6) }),
                                });
                                setOpenMenuId(product.id);
                              }}
                            >
                              <MoreVertical size={16} />
                            </button>
                            {openMenuId === product.id && (
                              <div style={{ ...actionMenuStyle, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, boxShadow: "0 10px 30px rgba(0,0,0,.14)", padding: "4px 0" }}>
                                <button onClick={() => { setOpenMenuId(null); setSelectedProduct({ id: product.id, raw: product }); }} onMouseEnter={e => e.currentTarget.style.background = "#f3f4f6"} onMouseLeave={e => e.currentTarget.style.background = ""} style={menuItem()}><Eye size={13} color="#9ca3af" /> View Details</button>
                                <button onClick={() => { setOpenMenuId(null); setEditingProduct(product); }} onMouseEnter={e => e.currentTarget.style.background = "#f3f4f6"} onMouseLeave={e => e.currentTarget.style.background = ""} style={menuItem()}><Pencil size={13} color="#9ca3af" /> Edit Product</button>
                                {product.isActive ? (
                                  <button onClick={() => { setOpenMenuId(null); handleToggleStatus(product, false); }} onMouseEnter={e => e.currentTarget.style.background = "#fef2f2"} onMouseLeave={e => e.currentTarget.style.background = ""} style={menuItem("#dc2626")}><XCircle size={13} color="#dc2626" /> Deactivate</button>
                                ) : (
                                  <button onClick={() => { setOpenMenuId(null); handleToggleStatus(product, true); }} onMouseEnter={e => e.currentTarget.style.background = "#f0fdf4"} onMouseLeave={e => e.currentTarget.style.background = ""} style={menuItem("#16a34a")}><CheckCircle size={13} color="#16a34a" /> Approve & Activate</button>
                                )}
                                <div style={{ height: 1, background: "#f1f5f9", margin: "4px 0" }} />
                                <button onClick={() => { setOpenMenuId(null); setDeletingProduct(product); }} onMouseEnter={e => e.currentTarget.style.background = "#fef2f2"} onMouseLeave={e => e.currentTarget.style.background = ""} style={menuItem("#ef4444")}><Trash2 size={13} color="#f87171" /> Delete</button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr style={{ background: "#fafafa", borderBottom: "1px solid #e5e7eb" }}>
                          <td colSpan={8} style={{ padding: "8px 16px 14px 44px" }}>
                            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, background: "#fff", overflowX: "auto" }}>
                              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                                <thead>
                                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e5e7eb", color: "#64748b", fontSize: 11, textTransform: "uppercase" }}>
                                    <th style={{ padding: "8px 12px" }}>Variant / Attributes</th>
                                    <th style={{ padding: "8px 12px" }}>SKU</th>
                                    <th style={{ padding: "8px 12px", color: "#c2410c" }}>Vendor Price</th>
                                    <th style={{ padding: "8px 12px" }}>Original Price</th>
                                    <th style={{ padding: "8px 12px" }}>Selling / Discounted</th>
                                    <th style={{ padding: "8px 12px" }}>Stock</th>
                                    <th style={{ padding: "8px 12px" }}>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {pVariants.map((v, vIdx) => {
                                    const vSell = Number(v.sellingPrice || 0);
                                    const vOrig = v.compareAtPrice && Number(v.compareAtPrice) > vSell ? Number(v.compareAtPrice) : vSell;
                                    const vHasDisc = vOrig > vSell && vSell > 0;
                                    const vPct = vHasDisc ? Math.round(((vOrig - vSell) / vOrig) * 100) : 0;
                                    const vVendor = v.currentVendorPrice != null && v.currentVendorPrice !== ""
                                      ? Number(v.currentVendorPrice)
                                      : (product.purchasePrice != null ? Number(product.purchasePrice) : null);
                                    const vStock = Number(v.currentStock || 0);
                                    const attrStr = Array.isArray(v.attributes) && v.attributes.length > 0
                                      ? v.attributes.map(a => `${a.name}: ${a.value}`).join(" | ")
                                      : v.combinationKey || "Standard";
                                    return (
                                      <tr key={v._id || v.sku || vIdx} style={{ borderBottom: vIdx < pVariants.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                                        <td style={{ padding: "8px 12px", fontWeight: 600, color: "#111827" }}>{attrStr}</td>
                                        <td style={{ padding: "8px 12px", fontFamily: "monospace", fontSize: 11, color: "#64748b" }}>{v.sku}</td>
                                        <td style={{ padding: "8px 12px", fontWeight: 700, color: "#c2410c", whiteSpace: "nowrap" }}>
                                          {vVendor != null ? `AED ${vVendor.toFixed(2)}` : "—"}
                                        </td>
                                        <td style={{ padding: "8px 12px", color: vHasDisc ? "#9ca3af" : "#374151", textDecoration: vHasDisc ? "line-through" : "none", whiteSpace: "nowrap" }}>
                                          AED {vOrig.toFixed(2)}
                                        </td>
                                        <td style={{ padding: "8px 12px", fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>
                                          <span>AED {vSell.toFixed(2)}</span>
                                          {vHasDisc && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: "#15803d" }}>↓{vPct}%</span>}
                                        </td>
                                        <td style={{ padding: "8px 12px", fontWeight: 700, color: vStock === 0 ? "#ef4444" : vStock < 10 ? "#f97316" : "#10b981" }}>{vStock}</td>
                                        <td style={{ padding: "8px 12px" }}>
                                          <span style={{
                                            fontSize: 10,
                                            fontWeight: 700,
                                            padding: "2px 8px",
                                            borderRadius: 999,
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
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!loading && filtered.length === 0 && (
                  <tr><td colSpan={8} style={{ textAlign: "center", padding: "56px 0", color: "#9ca3af", fontSize: 13 }}>No products found.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {total > params.limit && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 24px", borderTop: "1px solid #e5e7eb", fontSize: 13, color: "#6b7280" }}>
              <span>Showing {((params.page - 1) * params.limit) + 1}–{Math.min(params.page * params.limit, total)} of {total}</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => goToPage(params.page - 1)} disabled={params.page <= 1} style={{ padding: "6px 14px", borderRadius: 7, border: "1px solid #d1d5db", background: "#fff", fontSize: 13, cursor: params.page <= 1 ? "not-allowed" : "pointer", color: params.page <= 1 ? "#d1d5db" : "#374151", fontFamily: "inherit" }}>← Prev</button>
                <button onClick={() => goToPage(params.page + 1)} disabled={params.page * params.limit >= total} style={{ padding: "6px 14px", borderRadius: 7, border: "1px solid #d1d5db", background: "#fff", fontSize: 13, cursor: params.page * params.limit >= total ? "not-allowed" : "pointer", color: params.page * params.limit >= total ? "#d1d5db" : "#374151", fontFamily: "inherit" }}>Next →</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}