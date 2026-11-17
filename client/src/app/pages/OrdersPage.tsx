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

  const handlePrintThermalReceipt = () => {
    if (typeof window === "undefined") return;
    document.body.classList.add("printing-thermal");
    window.print();
    setTimeout(() => {
      document.body.classList.remove("printing-thermal");
    }, 1000);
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
          discountAmount: Number(order.discountAmount) || 0,
          referralDiscount: Number(order.referralDiscount) || 0,
          pointsUsed: Number(order.pointsUsed) || 0,
          pointsRefunded: Boolean(order.pointsRefunded),
          shippingCharge: Number(order.shippingCharge) || 0,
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
    router.push(`/delivery-status?track=${encodeURIComponent(orderNumber)}`);
  };

  const handleReturnRequest = (order: any) => {
    setSelectedOrder(order);
    setReturnModalOpen(true);
  };

  const handleDownloadInvoice = (order: any) => {
    // A5 Size format (148mm x 210mm) per user requirement
    const pdf = new jsPDF({ unit: "mm", format: "a5" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 10;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    // Outer Border (Amazon / Flipkart standard invoice style)
    pdf.setDrawColor(200, 200, 200);
    pdf.setLineWidth(0.3);
    pdf.rect(margin, margin, contentWidth, pageHeight - margin * 2);

    // Header Top Bar
    pdf.setFillColor(248, 249, 250);
    pdf.rect(margin, margin, contentWidth, 10, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(50, 50, 50);
    pdf.text("TAX INVOICE / BILL OF SUPPLY (A5 FORMAT)", pageWidth / 2, y + 6.5, { align: "center" });

    y += 14;

    // Company & Seller Header (Left)
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.setTextColor(249, 115, 22); // Naashyol Orange
    pdf.text("NAASHYOL GLOBAL PREMIUM", margin + 3, y);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(80, 80, 80);
    y += 4;
    pdf.text("Sold By: Naashyol Marketplace LLC", margin + 3, y);
    y += 3.5;
    pdf.text("Business Bay, Dubai, United Arab Emirates", margin + 3, y);
    y += 3.5;
    pdf.text("TRN / Tax Registration No: 100482910300003", margin + 3, y);
    y += 3.5;
    pdf.text("Website: www.naashyol.com | Email: support@naashyol.com", margin + 3, y);

    // Invoice Meta (Right side)
    const rightX = pageWidth - margin - 3;
    let metaY = y - 14;
    const invCode = order.invoiceNumber || `INV-${String(order.orderNumber).replace("ORD-", "")}`;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.text(`Invoice No: ${invCode}`, rightX, metaY, { align: "right" });
    metaY += 3.8;
    pdf.setFont("helvetica", "normal");
    pdf.text(`Invoice Date: ${order.date || new Date().toLocaleDateString()}`, rightX, metaY, { align: "right" });
    metaY += 3.8;
    pdf.setFont("helvetica", "bold");
    pdf.text(`Order No: ${order.orderNumber}`, rightX, metaY, { align: "right" });
    metaY += 3.8;
    pdf.setFont("helvetica", "normal");
    pdf.text(`Order Date: ${order.date || "N/A"}`, rightX, metaY, { align: "right" });
    metaY += 3.8;
    pdf.text(`Payment: ${(order.paymentMethod || "Card").toUpperCase()} (${(order.paymentStatus || "Paid").toUpperCase()})`, rightX, metaY, { align: "right" });

    y += 7;
    pdf.setDrawColor(220, 220, 220);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 5;

    // Billing & Shipping Addresses (Side by Side)
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(40, 40, 40);
    pdf.text("Billing Address:", margin + 3, y);
    pdf.text("Shipping Address:", margin + contentWidth / 2 + 2, y);

    y += 3.8;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(80, 80, 80);
    const address = order.shippingAddress || {};
    const addrName = address.name || order.user?.name || "Valued Customer";
    const addrPhone = address.phone || order.user?.phone || "N/A";
    const addrStreet = address.address || address.street || "Dubai";
    const addrCity = `${address.city || "Dubai"}, ${address.state || "Dubai"} ${address.zip || address.pincode || ""}`.trim();

    pdf.text(addrName, margin + 3, y);
    pdf.text(addrName, margin + contentWidth / 2 + 2, y);
    y += 3.5;
    pdf.text(`Phone: ${addrPhone}`, margin + 3, y);
    pdf.text(`Phone: ${addrPhone}`, margin + contentWidth / 2 + 2, y);
    y += 3.5;
    pdf.text(addrStreet, margin + 3, y);
    pdf.text(addrStreet, margin + contentWidth / 2 + 2, y);
    y += 3.5;
    pdf.text(`${addrCity}, UAE`, margin + 3, y);
    pdf.text(`${addrCity}, UAE`, margin + contentWidth / 2 + 2, y);

    y += 6;
    pdf.line(margin, y, pageWidth - margin, y);

    // Items Table Header
    y += 4;
    pdf.setFillColor(245, 245, 245);
    pdf.rect(margin, y - 3.5, contentWidth, 7, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(40, 40, 40);

    pdf.text("#", margin + 2, y + 1);
    pdf.text("Description / Product Name", margin + 8, y + 1);
    pdf.text("Qty", margin + 68, y + 1);
    pdf.text("Unit Price", margin + 78, y + 1);
    pdf.text("Tax (5%)", margin + 98, y + 1);
    pdf.text("Total (AED)", pageWidth - margin - 3, y + 1, { align: "right" });

    y += 6.5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(60, 60, 60);

    let subtotalItems = 0;
    (order.items || []).forEach((item: any, idx: number) => {
      const itemPrice = Number(item.price) || 0;
      const itemQty = Number(item.quantity) || 1;
      const lineTotal = itemPrice * itemQty;
      subtotalItems += lineTotal;
      const taxAmount = (lineTotal * 0.05).toFixed(2);

      const splitName = pdf.splitTextToSize(item.name || "Product", 58);
      pdf.text(String(idx + 1), margin + 2, y);
      pdf.text(splitName[0] || "", margin + 8, y);
      pdf.text(String(itemQty), margin + 68, y);
      pdf.text(`AED ${itemPrice.toFixed(2)}`, margin + 78, y);
      pdf.text(`AED ${taxAmount}`, margin + 98, y);
      pdf.text(`AED ${lineTotal.toFixed(2)}`, pageWidth - margin - 3, y, { align: "right" });

      y += 5;
      if (item.attributes && item.attributes.length > 0) {
        const attrStr = item.attributes.map((a: any) => `${a.name}: ${a.value}`).join(" | ");
        pdf.setFontSize(6.5);
        pdf.setTextColor(120, 120, 120);
        pdf.text(attrStr, margin + 8, y);
        pdf.setFontSize(7);
        pdf.setTextColor(60, 60, 60);
        y += 4;
      }
    });

    y += 3;
    pdf.setDrawColor(220, 220, 220);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 5;

    // Financial Calculation Summary Box (Right aligned)
    const summaryLabelX = pageWidth - margin - 56;
    const summaryValX = pageWidth - margin - 3;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);

    pdf.text("Items Subtotal:", summaryLabelX, y);
    pdf.text(`AED ${Number(order.productAmount ?? subtotalItems).toFixed(2)}`, summaryValX, y, { align: "right" });
    y += 4;

    if (order.shippingCharge > 0) {
      pdf.text("Shipping & Handling:", summaryLabelX, y);
      pdf.text(`AED ${Number(order.shippingCharge).toFixed(2)}`, summaryValX, y, { align: "right" });
      y += 4;
    }

    if (order.codCharge > 0) {
      pdf.text("Cash on Delivery Fee:", summaryLabelX, y);
      pdf.text(`AED ${Number(order.codCharge).toFixed(2)}`, summaryValX, y, { align: "right" });
      y += 4;
    }

    if (order.discountAmount > 0) {
      pdf.setTextColor(22, 163, 74);
      pdf.text("Coupon Discount:", summaryLabelX, y);
      pdf.text(`-AED ${Number(order.discountAmount).toFixed(2)}`, summaryValX, y, { align: "right" });
      pdf.setTextColor(60, 60, 60);
      y += 4;
    }

    if (order.referralDiscount > 0) {
      pdf.setTextColor(234, 88, 12);
      pdf.text("Referral Discount:", summaryLabelX, y);
      pdf.text(`-AED ${Number(order.referralDiscount).toFixed(2)}`, summaryValX, y, { align: "right" });
      pdf.setTextColor(60, 60, 60);
      y += 4;
    }

    const estimatedTax = (Number(order.total || 0) * 0.05).toFixed(2);
    pdf.text("Estimated VAT (5%):", summaryLabelX, y);
    pdf.text(`AED ${estimatedTax}`, summaryValX, y, { align: "right" });
    y += 5;

    // Grand Total Highlight Bar
    pdf.setFillColor(255, 247, 237);
    pdf.rect(summaryLabelX - 3, y - 3.8, 59, 7.5, "F");
    pdf.setDrawColor(249, 115, 22);
    pdf.rect(summaryLabelX - 3, y - 3.8, 59, 7.5, "S");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(194, 65, 12);
    pdf.text("TOTAL AMOUNT:", summaryLabelX, y + 1.2);
    pdf.text(`AED ${Number(order.total).toFixed(2)}`, summaryValX, y + 1.2, { align: "right" });

    // Footer & Signature Area
    const bottomY = pageHeight - margin - 25;
    pdf.setDrawColor(220, 220, 220);
    pdf.line(margin, bottomY, pageWidth - margin, bottomY);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(60, 60, 60);
    pdf.text("Declaration & Return Policy:", margin + 4, bottomY + 6);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 100, 100);
    pdf.text("We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.", margin + 4, bottomY + 11);
    pdf.text("Items are eligible for return / replacement within policy window from delivery date via the account portal.", margin + 4, bottomY + 15);
    pdf.text("This is a computer-generated invoice. No physical signature is required.", margin + 4, bottomY + 19);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(40, 40, 40);
    pdf.text("Authorized Signatory", rightX, bottomY + 12, { align: "right" });
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(7.5);
    pdf.setTextColor(120, 120, 120);
    pdf.text("For NAASHYOL MARKETPLACE LLC", rightX, bottomY + 17, { align: "right" });

    pdf.save(`invoice-${String(invCode).replace(/[^a-z0-9_-]/gi, "-")}.pdf`);
    toast.success("Standard Tax Invoice downloaded", { description: `${invCode} (${order.orderNumber})` });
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

  return (
    <div className={hideHero ? "w-full space-y-6" : "min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 dark:bg-transparent dark:from-transparent dark:via-transparent dark:to-transparent pb-36 md:pb-12"}>
      {/* Hero Header */}
      {!hideHero && (
        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 dark:from-orange-600 dark:to-orange-800"></div>
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMzLjMxNCAwIDYgMi42ODYgNiA2cy0yLjY4NiA2LTYgNi02LTIuNjg2LTYtNiAyLjY4Ni02IDYtNnptLTEyIDEyYzMuMzE0IDAgNiAyLjY4NiA2IDZzLTIuNjg2IDYtNiA2LTYtMi42ODYtNi02IDIuNjg2LTYgNi02eiIgZmlsbD0iI2ZmZiIgZmlsbC1vcGFjaXR5PSIuMDUiLz48L2c+PC9zdmc+')] opacity-30"></div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
            <div className="flex items-center gap-4">
              <div className="p-4 bg-background/20 backdrop-blur-sm rounded-2xl">
                <Package className="size-8 md:size-10 text-inverse" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-inverse drop-shadow-lg">
                  My Orders
                </h1>
                <p className="text-inverse/90 text-sm md:text-base mt-1">
                  Track and manage your orders
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={hideHero ? "w-full" : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"}>
        {/* Status Filter Tabs - Sleek, Touch-scrollable, perfectly visible */}
        {orders.length > 0 && (
          <div className="overflow-x-auto no-scrollbar pb-2 mb-6 -mx-4 px-4 sm:mx-0 sm:px-0">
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
        )}

        <div className="space-y-4">
          {ordersLoading ? (
            <div className="glass-card p-8 text-center text-muted-foreground">Loading your orders...</div>
          ) : orders.length === 0 ? (
            <div className="glass-card p-8 text-center text-muted-foreground">You have no orders yet.</div>
          ) : orders.filter((o) => {
            const rawPayment = (o.paymentStatus || "").toLowerCase();
            const rawOrder = (o.orderStatus || "").toLowerCase();
            if (activeTab === "paid") return rawPayment === "paid";
            if (activeTab === "pending") return rawPayment !== "paid" && rawOrder !== "cancelled";
            if (activeTab === "delivered") return rawOrder === "delivered";
            if (activeTab === "cancelled") return rawOrder === "cancelled";
            return true;
          }).length === 0 ? (
            <div className="glass-card p-8 text-center text-muted-foreground">No orders match the selected filter.</div>
          ) : orders.filter((o) => {
            const rawPayment = (o.paymentStatus || "").toLowerCase();
            const rawOrder = (o.orderStatus || "").toLowerCase();
            if (activeTab === "paid") return rawPayment === "paid";
            if (activeTab === "pending") return rawPayment !== "paid" && rawOrder !== "cancelled";
            if (activeTab === "delivered") return rawOrder === "delivered";
            if (activeTab === "cancelled") return rawOrder === "cancelled";
            return true;
          }).map((order) => (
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

                  {selectedOrder.discountAmount > 0 && (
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
                        -AED {Number(selectedOrder.discountAmount).toFixed(2)}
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
      {orderForInvoice && (
        <Dialog open={invoiceModalOpen} onOpenChange={setInvoiceModalOpen}>
          <DialogContent className="max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 bg-card rounded-3xl border border-border shadow-2xl">
            <DialogHeader>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground">Order Invoice & Receipt</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Order {orderForInvoice.orderNumber}</p>
              </div>
            </DialogHeader>

            {/* Actions: Download PDF or Print 80mm */}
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
                Print 80mm Receipt
              </Button>
            </div>

            {/* 80mm Thermal Receipt Preview & Printable Target */}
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
                {orderForInvoice.discountAmount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Discount:</span>
                    <span>-AED {Number(orderForInvoice.discountAmount).toFixed(2)}</span>
                  </div>
                )}
                {orderForInvoice.referralDiscount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Points:</span>
                    <span>-AED {Number(orderForInvoice.referralDiscount).toFixed(2)}</span>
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
          </DialogContent>
        </Dialog>
      )}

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


