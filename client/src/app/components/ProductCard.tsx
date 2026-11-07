"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Heart, ShoppingCart, Eye, Share2, Zap } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

interface Product {
  id: string;
  name: string;
  image: string;
  price: number;
  originalPrice?: number;
  category: string;
  rating: number;
  reviews: number;
  badge?: string;
  inStock?: boolean;
  sku?: string;
  defaultVariant?: { sku: string };
  description?: string;
}

interface ProductCardProps {
  product: Product;
  onLike?: (productId: string, productName: string) => void;
  isLiked?: boolean;
  showQuickView?: boolean;
  variant?: "default" | "compact" | "grid";
}

export function ProductCard({
  product,
  onLike,
  isLiked = false,
  showQuickView = false,
  variant = "default",
}: ProductCardProps) {
  const router = useRouter();
  const { addItem, closeDrawer } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const [showQuickViewModal, setShowQuickViewModal] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [isLiking, setIsLiking] = useState(false);

  const productId = product?.id || (product as any)?._id || "";
  const isProductLiked = isLiked || (productId ? isInWishlist(productId) : false);

  const inStock = product?.inStock !== false;
  const priceNum = Number(product?.price) || 0;
  const origPriceNum = Number(product?.originalPrice) || 0;
  const hasDiscount = origPriceNum > 0 && origPriceNum > priceNum;
  const discountPercentage = hasDiscount
    ? Math.round(((origPriceNum - priceNum) / origPriceNum) * 100)
    : 0;

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const productUrl = typeof window !== "undefined"
      ? `${window.location.origin}/products/${productId}`
      : `/products/${productId}`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: `Check out ${product.name} on Nashyol!`,
          url: productUrl,
        });
        toast.success("Shared successfully!", { id: `share-${productId}` });
        return;
      } catch (err: any) {
        if (err.name === "AbortError") return;
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(productUrl);
        toast.success("Product link copied to clipboard!", { id: `share-${productId}` });
      } catch (_) {
        toast.error("Failed to copy link", { id: `share-err-${productId}` });
      }
    }
  };

  const handleBuyNow = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!inStock) {
      toast.error("Product out of stock");
      return;
    }

    closeDrawer();
    setIsBuyingNow(true);
    try {
      const sku = product.defaultVariant?.sku || product.sku || "";
      await addItem(
        productId,
        sku,
        1,
        {
          id: productId,
          sku: sku,
          name: product.name,
          price: product.price,
          image: product.image,
        },
        false
      );
      closeDrawer();
      router.push("/checkout");
    } catch (err: any) {
      toast.error("Failed to proceed to checkout: " + (err.message || "Error"));
    } finally {
      setIsBuyingNow(false);
    }
  };


  // Handle add to cart with animation and feedback
  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!inStock) {
      toast.error("Product out of stock", {
        description: "This item is currently unavailable",
      });
      return;
    }

    setIsAddingToCart(true);

    // For ProductCard, we might not have the SKU. 
    // In a real scenario, we should either:
    // 1. Redirect to product detail
    // 2. Fetch the product to get the default variant
    // For now, if SKU is missing, we'll try to find it or redirect.
    
    try {
      // If the product has a default SKU or we are in a context where we know it
      const sku = product.sku || product.defaultVariant?.sku;
      
      if (sku) {
        await addItem(product.id, sku, 1, {
          id: product.id,
          sku: sku,
          name: product.name,
          price: product.price,
          image: product.image,
        });
        toast.success(`Added to cart!`, {
          description: product.name,
          duration: 2000,
        });
      } else {
        // If no SKU but we have a product ID, we can try to use a default SKU if available
        // or just redirect as a last resort. 
        const defaultSku = (product as any).id; // Fallback to ID if no SKU
        
        await addItem(productId, defaultSku, 1, {
          id: productId,
          sku: defaultSku,
          name: product.name,
          price: product.price,
          image: product.image,
        });
        
        toast.success(`Added to cart!`, {
          description: product.name,
          duration: 2000,
        });
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to add to cart");
    } finally {
      setIsAddingToCart(false);
    }
  };

  // Handle wishlist toggle with animation
  const handleToggleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setIsLiking(true);

    if (onLike) {
      onLike(productId, product.name);
    } else {
      toggleWishlist(product);
    }

    setIsLiking(false);
  };

  // Handle quick view
  const handleQuickView = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowQuickViewModal(true);
  };

  // Render stars for rating
  const renderStars = () => {
    return (
      <div className="flex items-center gap-0.5">
        {[...Array(5)].map((_, i) => (
          <Star
            key={i}
            className={`size-3.5 ${
              i < Math.floor(product.rating)
                ? "fill-[var(--primary-color)] text-[var(--primary-color)]"
                : "text-muted dark:text-muted-foreground"
            }`}
          />
        ))}
      </div>
    );
  };

  return (
    <>
      <Link href={`/products/${product.id}`} className="block group">
        <div
          className={`glass-card rounded-xl sm:rounded-2xl overflow-hidden transition-all duration-300 h-full flex flex-col ${
            variant === "compact" ? "p-2 sm:p-3" : "p-3 sm:p-4"
          }`}
        >
          {/* Product Image Container */}
          <div className="relative mb-3 sm:mb-4 rounded-lg sm:rounded-xl overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900">
            <div className="aspect-square relative">
              {/* Badges */}
              <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-10 flex flex-col gap-1 sm:gap-2">
                {product.badge && (
                  <Badge className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-inverse text-[9px] sm:text-xs font-semibold px-2 sm:px-3 py-0.5 sm:py-1 shadow-lg border-0">
                    {product.badge}
                  </Badge>
                )}
                {!inStock && (
                  <Badge className="bg-red-500 text-inverse text-[9px] sm:text-xs font-semibold px-2 sm:px-3 py-0.5 sm:py-1 shadow-lg">
                    Out of Stock
                  </Badge>
                )}
              </div>

              {/* Product Image */}
              <ImageWithFallback
                src={product.image}
                alt={product.name}
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
              />

              {/* Action Overlay - Always visible for better accessibility */}
              <div className="absolute inset-0 bg-black/5 dark:bg-black/10 opacity-100 transition-opacity duration-300 flex items-center justify-center gap-2 pointer-events-none group-hover:pointer-events-auto">
                {/* Wishlist Button */}
                <button
                  onClick={handleToggleLike}
                  disabled={isLiking}
                  className={`p-2 sm:p-3 rounded-full backdrop-blur-sm transition-all duration-300 transform hover:scale-110 active:scale-95 touch-manipulation border border-white/10 ${
                    isProductLiked
                      ? "bg-red-500 text-white shadow-lg"
                      : "bg-background/90 dark:bg-card text-foreground hover:bg-red-500 hover:text-white"
                  } ${isLiking ? "animate-pulse" : ""}`}
                  style={{
                    WebkitTapHighlightColor: 'rgba(239, 68, 68, 0.2)',
                    touchAction: 'manipulation',
                  }}
                  aria-label={isProductLiked ? "Remove from wishlist" : "Add to wishlist"}
                >
                  <Heart
                    className={`size-4 sm:size-5 transition-all ${
                      isProductLiked ? "fill-white text-white" : ""
                    }`}
                  />
                </button>

                {/* Quick View Button */}
                {showQuickView && (
                  <button
                    onClick={handleQuickView}
                    className="p-2 sm:p-3 bg-background/90 dark:bg-card text-foreground rounded-full backdrop-blur-sm hover:bg-[var(--primary-color)] hover:text-inverse transition-all duration-300 transform hover:scale-110 active:scale-95 touch-manipulation border border-white/10"
                    style={{
                      WebkitTapHighlightColor: 'rgba(247, 147, 26, 0.2)',
                      touchAction: 'manipulation',
                    }}
                    aria-label="Quick view"
                  >
                    <Eye className="size-4 sm:size-5" />
                  </button>
                )}

                {/* Quick Add to Cart Button */}
                <button
                  onClick={handleAddToCart}
                  disabled={!inStock || isAddingToCart}
                  className={`p-2 sm:p-3 rounded-full backdrop-blur-sm transition-all duration-300 transform hover:scale-110 active:scale-95 touch-manipulation border border-white/10 ${
                    !inStock
                      ? "bg-gray-400 cursor-not-allowed"
                      : "bg-[var(--primary-color)] hover:bg-orange-600 text-inverse"
                  } ${isAddingToCart ? "animate-pulse" : ""}`}
                  style={{
                    WebkitTapHighlightColor: 'rgba(247, 147, 26, 0.2)',
                    touchAction: 'manipulation',
                  }}
                  aria-label="Add to cart"
                >
                  <ShoppingCart className="size-4 sm:size-5" />
                </button>

                {/* Share Button */}
                <button
                  onClick={handleShare}
                  className="p-2 sm:p-3 bg-background/90 dark:bg-card text-foreground rounded-full backdrop-blur-sm hover:bg-blue-600 hover:text-white transition-all duration-300 transform hover:scale-110 active:scale-95 touch-manipulation border border-white/10"
                  style={{
                    WebkitTapHighlightColor: 'rgba(37, 99, 235, 0.2)',
                    touchAction: 'manipulation',
                  }}
                  title="Share product"
                  aria-label="Share product"
                >
                  <Share2 className="size-4 sm:size-5" />
                </button>
              </div>

              {/* Top-Right: Discount Badge & Share Button */}
              <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 z-10 flex flex-col items-end gap-1.5 pointer-events-auto">
                {hasDiscount && inStock && (
                  <div className="bg-red-500 text-inverse text-[10px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg shadow-lg">
                    -{discountPercentage}%
                  </div>
                )}
                <button
                  onClick={handleShare}
                  className="p-1.5 sm:p-2 rounded-full bg-background/90 dark:bg-card text-foreground hover:bg-[var(--primary-color)] hover:text-white shadow-md transition-all duration-300 transform hover:scale-110 active:scale-95 border border-white/10"
                  title="Share product"
                  aria-label="Share product"
                >
                  <Share2 className="size-3.5 sm:size-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Product Info */}
          <div className="flex-1 flex flex-col space-y-2 sm:space-y-3">
            {/* Category */}
            <span className="text-[10px] sm:text-xs text-[var(--primary-color)] font-semibold uppercase tracking-wide">
              {product.category}
            </span>

            {/* Product Name */}
            <h3 className="text-sm sm:text-base font-semibold text-foreground line-clamp-2 min-h-[2.5rem] sm:min-h-[3rem] leading-snug">
              {product.name}
            </h3>

            {/* Rating */}
            <div className="flex items-center gap-1 sm:gap-2">
              {renderStars()}
              <span className="text-[10px] sm:text-xs text-muted-foreground font-medium">
                {product.rating} ({product.reviews})
              </span>
            </div>

            {/* Price Section */}
            <div className="flex items-end justify-between pt-1 sm:pt-2 mt-auto">
              <div className="flex flex-col gap-0.5 sm:gap-1">
                <span className="text-base sm:text-xl font-bold text-[var(--primary-color)]">
                  AED {priceNum.toFixed(2)}
                </span>
                {hasDiscount && (
                  <span className="text-[11px] sm:text-xs text-muted-foreground line-through">
                    AED {origPriceNum.toFixed(2)}
                  </span>
                )}
              </div>
              {hasDiscount && (
                <div className="bg-green-50 dark:bg-green-900/20 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg">
                  <span className="text-[10px] sm:text-xs font-bold text-green-600 dark:text-green-400">
                    SAVE AED {(origPriceNum - priceNum).toFixed(2)}
                  </span>
                </div>
              )}
            </div>

            {/* Action Buttons: Add to Cart & Buy Now */}
            <div className="grid grid-cols-2 gap-2 mt-2 sm:mt-3">
              <Button
                onClick={handleAddToCart}
                disabled={!inStock || isAddingToCart}
                variant="outline"
                className="w-full h-8 sm:h-9 text-[11px] sm:text-xs font-semibold border-orange-500/40 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 px-1"
              >
                <ShoppingCart className="size-3 mr-1 shrink-0" />
                <span className="truncate">{!inStock ? "Out of Stock" : isAddingToCart ? "Adding..." : "Add to Cart"}</span>
              </Button>
              <Button
                onClick={handleBuyNow}
                disabled={!inStock || isBuyingNow}
                className="w-full h-8 sm:h-9 text-[11px] sm:text-xs font-bold bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white shadow-sm px-1 border-0"
              >
                <Zap className="size-3 mr-1 shrink-0 fill-white" />
                <span className="truncate">{isBuyingNow ? "Opening..." : "Buy Now"}</span>
              </Button>
            </div>
          </div>
        </div>
      </Link>

      {/* Quick View Modal */}
      {showQuickView && (
        <Dialog open={showQuickViewModal} onOpenChange={setShowQuickViewModal}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold text-foreground">
                {product.name}
              </DialogTitle>
              <DialogDescription>
                Quick view product details
              </DialogDescription>
            </DialogHeader>
            <div className="grid md:grid-cols-2 gap-6 py-4">
              {/* Image */}
              <div className="rounded-xl overflow-hidden bg-muted">
                <ImageWithFallback
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Details */}
              <div className="space-y-4">
                <div>
                  <span className="text-sm text-[var(--primary-color)] font-semibold uppercase">
                    {product.category}
                  </span>
                  <h3 className="text-xl font-bold text-foreground mt-1">
                    {product.name}
                  </h3>
                </div>

                {/* Rating */}
                <div className="flex items-center gap-2">
                  {renderStars()}
                  <span className="text-sm text-muted-foreground">
                    {product.rating} ({product.reviews} reviews)
                  </span>
                </div>

                {/* Price */}
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-bold text-[var(--primary-color)]">
                    ${priceNum.toFixed(2)}
                  </span>
                  {hasDiscount && (
                    <>
                      <span className="text-xl text-muted-foreground line-through">
                        ${origPriceNum.toFixed(2)}
                      </span>
                      <Badge className="bg-green-500">-{discountPercentage}%</Badge>
                    </>
                  )}
                </div>

                {/* Description */}
                {product.description && (
                  <p className="text-muted-foreground">
                    {product.description}
                  </p>
                )}

                {/* Stock Status */}
                <div>
                  {inStock ? (
                    <span className="text-green-600 font-medium">✓ In Stock</span>
                  ) : (
                    <span className="text-red-600 font-medium">✗ Out of Stock</span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4">
                  <Button
                    onClick={handleAddToCart}
                    disabled={!inStock || isAddingToCart}
                    className="flex-1 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-inverse h-12 border-0"
                  >
                    <ShoppingCart className="size-5 mr-2" />
                    {!inStock ? "Out of Stock" : "Add to Cart"}
                  </Button>
                  <Link href={`/products/${product.id}`} className="flex-1">
                    <Button className="w-full h-12" variant="outline">
                      View Details
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}


