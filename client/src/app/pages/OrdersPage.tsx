"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Package,
  Eye,
  Truck,
  RotateCcw,
  Download,
  Printer,
  MapPin,
  Calendar,
  CreditCard,
  ChevronRight,
  Box,
  XCircle,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Tag,
  Gift,
  Search,
  X,
} from "lucide-react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Separator } from "../components/ui/separator";
import { ReturnRefundModal } from "../components/ReturnRefundModal";
import { OrderPlacedModal } from "../components/OrderPlacedModal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import { useAuth } from "../contexts/AuthContext";
import { ordersApi, paymentsApi } from "../../services/api";
import { StripePaymentModal } from "../components/StripePaymentModal";
import { useRealtimeCustomerOrders } from "../contexts/SocketContext";

interface OrdersPageProps {
  hideHero?: boolean;
}

export function OrdersPage({ hideHero = false }: OrdersPageProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "paid" | "pending" | "delivered" | "cancelled">("all");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [orderPlacedModalOpen, setOrderPlacedModalOpen] = useState(false);
  const [demoOrderData, setDemoOrderData] = useState<any>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [orderToCancel, setOrderToCancel] = useState<any>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("Changed my mind");

  // Thermal & Tax Invoice Modal state per Issue 8
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [orderForInvoice, setOrderForInvoice] = useState<any>(null);

  const handleOpenInvoiceModal = (order: any) => {
    setOrderForInvoice(order);
    setInvoiceModalOpen(true);
  };

  const escapeHtml = (value: unknown) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const handlePrintThermalReceipt = () => {
    if (typeof window === "undefined" || typeof document === "undefined" || !orderForInvoice) return;

    try {
      // Remove any leftover print iframe from previous print calls
      const existingFrame = document.getElementById("nashyol-invoice-print-frame");
      if (existingFrame && existingFrame.parentNode) {
        existingFrame.parentNode.removeChild(existingFrame);
      }

      const itemsHtml = (orderForInvoice.items || [])
        .map(
          (it: any) => `
      <div style="display:flex;justify-content:space-between;align-items:baseline;padding:3.5px 0;font-size:11px;">
        <span style="flex:1;padding-right:12px;word-break:break-word;">${escapeHtml(it.name || "Product")}</span>
        <span style="width:45px;text-align:center;">x${escapeHtml(it.quantity ?? 1)}</span>
        <span style="width:85px;text-align:right;font-weight:700;">AED ${(Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2)}</span>
      </div>`
        )
        .join("");

      const shippingRow =
        Number(orderForInvoice.shippingCharge) > 0
          ? `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11px;">
        <span>Shipping:</span>
        <span>AED ${Number(orderForInvoice.shippingCharge).toFixed(2)}</span>
      </div>`
          : "";

      const codRow =
        Number(orderForInvoice.codCharge) > 0
          ? `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11px;">
        <span>COD Fee:</span>
        <span>AED ${Number(orderForInvoice.codCharge).toFixed(2)}</span>
      </div>`
          : "";

      const taxRow =
        Number(orderForInvoice.taxAmount) > 0
          ? `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11px;">
        <span>VAT / Tax${orderForInvoice.taxRate ? ` (${orderForInvoice.taxRate}%)` : ""}:</span>
        <span>AED ${Number(orderForInvoice.taxAmount).toFixed(2)}</span>
      </div>`
          : "";

      const discountRow =
        Number(orderForInvoice.couponDiscount) > 0
          ? `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11px;color:#15803d;">
        <span>Coupon Discount${orderForInvoice.couponCode ? ` (${escapeHtml(orderForInvoice.couponCode)})` : ""}:</span>
        <span>-AED ${Number(orderForInvoice.couponDiscount).toFixed(2)}</span>
      </div>`
          : "";

      const prodRefRow =
        Number(orderForInvoice.productReferralDiscount) > 0
          ? `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11px;color:#15803d;">
        <span>Product Referral Discount:</span>
        <span>-AED ${Number(orderForInvoice.productReferralDiscount).toFixed(2)}</span>
      </div>`
          : "";

      const pointsRow =
        Number(orderForInvoice.referralDiscount) > 0
          ? `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11px;color:#15803d;">
        <span>Points:</span>
        <span>-AED ${Number(orderForInvoice.referralDiscount).toFixed(2)}</span>
      </div>`
          : "";

      const safeOrderNum = escapeHtml(orderForInvoice.orderNumber || orderForInvoice.id || "");
      const safeDate = escapeHtml(orderForInvoice.date || new Date().toLocaleDateString());
      const safePayment = escapeHtml(
        `${orderForInvoice.paymentMethod || "COD"} (${orderForInvoice.paymentStatus || "Pending"})`
      );
      const safeCustomer = escapeHtml(orderForInvoice.shippingAddress?.name || "Customer");

      const invoiceHtml = `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Invoice - ${safeOrderNum}</title>
          <style>
            @page { size: A5 portrait; margin: 8mm 6mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: 'Courier New', Courier, monospace;
              background: #ffffff;
              color: #000000;
              padding: 10px;
              display: flex;
              justify-content: center;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .invoice-wrapper {
              width: 100%;
              max-width: 132mm;
              margin: 0 auto;
              background: #ffffff;
              padding: 18px 20px;
              border: 1px solid #d1d5db;
              border-radius: 12px;
              font-size: 11px;
              line-height: 1.45;
            }
            .dashed-line {
              border: none;
              border-top: 1px dashed #6b7280;
              margin: 8px 0;
            }
            @media print {
              body { padding: 0; margin: 0; }
              .invoice-wrapper { border: none; padding: 6px 8px; max-width: 100%; border-radius: 0; }
            }
          </style>
        </head>
        <body>
          <div class="invoice-wrapper">
            <div style="text-align:center;padding-bottom:6px;">
              <h2 style="font-size:15px;font-weight:800;letter-spacing:2px;text-transform:uppercase;margin-bottom:3px;">GLOBAL PREMIUM</h2>
              <p style="font-size:11px;color:#4b5563;">Nashyol E-Commerce LLC</p>
              <p style="font-size:11px;color:#4b5563;">Dubai, United Arab Emirates</p>
              <p style="font-size:10px;color:#6b7280;margin-top:1px;">TRN / VAT: 100482910300003</p>
            </div>
            <hr class="dashed-line" />
            <div style="font-size:11px;">
              <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
                <span>Order:</span>
                <span style="font-weight:700;">${safeOrderNum}</span>
              </div>
              <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
                <span>Date:</span>
                <span>${safeDate}</span>
              </div>
              <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
                <span>Payment:</span>
                <span style="text-transform:uppercase;">${safePayment}</span>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span>Customer:</span>
                <span style="font-weight:600;">${safeCustomer}</span>
              </div>
            </div>
            <hr class="dashed-line" />
            <div>
              <div style="display:flex;justify-content:space-between;font-weight:700;border-bottom:1px solid #e5e7eb;padding-bottom:4px;margin-bottom:5px;font-size:11px;">
                <span style="flex:1;">Item</span>
                <span style="width:45px;text-align:center;">Qty</span>
                <span style="width:85px;text-align:right;">Total</span>
              </div>
              ${itemsHtml}
            </div>
            <hr class="dashed-line" />
            <div style="font-size:11px;">
              <div style="display:flex;justify-content:space-between;padding:2px 0;">
                <span>Subtotal:</span>
                <span>AED ${Number(orderForInvoice.productAmount ?? orderForInvoice.total ?? 0).toFixed(2)}</span>
              </div>
              ${discountRow}
              ${prodRefRow}
              ${pointsRow}
              ${shippingRow}
              ${codRow}
              ${taxRow}
              <div style="display:flex;justify-content:space-between;font-weight:800;font-size:13px;padding-top:6px;border-top:1px solid #e5e7eb;margin-top:4px;">
                <span>GRAND TOTAL:</span>
                <span>AED ${Number(orderForInvoice.total || 0).toFixed(2)}</span>
              </div>
            </div>
            <hr class="dashed-line" />
            <div style="text-align:center;padding-top:8px;">
              <div style="font-family:monospace;letter-spacing:3px;font-size:16px;font-weight:700;margin-bottom:5px;">*${safeOrderNum}*</div>
              <p style="font-size:10px;color:#4b5563;margin-bottom:2px;">Thank you for shopping with Nashyol!</p>
              <p style="font-size:9px;color:#9ca3af;">Retain this receipt for any return/warranty claims.</p>
            </div>
          </div>
        </body>
      </html>`;

      // Use a hidden self-cleaning iframe so we never open an about:blank popup or freeze the parent tab
      const iframe = document.createElement("iframe");
      iframe.id = "nashyol-invoice-print-frame";
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.opacity = "0";
      iframe.style.pointerEvents = "none";
      document.body.appendChild(iframe);

      const frameWin = iframe.contentWindow;
      const frameDoc = frameWin?.document;
      if (!frameWin || !frameDoc) {
        iframe.remove();
        toast.error("Unable to open print preview. Please use Tax Invoice (PDF) instead.");
        return;
      }

      const cleanup = () => {
        try {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        } catch {
          /* ignore */
        }
      };

      frameDoc.open();
      frameDoc.write(invoiceHtml);
      frameDoc.close();

      let printed = false;
      const triggerPrint = () => {
        if (printed) return;
        printed = true;
        try {
          frameWin.onafterprint = cleanup;
          frameWin.focus();
          frameWin.print();
        } catch (err) {
          console.error("Invoice iframe print error:", err);
          toast.error("Unable to print directly. You can download the Tax Invoice (PDF).");
        } finally {
          // Safety cleanup in case browser doesn't fire afterprint
          setTimeout(cleanup, 60000);
        }
      };

      setTimeout(triggerPrint, 120);
    } catch (err) {
      console.error("Print receipt error:", err);
      toast.error("Failed to prepare invoice for printing. Try downloading the PDF instead.");
    }
  };

  // Stripe Modal state for Pay Later
  const [stripeModalOpen, setStripeModalOpen] = useState(false);
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  const [stripeOrderId, setStripeOrderId] = useState<string | null>(null);

  const handlePayNow = async (orderId: string) => {
    try {
      const intentData = await paymentsApi.createIntent(orderId);
      setStripeClientSecret(intentData.clientSecret);
      setStripeOrderId(orderId);
      setStripeModalOpen(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to initialize payment");
    }
  };

  const formatStatus = (status: string) => {
    if (!status) return "Processing";
    return status.replace(/(^|_)(\w)/g, (_, separator, character) => `${separator ? " " : ""}${character.toUpperCase()}`);
  };

  const fetchOrders = useCallback(() => {
    if (!user) return;
    setOrdersLoading(true);
    ordersApi.myOrders()
      .then((data) => setOrders(data.map((order: any) => {
        const shortSuffix = (order._id || "").toString().slice(-6).toUpperCase();
        const ordNumber = order.orderNumber || `ORD-${shortSuffix}`;
        const invNumber = order.invoiceNumber || `INV-${shortSuffix}`;

        const retStatus = (order.returnStatus && order.returnStatus !== "none") ? order.returnStatus : null;
        let displayStatus = formatStatus(order.orderStatus);
        if (order.isForceReturn) {
          displayStatus = order.forceReturnType?.toLowerCase().includes("exchange")
            ? "Force Exchange (Admin)"
            : (order.forceReturnType?.toLowerCase().includes("refund")
              ? "Force Refund (Admin)"
              : "Force Return (Admin)");
        } else if (retStatus === "pending") displayStatus = "Return Requested";
        else if (retStatus === "approved") displayStatus = "Return Approved";
        else if (retStatus === "refunded") displayStatus = "Refunded";
        else if (retStatus === "rejected") displayStatus = "Return Rejected";

        return {
          id: `#${shortSuffix}`,
          orderNumber: ordNumber,
          invoiceNumber: invNumber,
          rawId: order._id,
          date: new Date(order.createdAt).toLocaleDateString(),
          dateTime: order.createdAt,
          status: displayStatus,
          orderStatus: order.orderStatus,
          cancelledBy: order.cancelledBy || (order.orderStatus === "cancelled" ? "user" : "admin"),
          cancellationReason: order.cancellationReason || order.rejectionReason || order.returnRejectionReason || "",
          returnStatus: retStatus,
          isForceReturn: Boolean(order.isForceReturn),
          forceReturnType: order.forceReturnType || "Force Return",
          forceReturnReason: order.forceReturnReason || "",
          forceReturnAdminNotes: order.forceReturnAdminNotes || "",
          forceReturnDate: order.forceReturnDate || null,
          forceReturnInitiatedBy: order.forceReturnInitiatedBy || "Administrator",
          returnId: order.returnId,
          refundAmount: order.refundAmount,
          refundMethod: order.refundMethod,
          returnDeliveryStatus: order.returnDeliveryStatus,
          returnTracking: order.returnTracking,
          paymentStatus: order.paymentStatus,
          couponCode: order.couponCode || "",
          couponDiscount:
            order.couponDiscount !== undefined
              ? Number(order.couponDiscount) || 0
              : (order.couponCode ? Number(order.discountAmount) || 0 : 0),
          productReferralDiscount:
            order.productReferralDiscount !== undefined
              ? Number(order.productReferralDiscount) || 0
              : (!order.couponCode ? Number(order.discountAmount) || 0 : 0),
          discountAmount: Number(order.discountAmount) || 0,
          referralDiscount: Number(order.referralDiscount) || 0,
          pointsUsed: Number(order.pointsUsed) || 0,
          pointsRefunded: Boolean(order.pointsRefunded),
          shippingCharge: Number(order.shippingCharge) || 0,
          taxRate: Number(order.taxRate) || 0,
          taxAmount: Number(order.taxAmount) || 0,
          deliveryDate: order.deliveredAt ? new Date(order.deliveredAt).toLocaleDateString() : "Pending",
          total: order.totalAmount || 0,
          productAmount: (order.items || []).reduce((sum: number, item: any) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0),
          codCharge: order.codFee !== undefined ? Number(order.codFee) || 0 : (order.paymentMethod === "cod" ? Number(order.deliveryCharge) || 0 : 0),
          items: (order.items || []).map((item: any) => ({
            id: item.productId,
            name: item.title?.replace(/ \([^)]*\)$/, "") || "Product",
            quantity: item.quantity,
            price: item.price,
            image: item.image || null,
            attributes: item.attributes || [],
          })),
          shippingAddress: {
            name: order.address?.fullName || "",
            address: order.address?.street || "",
            city: order.address?.city || "",
            state: order.address?.state || "",
            zip: order.address?.pincode || "",
          },
          paymentMethod: order.paymentMethod || "Not specified",
          trackingNumber: order.trackingNumber || null,
        };
      })))
      .catch((error) => toast.error(error instanceof Error ? error.message : "Unable to load your orders"))
      .finally(() => setOrdersLoading(false));
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirect=/orders");
      setOrdersLoading(false);
      return;
    }
    fetchOrders();
  }, [authLoading, user, router, fetchOrders]);

  useRealtimeCustomerOrders({
    onCreated: (newOrder) => {
      const id = `client_ord_new_${newOrder.orderNumber || newOrder._id}`;
      toast.success(`Order #${newOrder.orderNumber || ""} placed!`, { id });
      fetchOrders();
    },
    onStatusChanged: (updated) => {
      const id = `client_ord_stat_${updated.orderNumber || updated._id}_${updated.orderStatus}`;
      toast.info(`Order #${updated.orderNumber || ""} is now ${updated.orderStatus}`, { id });
      fetchOrders();
    },
    onCancelled: (cancelled) => {
      const id = `client_ord_canc_${cancelled.orderNumber || cancelled._id}`;
      toast.error(`Order #${cancelled.orderNumber || ""} was cancelled.`, { id });
      fetchOrders();
    },
    onRefundUpdated: () => {
      fetchOrders();
    },
  });

  useEffect(() => {
    if (selectedOrder) {
      const updatedOrder = orders.find((o) => o.id === selectedOrder.id);
      if (updatedOrder) {
        setSelectedOrder(updatedOrder);
      }
    }
  }, [orders]);

  if (authLoading || (!user && ordersLoading)) {
    return <div className="min-h-screen flex items-center justify-center">Loading orders...</div>;
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Force Return (Admin)":
      case "Force Refund (Admin)":
      case "Force Exchange (Admin)":
        return "bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 font-semibold";
      case "Delivered":
        return "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800";
      case "In Transit":
        return "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800";
      case "Processing":
        return "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800";
      case "Cancelled":
        return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800";
      case "Return Requested":
        return "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800";
      case "Return Approved":
        return "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800";
      case "Refunded":
        return "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800";
      case "Return Rejected":
        return "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800";
      default:
        return "bg-muted text-muted-foreground dark:text-muted-foreground border-gray-200 dark:border-gray-700";
    }
  };

  const getPaymentStatusBadge = (paymentStatus: string, paymentMethod: string) => {
    const statusLower = (paymentStatus || "pending").toLowerCase();
    if (statusLower === "paid") {
      return {
        label: "Paid",
        class: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
      };
    }
    if (statusLower === "failed") {
      return {
        label: "Payment Failed",
        class: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800",
      };
    }
    if (statusLower === "refunded") {
      return {
        label: "Refunded",
        class: "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800",
      };
    }
    const isCod = (paymentMethod || "").toLowerCase() === "cod";
    return {
      label: isCod ? "Pending (COD)" : "Unpaid",
      class: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800",
    };
  };

  const getReturnBadge = (returnStatus: string) => {
    switch (returnStatus) {
      case "pending":
        return { label: "Return Pending", class: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200" };
      case "approved":
        return { label: "Return Approved", class: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200" };
      case "refunded":
        return { label: "Refunded", class: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200" };
      case "rejected":
        return { label: "Return Rejected", class: "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200" };
      default:
        return { label: returnStatus || "N/A", class: "bg-muted text-muted-foreground border-gray-200" };
    }
  };

  const canOrderPayNow = (ord: any) => {
    if (!ord) return false;
    const pStatus = String(ord.paymentStatus || "").toLowerCase();
    const isPaid =
      pStatus === "paid" ||
      pStatus === "completed" ||
      pStatus === "refunded" ||
      pStatus === "success";
    if (isPaid) return false;

    // Never show Pay Now if already paid or non-pending
    if (pStatus && !["pending", "unpaid", "failed"].includes(pStatus)) {
      return false;
    }

    const oStatus = String(ord.orderStatus || ord.status || "").toLowerCase();
    if (
      oStatus.includes("cancel") ||
      oStatus.includes("refund") ||
      oStatus.includes("return") ||
      oStatus.includes("delivered")
    ) {
      return false;
    }

    const retStatus = String(ord.returnStatus || "").toLowerCase();
    if (
      retStatus &&
      retStatus !== "none" &&
      (retStatus.includes("refund") ||
        retStatus.includes("return") ||
        retStatus.includes("approved") ||
        retStatus.includes("pending"))
    ) {
      return false;
    }

    return true;
  };

  // Provision for cancelling order within 1 day (24h) per Issue 25
  const isWithinOneDay = (createdAt: string | Date) => {
    if (!createdAt) return false;
    const createdTime = new Date(createdAt).getTime();
    const now = Date.now();
    return now - createdTime <= 24 * 60 * 60 * 1000;
  };

  const canCancelOrder = (ord: any) => {
    if (!ord || ord.isForceReturn) return false;
    const oStatus = (ord.orderStatus || ord.status || "").toLowerCase();
    const validStatus = ["pending", "processing", "placed", "confirmed"].includes(oStatus);
    const withinOneDay = isWithinOneDay(ord.dateTime || ord.createdAt);
    return validStatus && withinOneDay;
  };

  const handleViewDetails = (order: any) => {
    setSelectedOrder(order);
    setDetailsModalOpen(true);
  };

  const handleTrackOrder = (orderNumber: string) => {
    router.push(`/track-order?order=${encodeURIComponent(orderNumber)}`);
  };

  const handleReturnRequest = (order: any) => {
    setSelectedOrder(order);
    setReturnModalOpen(true);
  };

  const handleDownloadInvoice = (order: any) => {
    if (!order) return;
    try {
      // Exact A5 Format (148mm x 210mm) matching client UI receipt preview
      const pdf = new jsPDF({ unit: "mm", format: "a5", orientation: "portrait" });
      const pageWidth = 148;
      const pageHeight = 210;
      const margin = 12;
      const contentWidth = pageWidth - margin * 2;
      let y = 14;

      // Card border / container (like the client UI preview card)
      pdf.setDrawColor(209, 213, 219);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(margin - 2, 8, contentWidth + 4, pageHeight - 16, 3, 3);

      // Header
      pdf.setFont("courier", "bold");
      pdf.setFontSize(14);
      pdf.setTextColor(0, 0, 0);
      pdf.text("GLOBAL PREMIUM", pageWidth / 2, y, { align: "center" });
      y += 5;

      pdf.setFont("courier", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(75, 85, 99);
      pdf.text("Nashyol E-Commerce LLC", pageWidth / 2, y, { align: "center" });
      y += 4;
      pdf.text("Dubai, United Arab Emirates", pageWidth / 2, y, { align: "center" });
      y += 3.8;
      pdf.setFontSize(8);
      pdf.setTextColor(107, 114, 128);
      pdf.text("TRN / VAT: 100482910300003", pageWidth / 2, y, { align: "center" });
      y += 5;

      const drawDashedLine = (currY: number) => {
        pdf.setDrawColor(156, 163, 175);
        if (typeof (pdf as any).setLineDashPattern === "function") {
          (pdf as any).setLineDashPattern([1.5, 1.5], 0);
          pdf.line(margin, currY, pageWidth - margin, currY);
          (pdf as any).setLineDashPattern([], 0);
        } else {
          pdf.line(margin, currY, pageWidth - margin, currY);
        }
      };

      const ensureSpace = (needed: number) => {
        if (y + needed > pageHeight - 16) {
          pdf.addPage();
          pdf.setDrawColor(209, 213, 219);
          pdf.setLineWidth(0.3);
          pdf.roundedRect(margin - 2, 8, contentWidth + 4, pageHeight - 16, 3, 3);
          y = 16;
        }
      };

      drawDashedLine(y);
      y += 5;

      // Order Metadata
      const orderNumStr = String(order.orderNumber || order.id || "ORDER");
      pdf.setFont("courier", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(0, 0, 0);

      pdf.text("Order:", margin, y);
      pdf.setFont("courier", "bold");
      pdf.text(orderNumStr, pageWidth - margin, y, { align: "right" });
      pdf.setFont("courier", "normal");
      y += 4.5;

      pdf.text("Date:", margin, y);
      pdf.text(String(order.date || new Date().toLocaleDateString()), pageWidth - margin, y, { align: "right" });
      y += 4.5;

      pdf.text("Payment:", margin, y);
      const payMode = `${String(order.paymentMethod || "COD").toUpperCase()} (${String(order.paymentStatus || "PENDING").toUpperCase()})`;
      pdf.text(payMode, pageWidth - margin, y, { align: "right" });
      y += 4.5;

      const custName = String(order.shippingAddress?.name || order.user?.name || "Customer").toUpperCase();
      pdf.text("Customer:", margin, y);
      pdf.text(custName.slice(0, 26), pageWidth - margin, y, { align: "right" });
      y += 5.5;

      drawDashedLine(y);
      y += 5;

      // Items Table Header
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8.5);
      pdf.text("Item", margin, y);
      pdf.text("Qty", pageWidth - margin - 32, y, { align: "center" });
      pdf.text("Total", pageWidth - margin, y, { align: "right" });
      y += 2.5;

      pdf.setDrawColor(229, 231, 235);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 4.5;

      // Items Rows
      pdf.setFont("courier", "normal");
      pdf.setFontSize(8);
      (order.items || []).forEach((it: any) => {
        ensureSpace(8);
        const itName = String(it.name || "Product");
        const itQty = `x${Number(it.quantity || 1)}`;
        const itTotal = `AED ${(Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2)}`;

        const lines = pdf.splitTextToSize(itName, contentWidth - 45);
        pdf.text(String(lines[0] || itName), margin, y);
        pdf.text(itQty, pageWidth - margin - 32, y, { align: "center" });
        pdf.setFont("courier", "bold");
        pdf.text(itTotal, pageWidth - margin, y, { align: "right" });
        pdf.setFont("courier", "normal");
        y += 4.5;
      });

      ensureSpace(45);
      y += 2;
      drawDashedLine(y);
      y += 5;

      // Financial Totals
      const subtotalVal = Number(order.productAmount ?? order.total ?? 0).toFixed(2);
      pdf.text("Subtotal:", margin, y);
      pdf.text(`AED ${subtotalVal}`, pageWidth - margin, y, { align: "right" });
      y += 4.2;

      if (Number(order.shippingCharge) > 0) {
        pdf.text("Shipping:", margin, y);
        pdf.text(`AED ${Number(order.shippingCharge).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
        y += 4.2;
      }

      if (Number(order.codCharge) > 0) {
        pdf.text("COD Fee:", margin, y);
        pdf.text(`AED ${Number(order.codCharge).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
        y += 4.2;
      }

      if (Number(order.couponDiscount) > 0) {
        pdf.setTextColor(21, 128, 61);
        pdf.text(`Coupon Discount${order.couponCode ? ` (${order.couponCode})` : ""}:`, margin, y);
        pdf.text(`-AED ${Number(order.couponDiscount).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
        pdf.setTextColor(0, 0, 0);
        y += 4.2;
      }

      if (Number(order.productReferralDiscount) > 0) {
        pdf.setTextColor(21, 128, 61);
        pdf.text("Product Referral Discount:", margin, y);
        pdf.text(`-AED ${Number(order.productReferralDiscount).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
        pdf.setTextColor(0, 0, 0);
        y += 4.2;
      }

      if (Number(order.referralDiscount) > 0) {
        pdf.setTextColor(21, 128, 61);
        pdf.text("Points:", margin, y);
        pdf.text(`-AED ${Number(order.referralDiscount).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
        pdf.setTextColor(0, 0, 0);
        y += 4.2;
      }

      if (Number(order.taxAmount) > 0) {
        pdf.text(`VAT / Tax${order.taxRate ? ` (${order.taxRate}%)` : ""}:`, margin, y);
        pdf.text(`AED ${Number(order.taxAmount).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
        y += 4.2;
      }

      y += 1.5;
      pdf.setDrawColor(229, 231, 235);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 5;

      // Grand Total
      pdf.setFont("courier", "bold");
      pdf.setFontSize(10);
      pdf.text("GRAND TOTAL:", margin, y);
      pdf.text(`AED ${Number(order.total || 0).toFixed(2)}`, pageWidth - margin, y, { align: "right" });
      y += 5.5;

      drawDashedLine(y);
      y += 7;

      // Footer
      pdf.setFont("courier", "bold");
      pdf.setFontSize(14);
      pdf.text(`*${orderNumStr}*`, pageWidth / 2, y, { align: "center" });
      y += 5;

      pdf.setFont("courier", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(107, 114, 128);
      pdf.text("Thank you for shopping with Nashyol!", pageWidth / 2, y, { align: "center" });
      y += 3.8;
      pdf.setFontSize(7.5);
      pdf.setTextColor(156, 163, 175);
      pdf.text("Retain this receipt for any return/warranty claims.", pageWidth / 2, y, { align: "center" });

      const invCode = order.invoiceNumber || `INV-${orderNumStr.replace("ORD-", "")}`;
      pdf.save(`invoice-${String(invCode).replace(/[^a-z0-9_-]/gi, "-")}.pdf`);
      toast.success("A5 Tax Invoice downloaded", { description: `${invCode} (${orderNumStr})` });
    } catch (err) {
      console.error("Tax Invoice PDF generation error:", err);
      toast.error("Failed to generate Tax Invoice PDF. Please try again.");
    }
  };

  const handleOrderPlaced = (order: any) => {
    const demoData = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      productAmount: order.productAmount,
      codCharge: order.codCharge,
      paymentMethod: order.paymentMethod,
      estimatedDelivery: order.deliveryDate,
      shippingAddress: order.shippingAddress,
      items: order.items.map((item: any) => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        attributes: item.attributes || [],
      })),
    };
    setDemoOrderData(demoData);
    setOrderPlacedModalOpen(true);
  };

  const handleCancelOrder = (order: any) => {
    setOrderToCancel(order);
    setCancelReason("Changed my mind");
    setCancelModalOpen(true);
  };

  const confirmCancelOrder = async () => {
    if (!orderToCancel) return;
    const targetId = orderToCancel.rawId || orderToCancel._id || orderToCancel.orderNumber || orderToCancel.id;
    setCancelling(true);
    try {
      const res: any = await ordersApi.cancel(targetId, cancelReason);
      const refunded = Number(res?.refundedPoints) || 0;
      if (refunded > 0) {
        toast.success("Order cancelled successfully", {
          description: `${refunded} referral points have been returned to your account.`,
        });
      } else {
        toast.success("Order cancelled successfully");
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderToCancel.id || o.rawId === targetId || o.orderNumber === orderToCancel.orderNumber
            ? { ...o, status: "Cancelled", orderStatus: "cancelled", pointsRefunded: refunded > 0 || o.pointsRefunded }
            : o
        )
      );
      fetchOrders();
      setCancelModalOpen(false);
      setOrderToCancel(null);
    } catch (err: any) {
      toast.error("Failed to cancel order: " + (err.message || "Error"));
    } finally {
      setCancelling(false);
    }
  };

  const handleOrderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleClearOrderSearch = () => {
    setSearchInput("");
    setAppliedSearch("");
  };

  const activeSearchTerm = (appliedSearch || searchInput).trim().toLowerCase();

  const matchesOrderTab = (o: any) => {
    const rawPayment = (o.paymentStatus || "").toLowerCase();
    const rawOrder = (o.orderStatus || "").toLowerCase();
    if (activeTab === "paid") return rawPayment === "paid";
    if (activeTab === "pending") return rawPayment !== "paid" && rawOrder !== "cancelled";
    if (activeTab === "delivered") return rawOrder === "delivered";
    if (activeTab === "cancelled") return rawOrder === "cancelled";
    return true;
  };

  const matchesOrderSearch = (o: any) => {
    if (!activeSearchTerm) return true;
    const itemNames = (o.items || []).map((it: any) => String(it.name || "")).join(" ");
    const haystack = [
      o.orderNumber,
      o.id,
      o.invoiceNumber,
      o.trackingNumber,
      o.status,
      o.orderStatus,
      o.paymentStatus,
      o.paymentMethod,
      o.date,
      itemNames,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(activeSearchTerm);
  };

  const filteredOrders = orders.filter((o) => matchesOrderTab(o) && matchesOrderSearch(o));

  return (
    <div className={hideHero ? "w-full space-y-6" : "min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 dark:bg-transparent dark:from-transparent dark:via-transparent dark:to-transparent pb-36 md:pb-12"}>
      {/* Hero Header */}
      {!hideHero && (
        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 dark:from-orange-600 dark:to-orange-800"></div>
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMzLjMxNCAwIDYgMi42ODYgNiA2cy0yLjY4NiA2LTYgNi02LTIuNjg2LTYtNiAyLjY4Ni02IDYtNnptLTEyIDEyYzMuMzE0IDAgNiAyLjY4NiA2IDZzLTIuNjg2IDYtNiA2LTYtMi42ODYtNi02IDIuNjg2LTYgNi02eiIgZmlsbD0iI2ZmZiIgZmlsbC1vcGFjaXR5PSIuMDUiLz48L2c+PC9zdmc+')] opacity-30"></div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
            <div className="flex items-center gap-4">
              <div className="p-4 bg-white/20 backdrop-blur-sm rounded-2xl">
                <Package className="size-8 md:size-10 text-white" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-white drop-shadow-lg">
                  My Orders
                </h1>
                <p className="text-white/90 text-sm md:text-base mt-1">
                  Track and manage your orders
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={hideHero ? "w-full" : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"}>
        {/* Search Bar & Search Button + Status Filter Tabs */}
        {orders.length > 0 && (
          <div className="space-y-4 mb-6">
            <form
              onSubmit={handleOrderSearchSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (!e.target.value.trim()) setAppliedSearch("");
                  }}
                  placeholder="Search orders by Order ID, product name, status, or tracking #..."
                  aria-label="Search orders"
                  className="w-full h-11 pl-10 pr-9 rounded-xl bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] shadow-xs"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearOrderSearch}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                className="h-11 px-5 rounded-xl bg-[var(--primary-color)] hover:bg-orange-600 text-white font-semibold text-sm flex items-center justify-center gap-2 shrink-0 shadow-sm"
              >
                <Search className="size-4" />
                <span>Search</span>
              </Button>
            </form>

            <div className="overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              <div className="flex items-center gap-2 min-w-max">
                {[
                  { id: "all", label: "All Orders", count: orders.length },
                  { id: "paid", label: "Paid", count: orders.filter(o => (o.paymentStatus || "").toLowerCase() === "paid").length },
                  { id: "pending", label: "Unpaid / COD", count: orders.filter(o => (o.paymentStatus || "").toLowerCase() !== "paid" && (o.orderStatus || "").toLowerCase() !== "cancelled").length },
                  { id: "delivered", label: "Delivered", count: orders.filter(o => (o.orderStatus || "").toLowerCase() === "delivered").length },
                  { id: "cancelled", label: "Cancelled", count: orders.filter(o => (o.orderStatus || "").toLowerCase() === "cancelled").length },
                ].map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        isActive
                          ? "bg-[var(--primary-color)] text-white shadow-md shadow-[var(--primary-color)]/25"
                          : "bg-card hover:bg-muted text-muted-foreground hover:text-foreground border border-border/70"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={`text-[10px] sm:text-xs px-1.5 py-0.5 rounded-full font-bold ${
                        isActive ? "bg-white/20 text-white" : "bg-muted text-foreground"
                      }`}>
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {ordersLoading ? (
            <div className="glass-card p-8 text-center text-muted-foreground">Loading your orders...</div>
          ) : orders.length === 0 ? (
            <div className="glass-card p-8 text-center text-muted-foreground">You have no orders yet.</div>
          ) : filteredOrders.length === 0 ? (
            <div className="glass-card p-8 text-center text-muted-foreground space-y-3">
              <p>
                {activeSearchTerm
                  ? `No orders found matching "${searchInput.trim()}".`
                  : "No orders match the selected filter."}
              </p>
              {activeSearchTerm && (
                <Button variant="outline" size="sm" onClick={handleClearOrderSearch}>
                  Clear Search
                </Button>
              )}
            </div>
          ) : filteredOrders.map((order) => (
            <div
              key={order.id}
              className="glass-card p-6 hover:shadow-xl transition-all duration-300"
            >
              {/* Order Header - Responsive & un-congested */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-border/40 gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base sm:text-lg text-foreground tracking-tight">
                      Order {order.id}
                    </h3>
                    <Badge
                      variant="outline"
                      className={`text-[10px] sm:text-xs px-2 py-0.5 ${getStatusColor(order.status)}`}
                    >
                      {order.status}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`text-[10px] sm:text-xs px-2 py-0.5 ${getPaymentStatusBadge(order.paymentStatus, order.paymentMethod).class}`}
                    >
                      💳 {getPaymentStatusBadge(order.paymentStatus, order.paymentMethod).label}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs sm:text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar className="size-3.5 sm:size-4" />
                      {order.date}
                    </span>
                    <span>•</span>
                    <span>{order.items.length} {order.items.length === 1 ? "item" : "items"}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:flex-col sm:items-end pt-1 sm:pt-0">
                  <span className="text-[11px] sm:text-xs text-muted-foreground">Total Amount</span>
                  <span className="text-lg sm:text-2xl font-black text-[var(--primary-color)]">
                    AED {order.total.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Cancellation / Rejection alert banner (Never show for Approved Returns or Refunded orders per Issue 47) */}
              {(order.status === "Cancelled" || order.status === "Return Rejected") &&
                order.status !== "Refunded" &&
                order.status !== "Returned" &&
                order.returnStatus !== "approved" &&
                order.returnStatus !== "refunded" &&
                order.cancellationReason && (
                <div className="mt-3 mb-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs sm:text-sm text-rose-800 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <div className="flex-1 break-words">
                      <span className="font-semibold">
                        {order.status === "Return Rejected"
                          ? "Return Rejection Reason: "
                          : order.cancelledBy === "user"
                          ? "Cancelled by User: "
                          : "Cancelled by Admin: "}
                      </span>
                      <span>{order.cancellationReason}</span>
                    </div>
                  </div>
                  {order.status === "Return Rejected" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => router.push(`/returns-refunds?track=${encodeURIComponent(order.orderNumber)}`)}
                      className="h-8 text-xs px-3 self-end sm:self-auto shrink-0 font-semibold cursor-pointer"
                    >
                      Dispute
                    </Button>
                  )}
                </div>
              )}

              {/* Force Return Initiated by Administrator Banner */}
              {order.isForceReturn && (
                <div className="mt-3 mb-2 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/60 text-xs sm:text-sm text-amber-900 dark:text-amber-200 shadow-sm space-y-2">
                  <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                    <RotateCcw className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Force Return Initiated by Administrator</span>
                    <span className="ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                      Admin Action
                    </span>
                  </div>
                  {order.forceReturnReason && (
                    <div className="text-xs sm:text-sm pl-6 flex items-start gap-1">
                      <span className="font-semibold text-amber-950 dark:text-amber-100 shrink-0">Admin Reason:</span>
                      <span className="text-amber-900 dark:text-amber-200">{order.forceReturnReason}</span>
                    </div>
                  )}
                  {order.forceReturnAdminNotes && (
                    <div className="text-xs sm:text-sm pl-6 flex items-start gap-1 text-amber-800 dark:text-amber-300">
                      <span className="font-semibold shrink-0">Admin Notes:</span>
                      <span>{order.forceReturnAdminNotes}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Return Approved Banner per Issue 47 (Customer Initiated) */}
              {!order.isForceReturn && order.returnStatus === "approved" && (
                <div className="mt-3 mb-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                  <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <div className="flex-1">
                    <span className="font-semibold">Return Approved: </span>
                    <span>{order.returnApprovalReason || order.adminNotes || "Your return request has been approved. The pickup and refund/replacement is in progress."}</span>
                  </div>
                </div>
              )}

              {/* Order Items with clickable link to product per Issue 26 */}
              <div className="space-y-3 mb-6 mt-4">
                {order.items.map((item: any, idx: number) => {
                  const prodLink = `/products/${item.productId || (typeof item.product === "object" ? item.product?._id : item.product) || item.id}`;
                  return (
                    <div key={idx} className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Link
                          href={prodLink}
                          className="size-14 sm:size-16 rounded-xl bg-white dark:bg-gray-900 border border-border p-1 shrink-0 flex items-center justify-center overflow-hidden shadow-sm hover:ring-2 hover:ring-[var(--primary-color)] transition-all cursor-pointer"
                          title="View product details"
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="size-6 text-muted-foreground" />
                          )}
                        </Link>
                        <div className="min-w-0">
                          <Link
                            href={prodLink}
                            className="font-medium text-sm sm:text-base text-foreground hover:text-[var(--primary-color)] transition-colors line-clamp-2"
                          >
                            {item.name} <span className="text-xs text-muted-foreground font-normal">x{item.quantity}</span>
                          </Link>
                          {item.attributes && item.attributes.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {item.attributes.map((a: any) => (
                                <span key={a.name} className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded border border-border">
                                  {a.name}: {a.value}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="text-sm sm:text-base font-medium text-muted-foreground shrink-0">
                        AED {(item.price * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Action Buttons with responsive grid per Issues 41, 50, 7, 8, 25 */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:flex md:flex-wrap items-center gap-2 w-full">
                <Button
                  variant="outline"
                  onClick={() => handleViewDetails(order)}
                  className="h-9 sm:h-10 border-border bg-card/50 hover:bg-muted font-medium text-xs sm:text-sm text-foreground px-2 sm:px-3 truncate flex items-center justify-center gap-1.5"
                >
                  <Eye className="size-3.5 sm:size-4 shrink-0" />
                  <span className="truncate">Details</span>
                </Button>

                <Button
                  variant="outline"
                  onClick={() => handleOpenInvoiceModal(order)}
                  className="h-9 sm:h-10 border-border bg-card/50 hover:bg-muted font-medium text-xs sm:text-sm text-foreground px-2 sm:px-3 truncate flex items-center justify-center gap-1.5"
                >
                  <Download className="size-3.5 sm:size-4 shrink-0 text-[var(--primary-color)]" />
                  <span className="truncate">Invoice</span>
                </Button>

                {canCancelOrder(order) && (
                  <Button
                    variant="outline"
                    onClick={() => handleCancelOrder(order)}
                    className="h-9 sm:h-10 border-red-500/30 text-red-500 hover:bg-red-500/10 font-medium text-xs sm:text-sm px-2 sm:px-3 truncate flex items-center justify-center gap-1.5"
                    title="Eligible for cancellation within 24 hours of placement"
                  >
                    <XCircle className="size-3.5 sm:size-4 shrink-0" />
                    <span className="truncate">Cancel</span>
                  </Button>
                )}

                {order.status === "Delivered" && !order.returnStatus && !order.isForceReturn && (
                  <Button
                    variant="outline"
                    onClick={() => handleReturnRequest(order)}
                    className="h-9 sm:h-10 border-orange-500/30 text-orange-500 hover:bg-orange-500/10 font-medium text-xs sm:text-sm px-2 sm:px-3 truncate flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="size-3.5 sm:size-4 shrink-0" />
                    <span className="truncate">Return</span>
                  </Button>
                )}

                {order.returnStatus && (
                  <Button
                    variant="outline"
                    onClick={() => router.push(`/returns-refunds?track=${encodeURIComponent(order.orderNumber)}`)}
                    className="h-9 sm:h-10 border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 font-medium text-xs sm:text-sm px-2 sm:px-3 truncate flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="size-3.5 sm:size-4 shrink-0" />
                    <span className="truncate">Track Return</span>
                  </Button>
                )}

                {canOrderPayNow(order) && (
                  <Button
                    onClick={() => handlePayNow(order.rawId)}
                    className="h-9 sm:h-10 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-medium text-xs sm:text-sm px-2 sm:px-3 shadow-md truncate flex items-center justify-center gap-1.5"
                  >
                    <CreditCard className="size-3.5 sm:size-4 shrink-0" />
                    <span className="truncate">Pay Now</span>
                  </Button>
                )}

                {/* Single unified Track Order button */}
                <Button
                  variant="outline"
                  onClick={() => handleTrackOrder(order.orderNumber)}
                  className="h-9 sm:h-10 border-border bg-card/50 hover:bg-muted font-medium text-xs sm:text-sm text-foreground px-2 sm:px-3 truncate flex items-center justify-center gap-1.5"
                >
                  <Truck className="size-3.5 sm:size-4 shrink-0 text-[var(--primary-color)]" />
                  <span className="truncate">Track Order</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <Dialog open={detailsModalOpen} onOpenChange={setDetailsModalOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[var(--primary-color)]/10 rounded-lg">
                  <Box className="size-6 text-[var(--primary-color)]" />
                </div>
                <DialogTitle className="text-2xl">Order Details</DialogTitle>
              </div>
            </DialogHeader>

            <div className="space-y-6 py-4">
              {/* Order Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-muted rounded-xl">
                  <p className="text-sm text-muted-foreground mb-1">
                    Order Number
                  </p>
                  <p className="font-bold text-foreground">
                    {selectedOrder.orderNumber}
                  </p>
                </div>
                <div className="p-4 bg-muted rounded-xl">
                  <p className="text-sm text-muted-foreground mb-1">
                    Status
                  </p>
                  <Badge
                    variant="outline"
                    className={getStatusColor(selectedOrder.status)}
                  >
                    {selectedOrder.status}
                  </Badge>
                </div>
                <div className="p-4 bg-muted rounded-xl">
                  <p className="text-sm text-muted-foreground mb-1">
                    Order Date
                  </p>
                  <p className="font-bold text-foreground">
                    {selectedOrder.date}
                  </p>
                </div>
                <div className="p-4 bg-muted rounded-xl">
                  <p className="text-sm text-muted-foreground mb-1">
                    Delivery Date
                  </p>
                  <p className="font-bold text-foreground">
                    {selectedOrder.deliveryDate}
                  </p>
                </div>
              </div>

              {selectedOrder.cancellationReason && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs sm:text-sm text-rose-800 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <div>
                    <span className="font-semibold">
                      {selectedOrder.status === "Return Rejected"
                        ? "Return Rejection Reason: "
                        : selectedOrder.cancelledBy === "user"
                        ? "Cancelled by User: "
                        : "Cancelled by Admin: "}
                    </span>
                    <span>{selectedOrder.cancellationReason}</span>
                  </div>
                </div>
              )}

              <Separator />

              {/* Order Items */}
              <div>
                <h3 className="font-bold text-foreground mb-4">
                  Order Items ({selectedOrder.items.length})
                </h3>
                <div className="space-y-3">
                  {selectedOrder.items.map((item: any) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-4 p-4 bg-muted rounded-xl"
                    >
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="size-20 object-cover rounded-lg"
                        />
                      ) : (
                        <div className="size-20 bg-background rounded-lg flex items-center justify-center">
                          <Package className="size-7 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1">
                        <p className="font-semibold text-foreground">
                          {item.name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Qty: {item.quantity}
                        </p>
                        {item.attributes && item.attributes.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.attributes.map((a: any) => (
                              <span key={a.name} className="text-[10px] text-muted-foreground bg-background px-1.5 py-0.5 rounded border border-border">
                                {a.name}: {a.value}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="font-bold text-foreground">
                        AED {(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Price Details (mirrors the Order Success page breakdown) */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-[var(--primary-color)]/10 to-orange-500/10 dark:from-[var(--primary-color)]/15 dark:to-orange-500/15 border border-[var(--primary-color)]/30">
                <h4 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <CreditCard className="size-5 text-[var(--primary-color)]" />
                  Price Details
                </h4>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>
                      Products Subtotal ({selectedOrder.items.reduce((acc: number, i: any) => acc + (Number(i.quantity) || 1), 0)} items)
                    </span>
                    <span>AED {Number(selectedOrder.productAmount || 0).toFixed(2)}</span>
                  </div>

                  {selectedOrder.couponDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm py-1 px-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200/80 dark:border-emerald-800/80">
                      <span className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold text-xs sm:text-sm">
                        <Tag className="size-4 text-emerald-600 dark:text-emerald-400" />
                        Coupon Discount
                        {selectedOrder.couponCode && (
                          <span className="px-2 py-0.5 text-xs font-extrabold rounded-md bg-emerald-100 dark:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 uppercase tracking-wider">
                            {selectedOrder.couponCode}
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        -AED {Number(selectedOrder.couponDiscount).toFixed(2)}
                      </span>
                    </div>
                  )}

                  {selectedOrder.productReferralDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm py-1 px-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200/80 dark:border-emerald-800/80">
                      <span className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold text-xs sm:text-sm">
                        <Gift className="size-4 text-emerald-600 dark:text-emerald-400" />
                        Product Referral Discount
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        -AED {Number(selectedOrder.productReferralDiscount).toFixed(2)}
                      </span>
                    </div>
                  )}

                  {(selectedOrder.referralDiscount > 0 || selectedOrder.pointsUsed > 0) && (
                    <div className="flex items-center justify-between text-sm py-1 px-3 bg-orange-50 dark:bg-orange-950/40 rounded-xl border border-orange-200/80 dark:border-orange-800/80">
                      <span className="flex items-center gap-2 text-orange-800 dark:text-orange-300 font-semibold text-xs sm:text-sm">
                        <Gift className="size-4 text-orange-600 dark:text-orange-400" />
                        Referral Points Used ({selectedOrder.pointsUsed || selectedOrder.referralDiscount} Pts)
                      </span>
                      <span className="font-bold text-orange-700 dark:text-orange-300">
                        -AED {Number(selectedOrder.referralDiscount || selectedOrder.pointsUsed || 0).toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Shipping Charge</span>
                    <span>
                      {selectedOrder.shippingCharge > 0 ? `AED ${Number(selectedOrder.shippingCharge).toFixed(2)}` : "FREE"}
                    </span>
                  </div>

                  {selectedOrder.codCharge > 0 && (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>Cash on Delivery Fee</span>
                      <span>AED {Number(selectedOrder.codCharge).toFixed(2)}</span>
                    </div>
                  )}

                  {selectedOrder.taxAmount > 0 && (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>VAT / Tax{selectedOrder.taxRate ? ` (${selectedOrder.taxRate}%)` : ""}</span>
                      <span>AED {Number(selectedOrder.taxAmount).toFixed(2)}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-orange-200/80 dark:border-orange-800/80 pt-3 mt-2">
                    <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                      {selectedOrder.paymentStatus === "paid"
                        ? "Total Amount Paid"
                        : selectedOrder.paymentMethod === "cod"
                          ? "Total Payable on Delivery"
                          : "Total Amount"}
                    </span>
                    <span className="text-2xl font-extrabold text-[var(--primary-color)]">
                      AED {Number(selectedOrder.total || 0).toFixed(2)}
                    </span>
                  </div>

                  {(selectedOrder.orderStatus || "").toLowerCase() === "cancelled" && selectedOrder.pointsUsed > 0 && selectedOrder.pointsRefunded && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium pt-1">
                      ✓ {selectedOrder.pointsUsed} referral points were returned to your account.
                    </p>
                  )}
                </div>
              </div>

              <Separator />

              {/* Shipping & Payment */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-muted rounded-xl">
                  <h4 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                    <MapPin className="size-5 text-[var(--primary-color)]" />
                    Shipping Address
                  </h4>
                  <div className="text-sm text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground">
                      {selectedOrder.shippingAddress.name}
                    </p>
                    <p>{selectedOrder.shippingAddress.address}</p>
                    <p>
                      {selectedOrder.shippingAddress.city},{" "}
                      {selectedOrder.shippingAddress.state}{" "}
                      {selectedOrder.shippingAddress.zip}
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-muted rounded-xl">
                  <h4 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                    <CreditCard className="size-5 text-[var(--primary-color)]" />
                    Payment Method
                  </h4>
                  <p className="text-sm text-muted-foreground capitalize">
                    {selectedOrder.paymentMethod === "cod" ? "Cash on Delivery" : selectedOrder.paymentMethod}
                    {selectedOrder.paymentStatus === "paid" && (
                      <Badge variant="secondary" className="ml-2 bg-green-100 text-green-700">Paid</Badge>
                    )}
                    {selectedOrder.paymentStatus !== "paid" && (
                      <Badge variant="secondary" className="ml-2 bg-yellow-100 text-yellow-700">Pending</Badge>
                    )}
                  </p>
                  
                  {selectedOrder.paymentMethod === "cod" && canOrderPayNow(selectedOrder) && (
                    <Button 
                      onClick={() => handlePayNow(selectedOrder.rawId)}
                      className="mt-3 w-full bg-[var(--primary-color)] text-white hover:bg-orange-600"
                    >
                      Pay Now Online
                    </Button>
                  )}

                  <Separator className="my-3" />
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">
                      Total {selectedOrder.paymentStatus === "paid" ? "Paid" : "Amount"}
                    </span>
                    <span className="text-xl font-bold text-[var(--primary-color)]">
                      AED {selectedOrder.total.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tracking */}
              {selectedOrder.trackingNumber && (
                <>
                  <Separator />
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-semibold text-foreground mb-1">
                          Tracking Number
                        </h4>
                        <p className="text-sm text-muted-foreground font-mono">
                          {selectedOrder.trackingNumber}
                        </p>
                      </div>
                      <Button
                        onClick={() =>
                          handleTrackOrder(selectedOrder.orderNumber)
                        }
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        <Truck className="size-4 mr-2" />
                        Track Order
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {/* Return & Refund Info if return exists */}
              {(selectedOrder.returnStatus || selectedOrder.isForceReturn) && (
                <>
                  <Separator />
                  <div className={`p-4 rounded-xl space-y-2 border ${
                    selectedOrder.isForceReturn
                      ? "bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/60"
                      : "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/40"
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <RotateCcw className="size-5 text-amber-600 dark:text-amber-400" />
                        <h4 className="font-semibold text-foreground">
                          {selectedOrder.isForceReturn ? "Force Return (Admin Initiated)" : "Return & Refund Status"}
                        </h4>
                      </div>
                      <Badge variant="outline" className={
                        selectedOrder.isForceReturn
                          ? "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 font-semibold"
                          : getReturnBadge(selectedOrder.returnStatus).class
                      }>
                        {selectedOrder.isForceReturn ? (selectedOrder.forceReturnType || "Force Return") : getReturnBadge(selectedOrder.returnStatus).label}
                      </Badge>
                    </div>

                    {selectedOrder.isForceReturn && (
                      <div className="p-3 rounded-lg bg-amber-100/60 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 space-y-1.5">
                        <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />
                          This return action was initiated directly by the administrator.
                        </p>
                        {selectedOrder.forceReturnReason && (
                          <p className="text-xs text-amber-950 dark:text-amber-100">
                            <span className="font-semibold">Admin Reason: </span>
                            {selectedOrder.forceReturnReason}
                          </p>
                        )}
                        {selectedOrder.forceReturnAdminNotes && (
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            <span className="font-semibold">Admin Notes: </span>
                            {selectedOrder.forceReturnAdminNotes}
                          </p>
                        )}
                        {selectedOrder.forceReturnDate && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Action Date: {new Date(selectedOrder.forceReturnDate).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    )}

                    {Number(selectedOrder.refundAmount) > 0 && (
                      <p className="text-sm text-muted-foreground">
                        Refund Amount: <span className="font-semibold text-foreground">AED {Number(selectedOrder.refundAmount).toFixed(2)}</span>
                        {selectedOrder.refundMethod ? ` via ${selectedOrder.refundMethod.toUpperCase()}` : ""}
                      </p>
                    )}
                    {selectedOrder.returnDeliveryStatus && (
                      <p className="text-xs text-muted-foreground">
                        Pickup / Delivery: <span className="font-medium text-foreground">{selectedOrder.returnDeliveryStatus}</span>
                      </p>
                    )}
                    {selectedOrder.returnTracking && (
                      <p className="text-xs text-muted-foreground font-mono">
                        Tracking Number: {selectedOrder.returnTracking}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Return/Refund Modal */}
      {selectedOrder && (
        <ReturnRefundModal
          isOpen={returnModalOpen}
          onClose={() => setReturnModalOpen(false)}
          onSuccess={fetchOrders}
          orderData={{
            orderNumber: selectedOrder.orderNumber,
            rawId: selectedOrder.rawId || selectedOrder._id,
            _id: selectedOrder.rawId || selectedOrder._id,
            orderDate: selectedOrder.date,
            items: selectedOrder.items,
          }}
        />
      )}

      {/* Cancel Order Confirmation Modal */}
      {orderToCancel && (
        <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
          <DialogContent className="max-w-md p-6 rounded-2xl">
            <DialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2.5 bg-red-100 dark:bg-red-950/40 text-red-600 rounded-xl">
                  <AlertTriangle className="size-6" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-bold text-foreground">Cancel Order</DialogTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">Order {orderToCancel.id || orderToCancel.orderNumber}</p>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <p className="text-sm text-foreground">
                Are you sure you want to cancel this order? This action cannot be undone and any reserved stock will be released.
              </p>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-2">Reason for cancellation</label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                >
                  <option value="Changed my mind">Changed my mind</option>
                  <option value="Ordered by mistake">Ordered by mistake</option>
                  <option value="Found a better price">Found a better price</option>
                  <option value="Delivery time is too long">Delivery time is too long</option>
                  <option value="Incorrect shipping address entered">Incorrect shipping address entered</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="flex gap-3 pt-3">
                <Button
                  variant="outline"
                  onClick={() => setCancelModalOpen(false)}
                  disabled={cancelling}
                  className="flex-1 h-11"
                >
                  Keep Order
                </Button>
                <Button
                  onClick={confirmCancelOrder}
                  disabled={cancelling}
                  className="flex-1 h-11 bg-red-600 hover:bg-red-700 text-white font-semibold"
                >
                  {cancelling ? "Cancelling..." : "Confirm Cancel"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Order Placed Modal */}
      {demoOrderData && (
        <OrderPlacedModal
          isOpen={orderPlacedModalOpen}
          onClose={() => setOrderPlacedModalOpen(false)}
          orderData={demoOrderData}
        />
      )}

      {/* Thermal & Tax Invoice Modal per Issue 8 */}
      <Dialog
        open={invoiceModalOpen && Boolean(orderForInvoice)}
        onOpenChange={(open) => {
          setInvoiceModalOpen(open);
          if (!open) {
            setTimeout(() => setOrderForInvoice(null), 150);
          }
        }}
      >
        <DialogContent className="max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 bg-card rounded-3xl border border-border shadow-2xl">
          {orderForInvoice && (
            <>
            <DialogHeader>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground">Order Invoice & Receipt</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Order {orderForInvoice.orderNumber}</p>
              </div>
            </DialogHeader>

            {/* Actions: Download PDF or Print in A5 Paper */}
            <div className="flex gap-2.5 my-3">
              <Button
                type="button"
                onClick={() => handleDownloadInvoice(orderForInvoice)}
                className="flex-1 bg-[var(--primary-color)] hover:bg-orange-600 text-white font-bold text-xs h-10 rounded-xl"
              >
                <Download className="size-3.5 mr-1.5" />
                Tax Invoice (PDF)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handlePrintThermalReceipt}
                className="flex-1 border-border font-bold text-xs h-10 rounded-xl hover:bg-muted"
              >
                <Printer className="size-3.5 mr-1.5 text-[var(--primary-color)]" />
                Print Invoice (A5)
              </Button>
            </div>

            {/* A5 Invoice & Receipt Preview & Printable Target */}
            <div
              id="thermal-receipt-printable"
              className="p-4 bg-white text-black rounded-2xl border border-gray-300 font-mono text-[11px] leading-relaxed shadow-inner"
            >
              <div className="text-center pb-2 border-b border-dashed border-gray-400">
                <h3 className="font-bold text-sm tracking-widest uppercase">GLOBAL PREMIUM</h3>
                <p className="text-[10px] text-gray-600">Nashyol E-Commerce LLC</p>
                <p className="text-[10px] text-gray-600">Dubai, United Arab Emirates</p>
                <p className="text-[9px] text-gray-500">TRN / VAT: 100482910300003</p>
              </div>

              <div className="py-2 border-b border-dashed border-gray-400 text-[10px] space-y-0.5">
                <div className="flex justify-between">
                  <span>Order:</span>
                  <span className="font-bold">{orderForInvoice.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Date:</span>
                  <span>{orderForInvoice.date}</span>
                </div>
                <div className="flex justify-between">
                  <span>Payment:</span>
                  <span className="uppercase">{orderForInvoice.paymentMethod || "COD"} ({orderForInvoice.paymentStatus || "Pending"})</span>
                </div>
                <div className="flex justify-between">
                  <span>Customer:</span>
                  <span className="truncate max-w-[160px]">{orderForInvoice.shippingAddress?.name || "Customer"}</span>
                </div>
              </div>

              {/* Items Table */}
              <div className="py-2 border-b border-dashed border-gray-400">
                <div className="flex justify-between font-bold border-b border-gray-300 pb-1 mb-1 text-[10px]">
                  <span>Item</span>
                  <span>Qty</span>
                  <span>Total</span>
                </div>
                {orderForInvoice.items.map((it: any, idx: number) => (
                  <div key={idx} className="flex justify-between py-0.5 text-[10px]">
                    <span className="truncate max-w-[150px]">{it.name}</span>
                    <span>x{it.quantity}</span>
                    <span className="font-semibold">AED {(Number(it.price) * Number(it.quantity)).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              {/* Financial Totals */}
              <div className="py-2 border-b border-dashed border-gray-400 space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>AED {Number(orderForInvoice.productAmount ?? orderForInvoice.total).toFixed(2)}</span>
                </div>
                {orderForInvoice.shippingCharge > 0 && (
                  <div className="flex justify-between">
                    <span>Shipping:</span>
                    <span>AED {Number(orderForInvoice.shippingCharge).toFixed(2)}</span>
                  </div>
                )}
                {orderForInvoice.codCharge > 0 && (
                  <div className="flex justify-between">
                    <span>COD Fee:</span>
                    <span>AED {Number(orderForInvoice.codCharge).toFixed(2)}</span>
                  </div>
                )}
                {orderForInvoice.couponDiscount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Coupon Discount{orderForInvoice.couponCode ? ` (${orderForInvoice.couponCode})` : ""}:</span>
                    <span>-AED {Number(orderForInvoice.couponDiscount).toFixed(2)}</span>
                  </div>
                )}
                {orderForInvoice.productReferralDiscount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Product Referral Discount:</span>
                    <span>-AED {Number(orderForInvoice.productReferralDiscount).toFixed(2)}</span>
                  </div>
                )}
                {orderForInvoice.referralDiscount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Points:</span>
                    <span>-AED {Number(orderForInvoice.referralDiscount).toFixed(2)}</span>
                  </div>
                )}
                {orderForInvoice.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>VAT / Tax{orderForInvoice.taxRate ? ` (${orderForInvoice.taxRate}%)` : ""}:</span>
                    <span>AED {Number(orderForInvoice.taxAmount).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-gray-300">
                  <span>GRAND TOTAL:</span>
                  <span>AED {Number(orderForInvoice.total).toFixed(2)}</span>
                </div>
              </div>

              {/* Thermal Barcode representation & Footer */}
              <div className="text-center pt-2 space-y-1">
                <div className="font-mono tracking-widest text-base font-bold">*{orderForInvoice.orderNumber}*</div>
                <p className="text-[9px] text-gray-500">Thank you for shopping with Nashyol!</p>
                <p className="text-[8px] text-gray-400">Retain this receipt for any return/warranty claims.</p>
              </div>
            </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <StripePaymentModal
        isOpen={stripeModalOpen}
        clientSecret={stripeClientSecret}
        orderId={stripeOrderId}
        onClose={() => setStripeModalOpen(false)}
        onSuccess={() => {
          setStripeModalOpen(false);
          setDetailsModalOpen(false);
          fetchOrders();
        }}
      />
    </div>
  );
}


