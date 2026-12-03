"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Separator } from "../components/ui/separator";
import { Checkbox } from "../components/ui/checkbox";
import { Badge } from "../components/ui/badge";
import { Package, Truck, CheckCircle2, Tag, Percent, Check, X, MapPin, Building2, Briefcase, Home } from "lucide-react";
import { toast } from "sonner";
import { PaymentGateway } from "../components/PaymentGateway";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import { paymentsApi, ordersApi, addressesApi, settingsApi, couponsApi, referralsApi } from "@/services/api";
import { StripePaymentModal } from "../components/StripePaymentModal";

export function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clearCart } = useCart();
  const { user } = useAuth();

  const [firstName, setFirstName] = useState(user?.name?.split(" ")[0] || "");
  const [lastName, setLastName] = useState(user?.name?.split(" ").slice(1).join(" ") || "");
  const [email, setEmail] = useState(user?.email || "");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState("");
  const [addressType, setAddressType] = useState<"Home" | "Office" | "Commercial" | "Other">("Home");
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [saveAddressToProfile, setSaveAddressToProfile] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [codEnabled, setCodEnabled] = useState(true);
  const [codCharge, setCodCharge] = useState(0);
  const [hasGlobalCodCharge, setHasGlobalCodCharge] = useState(false);
  const [shippingOn, setShippingOn] = useState(true);
  const [shippingCharge, setShippingCharge] = useState(10);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(100);
  const [taxRate, setTaxRate] = useState(0);

  // Stripe Modal state
  const [stripeModalOpen, setStripeModalOpen] = useState(false);
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  const [stripeOrderId, setStripeOrderId] = useState<string | null>(null);

  // Coupon state
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    discountType?: string;
    discountValue?: number;
    applicableType?: string;
    targetName?: string;
    couponType?: string;
    description?: string;
    usageLimit?: number;
    usedCount?: number;
    maxUsesPerUser?: number;
  } | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  // Referral Points & Product Referral Discount state
  const [availablePoints, setAvailablePoints] = useState(0);
  const [useReferralPoints, setUseReferralPoints] = useState(false);
  const [customPointsInput, setCustomPointsInput] = useState<string>("");
  const [referralSettings, setReferralSettings] = useState<{
    productEnabled?: boolean;
    productCustomerDiscountType?: string;
    productCustomerDiscountValue?: number;
  } | null>(null);

  // Collect valid non-self product referral codes strictly from cart items added via a referral link
  const activeProductReferrals = useMemo(() => {
    const map: Record<string, string> = {};
    const myCode = user?.referralCode?.toUpperCase().trim() || "";
    for (const item of items) {
      const clean = (item.productReferralCode || "").toUpperCase().trim();
      if (clean && clean !== myCode) {
        map[item.id] = clean;
      }
    }
    return map;
  }, [items, user?.referralCode]);

  const productReferralCustomerDiscount = useMemo(() => {
    if (!referralSettings || referralSettings.productEnabled === false) return 0;
    const val = Number(referralSettings.productCustomerDiscountValue) || 0;
    if (val <= 0) return 0;
    const isPercent = String(referralSettings.productCustomerDiscountType || "Percentage (%)")
      .toLowerCase()
      .includes("percent");
    let sum = 0;
    for (const item of items) {
      if (activeProductReferrals[item.id]) {
        const itemTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
        sum += isPercent ? (itemTotal * val) / 100 : Math.min(val * (Number(item.quantity) || 1), itemTotal);
      }
    }
    return Math.round(sum * 100) / 100;
  }, [items, activeProductReferrals, referralSettings]);

  const shipping = shippingOn ? (subtotal >= freeShippingThreshold ? 0 : shippingCharge) : 0;
  const codDeliveryCharge = paymentMethod === "cod"
    ? hasGlobalCodCharge ? codCharge : items.reduce((sum, item) => sum + (item.deliveryCharge || 0) * item.quantity, 0)
    : 0;
  const couponDiscount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const effectiveCouponDiscount = Math.min(couponDiscount, subtotal);
  const totalProductDiscount = Math.min(subtotal, Math.round((effectiveCouponDiscount + productReferralCustomerDiscount) * 100) / 100);
  const productAfterCoupon = Math.max(0, subtotal - totalProductDiscount);
  const tax = taxRate > 0 ? Math.round(((productAfterCoupon * taxRate) / 100) * 100) / 100 : 0;
  const rawBeforeReferral = productAfterCoupon + shipping + codDeliveryCharge + tax;

  const pointsToUse = useReferralPoints
    ? Math.min(availablePoints, Math.max(0, parseInt(customPointsInput || "0", 10) || 0))
    : 0;
  const referralPointsDiscount = Math.min(pointsToUse, rawBeforeReferral);
  const total = Math.max(0, rawBeforeReferral - referralPointsDiscount);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) {
      toast.error("Please enter a coupon code");
      return;
    }
    setIsApplyingCoupon(true);
    try {
      const res = await couponsApi.validate(couponCode.trim(), subtotal, items);
      if (res && res.valid) {
        setAppliedCoupon({
          code: couponCode.trim().toUpperCase(),
          discountAmount: res.discountAmount || 0,
          discountType: res.discountType,
          discountValue: res.discountValue,
          applicableType: res.applicableType,
          targetName: res.targetName,
          couponType: res.couponType,
          description: res.description,
          usageLimit: res.usageLimit,
          usedCount: res.usedCount,
          maxUsesPerUser: res.maxUsesPerUser,
        });
        toast.success(`Coupon "${couponCode.trim().toUpperCase()}" applied! Saved AED ${(res.discountAmount || 0).toFixed(2)}`);
      } else {
        toast.error(res?.message || "Invalid or expired coupon");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to validate coupon");
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    try {
      sessionStorage.removeItem("nashyol_applied_coupon");
    } catch {}
    toast.info("Coupon removed");
  };

  // Auto-apply coupon carried over from Cart or Product Detail page
  useEffect(() => {
    if (items.length === 0 || subtotal <= 0 || appliedCoupon) return;
    const savedCode = typeof window !== "undefined" ? sessionStorage.getItem("nashyol_applied_coupon") : null;
    if (!savedCode) return;

    setCouponCode(savedCode.toUpperCase());
    couponsApi
      .validate(savedCode, subtotal, items)
      .then((res) => {
        if (res && res.valid) {
          setAppliedCoupon({
            code: (res.code || savedCode).toUpperCase(),
            discountAmount: Number(res.discountAmount) || 0,
            discountType: res.discountType,
            discountValue: res.discountValue,
            applicableType: res.applicableType,
            targetName: res.targetName,
            couponType: res.couponType,
            description: res.description,
            usageLimit: res.usageLimit,
            usedCount: res.usedCount,
            maxUsesPerUser: res.maxUsesPerUser,
          });
        }
      })
      .catch(() => {});
  }, [subtotal, items.length]);

  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token && !user) {
      toast.error("Please log in to complete your purchase");
      router.push("/login?redirect=/checkout");
    }
  }, [user, router]);

  useEffect(() => {
    settingsApi.get()
      .then((settings: any) => {
        setCodEnabled(settings.codOn !== false);
        setHasGlobalCodCharge(settings.codCharge !== undefined);
        setCodCharge(Math.max(0, Number(settings.codCharge) || 0));
        setShippingOn(settings.shippingOn !== false);
        if (settings.shippingCharge !== undefined) {
          setShippingCharge(Math.max(0, Number(settings.shippingCharge) || 0));
        }
        if (settings.freeShippingThreshold !== undefined) {
          setFreeShippingThreshold(Math.max(0, Number(settings.freeShippingThreshold) || 0));
        }
        if (settings.taxRate !== undefined) {
          setTaxRate(Math.max(0, Number(settings.taxRate) || 0));
        }
      })
      .catch(() => undefined);

    referralsApi.getSettings()
      .then((refSet) => {
        if (refSet) setReferralSettings(refSet);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user) {
      referralsApi.stats()
        .then((res: any) => {
          if (res) {
            setAvailablePoints(Math.max(0, Number(res.points || res.referralPoints || res.walletBalance) || 0));
          }
        })
        .catch(() => {});

      if (user.name) {
        const parts = user.name.split(" ");
        setFirstName(parts[0] || "");
        setLastName(parts.slice(1).join(" ") || "");
      }
      if (user.email) {
        setEmail(user.email);
      }
      if (user.phone) {
        setPhone(user.phone);
      }

      // Fetch saved profile addresses Per Issues 22 & 40
      addressesApi.list()
        .then((items: any) => {
          if (Array.isArray(items) && items.length > 0) {
            setSavedAddresses(items);
            const saved = items.find((a: any) => a.isDefault) || items[0];
            if (saved && (saved.street || saved.city || saved.state || saved.pincode)) {
              setSelectedAddressId(saved._id || "default");
              const parts = (saved.fullName || "").trim().split(/\s+/).filter(Boolean);
              const fName = (saved.firstName || parts[0] || "").trim();
              const lName = (saved.lastName || parts.slice(1).join(" ") || "").trim();
              if (fName) setFirstName(fName);
              if (lName) setLastName(lName);
              if (saved.phone) setPhone(saved.phone);
              setAddress(saved.street || "");
              setCity(saved.city || "");
              setState(saved.state || "");
              setZip(saved.pincode || "");
              if (saved.type) setAddressType(saved.type);
              return;
            }
          }
          setAddress("");
          setCity("");
          setState("");
          setZip("");
        })
        .catch(() => {
          setAddress("");
          setCity("");
          setState("");
          setZip("");
        });
    } else {
      setAddress("");
      setCity("");
      setState("");
      setZip("");
    }
  }, [user]);

  const handleSelectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    if (addrId === "new") {
      setAddress("");
      setCity("");
      setState("");
      setZip("");
      return;
    }
    const found = savedAddresses.find((a: any) => (a._id || a.id) === addrId);
    if (found) {
      const parts = (found.fullName || "").trim().split(/\s+/).filter(Boolean);
      const fName = (found.firstName || parts[0] || "").trim();
      const lName = (found.lastName || parts.slice(1).join(" ") || "").trim();
      setFirstName(fName);
      setLastName(lName);
      if (found.phone) setPhone(found.phone);
      setAddress(found.street || "");
      setCity(found.city || "");
      setState(found.state || "");
      setZip(found.pincode || "");
      if (found.type) setAddressType(found.type);
    }
  };

  const validateShippingInfo = () => {
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("Please enter your full name");
      return false;
    }
    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid email address");
      return false;
    }
    if (!address.trim() || !city.trim() || !state.trim() || !zip.trim()) {
      toast.error("Please complete your shipping address");
      return false;
    }
    if (!phone.trim()) {
      toast.error("Please enter your phone number");
      return false;
    }
    if (!termsAccepted) {
      toast.error("Please accept the terms and conditions");
      return false;
    }
    return true;
  };

  const handlePaymentComplete = async (paymentData: any) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token && !user) {
      toast.error("Please log in to complete your purchase");
      router.push("/login?redirect=/checkout");
      return;
    }

    if (!validateShippingInfo()) return;

    setIsProcessing(true);
    try {
      if (user && saveAddressToProfile && selectedAddressId === "new") {
        addressesApi.add({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          fullName: `${firstName.trim()} ${lastName.trim()}`.trim(),
          phone,
          street: address,
          city,
          state,
          pincode: zip,
          type: addressType,
        }).catch(() => {});
      }

      const finalMethod = paymentData.method || paymentMethod || "card";

      if (finalMethod === "card") {
        try {
          const intentData = await paymentsApi.createIntentFromCart(
            appliedCoupon?.code,
            useReferralPoints && referralPointsDiscount > 0,
            referralPointsDiscount,
            activeProductReferrals
          );
          setStripeClientSecret(intentData.clientSecret);
          setStripeOrderId(null);
          setStripeModalOpen(true);
        } catch (err: any) {
          toast.error(err.message || "Failed to initialize secure checkout");
        }
        setIsProcessing(false);
        return;
      }

      // COD Flow — strictly use referral codes attached to cart items added via a product referral link
      const productReferrals: Record<string, string> = { ...activeProductReferrals };

      const orderData = {
        couponCode: appliedCoupon?.code || undefined,
        productReferrals,
        useReferralPoints: useReferralPoints && referralPointsDiscount > 0,
        referralPointsToUse: referralPointsDiscount,
        address: {
          fullName: `${firstName} ${lastName}`,
          phone,
          street: address,
          city,
          state,
          pincode: zip,
        },
        paymentId: "manual-payment",
        paymentMethod: "cod",
      };

      const result: any = await ordersApi.create(orderData);
      toast.success("Order placed successfully!");

      const placedOrder = {
        ...result,
        items: items.map(i => ({
          id: i.id,
          sku: i.sku,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          image: i.image,
          variant: i.variant,
        })),
        shippingAddress: orderData.address,
        productAmount: subtotal,
        codCharge: codDeliveryCharge,
        shippingCharge: shipping,
        taxRate: Number(result?.taxRate ?? taxRate) || 0,
        taxAmount: Number(result?.taxAmount ?? tax) || 0,
        couponCode: appliedCoupon?.code || result?.couponCode || "",
        couponDiscount: Number(result?.couponDiscount ?? effectiveCouponDiscount) || 0,
        productReferralDiscount: Number(result?.productReferralDiscount ?? productReferralCustomerDiscount) || 0,
        discountAmount: Number(result?.discountAmount ?? totalProductDiscount) || 0,
        referralDiscount: referralPointsDiscount || result?.referralDiscount || 0,
        pointsUsed: pointsToUse || result?.pointsUsed || referralPointsDiscount || 0,
        amount: Number(result?.totalAmount ?? total),
        totalAmount: Number(result?.totalAmount ?? total),
        paymentMethod: "cod",
        paymentStatus: "pending",
      };

      localStorage.setItem("lastOrder", JSON.stringify(placedOrder));
      try {
        sessionStorage.removeItem("nashyol_applied_coupon");
        items.forEach((it) => localStorage.removeItem("nashyol_pref_" + it.id));
      } catch {}
      clearCart();
      router.push("/order-success");
    } catch (err: any) {
      if (err.message?.includes("token") || err.message?.includes("authorized") || err.message?.includes("401")) {
        toast.error("Session expired. Please log in to complete your purchase");
        router.push("/login?redirect=/checkout");
      } else {
        toast.error(err.message || "Failed to place order");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="min-h-screen pt-24 pb-12 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Your cart is empty</h2>
          <Button onClick={() => router.push("/products")}>Go Shopping</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted dark:bg-transparent pt-20 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 bg-primary/10 rounded-xl">
            <CheckCircle2 className="size-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Checkout</h1>
            <p className="text-xs text-muted-foreground">Complete your order</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 space-y-4">
            {/* Shipping Information */}
            <Card className="p-4 sm:p-5 border-0 shadow-sm rounded-2xl bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 pb-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <Truck className="size-4 text-primary" />
                  <h2 className="text-lg font-bold text-foreground">Shipping Information</h2>
                </div>

                <div className="flex items-center gap-2">
                  {/* Saved Address Dropdown */}
                  {savedAddresses.length > 0 && (
                    <select
                      value={selectedAddressId}
                      onChange={(e) => handleSelectSavedAddress(e.target.value)}
                      className="text-xs bg-muted border border-border rounded-lg px-2.5 py-1.5 font-medium text-foreground cursor-pointer focus:ring-1 focus:ring-[var(--primary-color)]"
                    >
                      {savedAddresses.map((a: any) => (
                        <option key={a._id || a.id} value={a._id || a.id}>
                          {a.type || "Home"}: {a.street ? `${a.street.substring(0, 24)}...` : a.fullName}
                        </option>
                      ))}
                      <option value="new">+ Enter New Address</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSelectSavedAddress("new")}
                    className="text-xs font-semibold px-2.5 py-1.5 bg-orange-500/10 text-orange-600 hover:bg-orange-500 hover:text-white rounded-lg border border-orange-500/30 transition-all cursor-pointer whitespace-nowrap"
                  >
                    + Add New Address
                  </button>
                </div>
              </div>

              {/* Address Type Capsules - ONLY shown when adding a new address per user specification */}
              {selectedAddressId === "new" && (
                <div className="mb-4">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2 block">
                    Address Type
                  </Label>
                  <div className="grid grid-cols-4 gap-2">
                    {(["Home", "Office", "Commercial", "Other"] as const).map((type) => {
                      const active = addressType === type;
                      const Icon = type === "Home" ? Home : type === "Office" ? Briefcase : type === "Commercial" ? Building2 : MapPin;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setAddressType(type)}
                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                            active
                              ? "bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-sm"
                              : "bg-muted/50 hover:bg-muted text-foreground border-border/60"
                          }`}
                        >
                          <Icon className="size-3.5" />
                          <span>{type}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2.5">
                <div className="space-y-1">
                  <Label htmlFor="firstName" className="text-xs font-medium">First Name</Label>
                  <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Enter your first name" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lastName" className="text-xs font-medium">Last Name</Label>
                  <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Enter your last name" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label htmlFor="email" className="text-xs font-medium">Email Address</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label htmlFor="address" className="text-xs font-medium">Street Address</Label>
                  <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Enter your street address" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="city" className="text-xs font-medium">City</Label>
                  <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter your city" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="state" className="text-xs font-medium">State / Province</Label>
                  <Input id="state" value={state} onChange={(e) => setState(e.target.value)} placeholder="Enter your state" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="zip" className="text-xs font-medium">ZIP / Postal Code</Label>
                  <Input id="zip" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="Enter your zip code" className="h-9 text-xs rounded-lg border-border" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="phone" className="text-xs font-medium">Phone Number</Label>
                  <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Enter your phone number" className="h-9 text-xs rounded-lg border-border" />
                </div>
              </div>

              {user && selectedAddressId === "new" && (
                <div className="mt-3.5 flex items-center space-x-2 pt-2 border-t border-border">
                  <Checkbox
                    id="save-addr"
                    checked={saveAddressToProfile}
                    onCheckedChange={(checked) => setSaveAddressToProfile(!!checked)}
                  />
                  <Label htmlFor="save-addr" className="text-xs text-muted-foreground cursor-pointer">
                    Save this address to my profile for future orders
                  </Label>
                </div>
              )}
            </Card>

            {/* Payment Method */}
            <Card className="p-4 sm:p-5 border-0 shadow-sm rounded-2xl bg-card">
              <PaymentGateway
                amount={total}
                onPaymentComplete={handlePaymentComplete}
                onBeforePayment={validateShippingInfo}
                onPaymentMethodChange={setPaymentMethod}
                codEnabled={codEnabled}
                codCharge={hasGlobalCodCharge ? codCharge : items.reduce((sum, item) => sum + (item.deliveryCharge || 0) * item.quantity, 0)}
                disabled={!termsAccepted}
                termsAccepted={termsAccepted}
                onTermsChange={setTermsAccepted}
              />
            </Card>
          </div>

          {/* Order Summary */}
          <div className="space-y-4">
            <Card className="p-4 sm:p-5 border-0 shadow-sm rounded-2xl bg-card sticky top-20">
              <div className="flex items-center gap-2.5 mb-3.5">
                <Package className="size-4 text-primary" />
                <h2 className="text-lg font-bold text-foreground">Order Summary</h2>
              </div>

              <div className="space-y-3 mb-3 max-h-[30vh] overflow-y-auto pr-1.5 custom-scrollbar">
                {items.map((item) => (
                  <div key={`${item.id}-${item.sku}`} className="flex gap-3 items-center">
                    <div className="size-12 rounded-lg bg-muted overflow-hidden flex-shrink-0">
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-foreground truncate">{item.name}</h4>
                      <p className="text-[11px] text-muted-foreground">Qty: {item.quantity} × AED {item.price.toFixed(2)}</p>
                      {item.variant?.attributes && (
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {item.variant.attributes.map((a: any) => (
                            <span key={a.name} className="text-[9px] text-muted-foreground bg-muted px-1 py-0.2 rounded border border-border">{a.name}: {a.value}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-xs font-bold text-foreground">
                      AED {(item.price * item.quantity).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupon Code Section */}
              <div className="my-3 p-2.5 bg-muted/60 dark:bg-card rounded-xl border border-dashed border-border">
                <div className="flex items-center gap-1.5 mb-2">
                  <Tag className="size-3.5 text-[var(--primary-color)]" />
                  <span className="text-[11px] font-bold text-foreground uppercase tracking-wider">Have a Coupon Code?</span>
                </div>
                {appliedCoupon ? (
                  <div className="p-3 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1 bg-emerald-600 text-white rounded-full">
                          <Check className="size-3" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200 font-mono tracking-wider">
                            {appliedCoupon.code}
                          </span>
                          <span className="ml-2 text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-700">
                            {appliedCoupon.couponType || "Discount Coupon"}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveCoupon}
                        className="h-6 text-[11px] text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 px-2 rounded cursor-pointer"
                      >
                        <X className="size-3 mr-1" /> Remove
                      </Button>
                    </div>

                    {/* Detailed info under coupon input */}
                    <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/60 text-[11px] space-y-1.5">
                      <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                        <span className="font-medium">Discount Applied:</span>
                        <strong className="text-emerald-900 dark:text-emerald-100 font-bold">
                          -AED {appliedCoupon.discountAmount.toFixed(2)}
                          {appliedCoupon.discountType === "percentage" ? ` (${appliedCoupon.discountValue}% OFF)` : ""}
                        </strong>
                      </div>

                      <div className="flex items-start gap-1.5 text-emerald-800/90 dark:text-emerald-300/90">
                        <span className="font-semibold shrink-0">Applicability / Scope:</span>
                        <span className="font-medium">
                          {appliedCoupon.applicableType === "products" && (
                            <>🎯 Valid only for product: <strong>{appliedCoupon.targetName}</strong></>
                          )}
                          {appliedCoupon.applicableType === "category" && (
                            <>📁 Valid only for category: <strong>{appliedCoupon.targetName}</strong></>
                          )}
                          {appliedCoupon.applicableType === "subcategory" && (
                            <>📂 Valid only for subcategory: <strong>{appliedCoupon.targetName}</strong></>
                          )}
                          {(!appliedCoupon.applicableType || appliedCoupon.applicableType === "all") && (
                            <>🌐 Valid across all eligible products</>
                          )}
                        </span>
                      </div>

                      {appliedCoupon.maxUsesPerUser && (
                        <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 flex items-center justify-between pt-0.5">
                          <span>Usage: Max {appliedCoupon.maxUsesPerUser} use{appliedCoupon.maxUsesPerUser > 1 ? "s" : ""} per customer</span>
                          {appliedCoupon.usageLimit && (
                            <span>Total pool: {appliedCoupon.usageLimit} uses</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <Input
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="e.g. SAVE20"
                        className="h-8 text-xs uppercase tracking-wider bg-background border-border"
                        onKeyDown={(e) => e.key === "Enter" && handleApplyCoupon()}
                      />
                      <Button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={isApplyingCoupon || !couponCode.trim()}
                        className="h-8 px-3 text-xs font-semibold bg-[var(--primary-color)] hover:bg-orange-600 text-white shrink-0 cursor-pointer"
                      >
                        {isApplyingCoupon ? "..." : "Apply"}
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Product or category specific coupons will discount matching items only.
                    </p>
                  </div>
                )}
              </div>

              {/* Referral Points Section */}
              {availablePoints > 0 && (
                <div className="my-3 p-3 bg-orange-50 dark:bg-orange-950/20 rounded-xl border border-orange-200 dark:border-orange-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-foreground block">🎁 Apply Referral Points</span>
                      <span className="text-[10px] text-muted-foreground">
                        Available: <strong className="text-[var(--primary-color)]">{availablePoints} Pts</strong> (1 Pt = AED 1)
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={useReferralPoints}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUseReferralPoints(checked);
                        if (checked && (!customPointsInput || customPointsInput === "0")) {
                          setCustomPointsInput(String(Math.min(availablePoints, rawBeforeReferral)));
                        }
                      }}
                      className="size-4 text-[var(--primary-color)] rounded cursor-pointer accent-[var(--primary-color)]"
                    />
                  </div>

                  {useReferralPoints && (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <Input
                        type="number"
                        min={1}
                        max={availablePoints}
                        value={customPointsInput}
                        onChange={(e) => setCustomPointsInput(e.target.value)}
                        placeholder="Points"
                        className="h-8 text-xs bg-background border-border"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCustomPointsInput(String(Math.min(availablePoints, rawBeforeReferral)))}
                        className="h-8 text-[11px] shrink-0 font-medium border-orange-200 text-[var(--primary-color)] hover:bg-orange-100 px-2"
                      >
                        Max ({Math.min(availablePoints, rawBeforeReferral)})
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <Separator className="my-3 bg-muted" />

              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-semibold text-foreground">AED {subtotal.toFixed(2)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span className="flex items-center gap-1"><Tag className="size-3" /> Coupon ({appliedCoupon?.code})</span>
                    <span>-AED {couponDiscount.toFixed(2)}</span>
                  </div>
                )}
                {productReferralCustomerDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span className="flex items-center gap-1">🎁 Product Referral Discount</span>
                    <span>-AED {productReferralCustomerDiscount.toFixed(2)}</span>
                  </div>
                )}
                {referralPointsDiscount > 0 && (
                  <div className="flex justify-between text-orange-600 dark:text-orange-400 font-semibold">
                    <span className="flex items-center gap-1">🎁 Referral Points Used</span>
                    <span>-AED {referralPointsDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>Shipping</span>
                  <span className="font-semibold text-green-600">{shipping === 0 ? "FREE" : `AED ${shipping.toFixed(2)}`}</span>
                </div>
                {paymentMethod === "cod" && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Cash on Delivery fee</span>
                    <span className="font-semibold text-foreground">AED {codDeliveryCharge.toFixed(2)}</span>
                  </div>
                )}
                {taxRate > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>VAT / Tax ({taxRate}%)</span>
                    <span className="font-semibold text-foreground">AED {tax.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2.5 border-t border-border">
                  <span className="text-base font-bold text-foreground">Total</span>
                  <span className="text-xl font-black text-primary">AED {total.toFixed(2)}</span>
                </div>
              </div>

              <div className="mt-4 p-3 bg-orange-50 dark:bg-orange-900/10 rounded-xl border border-orange-100 dark:border-orange-900/20">
                <p className="text-[11px] text-orange-800 dark:text-orange-300 font-medium leading-normal">
                  ✨ Secure checkout powered by industry-standard encryption. Your payment data is never stored on our servers.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
      
      <StripePaymentModal
        isOpen={stripeModalOpen}
        clientSecret={stripeClientSecret}
        orderId={stripeOrderId}
        onClose={() => setStripeModalOpen(false)}
        onSuccess={async (paymentIntentId) => {
          setStripeModalOpen(false);
          try {
            const productReferrals: Record<string, string> = { ...activeProductReferrals };

            const orderData = {
              couponCode: appliedCoupon?.code || undefined,
              productReferrals,
              useReferralPoints: useReferralPoints && referralPointsDiscount > 0,
              referralPointsToUse: referralPointsDiscount,
              address: {
                fullName: `${firstName} ${lastName}`,
                phone,
                street: address,
                city,
                state,
                pincode: zip,
              },
              paymentId: paymentIntentId || "stripe-payment",
              paymentMethod: "card",
              paymentStatus: "paid"
            };
            const result: any = await ordersApi.create(orderData);
            
            const placedOrder = {
              ...result,
              items: items.map(i => ({
                id: i.id,
                sku: i.sku,
                name: i.name,
                price: i.price,
                quantity: i.quantity,
                image: i.image,
                variant: i.variant,
              })),
              shippingAddress: orderData.address,
              productAmount: subtotal,
              codCharge: 0,
              shippingCharge: shipping,
              taxRate: Number(result?.taxRate ?? taxRate) || 0,
              taxAmount: Number(result?.taxAmount ?? tax) || 0,
              couponCode: appliedCoupon?.code || result?.couponCode || "",
              couponDiscount: Number(result?.couponDiscount ?? effectiveCouponDiscount) || 0,
              productReferralDiscount: Number(result?.productReferralDiscount ?? productReferralCustomerDiscount) || 0,
              discountAmount: Number(result?.discountAmount ?? totalProductDiscount) || 0,
              referralDiscount: referralPointsDiscount || result?.referralDiscount || 0,
              pointsUsed: pointsToUse || result?.pointsUsed || referralPointsDiscount || 0,
              amount: Number(result?.totalAmount ?? total),
              totalAmount: Number(result?.totalAmount ?? total),
              paymentMethod: "card",
              paymentStatus: "paid",
            };

            localStorage.setItem("lastOrder", JSON.stringify(placedOrder));
            try {
              sessionStorage.removeItem("nashyol_applied_coupon");
              items.forEach((it) => localStorage.removeItem("nashyol_pref_" + it.id));
            } catch {}
            clearCart();
            router.push("/order-success");
          } catch (err: any) {
            toast.error(err.message || "Failed to finalize order after payment. Please contact support.");
          }
        }}
      />
    </div>
  );
}

