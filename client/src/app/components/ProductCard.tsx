"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Heart, ShoppingCart, Eye, Share2, Zap } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { ShareModal } from "./ShareModal";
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
  const [shareOpen, setShareOpen] = useState(false);

  const productId = product?.id || (product as any)?._id || "";
  const isProductLiked = isLiked || (productId ? isInWishlist(productId) : false);

  const inStock = product?.inStock !== false;
  const priceNum = Number(product?.price) || 0;
  const origPriceNum = Number(product?.originalPrice) || 0;
  const hasDiscount = origPriceNum > 0 && origPriceNum > priceNum;
  const discountPercentage = hasDiscount
    ? Math.round(((origPriceNum - priceNum) / origPriceNum) * 100)
    : 0;

  const productUrl = typeof window !== "undefined"
    ? `${window.location.origin}/products/${productId}`
    : `/products/${productId}`;

  const handleShare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShareOpen(true);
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
    const val = Number(product.rating) || 0;
    return (
      <div className="flex items-center gap-0.5">
        {[...Array(5)].map((_, i) => (
          <Star
            key={i}
            className={`size-3.5 ${
              val > 0 && i < Math.floor(val)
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
              {/* Product Image */}
              <ImageWithFallback
                src={product.image}
                alt={product.name}
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
              />

              {/* Top-Right: Translucent Sleek Action Buttons (Like & Share) */}
              <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto">
                {/* Wishlist Button - Sleek, Translucent & Compact */}
                <button
                  type="button"
                  onClick={handleToggleLike}
                  disabled={isLiking}
                  className={`size-6 sm:size-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all duration-200 transform hover:scale-110 active:scale-95 border ${
                    isProductLiked
                      ? "bg-red-500 text-white border-red-500 shadow-sm"
                      : "bg-black/30 hover:bg-black/60 text-white border-white/20 hover:border-white/40"
                  } ${isLiking ? "animate-pulse" : ""}`}
                  aria-label={isProductLiked ? "Remove from wishlist" : "Add to wishlist"}
                  title={isProductLiked ? "Remove from wishlist" : "Add to wishlist"}
                >
                  <Heart
                    className={`size-3 sm:size-3.5 transition-all ${
                      isProductLiked ? "fill-white text-white" : "text-white"
                    }`}
                  />
                </button>

                {/* Share Button - Sleek, Translucent & Compact */}
                <button
                  type="button"
                  onClick={handleShare}
                  className="size-6 sm:size-7 rounded-full flex items-center justify-center bg-black/30 hover:bg-black/60 text-white border border-white/20 hover:border-white/40 backdrop-blur-md transition-all duration-200 transform hover:scale-110 active:scale-95"
                  title="Share product"
                  aria-label="Share product"
                >
                  <Share2 className="size-3 sm:size-3.5 text-white" />
                </button>

                {/* Quick View Button if enabled */}
                {showQuickView && (
                  <button
                    type="button"
                    onClick={handleQuickView}
                    className="size-6 sm:size-7 rounded-full flex items-center justify-center bg-black/30 hover:bg-black/60 text-white border border-white/20 hover:border-white/40 backdrop-blur-md transition-all duration-200 transform hover:scale-110 active:scale-95"
                    title="Quick view"
                    aria-label="Quick view"
                  >
                    <Eye className="size-3 sm:size-3.5 text-white" />
                  </button>
                )}
              </div>

              {/* Top-Left: Badges & Discount */}
              <div className="absolute top-2 left-2 z-10 flex flex-col items-start gap-1 pointer-events-none">
                {product.badge && (
                  <Badge className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-white text-[9px] sm:text-xs font-semibold px-2 py-0.5 shadow-sm border-0">
                    {product.badge}
                  </Badge>
                )}
                {hasDiscount && inStock && (
                  <div className="bg-red-500 text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded shadow-sm">
                    -{discountPercentage}%
                  </div>
                )}
                {!inStock && (
                  <Badge className="bg-red-600 text-white text-[9px] sm:text-xs font-semibold px-2 py-0.5 shadow-sm">
                    Out of Stock
                  </Badge>
                )}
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
                {product.rating || 0} ({product.reviews || 0})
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

      {/* Social Share Sheet Modal per Issue 34 */}
      <ShareModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        title={product.name}
        url={productUrl}
        image={product.image}
        description={`Check out ${product.name} on Global Premium - Nashyol!`}
      />
    </>
  );
}


