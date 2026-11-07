import { useState, useRef, useEffect, useMemo } from "react";
import {
  BarChart3, Download, Calendar, TrendingUp, TrendingDown,
  DollarSign, ShoppingCart, Users, Store, Filter, FileText, Eye,
  ChevronDown, Check, Box, Layers, AlertCircle, RefreshCw, Package, Tag, ArrowRight
} from "lucide-react";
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
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [setOpen]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-sm"
      >
        <Icon size={14} className="text-gray-500" />
        <span className="hidden sm:inline">{value}</span>
        <span className="sm:hidden text-xs">{value.length > 12 ? value.slice(0, 12) + "…" : value}</span>
        <ChevronDown size={14} className="text-gray-500" />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-50 min-w-[200px] py-1 max-h-64 overflow-y-auto">
          {options.map((opt) => (
            <button
              type="button"
              key={opt}
              onClick={() => { setValue(opt); setOpen(false); }}
              className={`w-full flex items-center justify-between px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${opt === value ? "text-orange-500 font-semibold bg-orange-50/50" : "text-gray-700"}`}
            >
              <span>{opt}</span>
              {opt === value && <Check size={14} className="text-orange-500" />}
            </button>
          ))}
        </div>
      )}
    </div>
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

  // ── REVENUE TREND CHART DATA ──
  const revenueTrendData = useMemo(() => {
    if (!filteredOrders.length) {
      return [{ month: "No Orders", revenue: 0, orders: 0 }];
    }

    const isDaily = ["Today", "Yesterday", "Last 7 Days"].includes(dateValue);
    const grouped = {};

    filteredOrders.forEach((o) => {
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
  }, [filteredOrders, dateValue]);

  // ── SALES BY CATEGORY CHART DATA ──
  const categoryData = useMemo(() => {
    const defaultColors = ["#F97316", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899", "#F59E0B", "#14B8A6"];
    const catMap = {};

    filteredOrders.forEach((o) => {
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
  }, [filteredOrders, productsList]);

  // ── ORDERS & AVERAGE ORDER VALUE LINE CHART DATA ──
  const ordersAvgData = useMemo(() => {
    return revenueTrendData.map((r) => ({
      month: r.month,
      orders: r.orders || 0,
      avg: r.orders > 0 ? Math.round(r.revenue / r.orders) : 0,
    }));
  }, [revenueTrendData]);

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
        walletBalance: `AED ${(Number(c.walletBalance) || 0).toFixed(2)}`,
        status: c.isBanned ? "Banned" : "Active",
        joined: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "—",
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent || b.orders - a.orders)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [customersList, filteredOrders]);

  // ── INVENTORY REPORT LIST (Real Data) ──
  const inventoryReportList = useMemo(() => {
    return inventoryList.map((item, i) => {
      const stock = item.currentStock ?? item.stock ?? 0;
      const reorder = item.reorderPoint ?? 10;
      const unitPrice = Number(item.price) || 0;
      const totalVal = stock * unitPrice;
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
        unitPriceDisplay: `AED ${unitPrice.toLocaleString()}`,
        totalValue: totalVal,
        totalValueDisplay: `AED ${totalVal.toLocaleString()}`,
        status,
        statusColor,
      };
    }).sort((a, b) => b.totalValue - a.totalValue);
  }, [inventoryList]);

  // ── EXPORT CSV LOGIC ──
  const exportReport = () => {
    const dateStr = new Date().toISOString().slice(0, 10);

    if (activeTab === "Sales Report") {
      downloadCSV(
        `sales-report-${dateStr}.csv`,
        ["Order #", "Customer", "Date", "Items Count", "Payment Method", "Payment Status", "Order Status", "Total (AED)"],
        filteredOrders.map((o) => [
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
        ["Rank", "Product Name", "Category", "Units Sold", "Revenue (AED)", "Current Stock", "Status"],
        topProductsList.map((p) => [p.rank, p.name, p.category, p.unitsSold, p.revenue.toFixed(2), p.stock, p.status])
      );
    } else if (activeTab === "Vendors Report") {
      downloadCSV(
        `vendors-report-${dateStr}.csv`,
        ["Rank", "Vendor Name", "Owner", "Email", "Phone", "Total Products", "Total Orders", "Revenue (AED)", "Status"],
        vendorsPerformanceList.map((v) => [v.rank, v.name, v.owner, v.email, v.phone, v.products, v.orders, Number(v.revenue).toFixed(2), v.status])
      );
    } else if (activeTab === "Customers Report") {
      downloadCSV(
        `customers-report-${dateStr}.csv`,
        ["Rank", "Customer Name", "Email", "Phone", "Total Orders", "Total Spent (AED)", "Wallet Balance (AED)", "Status", "Joined Date"],
        customersReportList.map((c) => [c.rank, c.name, c.email, c.phone, c.orders, Number(c.totalSpent).toFixed(2), c.walletBalance, c.status, c.joined])
      );
    } else if (activeTab === "Inventory Report") {
      downloadCSV(
        `inventory-report-${dateStr}.csv`,
        ["Item Name", "SKU", "Warehouse", "Category", "Current Stock", "Reorder Point", "Unit Price (AED)", "Total Value (AED)", "Status"],
        inventoryReportList.map((inv) => [inv.name, inv.sku, inv.warehouse, inv.category, inv.stock, inv.reorder, inv.unitPrice, inv.totalValue.toFixed(2), inv.status])
      );
    } else if (activeTab === "Coupons Report") {
      downloadCSV(
        `coupons-report-${dateStr}.csv`,
        ["Coupon Code", "Type", "Discount", "Scope", "Times Used", "Total Spend (AED)", "Status"],
        couponsList.map((c) => [
          c.code,
          c.type || "Promotional",
          c.discountType === "flat" ? `AED ${c.discountValue}` : `${c.discountValue}%`,
          c.applicableType === "products" ? "Specified Product" : "All Products",
          c.usedCount || 0,
          ((c.usedCount || 0) * (c.discountValue || 0)).toFixed(2),
          c.isActive !== false ? "Active" : "Expired",
        ])
      );
    } else if (activeTab === "Referrals Report") {
      downloadCSV(
        `referrals-report-${dateStr}.csv`,
        ["Referrer Name", "Referral Code", "Email", "Total Referrals", "Reward Spend (AED)", "Coupons Available", "Status"],
        referralsList.map((r) => [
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

              {/* Revenue Trend */}
              <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-gray-900">Revenue Trend ({dateValue})</h3>
                  <span className="text-xs text-gray-500 font-medium">AED Currency</span>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={revenueTrendData}>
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
                    <Pie data={categoryData} cx={85} cy={85} outerRadius={80} dataKey="value" paddingAngle={2}>
                      {categoryData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={(v, n) => [`${v}%`, n]} />
                  </PieChart>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {categoryData.map((c) => (
                      <div key={c.name} className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-gray-700 text-xs sm:text-sm font-medium">{c.name} {c.value}%</span>
                      </div>
                    ))}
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
              <h3 className="font-bold text-gray-900 mb-4">Category Revenue Breakdown</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {categoryData.map((c) => (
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
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900">Orders List ({filteredOrders.length} records in {dateValue})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[700px]">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                      <th className="pb-3 font-medium">Order #</th>
                      <th className="pb-3 font-medium">Customer</th>
                      <th className="pb-3 font-medium">Date</th>
                      <th className="pb-3 font-medium">Items</th>
                      <th className="pb-3 font-medium">Payment</th>
                      <th className="pb-3 font-medium">Order Status</th>
                      <th className="pb-3 font-medium">Total Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredOrders.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-gray-400">No orders found for the selected date range.</td></tr>
                    ) : (
                      filteredOrders.slice(0, 50).map((o, idx) => (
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
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900">Products Performance Report</h3>
              <span className="text-xs text-gray-400">{topProductsList.length} products listed</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                    <th className="pb-3 font-medium">Rank</th>
                    <th className="pb-3 font-medium">Product Name</th>
                    <th className="pb-3 font-medium">Category</th>
                    <th className="pb-3 font-medium">Units Sold</th>
                    <th className="pb-3 font-medium">Unit Price</th>
                    <th className="pb-3 font-medium">Total Revenue</th>
                    <th className="pb-3 font-medium">Current Stock</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {topProductsList.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-gray-400">No product data available.</td></tr>
                  ) : (
                    topProductsList.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 font-bold text-gray-500 text-sm">{p.rank}</td>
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
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900">Vendors Performance Report</h3>
              <span className="text-xs text-gray-400">{vendorsPerformanceList.length} vendors on record</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                    <th className="pb-3 font-medium">Rank</th>
                    <th className="pb-3 font-medium">Store Name</th>
                    <th className="pb-3 font-medium">Owner Name</th>
                    <th className="pb-3 font-medium">Email / Contact</th>
                    <th className="pb-3 font-medium">Products</th>
                    <th className="pb-3 font-medium">Orders</th>
                    <th className="pb-3 font-medium">Revenue (AED)</th>
                    <th className="pb-3 font-medium">Approval Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {vendorsPerformanceList.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-gray-400">No vendor data available.</td></tr>
                  ) : (
                    vendorsPerformanceList.map((v) => (
                      <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 font-bold text-gray-500 text-sm">{v.rank}</td>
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
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900">Customers Analytics Report</h3>
              <span className="text-xs text-gray-400">{customersReportList.length} customers registered</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                    <th className="pb-3 font-medium">Rank</th>
                    <th className="pb-3 font-medium">Customer Name</th>
                    <th className="pb-3 font-medium">Email</th>
                    <th className="pb-3 font-medium">Phone</th>
                    <th className="pb-3 font-medium">Total Orders</th>
                    <th className="pb-3 font-medium">Total Spent</th>
                    <th className="pb-3 font-medium">Wallet Balance</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {customersReportList.length === 0 ? (
                    <tr><td colSpan={9} className="py-8 text-center text-gray-400">No customer data available.</td></tr>
                  ) : (
                    customersReportList.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 font-bold text-gray-500 text-sm">{c.rank}</td>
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
                <p className="text-xl font-bold text-gray-900 mt-1">{inventoryReportList.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Stock Units</p>
                <p className="text-xl font-bold text-blue-600 mt-1">
                  {inventoryReportList.reduce((sum, it) => sum + it.stock, 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Out of Stock Items</p>
                <p className="text-xl font-bold text-red-600 mt-1">
                  {inventoryReportList.filter(it => it.stock <= 0).length}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Inventory Value</p>
                <p className="text-xl font-bold text-green-600 mt-1">
                  AED {inventoryReportList.reduce((sum, it) => sum + it.totalValue, 0).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900">Inventory Status & Valuations Report</h3>
                <span className="text-xs text-gray-400">{inventoryReportList.length} items tracked</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="text-left text-xs text-gray-400 border-b border-gray-100 uppercase">
                      <th className="pb-3 font-medium">Item Name</th>
                      <th className="pb-3 font-medium">SKU</th>
                      <th className="pb-3 font-medium">Warehouse</th>
                      <th className="pb-3 font-medium">Category</th>
                      <th className="pb-3 font-medium">Current Stock</th>
                      <th className="pb-3 font-medium">Unit Price</th>
                      <th className="pb-3 font-medium">Total Value</th>
                      <th className="pb-3 font-medium">Stock Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {inventoryReportList.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-gray-400">No inventory records found.</td></tr>
                    ) : (
                      inventoryReportList.map((inv) => (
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
                <p className="text-xl font-bold text-gray-900 mt-1">{couponsList.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Active Coupons</p>
                <p className="text-xl font-bold text-green-600 mt-1">
                  {couponsList.filter(c => c.isActive !== false).length}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Redemptions</p>
                <p className="text-xl font-bold text-blue-600 mt-1">
                  {couponsList.reduce((sum, c) => sum + (c.usedCount || 0), 0)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Coupon Spend</p>
                <p className="text-xl font-bold text-orange-600 mt-1">
                  AED {couponsList.reduce((sum, c) => sum + ((c.usedCount || 0) * (c.discountValue || 0)), 0).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900">Coupons Usage & Spend Report</h3>
                <span className="text-xs text-gray-400">{couponsList.length} coupons recorded</span>
              </div>
              <table className="w-full text-left min-w-[650px]">
                <thead>
                  <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                    <th className="pb-3 font-medium">Coupon Code</th>
                    <th className="pb-3 font-medium">Type</th>
                    <th className="pb-3 font-medium">Discount</th>
                    <th className="pb-3 font-medium">Applicable Scope</th>
                    <th className="pb-3 font-medium">Times Used</th>
                    <th className="pb-3 font-medium">Total Spend</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {couponsList.length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-gray-400">No coupon spend data available.</td></tr>
                  ) : (
                    couponsList.map((c, i) => (
                      <tr key={c._id || i} className="hover:bg-gray-50/50 transition-colors">
                        <td className="py-3 font-mono font-bold text-gray-900 text-sm">{c.code}</td>
                        <td className="py-3 text-sm text-gray-600">{c.type || "Promotional"}</td>
                        <td className="py-3 text-sm font-semibold text-amber-600">
                          {c.discountType === "flat" ? `AED ${c.discountValue}` : `${c.discountValue}%`}
                        </td>
                        <td className="py-3 text-xs text-gray-600">
                          {c.applicableType === "products" ? (c.applicableProducts?.[0]?.title || "Specified Product") : "All Products"}
                        </td>
                        <td className="py-3 text-sm font-medium text-gray-800">{c.usedCount || 0}</td>
                        <td className="py-3 text-sm font-bold text-orange-600">
                          AED {((c.usedCount || 0) * (c.discountValue || 0)).toFixed(2)}
                        </td>
                        <td className="py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${c.isActive !== false ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                            {c.isActive !== false ? "Active" : "Expired"}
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

        {/* ── TAB 8: REFERRALS REPORT ── */}
        {activeTab === "Referrals Report" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Referrers</p>
                <p className="text-xl font-bold text-gray-900 mt-1">{referralsList.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Referrals Completed</p>
                <p className="text-xl font-bold text-blue-600 mt-1">
                  {referralsList.reduce((sum, r) => sum + (Number(r.referrals) || 0), 0)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Reward Coupons Given</p>
                <p className="text-xl font-bold text-amber-600 mt-1">
                  {referralsList.reduce((sum, r) => sum + (Number(r.earnedCoupons) || 0), 0)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                <p className="text-xs text-gray-500 font-medium">Total Referrals Spend</p>
                <p className="text-xl font-bold text-green-600 mt-1">
                  AED {referralsList.reduce((sum, r) => sum + (Number(r.rewardNum) || 0), 0).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 border-gray-100 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900">Referrals & Affiliate Spend Report</h3>
                <span className="text-xs text-gray-400">{referralsList.length} referrers on record</span>
              </div>
              <table className="w-full text-left min-w-[650px]">
                <thead>
                  <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                    <th className="pb-3 font-medium">Referrer</th>
                    <th className="pb-3 font-medium">Referral Code</th>
                    <th className="pb-3 font-medium">Total Referrals</th>
                    <th className="pb-3 font-medium">Reward Spend (AED)</th>
                    <th className="pb-3 font-medium">Coupons Available</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {referralsList.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-gray-400">No referral spend data available.</td></tr>
                  ) : (
                    referralsList.map((r, i) => (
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
        )}

      </div>
    </div>
  );
}
