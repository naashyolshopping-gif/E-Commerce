
export function getCountryFromPhoneNumber(phone, fallback = "United Arab Emirates") {
  if (!phone) return fallback;
  const cleaned = String(phone).replace(/[^\d+]/g, "").trim();
  if (!cleaned) return fallback;

  const digits = cleaned.replace(/^\+/, "");

  const dialCodes = [
    // 4 digits
    { code: "1242", country: "Bahamas" },
    { code: "1246", country: "Barbados" },
    { code: "1264", country: "Anguilla" },
    { code: "1268", country: "Antigua and Barbuda" },
    { code: "1284", country: "British Virgin Islands" },
    { code: "1340", country: "U.S. Virgin Islands" },
    { code: "1345", country: "Cayman Islands" },
    { code: "1441", country: "Bermuda" },
    { code: "1473", country: "Grenada" },
    { code: "1649", country: "Turks and Caicos" },
    { code: "1664", country: "Montserrat" },
    { code: "1721", country: "Sint Maarten" },
    { code: "1758", country: "Saint Lucia" },
    { code: "1767", country: "Dominica" },
    { code: "1784", country: "Saint Vincent and the Grenadines" },
    { code: "1868", country: "Trinidad and Tobago" },
    { code: "1869", country: "Saint Kitts and Nevis" },
    { code: "1876", country: "Jamaica" },

    // 3 digits
    { code: "971", country: "United Arab Emirates" },
    { code: "966", country: "Saudi Arabia" },
    { code: "965", country: "Kuwait" },
    { code: "974", country: "Qatar" },
    { code: "968", country: "Oman" },
    { code: "973", country: "Bahrain" },
    { code: "880", country: "Bangladesh" },
    { code: "977", country: "Nepal" },
    { code: "960", country: "Maldives" },
    { code: "962", country: "Jordan" },
    { code: "961", country: "Lebanon" },
    { code: "963", country: "Syria" },
    { code: "964", country: "Iraq" },
    { code: "967", country: "Yemen" },
    { code: "970", country: "Palestine" },
    { code: "212", country: "Morocco" },
    { code: "213", country: "Algeria" },
    { code: "216", country: "Tunisia" },
    { code: "218", country: "Libya" },
    { code: "249", country: "Sudan" },
    { code: "251", country: "Ethiopia" },
    { code: "254", country: "Kenya" },
    { code: "256", country: "Uganda" },
    { code: "255", country: "Tanzania" },
    { code: "234", country: "Nigeria" },
    { code: "233", country: "Ghana" },
    { code: "351", country: "Portugal" },
    { code: "352", country: "Luxembourg" },
    { code: "353", country: "Ireland" },
    { code: "354", country: "Iceland" },
    { code: "355", country: "Albania" },
    { code: "356", country: "Malta" },
    { code: "357", country: "Cyprus" },
    { code: "358", country: "Finland" },
    { code: "359", country: "Bulgaria" },
    { code: "370", country: "Lithuania" },
    { code: "371", country: "Latvia" },
    { code: "372", country: "Estonia" },
    { code: "380", country: "Ukraine" },
    { code: "381", country: "Serbia" },
    { code: "385", country: "Croatia" },
    { code: "420", country: "Czech Republic" },
    { code: "421", country: "Slovakia" },

    // 2 digits
    { code: "91", country: "India" },
    { code: "92", country: "Pakistan" },
    { code: "93", country: "Afghanistan" },
    { code: "94", country: "Sri Lanka" },
    { code: "95", country: "Myanmar" },
    { code: "98", country: "Iran" },
    { code: "20", country: "Egypt" },
    { code: "27", country: "South Africa" },
    { code: "30", country: "Greece" },
    { code: "31", country: "Netherlands" },
    { code: "32", country: "Belgium" },
    { code: "33", country: "France" },
    { code: "34", country: "Spain" },
    { code: "36", country: "Hungary" },
    { code: "39", country: "Italy" },
    { code: "40", country: "Romania" },
    { code: "41", country: "Switzerland" },
    { code: "43", country: "Austria" },
    { code: "44", country: "United Kingdom" },
    { code: "45", country: "Denmark" },
    { code: "46", country: "Sweden" },
    { code: "47", country: "Norway" },
    { code: "48", country: "Poland" },
    { code: "49", country: "Germany" },
    { code: "51", country: "Peru" },
    { code: "52", country: "Mexico" },
    { code: "54", country: "Argentina" },
    { code: "55", country: "Brazil" },
    { code: "56", country: "Chile" },
    { code: "57", country: "Colombia" },
    { code: "60", country: "Malaysia" },
    { code: "61", country: "Australia" },
    { code: "62", country: "Indonesia" },
    { code: "63", country: "Philippines" },
    { code: "64", country: "New Zealand" },
    { code: "65", country: "Singapore" },
    { code: "66", country: "Thailand" },
    { code: "81", country: "Japan" },
    { code: "82", country: "South Korea" },
    { code: "84", country: "Vietnam" },
    { code: "86", country: "China" },
    { code: "90", country: "Turkey" },

    // 1 digit
    { code: "1", country: "United States" },
    { code: "7", country: "Russia" },
  ];

  for (const item of dialCodes) {
    if (digits.startsWith(item.code)) {
      return item.country;
    }
  }

  // UAE local numbers (05x or 5x)
  if (/^(0?5[024568]\d{7})$/.test(digits)) {
    return "United Arab Emirates";
  }

  // Indian local 10-digit mobile
  if (/^[6-9]\d{9}$/.test(digits)) {
    return "India";
  }

  return fallback;
}

