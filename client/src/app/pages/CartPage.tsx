"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, Tag, X, Loader2, ExternalLink } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Separator } from "../components/ui/separator";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import { settingsApi, couponsApi, referralsApi } from "@/services/api";

export function CartPage() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, subtotal } = useCart();
  const { user } = useAuth();
  const [referralSettings, setReferralSettings] = useState<{
    productEnabled?: boolean;
    productCustomerDiscountType?: string;
    productCustomerDiscountValue?: number;
  } | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    discountType?: string;
    discountValue?: number;
    description?: string;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [shippingOn, setShippingOn] = useState(true);
  const [shippingCharge, setShippingCharge] = useState(10);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(100);
  const [minimumCheckoutValue, setMinimumCheckoutValue] = useState(0);

  useEffect(() => {
    settingsApi.get()
      .then((settings: any) => {
        if (settings) {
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
        }
      })
      .catch(() => {});

    referralsApi.getSettings()
      .then((refSet) => {
        if (refSet) setReferralSettings(refSet);
      })
      .catch(() => {});
  }, []);

  // Re-validate applied coupon (or restore saved coupon from product page/session) when cart changes
  useEffect(() => {
    if (items.length === 0 || subtotal <= 0) {
      setAppliedCoupon(null);
      return;
    }
    const codeToCheck =
      appliedCoupon?.code ||
      (typeof window !== "undefined" ? sessionStorage.getItem("nashyol_applied_coupon") : null);
    if (!codeToCheck) return;

    couponsApi
      .validate(codeToCheck, subtotal, items)
      .then((res) => {
        if (res && res.valid) {
          setAppliedCoupon({
            code: (res.code || codeToCheck).toUpperCase(),
            discountAmount: Number(res.discountAmount) || 0,
            discountType: res.discountType,
            discountValue: res.discountValue,
            description: res.description,
          });
          setCouponCode((res.code || codeToCheck).toUpperCase());
        } else {
          setAppliedCoupon(null);
          try {
            sessionStorage.removeItem("nashyol_applied_coupon");
          } catch {}
        }
      })
      .catch(() => {});
  }, [subtotal, items.length]);

  const handleUpdateQuantity = async (productId: string, sku: string, newQuantity: number) => {
    try {
      await updateQuantity(productId, sku, newQuantity);
    } catch (err: any) {
      toast.error(err.message || "Failed to update quantity");
    }
  };

  const handleRemoveItem = async (productId: string, sku: string) => {
    try {
      await removeItem(productId, sku);
      toast.success("Item removed from cart");
    } catch (err: any) {
      toast.error(err.message || "Failed to remove item");
    }
  };

  const applyCoupon = async () => {
    const clean = couponCode.trim().toUpperCase();
    if (!clean) {
      toast.error("Please enter a coupon code");
      return;
    }
    setApplyingCoupon(true);
    try {
      const res = await couponsApi.validate(clean, subtotal, items);
      if (res && res.valid) {
        const discountVal = Number(res.discountAmount) || 0;
        setAppliedCoupon({
          code: (res.code || clean).toUpperCase(),
          discountAmount: discountVal,
          discountType: res.discountType,
          discountValue: res.discountValue,
          description: res.description,
        });
        try {
          sessionStorage.setItem("nashyol_applied_coupon", (res.code || clean).toUpperCase());
        } catch {}
        toast.success(`Coupon "${(res.code || clean).toUpperCase()}" applied!`, {
          description: `You save AED ${discountVal.toFixed(2)}${res.discountType === "percentage" && res.discountValue ? ` (${res.discountValue}% off)` : ""}`,
        });
      } else {
        toast.error(res?.message || "Invalid or expired coupon code");
      }
    } catch (err: any) {
      toast.error(err.message || "Invalid or expired coupon code");
    } finally {
      setApplyingCoupon(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    try {
      sessionStorage.removeItem("nashyol_applied_coupon");
    } catch {}
    toast.info("Coupon removed");
  };

  const productReferralDiscount = useMemo(() => {
    if (referralSettings && referralSettings.productEnabled === false) return 0;
    const myCode = user?.referralCode?.toUpperCase().trim() || "";
    let sum = 0;
    for (const item of items) {
      const prodRef = item.productReferral;
      if (!prodRef?.enabled) continue;
      const val = Math.max(0, Number(prodRef.customerDiscountValue) || 0);
      if (val <= 0) continue;
      const clean = (item.productReferralCode || "").toUpperCase().trim();
      if (clean && clean !== myCode) {
        const isPercent = String(prodRef.customerDiscountType || "Percentage (%)")
          .toLowerCase()
          .includes("percent");
        const itemTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
        sum += isPercent ? (itemTotal * val) / 100 : Math.min(val * (Number(item.quantity) || 1), itemTotal);
      }
    }
    return Math.round(sum * 100) / 100;
  }, [items, referralSettings, user?.referralCode]);

  const shipping = shippingOn
    ? (freeShippingThreshold > 0 && subtotal >= freeShippingThreshold ? 0 : shippingCharge)
    : 0;
  const discount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, subtotal) : 0;
  const totalDiscount = Math.min(subtotal, Math.round((discount + productReferralDiscount) * 100) / 100);
  const total = Math.max(0, subtotal - totalDiscount + shipping);

  const isBelowMinimumOrder = minimumCheckoutValue > 0 && subtotal + 1e-6 < minimumCheckoutValue;
  const balanceToMinimumOrder = isBelowMinimumOrder
    ? Math.max(0, Math.round((minimumCheckoutValue - subtotal) * 100) / 100)
    : 0;
  const minimumOrderProgress =
    minimumCheckoutValue > 0
      ? Math.min(100, Math.round((subtotal / minimumCheckoutValue) * 100))
      : 100;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-orange-50/20 to-purple-50/10 dark:from-transparent dark:via-transparent dark:to-transparent dark:bg-transparent flex items-center justify-center p-4">
        <div className="glass-card p-12 text-center max-w-md rounded-3xl">
          <div className="bg-gradient-to-br from-[var(--primary-color)]/20 to-orange-600/20 p-6 rounded-full w-fit mx-auto mb-6">
            <ShoppingBag className="size-16 text-[var(--primary-color)]" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Your cart is empty
          </h2>
          <p className="text-muted-foreground mb-6">
            Add some products to get started
          </p>
          <Button className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-[var(--primary-color)] text-inverse transition-all hover:scale-105 border-0" asChild>
            <Link href="/products">
              Continue Shopping
              <ArrowRight className="size-4 ml-2" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-orange-50/20 to-purple-50/10 dark:from-transparent dark:via-transparent dark:to-transparent dark:bg-transparent pt-5 sm:pt-8 md:pt-12 pb-12 px-4 sm:px-6 lg:px-10">
      <div className="max-w-[1600px] mx-auto">
        <div className="flex items-center gap-3.5 sm:gap-4 mb-5 sm:mb-8">
          <div className="p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-2xl shadow-lg">
            <ShoppingBag className="size-6 text-inverse" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-foreground">Shopping Cart</h1>
            <p className="text-muted-foreground">Review your items before checkout</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-4">
            {items.map((item) => (
              <Card key={`${item.id}-${item.sku}`} className="glass-card p-6 border-0 rounded-2xl overflow-hidden hover:shadow-xl transition-all duration-300">
                <div className="flex gap-4 sm:gap-6">
                  <Link
                    href={`/products/${item.id}`}
                    className="relative size-24 sm:size-32 bg-muted rounded-xl overflow-hidden flex-shrink-0 group block"
                    title={`View ${item.name} details`}
                  >
                    <ImageWithFallback src={item.image} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  </Link>

                  <div className="flex-1 flex flex-col justify-between py-1 min-w-0">
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <Link
                          href={`/products/${item.id}`}
                          className="group inline-flex items-center gap-1.5 min-w-0 hover:text-[var(--primary-color)] transition-colors"
                        >
                          <h3 className="text-lg font-bold text-foreground group-hover:text-[var(--primary-color)] line-clamp-1 transition-colors">
                            {item.name}
                          </h3>
                          <ExternalLink className="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        </Link>
                        <button onClick={() => handleRemoveItem(item.id, item.sku)} className="text-muted-foreground hover:text-red-500 p-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/10 transition-all">
                          <Trash2 className="size-5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {item.variant?.attributes?.map((attr: any) => (
                          <Badge key={attr.name} variant="secondary" className="bg-muted text-muted-foreground hover:bg-border dark:hover:bg-muted transition-colors">
                            {attr.name}: {attr.value}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-4">
                      <div className="flex items-center border border-border rounded-xl bg-background overflow-hidden shadow-sm">
                        <button onClick={() => handleUpdateQuantity(item.id, item.sku, item.quantity - 1)} className="p-2 hover:bg-muted dark:hover:bg-muted text-muted-foreground transition-colors">
                          <Minus className="size-4" />
                        </button>
                        <span className="w-12 text-center font-bold text-foreground">{item.quantity}</span>
                        <button onClick={() => handleUpdateQuantity(item.id, item.sku, item.quantity + 1)} className="p-2 hover:bg-muted dark:hover:bg-muted text-muted-foreground transition-colors">
                          <Plus className="size-4" />
                        </button>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-1">Total Price</p>
                        <p className="text-xl font-black text-[var(--primary-color)]">AED {(item.price * item.quantity).toFixed(2)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <Card className="lg:col-span-1 glass-card p-6 border-0 rounded-3xl sticky  self-start">
            <h2 className="text-xl font-bold text-foreground mb-6">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                <div className="flex justify-between text-muted-foreground font-medium">
                  <span>Subtotal</span>
                  <span className="text-foreground">AED {subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground font-medium">
                  <span>Shipping Estimate</span>
                  <span className="text-green-600">{shipping === 0 ? "FREE" : `AED ${shipping.toFixed(2)}`}</span>
                </div>
                {discount > 0 && appliedCoupon && (
                  <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span className="flex items-center gap-1.5 text-sm">
                      <Tag className="size-3.5" />
                      Discount ({appliedCoupon.code})
                    </span>
                    <span>-AED {discount.toFixed(2)}</span>
                  </div>
                )}
                {productReferralDiscount > 0 && (
                  <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span className="flex items-center gap-1.5 text-sm">
                      🎁 Product Referral Discount
                    </span>
                    <span>-AED {productReferralDiscount.toFixed(2)}</span>
                  </div>
                )}
                <Separator className="bg-muted" />
                <div className="flex justify-between items-center pt-2">
                  <span className="text-lg font-bold text-foreground">Order Total</span>
                  <div className="text-right">
                    {totalDiscount > 0 && (
                      <span className="text-xs text-muted-foreground line-through block">
                        AED {(subtotal + shipping).toFixed(2)}
                      </span>
                    )}
                    <span className="text-2xl font-black text-[var(--primary-color)]">AED {total.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Minimum Checkout Value Info & Progress */}
              {minimumCheckoutValue > 0 && (
                <div
                  className={`mb-5 p-3.5 rounded-2xl border ${
                    isBelowMinimumOrder
                      ? "bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                    <span>Minimum Checkout Value</span>
                    <span className="font-bold tabular-nums">AED {minimumCheckoutValue.toFixed(2)}</span>
                  </div>
                  {isBelowMinimumOrder ? (
                    <>
                      <div className="w-full h-2 rounded-full bg-amber-500/20 overflow-hidden mb-2">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--primary-color)] to-amber-500 transition-all duration-300"
                          style={{ width: `${minimumOrderProgress}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Balance to reach minimum</span>
                        <span className="text-[var(--primary-color)] tabular-nums">
                          AED {balanceToMinimumOrder.toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-85 mt-1">
                        Add <strong>AED {balanceToMinimumOrder.toFixed(2)}</strong> more to proceed to checkout.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs font-semibold">
                      ✓ Minimum order value reached — you can proceed to checkout!
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-4">
                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <Tag className="size-3.5 shrink-0" />
                        <span className="truncate">{appliedCoupon.code} applied</span>
                      </p>
                      <p className="text-[11px] text-emerald-600/90 dark:text-emerald-300/90">
                        Saved AED {discount.toFixed(2)}
                        {appliedCoupon.discountType === "percentage" && appliedCoupon.discountValue
                          ? ` (${appliedCoupon.discountValue}% off)`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer shrink-0"
                      title="Remove coupon"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input 
                      placeholder="Promo Code" 
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applyCoupon();
                        }
                      }}
                      className="glass-input border-0 rounded-xl uppercase font-mono"
                    />
                    <Button
                      variant="outline"
                      onClick={applyCoupon}
                      disabled={applyingCoupon || !couponCode.trim()}
                      className="font-bold border-2 border-border rounded-xl hover:bg-muted shrink-0"
                    >
                      {applyingCoupon ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
                    </Button>
                  </div>
                )}
                <Button
                  disabled={isBelowMinimumOrder}
                  className={`w-full h-14 font-bold text-base sm:text-lg rounded-2xl group transition-all border-0 ${
                    isBelowMinimumOrder
                      ? "bg-muted text-muted-foreground cursor-not-allowed opacity-75"
                      : "bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-[var(--primary-color)] text-inverse shadow-xl shadow-orange-500/20"
                  }`}
                  onClick={() => {
                    if (isBelowMinimumOrder) {
                      toast.error(
                        `Minimum checkout value is AED ${minimumCheckoutValue.toFixed(2)}. Add AED ${balanceToMinimumOrder.toFixed(2)} more to checkout.`
                      );
                      return;
                    }
                    router.push("/checkout");
                  }}
                >
                  {isBelowMinimumOrder ? (
                    <span>Add AED {balanceToMinimumOrder.toFixed(2)} more to Checkout</span>
                  ) : (
                    <>
                      Proceed to Checkout
                      <ArrowRight className="size-5 ml-2 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </Button>
              </div>

              <div className="mt-8 flex flex-col gap-4">
                <div className="flex items-center gap-3 text-sm text-muted-foreground font-medium">
                  <div className="size-1.5 bg-green-500 rounded-full" />
                  100% Secure Payments
                </div>
                <div className="flex items-center gap-3 text-sm text-muted-foreground font-medium">
                  <div className="size-1.5 bg-green-500 rounded-full" />
                  Delivery in 2-3 days
                </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

