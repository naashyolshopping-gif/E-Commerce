"use client";

import { useState, useEffect } from "react";
import { RotateCcw, Package, CheckCircle, CheckCircle2, XCircle, AlertCircle, Clock, Search, Truck, ArrowRight, DollarSign, Upload, X } from "lucide-react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Separator } from "../components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { toast } from "sonner";
import Link from "next/link";
import { returnsApi, cmsApi, uploadApi, shippingApi } from "../../services/api";
import { validateUserImageFile, ALLOWED_USER_IMAGE_ACCEPT, MAX_USER_IMAGE_SIZE_MB } from "@/utils/imageUploadValidation";
import { useSocket } from "../contexts/SocketContext";
import { SOCKET_EVENTS } from "../../constants/socketEvents";
import { CmsRichContent } from "../components/CmsRichContent";

const DEFAULT_DISPUTE_REASONS = [
  "Item was defective / damaged upon unboxing",
  "Rejection reason given by admin is inaccurate",
  "Product is unworn, unwashed with all tags intact",
  "Received wrong item / wrong model entirely",
  "Courier issue / package damaged in transit",
  "Other (Provide details below)",
];

export function ReturnsRefundsPage() {
  const { socket } = useSocket();
  const [cmsPage, setCmsPage] = useState<{
    title?: string;
    metaDescription?: string;
    content?: string;
    status?: string;
    updatedAt?: string;
    showFaqs?: boolean;
    faqs?: Array<{ question: string; answer: string }>;
  } | null>(null);
  const [trackQuery, setTrackQuery] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedReturn, setTrackedReturn] = useState<any>(null);
  const [trackedReturnShipment, setTrackedReturnShipment] = useState<any>(null);
  const [refreshingCourier, setRefreshingCourier] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [myReturns, setMyReturns] = useState<any[]>([]);
  const [myReturnsLoading, setMyReturnsLoading] = useState(false);
  const [faqs, setFaqs] = useState<Array<{ question: string; answer: string; category?: string }>>([]);

  // Dispute modal states
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [selectedReturnForDispute, setSelectedReturnForDispute] = useState<any>(null);
  const [disputeReason, setDisputeReason] = useState(DEFAULT_DISPUTE_REASONS[0]);
  const [customDisputeReason, setCustomDisputeReason] = useState("");
  const [disputeDetails, setDisputeDetails] = useState("");
  const [disputeImages, setDisputeImages] = useState<string[]>([]);
  const [uploadingDisputeImage, setUploadingDisputeImage] = useState(false);
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const openDisputeModal = (ret: any) => {
    setSelectedReturnForDispute(ret);
    setDisputeReason(DEFAULT_DISPUTE_REASONS[0]);
    setCustomDisputeReason("");
    setDisputeDetails("");
    setDisputeImages([]);
    setDisputeModalOpen(true);
  };

  const handleDisputeImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingDisputeImage(true);
    const newImgs: string[] = [];

    for (const file of Array.from(files)) {
      const validation = validateUserImageFile(file);
      if (!validation.valid) {
        toast.error(validation.error || `Image exceeds ${MAX_USER_IMAGE_SIZE_MB}MB limit`);
        continue;
      }
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        try {
          const res = await uploadApi.uploadBase64({ image: base64, folder: "disputes" });
          if (res?.url) {
            newImgs.push(res.url);
          } else {
            newImgs.push(base64);
          }
        } catch (_) {
          newImgs.push(base64);
        }
      } catch (fErr) {
        console.error("Dispute file reading error:", fErr);
      }
    }

    if (newImgs.length > 0) {
      setDisputeImages((prev) => [...prev, ...newImgs]);
      toast.success(`${newImgs.length} proof image(s) attached`);
    }
    setUploadingDisputeImage(false);
    e.target.value = "";
  };

  const handleSubmitDispute = async () => {
    if (!selectedReturnForDispute) return;
    const finalReason = disputeReason.startsWith("Other") ? customDisputeReason.trim() : disputeReason;
    if (!finalReason) {
      toast.error("Please provide a dispute reason");
      return;
    }
    if (disputeImages.length === 0) {
      toast.error("Proof photo is mandatory for dispute submission. Please upload at least 1 image.");
      return;
    }

    setSubmittingDispute(true);
    try {
      await returnsApi.submitDispute(selectedReturnForDispute._id, {
        reason: finalReason,
        details: disputeDetails,
        images: disputeImages,
      });

      toast.success("Dispute submitted successfully! Our senior support team will review your case.");
      setDisputeModalOpen(false);
      // Reload my returns
      const updated = await returnsApi.myReturns();
      if (Array.isArray(updated)) setMyReturns(updated);
      if (trackedReturn && trackedReturn._id === selectedReturnForDispute._id) {
        executeTrack(selectedReturnForDispute._id);
      }
    } catch (err: any) {
      toast.error("Failed to submit dispute: " + (err.message || "Error"));
    } finally {
      setSubmittingDispute(false);
    }
  };

  useEffect(() => {
    cmsApi
      .getPage("returns-refunds")
      .then((data) => {
        if (data && data.status !== "Draft") {
          setCmsPage(data);
        }
      })
      .catch(() => {});

    cmsApi.getFaqs()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const returnFaqs = data.filter((f: any) =>
            (f.category && f.category.toLowerCase().includes("return")) ||
            f.question.toLowerCase().includes("return") ||
            f.question.toLowerCase().includes("refund")
          );
          setFaqs(returnFaqs.length > 0 ? returnFaqs : data.slice(0, 5));
        }
      })
      .catch((err) => console.error("CMS FAQs load error:", err));
  }, []);

  // Real-time sync when admin updates a return / refund / dispute status
  useEffect(() => {
    if (!socket) return;
    const handleRefundUpdated = (payload: any) => {
      const updatedId = payload?.returnId || payload?._id;
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      if (token) {
        returnsApi.myReturns().then((data) => {
          if (Array.isArray(data)) setMyReturns(data);
        }).catch(() => {});
      }
      if (trackedReturn && (!updatedId || String(trackedReturn._id) === String(updatedId))) {
        returnsApi.track(trackedReturn._id).then((fresh) => {
          if (fresh && fresh._id) setTrackedReturn(fresh);
        }).catch(() => {});
      }
    };
    socket.on(SOCKET_EVENTS.ORDER_REFUND_UPDATED, handleRefundUpdated);
    return () => {
      socket.off(SOCKET_EVENTS.ORDER_REFUND_UPDATED, handleRefundUpdated);
    };
  }, [socket, trackedReturn]);

  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
      setMyReturnsLoading(true);
      returnsApi
        .myReturns()
        .then((data) => {
          if (Array.isArray(data)) {
            setMyReturns(data);
          }
        })
        .catch((err) => {
          console.error("Error fetching user returns:", err);
        })
        .finally(() => {
          setMyReturnsLoading(false);
        });
    }
  }, []);

  const executeTrack = async (query: string) => {
    const q = (query || "").trim();
    if (!q) return;

    setTrackingLoading(true);
    setTrackError("");
    setTrackedReturn(null);
    setTrackedReturnShipment(null);

    try {
      const res = await returnsApi.track(q);
      if (res && res._id) {
        setTrackedReturn(res);
        if (res.shipment) {
          setTrackedReturnShipment(res.shipment);
        }
        const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
        if (token) {
          shippingApi
            .getReturnTracking(res._id, false)
            .then((shipRes) => {
              if (shipRes?.hasShipment && shipRes.shipment) {
                setTrackedReturnShipment(shipRes.shipment);
              }
            })
            .catch(() => {});
        }
      } else {
        setTrackError(`No return record found for "${q}". Please check your ID and try again.`);
      }
    } catch (err: any) {
      setTrackError(err.message || `No return found for "${q}"`);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleRefreshReturnCourier = async () => {
    if (!trackedReturn?._id) return;
    setRefreshingCourier(true);
    try {
      const shipRes = await shippingApi.getReturnTracking(trackedReturn._id, true);
      if (shipRes?.hasShipment && shipRes.shipment) {
        setTrackedReturnShipment(shipRes.shipment);
        toast.success("Return courier tracking synced with SkyNet");
      } else {
        toast.info("Return pickup has not been booked with SkyNet yet");
      }
    } catch (err: any) {
      toast.error(err?.message || "Unable to refresh SkyNet return tracking");
    } finally {
      setRefreshingCourier(false);
    }
  };

  const handleTrack = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await executeTrack(trackQuery);
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const queryParam = params.get("track") || params.get("order") || params.get("returnId");
      if (queryParam) {
        setTrackQuery(queryParam);
        executeTrack(queryParam);
      }
    }
  }, []);

  const returnProcess = [
    {
      step: 1,
      title: "Initiate Return",
      description: "Log into your account and select the order you wish to return",
      icon: Package,
    },
    {
      step: 2,
      title: "Print Label",
      description: "Download and print your prepaid return shipping label",
      icon: Clock,
    },
    {
      step: 3,
      title: "Ship Package",
      description: "Pack items securely and drop off at any carrier location",
      icon: RotateCcw,
    },
    {
      step: 4,
      title: "Get Refund",
      description: "Receive your refund within 5-7 business days after we receive your return",
      icon: CheckCircle,
    },
  ];

  const eligibleItems = [
    "Unused items in original condition",
    "Items with all original tags attached",
    "Products in original packaging",
    "Items returned within 30 days of delivery",
    "Non-personalized or custom items",
  ];

  const nonEligibleItems = [
    "Personalized or customized products",
    "Intimate apparel and swimwear",
    "Beauty products and cosmetics (opened)",
    "Perishable goods and food items",
    "Digital downloads and gift cards",
    "Final sale items marked as non-returnable",
  ];

  const refundMethods = [
    {
      method: "Original Payment Method",
      time: "5-7 business days",
      description: "Refund issued to the original payment method used for purchase",
    },
    {
      method: "Store Credit",
      time: "Instant",
      description: "Get 110% back as store credit for faster refunds and bonus value",
    },
    {
      method: "Exchange",
      time: "Ships immediately",
      description: "Exchange for different size, color, or equal value item",
    },
  ];

  // Resolve effective state consistently across badge, timeline, and banners
  const getEffectiveReturnState = (status?: string, dispute?: any) => {
    const normalizedStatus = (status || "pending").toLowerCase();
    const isDisputed = Boolean(dispute?.isDisputed);
    const disputeStatus = (dispute?.status || "none").toLowerCase();

    if (normalizedStatus === "refunded") return "refunded";
    if (isDisputed) {
      if (normalizedStatus === "pending" && disputeStatus === "pending") return "dispute_pending";
      if (normalizedStatus === "approved" || disputeStatus === "approved" || disputeStatus === "resolved") {
        return "dispute_approved";
      }
      if (normalizedStatus === "rejected" || disputeStatus === "rejected") return "dispute_rejected";
      return "dispute_pending";
    }
    if (normalizedStatus === "approved") return "approved";
    if (normalizedStatus === "rejected") return "rejected";
    return "pending";
  };

  const getStatusBadge = (status: string, dispute?: any) => {
    const state = getEffectiveReturnState(status, dispute);
    switch (state) {
      case "refunded":
        return <Badge className="bg-green-600 hover:bg-green-600 text-white font-semibold">Refunded</Badge>;
      case "dispute_approved":
        return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white font-semibold">Dispute Approved</Badge>;
      case "dispute_rejected":
        return <Badge className="bg-rose-700 hover:bg-rose-700 text-white font-semibold">Dispute Rejected</Badge>;
      case "dispute_pending":
        return <Badge className="bg-amber-600 hover:bg-amber-600 text-white font-semibold">Dispute Under Review</Badge>;
      case "approved":
        return <Badge className="bg-blue-600 hover:bg-blue-600 text-white font-semibold">Approved</Badge>;
      case "rejected":
        return <Badge className="bg-rose-600 hover:bg-rose-600 text-white font-semibold">Return Rejected</Badge>;
      default:
        return <Badge className="bg-amber-500 hover:bg-amber-500 text-white font-semibold">Pending Review</Badge>;
    }
  };

  const trackedState = trackedReturn
    ? getEffectiveReturnState(trackedReturn.status, trackedReturn.dispute)
    : "pending";
  const isTrackedApproved =
    trackedState === "approved" || trackedState === "dispute_approved" || trackedState === "refunded";
  const isTrackedRejected = trackedState === "rejected" || trackedState === "dispute_rejected";
  const isTrackedDisputePending = trackedState === "dispute_pending";

  return (
    <div className="min-h-screen bg-muted dark:bg-transparent">
      {/* Header */}
      <div className="bg-background dark:bg-card/40 border-b border-border">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-12 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-lg flex items-center justify-center shrink-0">
              <RotateCcw className="size-6 text-white" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              {cmsPage?.title || "Returns & Refunds"}
            </h1>
          </div>
          <p className="text-lg text-muted-foreground max-w-3xl">
            {cmsPage?.metaDescription ||
              "We want you to be completely satisfied with your purchase. If you're not happy, we're here to help with our hassle-free 30-day return policy."}
          </p>
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
        {/* Track Return Section (Live DB Query) */}
        <Card className="p-6 sm:p-8 mb-16 bg-gradient-to-r from-orange-50 via-white to-orange-50/40 dark:from-card dark:via-card dark:to-muted/40 border-orange-200 dark:border-border shadow-sm">
          <div className="max-w-3xl mx-auto text-center">
            <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100 dark:bg-orange-500/20 dark:text-orange-300 dark:hover:bg-orange-500/20 mb-3 text-xs font-semibold px-3 py-1">
              Live Return & Refund Status
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
              Track Your Return & Refund
            </h2>
            <p className="text-sm text-muted-foreground mb-6">
              Enter your Return ID (e.g. <span className="font-mono font-medium text-foreground">RET-XXXXX</span>), Tracking Number, or Order ID to view real-time status directly from our system.
            </p>

            <form onSubmit={handleTrack} className="flex flex-col sm:flex-row gap-3 max-w-xl mx-auto">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Enter Return ID, Tracking # or Order ID..."
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 text-sm bg-white dark:bg-muted border border-gray-200 dark:border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-gray-900 dark:text-white shadow-sm"
                />
              </div>
              <Button
                type="submit"
                disabled={trackingLoading || !trackQuery.trim()}
                className="bg-[var(--primary-color)] hover:bg-orange-600 text-white px-6 py-3 h-auto text-sm font-semibold rounded-lg shadow-sm flex items-center justify-center gap-2"
              >
                {trackingLoading ? (
                  <>
                    <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <>
                    <span>Track Status</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </form>

            {/* Error Message */}
            {trackError && (
              <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm flex items-center justify-center gap-2 max-w-xl mx-auto">
                <AlertCircle className="size-4 flex-shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {/* Track Result Card */}
            {trackedReturn && (
              <div className="mt-6 text-left bg-white dark:bg-card border border-orange-200 dark:border-border rounded-xl p-5 sm:p-6 shadow-md max-w-2xl mx-auto">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 dark:border-border pb-4 mb-4">
                  <div>
                    <span className="text-xs text-gray-500 font-mono">
                      RETURN #{trackedReturn._id?.slice(-6)?.toUpperCase()}
                    </span>
                    <div className="text-sm font-medium text-gray-900 dark:text-white mt-0.5">
                      Order: {trackedReturn.orderId?.orderNumber || (trackedReturn.orderId?._id ? `ORD-${trackedReturn.orderId._id.slice(-6).toUpperCase()}` : (trackedReturn.orderId ? `ORD-${String(trackedReturn.orderId).slice(-6).toUpperCase()}` : "ORD"))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusBadge(trackedReturn.status, trackedReturn.dispute)}
                  </div>
                </div>

                {/* Returned Item */}
                <div className="flex items-start gap-4 mb-6">
                  <div className="size-16 rounded-lg bg-gray-100 dark:bg-muted border border-gray-200 dark:border-border overflow-hidden flex-shrink-0">
                    <img
                      src={
                        trackedReturn.items?.[0]?.productId?.images?.[0] ||
                        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800"
                      }
                      alt="Returned product"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-gray-900 dark:text-white text-base truncate">
                      {trackedReturn.items?.[0]?.productId?.title || "Returned Product"}
                    </h4>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-1">
                      Reason: {trackedReturn.reason || trackedReturn.items?.[0]?.reason || "Not specified"}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 mt-2 text-xs">
                      <span className="font-medium text-orange-600 dark:text-orange-400">
                        Refund Amount: AED {Number(trackedReturn.refundAmount || 0).toFixed(2)}
                      </span>
                      {trackedReturn.refundMethod && (
                        <span className="text-gray-500">via {trackedReturn.refundMethod}</span>
                      )}
                      {(trackedReturnShipment?.awbNumber || trackedReturn.tracking) && (
                        <span className="font-mono bg-gray-100 dark:bg-muted px-2 py-0.5 rounded text-gray-700 dark:text-gray-300">
                          SkyNet AWB: {trackedReturnShipment?.awbNumber || trackedReturn.tracking}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live SkyNet UAE Return Pickup Courier Card */}
                {(trackedReturnShipment?.awbNumber || trackedReturn.shipment?.awbNumber) && (
                  <div className="mb-4 p-3.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Truck className="size-4 text-blue-600 dark:text-blue-400" />
                        <span className="font-semibold text-blue-900 dark:text-blue-200">
                          SkyNet UAE Return Pickup ({trackedReturnShipment?.serviceCode || trackedReturn.shipment?.serviceCode || "EDOR"})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleRefreshReturnCourier}
                        disabled={refreshingCourier}
                        className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {refreshingCourier ? "Syncing..." : "Refresh Live Tracking"}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-blue-900/90 dark:text-blue-200/90">
                      <span>
                        AWB: <strong className="font-mono">{trackedReturnShipment?.awbNumber || trackedReturn.shipment?.awbNumber}</strong>
                      </span>
                      <span>
                        Courier Status: <strong>{trackedReturnShipment?.deliveryStatus || trackedReturn.shipment?.shipmentStatus || trackedReturn.deliveryStatus}</strong>
                      </span>
                    </div>
                    {Array.isArray(trackedReturnShipment?.trackingHistory) && trackedReturnShipment.trackingHistory.length > 0 && (
                      <div className="pt-2 border-t border-blue-200/70 dark:border-blue-800/60 space-y-1">
                        {trackedReturnShipment.trackingHistory.slice(-3).reverse().map((ev: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-blue-950 dark:text-blue-100">
                              <strong>{ev.status || ev.normalizedStatus}</strong> — {ev.description || ev.providerDescription}
                              {ev.location ? ` (${ev.location})` : ""}
                            </span>
                            <span className="text-[10px] text-blue-700/80 dark:text-blue-300/80 shrink-0">
                              {ev.eventAt ? new Date(ev.eventAt).toLocaleString() : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Progress Steps */}
                <div className="bg-gray-50 dark:bg-card/60 rounded-lg p-4 border border-transparent dark:border-border">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
                    <div className="flex flex-col items-center">
                      <div className="size-7 rounded-full bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300 flex items-center justify-center font-bold mb-1">
                        ✓
                      </div>
                      <span className="font-medium text-foreground">Requested</span>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(trackedReturn.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <div
                        className={`size-7 rounded-full flex items-center justify-center font-bold mb-1 ${
                          isTrackedApproved
                            ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                            : isTrackedRejected
                            ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                        }`}
                      >
                        {isTrackedApproved ? "✓" : isTrackedRejected ? "✕" : "•"}
                      </div>
                      <span className="font-medium text-foreground">
                        {trackedState === "dispute_rejected"
                          ? "Dispute Rejected"
                          : isTrackedRejected
                          ? "Rejected"
                          : isTrackedDisputePending
                          ? "Dispute Review"
                          : trackedState === "dispute_approved"
                          ? "Dispute Approved"
                          : isTrackedApproved
                          ? "Approved"
                          : "Reviewing"}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <div
                        className={`size-7 rounded-full flex items-center justify-center font-bold mb-1 ${
                          isTrackedRejected
                            ? "bg-gray-200 text-gray-400 dark:bg-muted dark:text-muted-foreground opacity-60"
                            : trackedReturn.deliveryStatus === "Delivered" ||
                              trackedReturn.deliveryStatus === "Delivered to Warehouse" ||
                              trackedState === "refunded"
                            ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                            : isTrackedApproved && trackedReturn.deliveryStatus === "In Transit"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            : "bg-gray-200 text-gray-500 dark:bg-muted dark:text-muted-foreground"
                        }`}
                      >
                        <Truck className="size-3.5" />
                      </div>
                      <span className="font-medium text-foreground">
                        {isTrackedRejected ? "Cancelled" : (trackedReturn.deliveryStatus || "Pickup Pending")}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <div
                        className={`size-7 rounded-full flex items-center justify-center font-bold mb-1 ${
                          trackedState === "refunded"
                            ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                            : isTrackedRejected
                            ? "bg-gray-200 text-gray-400 dark:bg-muted dark:text-muted-foreground opacity-60"
                            : "bg-gray-200 text-gray-500 dark:bg-muted dark:text-muted-foreground"
                        }`}
                      >
                        <DollarSign className="size-3.5" />
                      </div>
                      <span className="font-medium text-foreground">
                        {trackedState === "refunded"
                          ? "Refund Paid"
                          : isTrackedRejected
                          ? "Not Eligible"
                          : "Refund"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status Detail Banner — strictly consistent with trackedState */}
                {(trackedReturn.isForce || trackedReturn.tag?.includes("Force") || trackedReturn.type?.includes("Force")) ? (
                  <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800">
                    <div className="flex items-start gap-2.5">
                      <RotateCcw className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <h5 className="font-semibold text-amber-900 dark:text-amber-200 text-sm">Force Return Initiated by Administrator</h5>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300">
                            Admin Action
                          </span>
                        </div>
                        <p className="text-xs text-amber-950 dark:text-amber-100">
                          <b>Admin Reason:</b> {trackedReturn.reason || "Return initiated directly by administrator."}
                        </p>
                        {trackedReturn.adminNotes && (
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            <b>Admin Notes:</b> {trackedReturn.adminNotes}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : isTrackedDisputePending ? (
                  <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <h5 className="font-semibold text-amber-900 dark:text-amber-200 text-sm">Dispute Under Review</h5>
                        <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                          <b>Your Appeal Reason:</b> {trackedReturn.dispute?.reason || "Dispute submitted for senior review."}
                        </p>
                        {trackedReturn.adminNotes && (
                          <p className="text-xs text-amber-700/90 dark:text-amber-400/90 mt-1">
                            <b>Previous Admin Note:</b> {trackedReturn.adminNotes}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : isTrackedRejected ? (
                  <div className="mt-4 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="size-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <h5 className="font-semibold text-red-900 dark:text-red-300 text-sm">
                          {trackedState === "dispute_rejected" ? "Return Dispute Rejected" : "Return Request Rejected"}
                        </h5>
                        <p className="text-xs text-red-700 dark:text-red-400 mt-1">
                          <b>Reason from Admin:</b> {trackedReturn.adminNotes || "Return could not be accepted under standard terms."}
                        </p>
                        {!trackedReturn.dispute?.isDisputed && (
                          <div className="mt-3">
                            <Button
                              size="sm"
                              onClick={() => openDisputeModal(trackedReturn)}
                              className="bg-red-600 hover:bg-red-700 text-white font-medium text-xs shadow-sm"
                            >
                              Apply for Dispute / Appeal
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : trackedState === "refunded" ? (
                  <div className="mt-4 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <h5 className="font-semibold text-emerald-900 dark:text-emerald-300 text-sm">Refund Completed</h5>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                          AED {Number(trackedReturn.refundAmount || 0).toFixed(2)} refunded via {trackedReturn.refundMethod || "Original Payment Method"}.
                          {trackedReturn.adminNotes ? ` (${trackedReturn.adminNotes})` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : isTrackedApproved ? (
                  <div className="mt-4 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <h5 className="font-semibold text-emerald-900 dark:text-emerald-300 text-sm">
                          {trackedState === "dispute_approved" ? "Return Dispute Approved" : "Return Request Approved"}
                        </h5>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                          <b>Approval Instructions:</b> {trackedReturn.adminNotes || "Return request has been approved. Package will be collected by our courier partner."}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </Card>

        {/* User's Recent Returns (If logged in) */}
        {myReturns.length > 0 && (
          <div className="mb-16">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold text-foreground">Your Return Requests</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Active and past returns associated with your account
                </p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/account">View in Account</Link>
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myReturns.map((item) => (
                <Card key={item._id} className="p-5 border shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-mono text-muted-foreground">
                        RET-{item._id?.slice(-5)?.toUpperCase()}
                      </span>
                      {getStatusBadge(item.status, item.dispute)}
                    </div>
                    <h4 className="font-semibold text-foreground text-sm line-clamp-1 mb-1">
                      {item.items?.[0]?.productId?.title || "Returned Product"}
                    </h4>
                    <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                      Reason: {item.reason || item.items?.[0]?.reason || "Return requested"}
                    </p>
                    {item.status === "rejected" && (
                      <div className="mt-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                        <p className="text-[11px] text-red-700 dark:text-red-300">
                          <b>Rejection Reason:</b> {item.adminNotes || "Rejected by administrator"}
                        </p>
                        {!item.dispute?.isDisputed ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => openDisputeModal(item)}
                            className="mt-2 h-7 px-2.5 text-[11px] w-full"
                          >
                            Apply for Dispute / Appeal
                          </Button>
                        ) : (
                          <span className="inline-block mt-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-900/40">
                            Dispute: {item.dispute.status}
                          </span>
                        )}
                      </div>
                    )}
                    {(item.isForce || item.tag?.includes("Force") || item.type?.includes("Force")) ? (
                      <div className="mt-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                          <RotateCcw className="size-3 text-amber-600" />
                          <span>Force Return (Admin Action)</span>
                        </div>
                        <p className="text-[11px] text-amber-950 dark:text-amber-100">
                          <b>Reason:</b> {item.reason || "Return initiated by admin"}
                        </p>
                        {item.adminNotes && (
                          <p className="text-[10px] text-amber-800 dark:text-amber-300">
                            <b>Notes:</b> {item.adminNotes}
                          </p>
                        )}
                      </div>
                    ) : item.status === "approved" ? (
                      <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          <b>Approval Note:</b> {item.adminNotes || "Return approved by admin. Pickup will be arranged."}
                        </p>
                      </div>
                    ) : null}
                  </div>
                  <div className="border-t pt-3 mt-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-orange-600">
                      AED {Number(item.refundAmount || 0).toFixed(2)}
                    </span>
                    <button
                      onClick={() => {
                        setTrackQuery(item._id);
                        executeTrack(item._id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-xs text-[var(--primary-color)] hover:underline font-medium"
                    >
                      Track this &rarr;
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Policy Content (CMS Managed with Structured Fallback) */}
        {cmsPage?.content ? (
          <div className="mb-16">
            <CmsRichContent content={cmsPage.content} />
            <div className="mt-8 text-center">
              <Button className="bg-[var(--primary-color)] hover:bg-orange-600 text-white" size="lg" asChild>
                <Link href="/orders">Start a Return</Link>
              </Button>
            </div>
          </div>
        ) : (
        <>
        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          <Card className="p-6 text-center">
            <div className="text-4xl font-bold text-[var(--primary-color)] mb-2">30</div>
            <p className="text-muted-foreground">Day Return Window</p>
          </Card>
          <Card className="p-6 text-center">
            <div className="text-4xl font-bold text-[var(--primary-color)] mb-2">FREE</div>
            <p className="text-muted-foreground">Return Shipping Label</p>
          </Card>
          <Card className="p-6 text-center">
            <div className="text-4xl font-bold text-[var(--primary-color)] mb-2">5-7</div>
            <p className="text-muted-foreground">Days for Refund</p>
          </Card>
        </div>

        {/* Return Process */}
        <div className="mb-16">
          <h2 className="text-2xl font-bold text-foreground mb-6">
            How to Return an Item
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {returnProcess.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.step} className="p-6 relative">
                  <div className="absolute -top-3 -left-3 size-10 bg-[var(--primary-color)] rounded-full flex items-center justify-center text-inverse font-bold text-lg shadow-lg">
                    {item.step}
                  </div>
                  <Icon className="size-10 text-[var(--primary-color)] mb-4 mt-2" />
                  <h3 className="text-lg font-bold text-foreground mb-2">
                    {item.title}
                  </h3>
                  <p className="text-muted-foreground text-sm">
                    {item.description}
                  </p>
                </Card>
              );
            })}
          </div>
          <div className="mt-8 text-center">
            <Button className="bg-[var(--primary-color)] hover:bg-orange-600" size="lg" asChild>
              <Link href="/orders">Start a Return</Link>
            </Button>
          </div>
        </div>

        {/* Eligible vs Non-Eligible */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-16">
          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle className="size-8 text-green-600 dark:text-green-400" />
              <h3 className="text-xl font-bold text-foreground">
                Eligible for Return
              </h3>
            </div>
            <ul className="space-y-3">
              {eligibleItems.map((item, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 text-muted-foreground"
                >
                  <span className="text-green-600 dark:text-green-400 mt-0.5">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <XCircle className="size-8 text-red-600 dark:text-red-400" />
              <h3 className="text-xl font-bold text-foreground">
                Not Eligible for Return
              </h3>
            </div>
            <ul className="space-y-3">
              {nonEligibleItems.map((item, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 text-muted-foreground"
                >
                  <span className="text-red-600 dark:text-red-400 mt-0.5">✗</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Refund Methods */}
        <div className="mb-16">
          <h2 className="text-2xl font-bold text-foreground mb-6">
            Refund Options
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {refundMethods.map((method, index) => (
              <Card key={index} className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-foreground">
                    {method.method}
                  </h3>
                  {index === 1 && (
                    <Badge className="bg-green-600 hover:bg-green-600 text-inverse">
                      +10% Bonus
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="size-4 text-muted-foreground" />
                  <span className="font-semibold text-[var(--primary-color)]">{method.time}</span>
                </div>
                <p className="text-muted-foreground text-sm">
                  {method.description}
                </p>
              </Card>
            ))}
          </div>
        </div>

        {/* Return Shipping */}
        <div className="mb-16">
          <h2 className="text-2xl font-bold text-foreground mb-6">
            Return Shipping Information
          </h2>
          <Card className="p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="font-bold text-foreground mb-3">
                  Free Returns
                </h3>
                <p className="text-muted-foreground mb-4">
                  We provide a prepaid return shipping label for all eligible returns
                  within the United States. The return shipping cost will be deducted from
                  your refund.
                </p>
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                  <p className="text-sm text-blue-900 dark:text-blue-300">
                    <strong>Standard Return:</strong> AED 7.99 deducted from refund
                  </p>
                </div>
              </div>
              <div>
                <h3 className="font-bold text-foreground mb-3">
                  Defective Items
                </h3>
                <p className="text-muted-foreground mb-4">
                  If you received a defective, damaged, or wrong item, we'll cover the
                  full return shipping cost. Contact us immediately with photos of the
                  issue.
                </p>
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
                  <p className="text-sm text-green-900 dark:text-green-300">
                    <strong>Defective Returns:</strong> 100% free return shipping
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Exchange Policy */}
        <div className="mb-16">
          <h2 className="text-2xl font-bold text-foreground mb-6">
            Exchange Policy
          </h2>
          <Card className="p-8">
            <p className="text-muted-foreground mb-6">
              Want a different size or color? We make exchanges easy! Simply initiate a
              return and place a new order for the item you want. This ensures you get
              your new item as quickly as possible.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex gap-4">
                <AlertCircle className="size-6 text-[var(--primary-color)] flex-shrink-0 mt-1" />
                <div>
                  <h4 className="font-bold text-foreground mb-2">
                    Size Exchanges
                  </h4>
                  <p className="text-muted-foreground text-sm">
                    If you need a different size, we'll waive the return shipping fee and
                    ship your new size for free.
                  </p>
                </div>
              </div>
              <div className="flex gap-4">
                <AlertCircle className="size-6 text-[var(--primary-color)] flex-shrink-0 mt-1" />
                <div>
                  <h4 className="font-bold text-foreground mb-2">
                    Color/Style Exchanges
                  </h4>
                  <p className="text-muted-foreground text-sm">
                    Exchange for a different color or style of the same item at no
                    additional cost.
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
        </>
        )}

        {/* Editable FAQs (CMS-managed on Returns & Refunds page; hidden if disabled or empty) */}
        {(() => {
          if (cmsPage?.showFaqs === false) return null;
          const cmsPageFaqs = Array.isArray(cmsPage?.faqs)
            ? cmsPage.faqs.filter((f) => f?.question?.trim() || f?.answer?.trim())
            : null;
          const displayFaqs = cmsPageFaqs !== null ? cmsPageFaqs : faqs;
          if (!displayFaqs || displayFaqs.length === 0) return null;
          return (
            <Card className="p-8 bg-muted border-0">
              <h3 className="text-xl font-bold text-foreground mb-6">
                Frequently Asked Questions
              </h3>
              <div className="space-y-6">
                {displayFaqs.map((faq, idx) => (
                  <div key={idx}>
                    {faq.question && (
                      <h4 className="font-bold text-foreground mb-2">
                        {faq.question}
                      </h4>
                    )}
                    {faq.answer && (
                      <p className="text-muted-foreground whitespace-pre-line">
                        {faq.answer}
                      </p>
                    )}
                    {idx < displayFaqs.length - 1 && <Separator className="mt-6" />}
                  </div>
                ))}
              </div>
            </Card>
          );
        })()}

        {/* Contact Support */}
        <div className="mt-12 text-center">
          <h3 className="text-xl font-bold text-foreground mb-4">
            Need Help with Your Return?
          </h3>
          <p className="text-muted-foreground mb-6">
            Our customer service team is here to assist you with any questions
          </p>
          <Button variant="outline" size="lg" asChild>
            <Link href="/help-center">Contact Support</Link>
          </Button>
        </div>

        {/* Dispute Modal */}
        {selectedReturnForDispute && (
          <Dialog open={disputeModalOpen} onOpenChange={setDisputeModalOpen}>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-red-600">
                  <AlertCircle className="size-5" />
                  Submit Return Dispute / Appeal
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="p-3 bg-red-50 dark:bg-red-950/30 rounded-lg border border-red-200 dark:border-red-900/50 text-xs text-red-800 dark:text-red-300">
                  <p className="font-semibold mb-0.5">Admin's Original Rejection Reason:</p>
                  <p>{selectedReturnForDispute.adminNotes || "Return request was rejected."}</p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Select Dispute Reason *
                  </label>
                  <select
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-border bg-background focus:ring-1 focus:ring-orange-500 outline-none"
                  >
                    {DEFAULT_DISPUTE_REASONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                {disputeReason.startsWith("Other") && (
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1 block">
                      Custom Dispute Reason *
                    </label>
                    <input
                      type="text"
                      value={customDisputeReason}
                      onChange={(e) => setCustomDisputeReason(e.target.value)}
                      placeholder="State your specific dispute grounds..."
                      className="w-full text-xs p-2.5 rounded-lg border border-border bg-background outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Detailed Explanation (Optional)
                  </label>
                  <textarea
                    value={disputeDetails}
                    onChange={(e) => setDisputeDetails(e.target.value)}
                    placeholder="Explain why the return should be re-evaluated..."
                    rows={3}
                    className="w-full text-xs p-2.5 rounded-lg border border-border bg-background resize-none outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 flex items-center justify-between">
                    <span>Proof Images (Mandatory) <span className="text-red-500">*</span></span>
                    {uploadingDisputeImage && <span className="text-orange-500 animate-pulse font-normal">Uploading...</span>}
                  </label>
                  <div className="border-2 border-dashed border-border rounded-lg p-4 text-center cursor-pointer hover:border-orange-500 transition-colors">
                    <input
                      type="file"
                      accept={ALLOWED_USER_IMAGE_ACCEPT}
                      multiple
                      disabled={uploadingDisputeImage}
                      onChange={handleDisputeImageUpload}
                      id="disputeImageUpload"
                      className="hidden"
                    />
                    <label htmlFor="disputeImageUpload" className="cursor-pointer block">
                      <Upload className="size-6 text-muted-foreground mx-auto mb-1" />
                      <p className="text-xs font-medium text-foreground">Click to upload dispute proof photo(s) *</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        JPG, PNG, WebP up to {MAX_USER_IMAGE_SIZE_MB}MB each · At least 1 photo required
                      </p>
                    </label>
                  </div>

                  {disputeImages.length > 0 && (
                    <div className="flex gap-2 flex-wrap mt-2">
                      {disputeImages.map((img, i) => (
                        <div key={i} className="relative size-14 rounded border overflow-hidden group">
                          <img src={img} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setDisputeImages(prev => prev.filter((_, idx) => idx !== i))}
                            className="absolute top-0.5 right-0.5 size-4 bg-red-600 text-white rounded-full flex items-center justify-center opacity-80 hover:opacity-100"
                          >
                            <X className="size-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <Button variant="outline" size="sm" onClick={() => setDisputeModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    disabled={submittingDispute || uploadingDisputeImage || disputeImages.length === 0}
                    onClick={handleSubmitDispute}
                    className="bg-red-600 hover:bg-red-700 text-white font-medium"
                  >
                    {submittingDispute ? "Submitting..." : "Submit Dispute"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