import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { MoreVertical, Edit, Trash2, Ban, Eye, CheckCircle, Download, FileSpreadsheet, FileText, ChevronDown } from "lucide-react";
import { customersAPI, ordersAPI } from "../services/api";
import { useRealtimeCustomers } from "../context/SocketContext";
import { downloadCSV, downloadExcel } from "../utils/exportCSV";


const orderStatusColors = { Delivered: "bg-green-500", "In Transit": "bg-orange-400", Pending: "bg-yellow-400" };
const inputClass = "w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 hover:border-gray-300 bg-white text-gray-900 transition-colors";

/* ── injected CSS for the three-dots hover ── */
const threeDotCSS = `
  .three-dots-customers {
    padding: 8px;
    border-radius: 8px;
    color: #9ca3af;
    background: transparent;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.15s, color 0.15s;
  }
  .three-dots-customers:hover {
    background: #fff7ed !important;
    color: #f97316 !important;
  }
  .three-dots-customers:hover svg {
    stroke: #f97316 !important;
  }
`;

function Avatar({ initials, size = "md" }) {
  const sizes = { sm: "w-8 h-8 text-xs", md: "w-10 h-10 text-sm", lg: "w-16 h-16 text-xl" };
  const safeInitials = (typeof initials === "string" ? initials : "U").slice(0, 2);
  return <div className={`${sizes[size]} rounded-full bg-orange-500 flex items-center justify-center text-white font-bold shrink-0`}>{safeInitials}</div>;
}

function ShieldVerified() {
  return (
    <svg className="w-5 h-5 text-green-500 shrink-0" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2L4 5.5V11c0 4.97 3.4 9.63 8 10.93C16.6 20.63 20 15.97 20 11V5.5L12 2zm-1.5 13.5l-3.5-3.5 1.41-1.41L10.5 12.67l5.09-5.09 1.41 1.41-6.5 6.42z" />
    </svg>
  );
}

function VerifiedBadge({ small }) {
  return (
    <svg className={`${small ? "w-3.5 h-3.5" : "w-4 h-4"} text-green-500 shrink-0`} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
    </svg>
  );
}

function StatusBadge({ status }) {
  const colors = { enabled: "bg-emerald-600", disabled: "bg-slate-700", banned: "bg-rose-600" };
  return <span className={`${colors[status] || "bg-slate-600"} text-white text-xs font-bold px-3 py-1 rounded-full shadow-xs uppercase tracking-wider`}>{status}</span>;
}

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
        checked ? "bg-orange-500 shadow-sm" : "bg-slate-300"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

