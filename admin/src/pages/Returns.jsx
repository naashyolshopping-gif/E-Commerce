import { useState, useEffect } from "react";
import { toast } from "sonner";
import { returnsAPI, shippingAPI } from "../services/api";
import { downloadCSV } from "../utils/exportCSV";

const statusColors = {
  Pending: { bg: "#FFF7ED", text: "#D97706", border: "#FED7AA" },
  Approved: { bg: "#EFF6FF", text: "#2563EB", border: "#BFDBFE" },
  Rejected: { bg: "#FEF2F2", text: "#DC2626", border: "#FECACA" },
  Refunded: { bg: "#F0FDF4", text: "#16A34A", border: "#BBF7D0" },
};

const deliveryColors = {
  "Pickup Pending": { bg: "#FFF7ED", text: "#D97706" },
  "In Transit": { bg: "#EFF6FF", text: "#2563EB" },
  Delivered: { bg: "#F0FDF4", text: "#16A34A" },
  "N/A": { bg: "#F3F4F6", text: "#6B7280" },
  "Delivered to Warehouse": { bg: "#F0FDF4", text: "#16A34A" },
};

const StatusBadge = ({ status }) => {
  const c = statusColors[status] || { bg: "#F3F4F6", text: "#6B7280", border: "#E5E7EB" };
  return (
    <span style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: 20, padding: "2px 10px", fontSize: 12, fontWeight: 600 }}>
      {status === "Pending" ? "Pending Review" : status}
    </span>
  );
};

const DeliveryBadge = ({ status }) => {
  const c = deliveryColors[status] || { bg: "#F3F4F6", text: "#6B7280" };
  return (
    <span style={{ background: c.bg, color: c.text, borderRadius: 20, padding: "2px 10px", fontSize: 12, fontWeight: 600 }}>
      {status}
    </span>
  );
};

const Icons = {
  Clock: () => <svg width="22" height="22" fill="none" stroke="#D97706" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  CheckCircle: () => <svg width="22" height="22" fill="none" stroke="#2563EB" strokeWidth="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
  XCircle: () => <svg width="22" height="22" fill="none" stroke="#DC2626" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
  RefreshCw: () => <svg width="22" height="22" fill="none" stroke="#16A34A" strokeWidth="2" viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>,
  Dollar: () => <svg width="22" height="22" fill="none" stroke="#D97706" strokeWidth="2" viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>,
  Eye: () => <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,
  Check: () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>,
  X: () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  DollarCircle: () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><path d="M15 10H9.5a1.5 1.5 0 0 0 0 3h5a1.5 1.5 0 0 1 0 3H9"/></svg>,
  Truck: () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13" rx="1"/><path d="M16 8h4l3 4v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>,
  Search: () => <svg width="16" height="16" fill="none" stroke="#9CA3AF" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
  ChevronDown: () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>,
  Download: () => <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
  Close: () => <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Refresh: ({ spinning }) => (
    <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" className={spinning ? "animate-spin" : ""}>
      <polyline points="23 4 23 10 17 10"/>
      <polyline points="1 20 1 14 7 14"/>
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
    </svg>
  ),
};

