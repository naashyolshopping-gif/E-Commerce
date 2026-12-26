"use client";

import { X, ShoppingCart, Trash2, Plus, Minus, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { Separator } from "./ui/separator";
import Link from "next/link";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useState, useEffect } from "react";
import { useCart, CartItem } from "../contexts/CartContext";
import { settingsApi } from "@/services/api";

export function CartDrawer() {
  const { 
    items, 
    subtotal, 
    isDrawerOpen: isOpen, 
    closeDrawer: onClose, 
    updateQuantity: onUpdateQuantity, 
    removeItem: onRemoveItem 
  } = useCart();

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
  }, []);

  const shipping = shippingOn
    ? (freeShippingThreshold > 0 && subtotal >= freeShippingThreshold ? 0 : shippingCharge)
    : 0;
  const total = subtotal + shipping;
  const isBelowMinimumOrder = minimumCheckoutValue > 0 && subtotal + 1e-6 < minimumCheckoutValue;
  const balanceToMinimumOrder = isBelowMinimumOrder
    ? Math.max(0, Math.round((minimumCheckoutValue - subtotal) * 100) / 100)
    : 0;
  const minimumOrderProgress =
    minimumCheckoutValue > 0
      ? Math.min(100, Math.round((subtotal / minimumCheckoutValue) * 100))
      : 100;

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 bg-inverse/60 z-40 transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={`fixed top-0 right-0 h-full w-full sm:w-[440px] bg-background shadow-2xl z-50 transform transition-transform duration-300 ease-out flex flex-col ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-background">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-xl shadow-lg">
              <ShoppingCart className="size-5 text-inverse" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">
                Shopping Cart
              </h2>
              <p className="text-sm text-muted-foreground">
                {items.length} {items.length === 1 ? "item" : "items"}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="hover:bg-muted dark:hover:bg-muted rounded-xl text-muted-foreground"
          >
            <X className="size-5" />
          </Button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-muted">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-6">
              <div className="p-8 bg-gradient-to-br from-orange-100 to-orange-200 dark:from-orange-900/20 dark:to-orange-800/20 rounded-full mb-6">
                <ShoppingCart className="size-20 text-orange-400 dark:text-orange-500" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">
                Your cart is empty
              </h3>
              <p className="text-muted-foreground mb-6">
                Add items to get started
              </p>
              <Button
                className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-inverse font-semibold px-8"
                asChild
              >
                <Link href="/products" onClick={onClose}>
                  Continue Shopping
                </Link>
              </Button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.id}-${item.sku}`}
                className="flex gap-4 p-3 bg-card border border-border rounded-xl shadow-sm group relative"
              >
                <Link
                  href={`/products/${item.id}`}
                  onClick={onClose}
                  className="relative size-20 sm:size-24 bg-muted rounded-lg overflow-hidden flex-shrink-0 block"
                >
                  <ImageWithFallback
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                </Link>

                <div className="flex-1 flex flex-col justify-between py-1 min-w-0">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <Link
                        href={`/products/${item.id}`}
                        onClick={onClose}
                        className="text-sm font-bold text-foreground line-clamp-1 group-hover:text-primary hover:underline transition-colors min-w-0"
                      >
                        {item.name}
                      </Link>
                      <button
                        onClick={() => onRemoveItem(item.id, item.sku)}
                        className="text-muted-foreground hover:text-red-500 p-1 rounded-lg transition-colors"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {item.variant?.attributes && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {item.variant.attributes.map((attr: any) => (
                          <span key={attr.name} className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md font-medium">
                            {attr.name}: {attr.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between mt-auto">
                    <div className="flex items-center border border-border rounded-lg bg-muted overflow-hidden">
                      <button
                        onClick={() => onUpdateQuantity(item.id, item.sku, item.quantity - 1)}
                        className="p-1.5 hover:bg-background text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold text-foreground">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => onUpdateQuantity(item.id, item.sku, item.quantity + 1)}
                        className="p-1.5 hover:bg-background text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold text-[var(--primary-color)]">
                      AED {(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-5 border-t border-border bg-background space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between text-muted-foreground">
                <span className="text-sm">Subtotal</span>
                <span className="font-semibold text-foreground">
                  AED {subtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span className="text-sm">Shipping</span>
                <span className="font-semibold text-green-600">
                  {shipping === 0 ? "FREE" : `AED ${shipping.toFixed(2)}`}
                </span>
              </div>
              <Separator className="bg-muted" />
              <div className="flex justify-between items-center pt-2">
                <span className="text-base font-bold text-foreground">
                  Total
                </span>
                <span className="text-xl font-black text-[var(--primary-color)]">
                  AED {total.toFixed(2)}
                </span>
              </div>
            </div>

            {minimumCheckoutValue > 0 && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  isBelowMinimumOrder
                    ? "bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200"
                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                }`}
              >
                <div className="flex items-center justify-between font-semibold mb-1">
                  <span>Min. Checkout Value</span>
                  <span className="font-bold tabular-nums">AED {minimumCheckoutValue.toFixed(2)}</span>
                </div>
                {isBelowMinimumOrder ? (
                  <>
                    <div className="w-full h-1.5 rounded-full bg-amber-500/20 overflow-hidden mb-1.5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--primary-color)] to-amber-500 transition-all duration-300"
                        style={{ width: `${minimumOrderProgress}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between font-bold text-[11px]">
                      <span>Balance needed</span>
                      <span className="text-[var(--primary-color)] tabular-nums">
                        AED {balanceToMinimumOrder.toFixed(2)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] font-semibold">✓ Minimum order value met</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="h-12 font-bold border-2 hover:bg-muted rounded-xl"
                asChild
              >
                <Link href="/cart" onClick={onClose}>
                  View Cart
                </Link>
              </Button>
              {isBelowMinimumOrder ? (
                <Button
                  disabled
                  className="h-12 font-bold bg-muted text-muted-foreground rounded-xl cursor-not-allowed text-xs px-2"
                  title={`Add AED ${balanceToMinimumOrder.toFixed(2)} more to reach the minimum checkout value`}
                >
                  Min. AED {minimumCheckoutValue.toFixed(0)}
                </Button>
              ) : (
                <Button
                  className="h-12 font-bold bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-inverse shadow-lg shadow-orange-500/20 rounded-xl"
                  asChild
                >
                  <Link href="/checkout" onClick={onClose}>
                    Checkout
                    <ArrowRight className="size-4 ml-2" />
                  </Link>
                </Button>
              )}
            </div>
            {shippingOn && freeShippingThreshold > 0 && (
              <p className="text-center text-[10px] text-muted-foreground dark:text-muted-foreground font-medium">
                {subtotal >= freeShippingThreshold
                  ? "✨ You qualify for Free shipping!"
                  : `✨ Free shipping on orders over AED ${freeShippingThreshold}`}
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