function ViewDetailsModal({ customer, onClose, onEdit }) {
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div
        className="relative bg-gray-50 rounded-2xl shadow-2xl w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 pt-5 pb-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Customer Details</h2>
            <p className="text-sm text-gray-400 mt-0.5">Complete customer account information and history</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-200 transition-colors ml-3 mt-0.5">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 pb-6 space-y-4">
          <div className="bg-white rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm">
            <Avatar initials={customer.initials} size="lg" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-base font-bold text-gray-900">{customer.name}</span>
                {customer.verified && <ShieldVerified />}
              </div>
              <p className="text-sm text-gray-400">{customer.email}</p>
            </div>
            <StatusBadge status={customer.status} />
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-4 px-1">
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Phone Number</p>
              <p className="text-sm font-semibold text-gray-800">{customer.phone}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Country</p>
              <p className="text-sm font-semibold text-gray-800">{customer.country}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Join Date</p>
              <p className="text-sm font-semibold text-gray-800">{customer.joined}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Last Order</p>
              <p className="text-sm font-semibold text-gray-800">{customer.lastOrder}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Total Orders</p>
              <p className="text-2xl font-extrabold text-gray-900">{customer.orders}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Total Spent</p>
              <p className="text-2xl font-extrabold text-orange-500">AED {customer.totalSpent.toLocaleString()}</p>
            </div>
          </div>

          <div className="border-t border-gray-200" />

          <div>
            <h4 className="font-semibold text-gray-900 mb-3">Recent Orders</h4>
            <div className="space-y-2">
              {(customer.recentOrders || []).map((order) => (
                <div key={order.id} className="bg-white rounded-xl px-4 py-3 flex items-center justify-between shadow-sm">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{order.id}</p>
                    <p className="text-xs text-gray-400">{order.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-800 mb-1">AED {order.amount.toFixed(2)}</p>
                    <span className={`${orderStatusColors[order.status] || "bg-gray-400"} text-white text-xs font-medium px-2.5 py-1 rounded-full`}>
                      {order.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-gray-200 bg-white rounded-xl text-gray-700 font-medium hover:bg-gray-100 hover:border-gray-300 transition-all duration-150 active:scale-95"
            >
              Close
            </button>
            <button
              onClick={() => { onClose(); onEdit(customer); }}
              className="flex-1 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-medium transition-all duration-150 flex items-center justify-center gap-2 shadow-sm hover:shadow-md active:scale-95"
            >
              <Edit className="w-4 h-4" /> Edit Customer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EditCustomerModal({ customer, onClose, onSave }) {
  const [form, setForm] = useState({ name: customer.name, email: customer.email, phone: customer.phone, country: customer.country, verified: customer.verified });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col" style={{ maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="p-6 border-b border-gray-100 flex items-start justify-between shrink-0">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Edit Customer</h2>
            <p className="text-sm text-gray-500 mt-0.5">Update customer account information</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6" /></svg>
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-6">
          <div className="space-y-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label><input value={form.name} onChange={set("name")} className={inputClass} /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Email Address</label><input value={form.email} onChange={set("email")} className={inputClass} /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Phone Number</label><input value={form.phone} onChange={set("phone")} className={inputClass} /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Country</label><input value={form.country} onChange={set("country")} className={inputClass} /></div>
            <div className="flex items-center justify-between py-3">
              <label className="text-sm font-medium text-gray-700">Verified Account</label>
              <Toggle checked={form.verified} onChange={() => setForm({ ...form, verified: !form.verified })} />
            </div>
          </div>
        </div>
        <div className="p-6 border-t border-gray-100 shrink-0 flex gap-3">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-gray-700 font-medium hover:bg-gray-50 transition-all active:scale-95">Cancel</button>
          <button onClick={() => { onSave({ ...customer, ...form }); onClose(); }} className="flex-1 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-medium transition-all shadow-sm active:scale-95">Save Changes</button>
        </div>
      </div>
    </div>
  );
}

function ActionMenu({ customer, onView, onEdit, onBan, onDelete }) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const handleOpen = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setOpenUpward(window.innerHeight - rect.bottom < 175);
    }
    setOpen((prev) => !prev);
  };

  const isBanned = customer.status === "banned" || customer.status === "disabled";

  const actions = [
    { icon: <Eye className="w-3.5 h-3.5" />, label: "View Details", fn: onView, cls: "text-gray-700 hover:text-gray-900" },
    {
      icon: isBanned ? <CheckCircle className="w-3.5 h-3.5 text-green-600" /> : <Ban className="w-3.5 h-3.5 text-red-500" />,
      label: isBanned ? "Unban Customer" : "Ban Customer",
      fn: onBan,
      cls: isBanned ? "text-green-600 hover:text-green-700 font-semibold" : "text-red-500 hover:text-red-600 font-medium",
    },
    { icon: <Trash2 className="w-3.5 h-3.5" />, label: "Delete Customer", fn: onDelete, cls: "text-red-500 hover:text-red-600" },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        ref={btnRef}
        onClick={handleOpen}
        className="three-dots-customers"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div className={`absolute right-0 z-50 bg-white rounded-xl shadow-lg border border-gray-100 w-44 py-1 overflow-hidden ${openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}>
          {actions.map(({ icon, label, fn, cls }) => (
            <button key={label} onClick={() => { fn(); setOpen(false); }} className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium hover:bg-gray-50 transition-colors ${cls}`}>
              {icon} {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [viewCustomer, setViewCustomer] = useState(null);
  const [editCustomer, setEditCustomer] = useState(null);
  const dropdownRef = useRef(null);
  const exportDropdownRef = useRef(null);

  useEffect(() => {
    const loadCustomers = async () => {
      try {
        const [customersRes, ordersRes] = await Promise.all([
          customersAPI.getAll(),
          ordersAPI.getAll(),
        ]);

        const customerData = customersRes.users || customersRes || [];
        const userCustomers = customerData.filter((u) => u.role === "user");
        const orderData = ordersRes.orders || ordersRes || [];
        const customerOrderStats = {};

        if (Array.isArray(orderData)) {
          orderData.forEach((order) => {
            const customerId = order.user?._id || order.user;

            if (!customerId) return;

            const id = customerId.toString();

            if (!customerOrderStats[id]) {
              customerOrderStats[id] = {
                orderCount: 0,
                totalSpent: 0,
                lastOrder: null,
              };
            }

            customerOrderStats[id].orderCount += 1;
            customerOrderStats[id].totalSpent += Number(order.totalAmount) || 0;

            if (
              !customerOrderStats[id].lastOrder ||
              new Date(order.createdAt) >
              new Date(customerOrderStats[id].lastOrder)
            ) {
              customerOrderStats[id].lastOrder = order.createdAt;
            }
          });
        }

        if (Array.isArray(customerData)) {
          const mapped = userCustomers.map((u) => {
            const initials = (u.name || u.email || "CU")
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .map((n) => n[0])
              .join("")
              .toUpperCase()
              .slice(0, 2) || "CU";

            const stats = customerOrderStats[u._id?.toString()] || {
              orderCount: 0,
              totalSpent: 0,
              lastOrder: null,
            };

            return {
              id: u._id,
              name: u.name || "Customer",
              initials: initials || "CU",
              email: u.email,
              phone: u.phone || "N/A",

              joined: new Date(
                u.createdAt || Date.now()
              ).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              }),

              status: u.isBlocked ? "banned" : "enabled",

              orders: stats.orderCount,

              lastOrder: stats.lastOrder
                ? new Date(stats.lastOrder).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
                : "N/A",

              totalSpent: stats.totalSpent,

              country: getCountryFromPhoneNumber(u.phone, u.country || u.address?.country || "United Arab Emirates"),
              verified: stats.orderCount > 0,
              recentOrders: [],
            };
          });

          setCustomers(mapped);
        }
      } catch (err) {
        console.error("Customers fetch error:", err);
        toast.error("Failed to load customer order information");
      }
    };

    loadCustomers();
  }, []);

  useRealtimeCustomers(() => {
    // Reload customers list
    Promise.all([customersAPI.getAll(), ordersAPI.getAll()]).then(([customersRes, ordersRes]) => {
      const customerData = customersRes.users || customersRes || [];
      const userCustomers = customerData.filter((u) => u.role === "user");
      const orderData = ordersRes.orders || ordersRes || [];
      const customerOrderStats = {};
      orderData.forEach((order) => {
        const userId = order.user?._id || order.user;
        if (userId) {
          if (!customerOrderStats[userId]) {
            customerOrderStats[userId] = { totalOrders: 0, totalSpent: 0 };
          }
          customerOrderStats[userId].totalOrders += 1;
          customerOrderStats[userId].totalSpent += order.totalAmount || 0;
        }
      });
      const mapped = userCustomers.map((u) => ({
        id: u._id,
        name: u.name || "Customer",
        email: u.email,
        phone: u.phone || "—",
        avatar: (u.name || u.email || "CU").trim().slice(0, 2).toUpperCase(),
        totalOrders: customerOrderStats[u._id]?.totalOrders || 0,
        totalSpent: customerOrderStats[u._id]?.totalSpent || 0,
        joinedDate: u.createdAt ? new Date(u.createdAt).toISOString().split("T")[0] : "—",
        status: u.isBlocked ? "banned" : "enabled",
        verified: !!u.isVerified,
      }));
      setCustomers(mapped);
    }).catch(() => {});
  });

  useEffect(() => {
    const h = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setDropdownOpen(false);
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target)) setExportDropdownOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const filtered = customers.filter((c) => {
    if (!c) return false;
    const q = (search || "").trim().toLowerCase();
    const matchSearch =
      !q ||
      String(c.name || "").toLowerCase().includes(q) ||
      String(c.email || "").toLowerCase().includes(q) ||
      String(c.phone || "").toLowerCase().includes(q) ||
      String(c.country || "").toLowerCase().includes(q);
    const statusMap = { "Active": "enabled", "Disabled": "disabled", "Banned": "banned" };
    const matchStatus = statusFilter === "All Status" || c.status === statusMap[statusFilter];
    return matchSearch && matchStatus;
  });

  const stats = {
    total: customers.length,
    active: customers.filter((c) => c.status === "enabled").length,
    disabled: customers.filter((c) => c.status === "disabled").length,
    banned: customers.filter((c) => c.status === "banned").length,
    verified: customers.filter((c) => c.verified).length,
    revenue: customers.reduce((s, c) => s + c.totalSpent, 0),
  };

  const handleSave = (u) => setCustomers(customers.map((c) => (c.id === u.id ? u : c)));
  const handleToggle = async (id) => {
    try {
      const res = await customersAPI.toggleBlock(id);
      const isBlocked = res?.isBlocked;
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id === id) {
            const nextStatus = isBlocked !== undefined
              ? (isBlocked ? "banned" : "enabled")
              : (c.status === "enabled" ? "banned" : "enabled");
            return { ...c, status: nextStatus };
          }
          return c;
        })
      );
      toast.success(isBlocked ? "Customer banned" : "Customer unbanned & enabled");
    } catch (err) {
      toast.error("Failed to update customer status: " + err.message);
    }
  };
  const handleBan = (id) => handleToggle(id);
  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this customer?")) return;
    try {
      await customersAPI.delete(id);
      setCustomers(customers.filter((c) => c.id !== id));
      toast.success("Customer deleted");
    } catch (err) {
      toast.error("Failed to delete customer: " + err.message);
    }
  };

  const statCards = [
    { label: "Total Customers", value: stats.total, color: "text-gray-900" },
    { label: "Active", value: stats.active, color: "text-green-600" },
    { label: "Disabled", value: stats.disabled, color: "text-gray-500" },
    { label: "Banned", value: stats.banned, color: "text-red-500" },
    { label: "Verified", value: stats.verified, color: "text-gray-900" },
    { label: "Total Revenue", value: `AED ${stats.revenue.toLocaleString()}`, color: "text-orange-500" },
  ];

  const filterOptions = ["All Status", "Active", "Disabled", "Banned"];

  const getCustomerExportPayload = () => {
    const columns = [
      "Customer ID",
      "Name",
      "Email",
      "Phone",
      "Status",
      "Verified",
      "Joined Date",
      "Orders",
      "Last Order",
      "Total Spent (AED)",
      "Country",
    ];
    const rows = filtered.map((c) => [
      c.id || "",
      c.name || "Customer",
      c.email || "",
      c.phone || "N/A",
      c.status === "enabled" ? "Active" : c.status === "disabled" ? "Disabled" : c.status === "banned" ? "Banned" : (c.status || ""),
      c.verified ? "Yes" : "No",
      c.joined || c.joinedDate || "N/A",
      Number(c.orders ?? c.totalOrders ?? 0),
      c.lastOrder || "N/A",
      Number((Number(c.totalSpent) || 0).toFixed(2)),
      c.country || "—",
    ]);
    return { columns, rows };
  };

  const handleExportCustomers = (format) => {
    setExportDropdownOpen(false);
    if (!filtered.length) {
      toast.info("No customer records available to export.");
      return;
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const { columns, rows } = getCustomerExportPayload();
    if (format === "excel") {
      downloadExcel(`customers-${dateStamp}.xls`, columns, rows, "Customers");
      toast.success(`Exported ${rows.length} customer${rows.length === 1 ? "" : "s"} to Excel`);
    } else {
      downloadCSV(`customers-${dateStamp}.csv`, columns, rows);
      toast.success(`Exported ${rows.length} customer${rows.length === 1 ? "" : "s"} to CSV`);
    }
  };

  return (
    <>
      {/* ── inject the three-dots hover CSS ── */}
      <style>{threeDotCSS}</style>

      <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: "#f3f4f6" }}>
        <div className="max-w-7xl mx-auto">
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">Customers</h1>
              <p className="text-gray-500 text-sm mt-1">Manage customer accounts and activity</p>
            </div>
            <div className="relative self-start sm:self-auto" ref={exportDropdownRef}>
              <button
                type="button"
                onClick={() => setExportDropdownOpen((prev) => !prev)}
                className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 hover:border-orange-400 hover:text-orange-600 hover:bg-orange-50/50 rounded-xl text-sm font-semibold text-gray-700 shadow-sm transition-all duration-150 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export Data</span>
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-150 ${exportDropdownOpen ? "rotate-180" : ""}`} />
              </button>
              {exportDropdownOpen && (
                <div className="admin-dropdown-scroll absolute right-0 top-full mt-1.5 z-30 bg-white rounded-xl shadow-xl border border-gray-100 w-52 py-1.5 max-h-60">
                  <button
                    type="button"
                    onClick={() => handleExportCustomers("csv")}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors text-left"
                  >
                    <FileText className="w-4 h-4 text-orange-500 shrink-0" />
                    <div>
                      <div className="font-semibold leading-tight">Download CSV</div>
                      <div className="text-[11px] text-gray-400">Comma-separated (.csv)</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportCustomers("excel")}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors text-left"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <div className="font-semibold leading-tight">Download Excel</div>
                      <div className="text-[11px] text-gray-400">Excel workbook (.xls)</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3 mb-5">
            {statCards.map(({ label, value, color }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-100 shadow-sm px-3 py-3 sm:px-4 sm:py-4 flex flex-col justify-between min-w-0">
                <p className="text-[11px] sm:text-xs text-gray-400 font-medium leading-tight truncate mb-1">{label}</p>
                <p className={`text-xl sm:text-2xl font-extrabold leading-none truncate ${color}`}>{value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900">Customer Accounts</h2>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative" ref={dropdownRef}>
                  <button onClick={() => setDropdownOpen(!dropdownOpen)} className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:border-gray-300 hover:bg-gray-50 transition-all duration-150 min-w-[130px] justify-between">
                    <span>{statusFilter}</span>
                    <svg className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  </button>
                  {dropdownOpen && (
                    <div className="admin-dropdown-scroll absolute right-0 top-full mt-1.5 z-20 bg-white rounded-xl shadow-xl border border-gray-100 w-44 py-1.5 max-h-60">
                      {filterOptions.map((opt) => (
                        <button key={opt} onClick={() => { setStatusFilter(opt); setDropdownOpen(false); }} className={`w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors hover:bg-orange-50 hover:text-orange-600 ${statusFilter === opt ? "bg-orange-50 text-orange-600" : "text-gray-700"}`}>
                          {opt}
                          {statusFilter === opt && <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative group">
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-orange-400 transition-colors duration-150 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                  <input type="text" placeholder="Search customers..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 hover:border-gray-300 bg-white text-gray-700 placeholder-gray-400 transition-all duration-150 w-44 sm:w-56" />
                </div>
              </div>
            </div>

            <div className="hidden lg:block">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    {["Customer", "Contact", "Status", "Orders", "Total Spent", "Country", "Actions"].map((h) => (
                      <th key={h} className="text-left text-xs font-semibold text-gray-400 uppercase tracking-wide px-5 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar initials={c.initials} />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-gray-900 text-sm">{c.name}</span>
                              {c.verified && <VerifiedBadge />}
                            </div>
                            <p className="text-xs text-gray-400">Joined {c.joined}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4"><p className="text-sm text-gray-700">{c.email || "No email"}</p><p className="text-xs text-gray-400">{c.phone || "No phone"}</p></td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Toggle checked={c.status === "enabled"} onChange={() => handleToggle(c.id)} />
                          <StatusBadge status={c.status} />
                        </div>
                      </td>
                      <td className="px-5 py-4"><p className="text-sm font-medium text-gray-800">{c.orders || 0} orders</p><p className="text-xs text-gray-400">Last: {c.lastOrder || "N/A"}</p></td>
                      <td className="px-5 py-4"><p className="text-sm font-semibold text-gray-800">AED {(Number(c.totalSpent) || 0).toLocaleString()}</p></td>
                      <td className="px-5 py-4"><p className="text-sm text-gray-600">{c.country || "—"}</p></td>
                      <td className="px-5 py-4">
                        <ActionMenu customer={c} onView={() => setViewCustomer(c)} onEdit={() => setEditCustomer(c)} onBan={() => handleBan(c.id)} onDelete={() => handleDelete(c.id)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <div className="text-center py-16 text-gray-400">
                  <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  <p className="font-medium">No customers found</p>
                  <p className="text-sm mt-1">Try adjusting your search or filter</p>
                </div>
              )}
            </div>

            <div className="lg:hidden divide-y divide-gray-100">
              {filtered.map((c) => (
                <div key={c.id} className="p-4 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar initials={c.initials} />
                      <div>
                        <div className="flex items-center gap-1">
                          <span className="font-semibold text-gray-900 text-sm">{c.name}</span>
                          {c.verified && <VerifiedBadge small />}
                        </div>
                        <p className="text-xs text-gray-400">{c.email || c.phone || "No contact"}</p>
                      </div>
                    </div>
                    <ActionMenu customer={c} onView={() => setViewCustomer(c)} onEdit={() => setEditCustomer(c)} onBan={() => handleBan(c.id)} onDelete={() => handleDelete(c.id)} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 items-center">
                    <StatusBadge status={c.status} />
                    <span className="text-xs text-gray-500">{c.orders || 0} orders</span>
                    <span className="text-xs font-semibold text-gray-700">AED {(Number(c.totalSpent) || 0).toLocaleString()}</span>
                    <span className="text-xs text-gray-400">{c.country || "—"}</span>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && <div className="text-center py-12 text-gray-400 text-sm">No customers found</div>}
            </div>
          </div>
        </div>

        {viewCustomer && <ViewDetailsModal customer={viewCustomer} onClose={() => setViewCustomer(null)} onEdit={(c) => setEditCustomer(c)} />}
        {editCustomer && <EditCustomerModal customer={editCustomer} onClose={() => setEditCustomer(null)} onSave={handleSave} />}
      </div>
    </>
  );
}