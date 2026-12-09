"use client";

import { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { toast } from "sonner";
import { showToast } from "../components/ui/sonner";
import { wishlistApi } from "@/services/api";

export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  category?: string;
  rating?: number;
  reviews?: number;
}

interface WishlistContextType {
  wishlist: WishlistItem[];
  addToWishlist: (product: any) => void;
  removeFromWishlist: (productId: string) => void;
  toggleWishlist: (product: any) => void;
  isInWishlist: (productId: string) => boolean;
  wishlistCount: number;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

function mapWishlistItem(item: any): WishlistItem {
  if (!item) return { id: "", name: "", price: 0, image: "" };
  const id = String(item.id || item._id || "");
  const v = item.variants?.[0] || {};
  const sellingPrice = Number(v.sellingPrice || item.offerPrice || item.price || 0);
  const rawOrig = Number(v.compareAtPrice || item.originalPrice || (item.offerPrice && item.price > item.offerPrice ? item.price : 0));
  return {
    id,
    name: item.title || item.name || "Product",
    price: sellingPrice,
    originalPrice: rawOrig > sellingPrice ? rawOrig : undefined,
    image: (Array.isArray(item.images) ? item.images[0] : item.image) || v.images?.[0] || v.image || "https://placehold.co/400x400?text=No+Image",
    category: typeof item.category === "object" ? item.category?.name : (typeof item.category === "string" && !item.category.match(/^[0-9a-fA-F]{24}$/) ? item.category : ""),
    rating: Number(item.rating) || 0,
    reviews: Number(item.numReviews || item.reviewsCount || (Array.isArray(item.reviews) ? item.reviews.length : item.reviews) || 0),
  };
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);

  // Load wishlist on mount
  useEffect(() => {
    // 1. Try to load from localStorage first for instant UI response
    const saved = localStorage.getItem("wishlist");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setWishlist(parsed.map(mapWishlistItem));
      } catch (error) {
        console.error("Failed to load wishlist from localStorage:", error);
      }
    }

    // 2. If token exists, sync with backend wishlist API
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
      wishlistApi
        .list()
        .then((data: any) => {
          if (Array.isArray(data)) {
            const mapped = data.map(mapWishlistItem);
            setWishlist(mapped);
            localStorage.setItem("wishlist", JSON.stringify(mapped));
          }
        })
        .catch((err) => {
          console.warn("Backend wishlist sync skipped/failed:", err.message);
        });
    }
  }, []);

  const idsRef = useRef<Set<string>>(new Set());

  // Keep idsRef updated with wishlist items
  useEffect(() => {
    idsRef.current = new Set(wishlist.map((i) => i.id));
    localStorage.setItem("wishlist", JSON.stringify(wishlist));
  }, [wishlist]);

  const addToWishlist = (product: any) => {
    const item = mapWishlistItem(product);
    if (!item.id) return;

    if (idsRef.current.has(item.id)) {
      return; // Already in wishlist, ignore duplicate clicks
    }

    idsRef.current.add(item.id);
    setWishlist((prev) => {
      if (prev.some((i) => i.id === item.id)) return prev;
      return [...prev, item];
    });

    showToast.success("Added to wishlist", {
      id: `wishlist-${item.id}`,
      description: item.name,
    });

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token && item.id.match(/^[0-9a-fA-F]{24}$/)) {
      wishlistApi.add(item.id).catch((err) => console.warn("Wishlist add API error:", err));
    }
  };

  const removeFromWishlist = (productId: string) => {
    if (!productId) return;
    const cleanId = String(productId);

    if (!idsRef.current.has(cleanId)) {
      return; // Not in wishlist, ignore duplicate clicks
    }

    idsRef.current.delete(cleanId);
    const existingItem = wishlist.find((i) => i.id === cleanId);
    setWishlist((prev) => prev.filter((i) => i.id !== cleanId));

    if (existingItem) {
      showToast.success("Removed from wishlist", {
        id: `wishlist-${cleanId}`,
        description: existingItem.name,
      });
    }

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token && cleanId.match(/^[0-9a-fA-F]{24}$/)) {
      wishlistApi.remove(cleanId).catch((err) => console.warn("Wishlist remove API error:", err));
    }
  };

  const toggleWishlist = (product: any) => {
    const item = mapWishlistItem(product);
    if (!item.id) return;

    if (idsRef.current.has(item.id)) {
      removeFromWishlist(item.id);
    } else {
      addToWishlist(product);
    }
  };

  const isInWishlist = (productId: string) => {
    if (!productId) return false;
    const cleanId = String(productId);
    return wishlist.some((item) => item.id === cleanId);
  };

  const wishlistCount = wishlist.length;

  return (
    <WishlistContext.Provider
      value={{
        wishlist,
        addToWishlist,
        removeFromWishlist,
        toggleWishlist,
        isInWishlist,
        wishlistCount,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}



