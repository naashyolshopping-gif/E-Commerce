import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { inventoryAPI, categoriesAPI, vendorsAPI, warehousesAPI, uploadAPI } from "../services/api";
import { downloadCSV } from "../utils/exportCSV";
import { computeDropdownMenuStyle } from "../utils/dropdownPosition";
import { useRealtimeInventory, useRealtimeProducts } from "../context/SocketContext";

import {
  Search, Download, Upload, Plus, Eye, SlidersHorizontal, Pencil,
  Package, AlertTriangle, TrendingDown, BarChart3, X,
  ChevronDown, ChevronRight, Check, ArrowDownCircle, ArrowUpCircle, Calendar, RefreshCw, Trash2
} from "lucide-react";

const initialData = [];

const statusOptions = ["All Status", "In Stock", "Low Stock", "Out of Stock", "Overstocked"];
const warehouseOptions = ["All Warehouses"];
const adjustReasonsIn = ["Supplier shipment", "Return from customer", "Transfer from another warehouse", "Manual correction"];
const adjustReasonsOut = ["Customer orders", "Damaged goods", "Transfer to another warehouse", "Manual correction"];

/* ─── STATUS BADGE ─── */
function StatusBadge({ status }) {
  const base = {
    display: "inline-flex", alignItems: "center", gap: 5,
    padding: "4px 12px", borderRadius: 999, fontSize: 13,
    fontWeight: 700, whiteSpace: "nowrap"
  };
  if (status === "in_stock") return (
    <span style={{ ...base, background: "#22c55e", color: "#fff" }}>
      <svg width="11" height="11" fill="none" viewBox="0 0 12 12">
        <path d="M2 7L5 10L10 3" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      In Stock
    </span>
  );
  if (status === "low_stock") return (
    <span style={{ ...base, background: "#f97316", color: "#fff" }}>
      <AlertTriangle size={11} color="#fff" />
      Low Stock
    </span>
  );
  return (
    <span style={{ ...base, background: "#ef4444", color: "#fff" }}>
      <TrendingDown size={12} color="#fff" />
      Out Of Stock
    </span>
  );
}



