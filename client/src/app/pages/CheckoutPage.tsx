"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Checkbox } from "../components/ui/checkbox";
import { Package, Truck, CheckCircle2, Tag, Check, X, MapPin, Building2, Briefcase, Home, ChevronDown, Lock, Shield, Globe, Calculator, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { PaymentGateway } from "../components/PaymentGateway";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import { paymentsApi, ordersApi, addressesApi, settingsApi, couponsApi, referralsApi, shippingApi, CheckoutShippingQuote } from "@/services/api";
import { COUNTRIES, UAE_EMIRATES, UAE_COUNTRY_CODE, UAE_COUNTRY_NAME, getCountryCodeByName, getCountryNameByCode } from "@/utils/countries";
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
  const [zip, setZip] = useState("00000");
  const [country, setCountry] = useState(UAE_COUNTRY_NAME);
  const [countryCode, setCountryCode] = useState(UAE_COUNTRY_CODE);
  const [phone, setPhone] = useState("");
  const [addressType, setAddressType] = useState<"Home" | "Office" | "Commercial" | "Other">("Home");
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [saveAddressToProfile, setSaveAddressToProfile] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [gatewayProcessing, setGatewayProcessing] = useState(false);
  const [isAddressOpen, setIsAddressOpen] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const paymentTriggerRef = useRef<(() => void) | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [codEnabled, setCodEnabled] = useState(true);
  const [codCharge, setCodCharge] = useState(0);
  const [hasGlobalCodCharge, setHasGlobalCodCharge] = useState(false);
  const [shippingOn, setShippingOn] = useState(true);
  const [shippingCharge, setShippingCharge] = useState(10);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(100);
  const [minimumCheckoutValue, setMinimumCheckoutValue] = useState(0);
  const [taxRate, setTaxRate] = useState(0);
  const [storeOrigin, setStoreOrigin] = useState({
    city: "Sharjah",
    country: "United Arab Emirates",
    countryCode: "AE",
  });

  // First-order & saved-country tracking
  const [isFirstOrder, setIsFirstOrder] = useState(false);
  const [hasSavedCountry, setHasSavedCountry] = useState(false);
  const [countryLoadedFromSaved, setCountryLoadedFromSaved] = useState(false);
  const [addressesLoaded, setAddressesLoaded] = useState(false);

  // Live Shipping Rate Calculator state
  const [shippingQuote, setShippingQuote] = useState<CheckoutShippingQuote | null>(null);
  const [isCalculatingShipping, setIsCalculatingShipping] = useState(false);
  const [shippingQuoteError, setShippingQuoteError] = useState<string | null>(null);
  const [shippingQuoteNonce, setShippingQuoteNonce] = useState(0);
  const quoteRequestIdRef = useRef(0);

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
  const [rewardPointsEnabled, setRewardPointsEnabled] = useState(true);
  const [rewardPointValue, setRewardPointValue] = useState(1);
  const [useReferralPoints, setUseReferralPoints] = useState(false);
  const [customPointsInput, setCustomPointsInput] = useState<string>("");
  const [referralSettings, setReferralSettings] = useState<{
    productEnabled?: boolean;
    productCustomerDiscountType?: string;
    productCustomerDiscountValue?: number;
  } | null>(null);

  // Collect valid non-self product referral codes strictly from cart items whose product has Product Referral enabled
  const activeProductReferrals = useMemo(() => {
    const map: Record<string, string> = {};
    const myCode = user?.referralCode?.toUpperCase().trim() || "";
    for (const item of items) {
      if (!item.productReferral?.enabled) continue;
      const clean = (item.productReferralCode || "").toUpperCase().trim();
      if (clean && clean !== myCode) {
        map[item.id] = clean;
      }
    }
    return map;
  }, [items, user?.referralCode]);

  const productReferralCustomerDiscount = useMemo(() => {
    if (referralSettings && referralSettings.productEnabled === false) return 0;
    let sum = 0;
    for (const item of items) {
      const prodRef = item.productReferral;
      if (!prodRef?.enabled || !activeProductReferrals[item.id]) continue;
      const val = Math.max(0, Number(prodRef.customerDiscountValue) || 0);
      if (val <= 0) continue;
      const isPercent = String(prodRef.customerDiscountType || "Percentage (%)")
        .toLowerCase()
        .includes("percent");
      const itemTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
      sum += isPercent ? (itemTotal * val) / 100 : Math.min(val * (Number(item.quantity) || 1), itemTotal);
    }
    return Math.round(sum * 100) / 100;
  }, [items, activeProductReferrals, referralSettings]);

  const isBelowMinimumOrder = minimumCheckoutValue > 0 && subtotal + 1e-6 < minimumCheckoutValue;
  const balanceToMinimumOrder = isBelowMinimumOrder
    ? Math.max(0, Math.round((minimumCheckoutValue - subtotal) * 100) / 100)
    : 0;

  // Standard Free Shipping rule: FREE when subtotal >= freeShippingThreshold;
  // live shipping rate calculator activates when subtotal < freeShippingThreshold.
  const isShippingCalculatorActive =
    shippingOn &&
    subtotal > 0 &&
    (freeShippingThreshold > 0 ? subtotal < freeShippingThreshold : true);

  const amountNeededForFreeShipping =
    freeShippingThreshold > 0 && subtotal < freeShippingThreshold
      ? Math.round((freeShippingThreshold - subtotal) * 100) / 100
      : 0;

  const shipping = isShippingCalculatorActive
    ? (shippingQuote && !shippingQuote.needsCountry
        ? Math.max(0, Number(shippingQuote.shippingFee) || 0)
        : 0)
    : 0;
  const codDeliveryCharge = paymentMethod === "cod"
    ? hasGlobalCodCharge ? codCharge : items.reduce((sum, item) => sum + (item.deliveryCharge || 0) * item.quantity, 0)
    : 0;
  const couponDiscount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const effectiveCouponDiscount = Math.min(couponDiscount, subtotal);
  const totalProductDiscount = Math.min(subtotal, Math.round((effectiveCouponDiscount + productReferralCustomerDiscount) * 100) / 100);
  const productAfterCoupon = Math.max(0, subtotal - totalProductDiscount);
  const tax = taxRate > 0 ? Math.round(((productAfterCoupon * taxRate) / 100) * 100) / 100 : 0;
  const rawBeforeReferral = productAfterCoupon + shipping + codDeliveryCharge + tax;

  const maxRedeemablePoints = useMemo(() => {
    if (!rewardPointsEnabled || availablePoints <= 0 || rewardPointValue <= 0 || rawBeforeReferral <= 0) return 0;
    const maxByOrder = rawBeforeReferral / rewardPointValue;
    return Math.round(Math.min(availablePoints, maxByOrder) * 100) / 100;
  }, [rewardPointsEnabled, availablePoints, rewardPointValue, rawBeforeReferral]);

  const pointsToUse = rewardPointsEnabled && useReferralPoints
    ? Math.round(Math.min(maxRedeemablePoints, Math.max(0, Number(customPointsInput || "0") || 0)) * 100) / 100
    : 0;
  const referralPointsDiscount = Math.min(
    rawBeforeReferral,
    Math.round((pointsToUse * rewardPointValue) * 100) / 100
  );
  const total = Math.max(0, Math.round((rawBeforeReferral - referralPointsDiscount) * 100) / 100);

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
        if (settings.minimumCheckoutValue !== undefined) {
          setMinimumCheckoutValue(Math.max(0, Number(settings.minimumCheckoutValue) || 0));
        }
        if (settings.taxRate !== undefined) {
          setTaxRate(Math.max(0, Number(settings.taxRate) || 0));
        }
        const sender = settings?.skynet_shipping_config?.sender;
        if (sender && (sender.city || sender.country || sender.countryCode)) {
          setStoreOrigin({
            city: sender.city || "Sharjah",
            country: sender.country || "United Arab Emirates",
            countryCode: (sender.countryCode || "AE").toUpperCase(),
          });
        }
        const isRewardPointsOn = settings.rewardPointsEnabled !== false;
        setRewardPointsEnabled(isRewardPointsOn);
        if (!isRewardPointsOn) {
          setUseReferralPoints(false);
          setCustomPointsInput("");
        }
        if (settings.rewardPointValue !== undefined && Number(settings.rewardPointValue) > 0) {
          setRewardPointValue(Number(settings.rewardPointValue));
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

      // Fetch saved profile addresses & order history to detect first-order vs returning saved country
      Promise.all([
        addressesApi.list().catch(() => []),
        ordersApi.myOrders().catch(() => []),
      ])
        .then(([addrList, ordersList]: [any, any]) => {
          const priorOrdersCount = Array.isArray(ordersList) ? ordersList.length : 0;
          const firstOrderFlag = priorOrdersCount === 0;
          setIsFirstOrder(firstOrderFlag);

          if (Array.isArray(addrList) && addrList.length > 0) {
            setSavedAddresses(addrList);
            const saved = addrList.find((a: any) => a.isDefault) || addrList[0];
            if (saved && (saved.street || saved.city || saved.state || saved.pincode)) {
              setSelectedAddressId(saved._id || "default");
              const parts = (saved.fullName || "").trim().split(/\s+/).filter(Boolean);
              const fName = (saved.firstName || parts[0] || "").trim();
              const lName = (saved.lastName || parts.slice(1).join(" ") || "").trim();
              if (fName) setFirstName(fName);
              if (lName) setLastName(lName);
              if (saved.phone) setPhone(saved.phone);
              setAddress(saved.street || "");
              const rawSavedCode = (saved.countryCode || getCountryCodeByName(saved.country) || "").toUpperCase();
              const matchedEmirate =
                UAE_EMIRATES.find((em) => em.toLowerCase() === String(saved.state || "").trim().toLowerCase()) ||
                UAE_EMIRATES.find((em) => em.toLowerCase() === String(saved.city || "").trim().toLowerCase()) ||
                "";
              const isValidUaeSaved = rawSavedCode === UAE_COUNTRY_CODE && Boolean(matchedEmirate);
              setCity(isValidUaeSaved ? (saved.city || matchedEmirate) : "");
              setState(isValidUaeSaved ? matchedEmirate : "");
              setZip(saved.pincode || "00000");
              setCountryCode(UAE_COUNTRY_CODE);
              setCountry(UAE_COUNTRY_NAME);
              if (saved.type) setAddressType(saved.type);

              if (isValidUaeSaved) {
                setHasSavedCountry(true);
                setCountryLoadedFromSaved(true);
              } else {
                // Legacy non-UAE saved address (e.g. India/Kerala): clear non-UAE state/city & prompt UAE address
                setHasSavedCountry(false);
                setCountryLoadedFromSaved(false);
                setIsAddressOpen(true);
              }
              setAddressesLoaded(true);
              return;
            }
          }

          // First order / no saved addresses yet: open shipping form pre-set to UAE domestic delivery
          setSavedAddresses([]);
          setSelectedAddressId("new");
          setSaveAddressToProfile(true);
          setHasSavedCountry(false);
          setCountryLoadedFromSaved(false);
          setIsAddressOpen(true);
          setAddress("");
          setCity("Dubai");
          setState("Dubai");
          setZip("00000");
          setCountry(UAE_COUNTRY_NAME);
          setCountryCode(UAE_COUNTRY_CODE);
          setAddressesLoaded(true);
        })
        .catch(() => {
          setIsFirstOrder(true);
          setHasSavedCountry(false);
          setCountryLoadedFromSaved(false);
          setSaveAddressToProfile(true);
          setIsAddressOpen(true);
          setAddress("");
          setCity("Dubai");
          setState("Dubai");
          setZip("00000");
          setCountry(UAE_COUNTRY_NAME);
          setCountryCode(UAE_COUNTRY_CODE);
          setAddressesLoaded(true);
        });
    } else {
      setAddress("");
      setCity("Dubai");
      setState("Dubai");
      setZip("00000");
      setCountry(UAE_COUNTRY_NAME);
      setCountryCode(UAE_COUNTRY_CODE);
      setHasSavedCountry(false);
      setCountryLoadedFromSaved(false);
      setAddressesLoaded(true);
    }
  }, [user]);

  // Live Shipping Rate Calculator effect:
  // Only calls backend SkyNet quote when calculator is activated (subtotal > freeShippingThreshold) AND country is selected.
  useEffect(() => {
    if (!isShippingCalculatorActive) {
      setShippingQuote(null);
      setIsCalculatingShipping(false);
      setShippingQuoteError(null);
      return;
    }

    if (!user || !countryCode.trim()) {
      setShippingQuote(null);
      setIsCalculatingShipping(false);
      setShippingQuoteError(null);
      return;
    }

    const reqId = ++quoteRequestIdRef.current;
    setIsCalculatingShipping(true);
    setShippingQuoteError(null);

    const timer = setTimeout(() => {
      shippingApi
        .getCheckoutQuote({
          destinationCountryCode: UAE_COUNTRY_CODE,
          destinationCountry: UAE_COUNTRY_NAME,
          destinationCity: city.trim(),
          destinationState: state.trim(),
          destinationPostalCode: zip.trim(),
          subtotal,
        })
        .then((res) => {
          if (quoteRequestIdRef.current !== reqId) return;
          setShippingQuote(res);
          if (res?.origin?.city || res?.origin?.countryCode) {
            setStoreOrigin({
              city: res.origin.city || "Sharjah",
              country: res.origin.country || "United Arab Emirates",
              countryCode: (res.origin.countryCode || "AE").toUpperCase(),
            });
          }
        })
        .catch((err: any) => {
          if (quoteRequestIdRef.current !== reqId) return;
          setShippingQuoteError(err?.message || "Could not fetch live shipping rate");
          // Graceful client-side fallback matching server fallback rule
          setShippingQuote({
            shippingEnabled: true,
            isActivated: true,
            needsCountry: false,
            isFreeShipping: shippingCharge <= 0,
            shippingFee: shippingCharge,
            currency: "AED",
            baseAmount: shippingCharge,
            surcharges: [],
            serviceCode: "STANDARD",
            serviceName: "Standard Shipping",
            provider: "NAASHYOL Standard Delivery",
            source: "fallback",
            reason: "client_fallback",
            freeShippingThreshold,
            fallbackShippingCharge: shippingCharge,
            weightKg: 0.5,
            usedDefaultWeight: true,
            origin: storeOrigin,
            destination: {
              city: city.trim(),
              country: country.trim() || getCountryNameByCode(countryCode),
              countryCode: countryCode.trim().toUpperCase(),
            },
          });
        })
        .finally(() => {
          if (quoteRequestIdRef.current === reqId) {
            setIsCalculatingShipping(false);
          }
        });
    }, 300);

    return () => clearTimeout(timer);
  }, [
    isShippingCalculatorActive,
    user,
    countryCode,
    country,
    city,
    state,
    zip,
    subtotal,
    items.length,
    shippingCharge,
    freeShippingThreshold,
    shippingQuoteNonce,
  ]);

  const handleCountryChange = (_code: string) => {
    setCountryCode(UAE_COUNTRY_CODE);
    setCountry(UAE_COUNTRY_NAME);
  };

  const handleSelectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    if (addrId === "new") {
      setAddress("");
      setCity("Dubai");
      setState("Dubai");
      setZip("00000");
      setCountry(UAE_COUNTRY_NAME);
      setCountryCode(UAE_COUNTRY_CODE);
      setHasSavedCountry(false);
      setCountryLoadedFromSaved(false);
      setSaveAddressToProfile(true);
      setIsAddressOpen(true);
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
      const foundCode = (found.countryCode || getCountryCodeByName(found.country) || "").toUpperCase();
      const matchedEmirate =
        UAE_EMIRATES.find((em) => em.toLowerCase() === String(found.state || "").trim().toLowerCase()) ||
        UAE_EMIRATES.find((em) => em.toLowerCase() === String(found.city || "").trim().toLowerCase()) ||
        "";
      const isValidUaeSaved = foundCode === UAE_COUNTRY_CODE && Boolean(matchedEmirate);
      setCity(isValidUaeSaved ? (found.city || matchedEmirate) : "");
      setState(isValidUaeSaved ? matchedEmirate : "");
      setZip(found.pincode || "00000");
      setCountryCode(UAE_COUNTRY_CODE);
      setCountry(UAE_COUNTRY_NAME);
      setHasSavedCountry(isValidUaeSaved);
      setCountryLoadedFromSaved(isValidUaeSaved);
      if (!isValidUaeSaved) {
        toast.info("Delivery is available within the UAE only. Please select a UAE Emirate and City.");
        setIsAddressOpen(true);
      }
      if (found.type) setAddressType(found.type);
    }
  };

  const validateShippingInfo = () => {
    if (!firstName.trim() || !lastName.trim()) {
      setIsAddressOpen(true);
      toast.error("Please enter your full name");
      return false;
    }
    if (!email.trim() || !email.includes("@")) {
      setIsAddressOpen(true);
      toast.error("Please enter a valid email address");
      return false;
    }
    if (!address.trim() || !city.trim() || !state.trim()) {
      setIsAddressOpen(true);
      toast.error("Please complete your UAE shipping address (street, city, and emirate)");
      return false;
    }
    if (!UAE_EMIRATES.includes(state.trim())) {
      setIsAddressOpen(true);
      toast.error("Please select a valid UAE Emirate. Delivery is available within the UAE only.");
      return false;
    }
    if (countryCode.trim().toUpperCase() !== UAE_COUNTRY_CODE) {
      setIsAddressOpen(true);
      toast.error("Delivery is only available within the United Arab Emirates (UAE)");
      return false;
    }
    if (isShippingCalculatorActive && isCalculatingShipping) {
      toast.info("Calculating live UAE shipping rate, please wait a moment...");
      return false;
    }
    if (!phone.trim()) {
      setIsAddressOpen(true);
      toast.error("Please enter your phone number");
      return false;
    }
    if (isBelowMinimumOrder) {
      toast.error(
        `Minimum checkout value is AED ${minimumCheckoutValue.toFixed(2)}. Please add AED ${balanceToMinimumOrder.toFixed(2)} more to place your order.`
      );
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
      let resolvedAddressId = selectedAddressId !== "new" ? selectedAddressId : undefined;
      const shouldAutoSaveAddress =
        user &&
        selectedAddressId === "new" &&
        (saveAddressToProfile || savedAddresses.length === 0 || isFirstOrder);

      if (shouldAutoSaveAddress) {
        try {
          const createdAddr: any = await addressesApi.add({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            fullName: `${firstName.trim()} ${lastName.trim()}`.trim(),
            phone,
            street: address,
            city,
            state,
            pincode: zip,
            country: country || getCountryNameByCode(countryCode),
            countryCode: countryCode.trim().toUpperCase(),
            type: addressType,
            isDefault: savedAddresses.length === 0,
          });
          if (createdAddr?._id) {
            resolvedAddressId = createdAddr._id;
            setSelectedAddressId(createdAddr._id);
            setSavedAddresses((prev) => [createdAddr, ...prev]);
            setHasSavedCountry(true);
            setCountryLoadedFromSaved(true);
          }
        } catch {}
      }

      const finalMethod = paymentData.method || paymentMethod || "card";

      if (finalMethod === "card") {
        try {
          const intentData = await paymentsApi.createIntentFromCart(
            appliedCoupon?.code,
            useReferralPoints && pointsToUse > 0,
            pointsToUse,
            activeProductReferrals,
            {
              country: UAE_COUNTRY_NAME,
              countryCode: UAE_COUNTRY_CODE,
              city: city.trim(),
              state: state.trim(),
              pincode: zip.trim() || "00000",
            },
            resolvedAddressId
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
        addressId: resolvedAddressId,
        addressType,
        couponCode: appliedCoupon?.code || undefined,
        productReferrals,
        useReferralPoints: useReferralPoints && pointsToUse > 0,
        referralPointsToUse: pointsToUse,
        address: {
          fullName: `${firstName} ${lastName}`,
          phone,
          street: address,
          city,
          state,
          pincode: zip,
          country: country || getCountryNameByCode(countryCode),
          countryCode: countryCode.trim().toUpperCase(),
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

  const totalItemsCount = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

  const renderOrderItemsList = () => (
    <div className="divide-y divide-border/60 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
      {items.map((item) => (
        <div
          key={`${item.id}-${item.sku}`}
          className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="size-14 rounded-xl bg-muted border border-border/70 overflow-hidden shrink-0">
            <img
              src={item.image}
              alt={item.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs sm:text-[13px] font-semibold text-foreground leading-snug line-clamp-2">
              {item.name}
            </h4>
            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              Qty: {item.quantity} × AED {item.price.toFixed(2)}
            </p>
            {item.variant?.attributes && item.variant.attributes.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {item.variant.attributes.map((a: any) => (
                  <span
                    key={a.name}
                    className="text-[10px] leading-tight text-muted-foreground bg-muted/70 px-1.5 py-0.5 rounded-md border border-border/70"
                  >
                    {a.name}: {a.value}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="text-xs sm:text-[13px] font-bold text-foreground shrink-0 text-right tabular-nums">
            AED {(item.price * item.quantity).toFixed(2)}
          </div>
        </div>
      ))}
    </div>
  );

  const renderCouponBlock = () => (
    <div className="p-3 bg-muted/40 dark:bg-muted/20 rounded-xl border border-dashed border-border/90">
      <div className="flex items-center gap-1.5 mb-2">
        <Tag className="size-3.5 text-[var(--primary-color)] shrink-0" />
        <span className="text-[11px] font-bold text-foreground uppercase tracking-wider">
          Have a Coupon Code?
        </span>
      </div>
      {appliedCoupon ? (
        <div className="p-3 bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-500/35 rounded-xl space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <div className="p-1 bg-emerald-600 text-white rounded-full shrink-0 mt-0.5">
                <Check className="size-3" />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200 font-mono tracking-wider break-all">
                  {appliedCoupon.code}
                </span>
                <span className="inline-flex items-center whitespace-nowrap shrink-0 text-[10px] leading-none font-semibold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-300 dark:border-emerald-700">
                  {appliedCoupon.couponType || "Discount Coupon"}
                </span>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveCoupon}
              className="h-6 shrink-0 text-[11px] text-red-500 hover:text-red-700 hover:bg-red-500/10 px-2 rounded cursor-pointer"
            >
              <X className="size-3 mr-1" /> Remove
            </Button>
          </div>
          <div className="pt-2 border-t border-emerald-500/20 text-[11px]">
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
              <span className="font-medium">Discount Applied:</span>
              <strong className="text-emerald-900 dark:text-emerald-100 font-bold tabular-nums">
                -AED {appliedCoupon.discountAmount.toFixed(2)}
                {appliedCoupon.discountType === "percentage" ? ` (${appliedCoupon.discountValue}% OFF)` : ""}
              </strong>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="e.g. SAVE20"
              className="h-10 text-xs uppercase tracking-wider bg-background/80 border-border/80 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30"
              onKeyDown={(e) => e.key === "Enter" && handleApplyCoupon()}
            />
            <Button
              type="button"
              onClick={handleApplyCoupon}
              disabled={isApplyingCoupon || !couponCode.trim()}
              className="h-10 px-4 text-xs font-semibold bg-[var(--primary-color)] hover:bg-orange-600 text-white shrink-0 rounded-lg cursor-pointer transition-colors duration-150"
            >
              {isApplyingCoupon ? "..." : "Apply"}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            Product or category specific coupons discount matching items only.
          </p>
        </div>
      )}
    </div>
  );

  const renderReferralPointsBlock = () => {
    if (!rewardPointsEnabled || availablePoints <= 0) return null;
    return (
      <div className="p-3 bg-[var(--primary-color)]/8 dark:bg-[var(--primary-color)]/10 rounded-xl border border-[var(--primary-color)]/30 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-bold text-foreground block">
              Apply Referral Points
            </span>
            <span className="text-[11px] text-muted-foreground">
              Available:{" "}
              <strong className="text-[var(--primary-color)] tabular-nums">
                {Math.round(availablePoints * 100) / 100} Pts
              </strong>
            </span>
          </div>
          <input
            type="checkbox"
            checked={useReferralPoints}
            onChange={(e) => {
              const checked = e.target.checked;
              setUseReferralPoints(checked);
              if (checked && (!customPointsInput || customPointsInput === "0")) {
                setCustomPointsInput(String(maxRedeemablePoints));
              }
            }}
            className="size-4.5 text-[var(--primary-color)] rounded cursor-pointer accent-[var(--primary-color)] shrink-0"
          />
        </div>

        {useReferralPoints && (
          <div className="flex items-center gap-2 pt-0.5">
            <Input
              type="number"
              min={0.01}
              max={maxRedeemablePoints}
              step="any"
              value={customPointsInput}
              onChange={(e) => setCustomPointsInput(e.target.value)}
              placeholder="Points"
              className="h-10 text-xs bg-background/80 border-border/80 focus-visible:border-[var(--primary-color)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCustomPointsInput(String(maxRedeemablePoints))}
              className="h-10 text-xs shrink-0 font-semibold border-[var(--primary-color)]/40 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/15 px-3 rounded-lg cursor-pointer"
            >
              Max ({maxRedeemablePoints})
            </Button>
          </div>
        )}
      </div>
    );
  };

  const renderShippingCalculatorBlock = () => {
    const destCountryName = country.trim() || getCountryNameByCode(countryCode) || "";
    const originText = `${storeOrigin.city}, ${storeOrigin.countryCode}`;

    // Calculator NOT activated (within free shipping limit or shipping disabled)
    if (!isShippingCalculatorActive) {
      return (
        <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/25 rounded-xl border border-emerald-500/30 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Truck className="size-3.5 text-emerald-500 shrink-0" />
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                Free Shipping Applied
              </span>
            </div>
            <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
              FREE
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {shippingOn && freeShippingThreshold > 0
              ? `Your order qualifies for FREE shipping (orders AED ${freeShippingThreshold.toFixed(2)} and above).`
              : "Shipping charges are currently waived for your order."}
          </p>
          {countryCode && (
            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1 truncate">
                <Globe className="size-3 shrink-0 text-emerald-500" />
                <span className="truncate">
                  {originText} → {destCountryName} ({countryCode})
                </span>
              </span>
              {countryLoadedFromSaved && (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  Saved
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    // Calculator ACTIVATED (subtotal > freeShippingThreshold)
    return (
      <div className="p-3 bg-muted/40 dark:bg-muted/20 rounded-xl border border-[var(--primary-color)]/35 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calculator className="size-3.5 text-[var(--primary-color)] shrink-0" />
            <span className="text-[11px] font-bold text-foreground uppercase tracking-wider truncate">
              Shipping Rate Calculator
            </span>
          </div>
          {isCalculatingShipping ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--primary-color)] shrink-0">
              <Loader2 className="size-3 animate-spin" />
              Calculating...
            </span>
          ) : shippingQuote?.source === "skynet" ? (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] shrink-0">
              SkyNet Live Rate
            </span>
          ) : shippingQuote?.source === "fallback" ? (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
              Standard Rate
            </span>
          ) : (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
              Country Needed
            </span>
          )}
        </div>

        {/* Route summary: Naashyol Origin -> Customer Country */}
        <div className="flex items-center justify-between gap-2 text-[11px] bg-background/70 px-2.5 py-2 rounded-lg border border-border/70">
          <div className="flex items-center gap-1.5 min-w-0">
            <Globe className="size-3.5 text-[var(--primary-color)] shrink-0" />
            <span className="font-medium text-foreground truncate">
              {originText}
            </span>
            <span className="text-muted-foreground">→</span>
            <span className={`font-semibold truncate ${countryCode ? "text-foreground" : "text-amber-500"}`}>
              {countryCode ? `${destCountryName} (${countryCode})` : "Select country"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {countryCode && countryLoadedFromSaved && (
              <span className="text-[10px] font-semibold text-emerald-500">
                Saved
              </span>
            )}
            {countryCode && !isCalculatingShipping && (
              <button
                type="button"
                onClick={() => setShippingQuoteNonce((n) => n + 1)}
                title="Recalculate shipping rate"
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <RefreshCw className="size-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAddressOpen(true)}
              className="text-[10px] font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
            >
              {countryCode ? "Change" : "Set"}
            </button>
          </div>
        </div>

        {/* Inline Country selector when customer hasn't selected/saved a country yet (first order or legacy address) */}
        {addressesLoaded && !countryCode && (
          <div className="space-y-1">
            <select
              value={countryCode}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-lg border border-amber-500/60 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/35 cursor-pointer"
            >
              <option value="">Select your destination country *</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            <p className="text-[10px] text-amber-600 dark:text-amber-400 leading-snug">
              Select your country once — it will be saved with your address and auto-filled on future orders.
            </p>
          </div>
        )}

        {/* Calculated Shipping Rate Details */}
        {countryCode && !isCalculatingShipping && shippingQuote && !shippingQuote.needsCountry && (
          <div className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground truncate">
                {shippingQuote.serviceName || "Express Delivery"}
                {shippingQuote.weightKg ? ` · ${shippingQuote.weightKg} kg` : ""}
              </span>
              <span className="font-bold text-foreground tabular-nums shrink-0">
                AED {shipping.toFixed(2)}
              </span>
            </div>
            {Array.isArray(shippingQuote.surcharges) && shippingQuote.surcharges.length > 0 && (
              <p className="text-[10px] text-muted-foreground">
                Base AED {Number(shippingQuote.baseAmount || 0).toFixed(2)}
                {shippingQuote.surcharges.map((s) => ` + ${s.name || s.code} AED ${Number(s.amount || 0).toFixed(2)}`).join("")}
              </p>
            )}
            {shippingQuoteError && (
              <p className="text-[10px] text-muted-foreground">
                Live carrier rate temporarily unavailable; applied standard shipping rate.
              </p>
            )}
          </div>
        )}

        {amountNeededForFreeShipping > 0 && (
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium pt-0.5 border-t border-border/60">
            Add AED {amountNeededForFreeShipping.toFixed(2)} more to unlock FREE shipping (orders AED {freeShippingThreshold.toFixed(2)}+).
          </p>
        )}
      </div>
    );
  };

  const renderPriceBreakdown = () => (
    <div className="space-y-2.5 text-xs sm:text-[13px]">
      <div className="flex items-center justify-between text-muted-foreground">
        <span>Subtotal ({totalItemsCount} {totalItemsCount === 1 ? "item" : "items"})</span>
        <span className="font-semibold text-foreground tabular-nums">AED {subtotal.toFixed(2)}</span>
      </div>
      {couponDiscount > 0 && (
        <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
          <span className="flex items-center gap-1.5 min-w-0">
            <Tag className="size-3.5 shrink-0" />
            <span className="truncate">Coupon ({appliedCoupon?.code})</span>
          </span>
          <span className="shrink-0 tabular-nums">-AED {couponDiscount.toFixed(2)}</span>
        </div>
      )}
      {productReferralCustomerDiscount > 0 && (
        <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
          <span>Product Referral Discount</span>
          <span className="shrink-0 tabular-nums">-AED {productReferralCustomerDiscount.toFixed(2)}</span>
        </div>
      )}
      {referralPointsDiscount > 0 && (
        <div className="flex items-center justify-between text-[var(--primary-color)] font-semibold">
          <span>Referral Points ({pointsToUse} pts)</span>
          <span className="shrink-0 tabular-nums">-AED {referralPointsDiscount.toFixed(2)}</span>
        </div>
      )}
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="flex items-center gap-1.5 min-w-0">
          <span>Shipping</span>
          {isShippingCalculatorActive && countryCode && (
            <span className="text-[10px] text-muted-foreground/80 truncate">
              ({storeOrigin.countryCode} → {countryCode})
            </span>
          )}
        </span>
        <span className={`font-semibold tabular-nums ${
          !isShippingCalculatorActive || (!isCalculatingShipping && countryCode && shipping === 0)
            ? "text-emerald-500"
            : "text-foreground"
        }`}>
          {!isShippingCalculatorActive
            ? "FREE"
            : !countryCode
            ? "Select Country"
            : isCalculatingShipping
            ? "Calculating..."
            : shipping === 0
            ? "FREE"
            : `AED ${shipping.toFixed(2)}`}
        </span>
      </div>
      {paymentMethod === "cod" && (
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Cash on Delivery Fee</span>
          <span className="font-semibold text-foreground tabular-nums">AED {codDeliveryCharge.toFixed(2)}</span>
        </div>
      )}
      {taxRate > 0 && (
        <div className="flex items-center justify-between text-muted-foreground">
          <span>VAT / Tax ({taxRate}%)</span>
          <span className="font-semibold text-foreground tabular-nums">AED {tax.toFixed(2)}</span>
        </div>
      )}
      <div className="flex items-center justify-between pt-3 mt-1 border-t border-border/80">
        <span className="text-sm sm:text-base font-bold text-foreground">Total</span>
        <span className="text-lg sm:text-xl font-extrabold text-[var(--primary-color)] tabular-nums">
          AED {total.toFixed(2)}
        </span>
      </div>
    </div>
  );

  const addressPreview = (() => {
    const startParts = [address.trim(), city.trim(), country.trim() || getCountryNameByCode(countryCode)].filter(Boolean);
    if (startParts.length > 0) {
      const prefix = selectedAddressId !== "new" && addressType ? `${addressType}: ` : "";
      return `${prefix}${startParts.join(", ")}`;
    }
    return "Select or enter shipping address";
  })();

  return (
    <div className="min-h-screen bg-muted/40 dark:bg-transparent pt-5 sm:pt-7 lg:pt-8 pb-28 lg:pb-14 overflow-x-clip">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Page Heading */}
        <div className="flex items-center gap-3 mb-5 sm:mb-6">
          <div className="size-10 rounded-xl bg-[var(--primary-color)]/12 border border-[var(--primary-color)]/25 flex items-center justify-center shrink-0">
            <CheckCircle2 className="size-5 text-[var(--primary-color)]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight leading-tight">
              Checkout
            </h1>
            <p className="text-xs sm:text-[13px] text-muted-foreground mt-0.5">
              Complete your order securely
            </p>
          </div>
        </div>

        {/* Responsive Grid: Single-column on Mobile/Tablet (< lg), ~65:35 Two-Column on Desktop (lg+) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 xl:gap-8 items-start">
          {/* LEFT COLUMN (Desktop: Shipping + Payment | Mobile: Shipping -> Collapsible Order Summary -> Coupon/Points -> Payment) */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5 min-w-0">
            {/* 1. Shipping Information (Collapsible Dropdown on Mobile, Tablet & Desktop) */}
            <Card className="gap-0 p-0 border border-border/80 shadow-sm rounded-2xl bg-card overflow-hidden">
              {/* Compact Dropdown Header showing only the start of the address */}
              <button
                type="button"
                onClick={() => setIsAddressOpen((prev) => !prev)}
                aria-expanded={isAddressOpen}
                className="w-full flex items-center justify-between gap-3 p-4 sm:px-6 sm:py-4 text-left hover:bg-muted/30 transition-colors duration-150 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <div className="size-8 sm:size-9 rounded-lg bg-[var(--primary-color)]/12 text-[var(--primary-color)] flex items-center justify-center shrink-0">
                    <Truck className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm sm:text-base font-bold text-foreground tracking-tight leading-tight">
                      Shipping Information
                    </h2>
                    <p className="text-xs sm:text-[13px] text-muted-foreground truncate mt-0.5">
                      {addressPreview}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 px-2.5 py-1.5 rounded-lg bg-muted/50 border border-border/70">
                  <span className="text-[11px] sm:text-xs font-semibold text-[var(--primary-color)]">
                    {isAddressOpen ? "Hide" : address.trim() ? "View / Edit" : "Add"}
                  </span>
                  <ChevronDown
                    className={`size-4 text-muted-foreground transition-transform duration-200 ${
                      isAddressOpen ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              {/* Revealed Full Address Form Body */}
              {isAddressOpen && (
                <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-5 border-t border-border/80">
                  {/* Saved Address Selector & Add New Button */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 mb-4">
                    {savedAddresses.length > 0 ? (
                      <select
                        value={selectedAddressId}
                        onChange={(e) => handleSelectSavedAddress(e.target.value)}
                        className="h-9 flex-1 sm:flex-initial min-w-0 sm:min-w-[220px] sm:max-w-[280px] text-xs bg-muted/60 border border-border rounded-lg px-3 font-medium text-foreground cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/40 focus:border-[var(--primary-color)] transition-colors duration-150 truncate"
                      >
                        {savedAddresses.map((a: any) => (
                          <option key={a._id || a.id} value={a._id || a.id}>
                            {a.type || "Home"}: {a.street ? `${a.street.substring(0, 24)}${a.street.length > 24 ? "..." : ""}` : a.fullName}
                          </option>
                        ))}
                        <option value="new">+ Enter New Address</option>
                      </select>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Enter your delivery details below
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSelectSavedAddress("new")}
                      className="h-9 text-xs font-semibold px-3 bg-[var(--primary-color)]/10 text-[var(--primary-color)] hover:bg-[var(--primary-color)] hover:text-white rounded-lg border border-[var(--primary-color)]/35 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      + Add New Address
                    </button>
                  </div>

                {/* Address Type Capsules - ONLY shown when adding a new address */}
                {selectedAddressId === "new" && (
                  <div className="mb-4">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2 block">
                      Address Type
                    </Label>
                    <div className="grid grid-cols-2 xs:grid-cols-4 gap-2">
                      {(["Home", "Office", "Commercial", "Other"] as const).map((type) => {
                        const active = addressType === type;
                        const Icon = type === "Home" ? Home : type === "Office" ? Briefcase : type === "Commercial" ? Building2 : MapPin;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setAddressType(type)}
                            className={`flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                              active
                                ? "bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-xs"
                                : "bg-muted/40 hover:bg-muted text-foreground border-border/70"
                            }`}
                          >
                            <Icon className="size-3.5 shrink-0" />
                            <span className="truncate">{type}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3.5">
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="firstName" className="text-xs font-medium text-foreground/90">First Name</Label>
                    <Input
                      id="firstName"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Enter your first name"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="lastName" className="text-xs font-medium text-foreground/90">Last Name</Label>
                    <Input
                      id="lastName"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Enter your last name"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2 min-w-0">
                    <Label htmlFor="email" className="text-xs font-medium text-foreground/90">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter your email address"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2 min-w-0">
                    <Label htmlFor="address" className="text-xs font-medium text-foreground/90">Street Address</Label>
                    <Input
                      id="address"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Enter your street address"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="city" className="text-xs font-medium text-foreground/90">City / Area *</Label>
                    <Input
                      id="city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Dubai, Sharjah, Abu Dhabi"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="state" className="text-xs font-medium text-foreground/90">Emirate *</Label>
                    <select
                      id="state"
                      value={UAE_EMIRATES.includes(state) ? state : ""}
                      onChange={(e) => {
                        const emirate = e.target.value;
                        setState(emirate);
                        if (!city.trim() || UAE_EMIRATES.includes(city.trim())) {
                          setCity(emirate);
                        }
                      }}
                      className="w-full h-11 md:h-10 px-3 text-sm md:text-[13px] rounded-lg border border-border/80 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)] transition-colors duration-150 cursor-pointer"
                    >
                      <option value="">Select UAE Emirate</option>
                      {UAE_EMIRATES.map((em) => (
                        <option key={em} value={em}>{em}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="zip" className="text-xs font-medium text-foreground/90">Postal / P.O. Box (Optional)</Label>
                    <Input
                      id="zip"
                      value={zip}
                      onChange={(e) => setZip(e.target.value)}
                      placeholder="00000"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="phone" className="text-xs font-medium text-foreground/90">UAE Phone Number *</Label>
                    <Input
                      id="phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+971 50 123 4567"
                      className="h-11 md:h-10 text-sm md:text-[13px] rounded-lg border-border/80 bg-background/60 focus-visible:border-[var(--primary-color)] focus-visible:ring-[var(--primary-color)]/30 transition-colors duration-150"
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="country" className="text-xs font-medium text-foreground/90">
                        Delivery Country
                      </Label>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="size-3" />
                        UAE Domestic Delivery Only
                      </span>
                    </div>
                    <select
                      id="country"
                      value={UAE_COUNTRY_CODE}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      disabled
                      className="w-full h-11 md:h-10 px-3 text-sm md:text-[13px] rounded-lg border border-border/80 bg-muted/60 text-foreground cursor-not-allowed opacity-90"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                  {user && selectedAddressId === "new" && (
                    <div className="mt-4 flex items-center gap-2.5 pt-3.5 border-t border-border/80">
                      <Checkbox
                        id="save-addr"
                        checked={saveAddressToProfile}
                        onCheckedChange={(checked) => setSaveAddressToProfile(!!checked)}
                      />
                      <Label htmlFor="save-addr" className="text-xs text-muted-foreground cursor-pointer font-normal">
                        Save this address to my profile for future orders
                      </Label>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* 2. MOBILE / TABLET Collapsible Order Summary (< lg) */}
            <div className="lg:hidden space-y-4">
              <Card className="gap-0 border border-border/80 shadow-sm rounded-2xl bg-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobileSummaryOpen((prev) => !prev)}
                  aria-expanded={mobileSummaryOpen}
                  className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-muted/30 transition-colors duration-150 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-8 rounded-lg bg-[var(--primary-color)]/12 text-[var(--primary-color)] flex items-center justify-center shrink-0">
                      <Package className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm sm:text-base font-bold text-foreground block leading-tight">
                        Order Summary
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {totalItemsCount} {totalItemsCount === 1 ? "item" : "items"} · {mobileSummaryOpen ? "Tap to hide" : "Tap to view details"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-base font-extrabold text-[var(--primary-color)] tabular-nums">
                      AED {total.toFixed(2)}
                    </span>
                    <ChevronDown
                      className={`size-4.5 text-muted-foreground transition-transform duration-200 ${
                        mobileSummaryOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {mobileSummaryOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-border/80 space-y-4">
                    {renderOrderItemsList()}
                    <div className="pt-3 border-t border-border/80">
                      {renderPriceBreakdown()}
                    </div>
                  </div>
                )}
              </Card>

              {/* 3. MOBILE / TABLET Shipping Calculator, Coupon & Referral Points (< lg) */}
              <Card className="gap-0 p-4 border border-border/80 shadow-sm rounded-2xl bg-card space-y-3">
                {renderShippingCalculatorBlock()}
                {renderCouponBlock()}
                {renderReferralPointsBlock()}
              </Card>
            </div>

            {/* 4. Payment Gateway */}
            {isBelowMinimumOrder && (
              <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/40 text-amber-950 dark:text-amber-200 space-y-2">
                <div className="flex items-center justify-between gap-2 text-sm font-bold">
                  <span>Minimum Checkout Value Not Met</span>
                  <span className="tabular-nums">Min. AED {minimumCheckoutValue.toFixed(2)}</span>
                </div>
                <p className="text-xs leading-relaxed">
                  Your current subtotal is <strong>AED {subtotal.toFixed(2)}</strong>. Add{" "}
                  <strong className="text-[var(--primary-color)]">
                    AED {balanceToMinimumOrder.toFixed(2)}
                  </strong>{" "}
                  more to complete your purchase.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/cart"
                    className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[var(--primary-color)] hover:bg-orange-600 text-white text-xs font-bold transition-colors"
                  >
                    Back to Cart
                  </Link>
                  <Link
                    href="/all-products"
                    className="inline-flex items-center px-3.5 py-1.5 rounded-lg border border-amber-500/40 hover:bg-amber-500/10 text-xs font-semibold transition-colors"
                  >
                    Continue Shopping
                  </Link>
                </div>
              </div>
            )}
            <Card className={`gap-0 p-4 sm:p-6 border border-border/80 shadow-sm rounded-2xl bg-card ${isBelowMinimumOrder ? "opacity-60 pointer-events-none select-none" : ""}`}>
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
                hideSubmitOnMobile
                paymentTriggerRef={paymentTriggerRef}
                onProcessingChange={setGatewayProcessing}
              />
            </Card>
          </div>

          {/* RIGHT COLUMN — Sticky Desktop Order Summary (lg+) */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-4 min-w-0">
            <div
              className="sticky"
              style={{ top: "calc(var(--site-header-height, 148px) + 16px)" }}
            >
              <Card className="gap-0 p-5 border border-border/80 shadow-sm rounded-2xl bg-card space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/80">
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-lg bg-[var(--primary-color)]/12 text-[var(--primary-color)] flex items-center justify-center shrink-0">
                      <Package className="size-4" />
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                      Order Summary
                    </h2>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                    {totalItemsCount} {totalItemsCount === 1 ? "item" : "items"}
                  </span>
                </div>

                {renderOrderItemsList()}

                <div className="space-y-3 pt-1">
                  {renderShippingCalculatorBlock()}
                  {renderCouponBlock()}
                  {renderReferralPointsBlock()}
                </div>

                <div className="pt-3 border-t border-border/80">
                  {renderPriceBreakdown()}
                </div>

                <div className="p-3 bg-[var(--primary-color)]/8 dark:bg-[var(--primary-color)]/10 rounded-xl border border-[var(--primary-color)]/20 flex items-start gap-2.5">
                  <Shield className="size-4 text-[var(--primary-color)] shrink-0 mt-0.5" />
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Secure checkout powered by industry-standard encryption. Your payment details are never stored on our servers.
                  </p>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile / Tablet Bottom Payment Bar (< lg) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border shadow-[0_-6px_24px_rgba(0,0,0,0.28)] px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+12px)]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-muted-foreground block leading-tight">
              Total Payable
            </span>
            <span className="text-lg font-extrabold text-[var(--primary-color)] tabular-nums leading-tight">
              AED {total.toFixed(2)}
            </span>
          </div>
          <Button
            type="button"
            size="lg"
            onClick={() => paymentTriggerRef.current?.()}
            disabled={isProcessing || gatewayProcessing || isBelowMinimumOrder}
            className={`h-11 px-5 sm:px-7 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-[var(--primary-color)] text-white text-sm font-bold rounded-xl shadow-md border-none shrink-0 cursor-pointer transition-all duration-150 ${
              !termsAccepted || isProcessing || gatewayProcessing || isBelowMinimumOrder ? "opacity-65 cursor-not-allowed" : ""
            }`}
          >
            {isBelowMinimumOrder ? (
              <span>Add AED {balanceToMinimumOrder.toFixed(2)} more</span>
            ) : isProcessing || gatewayProcessing ? (
              <>
                <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                <span>{paymentMethod === "cod" ? "Placing..." : "Processing..."}</span>
              </>
            ) : paymentMethod === "cod" ? (
              <>
                <CheckCircle2 className="size-4 mr-1.5" />
                <span>Place Order</span>
              </>
            ) : (
              <>
                <Lock className="size-4 mr-1.5" />
                <span>Pay Now</span>
              </>
            )}
          </Button>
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
              addressId: selectedAddressId !== "new" ? selectedAddressId : undefined,
              addressType,
              couponCode: appliedCoupon?.code || undefined,
              productReferrals,
              useReferralPoints: useReferralPoints && pointsToUse > 0,
              referralPointsToUse: pointsToUse,
              address: {
                fullName: `${firstName} ${lastName}`,
                phone,
                street: address,
                city,
                state,
                pincode: zip,
                country: country || getCountryNameByCode(countryCode),
                countryCode: countryCode.trim().toUpperCase(),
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