export default function ReturnsRefunds() {
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [modal, setModal] = useState(null);
  const [approveNote, setApproveNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundMethod, setRefundMethod] = useState("");
  const [deliveryStatus, setDeliveryStatus] = useState("");
  const [trackingNum, setTrackingNum] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [bookingPickupId, setBookingPickupId] = useState("");

  const fetchReturnRequests = async () => {
    setLoading(true);
    try {
      const res = await returnsAPI.getAll();
      const data = res || [];
      if (Array.isArray(data)) {
        const mapped = data.map((r) => {
          const capStatus = r.status ? r.status.charAt(0).toUpperCase() + r.status.slice(1) : "Pending";
          const firstItem = r.items?.[0];
          const productTitle = firstItem?.productId?.title || firstItem?.title || r.product || "Returned Item";
          const proofImages = Array.isArray(r.images) && r.images.length > 0
            ? r.images
            : (r.productImage ? [r.productImage] : (firstItem?.productId?.images || []));
          const productImage = proofImages[0] || r.productImage || firstItem?.productId?.images?.[0] || firstItem?.image || "/placeholder.jpg";

          return {
            id: `RET-${(r._id || "").slice(-5).toUpperCase()}`,
            _id: r._id,
            orderId: r.orderId?.orderNumber || `ORD-${(r.orderId?._id || r.orderId || "").slice(-6).toUpperCase()}`,
            rawOrderId: r.orderId?._id || r.orderId,
            customer: r.userId?.name || "Customer",
            email: r.userId?.email || "N/A",
            phone: r.userId?.phone || "",
            product: productTitle,
            image: productImage,
            images: proofImages,
            dispute: r.dispute || null,
            quantity: firstItem?.quantity || 1,
            date: new Date(r.createdAt || Date.now()).toLocaleDateString(),
            reason: r.reason || firstItem?.reason || "Item return / refund request",
            orderAmount: r.refundAmount || 0,
            refundAmount: r.refundAmount || 0,
            refundMethod: r.refundMethod || "Original Payment Method",
            status: capStatus,
            tag: r.tag || (r.isForce ? "Force Return / Refund" : (r.type === "Exchange" ? "Exchange" : "")),
            isForce: Boolean(r.isForce || r.tag?.includes("Force")),
            type: r.type || (r.isForce ? "Force Return / Refund" : "Return"),
            deliveryStatus: r.deliveryStatus || "Pickup Pending",
            tracking: r.shipment?.awbNumber || r.tracking || "",
            shipmentId: r.shipment?._id || null,
            shipmentAwb: r.shipment?.awbNumber || "",
            shipmentStatus: r.shipment?.shipmentStatus || r.shipmentStatus || "",
            shipmentBookingStatus: r.shipment?.bookingStatus || "",
            shipmentServiceCode: r.shipment?.serviceCode || "",
            adminNotes: r.adminNotes || "",
          };
        });
        setReturns(mapped);
      }
    } catch (err) {
      console.error("Returns fetch error:", err);
      toast.error("Failed to load return requests from database");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturnRequests();

    const handleLiveReturnUpdate = () => {
      fetchReturnRequests();
    };

    window.addEventListener("admin_return_updated", handleLiveReturnUpdate);
    const interval = setInterval(fetchReturnRequests, 20000);

    return () => {
      window.removeEventListener("admin_return_updated", handleLiveReturnUpdate);
      clearInterval(interval);
    };
  }, []);

  const stats = {
    Pending: returns.filter((r) => r.status === "Pending").length,
    Approved: returns.filter((r) => r.status === "Approved").length,
    Rejected: returns.filter((r) => r.status === "Rejected").length,
    Refunded: returns.filter((r) => r.status === "Refunded").length,
    total: returns.filter((r) => r.status === "Refunded").reduce((s, r) => s + (r.refundAmount || 0), 0),
  };

  const filtered = returns.filter((r) => {
    const term = search.toLowerCase();
    const matchSearch =
      !search ||
      r.product.toLowerCase().includes(term) ||
      r.orderId.toLowerCase().includes(term) ||
      r.id.toLowerCase().includes(term) ||
      r.customer.toLowerCase().includes(term) ||
      r.email.toLowerCase().includes(term) ||
      r.tracking.toLowerCase().includes(term) ||
      r.reason.toLowerCase().includes(term);
    const matchStatus = statusFilter === "All Status" || r.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const exportReturns = () => {
    downloadCSV(
      `returns-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Return ID", "Order ID", "Customer", "Email", "Product", "Quantity", "Refund Amount", "Refund Method", "Status", "Delivery Status", "Tracking", "Date"],
      filtered.map((item) => [
        item.id,
        item.orderId,
        item.customer,
        item.email,
        item.product,
        item.quantity,
        item.refundAmount,
        item.refundMethod,
        item.status,
        item.deliveryStatus,
        item.tracking,
        item.date,
      ])
    );
  };

  const openModal = (type, ret) => {
    setModal({ type, ret });
    if (type === "refund") {
      setRefundAmount(String(ret.refundAmount || 0));
      setRefundMethod(ret.refundMethod || "Original Payment Method");
    }
    if (type === "delivery") {
      setDeliveryStatus(ret.deliveryStatus === "N/A" ? "Pickup Pending" : ret.deliveryStatus);
      setTrackingNum(ret.tracking || "");
    }
    if (type === "approve") {
      // Do not prefill an old rejection note when approving a rejected/disputed return
      setApproveNote(ret.status === "Approved" ? (ret.adminNotes || "") : "");
    }
    if (type === "reject") {
      setRejectReason("");
    }
  };

  const closeModal = () => setModal(null);

  const doApprove = async () => {
    setActionLoading(true);
    try {
      if (modal.ret._id) {
        await returnsAPI.updateStatus(modal.ret._id, {
          status: "approved",
          adminNotes: approveNote || "Return approved for warehouse inspection.",
        });
      }
      setReturns((prev) =>
        prev.map((r) =>
          r.id === modal.ret.id
            ? { ...r, status: "Approved", adminNotes: approveNote || "Return approved for warehouse inspection." }
            : r
        )
      );
      toast.success("Return approved successfully");
      closeModal();
      fetchReturnRequests();
    } catch (err) {
      toast.error("Failed to approve return: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const doReject = async () => {
    if (!rejectReason.trim()) return;
    setActionLoading(true);
    try {
      if (modal.ret._id) {
        await returnsAPI.updateStatus(modal.ret._id, {
          status: "rejected",
          adminNotes: rejectReason,
        });
      }
      setReturns((prev) =>
        prev.map((r) => (r.id === modal.ret.id ? { ...r, status: "Rejected", adminNotes: rejectReason } : r))
      );
      toast.success("Return rejected");
      closeModal();
      fetchReturnRequests();
    } catch (err) {
      toast.error("Failed to reject return: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const doRefund = async () => {
    if (!refundMethod) return;
    setActionLoading(true);
    try {
      const amt = parseFloat(refundAmount) || 0;
      if (modal.ret._id) {
        await returnsAPI.updateStatus(modal.ret._id, {
          status: "refunded",
          refundAmount: amt,
          refundMethod,
          adminNotes: `Refund of AED ${amt.toFixed(2)} processed via ${refundMethod}`,
        });
      }
      setReturns((prev) =>
        prev.map((r) =>
          r.id === modal.ret.id
            ? {
                ...r,
                status: "Refunded",
                refundAmount: amt,
                refundMethod,
                adminNotes: `Refund of AED ${amt.toFixed(2)} processed via ${refundMethod}`,
              }
            : r
        )
      );
      toast.success(`Refund of AED ${amt.toFixed(2)} processed successfully`);
      closeModal();
      fetchReturnRequests();
    } catch (err) {
      toast.error("Failed to process refund: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleBookSkyNetPickup = async (ret) => {
    if (!ret?._id) return;
    setBookingPickupId(ret._id);
    try {
      const res = await shippingAPI.createFromReturn(ret._id, { executeNow: true });
      const awb = res?.shipment?.awbNumber;
      toast.success(
        awb
          ? `SkyNet UAE return pickup booked! AWB: ${awb}`
          : `SkyNet return pickup initialized (${res?.shipment?.internalReference || "queued"})`
      );
      await fetchReturnRequests();
    } catch (err) {
      toast.error(err?.message || "Failed to book SkyNet return pickup");
      await fetchReturnRequests();
    } finally {
      setBookingPickupId("");
    }
  };

  const doDelivery = async () => {
    setActionLoading(true);
    try {
      if (modal.ret._id) {
        await returnsAPI.updateStatus(modal.ret._id, {
          deliveryStatus,
          tracking: trackingNum,
        });
      }
      setReturns((prev) =>
        prev.map((r) =>
          r.id === modal.ret.id ? { ...r, deliveryStatus, tracking: trackingNum || "" } : r
        )
      );
      toast.success("Delivery status and tracking updated successfully");
      closeModal();
      fetchReturnRequests();
    } catch (err) {
      toast.error("Failed to update delivery info: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const styles = {
    page: { minHeight: "100vh", background: "#F8F9FA", fontFamily: "'Geist', 'DM Sans', sans-serif", padding: "0" },
    container: { maxWidth: 1100, margin: "0 auto", padding: "32px 20px" },
    header: { marginBottom: 28, display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 },
    title: { fontSize: 28, fontWeight: 700, color: "#111827", margin: 0 },
    subtitle: { fontSize: 14, color: "#6B7280", marginTop: 4 },
    refreshBtn: { display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, color: "#374151", background: "#fff", cursor: "pointer", fontWeight: 500 },
    statsGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginBottom: 24 },
    statCard: { background: "#fff", borderRadius: 12, padding: "18px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", border: "1px solid #E5E7EB", display: "flex", alignItems: "center", justifyContent: "space-between" },
    statLabel: { fontSize: 13, color: "#6B7280", marginBottom: 4 },
    statValue: { fontSize: 26, fontWeight: 700, color: "#111827" },
    statIcon: { width: 44, height: 44, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" },
    card: { background: "#fff", borderRadius: 14, boxShadow: "0 1px 4px rgba(0,0,0,0.06)", border: "1px solid #E5E7EB", overflow: "hidden" },
    cardHeader: { padding: "20px 24px 0", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 },
    cardTitle: { fontSize: 18, fontWeight: 700, color: "#111827" },
    searchRow: { padding: "16px 24px", display: "flex", gap: 12, flexWrap: "wrap" },
    searchWrap: { flex: 1, minWidth: 200, position: "relative" },
    searchInput: { width: "100%", padding: "9px 12px 9px 38px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 14, color: "#374151", outline: "none", background: "#F9FAFB", boxSizing: "border-box" },
    searchIcon: { position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" },
    filterWrap: { position: "relative" },
    filterBtn: { display: "flex", alignItems: "center", gap: 6, padding: "9px 14px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 14, color: "#374151", background: "#fff", cursor: "pointer", whiteSpace: "nowrap" },
    dropdown: { position: "absolute", top: "calc(100% + 4px)", right: 0, background: "#fff", border: "1px solid #E5E7EB", borderRadius: 10, boxShadow: "0 4px 16px rgba(0,0,0,0.10)", zIndex: 100, minWidth: 150, overflow: "hidden" },
    dropItem: (active) => ({ padding: "10px 16px", fontSize: 14, cursor: "pointer", background: active ? "#FFF7ED" : "#fff", color: active ? "#D97706" : "#374151", display: "flex", alignItems: "center", justifyContent: "space-between" }),
    exportBtn: { display: "flex", alignItems: "center", gap: 6, padding: "9px 14px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 14, color: "#374151", background: "#fff", cursor: "pointer" },
    returnItem: { padding: "18px 24px", borderTop: "1px solid #F3F4F6", display: "flex", alignItems: "flex-start", gap: 16 },
    productImg: { width: 70, height: 70, borderRadius: 10, objectFit: "cover", border: "1px solid #E5E7EB", flexShrink: 0, background: "#F3F4F6" },
    returnInfo: { flex: 1, minWidth: 0 },
    productName: { fontSize: 15, fontWeight: 600, color: "#111827", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
    meta: { display: "flex", alignItems: "center", gap: 16, marginTop: 4, flexWrap: "wrap" },
    metaItem: { fontSize: 12, color: "#6B7280", display: "flex", alignItems: "center", gap: 4 },
    reason: { fontSize: 13, color: "#374151", marginTop: 6 },
    amountRow: { display: "flex", alignItems: "center", gap: 10, marginTop: 8, flexWrap: "wrap" },
    amount: { fontSize: 13, fontWeight: 600, color: "#111827" },
    actions: { display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 },
    btn: (variant) => {
      const v = {
        view: { bg: "#fff", color: "#374151", border: "1px solid #E5E7EB" },
        approve: { bg: "#16A34A", color: "#fff", border: "none" },
        reject: { bg: "#fff", color: "#DC2626", border: "1px solid #FECACA" },
        refund: { bg: "#F97316", color: "#fff", border: "none" },
        skynet: { bg: "#4F46E5", color: "#fff", border: "none" },
        delivery: { bg: "#fff", color: "#374151", border: "1px solid #E5E7EB" },
        deliveryDisabled: { bg: "#F9FAFB", color: "#9CA3AF", border: "1px solid #E5E7EB" },
      }[variant] || { bg: "#fff", color: "#374151", border: "1px solid #E5E7EB" };
      return { display: "flex", alignItems: "center", gap: 5, padding: "7px 14px", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: variant === "deliveryDisabled" ? "not-allowed" : "pointer", background: v.bg, color: v.color, border: v.border, whiteSpace: "nowrap", opacity: variant === "deliveryDisabled" ? 0.6 : 1 };
    },
    overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 },
    modalBox: { background: "#fff", borderRadius: 16, width: "100%", maxWidth: 520, boxShadow: "0 8px 40px rgba(0,0,0,0.15)", maxHeight: "90vh", overflowY: "auto" },
    modalHeader: { padding: "24px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-start" },
    modalTitle: { fontSize: 22, fontWeight: 700, color: "#111827" },
    modalSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 3 },
    modalBody: { padding: "20px 24px" },
    modalFooter: { padding: "0 24px 24px", display: "flex", justifyContent: "flex-end", gap: 10 },
    label: { fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6, display: "block" },
    input: { width: "100%", padding: "10px 12px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 14, color: "#111827", outline: "none", boxSizing: "border-box", background: "#F9FAFB" },
    textarea: { width: "100%", padding: "10px 12px", border: "1.5px solid #F97316", borderRadius: 8, fontSize: 14, color: "#111827", outline: "none", boxSizing: "border-box", resize: "vertical", minHeight: 90, background: "#fff", fontFamily: "inherit" },
    select: { width: "100%", padding: "10px 12px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 14, color: "#111827", outline: "none", background: "#F9FAFB", cursor: "pointer", appearance: "none" },
    idBox: { background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 8, padding: "10px 14px", marginBottom: 18 },
    idLabel: { fontSize: 12, color: "#6B7280" },
    idValue: { fontSize: 16, fontWeight: 700, color: "#111827" },
    detailRow: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 14 },
    detailLabel: { fontSize: 12, color: "#6B7280", marginBottom: 2 },
    detailValue: { fontSize: 14, fontWeight: 500, color: "#111827" },
    btnCancel: { padding: "9px 20px", borderRadius: 8, border: "1px solid #E5E7EB", background: "#fff", color: "#374151", fontSize: 14, fontWeight: 500, cursor: "pointer" },
    btnPrimary: (color) => ({ padding: "9px 20px", borderRadius: 8, border: "none", background: color, color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }),
    btnPrimaryDisabled: { padding: "9px 20px", borderRadius: 8, border: "none", background: "#FED7AA", color: "#fff", fontSize: 14, fontWeight: 600, cursor: "not-allowed", display: "flex", alignItems: "center", gap: 6 },
    closeBtn: { background: "none", border: "none", cursor: "pointer", color: "#9CA3AF", padding: 4 },
    divider: { height: 1, background: "#F3F4F6", margin: "16px 0" },
    metaSvg: { width: 13, height: 13 },
  };

  const CalIcon = () => <svg style={styles.metaSvg} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
  const UserIcon = () => <svg style={styles.metaSvg} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
  const OrderIcon = () => <svg style={styles.metaSvg} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>;
  const TruckIcon = () => <svg style={styles.metaSvg} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13" rx="1"/><path d="M16 8h4l3 4v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>;

  const renderDetailModal = (ret) => (
    <div style={styles.overlay} onClick={closeModal}>
      <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <div>
            <div style={styles.modalTitle}>Return Request Details</div>
            <div style={styles.modalSubtitle}>Complete information about this return request</div>
          </div>
          <button style={styles.closeBtn} onClick={closeModal}><Icons.Close /></button>
        </div>
        <div style={styles.modalBody}>
          <div style={{ display: "flex", gap: 14, marginBottom: 20, flexWrap: "wrap" }}>
            <img src={ret.image} alt={ret.product} style={{ width: 90, height: 90, borderRadius: 10, objectFit: "cover", border: "1px solid #E5E7EB", background: "#F3F4F6" }} onError={e => { e.target.style.background = "#E5E7EB"; }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginBottom: 8 }}>{ret.product}</div>
              <div style={styles.detailRow}>
                <div><div style={styles.detailLabel}>Order ID:</div><div style={styles.detailValue}>{ret.orderId}</div></div>
                <div><div style={styles.detailLabel}>Request ID:</div><div style={styles.detailValue}>{ret.id}</div></div>
                <div><div style={styles.detailLabel}>Quantity:</div><div style={styles.detailValue}>{ret.quantity}</div></div>
                <div><div style={styles.detailLabel}>Request Date:</div><div style={styles.detailValue}>{ret.date}</div></div>
              </div>
            </div>
          </div>
          <div style={styles.detailRow}>
            <div><div style={styles.detailLabel}>Customer Name</div><div style={{ ...styles.detailValue, fontWeight: 600 }}>{ret.customer}</div></div>
            <div><div style={styles.detailLabel}>Customer Email</div><div style={{ ...styles.detailValue, fontSize: 13 }}>{ret.email}</div></div>
          </div>
          <div style={styles.divider} />
          <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Return Reason</div>
          <div style={{ background: "#F9FAFB", borderRadius: 8, padding: "10px 14px", fontSize: 14, color: "#374151", marginBottom: 16 }}>{ret.reason}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div><div style={styles.detailLabel}>Order Amount</div><div style={{ fontSize: 18, fontWeight: 700 }}>AED {ret.orderAmount.toFixed(2)}</div></div>
            <div><div style={styles.detailLabel}>Refund Amount</div><div style={{ fontSize: 18, fontWeight: 700, color: "#F97316" }}>AED {ret.refundAmount.toFixed(2)}</div></div>
            <div><div style={styles.detailLabel}>Status</div><StatusBadge status={ret.status} /></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div><div style={styles.detailLabel}>Delivery Status</div><DeliveryBadge status={ret.deliveryStatus} /></div>
            <div><div style={styles.detailLabel}>Tracking Number</div><div style={styles.detailValue}>{ret.tracking || "Not assigned"}</div></div>
          </div>

          {/* Customer Uploaded Proof Images */}
          {Array.isArray(ret.images) && ret.images.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 6 }}>
                Customer Proof Images ({ret.images.length})
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {ret.images.map((imgUrl, idx) => (
                  <a key={idx} href={imgUrl} target="_blank" rel="noreferrer" title="Click to enlarge">
                    <img
                      src={imgUrl}
                      alt={`Proof ${idx + 1}`}
                      style={{ width: 85, height: 85, borderRadius: 10, objectFit: "cover", border: "1.5px solid #E5E7EB", background: "#f9fafb", cursor: "zoom-in" }}
                      onError={e => { e.target.style.display = "none"; }}
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Customer Dispute / Appeal details */}
          {ret.dispute?.isDisputed && (
            <div style={{ background: "#FEF3C7", border: "1px solid #FDE68A", borderRadius: 12, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#92400E", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
                <span>⚠️ Customer Return Dispute / Appeal</span>
                <span style={{ fontSize: 11, background: "#D97706", color: "#fff", padding: "2px 8px", borderRadius: 999, textTransform: "capitalize" }}>
                  {ret.dispute.status || "Pending Review"}
                </span>
              </div>
              <div style={{ fontSize: 13, color: "#78350F", marginBottom: 4 }}>
                <b>Dispute Reason:</b> {ret.dispute.reason}
              </div>
              {ret.dispute.details && (
                <div style={{ fontSize: 13, color: "#78350F", marginBottom: 8 }}>
                  <b>Details:</b> {ret.dispute.details}
                </div>
              )}
              {Array.isArray(ret.dispute.images) && ret.dispute.images.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#92400E", marginBottom: 6 }}>Dispute Proof Photos:</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {ret.dispute.images.map((dimg, di) => (
                      <a key={di} href={dimg} target="_blank" rel="noreferrer">
                        <img src={dimg} alt="" style={{ width: 75, height: 75, borderRadius: 8, objectFit: "cover", border: "1.5px solid #F59E0B" }} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {ret.adminNotes && (
            <>
              <div style={styles.divider} />
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Admin Rejection / Note Reason</div>
              <div style={{ fontSize: 13, color: "#DC2626", background: "#FEF2F2", padding: "8px 12px", borderRadius: 8, border: "1px solid #FECACA" }}>
                {ret.adminNotes}
              </div>
            </>
          )}
        </div>
        <div style={styles.modalFooter}>
          <button style={styles.btnCancel} onClick={closeModal}>Close</button>
        </div>
      </div>
    </div>
  );

  const renderApproveModal = (ret) => (
    <div style={styles.overlay} onClick={closeModal}>
      <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <div>
            <div style={styles.modalTitle}>Approve Return Request</div>
            <div style={styles.modalSubtitle}>Confirm approval of this return request</div>
          </div>
          <button style={styles.closeBtn} onClick={closeModal}><Icons.Close /></button>
        </div>
        <div style={styles.modalBody}>
          <div style={styles.idBox}><div style={styles.idLabel}>Return ID</div><div style={styles.idValue}>{ret.id}</div></div>
          <div style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 8, padding: "10px 12px", fontSize: 12, color: "#1E40AF", marginBottom: 14 }}>
            Verifying and approving this return request will automatically schedule a SkyNet UAE return pickup (EDOR) from the customer to the Sharjah warehouse.
          </div>
          <label style={styles.label}>Admin Verification Notes (Optional)</label>
          <textarea style={styles.textarea} placeholder="Add any verification notes about this approval..." value={approveNote} onChange={e => setApproveNote(e.target.value)} />
        </div>
        <div style={styles.modalFooter}>
          <button style={styles.btnCancel} onClick={closeModal} disabled={actionLoading}>Cancel</button>
          <button style={styles.btnPrimary("#16A34A")} onClick={doApprove} disabled={actionLoading}>
            <Icons.Check /> {actionLoading ? "Approving..." : "Verify & Approve Return"}
          </button>
        </div>
      </div>
    </div>
  );

  const DEFAULT_REJECTION_REASONS = [
    "Return policy period expired (beyond 14 days)",
    "Product used, tags removed, or missing original box",
    "Physical damage not covered by return policy",
    "Missing accessories or promotional items",
    "Serial number / SKU mismatch with purchase record",
    "Insufficient or invalid proof photos",
  ];

  const renderRejectModal = (ret) => (
    <div style={styles.overlay} onClick={closeModal}>
      <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <div>
            <div style={styles.modalTitle}>Reject Return Request</div>
            <div style={styles.modalSubtitle}>Provide a reason for rejecting this return</div>
          </div>
          <button style={styles.closeBtn} onClick={closeModal}><Icons.Close /></button>
        </div>
        <div style={styles.modalBody}>
          <div style={styles.idBox}><div style={styles.idLabel}>Return ID</div><div style={styles.idValue}>{ret.id}</div></div>

          <label style={styles.label}>Select Default Reason or Custom Reason *</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
            {DEFAULT_REJECTION_REASONS.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setRejectReason(r)}
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  borderRadius: 8,
                  fontSize: 13,
                  cursor: "pointer",
                  border: rejectReason === r ? "1.5px solid #DC2626" : "1px solid #E5E7EB",
                  background: rejectReason === r ? "#FEF2F2" : "#fff",
                  color: rejectReason === r ? "#DC2626" : "#374151",
                  fontWeight: rejectReason === r ? 600 : 400,
                  transition: "all 0.15s ease",
                }}
              >
                {rejectReason === r ? "✓ " : ""}{r}
              </button>
            ))}
          </div>

          <label style={styles.label}>Custom Rejection / Dispute Reason</label>
          <textarea
            style={{ ...styles.textarea, border: "1.5px solid #FECACA" }}
            placeholder="Type custom rejection explanation here..."
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
          />
        </div>
        <div style={styles.modalFooter}>
          <button style={styles.btnCancel} onClick={closeModal} disabled={actionLoading}>Cancel</button>
          <button style={rejectReason.trim() && !actionLoading ? styles.btnPrimary("#DC2626") : styles.btnPrimaryDisabled} onClick={doReject} disabled={!rejectReason.trim() || actionLoading}>
            <Icons.X /> {actionLoading ? "Rejecting..." : "Reject Return"}
          </button>
        </div>
      </div>
    </div>
  );

  const renderRefundModal = (ret) => (
    <div style={styles.overlay} onClick={closeModal}>
      <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <div>
            <div style={styles.modalTitle}>Process Refund</div>
            <div style={styles.modalSubtitle}>Process refund for this return request</div>
          </div>
          <button style={styles.closeBtn} onClick={closeModal}><Icons.Close /></button>
        </div>
        <div style={styles.modalBody}>
          <div style={styles.idBox}><div style={styles.idLabel}>Return ID</div><div style={styles.idValue}>{ret.id}</div></div>
          <label style={styles.label}>Refund Amount (AED) *</label>
          <input type="number" step="0.01" style={{ ...styles.input, marginBottom: 14, border: "1.5px solid #F97316", background: "#FFF7ED", fontWeight: 600, color: "#D97706" }} value={refundAmount} onChange={e => setRefundAmount(e.target.value)} />
          <label style={styles.label}>Refund Method *</label>
          <div style={{ position: "relative" }}>
            <select style={{ ...styles.select, paddingRight: 36 }} value={refundMethod} onChange={e => setRefundMethod(e.target.value)}>
              <option value="Original Payment Method">Original Payment Method</option>
              <option value="Store Credit">Store Credit</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
            <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}><Icons.ChevronDown /></span>
          </div>
        </div>
        <div style={styles.modalFooter}>
          <button style={styles.btnCancel} onClick={closeModal} disabled={actionLoading}>Cancel</button>
          <button style={refundMethod && !actionLoading ? styles.btnPrimary("#F97316") : styles.btnPrimaryDisabled} onClick={doRefund} disabled={!refundMethod || actionLoading}>
            <Icons.DollarCircle /> {actionLoading ? "Processing..." : "Process Refund"}
          </button>
        </div>
      </div>
    </div>
  );

  const renderDeliveryModal = (ret) => (
    <div style={styles.overlay} onClick={closeModal}>
      <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <div>
            <div style={styles.modalTitle}>Update Delivery Status</div>
            <div style={styles.modalSubtitle}>Update return product delivery information in the database</div>
          </div>
          <button style={styles.closeBtn} onClick={closeModal}><Icons.Close /></button>
        </div>
        <div style={styles.modalBody}>
          <div style={styles.idBox}><div style={styles.idLabel}>Return ID</div><div style={styles.idValue}>{ret.id}</div></div>
          <label style={styles.label}>Delivery Status *</label>
          <div style={{ position: "relative", marginBottom: 14 }}>
            <select style={{ ...styles.select, paddingRight: 36 }} value={deliveryStatus} onChange={e => setDeliveryStatus(e.target.value)}>
              <option value="Pickup Pending">Pickup Pending</option>
              <option value="In Transit">In Transit</option>
              <option value="Delivered to Warehouse">Delivered to Warehouse</option>
              <option value="Delivered">Delivered</option>
            </select>
            <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}><Icons.ChevronDown /></span>
          </div>
          <label style={styles.label}>Tracking Number</label>
          <input style={styles.input} placeholder="Enter tracking number (e.g. TRK-RET-89211)" value={trackingNum} onChange={e => setTrackingNum(e.target.value)} />
        </div>
        <div style={styles.modalFooter}>
          <button style={styles.btnCancel} onClick={closeModal} disabled={actionLoading}>Cancel</button>
          <button style={styles.btnPrimary("#F97316")} onClick={doDelivery} disabled={actionLoading}>
            <Icons.Truck /> {actionLoading ? "Saving..." : "Update Status"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Returns & Refunds</h1>
            <p style={styles.subtitle}>Manage product returns and refund requests from live database records</p>
          </div>
          <button style={styles.refreshBtn} onClick={fetchReturnRequests} disabled={loading}>
            <Icons.Refresh spinning={loading} />
            <span>Refresh</span>
          </button>
        </div>

        <div style={styles.statsGrid}>
          {[
            { label: "Pending", value: stats.Pending, icon: <Icons.Clock />, iconBg: "#FFF7ED" },
            { label: "Approved", value: stats.Approved, icon: <Icons.CheckCircle />, iconBg: "#EFF6FF" },
            { label: "Rejected", value: stats.Rejected, icon: <Icons.XCircle />, iconBg: "#FEF2F2" },
            { label: "Refunded", value: stats.Refunded, icon: <Icons.RefreshCw />, iconBg: "#F0FDF4" },
            { label: "Total Refunded", value: `AED ${stats.total.toFixed(2)}`, icon: <Icons.Dollar />, iconBg: "#FFF7ED" },
          ].map((s) => (
            <div key={s.label} style={styles.statCard}>
              <div>
                <div style={styles.statLabel}>{s.label}</div>
                <div style={styles.statValue}>{s.value}</div>
              </div>
              <div style={{ ...styles.statIcon, background: s.iconBg }}>{s.icon}</div>
            </div>
          ))}
        </div>

        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <div style={styles.cardTitle}>Return Requests ({filtered.length})</div>
          </div>
          <div style={styles.searchRow}>
            <div style={styles.searchWrap}>
              <span style={styles.searchIcon}><Icons.Search /></span>
              <input
                style={styles.searchInput}
                placeholder="Search by ID, order, customer, email, tracking..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div style={styles.filterWrap}>
              <button style={styles.filterBtn} onClick={() => setShowStatusDropdown((v) => !v)}>
                {statusFilter} <Icons.ChevronDown />
              </button>
              {showStatusDropdown && (
                <div className="admin-dropdown-scroll" style={{ ...styles.dropdown, maxHeight: 240, overflowY: "auto" }}>
                  {["All Status", "Pending", "Approved", "Rejected", "Refunded"].map((s) => (
                    <div
                      key={s}
                      style={styles.dropItem(statusFilter === s)}
                      onClick={() => {
                        setStatusFilter(s);
                        setShowStatusDropdown(false);
                      }}
                    >
                      {s}
                      {statusFilter === s && (
                        <svg width="14" height="14" fill="none" stroke="#D97706" strokeWidth="2.5" viewBox="0 0 24 24">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button style={styles.exportBtn} onClick={exportReturns}>
              <Icons.Download /> Export
            </button>
          </div>

          {loading ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "#6B7280", fontSize: 14 }}>
              <div style={{ display: "inline-block", width: 24, height: 24, border: "2px solid #F97316", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
              <div style={{ marginTop: 10 }}>Loading return requests from database...</div>
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "#6B7280", fontSize: 14 }}>
              No return requests found in database matching your criteria
            </div>
          ) : (
            filtered.map((ret) => (
              <div key={ret.id} style={styles.returnItem}>
                <img
                  src={ret.image}
                  alt={ret.product}
                  style={styles.productImg}
                  onError={(e) => {
                    e.target.style.background = "#E5E7EB";
                    e.target.src = "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800";
                  }}
                />
                <div style={styles.returnInfo}>
                  <div style={styles.productName}>
                    {ret.product}
                    <StatusBadge status={ret.status} />
                    {ret.tag && (
                      <span style={{ fontSize: 11, background: "#fee2e2", color: "#b91c1c", padding: "2px 8px", borderRadius: 4, fontWeight: 700, marginLeft: 6, display: "inline-flex", alignItems: "center" }}>
                        {ret.tag}
                      </span>
                    )}
                  </div>
                  <div style={styles.meta}>
                    <span style={styles.metaItem}><OrderIcon /> {ret.orderId}</span>
                    <span style={styles.metaItem}><UserIcon /> {ret.customer} ({ret.email})</span>
                    <span style={styles.metaItem}><CalIcon /> {ret.date}</span>
                  </div>
                  <div style={styles.reason}><b>Reason:</b> {ret.reason}</div>
                  <div style={styles.amountRow}>
                    <span style={styles.amount}>Refund Amount: <b>AED {ret.refundAmount.toFixed(2)}</b></span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <TruckIcon />
                      <DeliveryBadge status={ret.deliveryStatus} />
                    </span>
                    {ret.shipmentAwb ? (
                      <span style={{ fontSize: 12, background: "#EEF2FF", color: "#4338CA", padding: "2px 8px", borderRadius: 6, fontWeight: 600, fontFamily: "monospace" }}>
                        SkyNet AWB: {ret.shipmentAwb} ({ret.shipmentStatus || "Booked"})
                      </span>
                    ) : ret.shipmentStatus ? (
                      <span style={{ fontSize: 12, background: "#FFF7ED", color: "#C2410C", padding: "2px 8px", borderRadius: 6, fontWeight: 600 }}>
                        SkyNet: {ret.shipmentStatus}
                      </span>
                    ) : ret.tracking ? (
                      <span style={{ fontSize: 12, color: "#6B7280" }}>Tracking: {ret.tracking}</span>
                    ) : null}
                  </div>
                </div>
                <div style={styles.actions}>
                  <button style={styles.btn("view")} onClick={() => openModal("view", ret)}><Icons.Eye /> View</button>
                  {ret.status === "Pending" && (
                    <>
                      <button style={styles.btn("approve")} onClick={() => openModal("approve", ret)}><Icons.Check /> Verify &amp; Approve</button>
                      <button style={styles.btn("reject")} onClick={() => openModal("reject", ret)}><Icons.X /> Reject</button>
                    </>
                  )}
                  {ret.status === "Approved" && (
                    <>
                      {!ret.shipmentAwb && (
                        <button
                          style={styles.btn("skynet")}
                          disabled={bookingPickupId === ret._id}
                          onClick={() => handleBookSkyNetPickup(ret)}
                        >
                          <Icons.Truck /> {bookingPickupId === ret._id ? "Booking..." : "Book Pickup"}
                        </button>
                      )}
                      <button style={styles.btn("refund")} onClick={() => openModal("refund", ret)}><Icons.DollarCircle /> Refund</button>
                      <button style={styles.btn("delivery")} onClick={() => openModal("delivery", ret)}><Icons.Truck /> Delivery</button>
                    </>
                  )}
                  {ret.status === "Refunded" && (
                    <button style={styles.btn("delivery")} onClick={() => openModal("delivery", ret)}><Icons.Truck /> Delivery</button>
                  )}
                  {ret.status === "Rejected" && (
                    <button style={styles.btn("deliveryDisabled")} disabled><Icons.Truck /> Delivery</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {modal?.type === "view" && renderDetailModal(modal.ret)}
      {modal?.type === "approve" && renderApproveModal(modal.ret)}
      {modal?.type === "reject" && renderRejectModal(modal.ret)}
      {modal?.type === "refund" && renderRefundModal(modal.ret)}
      {modal?.type === "delivery" && renderDeliveryModal(modal.ret)}
    </div>
  );
}