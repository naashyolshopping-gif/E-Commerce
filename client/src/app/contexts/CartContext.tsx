"use client";

import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import { useAuth } from "./AuthContext";
import { cartApi } from "@/services/api";

export interface ProductReferralConfig {
  enabled?: boolean;
  customerDiscountType?: string;
  customerDiscountValue?: number;
  referrerRewardType?: string;
  referrerRewardValue?: number;
}

export interface CartItem {
  id: string; // Product ID
  sku: string; // Variant SKU
  name: string;
  price: number;
  quantity: number;
  image: string;
  deliveryCharge?: number;
  variant?: any;
  productReferralCode?: string | null;
  productReferral?: ProductReferralConfig | null;
}

interface CartContextType {
  items: CartItem[];
  isDrawerOpen: boolean;
  subtotal: number;
  addItem: (
    productId: string,
    sku: string,
    quantity?: number,
    fallbackItem?: Omit<CartItem, "quantity">,
    openDrawer?: boolean
  ) => Promise<void>;
  updateQuantity: (productId: string, sku: string, quantity: number) => Promise<void>;
  removeItem: (productId: string, sku: string) => Promise<void>;
  openDrawer: () => void;
  closeDrawer: () => void;
  clearCart: () => void;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

function mapApiItemToCartItem(apiItem: any): CartItem {
  const p = apiItem.product || {};
  const v = apiItem.variant || {};
  if (apiItem.attributes && apiItem.attributes.length > 0) {
    v.attributes = apiItem.attributes;
  }
  const images = p.images || [];
  const prodId = apiItem.productId || p._id;
  return {
    id: prodId,
    sku: apiItem.sku,
    name: p.title || p.name || "",
    price: apiItem.price || v.sellingPrice || p.offerPrice || p.price || 0,
    quantity: apiItem.quantity,
    image: v.image || images[0] || "",
    deliveryCharge: Number(p.deliveryCharge) || 0,
    variant: v,
    productReferralCode: apiItem.productReferralCode || null,
    productReferral: p.productReferral || null,
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const pendingQtyTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const itemsRef = useRef<CartItem[]>([]);

  // Purge any legacy nashyol_pref_* keys from localStorage so direct visits never inherit old referrals
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("nashyol_pref_")) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const subtotal = useMemo(() => {
    return items.reduce((acc, i) => acc + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0);
  }, [items]);

  const refreshCart = useCallback(async () => {
    if (!token) return;
    try {
      const data = await cartApi.get();
      const mapped = (data.items || []).map(mapApiItemToCartItem);
      setItems(mapped);
      setIsLoaded(true);
    } catch {
      setItems([]);
      setIsLoaded(true);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      refreshCart();
    } else {
      // Load from local storage for non-logged in users
      const localCart = localStorage.getItem("cart");
      if (localCart) {
        try {
          const parsed = JSON.parse(localCart);
          const cartItems = parsed.items || [];
          setItems(cartItems);
        } catch {}
      }
      setIsLoaded(true);
    }
  }, [token, refreshCart]);

  // Persist local cart
  useEffect(() => {
    if (isLoaded && !token) {
      localStorage.setItem("cart", JSON.stringify({ items, subtotal }));
    }
  }, [items, subtotal, token, isLoaded]);

  const addItem = useCallback(
    async (
      productId: string,
      sku: string,
      quantity: number = 1,
      fallbackItem?: Omit<CartItem, "quantity">,
      openDrawer: boolean = true
    ) => {
      const attributes = fallbackItem?.variant?.attributes;
      const isRefEnabled = fallbackItem?.productReferral ? Boolean(fallbackItem.productReferral.enabled) : true;
      const effectivePref =
        isRefEnabled && fallbackItem?.productReferralCode && String(fallbackItem.productReferralCode).trim()
          ? String(fallbackItem.productReferralCode).toUpperCase().trim()
          : null;
      const previousItems = itemsRef.current;

      // Instant optimistic UI update + immediate drawer open (no network delay!)
      if (fallbackItem) {
        setItems((prev) => {
          const existing = prev.find((i) => i.id === productId && i.sku === sku);
          if (existing) {
            return prev.map((i) =>
              i.id === productId && i.sku === sku
                ? {
                    ...i,
                    quantity: i.quantity + quantity,
                    productReferralCode: effectivePref,
                    productReferral: fallbackItem.productReferral ?? i.productReferral ?? null,
                  }
                : i
            );
          }
          return [...prev, { ...fallbackItem, quantity, productReferralCode: effectivePref }];
        });
      }

      if (openDrawer) {
        setIsDrawerOpen(true);
      }

      if (token) {
        try {
          const varId = fallbackItem?.variant?._id || fallbackItem?.variant?.id;
          await cartApi.add(productId, sku, quantity, attributes, effectivePref, varId);
          // Background reconcile without blocking UI
          refreshCart().catch(() => {});
        } catch (e: any) {
          // Roll back optimistic state on server rejection (e.g. out of stock)
          setItems(previousItems);
          refreshCart().catch(() => {});
          throw new Error(e instanceof Error ? e.message : "Failed to add item to cart");
        }
      }
    },
    [token, refreshCart]
  );

  const removeItem = useCallback(
    async (productId: string, sku: string) => {
      const timerKey = `${productId}::${sku}`;
      const existingTimer = pendingQtyTimers.current.get(timerKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
        pendingQtyTimers.current.delete(timerKey);
      }

      const previousItems = itemsRef.current;
      // Instant optimistic removal
      setItems((prev) => prev.filter((i) => !(i.id === productId && (!sku || i.sku === sku))));
      if (token) {
        try {
          await cartApi.remove(productId, sku);
        } catch (e) {
          console.error("Failed to remove item from cart:", e);
          setItems(previousItems);
          refreshCart().catch(() => {});
        }
      }
    },
    [token, refreshCart]
  );

  const updateQuantity = useCallback(
    async (productId: string, sku: string, quantity: number) => {
      if (quantity < 1) {
        await removeItem(productId, sku);
        return;
      }

      // Instant optimistic quantity update (zero lag on rapid +/- clicks)
      setItems((prev) =>
        prev.map((i) => (i.id === productId && i.sku === sku ? { ...i, quantity } : i))
      );

      if (token) {
        const timerKey = `${productId}::${sku}`;
        const existingTimer = pendingQtyTimers.current.get(timerKey);
        if (existingTimer) clearTimeout(existingTimer);

        return new Promise<void>((resolve, reject) => {
          const timer = setTimeout(async () => {
            pendingQtyTimers.current.delete(timerKey);
            try {
              await cartApi.update(productId, sku, quantity);
              resolve();
            } catch (e) {
              // Sync accurate server stock/quantity on error
              refreshCart().catch(() => {});
              reject(e);
            }
          }, 220);
          pendingQtyTimers.current.set(timerKey, timer);
        });
      }
    },
    [token, refreshCart, removeItem]
  );

  const openDrawer = () => setIsDrawerOpen(true);
  const closeDrawer = () => setIsDrawerOpen(false);
  const clearCart = useCallback(() => {
    pendingQtyTimers.current.forEach((t) => clearTimeout(t));
    pendingQtyTimers.current.clear();
    setItems([]);
    if (typeof window !== "undefined") {
      localStorage.removeItem("cart");
    }
  }, []);

  const value = {
    items,
    isDrawerOpen,
    subtotal,
    addItem,
    updateQuantity,
    removeItem,
    openDrawer,
    closeDrawer,
    clearCart,
    refreshCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}

