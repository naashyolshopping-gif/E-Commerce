"use client";

import { Heart, ShoppingCart, Trash2, ArrowRight, Star, Share2, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { ShareModal } from "../components/ShareModal";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";

interface WishlistPageProps {
  hideHero?: boolean;
}

export function WishlistPage({ hideHero = false }: WishlistPageProps = {}) {
  const router = useRouter();
  const { addItem, closeDrawer } = useCart();
  const { wishlist, removeFromWishlist } = useWishlist();
  const [shareProductItem, setShareProductItem] = useState<any>(null);

  const handleRemove = (id: string) => {
    removeFromWishlist(id);
  };

  const handleBuyNow = async (id: string) => {
    const product = wishlist.find((item) => item.id === id || (item as any)._id === id);
    if (product) {
      const pid = product.id || (product as any)._id;
      try {
        closeDrawer();
        await addItem(pid, (product as any).sku || pid, 1, {
          id: pid,
          sku: (product as any).sku || pid,
          name: product.name,
          price: product.price,
          image: product.image,
        }, false);
        closeDrawer();
        router.push("/checkout");
      } catch (error: any) {
        toast.error(error?.message || "Failed to proceed to checkout");
      }
    }
  };

  const handleAddToCart = async (id: string) => {
    const product = wishlist.find((item) => item.id === id || (item as any)._id === id);
    if (product) {
      const pid = product.id || (product as any)._id;
      try {
        await addItem(pid, (product as any).sku || pid, 1, {
          id: pid,
          sku: (product as any).sku || pid,
          name: product.name,
          price: product.price,
          image: product.image,
        });
        toast.success("Added to cart!");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to add to cart");
      }
    }
  };

  if (wishlist.length === 0) {
    if (hideHero) {
      return (
        <div className="glass-card p-8 md:p-12 text-center rounded-3xl border border-gray-200/50 dark:border-gray-700/50 shadow-xl">
          <div className="flex flex-col items-center gap-4">
            <div className="p-6 bg-gradient-to-br from-pink-100 to-pink-200 dark:from-pink-900/30 dark:to-pink-800/30 rounded-full">
              <Heart className="size-12 text-pink-400 dark:text-pink-500" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-foreground mb-2">Your wishlist is empty</h3>
              <p className="text-muted-foreground mb-6">Save items you love for later</p>
              <Button 
                onClick={() => router.push("/products")}
                className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-inverse shadow-lg"
              >
                Browse Products
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 dark:bg-transparent dark:from-transparent dark:via-transparent dark:to-transparent flex items-center justify-center p-4 pb-24 md:pb-4">
        <div className="glass-card p-12 text-center max-w-md rounded-3xl border border-gray-200/50 dark:border-gray-700/50 shadow-xl">
          <div className="p-6 bg-gradient-to-br from-pink-100 to-pink-200 dark:from-pink-900/30 dark:to-pink-800/30 rounded-full w-fit mx-auto mb-6">
            <Heart className="size-16 text-pink-400 dark:text-pink-500" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Your wishlist is empty
          </h2>
          <p className="text-muted-foreground mb-6">
            Start adding products you love
          </p>
          <Button className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-inverse shadow-lg hover:shadow-xl transition-all border-0" asChild>
            <Link href="/products">Browse Products</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={hideHero ? "w-full pb-12" : "min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 dark:bg-transparent dark:from-transparent dark:via-transparent dark:to-transparent pb-24 md:pb-0"}>
      {/* Hero Header */}
      {!hideHero && (
        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-pink-500 to-pink-600 dark:from-pink-600 dark:to-pink-800"></div>
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMzLjMxNCAwIDYgMi42ODYgNiA2cy0yLjY4NiA2LTYgNi02LTIuNjg2LTYtNiAyLjY4Ni02IDYtNnptLTEyIDEyYzMuMzE0IDAgNiAyLjY4NiA2IDZzLTIuNjg2IDYtNiA2LTYtMi42ODYtNi02IDIuNjg2LTYgNi02eiIgZmlsbD0iI2ZmZiIgZmlsbC1vcGFjaXR5PSIuMDUiLz48L2c+PC9zdmc+')] opacity-30"></div>
          
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
            <div className="flex items-center gap-4">
              <div className="p-4 bg-background/20 backdrop-blur-sm rounded-2xl">
                <Heart className="size-8 md:size-10 text-inverse" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-inverse drop-shadow-lg">My Wishlist</h1>
                <p className="text-inverse/90 text-sm md:text-base mt-1">
                  {wishlist.length} {wishlist.length === 1 ? "item" : "items"} saved
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={hideHero ? "w-full" : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"}>
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6">
          {wishlist.map((product, index) => {
            const productId = product.id || (product as any)._id || `wishlist-item-${index}`;
            return (
              <div
                key={productId}
                className="glass-card group overflow-hidden hover:shadow-2xl transition-all duration-300 rounded-xl sm:rounded-2xl border border-gray-200/50 dark:border-gray-700/50 flex flex-col justify-between"
              >
                <Link href={`/products/${productId}`} className="relative block aspect-square overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100 dark:from-card dark:to-muted">
                  <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 flex items-center gap-1 sm:gap-1.5">
                    <Button
                      size="icon"
                      variant="secondary"
                      className="glass-sm hover:bg-orange-500 hover:text-white size-7 sm:size-8 rounded-lg sm:rounded-xl border border-white/20 transition-all shadow-sm"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShareProductItem(product);
                      }}
                      title="Share product"
                    >
                      <Share2 className="size-3.5 sm:size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="secondary"
                      className="glass-sm hover:bg-red-50 dark:hover:bg-red-900/20 size-7 sm:size-8 rounded-lg sm:rounded-xl border border-white/20 transition-all shadow-sm"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleRemove(productId);
                      }}
                      title="Remove from wishlist"
                    >
                      <Trash2 className="size-3.5 sm:size-4 text-red-600" />
                    </Button>
                  </div>
                  <ImageWithFallback
                    src={product.image}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                </Link>
                <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-semibold text-xs sm:text-sm text-foreground mb-1.5 line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem] leading-snug">
                      <Link
                        href={`/products/${productId}`}
                        className="hover:text-[var(--primary-color)] transition-colors"
                      >
                        {product.name}
                      </Link>
                    </h3>
                    <div className="flex items-center gap-0.5 sm:gap-1 mb-1.5 sm:mb-2">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`size-3 sm:size-3.5 ${
                            product.rating && i < Math.floor(product.rating)
                              ? "fill-[var(--primary-color)] text-[var(--primary-color)]"
                              : "text-muted dark:text-muted-foreground"
                          }`}
                        />
                      ))}
                      <span className="text-[10px] sm:text-xs text-muted-foreground ml-0.5">
                        {product.rating ? `${product.rating} (${product.reviews || 0})` : "0 (0)"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-1 sm:gap-2 mb-2 sm:mb-3">
                      <span className="text-sm sm:text-lg font-bold text-[var(--primary-color)]">
                        AED {product.price}
                      </span>
                      {product.originalPrice && (
                        <>
                          <span className="text-[10px] sm:text-xs text-muted-foreground line-through">
                            AED {product.originalPrice}
                          </span>
                          <Badge className="ml-auto bg-gradient-to-r from-green-500 to-green-600 text-inverse text-[9px] sm:text-[10px] px-1 sm:px-1.5 py-0.5 font-bold">
                            {Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)}% OFF
                          </Badge>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2 mt-auto pt-1 sm:pt-2">
                    <Button
                      variant="outline"
                      className="w-full border-orange-500/40 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 font-semibold text-[10px] sm:text-xs h-8 sm:h-9 px-1 truncate rounded-lg sm:rounded-xl"
                      onClick={() => handleAddToCart(productId)}
                    >
                      <ShoppingCart className="size-3 sm:size-3.5 mr-0.5 sm:mr-1 shrink-0" />
                      <span className="truncate"><span className="hidden xs:inline">Add to </span>Cart</span>
                    </Button>
                    <Button
                      className="w-full bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white font-bold text-[10px] sm:text-xs h-8 sm:h-9 px-1 border-0 shadow-sm truncate rounded-lg sm:rounded-xl"
                      onClick={() => handleBuyNow(productId)}
                    >
                      <Zap className="size-3 sm:size-3.5 mr-0.5 sm:mr-1 shrink-0 fill-white" />
                      <span className="truncate">Buy<span className="hidden xs:inline"> Now</span></span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ShareModal
        isOpen={Boolean(shareProductItem)}
        onClose={() => setShareProductItem(null)}
        title={shareProductItem?.name || "Product"}
        url={
          shareProductItem
            ? `${typeof window !== "undefined" ? window.location.origin : ""}/products/${shareProductItem.id || shareProductItem._id}`
            : ""
        }
        image={shareProductItem?.image}
        description={`Check out ${shareProductItem?.name} on Global Premium - Nashyol!`}
      />
    </div>
  );
}


