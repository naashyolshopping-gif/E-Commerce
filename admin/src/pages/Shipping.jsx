import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { shippingAPI } from "../services/api";
import { useSocket } from "../context/SocketContext";
import {
  downloadShippingLabelPdf,
  printThermalA5ShippingLabel,
} from "../utils/shippingLabelTemplate";
import {
  Globe,
  Package,
  Truck,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Clock,
  Search,
  RefreshCw,
  Download,
  Printer,
  RotateCcw,
  Calendar,
  XCircle,
  Settings,
  Activity,
  Calculator,
  Eye,
  X,
  ShieldCheck,
  ShieldAlert,
  Plus,
  Save,
  Layers,
} from "lucide-react";

const STATUS_BADGE_MAP = {
  Pending: { bg: "#f3f4f6", color: "#374151", border: "#e5e7eb" },
  "Booking Processing": { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  Booked: { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
  "Booking Failed": { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
  "Booking Unknown": { bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
  "Collection Scheduled": { bg: "#eef2ff", color: "#4338ca", border: "#c7d2fe" },
  "Picked Up": { bg: "#f0f9ff", color: "#0369a1", border: "#bae6fd" },
  "In Transit": { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  "Customs Clearance": { bg: "#fefce8", color: "#a16207", border: "#fef08a" },
  "Out for Delivery": { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" },
  Delivered: { bg: "#dcfce7", color: "#15803d", border: "#86efac" },
  "Delivery Exception": { bg: "#fef2f2", color: "#dc2626", border: "#fca5a5" },
  Cancelled: { bg: "#f3f4f6", color: "#6b7280", border: "#d1d5db" },
  Returned: { bg: "#fdf2f8", color: "#be185d", border: "#fbcfe8" },
};

const ALL_STATUSES = Object.keys(STATUS_BADGE_MAP);

// UAE Domestic & Return SkyNet FFDX Service Type Codes (hydrated from backend /skynet/settings)
const UAE_EMIRATES = [
  "Dubai",
  "Abu Dhabi",
  "Sharjah",
  "Ajman",
  "Ras Al Khaimah",
  "Fujairah",
  "Umm Al Quwain",
  "Al Ain",
];

const FALLBACK_SERVICE_TYPES = [
  { code: "EDO", name: "Domestic Express", category: "UAE Domestic" },
  { code: "EDOB", name: "Domestic Express Bullet Service 4 to 6 Hrs.", category: "UAE Domestic" },
  { code: "EDOSAME612", name: "Domestic Express Same Day Service 6 to 12 Hrs", category: "UAE Domestic" },
  { code: "EDOC", name: "Domestic Routed Collection", category: "UAE Domestic" },
  { code: "EDOR", name: "Domestic Express Return Services", category: "UAE Returns" },
  { code: "RTO", name: "Return to Origin", category: "UAE Returns" },
  { code: "RTTS", name: "Return Transportation Services", category: "UAE Returns" },
];

function ServiceTypeSelect({ value, onChange, serviceTypes, className = "w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm" }) {
  const list = Array.isArray(serviceTypes) && serviceTypes.length > 0 ? serviceTypes : FALLBACK_SERVICE_TYPES;
  const normalizedVal = String(value || "").trim().toUpperCase();
  const knownCodes = new Set(list.map((s) => s.code));
  const categories = [...new Set(list.map((s) => s.category || "Other"))];

  return (
    <select value={normalizedVal} onChange={(e) => onChange(e.target.value)} className={className}>
      {normalizedVal && !knownCodes.has(normalizedVal) && (
        <option value={normalizedVal}>{normalizedVal} — Custom Network Code</option>
      )}
      {categories.map((cat) => (
        <optgroup key={cat} label={cat}>
          {list
            .filter((s) => (s.category || "Other") === cat)
            .map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}

function StatusBadge({ status }) {
  const st = STATUS_BADGE_MAP[status] || STATUS_BADGE_MAP.Pending;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 10px",
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        background: st.bg,
        color: st.color,
        border: `1px solid ${st.border}`,
        whiteSpace: "nowrap",
      }}
    >
      {status || "Pending"}
    </span>
  );
}

export default function Shipping() {
  const { socket } = useSocket() || {};
  const [activeTab, setActiveTab] = useState("shipments");

  // Shipments & KPI state
  const [loading, setLoading] = useState(true);
  const [shipments, setShipments] = useState([]);
  const [summary, setSummary] = useState({
    totalShipments: 0,
    pending: 0,
    booked: 0,
    bookingFailed: 0,
    bookingUnknown: 0,
    inTransit: 0,
    delivered: 0,
    exceptions: 0,
  });
  const [destinations, setDestinations] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 1 });

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("all");
  const [destFilter, setDestFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  // Create shipment from order / return inputs
  const [createOrderId, setCreateOrderId] = useState("");
  const [creatingFromOrder, setCreatingFromOrder] = useState(false);
  const [createReturnId, setCreateReturnId] = useState("");
  const [creatingFromReturn, setCreatingFromReturn] = useState(false);

  // Detail modal state
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState("");
  const [showCollectionForm, setShowCollectionForm] = useState(false);
  const [collectionDate, setCollectionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [collectionWindow, setCollectionWindow] = useState("09:00-17:00");
  const [editingCustoms, setEditingCustoms] = useState(false);
  const [customsDraft, setCustomsDraft] = useState(null);

  // UAE Domestic Rate calculator state
  const [rateForm, setRateForm] = useState({
    originCity: "Sharjah",
    originCountryCode: "AE",
    destinationCity: "Dubai",
    destinationCountryCode: "AE",
    destinationPostalCode: "00000",
    weightKg: "1.0",
    packageCount: "1",
    serviceCode: "EDO",
    currency: "AED",
  });
  const [rateLoading, setRateLoading] = useState(false);
  const [rateResult, setRateResult] = useState(null);
  const [rateError, setRateError] = useState("");

  // Queue monitor state
  const [queueData, setQueueData] = useState(null);
  const [queueLoading, setQueueLoading] = useState(false);

  // SkyNet Settings & Health state
  const [settings, setSettings] = useState(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const fetchShipments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await shippingAPI.getShipments({
        search: search.trim(),
        status: statusFilter === "All" ? "" : statusFilter,
        shipmentType: typeFilter === "all" ? "" : typeFilter,
        destination: destFilter === "All" ? "" : destFilter,
        dateFrom,
        dateTo,
        page,
        limit: 20,
      });
      setShipments(Array.isArray(res?.shipments) ? res.shipments : []);
      if (res?.summary) setSummary(res.summary);
      if (Array.isArray(res?.destinations)) setDestinations(res.destinations);
      if (res?.pagination) setPagination(res.pagination);
    } catch (err) {
      toast.error(err?.message || "Failed to load shipments");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter, destFilter, dateFrom, dateTo, page]);

  const fetchQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const res = await shippingAPI.getQueue();
      setQueueData(res);
    } catch (err) {
      toast.error(err?.message || "Failed to load queue metrics");
    } finally {
      setQueueLoading(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await shippingAPI.getSettings();
      if (res?.settings) {
        setSettings({
          ...res.settings,
          supportedDestinationsText: (res.settings.supportedDestinationCountries || []).join(", "),
        });
      }
    } catch (err) {
      toast.error(err?.message || "Failed to load SkyNet settings");
    }
  }, []);

  const runHealthCheck = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await shippingAPI.checkHealth();
      setHealth(res?.health || null);
    } catch (err) {
      toast.error(err?.message || "Health check failed");
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (activeTab === "queue") fetchQueue();
    if (activeTab === "settings") {
      fetchSettings();
      runHealthCheck();
    }
  }, [activeTab, fetchQueue, fetchSettings, runHealthCheck]);

  // Real-time Socket.IO subscription for shipping events
  useEffect(() => {
    if (!socket) return;
    const onShipmentEvent = () => {
      fetchShipments();
      if (activeTab === "queue") fetchQueue();
    };
    socket.on("shipment:updated", onShipmentEvent);
    socket.on("shipment:booked", onShipmentEvent);
    socket.on("shipment:booking-failed", onShipmentEvent);
    socket.on("shipment:booking-unknown", onShipmentEvent);
    socket.on("shipment:exception", onShipmentEvent);
    socket.on("shipment:delivered", onShipmentEvent);
    return () => {
      socket.off("shipment:updated", onShipmentEvent);
      socket.off("shipment:booked", onShipmentEvent);
      socket.off("shipment:booking-failed", onShipmentEvent);
      socket.off("shipment:booking-unknown", onShipmentEvent);
      socket.off("shipment:exception", onShipmentEvent);
      socket.off("shipment:delivered", onShipmentEvent);
    };
  }, [socket, fetchShipments, fetchQueue, activeTab]);

  const openShipmentDetail = async (id) => {
    setDetailLoading(true);
    setEditingCustoms(false);
    setShowCollectionForm(false);
    try {
      const res = await shippingAPI.getShipmentById(id);
      setSelectedShipment(res?.shipment || null);
    } catch (err) {
      toast.error(err?.message || "Failed to load shipment details");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreateFromOrder = async () => {
    const idClean = createOrderId.trim().replace(/^#+/, "");
    if (!idClean) return toast.error("Enter an Order # (e.g. ORD-44D183) or Order ID");
    setCreatingFromOrder(true);
    try {
      const res = await shippingAPI.createFromOrder(idClean, { executeNow: false });
      toast.success(
        res?.created
          ? `Shipment ${res.shipment?.internalReference} created for order`
          : `Shipment ${res.shipment?.internalReference} already exists`
      );
      setCreateOrderId("");
      fetchShipments();
      if (res?.shipment?._id) openShipmentDetail(res.shipment._id);
    } catch (err) {
      toast.error(err?.message || "Failed to create shipment from order");
    } finally {
      setCreatingFromOrder(false);
    }
  };

  const handleCreateFromReturn = async () => {
    const idClean = createReturnId.trim().replace(/^#+/, "");
    if (!idClean) return toast.error("Enter a Return ID (e.g. RET-XXXXX or MongoDB ID)");
    setCreatingFromReturn(true);
    try {
      const res = await shippingAPI.createFromReturn(idClean, { executeNow: false });
      toast.success(
        res?.created
          ? `Return pickup ${res.shipment?.internalReference} created`
          : `Return pickup ${res.shipment?.internalReference} already exists`
      );
      setCreateReturnId("");
      fetchShipments();
      if (res?.shipment?._id) openShipmentDetail(res.shipment._id);
    } catch (err) {
      toast.error(err?.message || "Failed to create return pickup shipment");
    } finally {
      setCreatingFromReturn(false);
    }
  };

  const handleDownloadLabel = async (shipment) => {
    setActionBusy("label");
    try {
      const filename = await downloadShippingLabelPdf(shipment);
      toast.success(`A5 shipping label downloaded (${filename})`);
    } catch (err) {
      toast.error(err?.message || "Failed to generate A5 shipping label PDF");
    } finally {
      setActionBusy("");
    }
  };

  const handlePrintThermalA5Label = (shipment) => {
    try {
      printThermalA5ShippingLabel(shipment);
    } catch (err) {
      toast.error(err?.message || "Failed to open A5 thermal print dialog");
    }
  };

  const handleDownloadSkyNetRawLabel = async (shipment) => {
    setActionBusy("skynet-raw");
    try {
      const { blob, filename } = await shippingAPI.downloadLabel(shipment._id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`SkyNet courier label downloaded (${filename})`);
    } catch (err) {
      toast.error(err?.message || "SkyNet courier label not available yet");
    } finally {
      setActionBusy("");
    }
  };

  const handleRefreshTracking = async (shipment) => {
    setActionBusy("tracking");
    try {
      const res = await shippingAPI.getTracking(shipment._id, true);
      toast.success(
        res?.addedCount > 0
          ? `Tracking synced (${res.addedCount} new SkyNet scan event${res.addedCount > 1 ? "s" : ""})`
          : "Tracking synced with SkyNet — awaiting next physical courier scan."
      );
      await openShipmentDetail(shipment._id);
      fetchShipments();
    } catch (err) {
      toast.error(err?.message || "Failed to sync tracking from SkyNet");
    } finally {
      setActionBusy("");
    }
  };

  const handleRetryBooking = async (shipment) => {
    setActionBusy("retry");
    try {
      await shippingAPI.retryBooking(shipment._id, "Admin manual retry");
      toast.success("Shipment booked successfully with SkyNet!");
      await openShipmentDetail(shipment._id);
      fetchShipments();
    } catch (err) {
      toast.error(err?.message || "Retry booking failed");
      await openShipmentDetail(shipment._id);
      fetchShipments();
    } finally {
      setActionBusy("");
    }
  };

  const handleReconcile = async (shipment) => {
    setActionBusy("reconcile");
    try {
      const res = await shippingAPI.reconcileBooking(shipment._id);
      toast.success(
        res?.foundAtProvider
          ? `Reconciled! Existing SkyNet AWB recovered: ${res.shipment?.awbNumber}`
          : "Reconciled: no existing shipment found at SkyNet. Cleared for manual retry."
      );
      await openShipmentDetail(shipment._id);
      fetchShipments();
    } catch (err) {
      toast.error(err?.message || "Reconciliation failed");
    } finally {
      setActionBusy("");
    }
  };

  const handleBookCollection = async (shipment) => {
    setActionBusy("collection");
    try {
      await shippingAPI.bookCollection(shipment._id, {
        scheduledDate: collectionDate,
        timeWindow: collectionWindow,
        packageCount: shipment.packageCount || 1,
      });
      toast.success("Collection confirmed with SkyNet!");
      setShowCollectionForm(false);
      await openShipmentDetail(shipment._id);
      fetchShipments();
    } catch (err) {
      toast.error(err?.message || "Collection booking failed");
      await openShipmentDetail(shipment._id);
    } finally {
      setActionBusy("");
    }
  };

  const handleCancelShipment = async (shipment) => {
    const reason = window.prompt("Enter reason for cancelling this shipment:", "Cancelled by admin");
    if (reason === null) return;
    setActionBusy("cancel");
    try {
      const res = await shippingAPI.cancelShipment(shipment._id, reason);
      toast.success(res?.message || "Shipment cancelled");
      await openShipmentDetail(shipment._id);
      fetchShipments();
    } catch (err) {
      toast.error(err?.message || "Cancellation failed");
    } finally {
      setActionBusy("");
    }
  };

  const startEditCustoms = (shipment) => {
    setCustomsDraft({
      serviceCode:
        shipment.serviceCode ||
        (shipment.shipmentType === "return"
          ? settings?.defaultReturnServiceCode || "EDOR"
          : settings?.defaultServiceCode || "EDO"),
      receiverCity: shipment.receiver?.city || "",
      receiverPhone: shipment.receiver?.phone || "",
      receiverPostalCode: shipment.receiver?.postalCode || "00000",
      senderCity: shipment.sender?.city || "",
      senderPhone: shipment.sender?.phone || "",
      packages: (shipment.packages || []).map((p) => ({ ...p })),
    });
    setEditingCustoms(true);
  };

  const saveCustomsEdits = async () => {
    if (!selectedShipment || !customsDraft) return;
    setActionBusy("customs");
    try {
      const res = await shippingAPI.updateCustoms(selectedShipment._id, {
        serviceCode: customsDraft.serviceCode,
        sender: {
          city: customsDraft.senderCity,
          phone: customsDraft.senderPhone,
          country: "United Arab Emirates",
          countryCode: "AE",
        },
        receiver: {
          city: customsDraft.receiverCity,
          phone: customsDraft.receiverPhone,
          postalCode: customsDraft.receiverPostalCode || "00000",
          country: "United Arab Emirates",
          countryCode: "AE",
        },
        packages: customsDraft.packages,
      });
      setSelectedShipment(res?.shipment || selectedShipment);
      setEditingCustoms(false);
      toast.success(
        res?.validation?.valid
          ? "UAE domestic delivery & parcel details saved — validation passed!"
          : `Saved, but ${res?.validation?.missingFields?.length || 0} required field(s) still missing.`
      );
      fetchShipments();
    } catch (err) {
      toast.error(err?.message || "Failed to update shipment details");
    } finally {
      setActionBusy("");
    }
  };

  const handleCalculateRates = async (e) => {
    e.preventDefault();
    setRateLoading(true);
    setRateError("");
    setRateResult(null);
    try {
      const res = await shippingAPI.calculateRates({
        ...rateForm,
        originCountryCode: "AE",
        destinationCountryCode: "AE",
        weightKg: Number(rateForm.weightKg),
        lengthCm: rateForm.lengthCm ? Number(rateForm.lengthCm) : null,
        widthCm: rateForm.widthCm ? Number(rateForm.widthCm) : null,
        heightCm: rateForm.heightCm ? Number(rateForm.heightCm) : null,
        packageCount: Number(rateForm.packageCount || 1),
      });
      setRateResult(res);
    } catch (err) {
      setRateError(err?.message || "Failed to retrieve SkyNet UAE domestic rates");
    } finally {
      setRateLoading(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSettingsSaving(true);
    try {
      const res = await shippingAPI.updateSettings({
        enabled: settings.enabled,
        autoBookingEnabled: settings.autoBookingEnabled,
        environment: settings.environment,
        apiVersion: settings.apiVersion,
        customerServiceUrl: settings.customerServiceUrl,
        ffdxServiceUrl: settings.ffdxServiceUrl,
        defaultServiceCode: settings.defaultServiceCode || "EDO",
        defaultReturnServiceCode: settings.defaultReturnServiceCode || "EDOR",
        defaultCurrency: settings.defaultCurrency || "AED",
        levelConfirm: settings.levelConfirm,
        xmlSchemaVerified: settings.xmlSchemaVerified,
        trackingPollIntervalMinutes: Number(settings.trackingPollIntervalMinutes || 30),
        supportedDestinationCountries: ["AE"],
        sender: {
          ...(settings.sender || {}),
          country: "United Arab Emirates",
          countryCode: "AE",
        },
      });
      if (res?.settings) {
        setSettings({
          ...res.settings,
          supportedDestinationsText: "AE",
        });
      }
      toast.success("SkyNet UAE domestic shipping settings saved");
      runHealthCheck();
    } catch (err) {
      toast.error(err?.message || "Failed to save SkyNet settings");
    } finally {
      setSettingsSaving(false);
    }
  };

  const kpiCards = [
    { label: "Total Shipments", value: summary.totalShipments, icon: Globe, color: "#1d4ed8", bg: "#eff6ff" },
    { label: "Pending", value: summary.pending, icon: Clock, color: "#4b5563", bg: "#f3f4f6" },
    { label: "Booked", value: summary.booked, icon: Package, color: "#047857", bg: "#ecfdf5" },
    { label: "Booking Failed", value: summary.bookingFailed, icon: XCircle, color: "#b91c1c", bg: "#fef2f2" },
    { label: "Booking Unknown", value: summary.bookingUnknown, icon: HelpCircle, color: "#b45309", bg: "#fffbeb" },
    { label: "In Transit", value: summary.inTransit, icon: Truck, color: "#c2410c", bg: "#fff7ed" },
    { label: "Delivered", value: summary.delivered, icon: CheckCircle2, color: "#15803d", bg: "#dcfce7" },
    { label: "Exceptions", value: summary.exceptions, icon: AlertTriangle, color: "#dc2626", bg: "#fef2f2" },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <Truck className="text-[#f97316]" size={26} />
            SkyNet UAE Domestic Shipping
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
              UAE Only · Domestic &amp; Returns
            </span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            UAE domestic courier booking (EDO), reverse return pickups (EDOR), AWB labels, collections &amp; live tracking
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1">
          {[
            { id: "shipments", label: "Shipments", icon: Package },
            { id: "rates", label: "Rate Calculator", icon: Calculator },
            { id: "queue", label: "Queue Monitor", icon: Layers },
            { id: "settings", label: "SkyNet Settings", icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer border-0 ${
                  active ? "bg-[#f97316] text-white shadow-sm" : "bg-transparent text-gray-600 hover:bg-gray-100"
                }`}
              >
                <Icon size={14} />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══════════════ TAB 1: SHIPMENTS DASHBOARD & MANAGEMENT ═══════════════ */}
      {activeTab === "shipments" && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {kpiCards.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.label}
                  className="bg-white border border-gray-200 rounded-2xl p-3.5 flex flex-col justify-between shadow-xs"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-gray-500 leading-tight">{c.label}</span>
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: c.bg, color: c.color }}
                    >
                      <Icon size={14} />
                    </span>
                  </div>
                  <div className="text-xl font-extrabold text-gray-900">{c.value}</div>
                </div>
              );
            })}
          </div>

          {/* Filters + Manual Order Shipment Creator */}
          <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search Order #, AWB, SkyNet Ref, Customer..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white font-semibold"
              >
                <option value="all">All Types ({summary.totalShipments || 0})</option>
                <option value="outbound">Outbound Orders ({summary.outboundShipments || 0})</option>
                <option value="return">Return Pickups ({summary.returnShipments || 0})</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
              >
                <option value="All">All Statuses</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <select
                value={destFilter}
                onChange={(e) => { setDestFilter(e.target.value); setPage(1); }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
              >
                <option value="All">All UAE Cities</option>
                {destinations.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <input
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                title="From Date"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                title="To Date"
              />

              <button
                type="button"
                onClick={fetchShipments}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-gray-200 rounded-xl bg-white hover:bg-gray-50 cursor-pointer"
              >
                <RefreshCw size={13} /> Refresh
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500">Order Shipment:</span>
                <input
                  value={createOrderId}
                  onChange={(e) => setCreateOrderId(e.target.value)}
                  placeholder="Order # (e.g. ORD-44D183)"
                  className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg w-56"
                />
                <button
                  type="button"
                  disabled={creatingFromOrder}
                  onClick={handleCreateFromOrder}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f97316] text-white text-xs font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  <Plus size={13} /> {creatingFromOrder ? "Creating..." : "Create Outbound"}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500">Return Pickup:</span>
                <input
                  value={createReturnId}
                  onChange={(e) => setCreateReturnId(e.target.value)}
                  placeholder="Return ID (e.g. RET-XXXXX)"
                  className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg w-56"
                />
                <button
                  type="button"
                  disabled={creatingFromReturn}
                  onClick={handleCreateFromReturn}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={13} /> {creatingFromReturn ? "Creating..." : "Create Return Pickup"}
                </button>
              </div>
            </div>
          </div>

          {/* Shipments Table */}
          <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Type &amp; Reference</th>
                    <th className="py-3 px-4">Route (UAE Domestic)</th>
                    <th className="py-3 px-4">AWB / SkyNet Ref</th>
                    <th className="py-3 px-4">Parcel / Readiness</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-gray-400">Loading shipments...</td>
                    </tr>
                  ) : shipments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-gray-400">
                        No UAE domestic shipments found. Eligible paid/confirmed COD orders and approved returns will appear here.
                      </td>
                    </tr>
                  ) : (
                    shipments.map((s) => {
                      const isReturn = s.shipmentType === "return";
                      return (
                      <tr key={s._id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isReturn
                                  ? "bg-purple-100 text-purple-800 border border-purple-200"
                                  : "bg-sky-100 text-sky-800 border border-sky-200"
                              }`}
                            >
                              {isReturn ? "Return Pickup" : "Outbound"}
                            </span>
                            <span className="font-bold text-gray-900">{s.orderNumber || "—"}</span>
                          </div>
                          <div className="text-[11px] font-mono text-gray-500 mt-0.5">
                            {s.internalReference} {s.serviceCode ? `• ${s.serviceCode}` : ""}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-900">
                            {isReturn
                              ? `Pickup: ${s.sender?.contactName || s.customer?.name || "Customer"}`
                              : s.receiver?.contactName || s.customer?.name || "Customer"}
                          </div>
                          <div className="text-xs text-gray-500">
                            {s.sender?.city || "Sharjah"} → {s.receiver?.city || "UAE"} (AE)
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs">
                          <div className="font-bold text-gray-900">{s.awbNumber || "—"}</div>
                          {s.skynetReference && s.skynetReference !== s.awbNumber && (
                            <div className="text-[11px] text-gray-400">Ref: {s.skynetReference}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-semibold text-gray-800">
                            {Number(s.totalWeightKg || 0).toFixed(2)} kg • {s.packageCount || 1} pkg
                          </div>
                          {s.customs?.isValid ? (
                            <span className="text-[11px] text-emerald-700 font-semibold">UAE Domestic Ready</span>
                          ) : (
                            <span className="text-[11px] text-amber-700 font-semibold">
                              Missing {s.customs?.missingFields?.length || 1} field(s)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={s.shipmentStatus} />
                          {s.shipmentStatus === "Cancelled" && s.cancellation?.carrierCancellationStatus === "manual_void_required" && (
                            <div className="text-[10px] font-bold text-amber-700 mt-1">
                              Void AWB in GETOnline
                            </div>
                          )}
                          {s.shipmentStatus === "Cancelled" && s.cancellation?.carrierCancellationStatus === "carrier_notified_email" && (
                            <div className="text-[10px] font-semibold text-blue-700 mt-1">
                              SkyNet Emailed
                            </div>
                          )}
                          {s.shipmentStatus === "Cancelled" && s.cancellation?.carrierCancellationStatus === "cancelled_at_carrier" && (
                            <div className="text-[10px] font-semibold text-emerald-700 mt-1">
                              Voided at SkyNet
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">
                          {s.createdAt ? new Date(s.createdAt).toLocaleDateString() : "—"}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openShipmentDetail(s._id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-orange-50 hover:border-orange-300 text-xs font-semibold text-gray-700 cursor-pointer"
                          >
                            <Eye size={13} /> Details
                          </button>
                        </td>
                      </tr>
                    );})
                  )}
                </tbody>
              </table>
            </div>

            {pagination.pages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-xs text-gray-600">
                <span>
                  Page {pagination.page} of {pagination.pages} ({pagination.total} total)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 border border-gray-200 rounded-lg disabled:opacity-40 cursor-pointer bg-white"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 border border-gray-200 rounded-lg disabled:opacity-40 cursor-pointer bg-white"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 2: UAE DOMESTIC RATE CALCULATOR ═══════════════ */}
      {activeTab === "rates" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCalculateRates} className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-gray-900">SkyNet UAE Domestic Rate Inquiry (Download Price)</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Queries live UAE domestic courier rates from SkyNet FFDX (AE only). International routes are disabled.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Origin UAE Emirate / City *</label>
                <select
                  value={rateForm.originCity}
                  onChange={(e) => setRateForm((prev) => ({ ...prev, originCity: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm"
                >
                  {UAE_EMIRATES.map((em) => (
                    <option key={em} value={em}>{em}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Destination UAE Emirate / City *</label>
                <select
                  value={rateForm.destinationCity}
                  onChange={(e) => setRateForm((prev) => ({ ...prev, destinationCity: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm"
                >
                  {UAE_EMIRATES.map((em) => (
                    <option key={em} value={em}>{em}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Country (Locked)</label>
                <input
                  value="United Arab Emirates (AE)"
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-gray-100 text-gray-600 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Weight (kg) *</label>
                <input
                  value={rateForm.weightKg}
                  onChange={(e) => setRateForm((prev) => ({ ...prev, weightKg: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  UAE Domestic / Return Service Type *
                </label>
                <ServiceTypeSelect
                  value={rateForm.serviceCode}
                  onChange={(val) => setRateForm((prev) => ({ ...prev, serviceCode: val }))}
                  serviceTypes={settings?.serviceTypes}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={rateLoading}
              className="w-full py-2.5 rounded-xl bg-[#f97316] text-white font-semibold text-sm border-0 cursor-pointer disabled:opacity-50"
            >
              {rateLoading ? "Querying SkyNet..." : "Fetch Live UAE Domestic Rates"}
            </button>
          </form>

          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3 shadow-xs">
            <h2 className="text-base font-bold text-gray-900">Returned SkyNet UAE Rates</h2>
            {rateError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                <strong>Rate Retrieval Unavailable:</strong> {rateError}
              </div>
            )}
            {!rateError && !rateResult && (
              <p className="text-xs text-gray-400">Select UAE origin/destination emirates and parcel weight to fetch live SkyNet domestic pricing.</p>
            )}
            {rateResult?.rates?.map((r, i) => (
              <div key={i} className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900">{r.serviceName || r.serviceCode}</span>
                  <span className="text-lg font-extrabold text-[#f97316]">
                    {r.currency} {Number(r.totalAmount).toFixed(2)}
                  </span>
                </div>
                <div className="text-xs text-gray-600">
                  Base Rate: {r.currency} {Number(r.baseAmount).toFixed(2)}
                  {r.surcharges?.map((sc, j) => (
                    <span key={j}> • {sc.name}: {r.currency} {Number(sc.amount).toFixed(2)}</span>
                  ))}
                </div>
                {r.estimatedTransitDays != null && (
                  <div className="text-xs text-emerald-700 font-semibold">
                    Provider Transit Estimate: {r.estimatedTransitDays} business day(s)
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 3: BACKGROUND QUEUE MONITOR ═══════════════ */}
      {activeTab === "queue" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Durable Shipment Background Queue</h2>
            <button
              type="button"
              onClick={fetchQueue}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-gray-200 rounded-lg bg-white cursor-pointer"
            >
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
          {queueLoading || !queueData ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-sm text-gray-400">
              Loading queue telemetry...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                {Object.entries(queueData.counts || {}).map(([k, v]) => (
                  <div key={k} className="bg-white border border-gray-200 rounded-xl p-3.5">
                    <div className="text-[11px] font-bold uppercase text-gray-500">{k.replace("_", " ")}</div>
                    <div className="text-xl font-extrabold text-gray-900 mt-1">{v}</div>
                  </div>
                ))}
              </div>
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                      <th className="py-2.5 px-4">Job Type</th>
                      <th className="py-2.5 px-4">Shipment / Order</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Attempts</th>
                      <th className="py-2.5 px-4">Last Error</th>
                      <th className="py-2.5 px-4">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(queueData.recentJobs || []).length === 0 ? (
                      <tr><td colSpan={6} className="py-8 text-center text-gray-400">No background jobs yet.</td></tr>
                    ) : (
                      queueData.recentJobs.map((j) => (
                        <tr key={j._id}>
                          <td className="py-2.5 px-4 font-mono font-semibold">{j.jobType}</td>
                          <td className="py-2.5 px-4">{j.shipment?.orderNumber || j.shipment?.internalReference || "—"}</td>
                          <td className="py-2.5 px-4 font-bold">{j.status}</td>
                          <td className="py-2.5 px-4">{j.attempts}/{j.maxAttempts}</td>
                          <td className="py-2.5 px-4 text-red-600 max-w-xs truncate">{j.lastError?.message || "—"}</td>
                          <td className="py-2.5 px-4 text-gray-500">{new Date(j.updatedAt).toLocaleString()}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════ TAB 4: SKYNET SETTINGS & CONNECTIVITY HEALTH ═══════════════ */}
      {activeTab === "settings" && settings && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSaveSettings} className="lg:col-span-2 bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">SkyNet FFDX Configuration</h2>
              <span className="text-xs px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 font-mono">
                Account: {settings.accountNumberMasked || "Not Set in .env"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.enabled)}
                  onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                  className="accent-[#f97316]"
                />
                <div>
                  <div className="font-semibold text-gray-900 text-xs">Enable SkyNet Integration</div>
                  <div className="text-[11px] text-gray-500">Allow SkyNet API operations</div>
                </div>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.autoBookingEnabled)}
                  onChange={(e) => setSettings((s) => ({ ...s, autoBookingEnabled: e.target.checked }))}
                  className="accent-[#f97316]"
                />
                <div>
                  <div className="font-semibold text-gray-900 text-xs">Auto-Book Eligible Orders</div>
                  <div className="text-[11px] text-gray-500">After payment capture or COD confirmation</div>
                </div>
              </label>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Environment</label>
                <select
                  value={settings.environment}
                  onChange={(e) => setSettings((s) => ({ ...s, environment: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
                >
                  <option value="sandbox">Sandbox (Testing)</option>
                  <option value="production">Production (Live)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">FFDX API Version (Account-Confirmed)</label>
                <input
                  value={settings.apiVersion || ""}
                  onChange={(e) => setSettings((s) => ({ ...s, apiVersion: e.target.value }))}
                  placeholder="e.g. v12 (confirm with SkyNet)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Customer Service URL (service_customer.asmx)</label>
                <input
                  value={settings.customerServiceUrl || ""}
                  onChange={(e) => setSettings((s) => ({ ...s, customerServiceUrl: e.target.value }))}
                  placeholder="https://ws05.ffdx.net/ffdx_ws/[VERSION]/service_customer.asmx"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">FFDX Main Service URL (service_ffdx.asmx)</label>
                <input
                  value={settings.ffdxServiceUrl || ""}
                  onChange={(e) => setSettings((s) => ({ ...s, ffdxServiceUrl: e.target.value }))}
                  placeholder="https://ws05.ffdx.net/ffdx_ws/[VERSION]/service_ffdx.asmx"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Default Outbound Service (UAE Domestic)
                </label>
                <ServiceTypeSelect
                  value={settings.defaultServiceCode || "EDO"}
                  onChange={(val) => setSettings((s) => ({ ...s, defaultServiceCode: val }))}
                  serviceTypes={settings.serviceTypes}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Default Return Pickup Service (UAE)
                </label>
                <ServiceTypeSelect
                  value={settings.defaultReturnServiceCode || "EDOR"}
                  onChange={(val) => setSettings((s) => ({ ...s, defaultReturnServiceCode: val }))}
                  serviceTypes={settings.serviceTypes}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Supported Delivery Scope</label>
                <input
                  value="AE — United Arab Emirates (Domestic Only · International Deliveries Disabled)"
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-emerald-50 text-emerald-900 font-semibold text-xs cursor-not-allowed"
                />
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4">
              <h3 className="text-xs font-bold text-gray-700 uppercase mb-2.5">NAASHYOL UAE Warehouse Address (Outbound Sender / Return Receiver)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {[
                  ["companyName", "Company Name"],
                  ["contactName", "Contact Name"],
                  ["phone", "UAE Phone (+971...)"],
                  ["email", "Warehouse Email"],
                  ["addressLine1", "Street Address"],
                  ["city", "UAE City / Emirate"],
                  ["postalCode", "Postal / P.O. Box"],
                ].map(([k, lbl]) => (
                  <div key={k}>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">{lbl}</label>
                    <input
                      value={settings.sender?.[k] || ""}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, sender: { ...(s.sender || {}), [k]: e.target.value } }))
                      }
                      className="w-full px-3 py-1.5 border border-gray-200 rounded-xl text-xs"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Country (Locked)</label>
                  <input
                    value="United Arab Emirates (AE)"
                    disabled
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-xl text-xs bg-gray-100 text-gray-600 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.xmlSchemaVerified)}
                onChange={(e) => setSettings((s) => ({ ...s, xmlSchemaVerified: e.target.checked }))}
                className="accent-[#f97316]"
              />
              <div className="text-xs text-amber-900">
                <strong>GETOnline XML Schema Verified:</strong> Check ONLY after confirming exact inner{" "}
                <code>xmlStream</code> tags and service codes from your authenticated SkyNet GETOnline documentation.
              </div>
            </label>

            <button
              type="submit"
              disabled={settingsSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#f97316] text-white font-semibold text-sm border-0 cursor-pointer disabled:opacity-50"
            >
              <Save size={15} /> {settingsSaving ? "Saving..." : "Save SkyNet Settings"}
            </button>
          </form>

          {/* Connectivity & Credential Readiness Panel */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-xs h-fit">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
                <Activity size={16} className="text-[#f97316]" /> Connectivity &amp; Readiness
              </h2>
              <button
                type="button"
                disabled={healthLoading}
                onClick={runHealthCheck}
                className="px-3 py-1 text-xs font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 cursor-pointer"
              >
                {healthLoading ? "Testing..." : "Test WSDL"}
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-bold text-gray-600 uppercase text-[11px]">Backend .env Credentials (Never Exposed)</div>
              {Object.entries(settings.credentialsStatus || {}).map(([k, ok]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-gray-100">
                  <span className="text-gray-700">{k.replace(/^has/, "")}</span>
                  <span className={`font-bold ${ok ? "text-emerald-700" : "text-red-600"}`}>
                    {ok ? "Configured" : "Missing"}
                  </span>
                </div>
              ))}
            </div>

            {health && (
              <div className="space-y-2.5 pt-2 border-t border-gray-100 text-xs">
                <div className="font-bold text-gray-600 uppercase text-[11px]">Live WSDL Endpoint Probe</div>
                {Object.values(health.endpoints || {}).map((ep) => (
                  <div key={ep.label} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-800">{ep.label}</span>
                      {ep.wsdlVerified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <ShieldCheck size={13} /> WSDL OK ({ep.latencyMs}ms)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600 font-bold">
                          <ShieldAlert size={13} /> {ep.error || "Unreachable"}
                        </span>
                      )}
                    </div>
                    {ep.url && <div className="text-[10px] font-mono text-gray-500 break-all">{ep.url}</div>}
                  </div>
                ))}

                {health.readiness?.missing?.length > 0 && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 space-y-1">
                    <div className="font-bold">Missing Requirements:</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {health.readiness.missing.map((m, i) => <li key={i}>{m}</li>)}
                    </ul>
                  </div>
                )}

                {health.readiness?.warnings?.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                    <div className="font-bold">Provider Verification Notice:</div>
                    {health.readiness.warnings.map((w, i) => <p key={i}>{w}</p>)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════ SHIPMENT DETAILS MODAL ═══════════════ */}
      {selectedShipment && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setSelectedShipment(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg font-extrabold text-gray-900">
                    {selectedShipment.shipmentType === "return" ? "Return Pickup" : "Shipment"} {selectedShipment.internalReference}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      selectedShipment.shipmentType === "return"
                        ? "bg-purple-100 text-purple-800 border border-purple-200"
                        : "bg-sky-100 text-sky-800 border border-sky-200"
                    }`}
                  >
                    {selectedShipment.shipmentType === "return" ? "UAE Return Pickup" : "UAE Domestic Outbound"}
                  </span>
                  <StatusBadge status={selectedShipment.shipmentStatus} />
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      selectedShipment.environment === "production"
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                        : "bg-amber-100 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {selectedShipment.environment === "production" ? "Live Production" : "Sandbox Test"}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Order #{selectedShipment.orderNumber} • AWB: <strong>{selectedShipment.awbNumber || "Pending"}</strong> •
                  SkyNet Ref: <strong>{selectedShipment.skynetReference || "—"}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShipment(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 border-0 bg-transparent cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-10 text-center text-gray-400">Refreshing details...</div>
            ) : (
              <>
                {/* Cancellation Banner if Cancelled */}
                {selectedShipment.shipmentStatus === "Cancelled" && selectedShipment.cancellation && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs ${
                      selectedShipment.cancellation.carrierCancellationStatus === "manual_void_required"
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : "bg-gray-50 border-gray-200 text-gray-800"
                    }`}
                  >
                    <div className="font-bold">
                      Cancellation Status:{" "}
                      {selectedShipment.cancellation.carrierCancellationStatus === "cancelled_at_carrier"
                        ? "Cancelled at SkyNet"
                        : selectedShipment.cancellation.carrierCancellationStatus === "carrier_notified_email"
                          ? "SkyNet Operations Notified via Email"
                          : selectedShipment.cancellation.carrierCancellationStatus === "manual_void_required"
                            ? "Action Required — Void AWB in SkyNet GETOnline Portal"
                            : "Cancelled Before SkyNet AWB Booking"}
                    </div>
                    {selectedShipment.cancellation.reason && (
                      <div className="mt-1">Reason: {selectedShipment.cancellation.reason}</div>
                    )}
                    {selectedShipment.cancellation.carrierCancellationResponse && (
                      <div className="mt-1 text-[11px] opacity-90">
                        {selectedShipment.cancellation.carrierCancellationResponse}
                      </div>
                    )}
                  </div>
                )}

                {/* Error Alert if present */}
                {selectedShipment.lastError?.message && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                    <strong>Last Error ({selectedShipment.lastError.code}):</strong> {selectedShipment.lastError.message}
                  </div>
                )}

                {/* Action Toolbar */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={actionBusy || !selectedShipment.awbNumber}
                    onClick={() => handleDownloadLabel(selectedShipment)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-semibold border-0 cursor-pointer disabled:opacity-40"
                    title="Download NAASHYOL A5 Shipping Label (PDF)"
                  >
                    <Download size={13} /> {actionBusy === "label" ? "Generating PDF..." : "Download Label (PDF)"}
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy || !selectedShipment.awbNumber}
                    onClick={() => handlePrintThermalA5Label(selectedShipment)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f97316] text-white text-xs font-semibold border-0 cursor-pointer disabled:opacity-40"
                    title="Print A5 (148×210mm) Shipping Label on Thermal Printer"
                  >
                    <Printer size={13} /> Print A5 Thermal
                  </button>

                  {selectedShipment.label?.storageKey && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleDownloadSkyNetRawLabel(selectedShipment)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 text-xs font-semibold cursor-pointer disabled:opacity-40"
                      title="Download raw SkyNet PrintDoc courier label image"
                    >
                      <Download size={13} /> SkyNet Connote
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={actionBusy || !selectedShipment.awbNumber}
                    onClick={() => handleRefreshTracking(selectedShipment)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <RefreshCw size={13} /> Sync Tracking
                  </button>

                  {["pending", "failed"].includes(selectedShipment.bookingStatus) && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleRetryBooking(selectedShipment)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f97316] text-white text-xs font-semibold border-0 cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw size={13} /> {selectedShipment.bookingStatus === "pending" ? "Book Now" : "Retry Booking"}
                    </button>
                  )}

                  {selectedShipment.bookingStatus === "unknown" && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleReconcile(selectedShipment)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold border-0 cursor-pointer disabled:opacity-40"
                    >
                      <HelpCircle size={13} /> Reconcile Booking
                    </button>
                  )}

                  {selectedShipment.bookingStatus === "booked" &&
                    !["confirmed", "requested"].includes(selectedShipment.collection?.status) && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => setShowCollectionForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer"
                      >
                        <Calendar size={13} /> Book Collection
                      </button>
                    )}

                  {selectedShipment.bookingStatus !== "booked" && selectedShipment.bookingStatus !== "cancelled" && (
                    <button
                      type="button"
                      onClick={() => startEditCustoms(selectedShipment)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-orange-200 bg-orange-50 text-orange-700 text-xs font-semibold cursor-pointer"
                    >
                      Edit UAE Address / Parcels
                    </button>
                  )}

                  {!["Delivered", "Cancelled"].includes(selectedShipment.shipmentStatus) && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleCancelShipment(selectedShipment)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold cursor-pointer ml-auto"
                    >
                      <XCircle size={13} /> Cancel
                    </button>
                  )}
                </div>

                {/* Book Collection Form */}
                {showCollectionForm && (
                  <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 flex flex-wrap items-end gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-indigo-900 mb-1">Collection Date</label>
                      <input
                        type="date"
                        value={collectionDate}
                        onChange={(e) => setCollectionDate(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-indigo-900 mb-1">Time Window</label>
                      <input
                        value={collectionWindow}
                        onChange={(e) => setCollectionWindow(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={actionBusy === "collection"}
                      onClick={() => handleBookCollection(selectedShipment)}
                      className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold border-0 cursor-pointer"
                    >
                      Confirm Collection
                    </button>
                  </div>
                )}

                {/* Inline UAE Domestic Address & Parcel Editor */}
                {editingCustoms && customsDraft && (
                  <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-200 space-y-3 text-xs">
                    <div className="font-bold text-orange-900">Update UAE Domestic Delivery &amp; Parcel Details</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block font-semibold mb-1">Sender City (UAE)</label>
                        <input
                          value={customsDraft.senderCity}
                          onChange={(e) => setCustomsDraft((d) => ({ ...d, senderCity: e.target.value }))}
                          placeholder="Sharjah / Dubai"
                          className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Sender UAE Phone</label>
                        <input
                          value={customsDraft.senderPhone}
                          onChange={(e) => setCustomsDraft((d) => ({ ...d, senderPhone: e.target.value }))}
                          className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Receiver City (UAE)</label>
                        <input
                          value={customsDraft.receiverCity}
                          onChange={(e) => setCustomsDraft((d) => ({ ...d, receiverCity: e.target.value }))}
                          placeholder="Dubai / Abu Dhabi"
                          className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Receiver UAE Phone</label>
                        <input
                          value={customsDraft.receiverPhone}
                          onChange={(e) => setCustomsDraft((d) => ({ ...d, receiverPhone: e.target.value }))}
                          className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-4">
                        <label className="block font-semibold mb-1">SkyNet UAE Service Type (CCSTypeCode)</label>
                        <ServiceTypeSelect
                          value={customsDraft.serviceCode}
                          onChange={(val) => setCustomsDraft((d) => ({ ...d, serviceCode: val }))}
                          serviceTypes={settings?.serviceTypes}
                          className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg bg-white text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="font-semibold text-gray-700">Parcel Weight (kg) &amp; Optional Dimensions (cm)</div>
                      {customsDraft.packages.map((p, idx) => (
                        <div key={idx} className="grid grid-cols-4 gap-2 bg-white p-2 rounded-lg border border-orange-100">
                          <input
                            type="number"
                            step="0.01"
                            value={p.weightKg ?? ""}
                            onChange={(e) =>
                              setCustomsDraft((d) => ({
                                ...d,
                                packages: d.packages.map((x, i) => (i === idx ? { ...x, weightKg: Number(e.target.value) } : x)),
                              }))
                            }
                            placeholder="Weight kg"
                            className="px-2 py-1 border border-gray-200 rounded-lg"
                          />
                          <input
                            type="number"
                            value={p.lengthCm ?? ""}
                            onChange={(e) =>
                              setCustomsDraft((d) => ({
                                ...d,
                                packages: d.packages.map((x, i) => (i === idx ? { ...x, lengthCm: Number(e.target.value) } : x)),
                              }))
                            }
                            placeholder="Length cm"
                            className="px-2 py-1 border border-gray-200 rounded-lg"
                          />
                          <input
                            type="number"
                            value={p.widthCm ?? ""}
                            onChange={(e) =>
                              setCustomsDraft((d) => ({
                                ...d,
                                packages: d.packages.map((x, i) => (i === idx ? { ...x, widthCm: Number(e.target.value) } : x)),
                              }))
                            }
                            placeholder="Width cm"
                            className="px-2 py-1 border border-gray-200 rounded-lg"
                          />
                          <input
                            type="number"
                            value={p.heightCm ?? ""}
                            onChange={(e) =>
                              setCustomsDraft((d) => ({
                                ...d,
                                packages: d.packages.map((x, i) => (i === idx ? { ...x, heightCm: Number(e.target.value) } : x)),
                              }))
                            }
                            placeholder="Height cm"
                            className="px-2 py-1 border border-gray-200 rounded-lg"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCustoms(false)}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy === "customs"}
                        onClick={saveCustomsEdits}
                        className="px-4 py-1.5 rounded-lg bg-[#f97316] text-white font-semibold border-0 cursor-pointer"
                      >
                        Save &amp; Re-Validate
                      </button>
                    </div>
                  </div>
                )}

                {/* Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                    <div className="font-bold text-gray-800 uppercase text-[11px] mb-1.5">
                      {selectedShipment.shipmentType === "return" ? "Pickup From (Customer)" : "Sender (Warehouse)"}
                    </div>
                    <div className="font-semibold text-gray-900">
                      {selectedShipment.sender?.companyName || selectedShipment.sender?.contactName}
                    </div>
                    <div>{selectedShipment.sender?.addressLine1}</div>
                    <div>
                      {[selectedShipment.sender?.city, selectedShipment.sender?.state, "UAE"].filter(Boolean).join(", ")}
                    </div>
                    <div>Phone: {selectedShipment.sender?.phone || "—"}</div>
                  </div>

                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                    <div className="font-bold text-gray-800 uppercase text-[11px] mb-1.5">
                      {selectedShipment.shipmentType === "return" ? "Deliver To (NAASHYOL Warehouse)" : "Receiver (Customer)"}
                    </div>
                    <div className="font-semibold text-gray-900">
                      {selectedShipment.receiver?.companyName || selectedShipment.receiver?.contactName}
                    </div>
                    <div>{selectedShipment.receiver?.addressLine1}</div>
                    <div>
                      {[selectedShipment.receiver?.city, selectedShipment.receiver?.state, "UAE"].filter(Boolean).join(", ")}
                    </div>
                    <div>Phone: {selectedShipment.receiver?.phone || "—"}</div>
                  </div>

                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                    <div className="font-bold text-gray-800 uppercase text-[11px] mb-1.5">UAE Domestic Parcel Summary</div>
                    <div>
                      Service: <strong>{selectedShipment.serviceCode || "EDO"}</strong>
                      {selectedShipment.serviceName && selectedShipment.serviceName !== selectedShipment.serviceCode
                        ? ` — ${selectedShipment.serviceName}`
                        : ""}
                    </div>
                    <div>
                      Incoterms: <strong>{selectedShipment.customs?.incoterms}</strong> • Declared Value:{" "}
                      <strong>{selectedShipment.customs?.currency} {Number(selectedShipment.customs?.declaredValue || 0).toFixed(2)}</strong>
                    </div>
                    <div>
                      Weight: <strong>{Number(selectedShipment.totalWeightKg || 0).toFixed(2)} kg</strong> • Packages:{" "}
                      <strong>{selectedShipment.packageCount || 1}</strong>
                    </div>
                    {selectedShipment.order?.actualShippingCharge > 0 &&
                      (Number(selectedShipment.order?.shippingCustomerPercentage ?? 100) < 100 ||
                        Number(selectedShipment.order?.shippingSubsidyAmount || 0) > 0) && (
                        <div className="mt-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                          <strong>Shipping Cost Breakdown:</strong> Actual{" "}
                          <strong>AED {Number(selectedShipment.order.actualShippingCharge).toFixed(2)}</strong> • Customer Paid (
                          {Number(selectedShipment.order.shippingCustomerPercentage ?? 100)}%):{" "}
                          <strong>AED {Number(selectedShipment.order.shippingCharge || 0).toFixed(2)}</strong> • Store Subsidy:{" "}
                          <strong>
                            AED{" "}
                            {Number(
                              selectedShipment.order.shippingSubsidyAmount ??
                                Math.max(0, selectedShipment.order.actualShippingCharge - (selectedShipment.order.shippingCharge || 0))
                            ).toFixed(2)}
                          </strong>
                        </div>
                      )}
                    <div>Invoice #: {selectedShipment.customs?.commercialInvoiceNumber || "—"}</div>
                    {selectedShipment.collection?.referenceNumber && (
                      <div className="text-indigo-700 font-semibold">
                        Collection Ref: {selectedShipment.collection.referenceNumber} ({selectedShipment.collection.scheduledDate})
                      </div>
                    )}
                    {!selectedShipment.customs?.isValid && selectedShipment.customs?.missingFields?.length > 0 && (
                      <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                        <strong>Missing Fields:</strong> {selectedShipment.customs.missingFields.join("; ")}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tracking Timeline */}
                <div className="border border-gray-200 rounded-xl p-4 space-y-2">
                  <div className="font-bold text-xs text-gray-800 uppercase">SkyNet Tracking History</div>
                  {(selectedShipment.trackingHistory || []).length === 0 ? (
                    <p className="text-xs text-gray-400">No tracking events recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedShipment.trackingHistory.map((ev, i) => (
                        <div key={ev.eventKey || i} className="flex items-start justify-between gap-3 text-xs py-1.5 border-b border-gray-100 last:border-0">
                          <div>
                            <span className="font-bold text-gray-900">{ev.normalizedStatus}</span>
                            {ev.providerCode && <span className="ml-1.5 font-mono text-[10px] text-gray-400">[{ev.providerCode}]</span>}
                            <div className="text-gray-600">{ev.providerDescription}</div>
                            {ev.location && <div className="text-[11px] text-gray-400">{ev.location}</div>}
                          </div>
                          <div className="text-[11px] text-gray-500 whitespace-nowrap">
                            {ev.eventAt ? new Date(ev.eventAt).toLocaleString() : "—"}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Audit Log */}
                <div className="border border-gray-200 rounded-xl p-4 space-y-2">
                  <div className="font-bold text-xs text-gray-800 uppercase">Audit Trail</div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {(selectedShipment.auditLog || []).slice().reverse().map((a, i) => (
                      <div key={i} className="flex items-center justify-between text-[11px] text-gray-600 py-1 border-b border-gray-50">
                        <span>
                          <strong className="text-gray-900">{a.action}</strong> — {a.reason} ({a.actorName})
                        </span>
                        <span className="text-gray-400 whitespace-nowrap ml-2">
                          {a.timestamp ? new Date(a.timestamp).toLocaleString() : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

