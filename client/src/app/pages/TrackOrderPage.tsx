"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Badge } from "../components/ui/badge";
import { Separator } from "../components/ui/separator";
import {
  Package,
  Truck,
  CheckCircle2,
  MapPin,
  Calendar,
  Clock,
  Phone,
  Mail,
  Search,
  ArrowLeft,
  Box,
  Home,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { ordersApi } from "@/services/api";
import { useRealtimeCustomerOrders } from "../contexts/SocketContext";

function formatOrderStatusLabel(rawStatus: string): string {
  const s = (rawStatus || "processing").toLowerCase().trim();
  const map: Record<string, string> = {
    pending: "Order Placed",
    placed: "Order Placed",
    confirmed: "Confirmed",
    processing: "Processing",
    packed: "Processing",
    shipped: "Shipped",
    in_transit: "In Transit",
    "in transit": "In Transit",
    out_for_delivery: "Out for Delivery",
    "out for delivery": "Out for Delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
    canceled: "Cancelled",
    returned: "Returned",
    refunded: "Refunded",
    exchange: "Exchange",
  };
  return (
    map[s] ||
    s.replace(/(^|_)(\w)/g, (_, sep, ch) => `${sep ? " " : ""}${ch.toUpperCase()}`)
  );
}

function getStageIndex(rawStatus: string): number {
  const s = (rawStatus || "").toLowerCase().trim();
  if (s === "delivered" || s === "returned" || s === "refunded" || s === "exchange") return 4;
  if (s === "out_for_delivery" || s === "out for delivery") return 3;
  if (s === "shipped" || s === "in_transit" || s === "in transit") return 2;
  if (s === "processing" || s === "confirmed" || s === "packed") return 1;
  return 0; // pending / placed
}

export function TrackOrderPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderFromUrl = searchParams.get("order") || searchParams.get("track") || "";

  const [orderNumber, setOrderNumber] = useState(orderFromUrl || "");
  const [trackingData, setTrackingData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const performTracking = useCallback(async (targetNum: string) => {
    const cleanNum = targetNum.trim();
    if (!cleanNum) {
      toast.error("Please enter an order number");
      return;
    }

    setLoading(true);
    try {
      const order: any = await ordersApi.getById(cleanNum);
      if (order && (order._id || order.orderNumber)) {
        const rawStatus = String(order.orderStatus || order.status || "pending").toLowerCase().trim();
        const displayStatus = formatOrderStatusLabel(rawStatus);
        const isCancelled = rawStatus === "cancelled" || rawStatus === "canceled";
        const stageIndex = getStageIndex(rawStatus);

        const addr = order.address || order.shippingAddress || {};
        const city = addr.city || "";
        const state = addr.state || "";
        const zip = addr.pincode || addr.zipCode || addr.postalCode || "";
        const street = addr.street || addr.addressLine1 || "";
        const country = addr.country || "";
        const phone = addr.phone || addr.phoneNumber || order.user?.phone || "";
        const email = order.user?.email || "";
        const recipientName =
          addr.fullName ||
          [addr.firstName, addr.lastName].filter(Boolean).join(" ") ||
          addr.name ||
          order.user?.name ||
          "Customer";

        const cityStateLine = [city, state, zip].filter(Boolean).join(", ");
        const destinationLabel = [city, state || country].filter(Boolean).join(", ") || "Destination";

        const createdDate = order.createdAt ? new Date(order.createdAt) : null;
        const updatedDate = order.updatedAt ? new Date(order.updatedAt) : null;
        const deliveredDate = order.deliveredAt ? new Date(order.deliveredAt) : null;

        const formatDate = (d: Date | null) => (d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString() : "");
        const formatTime = (d: Date | null) =>
          d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

        const timeline = isCancelled
          ? [
              {
                status: "Order Placed",
                description: "Your order was placed",
                location: "Storefront",
                date: formatDate(createdDate),
                time: formatTime(createdDate),
                completed: true,
                current: false,
                cancelled: false,
              },
              {
                status: "Order Cancelled",
                description: order.cancellationReason || "This order has been cancelled",
                location: "Fulfillment Center",
                date: formatDate(order.cancelledAt ? new Date(order.cancelledAt) : updatedDate),
                time: formatTime(order.cancelledAt ? new Date(order.cancelledAt) : updatedDate),
                completed: true,
                current: true,
                cancelled: true,
              },
            ]
          : [
              {
                status: "Order Placed",
                description: "Your order has been confirmed",
                location: "Storefront",
                date: formatDate(createdDate),
                time: formatTime(createdDate),
                completed: stageIndex >= 0,
                current: stageIndex === 0,
              },
              {
                status: "Processing",
                description: "Order is being prepared and packed",
                location: "Fulfillment Center",
                date: stageIndex >= 1 ? formatDate(updatedDate || createdDate) : "",
                time: stageIndex === 1 ? formatTime(updatedDate) : "",
                completed: stageIndex >= 1,
                current: stageIndex === 1,
              },
              {
                status: "Shipped",
                description: "Package has been handed over to courier",
                location: order.carrier || "Courier Hub",
                date: stageIndex >= 2 ? formatDate(updatedDate) : "",
                time: stageIndex === 2 ? formatTime(updatedDate) : "",
                completed: stageIndex >= 2,
                current: stageIndex === 2,
              },
              {
                status: "Out for Delivery",
                description: "Driver is delivering your package",
                location: city || "Local Courier Center",
                date: stageIndex >= 3 ? formatDate(deliveredDate || updatedDate) : "",
                time: stageIndex === 3 ? formatTime(updatedDate) : "",
                completed: stageIndex >= 3,
                current: stageIndex === 3,
              },
              {
                status: "Delivered",
                description: "Package was delivered successfully",
                location: destinationLabel,
                date: stageIndex >= 4 ? formatDate(deliveredDate || updatedDate) : "",
                time: stageIndex >= 4 ? formatTime(deliveredDate || updatedDate) : "",
                completed: stageIndex >= 4,
                current: stageIndex >= 4,
              },
            ];

        const estimatedDeliveryLabel = isCancelled
          ? "Cancelled"
          : stageIndex >= 4
          ? `Delivered${deliveredDate ? ` on ${formatDate(deliveredDate)}` : ""}`
          : order.estimatedDelivery
          ? formatDate(new Date(order.estimatedDelivery))
          : order.estimatedDeliveryDate || "In 2-4 business days";

        setTrackingData({
          rawId: order._id,
          orderNumber: order.orderNumber || order._id,
          rawStatus,
          status: displayStatus,
          currentLocation: stageIndex >= 4 ? destinationLabel : city ? `${city}${state ? `, ${state}` : ""}` : "Fulfillment Center",
          estimatedDelivery: estimatedDeliveryLabel,
          orderDate: formatDate(createdDate),
          trackingNumber: order.trackingNumber || `TRK-${(order._id || cleanNum).toString().slice(-8).toUpperCase()}`,
          carrier: order.carrier || "Standard Shipping",
          items: (order.items || []).map((item: any, idx: number) => ({
            id: item.productId?._id || item.productId || item._id || idx,
            name: item.title || item.productId?.title || item.name || "Product",
            quantity: item.quantity || 1,
            image:
              item.image ||
              item.variant?.image ||
              item.productId?.images?.[0] ||
              "https://placehold.co/100x100?text=Product",
          })),
          shippingAddress: {
            name: recipientName,
            street,
            cityStateLine,
            country,
            phone,
            email,
          },
          timeline,
        });
      } else {
        toast.error("Order not found. Please verify the order number.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to find order details");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (orderFromUrl) {
      setOrderNumber(orderFromUrl);
      performTracking(orderFromUrl);
    }
  }, [orderFromUrl, performTracking]);

  // Live refresh if admin updates status of the tracked order
  useRealtimeCustomerOrders({
    onStatusChanged: (updated) => {
      if (!trackingData) return;
      const matches =
        String(updated?.orderNumber || "").toUpperCase() === String(trackingData.orderNumber || "").toUpperCase() ||
        String(updated?._id || updated?.orderId || "") === String(trackingData.rawId || "");
      if (matches) {
        performTracking(trackingData.orderNumber);
      }
    },
    onCancelled: (cancelled) => {
      if (!trackingData) return;
      const matches =
        String(cancelled?.orderNumber || "").toUpperCase() === String(trackingData.orderNumber || "").toUpperCase() ||
        String(cancelled?._id || cancelled?.orderId || "") === String(trackingData.rawId || "");
      if (matches) {
        performTracking(trackingData.orderNumber);
      }
    },
  });

  const handleTrackOrder = async () => {
    performTracking(orderNumber);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleTrackOrder();
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "delivered":
        return "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800";
      case "out for delivery":
        return "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800";
      case "shipped":
      case "in transit":
        return "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800";
      case "processing":
      case "confirmed":
        return "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800";
      case "cancelled":
        return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800";
      default:
        return "bg-muted text-muted-foreground border-gray-200 dark:border-gray-700";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:bg-transparent dark:from-transparent dark:via-transparent dark:to-transparent">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 dark:from-blue-900 dark:to-blue-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <Button
            variant="ghost"
            onClick={() => router.back()}
            className="text-white hover:bg-white/20 mb-4"
          >
            <ArrowLeft className="size-4 mr-2" />
            Back
          </Button>
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-white/20 rounded-xl">
              <Package className="size-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white">Track Your Order</h1>
              <p className="text-blue-100 mt-2">
                Enter your order number to get real-time tracking updates
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Search Section */}
        <Card className="p-6 mb-8 bg-card">
          <Label htmlFor="orderNumber" className="text-lg font-semibold mb-4 block">
            Enter Order Number
          </Label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Input
                id="orderNumber"
                placeholder="e.g., ORD-2026-123456"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                onKeyDown={handleKeyPress}
                className="h-12 sm:h-14 text-base sm:text-lg"
              />
            </div>
            <Button
              size="lg"
              onClick={handleTrackOrder}
              disabled={loading}
              className="h-12 sm:h-14 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white px-8"
            >
              <Search className="size-5 mr-2" />
              {loading ? "Tracking..." : "Track Order"}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground mt-3">
            You can find your order number in your WhatsApp order confirmation message or on the My Orders page
          </p>
        </Card>

        {/* Tracking Results */}
        {trackingData && (
          <div className="space-y-6">
            {/* Status Overview */}
            <Card className="p-6 bg-card">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    <h2 className="text-2xl font-bold text-foreground">
                      Order {trackingData.orderNumber}
                    </h2>
                    <Badge
                      className={getStatusColor(trackingData.status)}
                      variant="outline"
                    >
                      {trackingData.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    {trackingData.currentLocation}
                  </p>
                </div>
                <div className="md:text-right">
                  <p className="text-sm text-muted-foreground mb-1">
                    {trackingData.rawStatus === "delivered" ? "Delivery Status" : "Estimated Delivery"}
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-[var(--primary-color)]">
                    {trackingData.estimatedDelivery}
                  </p>
                </div>
              </div>

              <Separator className="my-6" />

              {/* Carrier Info */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                  <Truck className="size-5 text-blue-600" />
                  <div>
                    <p className="text-xs text-muted-foreground">Carrier</p>
                    <p className="font-semibold text-foreground">{trackingData.carrier}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                  <Package className="size-5 text-blue-600" />
                  <div>
                    <p className="text-xs text-muted-foreground">Tracking Number</p>
                    <p className="font-semibold text-foreground text-sm font-mono">
                      {trackingData.trackingNumber}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                  <Calendar className="size-5 text-blue-600" />
                  <div>
                    <p className="text-xs text-muted-foreground">Order Date</p>
                    <p className="font-semibold text-foreground">{trackingData.orderDate}</p>
                  </div>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Timeline */}
              <div className="lg:col-span-2">
                <Card className="p-6 bg-card">
                  <h3 className="text-xl font-bold text-foreground mb-6">
                    Tracking Timeline
                  </h3>
                  <div className="space-y-4">
                    {trackingData.timeline.map((event: any, index: number) => (
                      <div key={index} className="flex gap-4">
                        {/* Timeline Line */}
                        <div className="flex flex-col items-center">
                          <div
                            className={`size-10 rounded-full flex items-center justify-center border-2 shrink-0 ${
                              event.cancelled
                                ? "bg-red-600 border-red-600"
                                : event.current && trackingData.rawStatus !== "delivered"
                                ? "bg-blue-600 border-blue-600"
                                : event.completed
                                ? "bg-green-600 border-green-600"
                                : "bg-muted border-border"
                            }`}
                          >
                            {event.cancelled ? (
                              <XCircle className="size-5 text-white" />
                            ) : event.completed ? (
                              <CheckCircle2 className="size-5 text-white" />
                            ) : (
                              <div className="size-3 rounded-full bg-background" />
                            )}
                          </div>
                          {index < trackingData.timeline.length - 1 && (
                            <div
                              className={`w-0.5 flex-1 min-h-12 ${
                                event.completed && trackingData.timeline[index + 1]?.completed
                                  ? trackingData.timeline[index + 1]?.cancelled
                                    ? "bg-red-500"
                                    : "bg-green-600"
                                  : "bg-border"
                              }`}
                            />
                          )}
                        </div>

                        {/* Event Details */}
                        <div className="flex-1 pb-6">
                          <div
                            className={`p-4 rounded-xl border-2 ${
                              event.cancelled
                                ? "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800"
                                : event.current && trackingData.rawStatus === "delivered"
                                ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800"
                                : event.current
                                ? "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800"
                                : event.completed
                                ? "bg-muted border-gray-200 dark:border-gray-700"
                                : "bg-muted border-gray-200 dark:border-gray-700 opacity-50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <h4 className="font-bold text-foreground">
                                {event.status}
                              </h4>
                              {event.current && (
                                <Badge
                                  className={
                                    event.cancelled
                                      ? "bg-red-600 text-white"
                                      : trackingData.rawStatus === "delivered"
                                      ? "bg-green-600 text-white"
                                      : "bg-blue-600 text-white"
                                  }
                                >
                                  {event.cancelled
                                    ? "Cancelled"
                                    : trackingData.rawStatus === "delivered"
                                    ? "Completed"
                                    : "Current"}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mb-2">
                              {event.description}
                            </p>
                            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                              {event.location && (
                                <span className="flex items-center gap-1">
                                  <MapPin className="size-3" />
                                  {event.location}
                                </span>
                              )}
                              {event.date && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="size-3" />
                                  {event.date}
                                </span>
                              )}
                              {event.time && (
                                <span className="flex items-center gap-1">
                                  <Clock className="size-3" />
                                  {event.time}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                {/* Order Items */}
                <Card className="p-6 bg-card">
                  <h3 className="font-bold text-foreground mb-4">Order Items</h3>
                  <div className="space-y-3">
                    {trackingData.items.map((item: any, idx: number) => (
                      <div
                        key={`${item.id}-${idx}`}
                        className="flex items-center gap-3 p-3 bg-muted rounded-lg"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="size-16 object-cover rounded bg-white"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-foreground truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Qty: {item.quantity}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Shipping Address */}
                <Card className="p-6 bg-card">
                  <h3 className="font-bold text-foreground mb-4 flex items-center gap-2">
                    <Home className="size-5 text-[var(--primary-color)]" />
                    Shipping Address
                  </h3>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p className="font-semibold text-foreground">
                      {trackingData.shippingAddress.name}
                    </p>
                    {trackingData.shippingAddress.street && (
                      <p>{trackingData.shippingAddress.street}</p>
                    )}
                    {trackingData.shippingAddress.cityStateLine && (
                      <p>{trackingData.shippingAddress.cityStateLine}</p>
                    )}
                    {trackingData.shippingAddress.country && (
                      <p>{trackingData.shippingAddress.country}</p>
                    )}
                    {(trackingData.shippingAddress.phone || trackingData.shippingAddress.email) && (
                      <Separator className="my-3" />
                    )}
                    {trackingData.shippingAddress.phone && (
                      <p className="flex items-center gap-2">
                        <Phone className="size-4 text-[var(--primary-color)] shrink-0" />
                        <span>{trackingData.shippingAddress.phone}</span>
                      </p>
                    )}
                    {trackingData.shippingAddress.email && (
                      <p className="flex items-center gap-2">
                        <Mail className="size-4 text-[var(--primary-color)] shrink-0" />
                        <span className="break-all">{trackingData.shippingAddress.email}</span>
                      </p>
                    )}
                  </div>
                </Card>

                {/* Actions */}
                <Card className="p-6 bg-gradient-to-br from-[var(--primary-color)]/10 to-orange-500/10 dark:from-[var(--primary-color)]/20 dark:to-orange-500/20 border-2 border-[var(--primary-color)]/30">
                  <h3 className="font-bold text-foreground mb-4">Need Help?</h3>
                  <div className="space-y-2">
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => router.push("/help-center")}
                    >
                      <Package className="size-4 mr-2" />
                      Contact Support
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => router.push("/orders")}
                    >
                      <Box className="size-4 mr-2" />
                      View All Orders
                    </Button>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
