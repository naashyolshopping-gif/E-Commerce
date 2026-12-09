import { useState, useRef, useEffect, useMemo } from "react";
import {
  BarChart3, Download, Calendar, TrendingUp, TrendingDown,
  DollarSign, ShoppingCart, Users, Store, Filter, FileText, Eye,
  ChevronDown, Check, Box, Layers, AlertCircle, RefreshCw, Package, Tag, ArrowRight,
  Search, ArrowUpDown, ArrowUp, ArrowDown, RotateCcw, X
} from "lucide-react";
import { computeDropdownMenuStyle } from "../utils/dropdownPosition";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, BarChart, Bar, Legend,
} from "recharts";

import {
  dashboardAPI,
  productsAPI,
  vendorsAPI,
  couponsAPI,
  referralsAPI,
  ordersAPI,
  inventoryAPI,
  customersAPI,
} from "../services/api";
import { downloadCSV } from "../utils/exportCSV";

const dateOptions = [
  "All Time",
  "Today",
  "Yesterday",
  "Last 7 Days",
  "Last 30 Days",
  "This Month",
  "Last Month",
  "This Year",
];

const reportOptions = [
  "Overview",
  "Sales Report",
  "Products Report",
  "Vendors Report",
  "Customers Report",
  "Inventory Report",
  "Coupons Report",
  "Referrals Report",
];

const tabs = [
  "Overview",
  "Sales Report",
  "Products Report",
  "Vendors Report",
  "Customers Report",
  "Inventory Report",
  "Coupons Report",
  "Referrals Report",
];

function Dropdown({ open, setOpen, value, setValue, options, icon: Icon }) {
  const ref = useRef(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState({});

  const toggleOpen = () => {
    if (!open && btnRef.current) {
      setMenuStyle(
        computeDropdownMenuStyle(btnRef.current, {
          minWidth: 200,
          maxHeight: 260,
          offset: 5,
          zIndex: 9999,
        })
      );
    }
    setOpen(!open);
  };

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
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
    document.addEventListener("mousedown", handler);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handler);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open, setOpen]);

  return (
    <div className="relative" ref={ref}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggleOpen}
        className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-sm"
      >
        <Icon size={14} className="text-gray-500" />
        <span className="hidden sm:inline">{value}</span>
        <span className="sm:hidden text-xs">{value.length > 12 ? value.slice(0, 12) + "…" : value}</span>
        <ChevronDown size={14} className={`text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          ref={menuRef}
          style={menuStyle}
          className="admin-dropdown-scroll bg-white border border-gray-200 rounded-xl shadow-lg py-1"
        >
          {options.map((opt) => (
            <button
              type="button"
              key={opt}
              onClick={() => { setValue(opt); setOpen(false); }}
              className={`w-full flex items-center justify-between px-4 py-2 text-sm hover:bg-gray-50 transition-colors text-left ${opt === value ? "text-orange-500 font-semibold bg-orange-50/50" : "text-gray-700"}`}
            >
              <span>{opt}</span>
              {opt === value && <Check size={14} className="text-orange-500 shrink-0 ml-2" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Reusable Viewport-Safe Compact Select for Report Sub-Pages ── */
function CompactSelect({ value, onChange, options, prefix = "", icon: Icon = null, minWidth = 148 }) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({});
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      (options || []).map((o) =>
        typeof o === "object" && o !== null
          ? { value: String(o.value), label: String(o.label ?? o.value) }
          : { value: String(o), label: String(o) }
      ),
    [options]
  );

  const selectedObj = normalizedOptions.find((o) => o.value === String(value)) || normalizedOptions[0];
  const isFiltered = normalizedOptions.length > 0 && String(value) !== normalizedOptions[0].value && !prefix;

  const toggle = () => {
    if (!open && btnRef.current) {
      setMenuStyle(
        computeDropdownMenuStyle(btnRef.current, {
          minWidth: Math.max(minWidth, 165),
          maxHeight: 240,
          offset: 4,
          zIndex: 9999,
        })
      );
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (
        wrapRef.current && !wrapRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
          isFiltered
            ? "bg-orange-50 border-orange-300 text-orange-700"
            : "bg-white border-gray-200 text-gray-700 hover:border-orange-300 hover:bg-gray-50"
        }`}
        style={{ minWidth }}
      >
        <span className="flex items-center gap-1.5 truncate">
          {Icon && <Icon size={13} className={isFiltered ? "text-orange-500 shrink-0" : "text-gray-400 shrink-0"} />}
          {prefix && <span className="text-gray-400 font-normal">{prefix}</span>}
          <span className="truncate">{selectedObj?.label || value}</span>
        </span>
        <ChevronDown size={13} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""} ${isFiltered ? "text-orange-500" : "text-gray-400"}`} />
      </button>

      {open && (
        <div
          ref={menuRef}
          style={menuStyle}
          className="admin-dropdown-scroll bg-white border border-gray-200 rounded-xl shadow-xl py-1"
        >
          {normalizedOptions.map((opt) => {
            const active = opt.value === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs text-left transition-colors ${
                  active
                    ? "bg-orange-50 text-orange-600 font-semibold"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check size={13} className="text-orange-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Reusable Toolbar (Search + Filters + Sort + Reset) for Every Sub-Page ── */
function ReportToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  filters = [],
  sortValue,
  onSortChange,
  sortOptions = [],
  onReset,
  hasActiveFilters = false,
  shownCount,
  totalCount,
  unitLabel = "records",
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 mb-4 pb-3.5 border-b border-gray-100">
      <div className="flex flex-wrap items-center gap-2">
        {onSearchChange && (
          <div className="relative flex-1 sm:flex-none min-w-[200px] sm:w-56">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-gray-200 rounded-lg text-gray-700 placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 transition-all"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {filters.map((f) => (
          <CompactSelect
            key={f.key}
            value={f.value}
            onChange={f.onChange}
            options={f.options}
            icon={f.icon || Filter}
            minWidth={f.minWidth || 138}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {sortOptions.length > 0 && onSortChange && (
          <CompactSelect
            value={sortValue}
            onChange={onSortChange}
            options={sortOptions}
            prefix="Sort:"
            icon={ArrowUpDown}
            minWidth={175}
          />
        )}

        {hasActiveFilters && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg transition-colors"
            title="Reset filters and sorting"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        )}

        {shownCount !== undefined && totalCount !== undefined && (
          <span className="text-[11px] font-medium text-gray-400 whitespace-nowrap ml-1">
            {shownCount === totalCount
              ? `${totalCount} ${unitLabel}`
              : `${shownCount} of ${totalCount} ${unitLabel}`}
          </span>
        )}
      </div>
    </div>
  );
}

/* ── Clickable Sortable Table Header Cell ── */
function SortableTh({ label, sortKey, currentSort, onToggle, className = "" }) {
  const isAsc = currentSort === `${sortKey}_asc`;
  const isDesc = currentSort === `${sortKey}_desc`;
  const active = isAsc || isDesc;
  return (
    <th
      className={`pb-3 font-medium select-none cursor-pointer group ${className}`}
      onClick={() => onToggle(sortKey)}
      title={`Sort by ${label}`}
    >
      <span className={`inline-flex items-center gap-1 transition-colors ${active ? "text-orange-600 font-semibold" : "group-hover:text-gray-700"}`}>
        <span>{label}</span>
        {isAsc ? (
          <ArrowUp size={12} className="text-orange-500" />
        ) : isDesc ? (
          <ArrowDown size={12} className="text-orange-500" />
        ) : (
          <ArrowUpDown size={11} className="text-gray-300 group-hover:text-gray-500" />
        )}
      </span>
    </th>
  );
}

function StatCard({ label, value, change, positive, icon: Icon, iconBg }) {
  return (
    <div className="bg-white rounded-xl p-4 flex items-center justify-between border border-gray-100 shadow-sm flex-1 min-w-0">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-gray-500 mb-1">{label}</p>
        <p className="text-base sm:text-lg lg:text-xl font-bold text-gray-900 break-words leading-tight">{value}</p>
        <div className={`flex items-center gap-1 mt-1 text-xs font-medium ${positive ? "text-green-500" : "text-red-500"}`}>
          {positive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
          <span>{change}</span>
        </div>
      </div>
      <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0 ml-2 ${iconBg}`}>
        <Icon size={18} className="text-white" />
      </div>
    </div>
  );
}

const CustomLegend = ({ payload }) => (
  <div className="flex items-center justify-center gap-6 mt-2">
    {payload.map((entry) => (
      <div key={entry.value} className="flex items-center gap-2">
        <div
          className="w-3 h-3 rounded-full border-2"
          style={{ borderColor: entry.color, backgroundColor: "white" }}
        >
          <div
            className="w-1.5 h-1.5 rounded-full mx-auto mt-0.5"
            style={{ backgroundColor: entry.color }}
          />
        </div>
        <span className="text-xs sm:text-sm font-medium" style={{ color: entry.color }}>
          {entry.value === "orders" ? "Orders" : "Avg Order Value (AED)"}
        </span>
      </div>
    ))}
  </div>
);

