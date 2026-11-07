"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { useAuth } from "./AuthContext";
import { cartApi } from "@/services/api";

export interface CartItem {
  id: string; // Product ID
  sku: string; // Variant SKU
  name: string;
  price: number;
  quantity: number;
  image: string;
  deliveryCharge?: number;
  variant?: any;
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
  return {
    id: apiItem.productId || p._id,
    sku: apiItem.sku,
    name: p.title || p.name || "",
    price: apiItem.price || v.sellingPrice || p.offerPrice || p.price || 0,
    quantity: apiItem.quantity,
    image: v.image || images[0] || "",
    deliveryCharge: Number(p.deliveryCharge) || 0,
    variant: v,
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [subtotal, setSubtotal] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const calculateSubtotal = (cartItems: CartItem[]) => {
    return cartItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
  };

  const refreshCart = useCallback(async () => {
    if (!token) return;
    try {
      const data = await cartApi.get();
      const mapped = (data.items || []).map(mapApiItemToCartItem);
      setItems(mapped);
      setSubtotal(data.subtotal ?? calculateSubtotal(mapped));
      setIsLoaded(true);
    } catch {
      setItems([]);
      setSubtotal(0);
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
          setSubtotal(parsed.subtotal || calculateSubtotal(cartItems));
        } catch {}
      }
      setIsLoaded(true);
    }
  }, [token, refreshCart]);

  // Persist local cart
  useEffect(() => {
    if (isLoaded && !token) {
      const sub = calculateSubtotal(items);
      setSubtotal(sub);
      localStorage.setItem("cart", JSON.stringify({ items, subtotal: sub }));
    }
  }, [items, token, isLoaded]);

  const addItem = useCallback(
    async (
      productId: string,
      sku: string,
      quantity: number = 1,
      fallbackItem?: Omit<CartItem, "quantity">,
      openDrawer: boolean = true
    ) => {
      const attributes = fallbackItem?.variant?.attributes;
      const prefCode = typeof window !== "undefined" ? localStorage.getItem("nashyol_pref_" + productId) : null;

      // Optimistic instant local update
      if (fallbackItem) {
        setItems((prev) => {
          const existing = prev.find((i) => i.id === productId && i.sku === sku);
          if (existing) {
            return prev.map((i) =>
              i.id === productId && i.sku === sku
                ? { ...i, quantity: i.quantity + quantity }
                : i
            );
          }
          return [...prev, { ...fallbackItem, quantity }];
        });
      }

      if (token) {
        try {
          const varId = fallbackItem?.variant?._id || fallbackItem?.variant?.id;
          await cartApi.add(productId, sku, quantity, attributes, prefCode || undefined, varId);
          refreshCart().catch(() => {});
        } catch (e: any) {
          throw new Error(e instanceof Error ? e.message : "Failed to add item to cart");
        }
      }

      if (openDrawer) {
        setIsDrawerOpen(true);
      }
    },
    [token, refreshCart]
  );

  const removeItem = useCallback(
    async (productId: string, sku: string) => {
      setItems((prev) => prev.filter((i) => !(i.id === productId && (!sku || i.sku === sku))));
      if (token) {
        try {
          await cartApi.remove(productId, sku);
          await refreshCart();
        } catch (e) {
          console.error("Failed to remove item from cart:", e);
          await refreshCart();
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
      if (token) {
        try {
          await cartApi.update(productId, sku, quantity);
          await refreshCart();
        } catch (e) {
          throw e;
        }
      } else {
        setItems((prev) =>
          prev.map((i) => (i.id === productId && i.sku === sku ? { ...i, quantity } : i))
        );
      }
    },
    [token, refreshCart, removeItem]
  );

  const openDrawer = () => setIsDrawerOpen(true);
  const closeDrawer = () => setIsDrawerOpen(false);
  const clearCart = useCallback(() => {
    setItems([]);
    setSubtotal(0);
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