/* ─── CUSTOM DROPDOWN ─── */
function CustomDropdown({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({});
  const ref = useRef(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const handleToggle = () => {
    if (!open && btnRef.current) {
      setMenuStyle(
        computeDropdownMenuStyle(btnRef.current, {
          minWidth: 220,
          maxHeight: 260,
          offset: 5,
          zIndex: 99999,
        })
      );
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (
        ref.current && !ref.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", h);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", h);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative", userSelect: "none" }}>
      <button ref={btnRef} type="button" onClick={handleToggle} style={{
        display: "flex", alignItems: "center", gap: 8,
        border: "1px solid #e5e7eb", borderRadius: 8, padding: "9px 14px",
        fontSize: 14, color: "#374151", background: "#fff", cursor: "pointer",
        whiteSpace: "nowrap", minWidth: 150
      }}>
        <span style={{ flex: 1, textAlign: "left" }}>{value}</span>
        <ChevronDown size={13} color="#6b7280" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
      </button>
      {open && (
        <div
          ref={menuRef}
          className="admin-dropdown-scroll"
          style={{
            ...menuStyle,
            background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10,
            boxShadow: "0 10px 28px rgba(0,0,0,0.14)", padding: "4px 0"
          }}
        >
          {options.map((opt) => (
            <div key={opt} onClick={() => { onChange(opt); setOpen(false); }}
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "10px 16px", fontSize: 14,
                color: opt === value ? "#f97316" : "#374151",
                background: opt === value ? "#fff7ed" : "#fff",
                cursor: "pointer", fontWeight: opt === value ? 600 : 400
              }}
              onMouseEnter={e => { if (opt !== value) e.currentTarget.style.background = "#f9fafb"; }}
              onMouseLeave={e => { if (opt !== value) e.currentTarget.style.background = "#fff"; }}>
              <span>{opt}</span>
              {opt === value && <Check size={13} color="#f97316" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── TYPABLE & SELECTABLE DROPDOWN (Brand / Vendor Combobox) ─── */
function TypableSelectDropdown({
  value,
  onChange,
  options = [],
  placeholder = "-- Select Brand / Vendor --",
  loading = false,
  style = {},
}) {
  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setIsTyping(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const valTrimmed = (value || "").trim().toLowerCase();

  // If user is actively typing, filter options; if just clicked the dropdown arrow, show all options
  const displayOptions = isTyping && valTrimmed
    ? options.filter((opt) => (opt.name || opt).toLowerCase().includes(valTrimmed))
    : options;

  const exactMatch = options.some(
    (opt) => (opt.name || opt).trim().toLowerCase() === valTrimmed
  );

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <input
          type="text"
          value={value || ""}
          onChange={(e) => {
            onChange(e.target.value);
            setIsTyping(true);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          placeholder={loading ? "Loading vendors..." : placeholder}
          style={{
            ...style,
            paddingRight: 32,
            boxSizing: "border-box",
          }}
        />
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            setIsTyping(false);
            setOpen((prev) => !prev);
          }}
          style={{
            position: "absolute",
            right: 8,
            top: "50%",
            transform: "translateY(-50%)",
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: 4,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#6b7280",
          }}
          tabIndex={-1}
        >
          <ChevronDown
            size={14}
            color="#6b7280"
            style={{
              transition: "transform 0.2s",
              transform: open ? "rotate(180deg)" : "rotate(0deg)",
            }}
          />
        </button>
      </div>

      {open && (
        <div
          className="admin-dropdown-scroll"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            maxHeight: 220,
            overflowY: "auto",
            background: "#fff",
            borderRadius: 8,
            border: "1px solid #e5e7eb",
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
            zIndex: 3000,
            padding: "4px 0",
          }}
        >
          {/* Default placeholder option to unselect/clear */}
          <div
            onClick={() => {
              onChange("");
              setIsTyping(false);
              setOpen(false);
            }}
            style={{
              padding: "8px 12px",
              fontSize: 13,
              color: "#9ca3af",
              cursor: "pointer",
              borderBottom: "1px solid #f3f4f6",
              backgroundColor: !value ? "#f9fafb" : "transparent",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f3f4f6")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = !value ? "#f9fafb" : "transparent")}
          >
            -- Select Brand / Vendor --
          </div>

          {displayOptions.length > 0 ? (
            displayOptions.map((opt) => {
              const optName = opt.name || opt;
              const isSelected = valTrimmed === optName.trim().toLowerCase();
              return (
                <div
                  key={opt.id || optName}
                  onClick={() => {
                    onChange(optName);
                    setIsTyping(false);
                    setOpen(false);
                  }}
                  style={{
                    padding: "8px 12px",
                    fontSize: 13,
                    color: isSelected ? "#d97706" : "#374151",
                    fontWeight: isSelected ? 600 : 400,
                    cursor: "pointer",
                    backgroundColor: isSelected ? "#fffbeb" : "transparent",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = isSelected ? "#fef3c7" : "#f9fafb")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = isSelected ? "#fffbeb" : "transparent")
                  }
                >
                  <span>{optName}</span>
                  {isSelected && <Check size={14} color="#d97706" />}
                </div>
              );
            })
          ) : (
            <div
              style={{
                padding: "8px 12px",
                fontSize: 13,
                color: "#6b7280",
                fontStyle: "italic",
              }}
            >
              No matching vendors found.
            </div>
          )}

          {/* If the user typed a custom value that doesn't match any option */}
          {value && !exactMatch && (
            <div
              onClick={() => {
                setIsTyping(false);
                setOpen(false);
              }}
              style={{
                padding: "8px 12px",
                fontSize: 12,
                color: "#d97706",
                cursor: "pointer",
                borderTop: "1px solid #f3f4f6",
                background: "#fffbeb",
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#fef3c7")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#fffbeb")}
            >
              <span>+ Use custom brand: "{value}"</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── ADD PRODUCT MODAL ─── */
function AddProductModal({ onClose, onAdd }) {
  const [form, setForm] = useState({
    title: "",
    brand: "",
    category: "",
    subCategory: "",
    warehouse: "",
    purchaseCost: "",
    price: "",
    stock: "0",
    status: "Out of Stock",
    paidAmount: "0.00",
    deliveryCharge: "0.00",
    description: "",
  });

  const [images, setImages] = useState([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [specifications, setSpecifications] = useState([{ key: "", value: "" }]);

  const [faqs, setFaqs] = useState([{ question: "", answer: "" }]);

  const [categoriesData, setCategoriesData] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [vendorLoading, setVendorLoading] = useState(true);
  const [warehouseOptionsList, setWarehouseOptionsList] = useState([]);
  const [warehouseLoading, setWarehouseLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // 1. Fetch Categories (Item 46: exclude disabled/inactive categories)
    setCategoriesLoading(true);
    categoriesAPI.getAll()
      .then((res) => {
        const cats = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const activeCats = cats.filter(c => c.status !== "disabled" && c.status !== "inactive" && c.isActive !== false);
        setCategoriesData(activeCats);
      })
      .catch((err) => console.error("Categories fetch error:", err))
      .finally(() => setCategoriesLoading(false));

    // 2. Fetch Vendors
    setVendorLoading(true);
    vendorsAPI.getAll()
      .then((res) => {
        const vendors = Array.isArray(res) ? res : (Array.isArray(res?.vendors) ? res.vendors : []);
        const mapped = vendors
          .map((v) => ({
            id: v._id || v.id,
            name: v.storeName || v.name || "Vendor",
          }))
          .filter((v) => v.name && v.name.trim());
        setVendorOptions(mapped);
      })
      .catch((err) => console.error("Vendors fetch error:", err))
      .finally(() => setVendorLoading(false));

    // 3. Fetch Warehouses (Item 17: filter out inactive, suspended, maintenance warehouses)
    setWarehouseLoading(true);
    warehousesAPI.getAll()
      .then((res) => {
        const whs = Array.isArray(res) ? res : (Array.isArray(res?.warehouses) ? res.warehouses : []);
        const activeWhs = whs.filter(w => {
          const st = String(w.status || "active").toLowerCase();
          return st === "active" && st !== "inactive" && st !== "suspended" && st !== "maintenance";
        });
        setWarehouseOptionsList(activeWhs);
        if (activeWhs.length > 0) {
          setForm(p => ({ ...p, warehouse: p.warehouse || activeWhs[0].name }));
        }
      })
      .catch((err) => console.error("Warehouses fetch error:", err))
      .finally(() => setWarehouseLoading(false));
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
      const updated = { ...p, [name]: value };
      if (name === "stock") {
        const num = Number(value);
        if (num > 0 && p.status === "Out of Stock") {
          updated.status = "In Stock";
        } else if (num === 0 && p.status === "In Stock") {
          updated.status = "Out of Stock";
        }
      }
      return updated;
    });
  };

  const handleCategoryChange = (e) => {
    const newCat = e.target.value;
    const catObj = categoriesData.find(
      c => c.name?.toLowerCase() === newCat?.toLowerCase() || c._id === newCat
    );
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

  const [imageLinkInput, setImageLinkInput] = useState("");
  const handleAddImageLink = () => {
    const trimmed = (imageLinkInput || "").trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://") && !trimmed.startsWith("data:")) {
      toast.error("Please enter a valid image URL (http:// or https://)");
      return;
    }
    setImages(prev => [...prev, trimmed]);
    setImageLinkInput("");
    toast.success("Image link added!");
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast.error("Product name is required");
      return;
    }
    if (!form.category.trim()) {
      toast.error("Please select a parent category");
      return;
    }

    const cleanSpecs = specifications
      .map(s => ({ key: (s.key || "").trim(), value: (s.value || "").trim() }))
      .filter(s => s.key || s.value);

    const cleanFaqs = faqs
      .map(f => ({ question: (f.question || "").trim(), answer: (f.answer || "").trim() }))
      .filter(f => f.question || f.answer);

    const payload = {
      title: form.title,
      name: form.title,
      brand: form.brand || "Generic",
      vendor: form.brand || "Generic",
      category: selectedCatObj?._id || form.category,
      categoryName: selectedCatObj?.name || form.category,
      subCategory: form.subCategory || "",
      warehouse: form.warehouse || (warehouseOptionsList[0]?.name || ""),
      purchaseCost: form.purchaseCost !== "" ? Number(form.purchaseCost) : 0,
      price: Number(form.price) || 0,
      stock: Number(form.stock) || 0,
      currentStock: Number(form.stock) || 0,
      paidAmount: Number(form.paidAmount) || 0,
      deliveryCharge: Number(form.deliveryCharge) || 0,
      description: form.description,
      status: form.status,
      isActive: form.status !== "Out of Stock",
      images: images.length > 0 ? images : ["https://placehold.co/300x300?text=No+Image"],
      specifications: cleanSpecs,
      faqs: cleanFaqs,
    };

    setSubmitting(true);
    try {
      await onAdd(payload);
      onClose();
    } catch (err) {
      // error handled by caller
    } finally {
      setSubmitting(false);
    }
  };

  const iS = {
    width: "100%",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    padding: "8px 12px",
    fontSize: 13,
    outline: "none",
    fontFamily: "inherit",
    background: "#fff",
    color: "#374151",
    boxSizing: "border-box"
  };
  const lS = {
    display: "block",
    fontSize: 13,
    fontWeight: 500,
    color: "#374151",
    marginBottom: 6
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: "#fff", borderRadius: 16, width: 680, maxWidth: "100%", boxShadow: "0 20px 60px rgba(0,0,0,0.2)", maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 28px", borderBottom: "1px solid #e5e7eb" }}>
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "#111827", margin: 0 }}>Add New Product</h2>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", padding: 4, color: "#9ca3af" }}>
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div style={{ padding: "24px 28px", overflowY: "auto", flex: 1 }}>

          {/* Row 1: Product Name & Brand/Vendor */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Product Name <span style={{ color: "#ef4444" }}>*</span></label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="Enter product name"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Brand / Vendor <span style={{ color: "#ef4444" }}>*</span></label>
              <TypableSelectDropdown
                value={form.brand}
                onChange={(val) => handleChange({ target: { name: "brand", value: val } })}
                options={vendorOptions}
                placeholder="-- Select Brand / Vendor --"
                loading={vendorLoading}
                style={iS}
              />
            </div>
          </div>

          {/* Row 2: Parent Category & Subcategory */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Parent Category <span style={{ color: "#ef4444" }}>*</span></label>
              <select
                name="category"
                value={form.category}
                onChange={handleCategoryChange}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="">{categoriesLoading ? "Loading categories..." : "-- Select Category --"}</option>
                {form.category && !categoriesData.some(c => c.name?.toLowerCase() === form.category?.toLowerCase()) && (
                  <option value={form.category}>{form.category}</option>
                )}
                {categoriesData.map(cat => (
                  <option key={cat._id || cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={lS}>Subcategory</label>
              <select
                name="subCategory"
                value={form.subCategory}
                onChange={handleChange}
                disabled={!form.category || (availableSubcategories.length === 0 && !form.subCategory)}
                style={{
                  ...iS,
                  cursor: (!form.category || (availableSubcategories.length === 0 && !form.subCategory)) ? "not-allowed" : "pointer",
                  background: (!form.category || (availableSubcategories.length === 0 && !form.subCategory)) ? "#f9fafb" : "#fff",
                  color: (!form.category || (availableSubcategories.length === 0 && !form.subCategory)) ? "#9ca3af" : "#374151",
                }}
              >
                {!form.category ? (
                  <option value="">Select parent category first</option>
                ) : availableSubcategories.length === 0 && !form.subCategory ? (
                  <option value="">No subcategories available</option>
                ) : (
                  <>
                    <option value="">-- Select Subcategory --</option>
                    {form.subCategory && !availableSubcategories.some(sc => sc.name?.toLowerCase() === form.subCategory?.toLowerCase()) && (
                      <option value={form.subCategory}>{form.subCategory}</option>
                    )}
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

          {/* Row 3: Warehouse, Vendor Purchase Price & Selling Price */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Warehouse <span style={{ color: "#ef4444" }}>*</span></label>
              <select
                name="warehouse"
                value={form.warehouse}
                onChange={handleChange}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="">{warehouseLoading ? "Loading warehouses..." : "-- Select Warehouse --"}</option>
                {form.warehouse && !warehouseOptionsList.some(w => w.name === form.warehouse) && (
                  <option value={form.warehouse}>{form.warehouse}</option>
                )}
                {warehouseOptionsList.map(w => (
                  <option key={w._id || w.code} value={w.name}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={lS}>Vendor Purchase Price (AED)</label>
              <input
                name="purchaseCost"
                value={form.purchaseCost}
                onChange={handleChange}
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Selling Price (AED)</label>
              <input
                name="price"
                value={form.price}
                onChange={handleChange}
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                style={iS}
              />
            </div>
          </div>

          {/* Row 4: Stock Quantity & Status */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Stock Quantity</label>
              <input
                name="stock"
                value={form.stock}
                onChange={handleChange}
                type="number"
                placeholder="0"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Status</label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="Out of Stock">Out of Stock</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>

          {/* Row 5: Paid Amount & Cash on Delivery Charge */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Paid Amount to Vendor (AED)</label>
              <input
                name="paidAmount"
                value={form.paidAmount}
                onChange={handleChange}
                type="number"
                placeholder="0.00"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Cash on Delivery Charge (AED)</label>
              <input
                name="deliveryCharge"
                value={form.deliveryCharge}
                onChange={handleChange}
                type="number"
                placeholder="0.00"
                style={iS}
              />
            </div>
          </div>
          <p style={{ margin: "-10px 0 16px", fontSize: 11, color: "#6b7280" }}>
            Applied per unit only when the customer selects Cash on Delivery.
          </p>

          {/* Row 6: Description */}
          <div style={{ marginBottom: 18 }}>
            <label style={lS}>Description</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              style={{ ...iS, resize: "none" }}
            />
          </div>

          {/* Row 7: Product Specifications */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <label style={{ ...lS, margin: 0, fontWeight: 600 }}>Product Specifications</label>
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
                    style={iS}
                  />
                  <input
                    type="text"
                    placeholder="Value (e.g. 256GB SSD)"
                    value={spec.value}
                    onChange={(e) => handleSpecChange(idx, "value", e.target.value)}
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

          {/* Row 7b: Product FAQs (Item 19) */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <label style={{ ...lS, margin: 0, fontWeight: 600 }}>Product FAQs (Questions & Answers)</label>
              <button
                type="button"
                onClick={addFaq}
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
                }}
              >
                <Plus size={13} /> Add FAQ
              </button>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 11, color: "#6b7280" }}>
              Provide frequently asked questions and answers for this product.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {faqs.map((faq, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                  <input
                    type="text"
                    placeholder="Question (e.g. Is it waterproof?)"
                    value={faq.question}
                    onChange={(e) => handleFaqChange(idx, "question", e.target.value)}
                    style={iS}
                  />
                  <input
                    type="text"
                    placeholder="Answer (e.g. Yes, IP68 rated)"
                    value={faq.answer}
                    onChange={(e) => handleFaqChange(idx, "answer", e.target.value)}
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

          {/* Row 8: Product Images */}
          <div style={{ marginBottom: 12 }}>
            <p style={{ ...lS, fontWeight: 600, marginBottom: 8 }}>Product Images</p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, color: "#374151", cursor: uploadingImage ? "not-allowed" : "pointer", background: "#fff" }}>
                <Upload size={14} /> {uploadingImage ? "Uploading..." : "Upload from Device"}
                <input type="file" multiple accept="image/*" style={{ display: "none" }} onChange={handleFiles} disabled={uploadingImage} />
              </label>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="url"
                  placeholder="Or paste image URL link..."
                  value={imageLinkInput}
                  onChange={(e) => setImageLinkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddImageLink();
                    }
                  }}
                  style={{ ...iS, width: 230, padding: "7px 10px", fontSize: 13 }}
                />
                <button
                  type="button"
                  onClick={handleAddImageLink}
                  style={{ padding: "7px 12px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
                >
                  + Add Link
                </button>
              </div>

              <span style={{ fontSize: 13, color: "#9ca3af" }}>
                {images.length > 0 ? `${images.length} image(s) added` : "No images uploaded"}
              </span>
            </div>
            {images.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {images.map((url, idx) => (
                  <div key={idx} style={{ position: "relative", width: 64, height: 64, borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
                    <img src={url} alt={`img-${idx}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, borderRadius: "50%", background: "rgba(0,0,0,0.6)", border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, padding: "16px 28px", borderTop: "1px solid #e5e7eb", background: "#fafafa" }}>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: "10px 24px", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#374151", background: "#fff", cursor: "pointer" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || uploadingImage}
            style={{
              padding: "10px 24px",
              border: "none",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 600,
              color: "#fff",
              background: (submitting || uploadingImage) ? "#fdba74" : "#f97316",
              cursor: (submitting || uploadingImage) ? "not-allowed" : "pointer"
            }}
          >
            {submitting ? "Adding..." : "Add Product"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── EDIT PRODUCT MODAL ─── */
function EditProductModal({ item, onClose, onUpdate }) {
  const isLinkedProduct = Boolean(item.product);
  const resolvedVariants =
    Array.isArray(item.product?.variants) && item.product.variants.length > 0
      ? item.product.variants
      : Array.isArray(item.variants) && item.variants.length > 0
        ? item.variants
        : [];
  const isMultiVariantProduct = resolvedVariants.length > 1;
  const initialStatus = isLinkedProduct
    ? (item.isActive === false ? "Pending" : Number(item.currentStock ?? item.stock ?? 0) <= 0 ? "Out of Stock" : "Approved")
    : (item.status === "in_stock" ? "In Stock" : item.status === "low_stock" ? "Low Stock" : item.status === "out_of_stock" ? "Out of Stock" : (item.status || "In Stock"));

  const [form, setForm] = useState({
    title: item.name || item.title || "",
    brand: item.vendor || item.brand || "",
    category: item.category || "",
    subCategory: item.subCategory || "",
    warehouse: item.warehouse || "",
    purchaseCost: item.purchaseCost ?? "",
    price: item.price ?? "",
    stock: item.currentStock ?? item.stock ?? "0",
    status: initialStatus,
    paidAmount: item.paidAmount ?? "0.00",
    deliveryCharge: item.deliveryCharge ?? "0.00",
    description: item.description || "",
    reorderPoint: item.reorderPoint ?? 10,
    maxCapacity: item.maxCapacity ?? 100,
  });

  const [images, setImages] = useState(
    (Array.isArray(item.images) ? item.images : []).filter(
      (img) => typeof img === "string" && img.trim() && !img.includes("placehold.co")
    )
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [specifications, setSpecifications] = useState(
    Array.isArray(item.specifications) && item.specifications.length > 0
      ? item.specifications
      : [{ key: "", value: "" }]
  );
  const [faqs, setFaqs] = useState(
    Array.isArray(item.faqs) && item.faqs.length > 0
      ? item.faqs
      : [{ question: "", answer: "" }]
  );

  const [categoriesData, setCategoriesData] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [vendorLoading, setVendorLoading] = useState(true);
  const [warehouseOptionsList, setWarehouseOptionsList] = useState([]);
  const [warehouseLoading, setWarehouseLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCategoriesLoading(true);
    categoriesAPI.getAll()
      .then((res) => {
        const cats = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const activeCats = cats.filter(c => c.status !== "disabled" && c.status !== "inactive" && c.isActive !== false);
        setCategoriesData(activeCats);
      })
      .catch((err) => console.error("Categories fetch error:", err))
      .finally(() => setCategoriesLoading(false));

    setVendorLoading(true);
    vendorsAPI.getAll()
      .then((res) => {
        const vendors = Array.isArray(res) ? res : (Array.isArray(res?.vendors) ? res.vendors : []);
        const mapped = vendors
          .map((v) => ({
            id: v._id || v.id,
            name: v.storeName || v.name || "Vendor",
          }))
          .filter((v) => v.name && v.name.trim());
        setVendorOptions(mapped);
      })
      .catch((err) => console.error("Vendors fetch error:", err))
      .finally(() => setVendorLoading(false));

    setWarehouseLoading(true);
    warehousesAPI.getAll()
      .then((res) => {
        const whs = Array.isArray(res) ? res : (Array.isArray(res?.warehouses) ? res.warehouses : []);
        const activeWhs = whs.filter(w => {
          const st = String(w.status || "active").toLowerCase();
          return st === "active" && st !== "inactive" && st !== "suspended" && st !== "maintenance";
        });
        setWarehouseOptionsList(activeWhs);
      })
      .catch((err) => console.error("Warehouses fetch error:", err))
      .finally(() => setWarehouseLoading(false));
  }, []);

  const selectedCatObj = categoriesData.find(
    c => c.name?.toLowerCase() === form.category?.toLowerCase() || c._id === form.category
  );
  const availableSubcategories = (selectedCatObj?.subCategories || []).filter(
    sc => sc.isActive !== false && sc.status !== "disabled" && sc.status !== "inactive"
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => {
      const updated = { ...p, [name]: value };
      if (name === "stock") {
        const num = Number(value);
        if (num > 0 && p.status === "Out of Stock") {
          updated.status = "In Stock";
        } else if (num === 0 && p.status === "In Stock") {
          updated.status = "Out of Stock";
        }
      }
      return updated;
    });
  };

  const handleCategoryChange = (e) => {
    const newCat = e.target.value;
    const catObj = categoriesData.find(
      c => c.name?.toLowerCase() === newCat?.toLowerCase() || c._id === newCat
    );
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

  const [imageLinkInput, setImageLinkInput] = useState("");
  const handleAddImageLink = () => {
    const trimmed = (imageLinkInput || "").trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://") && !trimmed.startsWith("data:")) {
      toast.error("Please enter a valid image URL (http:// or https://)");
      return;
    }
    setImages(prev => [...prev, trimmed]);
    setImageLinkInput("");
    toast.success("Image link added!");
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast.error("Product name is required");
      return;
    }

    const cleanSpecs = specifications
      .map(s => ({ key: (s.key || "").trim(), value: (s.value || "").trim() }))
      .filter(s => s.key || s.value);

    const cleanFaqs = faqs
      .map(f => ({ question: (f.question || "").trim(), answer: (f.answer || "").trim() }))
      .filter(f => f.question || f.answer);

    const payload = {
      title: form.title,
      name: form.title,
      brand: form.brand || "Generic",
      vendor: form.brand || "Generic",
      category: selectedCatObj?._id || form.category,
      categoryName: selectedCatObj?.name || form.category,
      subCategory: form.subCategory || "",
      warehouse: form.warehouse || (warehouseOptionsList[0]?.name || ""),
      ...(isMultiVariantProduct ? {} : { purchaseCost: form.purchaseCost !== "" ? Number(form.purchaseCost) : 0 }),
      ...(isMultiVariantProduct ? {} : { price: Number(form.price) || 0 }),
      reorderPoint: Number(form.reorderPoint) || 10,
      maxCapacity: Number(form.maxCapacity) || 100,
      deliveryCharge: Number(form.deliveryCharge) || 0,
      description: form.description,
      status: form.status,
      specifications: cleanSpecs,
      faqs: cleanFaqs,
      images,
    };

    setSubmitting(true);
    try {
      await onUpdate(item.id, payload);
      onClose();
    } catch (err) {
      // error handled by caller
    } finally {
      setSubmitting(false);
    }
  };

  const iS = {
    width: "100%",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    padding: "8px 12px",
    fontSize: 13,
    outline: "none",
    fontFamily: "inherit",
    background: "#fff",
    color: "#374151",
    boxSizing: "border-box"
  };
  const lS = {
    display: "block",
    fontSize: 13,
    fontWeight: 500,
    color: "#374151",
    marginBottom: 6
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: "#fff", borderRadius: 16, width: 680, maxWidth: "100%", boxShadow: "0 20px 60px rgba(0,0,0,0.2)", maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 28px", borderBottom: "1px solid #e5e7eb" }}>
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "#111827", margin: 0 }}>Edit Inventory Product</h2>
            <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>SKU: {item.sku}</p>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", padding: 4, color: "#9ca3af" }}>
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div style={{ padding: "24px 28px", overflowY: "auto", flex: 1 }}>

          {/* Row 1: Product Name & Brand/Vendor */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Product Name <span style={{ color: "#ef4444" }}>*</span></label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="Enter product name"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Brand / Vendor <span style={{ color: "#ef4444" }}>*</span></label>
              <TypableSelectDropdown
                value={form.brand}
                onChange={(val) => handleChange({ target: { name: "brand", value: val } })}
                options={vendorOptions}
                placeholder="-- Select Brand / Vendor --"
                loading={vendorLoading}
                style={iS}
              />
            </div>
          </div>

          {/* Row 2: Parent Category & Subcategory */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Parent Category <span style={{ color: "#ef4444" }}>*</span></label>
              <select
                name="category"
                value={form.category}
                onChange={handleCategoryChange}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="">{categoriesLoading ? "Loading categories..." : "-- Select Category --"}</option>
                {form.category && !categoriesData.some(c => c.name?.toLowerCase() === form.category?.toLowerCase()) && (
                  <option value={form.category}>{form.category}</option>
                )}
                {categoriesData.map(cat => (
                  <option key={cat._id || cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={lS}>Subcategory</label>
              <select
                name="subCategory"
                value={form.subCategory}
                onChange={handleChange}
                disabled={!form.category || (availableSubcategories.length === 0 && !form.subCategory)}
                style={{
                  ...iS,
                  cursor: (!form.category || (availableSubcategories.length === 0 && !form.subCategory)) ? "not-allowed" : "pointer",
                  background: (!form.category || (availableSubcategories.length === 0 && !form.subCategory)) ? "#f9fafb" : "#fff",
                  color: (!form.category || (availableSubcategories.length === 0 && !form.subCategory)) ? "#9ca3af" : "#374151",
                }}
              >
                {!form.category ? (
                  <option value="">Select parent category first</option>
                ) : availableSubcategories.length === 0 && !form.subCategory ? (
                  <option value="">No subcategories available</option>
                ) : (
                  <>
                    <option value="">-- Select Subcategory --</option>
                    {form.subCategory && !availableSubcategories.some(sc => sc.name?.toLowerCase() === form.subCategory?.toLowerCase()) && (
                      <option value={form.subCategory}>{form.subCategory}</option>
                    )}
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

          {/* Row 3: Warehouse, Vendor Purchase Price & Selling Price */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Warehouse <span style={{ color: "#ef4444" }}>*</span></label>
              <select
                name="warehouse"
                value={form.warehouse}
                onChange={handleChange}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="">{warehouseLoading ? "Loading warehouses..." : "-- Select Warehouse --"}</option>
                {form.warehouse && !warehouseOptionsList.some(w => w.name === form.warehouse) && (
                  <option value={form.warehouse}>{form.warehouse}</option>
                )}
                {warehouseOptionsList.map(w => (
                  <option key={w._id || w.code} value={w.name}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={lS}>Vendor Purchase Price (AED)</label>
              {isMultiVariantProduct ? (() => {
                const vCosts = resolvedVariants
                  .filter(v => v.isActive !== false)
                  .map(v => Number(v.currentVendorPrice != null ? v.currentVendorPrice : (item.purchaseCost ?? 0)))
                  .filter(n => Number.isFinite(n) && n >= 0);
                const minC = vCosts.length > 0 ? Math.min(...vCosts) : Number(item.purchaseCost ?? 0);
                const maxC = vCosts.length > 0 ? Math.max(...vCosts) : minC;
                const costRange = minC === maxC ? `AED ${minC.toFixed(2)}` : `AED ${minC.toFixed(2)} – AED ${maxC.toFixed(2)}`;
                return (
                  <>
                    <input
                      value={costRange}
                      readOnly
                      disabled
                      type="text"
                      style={{ ...iS, background: "#f3f4f6", color: "#6b7280", cursor: "not-allowed" }}
                    />
                    <p style={{ fontSize: 11, color: "#9ca3af", margin: "4px 0 0" }}>
                      Managed per variant in Products / Vendors.
                    </p>
                  </>
                );
              })() : (
                <>
                  <input
                    name="purchaseCost"
                    value={form.purchaseCost}
                    onChange={handleChange}
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0.00"
                    style={iS}
                  />
                  <p style={{ fontSize: 11, color: "#9ca3af", margin: "4px 0 0" }}>
                    Independent of selling price.
                  </p>
                </>
              )}
            </div>
            <div>
              <label style={lS}>Selling Price (AED)</label>
              <input
                name="price"
                value={form.price}
                onChange={handleChange}
                readOnly={isMultiVariantProduct}
                disabled={isMultiVariantProduct}
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                style={isMultiVariantProduct ? { ...iS, background: "#f3f4f6", color: "#6b7280", cursor: "not-allowed" } : iS}
              />
              {isMultiVariantProduct && (
                <p style={{ fontSize: 11, color: "#9ca3af", margin: "4px 0 0" }}>
                  Managed per variant in Products.
                </p>
              )}
            </div>
          </div>

          {/* Row 4: Stock Quantity (Read-Only — change via Adjust only) & Status */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Stock Quantity (Read-Only)</label>
              <input
                name="stock"
                value={form.stock}
                readOnly
                disabled
                type="number"
                style={{ ...iS, background: "#f3f4f6", color: "#6b7280", cursor: "not-allowed" }}
              />
              <p style={{ fontSize: 11, color: "#9ca3af", margin: "4px 0 0" }}>
                Stock can only be changed via the Adjust option.
              </p>
            </div>
            <div>
              <label style={lS}>Status</label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="Out of Stock">Out of Stock</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>

          {/* Row 5: Paid Amount (Read-Only — managed via Vendor Payments) & Cash on Delivery Charge */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label style={lS}>Paid Amount to Vendor (AED) (Read-Only)</label>
              <input
                name="paidAmount"
                value={form.paidAmount}
                readOnly
                disabled
                type="number"
                style={{ ...iS, background: "#f3f4f6", color: "#6b7280", cursor: "not-allowed" }}
              />
              <p style={{ fontSize: 11, color: "#9ca3af", margin: "4px 0 0" }}>
                Record vendor payments from the Vendor page to keep ledger accurate.
              </p>
            </div>
            <div>
              <label style={lS}>Cash on Delivery Charge (AED)</label>
              <input
                name="deliveryCharge"
                value={form.deliveryCharge}
                onChange={handleChange}
                type="number"
                placeholder="0.00"
                style={iS}
              />
            </div>
          </div>

          {/* Row 6: Description */}
          <div style={{ marginBottom: 18 }}>
            <label style={lS}>Description</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              style={{ ...iS, resize: "none" }}
            />
          </div>

          {/* Row 7: Product Specifications */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <label style={{ ...lS, margin: 0, fontWeight: 600 }}>Product Specifications</label>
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
                }}
              >
                <Plus size={13} /> Add Specification
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {specifications.map((spec, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                  <input
                    type="text"
                    placeholder="Name / Key (e.g. Storage)"
                    value={spec.key}
                    onChange={(e) => handleSpecChange(idx, "key", e.target.value)}
                    style={iS}
                  />
                  <input
                    type="text"
                    placeholder="Value (e.g. 256GB SSD)"
                    value={spec.value}
                    onChange={(e) => handleSpecChange(idx, "value", e.target.value)}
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

          {/* Row 7b: Product FAQs (Item 19) */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <label style={{ ...lS, margin: 0, fontWeight: 600 }}>Product FAQs (Questions & Answers)</label>
              <button
                type="button"
                onClick={addFaq}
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
                }}
              >
                <Plus size={13} /> Add FAQ
              </button>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 11, color: "#6b7280" }}>
              Provide frequently asked questions and answers for this product.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {faqs.map((faq, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                  <input
                    type="text"
                    placeholder="Question (e.g. Is it waterproof?)"
                    value={faq.question}
                    onChange={(e) => handleFaqChange(idx, "question", e.target.value)}
                    style={iS}
                  />
                  <input
                    type="text"
                    placeholder="Answer (e.g. Yes, IP68 rated)"
                    value={faq.answer}
                    onChange={(e) => handleFaqChange(idx, "answer", e.target.value)}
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

          {/* Row 8: Product Images */}
          <div style={{ marginBottom: 12 }}>
            <p style={{ ...lS, fontWeight: 600, marginBottom: 8 }}>Product Images</p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, color: "#374151", cursor: uploadingImage ? "not-allowed" : "pointer", background: "#fff" }}>
                <Upload size={14} /> {uploadingImage ? "Uploading..." : "Upload from Device"}
                <input type="file" multiple accept="image/*" style={{ display: "none" }} onChange={handleFiles} disabled={uploadingImage} />
              </label>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="url"
                  placeholder="Or paste image URL link..."
                  value={imageLinkInput}
                  onChange={(e) => setImageLinkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddImageLink();
                    }
                  }}
                  style={{ ...iS, width: 230, padding: "7px 10px", fontSize: 13 }}
                />
                <button
                  type="button"
                  onClick={handleAddImageLink}
                  style={{ padding: "7px 12px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
                >
                  + Add Link
                </button>
              </div>

              <span style={{ fontSize: 13, color: "#9ca3af" }}>
                {images.length > 0 ? `${images.length} image(s) added` : "No images uploaded"}
              </span>
            </div>
            {images.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {images.map((url, idx) => (
                  <div key={idx} style={{ position: "relative", width: 64, height: 64, borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
                    <img src={url} alt={`img-${idx}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, borderRadius: "50%", background: "rgba(0,0,0,0.6)", border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, padding: "16px 28px", borderTop: "1px solid #e5e7eb", background: "#fafafa" }}>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: "10px 24px", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#374151", background: "#fff", cursor: "pointer" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || uploadingImage}
            style={{
              padding: "10px 24px",
              border: "none",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 600,
              color: "#fff",
              background: (submitting || uploadingImage) ? "#fdba74" : "#f97316",
              cursor: (submitting || uploadingImage) ? "not-allowed" : "pointer"
            }}
          >
            {submitting ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── DELETE CONFIRM MODAL ─── */
function DeleteConfirmModal({ item, onClose, onConfirm }) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onConfirm(item.id);
      onClose();
    } catch (err) {
      // error handled by parent
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: "#fff", borderRadius: 16, padding: "28px 32px", width: 440, maxWidth: "100%", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div style={{ padding: 10, borderRadius: "50%", background: "#fef2f2", color: "#ef4444" }}>
            <Trash2 size={24} />
          </div>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 700, color: "#111827", margin: 0 }}>Delete Inventory Product</h3>
            <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>SKU: {item.sku}</p>
          </div>
        </div>

        <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.5, marginBottom: 24 }}>
          Are you sure you want to remove <strong>"{item.name}"</strong> from inventory? If it is listed on the Products page, it will also be removed from there, while all product details, images, variants, and delivery/shipping settings will be preserved so you can re-add it to inventory or permanently delete it from the Vendor page.
        </p>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            style={{ padding: "9px 20px", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#374151", background: "#fff", cursor: "pointer" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            style={{ padding: "9px 20px", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#fff", background: "#ef4444", cursor: deleting ? "not-allowed" : "pointer" }}
          >
            {deleting ? "Deleting..." : "Delete Product"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── DETAILS MODAL ─── */
function DetailsModal({ item, onClose, onAdjust }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
      <div style={{ background: "#fff", borderRadius: 16, width: 720, maxWidth: "95%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>

        {/* Header — scrolls with content */}
        <div style={{ background: "#fff", padding: "24px 24px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
            <div>
              <h2 style={{ fontSize: 22, fontWeight: 700, color: "#111827", margin: 0 }}>Inventory Details</h2>
              <p style={{ fontSize: 13, color: "#6b7280", margin: "4px 0 0" }}>View detailed stock information, product variants, and movement history</p>
            </div>
            <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", padding: 4 }}><X size={22} color="#6b7280" /></button>
          </div>
        </div>

        {/* White content card */}
        <div style={{ background: "#fff", margin: "0 16px", borderRadius: 14, padding: "20px 20px 8px" }}>
          {/* Product name + status */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
            <span style={{ fontSize: 20, fontWeight: 700, color: "#111827" }}>{item.name}</span>
            <StatusBadge status={item.status} />
          </div>

          {/* Meta grid — displays backend-calculated variant-level valuations & authoritative vendor payment ledger */}
          {(() => {
            const pVars =
              Array.isArray(item.product?.variants) && item.product.variants.length > 0
                ? item.product.variants
                : Array.isArray(item.variants) && item.variants.length > 0
                  ? item.variants
                  : [];
            const activeVCosts = pVars
              .filter(v => v.isActive !== false)
              .map(v => Number(v.currentVendorPrice != null ? v.currentVendorPrice : (item.purchaseCost ?? 0)))
              .filter(n => Number.isFinite(n) && n >= 0);
            const minVC = activeVCosts.length > 0 ? Math.min(...activeVCosts) : Number(item.purchaseCost ?? 0);
            const maxVC = activeVCosts.length > 0 ? Math.max(...activeVCosts) : minVC;
            const vendorPriceRange = minVC === maxVC ? `AED ${minVC.toFixed(2)}` : `AED ${minVC.toFixed(2)} – AED ${maxVC.toFixed(2)}`;
            return (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 28px", marginBottom: 20 }}>
                {[
                  { label: "Parent SKU:", value: item.sku },
                  { label: "Category:", value: `${item.category}${item.categoryCode ? ` (${item.categoryCode})` : ""}` },
                  { label: "Subcategory:", value: `${item.subCategory || "—"}${item.subCategoryCode ? ` (${item.subCategoryCode})` : ""}` },
                  { label: "Vendor:", value: item.vendor },
                  { label: "Warehouse:", value: item.warehouse },
                  { label: "Vendor Purchase Price / Range:", value: vendorPriceRange },
                  { label: "Selling Price / Range:", value: item.priceDisplay || `AED ${item.price.toFixed(2)}` },
                  { label: "Inventory Valuation (Selling):", value: `AED ${Number(item.sellingValuation ?? item.inventoryValuation ?? (item.price * item.currentStock)).toFixed(2)}` },
                  { label: "Purchase Cost Valuation (Vendor Payable):", value: `AED ${Number(item.purchaseCostValuation ?? 0).toFixed(2)}` },
                  { label: "Paid Amount to Vendor:", value: `AED ${Number(item.paidAmount || 0).toFixed(2)}` },
                  { label: "Outstanding Vendor Balance:", value: `AED ${Number(item.pendingAmount ?? Math.max(0, (item.purchaseCostValuation ?? 0) - (item.paidAmount || 0))).toFixed(2)}` },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p style={{ fontSize: 13, color: "#9ca3af", margin: "0 0 3px" }}>{label}</p>
                    <p style={{ fontSize: 15, fontWeight: 700, color: "#111827", margin: 0 }}>{value}</p>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Stock level cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
            {[
              { label: "Current Stock", val: item.currentStock, color: "#111827" },
              { label: "Reorder Point", val: item.reorderPoint, color: "#f97316" },
              { label: "Max / Purchased Cap", val: item.purchasedStock || item.maxCapacity, color: "#111827" },
            ].map(({ label, val, color }) => (
              <div key={label} style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: "14px 16px" }}>
                <p style={{ fontSize: 13, color: "#9ca3af", margin: "0 0 8px" }}>{label}</p>
                <p style={{ fontSize: 34, fontWeight: 700, color, margin: 0, lineHeight: 1 }}>{val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Linked Product Variants Breakdown */}
        {(() => {
          const productDoc = item.product;
          const variants =
            Array.isArray(productDoc?.variants) && productDoc.variants.length > 0
              ? productDoc.variants
              : Array.isArray(item.variants) && item.variants.length > 0
                ? item.variants
                : [];
          if (variants.length === 0) return null;

          const totalAllocated = variants
            .filter(v => v.isActive !== false)
            .reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
          const maxPurchased = Number(item.purchasedStock || item.maxCapacity || item.currentStock || 0);

          return (
            <div style={{ margin: "16px 16px 0", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                <div>
                  <p style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0 }}>Product Variants ({variants.length})</p>
                  <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>Active variants allocated in the products catalog</p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11, background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0", padding: "3px 8px", borderRadius: 10, fontWeight: 700 }}>
                    Allocated: {totalAllocated} units
                  </span>
                  <span style={{ fontSize: 11, background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", padding: "3px 8px", borderRadius: 10, fontWeight: 700 }}>
                    Variant Valuation: AED {Number(item.sellingValuation ?? 0).toFixed(2)}
                  </span>
                  {maxPurchased > 0 && (
                    <span style={{ fontSize: 11, background: "#fff7ed", color: "#c2410c", border: "1px solid #fed7aa", padding: "3px 8px", borderRadius: 10, fontWeight: 700 }}>
                      Purchased Cap: {maxPurchased} units
                    </span>
                  )}
                </div>
              </div>

              <div style={{ border: "1px solid #f3f4f6", borderRadius: 8, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                  <thead style={{ background: "#f9fafb" }}>
                    <tr style={{ borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontSize: 11, textTransform: "uppercase" }}>
                      <th style={{ padding: "8px 10px" }}>SKU</th>
                      <th style={{ padding: "8px 10px" }}>Attributes</th>
                      <th style={{ padding: "8px 10px", color: "#c2410c" }}>Vendor Price</th>
                      <th style={{ padding: "8px 10px" }}>Selling Price</th>
                      <th style={{ padding: "8px 10px" }}>Stock</th>
                      <th style={{ padding: "8px 10px" }}>Vendor Cost</th>
                      <th style={{ padding: "8px 10px" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, idx) => {
                      const vStock = Number(v.currentStock || 0);
                      const vSellPrice = Number(v.sellingPrice != null ? v.sellingPrice : item.price || 0);
                      const vVendorPrice = Number(v.currentVendorPrice != null ? v.currentVendorPrice : (item.purchaseCost ?? 0));
                      const vVendorTotal = vStock * vVendorPrice;
                      const attrStr = Array.isArray(v.attributes) && v.attributes.length > 0
                        ? v.attributes.map(a => `${a.name}: ${a.value}`).join(" | ")
                        : v.combinationKey || "Standard";

                      return (
                        <tr key={v._id || v.sku || idx} style={{ borderBottom: "1px solid #f9fafb" }}>
                          <td style={{ padding: "7px 10px", fontFamily: "monospace", fontWeight: 600, color: "#111" }}>{v.sku}</td>
                          <td style={{ padding: "7px 10px", color: "#4b5563" }}>{attrStr}</td>
                          <td style={{ padding: "7px 10px", fontWeight: 700, color: "#c2410c", whiteSpace: "nowrap" }}>AED {vVendorPrice.toFixed(2)}</td>
                          <td style={{ padding: "7px 10px", fontWeight: 600, color: "#111", whiteSpace: "nowrap" }}>AED {vSellPrice.toFixed(2)}</td>
                          <td style={{ padding: "7px 10px", fontWeight: 700, color: vStock === 0 ? "#ef4444" : "#111" }}>{vStock}</td>
                          <td style={{ padding: "7px 10px", fontWeight: 600, color: "#16a34a", whiteSpace: "nowrap" }}>AED {vVendorTotal.toFixed(2)}</td>
                          <td style={{ padding: "7px 10px" }}>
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
          );
        })()}

        {/* Product FAQs */}
        {Array.isArray(item.faqs) && item.faqs.length > 0 && (
          <div style={{ margin: "16px 16px 0", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "16px 18px" }}>
            <p style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: "0 0 10px" }}>Product FAQs</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {item.faqs.map((f, fi) => (
                <div key={fi} style={{ background: "#f9fafb", borderRadius: 8, padding: "10px 14px", border: "1px solid #f3f4f6" }}>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "#111827", margin: "0 0 4px" }}>Q: {f.question}</p>
                  <p style={{ fontSize: 13, color: "#4b5563", margin: 0 }}>A: {f.answer}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stock Movement History */}
        <div style={{ margin: "16px 16px 0" }}>
          <p style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: "0 0 12px" }}>Stock Movement History</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {item.movements.map((m, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 18px", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12 }}>
                <div style={{ flexShrink: 0 }}>
                  {m.type === "out"
                    ? <ArrowDownCircle size={28} color="#ef4444" strokeWidth={1.8} />
                    : <ArrowUpCircle size={28} color="#22c55e" strokeWidth={1.8} />
                  }
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "#111827", margin: 0 }}>{m.type === "out" ? `Stock Out: ${m.units} units` : `Stock In: ${m.units} units`}</p>
                  <p style={{ fontSize: 13, color: "#6b7280", margin: "3px 0 0" }}>{m.reason}</p>
                  {m.notes && (
                    <p style={{ fontSize: 12, color: "#4b5563", margin: "3px 0 0", fontStyle: "italic" }}>Note: {m.notes}</p>
                  )}
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <p style={{ fontSize: 13, color: "#6b7280", margin: 0 }}>{m.date}</p>
                  <p style={{ fontSize: 13, color: "#6b7280", margin: "3px 0 0" }}>{m.by}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer buttons */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, padding: "20px 16px 24px" }}>
          <button onClick={onClose} style={{ padding: "10px 28px", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#374151", background: "#fff", cursor: "pointer" }}>Close</button>
          <button onClick={() => { onClose(); onAdjust(item); }} style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 24px", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#fff", background: "#f97316", cursor: "pointer" }}>
            <SlidersHorizontal size={14} /> Adjust Stock
          </button>
        </div>

      </div>
    </div>
  );
}

/* ─── ADJUST MODAL ─── */
function AdjustModal({ item, onClose, onConfirm }) {
  const linkedVariants = Array.isArray(item.product?.variants) ? item.product.variants.filter((v) => v.isActive !== false) : [];
  const hasMultipleVariants = linkedVariants.length > 1;
  const [allocationMode, setAllocationMode] = useState("single"); // "single" | "distribute"
  const [selectedVariantId, setSelectedVariantId] = useState(linkedVariants.length > 0 ? String(linkedVariants[0]._id || "") : "");
  const [variantQuantities, setVariantQuantities] = useState(() => {
    const init = {};
    linkedVariants.forEach((v) => {
      init[String(v._id || v.sku)] = "";
    });
    return init;
  });
  const [adjustType, setAdjustType] = useState("in");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");
  const [notes, setNotes] = useState("");
  const [reasonOpen, setReasonOpen] = useState(false);
  const [hoveredReason, setHoveredReason] = useState(null);
  const reasonRef = useRef(null);

  useEffect(() => {
    const h = (e) => { if (reasonRef.current && !reasonRef.current.contains(e.target)) setReasonOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const selectedVariant = linkedVariants.find((v) => String(v._id) === String(selectedVariantId)) || null;
  const isDistributeMode = hasMultipleVariants && allocationMode === "distribute";

  const variantAllocationsList = isDistributeMode
    ? linkedVariants
      .map((v) => ({
        variantId: String(v._id || ""),
        sku: v.sku || "",
        currentStock: Number(v.currentStock || 0),
        units: Math.max(0, parseInt(variantQuantities[String(v._id || v.sku)] || "0", 10) || 0),
      }))
      .filter((a) => a.units > 0)
    : [];

  const qty = isDistributeMode
    ? variantAllocationsList.reduce((sum, a) => sum + a.units, 0)
    : (parseInt(quantity, 10) || 0);

  const anyVariantExceedsOut =
    isDistributeMode &&
    adjustType === "out" &&
    variantAllocationsList.some((a) => a.units > a.currentStock);

  const exceedsStockOut = (adjustType === "out" && qty > item.currentStock) || anyVariantExceedsOut;
  const newStock = adjustType === "in" ? item.currentStock + qty : Math.max(0, item.currentStock - qty);
  const isSupplierShipment = adjustType === "in" && reason === "Supplier shipment";
  const unitEstPrice = selectedVariant
    ? Number(selectedVariant.currentVendorPrice ?? item.purchaseCost ?? 0)
    : Number(item.purchaseCost ?? 0);
  const estimatedCost = Math.round(qty * unitEstPrice * 100) / 100;
  const canSubmit = adjustType && reason && qty > 0 && !exceedsStockOut;
  const currentReasons = adjustType === "in" ? adjustReasonsIn : adjustReasonsOut;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 16, width: 540, maxWidth: "100%", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 60px rgba(0,0,0,0.2)", overflow: "hidden" }}>
        {/* Fixed Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "22px 28px 16px", borderBottom: "1px solid #f3f4f6", flexShrink: 0 }}>
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 700, color: "#111827", margin: 0 }}>Adjust Stock Level</h2>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "4px 0 0" }}>Add or remove stock for {item.name}</p>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", padding: 4 }}><X size={22} color="#6b7280" /></button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: "20px 28px", overflowY: "auto", flex: 1 }}>
          <div style={{ marginBottom: 18 }}>
            <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 2px" }}>Current Stock</p>
            <p style={{ fontSize: 30, fontWeight: 700, color: "#111827", margin: 0 }}>{item.currentStock} units</p>
          </div>

          {/* Adjustment Type */}
          <div style={{ marginBottom: 16 }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: "#111827", margin: "0 0 8px" }}>Adjustment Type <span style={{ color: "#ef4444" }}>*</span></p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button type="button" onClick={() => { setAdjustType("in"); setReason(""); setReasonOpen(false); }}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "11px 14px", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer",
                  border: adjustType === "in" ? "none" : "1.5px solid #e5e7eb",
                  background: adjustType === "in" ? "#22c55e" : "#fff",
                  color: adjustType === "in" ? "#fff" : "#374151",
                  transition: "all 0.15s"
                }}>
                <Plus size={15} /> Stock In
              </button>
              <button type="button" onClick={() => { setAdjustType("out"); setReason(""); setReasonOpen(false); }}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "11px 14px", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer",
                  border: adjustType === "out" ? "none" : "1.5px solid #e5e7eb",
                  background: adjustType === "out" ? "#ef4444" : "#fff",
                  color: adjustType === "out" ? "#fff" : "#374151",
                  transition: "all 0.15s"
                }}>
                <span style={{ fontSize: 18, lineHeight: 1, marginTop: -1 }}>−</span> Stock Out
              </button>
            </div>
          </div>

          {/* Target Variant selector / Per-variant distribution (shown when item has multiple linked product variants) */}
          {hasMultipleVariants && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: "#111827", margin: 0 }}>Variant Allocation</p>
                <div style={{ display: "inline-flex", background: "#f3f4f6", borderRadius: 8, padding: 2, gap: 2 }}>
                  <button
                    type="button"
                    onClick={() => setAllocationMode("single")}
                    style={{
                      padding: "4px 10px", fontSize: 11.5, fontWeight: 600, borderRadius: 6, border: "none", cursor: "pointer",
                      background: allocationMode === "single" ? "#fff" : "transparent",
                      color: allocationMode === "single" ? "#111827" : "#6b7280",
                      boxShadow: allocationMode === "single" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                    }}
                  >
                    Single Variant
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllocationMode("distribute")}
                    style={{
                      padding: "4px 10px", fontSize: 11.5, fontWeight: 600, borderRadius: 6, border: "none", cursor: "pointer",
                      background: allocationMode === "distribute" ? "#fff" : "transparent",
                      color: allocationMode === "distribute" ? "#111827" : "#6b7280",
                      boxShadow: allocationMode === "distribute" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                    }}
                  >
                    Per Variant
                  </button>
                </div>
              </div>

              {allocationMode === "single" ? (
                <select
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(e.target.value)}
                  style={{
                    width: "100%", border: "1.5px solid #e5e7eb", borderRadius: 8,
                    padding: "10px 12px", fontSize: 13, outline: "none", background: "#fff",
                    color: "#111827", cursor: "pointer"
                  }}
                >
                  {linkedVariants.map((v) => {
                    const attrs = Array.isArray(v.attributes) && v.attributes.length > 0
                      ? v.attributes.map((a) => `${a.name}: ${a.value}`).join(" / ")
                      : (v.combinationKey || "Standard");
                    return (
                      <option key={v._id || v.sku} value={String(v._id || "")}>
                        {attrs} ({v.sku}) — Current Stock: {v.currentStock ?? 0}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, maxHeight: 200, overflowY: "auto", background: "#fafafa" }}>
                  {linkedVariants.map((v, idx) => {
                    const key = String(v._id || v.sku);
                    const cur = Number(v.currentStock || 0);
                    const deltaVal = Math.max(0, parseInt(variantQuantities[key] || "0", 10) || 0);
                    const nextVal = adjustType === "in" ? cur + deltaVal : Math.max(0, cur - deltaVal);
                    const badOut = adjustType === "out" && deltaVal > cur;
                    const attrs = Array.isArray(v.attributes) && v.attributes.length > 0
                      ? v.attributes.map((a) => `${a.name}: ${a.value}`).join(" / ")
                      : (v.combinationKey || v.sku || "Standard");
                    return (
                      <div key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 12px", borderBottom: idx < linkedVariants.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{attrs}</div>
                          <div style={{ fontSize: 11, color: badOut ? "#dc2626" : "#6b7280" }}>
                            {v.sku} · Stock: {cur}{deltaVal > 0 ? ` → ${nextVal}` : ""}
                          </div>
                        </div>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={variantQuantities[key] ?? ""}
                          onChange={(e) => setVariantQuantities((prev) => ({ ...prev, [key]: e.target.value }))}
                          style={{
                            width: 78, border: badOut ? "1.5px solid #ef4444" : "1px solid #d1d5db",
                            borderRadius: 7, padding: "6px 8px", fontSize: 13, fontWeight: 600, textAlign: "center",
                            background: "#fff", color: "#111827", outline: "none"
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Quantity (for single-variant or non-variant items) */}
          {!isDistributeMode && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#111827", margin: "0 0 6px" }}>Quantity <span style={{ color: "#ef4444" }}>*</span></p>
              <input
                type="number" min="1" placeholder="Enter quantity" value={quantity}
                onChange={e => setQuantity(e.target.value)}
                style={{
                  width: "100%", border: exceedsStockOut ? "1.5px solid #ef4444" : (quantity ? "1.5px solid #f97316" : "1.5px solid #e5e7eb"),
                  borderRadius: 8, padding: "10px 12px", fontSize: 14, outline: "none",
                  boxSizing: "border-box", color: "#111827", transition: "border-color 0.15s"
                }}
              />
              {exceedsStockOut && (
                <p style={{ fontSize: 12, color: "#dc2626", fontWeight: 600, margin: "6px 0 0" }}>
                  Cannot remove {qty} units: only {item.currentStock} units available in stock.
                </p>
              )}
            </div>
          )}
          {isDistributeMode && anyVariantExceedsOut && (
            <p style={{ fontSize: 12, color: "#dc2626", fontWeight: 600, margin: "-8px 0 12px" }}>
              One or more variants exceed their available stock.
            </p>
          )}

          {/* Reason Dropdown (opens cleanly upward so options are never clipped by modal/viewport bottom) */}
          <div style={{ marginBottom: 16 }} ref={reasonRef}>
            <p style={{ fontSize: 14, fontWeight: 600, color: "#111827", margin: "0 0 6px" }}>Reason <span style={{ color: "#ef4444" }}>*</span></p>
            <div style={{ position: "relative" }}>
              <button type="button" onClick={() => setReasonOpen(!reasonOpen)}
                style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                  border: reasonOpen ? "1.5px solid #111827" : "1.5px solid #e5e7eb", borderRadius: 8, padding: "10px 12px",
                  fontSize: 14, color: reason ? "#111827" : "#9ca3af", background: "#fff",
                  cursor: "pointer", textAlign: "left"
                }}>
                <span>{reason || "Select reason"}</span>
                <ChevronDown size={15} color="#6b7280" style={{ transform: reasonOpen ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
              </button>
              {reasonOpen && (
                <div
                  className="admin-dropdown-scroll"
                  style={{
                    position: "absolute", bottom: "calc(100% + 6px)", left: 0, right: 0,
                    background: "#fff", border: "1px solid #d1d5db", borderRadius: 10,
                    boxShadow: "0 -8px 24px rgba(0,0,0,0.14)", zIndex: 250,
                    maxHeight: 220, overflowY: "auto"
                  }}
                >
                  {currentReasons.map(r => (
                    <div key={r} onClick={() => { setReason(r); setReasonOpen(false); }}
                      style={{
                        padding: "11px 16px", fontSize: 14,
                        color: r === reason ? "#f97316" : hoveredReason === r ? "#111827" : "#374151",
                        background: r === reason ? "#fff7ed" : hoveredReason === r ? "#f9fafb" : "#fff",
                        cursor: "pointer", fontWeight: r === reason ? 600 : 400,
                        transition: "background 0.1s",
                        borderBottom: "1px solid #f3f4f6"
                      }}
                      onMouseEnter={() => setHoveredReason(r)}
                      onMouseLeave={() => setHoveredReason(null)}>
                      {r}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Supplier Shipment Payment Details (recorded in Vendor Purchase History) */}
          {isSupplierShipment && (
            <div style={{ marginBottom: 16, padding: "14px 16px", borderRadius: 10, background: "#fff7ed", border: "1px solid #fed7aa" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: "#9a3412", margin: 0 }}>
                  Supplier Shipment Payment Details
                </p>
                {item.vendor && (
                  <span style={{ fontSize: 11, fontWeight: 600, color: "#c2410c", background: "#ffedd5", padding: "2px 8px", borderRadius: 999 }}>
                    Vendor: {item.vendor}
                  </span>
                )}
              </div>
              <p style={{ fontSize: 11.5, color: "#9a3412", margin: "0 0 12px" }}>
                Added units will be permanently recorded in the vendor&apos;s Purchase History.
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Payment Amount (AED)</label>
                    {estimatedCost > 0 && (
                      <button
                        type="button"
                        onClick={() => setPaymentAmount(String(estimatedCost))}
                        style={{ border: "none", background: "none", color: "#ea580c", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 }}
                      >
                        Full ({estimatedCost})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0.00"
                    value={paymentAmount}
                    onChange={e => setPaymentAmount(e.target.value)}
                    style={{
                      width: "100%", border: "1px solid #d1d5db", borderRadius: 8,
                      padding: "9px 11px", fontSize: 13, outline: "none", background: "#fff",
                      boxSizing: "border-box", color: "#111827"
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 5 }}>Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={e => setPaymentMethod(e.target.value)}
                    style={{
                      width: "100%", border: "1px solid #d1d5db", borderRadius: 8,
                      padding: "9px 11px", fontSize: 13, outline: "none", background: "#fff",
                      cursor: "pointer", color: "#111827"
                    }}
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="In Hand">In Hand</option>
                    <option value="Cash & Cheques">Cash & Cheques</option>
                    <option value="Credit">Credit</option>
                    <option value="Card">Card</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Transaction / Adjustment Note */}
          <div style={{ marginBottom: qty > 0 ? 16 : 6 }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: "#111827", margin: "0 0 6px" }}>Note (Optional)</p>
            <textarea
              rows={2}
              placeholder={isSupplierShipment ? "Add invoice #, shipment ref, or transaction note..." : "Add an optional note for this adjustment..."}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              style={{
                width: "100%", border: "1.5px solid #e5e7eb", borderRadius: 8,
                padding: "9px 12px", fontSize: 13, outline: "none", resize: "none",
                boxSizing: "border-box", color: "#111827", fontFamily: "inherit"
              }}
            />
          </div>

          {/* New Stock Level Preview */}
          {qty > 0 && (
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 2px" }}>New Stock Level</p>
                <p style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>{newStock} units</p>
              </div>
              {isSupplierShipment && estimatedCost > 0 && (
                <div style={{ textAlign: "right" }}>
                  <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 2px" }}>Est. Shipment Cost</p>
                  <p style={{ fontSize: 16, fontWeight: 700, color: "#ea580c", margin: 0 }}>AED {estimatedCost.toFixed(2)}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, padding: "16px 28px 20px", borderTop: "1px solid #f3f4f6", flexShrink: 0, background: "#fff" }}>
          <button type="button" onClick={onClose} style={{ padding: "10px 22px", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "#374151", background: "#fff", cursor: "pointer" }}>Cancel</button>
          <button
            type="button"
            onClick={() => {
              if (canSubmit) {
                onConfirm(item.id, adjustType, qty, reason, {
                  paymentAmount: isSupplierShipment ? (parseFloat(paymentAmount) || 0) : 0,
                  paymentMethod: isSupplierShipment ? paymentMethod : "",
                  notes: notes.trim(),
                  variantId: !isDistributeMode ? (selectedVariant?._id || null) : null,
                  variantSku: !isDistributeMode ? (selectedVariant?.sku || "") : "",
                  variantAllocations: isDistributeMode ? variantAllocationsList.map(({ variantId, sku, units }) => ({ variantId, sku, units })) : null,
                  idempotencyKey: `ADJ-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                });
                onClose();
              }
            }}
            style={{
              padding: "10px 22px", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600,
              color: "#fff", background: "#f97316", cursor: canSubmit ? "pointer" : "not-allowed",
              opacity: canSubmit ? 1 : 0.5
            }}
            disabled={!canSubmit}>
            Confirm Adjustment
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── MAIN PAGE ─── */
export default function InventoryManagement() {
  const navigate = useNavigate();
  const [data, setData] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [warehouseFilter, setWarehouseFilter] = useState("All Warehouses");
  const [warehouseListOptions, setWarehouseListOptions] = useState(warehouseOptions);
  const [categoriesList, setCategoriesList] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [subCategoryFilter, setSubCategoryFilter] = useState("All Subcategories");
  const [expandedVariants, setExpandedVariants] = useState({});
  const importInputRef = useRef(null);

  const fetchInventory = () => {
    inventoryAPI.getAll()
      .then((res) => {
        const items = Array.isArray(res) ? res : (res.inventory || res.items || res.data || res.available || []);
        if (Array.isArray(items)) {
          const mapped = items.map((item, i) => {
            const productDoc = item.product;
            const effectiveVariants =
              Array.isArray(productDoc?.variants) && productDoc.variants.length > 0
                ? productDoc.variants
                : Array.isArray(item.variants) && item.variants.length > 0
                  ? item.variants
                  : [];
            const hasVariants = effectiveVariants.length > 0;
            const liveVariantStock = hasVariants
              ? effectiveVariants.filter(v => v.isActive !== false).reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0)
              : null;
            const stock = liveVariantStock != null ? liveVariantStock : (item.currentStock ?? item.stock ?? 0);
            const reorder = item.reorderPoint ?? 10;
            const status = stock === 0 ? "out_of_stock" : stock <= reorder ? "low_stock" : "in_stock";
            return {
              id: item._id || i,
              name: item.title || item.name || "Product Item",
              status,
              sku: item.sku || `SKU-${i}`,
              category: typeof item.category === "object" ? (item.category?.name || "General") : (item.categoryName || item.category || "General"),
              categoryCode: item.categoryCode || (typeof item.category === "object" ? item.category?.code : "") || "",
              subCategory: item.subCategory || "",
              subCategoryCode: item.subCategoryCode || "",
              vendor: item.brand || (typeof item.vendor === "string" ? item.vendor : "") || "",
              location: item.warehouse ? item.warehouse.slice(0, 15) : "Hub 1",
              warehouse: item.warehouse || "Central Hub - Mumbai",
              isActive: item.product ? item.product.isActive !== false : (item.isActive !== false),
              price: Number(item.price) || 0,
              purchaseCost: item.purchaseCost != null ? Number(item.purchaseCost) : 0,
              priceDisplay: item.priceDisplay || `AED ${(Number(item.price) || 0).toFixed(2)}`,
              sellingValuation: Number(item.sellingValuation ?? item.valuation?.sellingValuation ?? ((Number(item.price) || 0) * stock)),
              purchaseCostValuation: Number(item.purchaseCostValuation ?? item.valuation?.purchaseCostValuation ?? ((Number(item.price) || 0) * stock)),
              inventoryValuation: Number(item.inventoryValuation ?? item.sellingValuation ?? ((Number(item.price) || 0) * stock)),
              valuation: item.valuation || null,
              variantValuations: Array.isArray(item.variantValuations) ? item.variantValuations : [],
              paidAmount: Number(item.paidAmount) || 0,
              pendingAmount: Number(item.pendingAmount ?? 0),
              paymentStatus: item.paymentStatus || "Unpaid",
              deliveryCharge: Number(item.deliveryCharge) || 0,
              description: item.description || item.product?.description || "",
              currentStock: stock,
              purchasedStock: item.purchasedStock || item.maxCapacity || stock,
              reorderPoint: reorder,
              maxCapacity: item.maxCapacity || 100,
              lastRestocked: item.updatedAt ? new Date(item.updatedAt).toISOString().split("T")[0] : "",
              movements: (item.movements || []).map(m => ({
                type: m.type || "in",
                units: m.units || 0,
                reason: m.reason || "",
                date: m.date ? new Date(m.date).toISOString().split("T")[0] : "",
                by: m.by || "Admin User",
              })),
              faqs: item.faqs || [],
              specifications: item.specifications || [],
              images: (item.images || []).filter(img => typeof img === "string" && img.trim() && !img.includes("placehold.co")),
              isAddedToProducts: !!item.isAddedToProducts,
              product: item.product,
              attributes: Array.isArray(item.attributes) ? item.attributes : [],
              variants: Array.isArray(item.variants) ? item.variants : [],
            };
          });
          setData(mapped);
        }
      })
      .catch((err) => console.error("Inventory fetch error:", err));
  };

  const handleResetStatus = async (item) => {
    try {
      await inventoryAPI.resetStatus(item.id);
      toast.success(`Reset status for "${item.name}". It is now ready for product catalog.`);
      fetchInventory();
    } catch (err) {
      toast.error("Failed to reset status: " + (err.message || "Error"));
    }
  };

  useEffect(() => {
    fetchInventory();
    warehousesAPI.getAll()
      .then((res) => {
        const whs = Array.isArray(res) ? res : (Array.isArray(res?.warehouses) ? res.warehouses : []);
        const activeWarehouses = whs.filter((w) => {
          const st = String(w.status || "").toLowerCase().trim();
          return st === "active";
        });
        const activeNames = Array.from(new Set(activeWarehouses.map((w) => (w.name || "").trim()).filter(Boolean)));
        setWarehouseListOptions(["All Warehouses", ...activeNames]);
      })
      .catch((err) => console.error("Warehouses fetch error:", err));

    categoriesAPI.getAll()
      .then((res) => {
        const cats = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const activeCats = cats.filter(c => c.status !== "disabled" && c.status !== "inactive" && c.isActive !== false);
        setCategoriesList(activeCats);
      })
      .catch(() => { });
  }, []);

  useRealtimeInventory(() => {
    fetchInventory();
  });

  useRealtimeProducts(() => {
    fetchInventory();
  });

  const [showAdd, setShowAdd] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [adjustItem, setAdjustItem] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);

  const handleUpdate = async (id, payload) => {
    try {
      await inventoryAPI.update(id, payload);
      toast.success("Inventory product updated successfully");
      fetchInventory();
    } catch (err) {
      toast.error("Failed to update inventory product: " + (err.message || "Unknown error"));
      throw err;
    }
  };

  const currentUser = (() => {
    try {
      const cached = localStorage.getItem("adminUser") || localStorage.getItem("user");
      return cached ? JSON.parse(cached) : null;
    } catch (_) {
      return null;
    }
  })();
  const isSuperAdmin = currentUser?.role === "superadmin";

  const handleDeleteInventory = async (id) => {
    if (!isSuperAdmin) {
      toast.error("Access denied: Only Super Admin can delete inventory items.");
      return;
    }
    try {
      const res = await inventoryAPI.delete(id);
      toast.success(res?.message || "Inventory product removed successfully");
      fetchInventory();
    } catch (err) {
      toast.error("Failed to delete inventory product: " + (err.message || "Unknown error"));
      throw err;
    }
  };

  const activeCategories = categoriesList.filter(c => c.status !== "disabled" && c.status !== "inactive" && c.isActive !== false);

  const categoryOptions = [
    "All Categories",
    ...activeCategories.map(c => c.code ? `${c.name} (${c.code})` : c.name)
  ];

  const selectedCatObject = activeCategories.find(c => {
    if (categoryFilter === "All Categories") return false;
    const label = c.code ? `${c.name} (${c.code})` : c.name;
    return label === categoryFilter || c.name === categoryFilter || c.code === categoryFilter;
  });

  const availableSubCats = selectedCatObject
    ? (selectedCatObject.subCategories || []).filter(sc => sc.isActive !== false && sc.status !== "disabled" && sc.status !== "inactive")
    : activeCategories.flatMap(c => (c.subCategories || []).filter(sc => sc.isActive !== false && sc.status !== "disabled" && sc.status !== "inactive"));

  const subCategoryOptions = [
    "All Subcategories",
    ...Array.from(new Set(availableSubCats.map(sc => sc.code ? `${sc.name} (${sc.code})` : sc.name)))
  ];

  const filtered = data.filter(item => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.vendor.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.categoryCode && item.categoryCode.toLowerCase().includes(q)) ||
      (item.subCategory && item.subCategory.toLowerCase().includes(q)) ||
      (item.subCategoryCode && item.subCategoryCode.toLowerCase().includes(q)) ||
      item.warehouse.toLowerCase().includes(q);

    const matchStatus =
      statusFilter === "All Status" ||
      (statusFilter === "In Stock" && item.status === "in_stock") ||
      (statusFilter === "Low Stock" && item.status === "low_stock") ||
      (statusFilter === "Out of Stock" && item.status === "out_of_stock") ||
      (statusFilter === "Overstocked" && item.currentStock > item.maxCapacity * 0.9);

    const matchWH = warehouseFilter === "All Warehouses" || item.warehouse === warehouseFilter;

    const matchCat = categoryFilter === "All Categories" || (
      selectedCatObject
        ? (item.category?.toLowerCase() === selectedCatObject.name.toLowerCase() || (selectedCatObject.code && item.categoryCode?.toLowerCase() === selectedCatObject.code.toLowerCase()))
        : (item.category?.toLowerCase() === categoryFilter.toLowerCase() || (item.categoryCode && item.categoryCode.toLowerCase() === categoryFilter.toLowerCase()))
    );

    const matchSub = subCategoryFilter === "All Subcategories" || (
      availableSubCats.some(sc => {
        const scLabel = sc.code ? `${sc.name} (${sc.code})` : sc.name;
        if (scLabel === subCategoryFilter || sc.name === subCategoryFilter || sc.code === subCategoryFilter) {
          return (item.subCategory && item.subCategory.toLowerCase() === sc.name.toLowerCase()) ||
            (sc.code && item.subCategoryCode && item.subCategoryCode.toLowerCase() === sc.code.toLowerCase());
        }
        return false;
      }) || (item.subCategory && item.subCategory.toLowerCase() === subCategoryFilter.toLowerCase())
    );

    return matchSearch && matchStatus && matchWH && matchCat && matchSub;
  });

  const exportInventory = () => {
    downloadCSV(
      `inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Product ID", "Product", "SKU", "Category", "SubCategory", "Vendor", "Warehouse", "Price", "Current Stock", "Reorder Point", "Status"],
      filtered.map((item) => [item.id, item.name, item.sku, item.category, item.subCategory || "", item.vendor, item.warehouse, item.price, item.currentStock, item.reorderPoint, item.status])
    );
  };

  const downloadTemplate = () => {
    downloadCSV(
      "inventory-import-template.csv",
      ["Product", "SKU", "Category", "SubCategory", "Brand", "Warehouse", "Price", "Stock", "ReorderPoint"],
      [
        ["Sample Wireless Earbuds", "SKU-SAMPLE-001", "Electronics", "Audio", "Sony", "Central Warehouse", "199.00", "50", "10"],
        ["Sample Gaming Mouse", "SKU-SAMPLE-002", "Electronics", "Accessories", "Logitech", "Central Warehouse", "89.00", "30", "5"]
      ]
    );
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const lines = (await file.text()).split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) throw new Error("The CSV has no inventory rows");
      const parseRow = (line) => line.split(",").map((value) => value.trim().replace(/^"|"$/g, ""));
      const headers = parseRow(lines[0]).map((header) => header.toLowerCase().replace(/\s+/g, ""));
      const skuIndex = headers.indexOf("sku");
      const stockIndex = headers.findIndex((header) => ["stock", "currentstock", "quantity"].includes(header));
      const nameIndex = headers.findIndex((header) => ["product", "title", "name"].includes(header));
      const priceIndex = headers.indexOf("price");
      const catIndex = headers.indexOf("category");
      const subCatIndex = headers.findIndex((header) => ["subcategory", "subcat"].includes(header));
      const brandIndex = headers.findIndex((header) => ["brand", "vendor"].includes(header));
      const whIndex = headers.indexOf("warehouse");
      const reorderIndex = headers.findIndex((header) => ["reorderpoint", "reorder"].includes(header));

      if (skuIndex < 0 || stockIndex < 0) throw new Error("CSV must include at least SKU and Stock columns");

      const rows = lines.slice(1).map(parseRow).map((row) => ({
        sku: row[skuIndex],
        stock: Number(row[stockIndex]),
        name: nameIndex >= 0 ? row[nameIndex] : "",
        price: priceIndex >= 0 ? Number(row[priceIndex]) : 0,
        category: catIndex >= 0 ? row[catIndex] : "General",
        subCategory: subCatIndex >= 0 ? row[subCatIndex] : "",
        brand: brandIndex >= 0 ? row[brandIndex] : "Generic",
        warehouse: whIndex >= 0 ? row[whIndex] : (warehouseListOptions[1] || "Central Warehouse"),
        reorderPoint: reorderIndex >= 0 ? Number(row[reorderIndex]) : 10,
      })).filter((row) => row.sku && Number.isFinite(row.stock) && row.stock >= 0);

      let updatedCount = 0;
      let createdCount = 0;

      for (const row of rows) {
        const existing = data.find((item) => item.sku === row.sku);
        if (existing) {
          const stockDiff = Number(row.stock) - Number(existing.currentStock || 0);
          if (stockDiff !== 0) {
            await inventoryAPI.adjustStock(existing.id, {
              type: stockDiff > 0 ? "in" : "out",
              units: Math.abs(stockDiff),
              reason: "Manual correction",
              notes: "CSV bulk inventory import",
              by: "Admin User",
              idempotencyKey: `CSV-${existing.id}-${Date.now()}-${stockDiff}`,
            });
          }
          if (row.price) {
            await inventoryAPI.update(existing.id, { purchaseCost: row.price });
          }
          updatedCount++;
        } else if (row.name) {
          await inventoryAPI.create({
            title: row.name,
            sku: row.sku,
            brand: row.brand,
            categoryName: row.category,
            subCategory: row.subCategory,
            warehouse: row.warehouse,
            purchaseCost: row.price,
            price: 0,
            currentStock: row.stock,
            reorderPoint: row.reorderPoint,
          });
          createdCount++;
        }
      }

      fetchInventory();
      toast.success(`Import completed: ${updatedCount} updated, ${createdCount} created.`);
    } catch (err) {
      toast.error(err.message || "Failed to import inventory");
    }
  };

  const handleAdd = async (payload) => {
    try {
      await inventoryAPI.create(payload);
      toast.success("Product added to inventory successfully! You can now select it in the Products section.");
      fetchInventory();
    } catch (err) {
      toast.error("Failed to add product to inventory: " + (err.message || "Unknown error"));
      throw err;
    }
  };

  const handleConfirmAdjust = async (id, type, qty, reason, extra = {}) => {
    const item = data.find(i => i.id === id);
    if (!item) return;
    try {
      await inventoryAPI.adjustStock(id, {
        type,
        units: qty,
        reason,
        by: "Admin User",
        paymentAmount: extra.paymentAmount || 0,
        paymentMethod: extra.paymentMethod || "",
        notes: extra.notes || "",
        variantId: extra.variantId || null,
        variantSku: extra.variantSku || "",
        variantAllocations: Array.isArray(extra.variantAllocations) ? extra.variantAllocations : null,
        idempotencyKey: extra.idempotencyKey || "",
      });
      const newStock = type === "in" ? item.currentStock + qty : Math.max(0, item.currentStock - qty);
      const status = newStock === 0 ? "out_of_stock" : newStock <= item.reorderPoint ? "low_stock" : "in_stock";
      const movement = {
        type,
        units: qty,
        reason,
        notes: extra.notes || "",
        date: new Date().toISOString().split("T")[0],
        by: "Admin User",
      };
      setData(prev => prev.map(it => {
        if (it.id !== id) return it;
        return { ...it, currentStock: newStock, status, movements: [movement, ...it.movements] };
      }));
      toast.success(
        type === "in" && reason === "Supplier shipment"
          ? "Stock adjusted & recorded in vendor Purchase History"
          : "Stock adjusted successfully"
      );
      fetchInventory();
    } catch (err) {
      toast.error("Failed to adjust stock: " + err.message);
    }
  };

  const btnOutline = {
    display: "flex", alignItems: "center", gap: 6,
    border: "1px solid #e5e7eb", borderRadius: 8, padding: "9px 16px",
    fontSize: 14, color: "#374151", background: "#fff", cursor: "pointer",
    fontWeight: 500, whiteSpace: "nowrap"
  };
  const btnOrange = {
    display: "flex", alignItems: "center", gap: 6,
    border: "none", borderRadius: 8, padding: "9px 16px",
    fontSize: 14, color: "#fff", background: "#f97316", cursor: "pointer",
    fontWeight: 600, whiteSpace: "nowrap"
  };

  const btnRowDetails = {
    display: "flex", alignItems: "center", gap: 6,
    border: "1px solid #e5e7eb", borderRadius: 8, padding: "7px 16px",
    fontSize: 13, color: "#111827", background: "#fff", cursor: "pointer",
    fontWeight: 600, whiteSpace: "nowrap"
  };
  const btnRowEdit = {
    display: "flex", alignItems: "center", gap: 6,
    border: "1px solid #e5e7eb", borderRadius: 8, padding: "7px 16px",
    fontSize: 13, color: "#111827", background: "#fff", cursor: "pointer",
    fontWeight: 600, whiteSpace: "nowrap"
  };
  const btnRowAdjust = {
    display: "flex", alignItems: "center", gap: 6,
    border: "none", borderRadius: 8, padding: "7px 16px",
    fontSize: 13, color: "#fff", background: "#f97316", cursor: "pointer",
    fontWeight: 600, whiteSpace: "nowrap"
  };
  const btnRowDelete = {
    display: "flex", alignItems: "center", gap: 6,
    border: "1px solid #fecaca", borderRadius: 8, padding: "7px 16px",
    fontSize: 13, color: "#ef4444", background: "#fef2f2", cursor: "pointer",
    fontWeight: 600, whiteSpace: "nowrap"
  };

  return (
    <>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        @media (max-width: 768px) {
          .inv-stat-grid { grid-template-columns: 1fr 1fr !important; }
          .inv-row-meta { grid-template-columns: 1fr 1fr !important; }
          .inv-row-stock { grid-template-columns: 1fr 1fr 1fr !important; }
          .inv-toolbar { flex-wrap: wrap !important; }
          .inv-toolbar-search { min-width: 100% !important; }
          .inv-row-header { flex-direction: column !important; align-items: flex-start !important; gap: 8px !important; }
          .inv-row-buttons { width: 100%; justify-content: flex-end; }
          .modal-grid { grid-template-columns: 1fr !important; }
          .modal-details-grid { grid-template-columns: 1fr 1fr !important; }
          .adj-type-grid { grid-template-columns: 1fr 1fr !important; }
        }
        @media (max-width: 480px) {
          .inv-stat-grid { grid-template-columns: 1fr !important; }
          .inv-row-stock { grid-template-columns: 1fr 1fr !important; }
          .modal-details-grid { grid-template-columns: 1fr !important; }
          .modal-stock-grid { grid-template-columns: 1fr 1fr !important; }
        }
      `}</style>

      <div style={{ fontFamily: "'Inter','Segoe UI',sans-serif", fontSize: 15, background: "#f3f4f6", minHeight: "100vh", padding: "16px 28px 32px" }}>

        <h1 style={{ fontSize: 28, fontWeight: 700, color: "#111827", margin: 0, lineHeight: "36px" }}>Inventory</h1>
        <p style={{ fontSize: 15, color: "#6b7280", margin: "5px 0 20px" }}>Manage stock levels and warehouse inventory</p>

        {/* STAT CARDS */}
        <div className="inv-stat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 20 }}>
          {[
            { title: "Total Products", value: data.length, icon: <Package size={22} />, iconColor: "#3b82f6" },
            { title: "Low Stock Alerts", value: data.filter(i => i.status === "low_stock").length, icon: <AlertTriangle size={22} />, iconColor: "#eab308", badge: "Needs Attention" },
            { title: "Out of Stock", value: data.filter(i => i.status === "out_of_stock").length, icon: <TrendingDown size={22} />, iconColor: "#ef4444" },
            { title: "Total Value", value: `AED ${data.reduce((s, i) => s + Number(i.sellingValuation ?? i.inventoryValuation ?? (i.price * i.currentStock)), 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, icon: <BarChart3 size={22} />, iconColor: "#f97316" },
          ].map(card => (
            <div key={card.title} style={{ position: "relative", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: "22px 26px" }}>
              <p style={{ fontSize: 13, color: "#6b7280", fontWeight: 500, margin: 0 }}>{card.title}</p>
              <p style={{ fontSize: 30, fontWeight: 700, color: "#111827", margin: "8px 0 0", lineHeight: 1 }}>{card.value}</p>
              {card.badge && <span style={{ display: "inline-block", marginTop: 10, padding: "3px 12px", background: "#f97316", color: "#fff", borderRadius: 999, fontSize: 12, fontWeight: 700 }}>{card.badge}</span>}
              <div style={{ position: "absolute", top: 18, right: 20, color: card.iconColor }}>{card.icon}</div>
            </div>
          ))}
        </div>

        {/* STOCK MANAGEMENT */}
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, overflow: "visible", minHeight: "420px" }}>
          <div style={{ padding: "22px 26px", borderBottom: "1px solid #f3f4f6" }}>
            <p style={{ fontSize: 20, fontWeight: 700, color: "#111827", margin: "0 0 14px" }}>Stock Management</p>
            <div className="inv-toolbar" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <div className="inv-toolbar-search" style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #e5e7eb", borderRadius: 8, padding: "9px 13px", flex: 1, minWidth: 200, background: "#fff" }}>
                <Search size={15} color="#9ca3af" />
                <input style={{ border: "none", outline: "none", fontSize: 14, color: "#374151", background: "transparent", width: "100%" }} placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <CustomDropdown options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
              <CustomDropdown options={warehouseListOptions} value={warehouseFilter} onChange={setWarehouseFilter} />
              <CustomDropdown options={categoryOptions} value={categoryFilter} onChange={setCategoryFilter} />
              <CustomDropdown options={subCategoryOptions} value={subCategoryFilter} onChange={setSubCategoryFilter} />
              <button style={btnOutline} onClick={exportInventory} title="Export current inventory list"><Download size={15} />Export</button>
              <button style={btnOutline} onClick={downloadTemplate} title="Download CSV template for bulk importing inventory"><Download size={15} />Template</button>
              <input ref={importInputRef} type="file" accept=".csv,text/csv" onChange={handleImportFile} style={{ display: "none" }} />
              <button style={btnOrange} onClick={() => importInputRef.current?.click()}><Upload size={15} />Import</button>
              <button style={btnOrange} onClick={() => setShowAdd(true)}><Plus size={15} />Add Product</button>
            </div>
          </div>

          <div style={{ borderRadius: "0 0 14px 14px", overflow: "hidden" }}>
            {filtered.map((item, idx) => {
              const pct = item.maxCapacity > 0 ? Math.round((item.currentStock / item.maxCapacity) * 100) : 0;
              const barColor = item.status === "out_of_stock" ? "#ef4444" : item.status === "low_stock" ? "#f97316" : "#22c55e";
              return (
                <div key={item.id} style={{ padding: "22px 26px", borderBottom: idx < filtered.length - 1 ? "1px solid #f3f4f6" : "none" }}>

                  <div className="inv-row-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{item.name}</span>
                      <StatusBadge status={item.status} />
                      {item.isAddedToProducts ? (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0" }}>
                            ✓ In Product Catalog
                          </span>
                          <button
                            type="button"
                            style={{ background: "#f9fafb", border: "1px solid #d1d5db", borderRadius: 999, padding: "2px 8px", fontSize: 11, color: "#4b5563", cursor: "pointer", fontWeight: 500 }}
                            title="Reset link so this product can be re-added to catalog"
                            onClick={() => handleResetStatus(item)}
                          >
                            Reset Link
                          </button>
                        </div>
                      ) : (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe" }}>
                          Ready for Product Catalog
                        </span>
                      )}
                    </div>
                    <div className="inv-row-buttons" style={{ display: "flex", gap: 8 }}>
                      <button style={btnRowDetails} onClick={() => setDetailItem(item)}>
                        <Eye size={14} color="#111827" />Details
                      </button>
                      <button style={btnRowEdit} onClick={() => setEditItem(item)}>
                        <Pencil size={14} color="#111827" />Edit
                      </button>
                      <button style={btnRowAdjust} onClick={() => setAdjustItem(item)}>
                        <SlidersHorizontal size={14} />Adjust
                      </button>
                      {isSuperAdmin && (
                        <button style={btnRowDelete} onClick={() => setDeleteItem(item)} title="Delete Product (Super Admin only)">
                          <Trash2 size={14} color="#ef4444" />Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="inv-row-meta" style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr 1.2fr 1fr 1fr", gap: "8px 20px", marginBottom: 12 }}>
                    <div>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 2px" }}>SKU:</p>
                      <p style={{ fontSize: 12, color: "#6b7280", margin: 0, fontWeight: 500 }}>{item.sku}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 2px" }}>Category:</p>
                      <p style={{ fontSize: 15, fontWeight: 600, color: "#111827", margin: 0 }}>
                        {item.category}
                        {item.categoryCode && (
                          <span style={{ display: "block", fontSize: 11, color: "#ea580c", fontWeight: 600 }}>
                            Code: {item.categoryCode}
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 2px" }}>Subcategory:</p>
                      <p style={{ fontSize: 15, fontWeight: 600, color: item.subCategory ? "#111827" : "#9ca3af", margin: 0 }}>
                        {item.subCategory || "—"}
                        {item.subCategoryCode && (
                          <span style={{ display: "block", fontSize: 11, color: "#4b5563", fontWeight: 500 }}>
                            Code: {item.subCategoryCode}
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 2px" }}>Vendor:</p>
                      <p style={{ fontSize: 15, fontWeight: 600, color: "#111827", margin: 0 }}>{item.vendor}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 2px" }}>Location:</p>
                      <p style={{ fontSize: 15, fontWeight: 600, color: "#111827", margin: 0 }}>📍 {item.location}</p>
                    </div>
                  </div>

                  <div className="inv-row-stock" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 8 }}>
                    <div>
                      <p style={{ fontSize: 13, color: "#9ca3af", margin: "0 0 3px" }}>Current Stock:</p>
                      <p style={{ fontSize: 28, fontWeight: 700, color: "#111827", margin: 0, lineHeight: 1 }}>{item.currentStock}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 13, color: "#9ca3af", margin: "0 0 3px" }}>Reorder Point:</p>
                      <p style={{ fontSize: 28, fontWeight: 700, color: "#f97316", margin: 0, lineHeight: 1 }}>{item.reorderPoint}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 13, color: "#9ca3af", margin: "0 0 3px" }}>Max Capacity:</p>
                      <p style={{ fontSize: 28, fontWeight: 700, color: "#111827", margin: 0, lineHeight: 1 }}>{item.maxCapacity}</p>
                    </div>
                  </div>

                  <div style={{ marginTop: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                      <span style={{ fontSize: 13, color: "#9ca3af" }}>Stock Level</span>
                      <span style={{ fontSize: 13, color: "#9ca3af" }}>{pct}%</span>
                    </div>
                    <div style={{ width: "100%", height: 7, background: "#e5e7eb", borderRadius: 999, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: barColor, borderRadius: 999 }} />
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 20, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#9ca3af" }}>
                      <Calendar size={12} /> Last Restocked: {item.lastRestocked}
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#9ca3af" }}>
                      <RefreshCw size={12} /> {item.movements.length} movements
                    </span>
                    {(() => {
                      const cardVariants =
                        Array.isArray(item.product?.variants) && item.product.variants.length > 0
                          ? item.product.variants
                          : Array.isArray(item.variants) && item.variants.length > 0
                            ? item.variants
                            : [];
                      const showVars = cardVariants.length > 0 && (
                        cardVariants.length > 1 ||
                        (Array.isArray(cardVariants[0]?.attributes) && cardVariants[0].attributes.length > 0)
                      );
                      if (!showVars) return null;
                      const isExpanded = Boolean(expandedVariants[item.id]);
                      return (
                        <button
                          type="button"
                          onClick={() => setExpandedVariants(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                          style={{
                            marginLeft: "auto",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            padding: "4px 11px",
                            borderRadius: 999,
                            border: isExpanded ? "1px solid #f97316" : "1px solid #fed7aa",
                            background: isExpanded ? "#f97316" : "#fff7ed",
                            color: isExpanded ? "#fff" : "#c2410c",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all .15s",
                          }}
                        >
                          {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          {cardVariants.length} {cardVariants.length === 1 ? "Variant" : "Variants"} {isExpanded ? "(Hide)" : "(Show)"}
                        </button>
                      );
                    })()}
                  </div>

                  {/* Inline All-Variants Breakdown on Inventory Card */}
                  {(() => {
                    const cardVariants =
                      Array.isArray(item.product?.variants) && item.product.variants.length > 0
                        ? item.product.variants
                        : Array.isArray(item.variants) && item.variants.length > 0
                          ? item.variants
                          : [];
                    const showVars = cardVariants.length > 0 && (
                      cardVariants.length > 1 ||
                      (Array.isArray(cardVariants[0]?.attributes) && cardVariants[0].attributes.length > 0)
                    );
                    if (!showVars || !expandedVariants[item.id]) return null;

                    return (
                      <div style={{ marginTop: 14, border: "1px solid #e5e7eb", borderRadius: 10, background: "#fafafa", overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                          <thead>
                            <tr style={{ background: "#f3f4f6", borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontSize: 11, textTransform: "uppercase" }}>
                              <th style={{ padding: "8px 12px" }}>Variant / Attributes</th>
                              <th style={{ padding: "8px 12px" }}>SKU</th>
                              <th style={{ padding: "8px 12px", color: "#c2410c" }}>Vendor Price</th>
                              <th style={{ padding: "8px 12px" }}>Selling Price</th>
                              <th style={{ padding: "8px 12px" }}>Stock</th>
                              <th style={{ padding: "8px 12px" }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cardVariants.map((v, vIdx) => {
                              const vStock = Number(v.currentStock || 0);
                              const vVendor = Number(v.currentVendorPrice != null ? v.currentVendorPrice : (item.purchaseCost ?? 0));
                              const vSell = Number(v.sellingPrice != null ? v.sellingPrice : item.price || 0);
                              const attrStr = Array.isArray(v.attributes) && v.attributes.length > 0
                                ? v.attributes.map(a => `${a.name}: ${a.value}`).join(" | ")
                                : v.combinationKey || "Standard";
                              return (
                                <tr key={v._id || v.sku || vIdx} style={{ background: "#fff", borderBottom: vIdx < cardVariants.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                                  <td style={{ padding: "8px 12px", fontWeight: 600, color: "#111827" }}>{attrStr}</td>
                                  <td style={{ padding: "8px 12px", fontFamily: "monospace", fontSize: 11, color: "#64748b" }}>{v.sku}</td>
                                  <td style={{ padding: "8px 12px", fontWeight: 700, color: "#c2410c", whiteSpace: "nowrap" }}>AED {vVendor.toFixed(2)}</td>
                                  <td style={{ padding: "8px 12px", fontWeight: 600, color: "#111827", whiteSpace: "nowrap" }}>AED {vSell.toFixed(2)}</td>
                                  <td style={{ padding: "8px 12px", fontWeight: 700, color: vStock === 0 ? "#ef4444" : vStock <= item.reorderPoint ? "#f97316" : "#16a34a" }}>{vStock} units</td>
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
                    );
                  })()}
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div style={{ padding: 56, textAlign: "center", color: "#9ca3af", fontSize: 15 }}>No products found.</div>
            )}
          </div>
        </div>

        {showAdd && <AddProductModal onClose={() => setShowAdd(false)} onAdd={handleAdd} />}
        {editItem && <EditProductModal item={editItem} onClose={() => setEditItem(null)} onUpdate={handleUpdate} />}
        {deleteItem && <DeleteConfirmModal item={deleteItem} onClose={() => setDeleteItem(null)} onConfirm={handleDeleteInventory} />}
        {detailItem && <DetailsModal item={detailItem} onClose={() => setDetailItem(null)} onAdjust={(i) => { setDetailItem(null); setAdjustItem(i); }} />}
        {adjustItem && <AdjustModal item={adjustItem} onClose={() => setAdjustItem(null)} onConfirm={handleConfirmAdjust} />}
      </div>
    </>
  );
}