export default function ReportsDashboard() {
  const [activeTab, setActiveTab] = useState("Overview");
  const [dateOpen, setDateOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [dateValue, setDateValue] = useState("Last 30 Days");
  const [reportValue, setReportValue] = useState("Overview");

  // Raw data from DB
  const [ordersList, setOrdersList] = useState([]);
  const [productsList, setProductsList] = useState([]);
  const [vendorsList, setVendorsList] = useState([]);
  const [customersList, setCustomersList] = useState([]);
  const [inventoryList, setInventoryList] = useState([]);
  const [couponsList, setCouponsList] = useState([]);
  const [referralsList, setReferralsList] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Per-Sub-Page Filter & Sort States ──
  // Tab 1: Overview
  const [overviewStatus, setOverviewStatus] = useState("All Status");
  const [overviewPayment, setOverviewPayment] = useState("All Payments");
  const [overviewCategory, setOverviewCategory] = useState("All Categories");
  const [overviewCategorySort, setOverviewCategorySort] = useState("revenue_desc");

  // Tab 2: Sales Report
  const [salesSearch, setSalesSearch] = useState("");
  const [salesStatus, setSalesStatus] = useState("All Status");
  const [salesPayment, setSalesPayment] = useState("All Payments");
  const [salesSort, setSalesSort] = useState("date_desc");
  const [salesCategorySort, setSalesCategorySort] = useState("revenue_desc");

  // Tab 3: Products Report
  const [productsSearch, setProductsSearch] = useState("");
  const [productsCategory, setProductsCategory] = useState("All Categories");
  const [productsStatus, setProductsStatus] = useState("All Status");
  const [productsSort, setProductsSort] = useState("units_desc");

  // Tab 4: Vendors Report
  const [vendorsSearch, setVendorsSearch] = useState("");
  const [vendorsStatus, setVendorsStatus] = useState("All Status");
  const [vendorsSort, setVendorsSort] = useState("revenue_desc");

  // Tab 5: Customers Report
  const [customersSearch, setCustomersSearch] = useState("");
  const [customersStatus, setCustomersStatus] = useState("All Status");
  const [customersActivity, setCustomersActivity] = useState("All Customers");
  const [customersSort, setCustomersSort] = useState("spent_desc");

  // Tab 6: Inventory Report
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryWarehouse, setInventoryWarehouse] = useState("All Warehouses");
  const [inventoryCategory, setInventoryCategory] = useState("All Categories");
  const [inventoryStatus, setInventoryStatus] = useState("All Status");
  const [inventorySort, setInventorySort] = useState("value_desc");

  // Tab 7: Coupons Report
  const [couponsSearch, setCouponsSearch] = useState("");
  const [couponsType, setCouponsType] = useState("All Types");
  const [couponsStatus, setCouponsStatus] = useState("All Status");
  const [couponsSort, setCouponsSort] = useState("used_desc");

  // Tab 8: Referrals Report
  const [referralsSearch, setReferralsSearch] = useState("");
  const [referralsStatus, setReferralsStatus] = useState("All Status");
  const [referralsActivity, setReferralsActivity] = useState("All Referrers");
  const [referralsSort, setReferralsSort] = useState("referrals_desc");

  const toggleSort = (setter, currentSort, key, defaultDir = "desc") => {
    if (currentSort === `${key}_desc`) {
      setter(`${key}_asc`);
    } else if (currentSort === `${key}_asc`) {
      setter(`${key}_desc`);
    } else {
      setter(`${key}_${defaultDir}`);
    }
  };

  // Sync tab selection with report dropdown
  const handleSelectReport = (val) => {
    setActiveTab(val);
    setReportValue(val);
  };

  const fetchAllData = () => {
    setLoading(true);
    Promise.allSettled([
      ordersAPI.getAll(),
      productsAPI.getAll({ limit: 1000 }),
      vendorsAPI.getAll(),
      customersAPI.getAll(),
      inventoryAPI.getAll({ limit: 1000 }),
      couponsAPI.getAll(),
      referralsAPI.getAll(),
    ]).then(([oRes, pRes, vRes, cRes, iRes, cpRes, rRes]) => {
      // 1. Orders
      if (oRes.status === "fulfilled") {
        const ords = oRes.value?.orders || oRes.value || [];
        setOrdersList(Array.isArray(ords) ? ords : []);
      }
      // 2. Products
      if (pRes.status === "fulfilled") {
        const prods = pRes.value?.products || pRes.value || [];
        setProductsList(Array.isArray(prods) ? prods : []);
      }
      // 3. Vendors
      if (vRes.status === "fulfilled") {
        const vens = vRes.value?.vendors || vRes.value || [];
        setVendorsList(Array.isArray(vens) ? vens : []);
      }
      // 4. Customers
      if (cRes.status === "fulfilled") {
        const custs = cRes.value?.users || cRes.value?.customers || cRes.value || [];
        setCustomersList(Array.isArray(custs) ? custs : []);
      }
      // 5. Inventory
      if (iRes.status === "fulfilled") {
        const invs = iRes.value?.items || iRes.value?.inventory || iRes.value?.data || iRes.value || [];
        setInventoryList(Array.isArray(invs) ? invs : []);
      }
      // 6. Coupons
      if (cpRes.status === "fulfilled") {
        const cou = Array.isArray(cpRes.value) ? cpRes.value : cpRes.value?.coupons || [];
        setCouponsList(cou);
      }
      // 7. Referrals
      if (rRes.status === "fulfilled") {
        const refs = Array.isArray(rRes.value) ? rRes.value : [];
        setReferralsList(refs);
      }
    }).finally(() => {
      setLoading(false);
    });
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // ── DATE RANGE FILTERING ──
  const filteredOrders = useMemo(() => {
    if (!Array.isArray(ordersList)) return [];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    let start = null;
    let end = null;

    if (dateValue === "Today") {
      start = startOfToday;
      end = endOfToday;
    } else if (dateValue === "Yesterday") {
      start = new Date(startOfToday);
      start.setDate(start.getDate() - 1);
      end = new Date(endOfToday);
      end.setDate(end.getDate() - 1);
    } else if (dateValue === "Last 7 Days") {
      start = new Date(startOfToday);
      start.setDate(start.getDate() - 6);
      end = endOfToday;
    } else if (dateValue === "Last 30 Days") {
      start = new Date(startOfToday);
      start.setDate(start.getDate() - 29);
      end = endOfToday;
    } else if (dateValue === "This Month") {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end = endOfToday;
    } else if (dateValue === "Last Month") {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    } else if (dateValue === "This Year") {
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      end = endOfToday;
    }

    if (!start && !end) return ordersList;

    return ordersList.filter((o) => {
      const dt = new Date(o.createdAt || o.orderDate || o.date || 0);
      if (isNaN(dt.getTime())) return true;
      if (start && dt < start) return false;
      if (end && dt > end) return false;
      return true;
    });
  }, [ordersList, dateValue]);

  // ── COMPUTED STATS ──
  const stats = useMemo(() => {
    const validOrders = filteredOrders.filter(o => o.orderStatus?.toLowerCase() !== "cancelled");
    const totalRev = validOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);
    const ordCount = validOrders.length;

    const uniqueCustomerIds = new Set();
    validOrders.forEach(o => {
      const id = o.user?._id || o.user?.id || o.user || o.email || o.shippingAddress?.email;
      if (id) uniqueCustomerIds.add(String(id));
    });

    const custCount = uniqueCustomerIds.size || (dateValue === "All Time" ? customersList.length : 0);
    const aov = ordCount > 0 ? totalRev / ordCount : 0;

    return {
      revenue: totalRev,
      orders: ordCount,
      customers: custCount,
      avgOrderValue: aov,
    };
  }, [filteredOrders, customersList, dateValue]);

  // ── OVERVIEW FILTERED ORDERS & CATEGORY SORTING ──
  const normalizePayLabel = (pm) => {
    const raw = String(pm || "cod").toLowerCase();
    if (raw === "cod" || raw.includes("cash")) return "COD";
    if (raw === "card" || raw === "stripe" || raw.includes("online")) return "Card / Online";
    return String(pm || "Other");
  };

  const overviewFilteredOrders = useMemo(() => {
    return filteredOrders.filter((o) => {
      if (overviewStatus !== "All Status") {
        const st = String(o.orderStatus || "pending").toLowerCase();
        if (st !== overviewStatus.toLowerCase()) return false;
      }
      if (overviewPayment !== "All Payments") {
        if (normalizePayLabel(o.paymentMethod) !== overviewPayment) return false;
      }
      if (overviewCategory !== "All Categories") {
        const hasCat = (o.items || []).some((it) => {
          const cat = it.categoryName || it.category || "General";
          const cName = typeof cat === "object" ? cat?.name || "General" : String(cat);
          return cName.toLowerCase() === overviewCategory.toLowerCase();
        });
        if (!hasCat) return false;
      }
      return true;
    });
  }, [filteredOrders, overviewStatus, overviewPayment, overviewCategory]);

  // ── REVENUE TREND CHART DATA (Overview uses overviewFilteredOrders; Sales uses filteredOrders) ──
  const buildRevenueTrend = (sourceOrders) => {
    if (!sourceOrders.length) {
      return [{ month: "No Orders", revenue: 0, orders: 0 }];
    }

    const isDaily = ["Today", "Yesterday", "Last 7 Days"].includes(dateValue);
    const grouped = {};

    sourceOrders.forEach((o) => {
      const dt = new Date(o.createdAt || o.orderDate || o.date || 0);
      let key = "";
      if (dateValue === "Today" || dateValue === "Yesterday") {
        const hr = dt.getHours();
        key = `${hr}:00`;
      } else if (isDaily) {
        key = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      } else {
        key = dt.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
      }

      if (!grouped[key]) {
        grouped[key] = { key, revenue: 0, orders: 0, sortDate: dt.getTime() };
      }
      const amt = Number(o.totalAmount) || 0;
      grouped[key].revenue += amt;
      grouped[key].orders += 1;
    });

    const arr = Object.values(grouped).sort((a, b) => a.sortDate - b.sortDate);
    return arr.map((item) => ({
      month: item.key,
      revenue: Math.round(item.revenue),
      orders: item.orders,
    }));
  };

  const revenueTrendData = useMemo(() => buildRevenueTrend(filteredOrders), [filteredOrders, dateValue]);
  const overviewRevenueTrendData = useMemo(() => buildRevenueTrend(overviewFilteredOrders), [overviewFilteredOrders, dateValue]);

  // ── SALES BY CATEGORY CHART DATA ──
  const buildCategoryData = (sourceOrders) => {
    const defaultColors = ["#F97316", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899", "#F59E0B", "#14B8A6"];
    const catMap = {};

    sourceOrders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const cat = it.categoryName || it.category || "General";
        const cName = typeof cat === "object" ? cat?.name || "General" : String(cat);
        const subtotal = (Number(it.price) || 0) * (Number(it.quantity) || 1);
        catMap[cName] = (catMap[cName] || 0) + subtotal;
      });
    });

    const entries = Object.entries(catMap);
    if (!entries.length) {
      const pCatMap = {};
      productsList.forEach((p) => {
        const cName = p.category?.name || p.categoryName || "General";
        pCatMap[cName] = (pCatMap[cName] || 0) + 1;
      });
      const pEntries = Object.entries(pCatMap);
      const totalP = productsList.length || 1;
      return pEntries.map(([name, count], i) => ({
        name,
        value: Math.round((count / totalP) * 100),
        color: defaultColors[i % defaultColors.length],
        revenue: 0,
      }));
    }

    const totalRevenue = entries.reduce((acc, [, val]) => acc + val, 0) || 1;
    return entries.map(([name, rev], i) => ({
      name,
      value: Math.round((rev / totalRevenue) * 100) || 1,
      color: defaultColors[i % defaultColors.length],
      revenue: Math.round(rev),
    }));
  };

  const categoryData = useMemo(() => buildCategoryData(filteredOrders), [filteredOrders, productsList]);

  const sortCategoryList = (list, sortKey) => {
    const copy = [...list];
    if (sortKey === "revenue_asc") copy.sort((a, b) => a.revenue - b.revenue || a.value - b.value);
    else if (sortKey === "share_desc") copy.sort((a, b) => b.value - a.value || b.revenue - a.revenue);
    else if (sortKey === "name_asc") copy.sort((a, b) => a.name.localeCompare(b.name));
    else copy.sort((a, b) => b.revenue - a.revenue || b.value - a.value);
    return copy;
  };

  const overviewCategoryData = useMemo(() => {
    const base = buildCategoryData(overviewFilteredOrders);
    const filtered = overviewCategory === "All Categories"
      ? base
      : base.filter((c) => c.name.toLowerCase() === overviewCategory.toLowerCase());
    return sortCategoryList(filtered, overviewCategorySort);
  }, [overviewFilteredOrders, productsList, overviewCategory, overviewCategorySort]);

  const sortedSalesCategoryData = useMemo(
    () => sortCategoryList(categoryData, salesCategorySort),
    [categoryData, salesCategorySort]
  );

  // ── ORDERS & AVERAGE ORDER VALUE LINE CHART DATA ──
  const ordersAvgData = useMemo(() => {
    return overviewRevenueTrendData.map((r) => ({
      month: r.month,
      orders: r.orders || 0,
      avg: r.orders > 0 ? Math.round(r.revenue / r.orders) : 0,
    }));
  }, [overviewRevenueTrendData]);

  // ── PRODUCTS PERFORMANCE LIST ──
  const topProductsList = useMemo(() => {
    const salesMap = {};
    filteredOrders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const pid = it.productId || it.product || it._id;
        const key = pid ? String(pid) : it.title || it.name;
        if (!salesMap[key]) {
          salesMap[key] = { unitsSold: 0, revenue: 0 };
        }
        const qty = Number(it.quantity) || 1;
        const price = Number(it.price) || 0;
        salesMap[key].unitsSold += qty;
        salesMap[key].revenue += qty * price;
      });
    });

    return productsList.map((p, i) => {
      const pid = String(p._id || p.id);
      const s = salesMap[pid] || salesMap[p.title || p.name] || { unitsSold: p.soldCount || 0, revenue: 0 };
      const totalStock = (p.variants || []).reduce((sum, v) => sum + (v.currentStock || 0), p.stock ?? 0);
      const unitPrice = p.variants?.[0]?.sellingPrice ?? p.price ?? 0;
      const rev = s.revenue || (s.unitsSold * unitPrice);

      return {
        id: pid,
        rank: i + 1,
        name: p.title || p.name || "Untitled Product",
        category: p.category?.name || p.categoryName || "General",
        unitsSold: s.unitsSold,
        revenue: rev,
        revenueDisplay: `AED ${rev.toLocaleString()}`,
        stock: totalStock,
        price: unitPrice,
        status: totalStock > 10 ? "In Stock" : totalStock > 0 ? "Low Stock" : "Out of Stock",
        stockColor: totalStock > 10 ? "bg-green-500" : totalStock > 0 ? "bg-orange-500" : "bg-red-500",
      };
    }).sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [productsList, filteredOrders]);

  // ── VENDORS PERFORMANCE LIST ──
  const vendorsPerformanceList = useMemo(() => {
    const vendorSales = {};
    filteredOrders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const vid = it.vendorId || it.vendor;
        if (vid) {
          const vKey = String(vid);
          if (!vendorSales[vKey]) {
            vendorSales[vKey] = { revenue: 0, orders: new Set() };
          }
          vendorSales[vKey].revenue += (Number(it.price) || 0) * (Number(it.quantity) || 1);
          vendorSales[vKey].orders.add(o._id || o.id);
        }
      });
    });

    return vendorsList.map((v, i) => {
      const vid = String(v._id || v.id);
      const vs = vendorSales[vid] || { revenue: v.totalRevenue || 0, orders: new Set() };
      const orderCount = vs.orders.size || v.totalOrders || 0;
      const rev = vs.revenue || v.totalRevenue || 0;
      const pCount = productsList.filter(p => {
        const pv = p.variants?.[0]?.currentVendor?._id || p.vendor?._id || p.vendor || p.brand;
        return pv && (String(pv) === vid || String(pv).toLowerCase() === (v.storeName || v.name || "").toLowerCase());
      }).length || v.totalProducts || 0;

      return {
        rank: i + 1,
        id: vid,
        name: v.storeName || v.name || "Vendor",
        owner: v.ownerName || v.owner?.name || v.name || "—",
        email: v.email || v.owner?.email || "—",
        phone: v.phone || "—",
        revenue: rev,
        revenueDisplay: `AED ${Number(rev).toLocaleString()}`,
        orders: orderCount,
        products: pCount,
        status: v.approvalStatus || v.status || "approved",
        commission: v.commissionRate ? `${v.commissionRate}%` : "10%",
      };
    }).sort((a, b) => b.revenue - a.revenue || b.orders - a.orders)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [vendorsList, filteredOrders, productsList]);

  // ── CUSTOMERS REPORT LIST ──
  const customersReportList = useMemo(() => {
    const custStats = {};
    filteredOrders.forEach((o) => {
      const uid = o.user?._id || o.user?.id || o.user || o.email;
      if (uid) {
        const key = String(uid);
        if (!custStats[key]) {
          custStats[key] = { count: 0, totalSpent: 0, lastOrder: o.createdAt };
        }
        custStats[key].count += 1;
        custStats[key].totalSpent += Number(o.totalAmount) || 0;
        if (new Date(o.createdAt) > new Date(custStats[key].lastOrder)) {
          custStats[key].lastOrder = o.createdAt;
        }
      }
    });

    return customersList.map((c, i) => {
      const cid = String(c._id || c.id);
      const cs = custStats[cid] || custStats[c.email] || { count: c.totalOrders || 0, totalSpent: c.totalSpent || 0, lastOrder: c.lastOrderDate };
      return {
        rank: i + 1,
        id: cid,
        name: c.name || "Customer",
        email: c.email || "—",
        phone: c.phone || "—",
        orders: cs.count,
        totalSpent: cs.totalSpent,
        totalSpentDisplay: `AED ${Number(cs.totalSpent).toLocaleString()}`,
        walletBalanceNum: Number(c.walletBalance) || 0,
        walletBalance: `AED ${(Number(c.walletBalance) || 0).toFixed(2)}`,
        status: c.isBanned || c.isBlocked ? "Banned" : "Active",
        joinedTimestamp: c.createdAt ? new Date(c.createdAt).getTime() : 0,
        joined: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "—",
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent || b.orders - a.orders)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [customersList, filteredOrders]);

  // ── INVENTORY REPORT LIST (Authoritative Variant-Level Valuation from Backend) ──
  const inventoryReportList = useMemo(() => {
    return inventoryList.map((item, i) => {
      const val = item.valuation || null;
      const stock = val ? val.currentAvailableStock : (item.currentStock ?? item.stock ?? 0);
      const reorder = item.reorderPoint ?? 10;
      const unitPrice = val ? val.weightedAvgSellingPrice : (Number(item.price) || 0);
      const totalVal = Number(item.sellingValuation ?? val?.sellingValuation ?? (stock * unitPrice));
      const unitPriceDisplay = item.priceDisplay || val?.priceDisplay || `AED ${unitPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const status = stock <= 0 ? "Out of Stock" : stock <= reorder ? "Low Stock" : "In Stock";
      const statusColor = stock <= 0 ? "bg-red-100 text-red-700" : stock <= reorder ? "bg-orange-100 text-orange-700" : "bg-green-100 text-green-700";

      return {
        rank: i + 1,
        id: item._id || item.id,
        name: item.title || item.name || "Inventory Item",
        sku: item.sku || "N/A",
        warehouse: item.warehouse || "Central Hub",
        category: item.categoryName || item.category?.name || "General",
        stock,
        reorder,
        unitPrice,
        unitPriceDisplay,
        totalValue: totalVal,
        totalValueDisplay: `AED ${totalVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        status,
        statusColor,
      };
    }).sort((a, b) => b.totalValue - a.totalValue);
  }, [inventoryList]);

  // ── DYNAMIC FILTER OPTION LISTS ──
  const orderStatusOptions = useMemo(() => {
    const statuses = Array.from(
      new Set(ordersList.map((o) => String(o.orderStatus || "pending").toLowerCase()).filter(Boolean))
    );
    return ["All Status", ...statuses.map((s) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))];
  }, [ordersList]);

  const paymentMethodOptions = useMemo(() => {
    const methods = Array.from(new Set(ordersList.map((o) => normalizePayLabel(o.paymentMethod)).filter(Boolean)));
    return ["All Payments", ...methods];
  }, [ordersList]);

  const allCategoryFilterOptions = useMemo(() => {
    const set = new Set();
    categoryData.forEach((c) => c.name && set.add(c.name));
    topProductsList.forEach((p) => p.category && set.add(p.category));
    inventoryReportList.forEach((i) => i.category && set.add(i.category));
    return ["All Categories", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [categoryData, topProductsList, inventoryReportList]);

  const productCategoryOptions = useMemo(() => {
    const set = new Set(topProductsList.map((p) => p.category).filter(Boolean));
    return ["All Categories", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [topProductsList]);

  const vendorStatusOptions = useMemo(() => {
    const set = new Set(vendorsPerformanceList.map((v) => String(v.status || "approved").toLowerCase()));
    return ["All Status", ...Array.from(set).map((s) => s.charAt(0).toUpperCase() + s.slice(1))];
  }, [vendorsPerformanceList]);

  const inventoryWarehouseOptions = useMemo(() => {
    const set = new Set(inventoryReportList.map((i) => i.warehouse).filter(Boolean));
    return ["All Warehouses", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [inventoryReportList]);

  const inventoryCategoryOptions = useMemo(() => {
    const set = new Set(inventoryReportList.map((i) => i.category).filter(Boolean));
    return ["All Categories", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [inventoryReportList]);

  const couponTypeOptions = useMemo(() => {
    const set = new Set(couponsList.map((c) => c.type || "Promotional").filter(Boolean));
    return ["All Types", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [couponsList]);

  // ── FILTERED & SORTED SUB-PAGE DATASETS ──
  // 2. Sales Orders
  const displayedSalesOrders = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    const list = filteredOrders.filter((o) => {
      const orderNo = String(o.orderNumber || (o._id ? `ORD-${o._id.slice(-6).toUpperCase()}` : "")).toLowerCase();
      const cust = String(o.user?.name || o.shippingAddress?.fullName || o.address?.fullName || "Customer").toLowerCase();
      const email = String(o.user?.email || "").toLowerCase();
      if (q && !orderNo.includes(q) && !cust.includes(q) && !email.includes(q)) return false;
      if (salesStatus !== "All Status") {
        const normSt = String(o.orderStatus || "pending").replace(/_/g, " ").toLowerCase();
        if (normSt !== salesStatus.toLowerCase()) return false;
      }
      if (salesPayment !== "All Payments") {
        if (normalizePayLabel(o.paymentMethod) !== salesPayment) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const dtA = new Date(a.createdAt || 0).getTime();
      const dtB = new Date(b.createdAt || 0).getTime();
      const amtA = Number(a.totalAmount) || 0;
      const amtB = Number(b.totalAmount) || 0;
      const itemsA = (a.items || []).length;
      const itemsB = (b.items || []).length;
      const custA = String(a.user?.name || a.shippingAddress?.fullName || "").toLowerCase();
      const custB = String(b.user?.name || b.shippingAddress?.fullName || "").toLowerCase();
      const ordA = String(a.orderNumber || a._id || "").toLowerCase();
      const ordB = String(b.orderNumber || b._id || "").toLowerCase();

      switch (salesSort) {
        case "date_asc": return dtA - dtB;
        case "amount_desc": return amtB - amtA;
        case "amount_asc": return amtA - amtB;
        case "items_desc": return itemsB - itemsA;
        case "items_asc": return itemsA - itemsB;
        case "customer_asc": return custA.localeCompare(custB);
        case "customer_desc": return custB.localeCompare(custA);
        case "order_asc": return ordA.localeCompare(ordB);
        case "order_desc": return ordB.localeCompare(ordA);
        case "date_desc":
        default:
          return dtB - dtA;
      }
    });
  }, [filteredOrders, salesSearch, salesStatus, salesPayment, salesSort]);

  // 3. Products Report
  const displayedProducts = useMemo(() => {
    const q = productsSearch.trim().toLowerCase();
    const list = topProductsList.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      if (productsCategory !== "All Categories" && p.category !== productsCategory) return false;
      if (productsStatus !== "All Status" && p.status !== productsStatus) return false;
      return true;
    });

    return [...list]
      .sort((a, b) => {
        switch (productsSort) {
          case "units_asc": return a.unitsSold - b.unitsSold;
          case "revenue_desc": return b.revenue - a.revenue;
          case "revenue_asc": return a.revenue - b.revenue;
          case "price_desc": return b.price - a.price;
          case "price_asc": return a.price - b.price;
          case "stock_desc": return b.stock - a.stock;
          case "stock_asc": return a.stock - b.stock;
          case "name_asc": return a.name.localeCompare(b.name);
          case "name_desc": return b.name.localeCompare(a.name);
          case "units_desc":
          default:
            return b.unitsSold - a.unitsSold || b.revenue - a.revenue;
        }
      })
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }));
  }, [topProductsList, productsSearch, productsCategory, productsStatus, productsSort]);

  // 4. Vendors Report
  const displayedVendors = useMemo(() => {
    const q = vendorsSearch.trim().toLowerCase();
    const list = vendorsPerformanceList.filter((v) => {
      if (
        q &&
        !v.name.toLowerCase().includes(q) &&
        !v.owner.toLowerCase().includes(q) &&
        !v.email.toLowerCase().includes(q) &&
        !String(v.phone || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (vendorsStatus !== "All Status" && String(v.status || "").toLowerCase() !== vendorsStatus.toLowerCase()) {
        return false;
      }
      return true;
    });

    return [...list]
      .sort((a, b) => {
        switch (vendorsSort) {
          case "revenue_asc": return a.revenue - b.revenue;
          case "orders_desc": return b.orders - a.orders;
          case "orders_asc": return a.orders - b.orders;
          case "products_desc": return b.products - a.products;
          case "products_asc": return a.products - b.products;
          case "name_asc": return a.name.localeCompare(b.name);
          case "name_desc": return b.name.localeCompare(a.name);
          case "revenue_desc":
          default:
            return b.revenue - a.revenue || b.orders - a.orders;
        }
      })
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }));
  }, [vendorsPerformanceList, vendorsSearch, vendorsStatus, vendorsSort]);

  // 5. Customers Report
  const displayedCustomers = useMemo(() => {
    const q = customersSearch.trim().toLowerCase();
    const list = customersReportList.filter((c) => {
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q) &&
        !String(c.phone || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (customersStatus !== "All Status" && c.status !== customersStatus) return false;
      if (customersActivity === "With Orders" && c.orders <= 0) return false;
      if (customersActivity === "No Orders" && c.orders > 0) return false;
      return true;
    });

    return [...list]
      .sort((a, b) => {
        switch (customersSort) {
          case "spent_asc": return a.totalSpent - b.totalSpent;
          case "orders_desc": return b.orders - a.orders;
          case "orders_asc": return a.orders - b.orders;
          case "wallet_desc": return (b.walletBalanceNum || 0) - (a.walletBalanceNum || 0);
          case "wallet_asc": return (a.walletBalanceNum || 0) - (b.walletBalanceNum || 0);
          case "joined_desc": return (b.joinedTimestamp || 0) - (a.joinedTimestamp || 0);
          case "joined_asc": return (a.joinedTimestamp || 0) - (b.joinedTimestamp || 0);
          case "name_asc": return a.name.localeCompare(b.name);
          case "name_desc": return b.name.localeCompare(a.name);
          case "spent_desc":
          default:
            return b.totalSpent - a.totalSpent || b.orders - a.orders;
        }
      })
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }));
  }, [customersReportList, customersSearch, customersStatus, customersActivity, customersSort]);

  // 6. Inventory Report
  const displayedInventory = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    const list = inventoryReportList.filter((inv) => {
      if (
        q &&
        !inv.name.toLowerCase().includes(q) &&
        !inv.sku.toLowerCase().includes(q) &&
        !inv.warehouse.toLowerCase().includes(q) &&
        !inv.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (inventoryWarehouse !== "All Warehouses" && inv.warehouse !== inventoryWarehouse) return false;
      if (inventoryCategory !== "All Categories" && inv.category !== inventoryCategory) return false;
      if (inventoryStatus !== "All Status" && inv.status !== inventoryStatus) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      switch (inventorySort) {
        case "value_asc": return a.totalValue - b.totalValue;
        case "stock_desc": return b.stock - a.stock;
        case "stock_asc": return a.stock - b.stock;
        case "price_desc": return b.unitPrice - a.unitPrice;
        case "price_asc": return a.unitPrice - b.unitPrice;
        case "name_asc": return a.name.localeCompare(b.name);
        case "name_desc": return b.name.localeCompare(a.name);
        case "sku_asc": return a.sku.localeCompare(b.sku);
        case "sku_desc": return b.sku.localeCompare(a.sku);
        case "value_desc":
        default:
          return b.totalValue - a.totalValue;
      }
    });
  }, [inventoryReportList, inventorySearch, inventoryWarehouse, inventoryCategory, inventoryStatus, inventorySort]);

  // 7. Coupons Report
  const displayedCoupons = useMemo(() => {
    const q = couponsSearch.trim().toLowerCase();
    const normalized = couponsList.map((c) => {
      const typeLabel = c.type || "Promotional";
      const scopeLabel =
        c.applicableType === "products"
          ? (c.applicableProducts?.[0]?.title || "Specified Product")
          : "All Products";
      const used = Number(c.usedCount) || 0;
      const discVal = Number(c.discountValue) || 0;
      const spend = used * discVal;
      const statusLabel = c.isActive !== false ? "Active" : "Expired";
      return {
        ...c,
        typeLabel,
        scopeLabel,
        used,
        discVal,
        spend,
        statusLabel,
      };
    });

    const filtered = normalized.filter((c) => {
      if (
        q &&
        !String(c.code || "").toLowerCase().includes(q) &&
        !c.typeLabel.toLowerCase().includes(q) &&
        !c.scopeLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (couponsType !== "All Types" && c.typeLabel !== couponsType) return false;
      if (couponsStatus !== "All Status" && c.statusLabel !== couponsStatus) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (couponsSort) {
        case "used_asc": return a.used - b.used;
        case "spend_desc": return b.spend - a.spend;
        case "spend_asc": return a.spend - b.spend;
        case "discount_desc": return b.discVal - a.discVal;
        case "discount_asc": return a.discVal - b.discVal;
        case "code_asc": return String(a.code || "").localeCompare(String(b.code || ""));
        case "code_desc": return String(b.code || "").localeCompare(String(a.code || ""));
        case "used_desc":
        default:
          return b.used - a.used || b.spend - a.spend;
      }
    });
  }, [couponsList, couponsSearch, couponsType, couponsStatus, couponsSort]);

  // 8. Referrals Report
  const displayedReferrals = useMemo(() => {
    const q = referralsSearch.trim().toLowerCase();
    const list = referralsList.filter((r) => {
      if (
        q &&
        !String(r.name || "").toLowerCase().includes(q) &&
        !String(r.email || "").toLowerCase().includes(q) &&
        !String(r.code || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      const st = String(r.status || "active").toLowerCase();
      if (referralsStatus !== "All Status" && st !== referralsStatus.toLowerCase()) return false;
      const refs = Number(r.referrals) || 0;
      if (referralsActivity === "With Referrals" && refs <= 0) return false;
      if (referralsActivity === "No Referrals" && refs > 0) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      const refA = Number(a.referrals) || 0;
      const refB = Number(b.referrals) || 0;
      const rewA = Number(a.rewardNum) || 0;
      const rewB = Number(b.rewardNum) || 0;
      const cpnA = Number(a.earnedCoupons) || 0;
      const cpnB = Number(b.earnedCoupons) || 0;
      const nameA = String(a.name || "");
      const nameB = String(b.name || "");

      switch (referralsSort) {
        case "referrals_asc": return refA - refB;
        case "reward_desc": return rewB - rewA;
        case "reward_asc": return rewA - rewB;
        case "coupons_desc": return cpnB - cpnA;
        case "coupons_asc": return cpnA - cpnB;
        case "name_asc": return nameA.localeCompare(nameB);
        case "name_desc": return nameB.localeCompare(nameA);
        case "referrals_desc":
        default:
          return refB - refA || rewB - rewA;
      }
    });
  }, [referralsList, referralsSearch, referralsStatus, referralsActivity, referralsSort]);

  // ── EXPORT CSV LOGIC (exports the exact filtered & sorted view of the active sub-page) ──
  const exportReport = () => {
    const dateStr = new Date().toISOString().slice(0, 10);

    if (activeTab === "Sales Report") {
      downloadCSV(
        `sales-report-${dateStr}.csv`,
        ["Order #", "Customer", "Date", "Items Count", "Payment Method", "Payment Status", "Order Status", "Total (AED)"],
        displayedSalesOrders.map((o) => [
          o.orderNumber || (o._id ? `ORD-${o._id.slice(-6).toUpperCase()}` : "ORD-N/A"),
          o.user?.name || o.shippingAddress?.fullName || "Customer",
          o.createdAt ? new Date(o.createdAt).toLocaleDateString() : "—",
          (o.items || []).length,
          o.paymentMethod || "COD",
          o.paymentStatus || "pending",
          o.orderStatus || "pending",
          Number(o.totalAmount || 0).toFixed(2),
        ])
      );
    } else if (activeTab === "Products Report") {
      downloadCSV(
        `products-report-${dateStr}.csv`,
        ["Rank", "Product Name", "Category", "Units Sold", "Unit Price (AED)", "Revenue (AED)", "Current Stock", "Status"],
        displayedProducts.map((p) => [p.displayRank, p.name, p.category, p.unitsSold, p.price.toFixed(2), p.revenue.toFixed(2), p.stock, p.status])
      );
    } else if (activeTab === "Vendors Report") {
      downloadCSV(
        `vendors-report-${dateStr}.csv`,
        ["Rank", "Vendor Name", "Owner", "Email", "Phone", "Total Products", "Total Orders", "Revenue (AED)", "Status"],
        displayedVendors.map((v) => [v.displayRank, v.name, v.owner, v.email, v.phone, v.products, v.orders, Number(v.revenue).toFixed(2), v.status])
      );
    } else if (activeTab === "Customers Report") {
      downloadCSV(
        `customers-report-${dateStr}.csv`,
        ["Rank", "Customer Name", "Email", "Phone", "Total Orders", "Total Spent (AED)", "Wallet Balance (AED)", "Status", "Joined Date"],
        displayedCustomers.map((c) => [c.displayRank, c.name, c.email, c.phone, c.orders, Number(c.totalSpent).toFixed(2), c.walletBalance, c.status, c.joined])
      );
    } else if (activeTab === "Inventory Report") {
      downloadCSV(
        `inventory-report-${dateStr}.csv`,
        ["Item Name", "SKU", "Warehouse", "Category", "Current Stock", "Reorder Point", "Unit Price (AED)", "Total Value (AED)", "Status"],
        displayedInventory.map((inv) => [inv.name, inv.sku, inv.warehouse, inv.category, inv.stock, inv.reorder, inv.unitPrice, inv.totalValue.toFixed(2), inv.status])
      );
    } else if (activeTab === "Coupons Report") {
      downloadCSV(
        `coupons-report-${dateStr}.csv`,
        ["Coupon Code", "Type", "Discount", "Scope", "Times Used", "Total Spend (AED)", "Status"],
        displayedCoupons.map((c) => [
          c.code,
          c.typeLabel,
          c.discountType === "flat" ? `AED ${c.discountValue}` : `${c.discountValue}%`,
          c.scopeLabel,
          c.used,
          c.spend.toFixed(2),
          c.statusLabel,
        ])
      );
    } else if (activeTab === "Referrals Report") {
      downloadCSV(
        `referrals-report-${dateStr}.csv`,
        ["Referrer Name", "Referral Code", "Email", "Total Referrals", "Reward Spend (AED)", "Coupons Available", "Status"],
        displayedReferrals.map((r) => [
          r.name,
          r.code,
          r.email,
          r.referrals || 0,
          `AED ${(Number(r.rewardNum) || 0).toFixed(2)}`,
          r.earnedCoupons || 0,
          r.status || "active",
        ])
      );
    } else {
      downloadCSV(
        `overview-summary-${dateStr}.csv`,
        ["Metric", "Value", "Date Filter"],
        [
          ["Total Revenue (AED)", stats.revenue.toFixed(2), dateValue],
          ["Total Orders", stats.orders, dateValue],
          ["Active Customers", stats.customers, dateValue],
          ["Average Order Value (AED)", stats.avgOrderValue.toFixed(2), dateValue],
        ]
      );
    }
  };

  return (
    <div className="min-h-screen font-sans" style={{ backgroundColor: "#f3f4f6" }}>
      <div className="max-w-full px-3 sm:px-4 lg:px-6 py-4 sm:py-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Reports</h1>
            <p className="text-sm text-gray-500 mt-0.5">Generate real-time analytics reports based on live system data</p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={fetchAllData}
              title="Refresh report data"
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors shadow-sm"
            >
              <RefreshCw size={14} className={loading ? "animate-spin text-orange-500" : "text-gray-500"} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              onClick={exportReport}
              className="flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors shadow-sm whitespace-nowrap"
            >
              <Download size={15} />
              Export Report
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="bg-white border border-gray-200 rounded-xl p-3 sm:p-4 mb-4 sm:mb-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-gray-700">
              <Filter size={15} className="text-orange-500" />
              <span>Filters:</span>
            </div>
            {/* Date Range Dropdown */}
            <Dropdown
              open={dateOpen}
              setOpen={setDateOpen}
              value={dateValue}
              setValue={setDateValue}
              options={dateOptions}
              icon={Calendar}
            />
            {/* Report Type Dropdown (Fully Synchronized with activeTab) */}
            <Dropdown
              open={reportOpen}
              setOpen={setReportOpen}
              value={reportValue}
              setValue={handleSelectReport}
              options={reportOptions}
              icon={FileText}
            />
          </div>

          <div className="text-xs text-gray-500 font-medium">
            Showing data for: <strong className="text-gray-800">{dateValue}</strong> ({filteredOrders.length} orders matched)
          </div>
        </div>

        {/* Stat Cards Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-5">
          <StatCard
            label="Total Revenue"
            value={`AED ${stats.revenue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            change={dateValue}
            positive
            icon={DollarSign}
            iconBg="bg-orange-500"
          />
          <StatCard
            label="Total Orders"
            value={stats.orders.toLocaleString()}
            change={dateValue}
            positive
            icon={ShoppingCart}
            iconBg="bg-blue-500"
          />
          <StatCard
            label="Active Customers"
            value={stats.customers.toLocaleString()}
            change={dateValue}
            positive
            icon={Users}
            iconBg="bg-green-500"
          />
          <StatCard
            label="Avg Order Value"
            value={`AED ${stats.avgOrderValue.toFixed(2)}`}
            change="Calculated"
            positive
            icon={BarChart3}
            iconBg="bg-orange-400"
          />
        </div>

        {/* Tabs Bar */}
        <div className="flex gap-1 mb-4 sm:mb-5 bg-white border border-gray-200 rounded-xl p-1 overflow-x-auto scrollbar-hide shadow-sm">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => handleSelectReport(tab)}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${
                activeTab === tab
                  ? "bg-orange-50 text-orange-600 font-bold border border-orange-200"
                  : "text-gray-500 hover:text-gray-700 hover:bg-gray-50"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* ── TAB 1: OVERVIEW ── */}
        {activeTab === "Overview" && (
          <div className="space-y-4 sm:space-y-5">
            {/* Overview Filtering & Sorting Bar */}
            <div className="bg-white border border-gray-200 rounded-xl px-4 pt-3.5 pb-0.5 shadow-sm">
              <ReportToolbar
                filters={[
                  { key: "ov-status", value: overviewStatus, onChange: setOverviewStatus, options: orderStatusOptions, minWidth: 140 },
                  { key: "ov-pay", value: overviewPayment, onChange: setOverviewPayment, options: paymentMethodOptions, minWidth: 145 },
                  { key: "ov-cat", value: overviewCategory, onChange: setOverviewCategory, options: allCategoryFilterOptions, minWidth: 155 },
                ]}
                sortValue={overviewCategorySort}
                onSortChange={setOverviewCategorySort}
                sortOptions={[
                  { value: "revenue_desc", label: "Category Revenue: High → Low" },
                  { value: "revenue_asc", label: "Category Revenue: Low → High" },
                  { value: "share_desc", label: "Category Share: High → Low" },
                  { value: "name_asc", label: "Category Name: A → Z" },
                ]}
                hasActiveFilters={
                  overviewStatus !== "All Status" ||
                  overviewPayment !== "All Payments" ||
                  overviewCategory !== "All Categories" ||
                  overviewCategorySort !== "revenue_desc"
                }
                onReset={() => {
                  setOverviewStatus("All Status");
                  setOverviewPayment("All Payments");
                  setOverviewCategory("All Categories");
                  setOverviewCategorySort("revenue_desc");
                }}
                shownCount={overviewFilteredOrders.length}
                totalCount={filteredOrders.length}
                unitLabel="orders"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

              {/* Revenue Trend */}
              <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-gray-900">Revenue Trend ({dateValue})</h3>
                  <span className="text-xs text-gray-500 font-medium">AED Currency</span>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={overviewRevenueTrendData}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F97316" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#F97316" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => [`AED ${Number(v).toLocaleString()}`, "Revenue"]} />
                    <Area type="monotone" dataKey="revenue" stroke="#F97316" strokeWidth={2} fill="url(#revGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Sales by Category */}
              <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-gray-900">Sales by Category</h3>
                  <span className="text-xs text-gray-500 font-medium">Distribution</span>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                  <PieChart width={180} height={180}>
                    <Pie data={overviewCategoryData} cx={85} cy={85} outerRadius={80} dataKey="value" paddingAngle={2}>
                      {overviewCategoryData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={(v, n) => [`${v}%`, n]} />
                  </PieChart>
                  <div className="admin-dropdown-scroll space-y-2 max-h-48 pr-1">
                    {overviewCategoryData.length === 0 ? (
                      <p className="text-xs text-gray-400">No matching categories.</p>
                    ) : (
                      overviewCategoryData.map((c) => (
                        <div key={c.name} className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                          <span className="text-gray-700 text-xs sm:text-sm font-medium">{c.name} {c.value}%</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Orders & AOV */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <h3 className="font-bold text-gray-900 mb-4">Orders & Average Order Value ({dateValue})</h3>
              <div className="h-[260px] sm:h-[300px] lg:h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ordersAvgData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="4 4" stroke="#e5e7eb" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6B7280" }} axisLine={false} tickLine={false} dy={8} />
                    <YAxis yAxisId="left" tick={{ fontSize: 12, fill: "#6B7280" }} axisLine={false} tickLine={false} width={35} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12, fill: "#6B7280" }} axisLine={false} tickLine={false} width={45} />
                    <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #e5e7eb", fontSize: "12px" }} />
                    <Legend content={<CustomLegend />} />
                    <Line yAxisId="left" type="monotone" dataKey="orders" stroke="#3B82F6" strokeWidth={2} dot={{ r: 4, fill: "white", stroke: "#3B82F6", strokeWidth: 2 }} activeDot={{ r: 5 }} name="orders" />
                    <Line yAxisId="right" type="monotone" dataKey="avg" stroke="#F97316" strokeWidth={2} dot={{ r: 4, fill: "white", stroke: "#F97316", strokeWidth: 2 }} activeDot={{ r: 5 }} name="avg" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: SALES REPORT ── */}
        {activeTab === "Sales Report" && (
          <div className="space-y-4 sm:space-y-5">
            {/* Monthly Sales Breakdown */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <h3 className="font-bold text-gray-900 mb-4">Sales & Orders Breakdown ({dateValue})</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={revenueTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v, n) => [n === "revenue" ? `AED ${Number(v).toLocaleString()}` : v, n === "revenue" ? "Revenue" : "Orders"]} />
                  <Legend />
                  <Bar dataKey="revenue" fill="#F97316" radius={[4, 4, 0, 0]} name="Revenue (AED)" />
                  <Bar dataKey="orders" fill="#3B82F6" radius={[4, 4, 0, 0]} name="Orders" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Category Revenue Breakdown */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="font-bold text-gray-900">Category Revenue Breakdown</h3>
                <CompactSelect
                  value={salesCategorySort}
                  onChange={setSalesCategorySort}
                  prefix="Sort:"
                  icon={ArrowUpDown}
                  minWidth={175}
                  options={[
                    { value: "revenue_desc", label: "Revenue: High → Low" },
                    { value: "revenue_asc", label: "Revenue: Low → High" },
                    { value: "share_desc", label: "Share: High → Low" },
                    { value: "name_asc", label: "Name: A → Z" },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sortedSalesCategoryData.map((c) => (
                  <div key={c.name} className="flex items-center justify-between p-3.5 bg-gray-50 border border-gray-100 rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center flex-shrink-0">
                        <Box size={18} className="text-orange-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-800 text-sm">{c.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{c.value}% of category sales</p>
                      </div>
                    </div>
                    <span className="font-bold text-orange-600 text-sm whitespace-nowrap ml-2">
                      AED {(c.revenue || Math.round(stats.revenue * (c.value / 100))).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Filtered Sales Orders Table */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-gray-900">Orders List ({dateValue})</h3>
              </div>
              <ReportToolbar
                searchValue={salesSearch}
                onSearchChange={setSalesSearch}
                searchPlaceholder="Search order #, customer..."
                filters={[
                  { key: "sales-status", value: salesStatus, onChange: setSalesStatus, options: orderStatusOptions, minWidth: 140 },
                  { key: "sales-payment", value: salesPayment, onChange: setSalesPayment, options: paymentMethodOptions, minWidth: 145 },
                ]}
                sortValue={salesSort}
                onSortChange={setSalesSort}
                sortOptions={[
                  { value: "date_desc", label: "Date: Newest First" },
                  { value: "date_asc", label: "Date: Oldest First" },
                  { value: "amount_desc", label: "Amount: High → Low" },
                  { value: "amount_asc", label: "Amount: Low → High" },
                  { value: "items_desc", label: "Items: High → Low" },
                  { value: "customer_asc", label: "Customer: A → Z" },
                ]}
                hasActiveFilters={
                  Boolean(salesSearch) ||
                  salesStatus !== "All Status" ||
                  salesPayment !== "All Payments" ||
                  salesSort !== "date_desc"
                }
                onReset={() => {
                  setSalesSearch("");
                  setSalesStatus("All Status");
                  setSalesPayment("All Payments");
                  setSalesSort("date_desc");
                }}
                shownCount={displayedSalesOrders.length}
                totalCount={filteredOrders.length}
                unitLabel="orders"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[700px]">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                      <SortableTh label="Order #" sortKey="order" currentSort={salesSort} onToggle={(k) => toggleSort(setSalesSort, salesSort, k, "asc")} />
                      <SortableTh label="Customer" sortKey="customer" currentSort={salesSort} onToggle={(k) => toggleSort(setSalesSort, salesSort, k, "asc")} />
                      <SortableTh label="Date" sortKey="date" currentSort={salesSort} onToggle={(k) => toggleSort(setSalesSort, salesSort, k, "desc")} />
                      <SortableTh label="Items" sortKey="items" currentSort={salesSort} onToggle={(k) => toggleSort(setSalesSort, salesSort, k, "desc")} />
                      <th className="pb-3 font-medium">Payment</th>
                      <th className="pb-3 font-medium">Order Status</th>
                      <SortableTh label="Total Amount" sortKey="amount" currentSort={salesSort} onToggle={(k) => toggleSort(setSalesSort, salesSort, k, "desc")} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {displayedSalesOrders.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-gray-400">No orders match the current filters.</td></tr>
                    ) : (
                      displayedSalesOrders.slice(0, 100).map((o, idx) => (
                        <tr key={o._id || idx} className="hover:bg-gray-50/50 transition-colors">
                          <td className="py-3 font-mono font-bold text-gray-900 text-xs">
                            {o.orderNumber || (o._id ? `ORD-${o._id.slice(-6).toUpperCase()}` : "ORD-N/A")}
                          </td>
                          <td className="py-3 text-sm text-gray-700">
                            {o.user?.name || o.shippingAddress?.fullName || "Customer"}
                          </td>
                          <td className="py-3 text-xs text-gray-500">
                            {o.createdAt ? new Date(o.createdAt).toLocaleDateString() : "—"}
                          </td>
                          <td className="py-3 text-xs text-gray-700">
                            {(o.items || []).length} items
                          </td>
                          <td className="py-3 text-xs">
                            <span className="uppercase font-semibold text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                              {o.paymentMethod || "COD"}
                            </span>
                          </td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              o.orderStatus === "delivered" ? "bg-green-100 text-green-700" :
                              o.orderStatus === "cancelled" ? "bg-red-100 text-red-700" :
                              "bg-blue-100 text-blue-700"
                            }`}>
                              {o.orderStatus || "pending"}
                            </span>
                          </td>
                          <td className="py-3 font-bold text-orange-600 text-sm">
                            AED {Number(o.totalAmount || 0).toLocaleString()}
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

        {/* ── TAB 3: PRODUCTS REPORT ── */}
        {activeTab === "Products Report" && (
          <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-gray-900">Products Performance Report</h3>
            </div>
            <ReportToolbar
              searchValue={productsSearch}
              onSearchChange={setProductsSearch}
              searchPlaceholder="Search product or category..."
              filters={[
                { key: "prod-cat", value: productsCategory, onChange: setProductsCategory, options: productCategoryOptions, minWidth: 150 },
                { key: "prod-status", value: productsStatus, onChange: setProductsStatus, options: ["All Status", "In Stock", "Low Stock", "Out of Stock"], minWidth: 135 },
              ]}
              sortValue={productsSort}
              onSortChange={setProductsSort}
              sortOptions={[
                { value: "units_desc", label: "Units Sold: High → Low" },
                { value: "units_asc", label: "Units Sold: Low → High" },
                { value: "revenue_desc", label: "Revenue: High → Low" },
                { value: "revenue_asc", label: "Revenue: Low → High" },
                { value: "price_desc", label: "Unit Price: High → Low" },
                { value: "price_asc", label: "Unit Price: Low → High" },
                { value: "stock_desc", label: "Stock: High → Low" },
                { value: "stock_asc", label: "Stock: Low → High" },
                { value: "name_asc", label: "Name: A → Z" },
                { value: "name_desc", label: "Name: Z → A" },
              ]}
              hasActiveFilters={
                Boolean(productsSearch) ||
                productsCategory !== "All Categories" ||
                productsStatus !== "All Status" ||
                productsSort !== "units_desc"
              }
              onReset={() => {
                setProductsSearch("");
                setProductsCategory("All Categories");
                setProductsStatus("All Status");
                setProductsSort("units_desc");
              }}
              shownCount={displayedProducts.length}
              totalCount={topProductsList.length}
              unitLabel="products"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                    <th className="pb-3 font-medium">Rank</th>
                    <SortableTh label="Product Name" sortKey="name" currentSort={productsSort} onToggle={(k) => toggleSort(setProductsSort, productsSort, k, "asc")} />
                    <th className="pb-3 font-medium">Category</th>
                    <SortableTh label="Units Sold" sortKey="units" currentSort={productsSort} onToggle={(k) => toggleSort(setProductsSort, productsSort, k, "desc")} />
                    <SortableTh label="Unit Price" sortKey="price" currentSort={productsSort} onToggle={(k) => toggleSort(setProductsSort, productsSort, k, "desc")} />
                    <SortableTh label="Total Revenue" sortKey="revenue" currentSort={productsSort} onToggle={(k) => toggleSort(setProductsSort, productsSort, k, "desc")} />
                    <SortableTh label="Current Stock" sortKey="stock" currentSort={productsSort} onToggle={(k) => toggleSort(setProductsSort, productsSort, k, "desc")} />
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {displayedProducts.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-gray-400">No products match the current filters.</td></tr>
                  ) : (
                    displayedProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 font-bold text-gray-500 text-sm">{p.displayRank}</td>
                        <td className="py-3 font-semibold text-gray-800 text-sm max-w-xs truncate">{p.name}</td>
                        <td className="py-3">
                          <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">{p.category}</span>
                        </td>
                        <td className="py-3 text-sm font-semibold text-gray-800">{p.unitsSold}</td>
                        <td className="py-3 text-sm text-gray-600">AED {p.price.toLocaleString()}</td>
                        <td className="py-3 text-sm font-bold text-orange-600">{p.revenueDisplay}</td>
                        <td className="py-3 text-sm font-medium text-gray-700">{p.stock} units</td>
                        <td className="py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            p.status === "In Stock" ? "bg-green-100 text-green-700" :
                            p.status === "Low Stock" ? "bg-orange-100 text-orange-700" :
                            "bg-red-100 text-red-700"
                          }`}>
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 4: VENDORS REPORT ── */}
        {activeTab === "Vendors Report" && (
          <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-gray-900">Vendors Performance Report</h3>
            </div>
            <ReportToolbar
              searchValue={vendorsSearch}
              onSearchChange={setVendorsSearch}
              searchPlaceholder="Search store, owner, email..."
              filters={[
                { key: "vend-status", value: vendorsStatus, onChange: setVendorsStatus, options: vendorStatusOptions, minWidth: 140 },
              ]}
              sortValue={vendorsSort}
              onSortChange={setVendorsSort}
              sortOptions={[
                { value: "revenue_desc", label: "Revenue: High → Low" },
                { value: "revenue_asc", label: "Revenue: Low → High" },
                { value: "orders_desc", label: "Orders: High → Low" },
                { value: "orders_asc", label: "Orders: Low → High" },
                { value: "products_desc", label: "Products: High → Low" },
                { value: "products_asc", label: "Products: Low → High" },
                { value: "name_asc", label: "Store Name: A → Z" },
                { value: "name_desc", label: "Store Name: Z → A" },
              ]}
              hasActiveFilters={
                Boolean(vendorsSearch) ||
                vendorsStatus !== "All Status" ||
                vendorsSort !== "revenue_desc"
              }
              onReset={() => {
                setVendorsSearch("");
                setVendorsStatus("All Status");
                setVendorsSort("revenue_desc");
              }}
              shownCount={displayedVendors.length}
              totalCount={vendorsPerformanceList.length}
              unitLabel="vendors"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                    <th className="pb-3 font-medium">Rank</th>
                    <SortableTh label="Store Name" sortKey="name" currentSort={vendorsSort} onToggle={(k) => toggleSort(setVendorsSort, vendorsSort, k, "asc")} />
                    <th className="pb-3 font-medium">Owner Name</th>
                    <th className="pb-3 font-medium">Email / Contact</th>
                    <SortableTh label="Products" sortKey="products" currentSort={vendorsSort} onToggle={(k) => toggleSort(setVendorsSort, vendorsSort, k, "desc")} />
                    <SortableTh label="Orders" sortKey="orders" currentSort={vendorsSort} onToggle={(k) => toggleSort(setVendorsSort, vendorsSort, k, "desc")} />
                    <SortableTh label="Revenue (AED)" sortKey="revenue" currentSort={vendorsSort} onToggle={(k) => toggleSort(setVendorsSort, vendorsSort, k, "desc")} />
                    <th className="pb-3 font-medium">Approval Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {displayedVendors.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-gray-400">No vendors match the current filters.</td></tr>
                  ) : (
                    displayedVendors.map((v) => (
                      <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 font-bold text-gray-500 text-sm">{v.displayRank}</td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <Store size={14} className="text-orange-500 flex-shrink-0" />
                            <span className="font-semibold text-gray-900 text-sm">{v.name}</span>
                          </div>
                        </td>
                        <td className="py-3 text-sm text-gray-700">{v.owner}</td>
                        <td className="py-3 text-xs text-gray-500">{v.email}</td>
                        <td className="py-3 text-sm font-semibold text-gray-800">{v.products}</td>
                        <td className="py-3 text-sm font-semibold text-gray-800">{v.orders}</td>
                        <td className="py-3 text-sm font-bold text-orange-600">{v.revenueDisplay}</td>
                        <td className="py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            v.status === "approved" ? "bg-green-100 text-green-700" :
                            v.status === "pending" ? "bg-amber-100 text-amber-700" :
                            "bg-red-100 text-red-700"
                          }`}>
                            {v.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 5: CUSTOMERS REPORT ── */}
        {activeTab === "Customers Report" && (
          <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-gray-900">Customers Analytics Report</h3>
            </div>
            <ReportToolbar
              searchValue={customersSearch}
              onSearchChange={setCustomersSearch}
              searchPlaceholder="Search name, email, phone..."
              filters={[
                { key: "cust-status", value: customersStatus, onChange: setCustomersStatus, options: ["All Status", "Active", "Banned"], minWidth: 130 },
                { key: "cust-activity", value: customersActivity, onChange: setCustomersActivity, options: ["All Customers", "With Orders", "No Orders"], minWidth: 140 },
              ]}
              sortValue={customersSort}
              onSortChange={setCustomersSort}
              sortOptions={[
                { value: "spent_desc", label: "Total Spent: High → Low" },
                { value: "spent_asc", label: "Total Spent: Low → High" },
                { value: "orders_desc", label: "Orders: High → Low" },
                { value: "orders_asc", label: "Orders: Low → High" },
                { value: "wallet_desc", label: "Wallet: High → Low" },
                { value: "joined_desc", label: "Joined: Newest First" },
                { value: "joined_asc", label: "Joined: Oldest First" },
                { value: "name_asc", label: "Name: A → Z" },
              ]}
              hasActiveFilters={
                Boolean(customersSearch) ||
                customersStatus !== "All Status" ||
                customersActivity !== "All Customers" ||
                customersSort !== "spent_desc"
              }
              onReset={() => {
                setCustomersSearch("");
                setCustomersStatus("All Status");
                setCustomersActivity("All Customers");
                setCustomersSort("spent_desc");
              }}
              shownCount={displayedCustomers.length}
              totalCount={customersReportList.length}
              unitLabel="customers"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                    <th className="pb-3 font-medium">Rank</th>
                    <SortableTh label="Customer Name" sortKey="name" currentSort={customersSort} onToggle={(k) => toggleSort(setCustomersSort, customersSort, k, "asc")} />
                    <th className="pb-3 font-medium">Email</th>
                    <th className="pb-3 font-medium">Phone</th>
                    <SortableTh label="Total Orders" sortKey="orders" currentSort={customersSort} onToggle={(k) => toggleSort(setCustomersSort, customersSort, k, "desc")} />
                    <SortableTh label="Total Spent" sortKey="spent" currentSort={customersSort} onToggle={(k) => toggleSort(setCustomersSort, customersSort, k, "desc")} />
                    <SortableTh label="Wallet Balance" sortKey="wallet" currentSort={customersSort} onToggle={(k) => toggleSort(setCustomersSort, customersSort, k, "desc")} />
                    <th className="pb-3 font-medium">Status</th>
                    <SortableTh label="Joined" sortKey="joined" currentSort={customersSort} onToggle={(k) => toggleSort(setCustomersSort, customersSort, k, "desc")} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {displayedCustomers.length === 0 ? (
                    <tr><td colSpan={9} className="py-8 text-center text-gray-400">No customers match the current filters.</td></tr>
                  ) : (
                    displayedCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 font-bold text-gray-500 text-sm">{c.displayRank}</td>
                        <td className="py-3 font-semibold text-gray-900 text-sm">{c.name}</td>
                        <td className="py-3 text-xs text-gray-600">{c.email}</td>
                        <td className="py-3 text-xs text-gray-600">{c.phone}</td>
                        <td className="py-3 text-sm font-semibold text-gray-800">{c.orders}</td>
                        <td className="py-3 text-sm font-bold text-orange-600">{c.totalSpentDisplay}</td>
                        <td className="py-3 text-xs font-semibold text-green-700">{c.walletBalance}</td>
                        <td className="py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            c.status === "Active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                          }`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-gray-500">{c.joined}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 6: INVENTORY REPORT (Real Inventory Data) ── */}
        {activeTab === "Inventory Report" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total SKUs</p>
                <p className="text-xl font-bold text-gray-900 mt-1">{displayedInventory.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Stock Units</p>
                <p className="text-xl font-bold text-blue-600 mt-1">
                  {displayedInventory.reduce((sum, it) => sum + it.stock, 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Out of Stock Items</p>
                <p className="text-xl font-bold text-red-600 mt-1">
                  {displayedInventory.filter(it => it.stock <= 0).length}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Inventory Value</p>
                <p className="text-xl font-bold text-green-600 mt-1">
                  AED {displayedInventory.reduce((sum, it) => sum + it.totalValue, 0).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-gray-900">Inventory Status & Valuations Report</h3>
              </div>
              <ReportToolbar
                searchValue={inventorySearch}
                onSearchChange={setInventorySearch}
                searchPlaceholder="Search item, SKU, warehouse..."
                filters={[
                  { key: "inv-wh", value: inventoryWarehouse, onChange: setInventoryWarehouse, options: inventoryWarehouseOptions, minWidth: 150 },
                  { key: "inv-cat", value: inventoryCategory, onChange: setInventoryCategory, options: inventoryCategoryOptions, minWidth: 145 },
                  { key: "inv-st", value: inventoryStatus, onChange: setInventoryStatus, options: ["All Status", "In Stock", "Low Stock", "Out of Stock"], minWidth: 130 },
                ]}
                sortValue={inventorySort}
                onSortChange={setInventorySort}
                sortOptions={[
                  { value: "value_desc", label: "Total Value: High → Low" },
                  { value: "value_asc", label: "Total Value: Low → High" },
                  { value: "stock_desc", label: "Stock: High → Low" },
                  { value: "stock_asc", label: "Stock: Low → High" },
                  { value: "price_desc", label: "Unit Price: High → Low" },
                  { value: "price_asc", label: "Unit Price: Low → High" },
                  { value: "name_asc", label: "Item Name: A → Z" },
                  { value: "sku_asc", label: "SKU: A → Z" },
                ]}
                hasActiveFilters={
                  Boolean(inventorySearch) ||
                  inventoryWarehouse !== "All Warehouses" ||
                  inventoryCategory !== "All Categories" ||
                  inventoryStatus !== "All Status" ||
                  inventorySort !== "value_desc"
                }
                onReset={() => {
                  setInventorySearch("");
                  setInventoryWarehouse("All Warehouses");
                  setInventoryCategory("All Categories");
                  setInventoryStatus("All Status");
                  setInventorySort("value_desc");
                }}
                shownCount={displayedInventory.length}
                totalCount={inventoryReportList.length}
                unitLabel="items"
              />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                      <SortableTh label="Item Name" sortKey="name" currentSort={inventorySort} onToggle={(k) => toggleSort(setInventorySort, inventorySort, k, "asc")} />
                      <SortableTh label="SKU" sortKey="sku" currentSort={inventorySort} onToggle={(k) => toggleSort(setInventorySort, inventorySort, k, "asc")} />
                      <th className="pb-3 font-medium">Warehouse</th>
                      <th className="pb-3 font-medium">Category</th>
                      <SortableTh label="Current Stock" sortKey="stock" currentSort={inventorySort} onToggle={(k) => toggleSort(setInventorySort, inventorySort, k, "desc")} />
                      <SortableTh label="Unit Price" sortKey="price" currentSort={inventorySort} onToggle={(k) => toggleSort(setInventorySort, inventorySort, k, "desc")} />
                      <SortableTh label="Total Value" sortKey="value" currentSort={inventorySort} onToggle={(k) => toggleSort(setInventorySort, inventorySort, k, "desc")} />
                      <th className="pb-3 font-medium">Stock Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {displayedInventory.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-gray-400">No inventory items match the current filters.</td></tr>
                    ) : (
                      displayedInventory.map((inv) => (
                        <tr key={inv.id} className="hover:bg-gray-50 transition-colors">
                          <td className="py-3 font-semibold text-gray-900 text-sm max-w-xs truncate">{inv.name}</td>
                          <td className="py-3 font-mono text-xs text-gray-600">{inv.sku}</td>
                          <td className="py-3 text-xs text-gray-700">{inv.warehouse}</td>
                          <td className="py-3 text-xs text-gray-600">
                            <span className="bg-gray-100 px-2 py-0.5 rounded">{inv.category}</span>
                          </td>
                          <td className="py-3 text-sm font-bold text-gray-900">{inv.stock} units</td>
                          <td className="py-3 text-sm text-gray-600">{inv.unitPriceDisplay}</td>
                          <td className="py-3 text-sm font-bold text-green-700">{inv.totalValueDisplay}</td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${inv.statusColor}`}>
                              {inv.status}
                            </span>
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

        {/* ── TAB 7: COUPONS REPORT ── */}
        {activeTab === "Coupons Report" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Coupons</p>
                <p className="text-xl font-bold text-gray-900 mt-1">{displayedCoupons.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Active Coupons</p>
                <p className="text-xl font-bold text-green-600 mt-1">
                  {displayedCoupons.filter(c => c.statusLabel === "Active").length}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Redemptions</p>
                <p className="text-xl font-bold text-blue-600 mt-1">
                  {displayedCoupons.reduce((sum, c) => sum + c.used, 0)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Coupon Spend</p>
                <p className="text-xl font-bold text-orange-600 mt-1">
                  AED {displayedCoupons.reduce((sum, c) => sum + c.spend, 0).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-gray-900">Coupons Usage & Spend Report</h3>
              </div>
              <ReportToolbar
                searchValue={couponsSearch}
                onSearchChange={setCouponsSearch}
                searchPlaceholder="Search coupon code, type, scope..."
                filters={[
                  { key: "cpn-type", value: couponsType, onChange: setCouponsType, options: couponTypeOptions, minWidth: 160 },
                  { key: "cpn-status", value: couponsStatus, onChange: setCouponsStatus, options: ["All Status", "Active", "Expired"], minWidth: 130 },
                ]}
                sortValue={couponsSort}
                onSortChange={setCouponsSort}
                sortOptions={[
                  { value: "used_desc", label: "Times Used: High → Low" },
                  { value: "used_asc", label: "Times Used: Low → High" },
                  { value: "spend_desc", label: "Total Spend: High → Low" },
                  { value: "spend_asc", label: "Total Spend: Low → High" },
                  { value: "discount_desc", label: "Discount: High → Low" },
                  { value: "discount_asc", label: "Discount: Low → High" },
                  { value: "code_asc", label: "Coupon Code: A → Z" },
                ]}
                hasActiveFilters={
                  Boolean(couponsSearch) ||
                  couponsType !== "All Types" ||
                  couponsStatus !== "All Status" ||
                  couponsSort !== "used_desc"
                }
                onReset={() => {
                  setCouponsSearch("");
                  setCouponsType("All Types");
                  setCouponsStatus("All Status");
                  setCouponsSort("used_desc");
                }}
                shownCount={displayedCoupons.length}
                totalCount={couponsList.length}
                unitLabel="coupons"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[650px]">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                      <SortableTh label="Coupon Code" sortKey="code" currentSort={couponsSort} onToggle={(k) => toggleSort(setCouponsSort, couponsSort, k, "asc")} />
                      <th className="pb-3 font-medium">Type</th>
                      <SortableTh label="Discount" sortKey="discount" currentSort={couponsSort} onToggle={(k) => toggleSort(setCouponsSort, couponsSort, k, "desc")} />
                      <th className="pb-3 font-medium">Applicable Scope</th>
                      <SortableTh label="Times Used" sortKey="used" currentSort={couponsSort} onToggle={(k) => toggleSort(setCouponsSort, couponsSort, k, "desc")} />
                      <SortableTh label="Total Spend" sortKey="spend" currentSort={couponsSort} onToggle={(k) => toggleSort(setCouponsSort, couponsSort, k, "desc")} />
                      <th className="pb-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {displayedCoupons.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-gray-400">No coupons match the current filters.</td></tr>
                    ) : (
                      displayedCoupons.map((c, i) => (
                        <tr key={c._id || i} className="hover:bg-gray-50/50 transition-colors">
                          <td className="py-3 font-mono font-bold text-gray-900 text-sm">{c.code}</td>
                          <td className="py-3 text-sm text-gray-600">{c.typeLabel}</td>
                          <td className="py-3 text-sm font-semibold text-amber-600">
                            {c.discountType === "flat" ? `AED ${c.discountValue}` : `${c.discountValue}%`}
                          </td>
                          <td className="py-3 text-xs text-gray-600">{c.scopeLabel}</td>
                          <td className="py-3 text-sm font-medium text-gray-800">{c.used}</td>
                          <td className="py-3 text-sm font-bold text-orange-600">
                            AED {c.spend.toFixed(2)}
                          </td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${c.statusLabel === "Active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                              {c.statusLabel}
                            </span>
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

        {/* ── TAB 8: REFERRALS REPORT ── */}
        {activeTab === "Referrals Report" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Referrers</p>
                <p className="text-xl font-bold text-gray-900 mt-1">{displayedReferrals.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Referrals Completed</p>
                <p className="text-xl font-bold text-blue-600 mt-1">
                  {displayedReferrals.reduce((sum, r) => sum + (Number(r.referrals) || 0), 0)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Reward Coupons Given</p>
                <p className="text-xl font-bold text-amber-600 mt-1">
                  {displayedReferrals.reduce((sum, r) => sum + (Number(r.earnedCoupons) || 0), 0)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Referrals Spend</p>
                <p className="text-xl font-bold text-green-600 mt-1">
                  AED {displayedReferrals.reduce((sum, r) => sum + (Number(r.rewardNum) || 0), 0).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-gray-900">Referrals & Affiliate Spend Report</h3>
              </div>
              <ReportToolbar
                searchValue={referralsSearch}
                onSearchChange={setReferralsSearch}
                searchPlaceholder="Search referrer, email, code..."
                filters={[
                  { key: "ref-status", value: referralsStatus, onChange: setReferralsStatus, options: ["All Status", "Active", "Inactive"], minWidth: 130 },
                  { key: "ref-activity", value: referralsActivity, onChange: setReferralsActivity, options: ["All Referrers", "With Referrals", "No Referrals"], minWidth: 145 },
                ]}
                sortValue={referralsSort}
                onSortChange={setReferralsSort}
                sortOptions={[
                  { value: "referrals_desc", label: "Referrals: High → Low" },
                  { value: "referrals_asc", label: "Referrals: Low → High" },
                  { value: "reward_desc", label: "Reward Spend: High → Low" },
                  { value: "reward_asc", label: "Reward Spend: Low → High" },
                  { value: "coupons_desc", label: "Coupons: High → Low" },
                  { value: "name_asc", label: "Referrer: A → Z" },
                ]}
                hasActiveFilters={
                  Boolean(referralsSearch) ||
                  referralsStatus !== "All Status" ||
                  referralsActivity !== "All Referrers" ||
                  referralsSort !== "referrals_desc"
                }
                onReset={() => {
                  setReferralsSearch("");
                  setReferralsStatus("All Status");
                  setReferralsActivity("All Referrers");
                  setReferralsSort("referrals_desc");
                }}
                shownCount={displayedReferrals.length}
                totalCount={referralsList.length}
                unitLabel="referrers"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[650px]">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                      <SortableTh label="Referrer" sortKey="name" currentSort={referralsSort} onToggle={(k) => toggleSort(setReferralsSort, referralsSort, k, "asc")} />
                      <th className="pb-3 font-medium">Referral Code</th>
                      <SortableTh label="Total Referrals" sortKey="referrals" currentSort={referralsSort} onToggle={(k) => toggleSort(setReferralsSort, referralsSort, k, "desc")} />
                      <SortableTh label="Reward Spend (AED)" sortKey="reward" currentSort={referralsSort} onToggle={(k) => toggleSort(setReferralsSort, referralsSort, k, "desc")} />
                      <SortableTh label="Coupons Available" sortKey="coupons" currentSort={referralsSort} onToggle={(k) => toggleSort(setReferralsSort, referralsSort, k, "desc")} />
                      <th className="pb-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {displayedReferrals.length === 0 ? (
                      <tr><td colSpan={6} className="py-8 text-center text-gray-400">No referrers match the current filters.</td></tr>
                    ) : (
                      displayedReferrals.map((r, i) => (
                        <tr key={r.id || r._id || i} className="hover:bg-gray-50/50 transition-colors">
                          <td className="py-3">
                            <div className="font-semibold text-gray-900 text-sm">{r.name}</div>
                            <div className="text-xs text-gray-400">{r.email}</div>
                          </td>
                          <td className="py-3">
                            <span className="px-2.5 py-1 bg-amber-50 text-amber-700 font-mono font-bold text-xs rounded-md">
                              {r.code}
                            </span>
                          </td>
                          <td className="py-3 text-sm font-medium text-gray-800">{r.referrals || 0}</td>
                          <td className="py-3 text-sm font-bold text-green-600">
                            {r.reward || `AED ${(Number(r.rewardNum) || 0).toFixed(2)}`}
                          </td>
                          <td className="py-3 text-sm text-gray-700">{r.earnedCoupons || 0}</td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                              {r.status || "active"}
                            </span>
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

      </div>
    </div>
  );
}
