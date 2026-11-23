"use client";

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Star, ShoppingCart, Heart, Share2, Truck, Shield, RotateCcw, ChevronLeft, Plus, Minus, Zap, Check, MessageSquare, X, Loader2 } from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { Separator } from "../components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { toast } from "sonner";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { ShareModal } from "../components/ShareModal";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { useAuth } from "../contexts/AuthContext";
import { productsApi, reviewsApi, referralsApi } from "@/services/api";
import { useRealtimeProductLive } from "../contexts/SocketContext";

const COLOR_HEX_MAP: Record<string, string> = {
  black: "#111827",
  "space black": "#1f242d",
  white: "#f9fafb",
  blue: "#2563eb",
  "midnight blue": "#1e3a8a",
  navy: "#0f172a",
  "navy blue": "#0f172a",
  red: "#dc2626",
  green: "#16a34a",
  "emerald green": "#059669",
  olive: "#556b2f",
  "olive green": "#556b2f",
  grey: "#6b7280",
  gray: "#6b7280",
  silver: "#cbd5e1",
  gold: "#eab308",
  "rose gold": "#f43f5e",
  yellow: "#eab308",
  orange: "#ea580c",
  purple: "#9333ea",
  brown: "#78350f",
  walnut: "#5c3d2e",
  oak: "#b58d59",
  beige: "#f5f5dc",
};

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useRouter();
  const router = navigate;
  const { addItem, closeDrawer } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<any[]>([]);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const [productRefSettings, setProductRefSettings] = useState<any>(null);
  const [copiedProductLink, setCopiedProductLink] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  // Per Issue 19: Immediately scroll to top when entering product detail page
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    router.prefetch("/checkout");
  }, [id, router]);

  useEffect(() => {
    referralsApi.getSettings()
      .then(s => setProductRefSettings(s))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (product && searchParams) {
      const pref = searchParams.get("pref") || searchParams.get("ref");
      if (pref && typeof window !== "undefined") {
        localStorage.setItem("nashyol_pref_" + product._id, pref.toUpperCase().trim());
      }
    }
  }, [product, searchParams]);

  const isFixedProductReward = String(productRefSettings?.productReferrerRewardType || "").toLowerCase().includes("fix");
  const productRewardLabel = isFixedProductReward
    ? `AED ${productRefSettings?.productReferrerRewardValue || 25}`
    : `${productRefSettings?.productReferrerRewardValue || 5}%`;

  const handleCopyProductReferral = () => {
    if (!user) {
      toast.error("Please login to share your product referral link");
      navigate.push("/login");
      return;
    }
    const code = user.referralCode;
    if (!code) {
      toast.error("Referral code not available. Please visit Rewards page.");
      return;
    }
    const slugOrId = product.slug || product._id;
    const url = `${window.location.origin}/products/${slugOrId}?pref=${code}`;
    navigator.clipboard.writeText(url);
    setCopiedProductLink(true);
    toast.success(`Product referral link copied! Earn ${productRewardLabel} in points when friends buy!`);
    setTimeout(() => setCopiedProductLink(false), 2500);
  };

  // Review Modal states
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [activeTab, setActiveTab] = useState("description");

  useEffect(() => {
    if (!id) return;
    const fetchData = async () => {
      try {
        const [prodData, reviewsData] = await Promise.all([
          productsApi.byId(id as string),
          reviewsApi.listByProduct(id as string),
        ]);
        setProduct(prodData);
        setReviews(reviewsData);
        
        // Select first variant as default
        if (prodData.variants?.length > 0) {
          const firstVariant = prodData.variants[0];
          const initialAttrs: Record<string, string> = {};
          firstVariant.attributes.forEach((a: any) => {
            initialAttrs[a.name] = a.value;
          });
          setSelectedAttributes(initialAttrs);
        }
      } catch (err) {
        toast.error("Failed to load product details");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  useRealtimeProductLive(typeof id === "string" ? id : null, {
    onProductUpdated: (updated) => {
      setProduct((prev: any) => (prev ? { ...prev, ...updated } : prev));
    },
    onInventoryUpdated: (stockData) => {
      setProduct((prev: any) => {
        if (!prev) return prev;
        const variants = (prev.variants || []).map((v: any) => {
          if (
            (stockData.variantId && String(v._id) === String(stockData.variantId)) ||
            (stockData.sku && v.sku === stockData.sku)
          ) {
            return { ...v, currentStock: stockData.currentStock };
          }
          return v;
        });
        return { ...prev, variants };
      });
    },
    onReviewCreated: (review) => {
      setReviews((prev: any) => [review, ...(prev || [])]);
      if (review.productRating !== undefined) {
        setProduct((prev: any) => (prev ? { ...prev, modeRating: review.productRating, totalReviews: review.totalReviews } : prev));
      }
    },
  });

  // Find selected variant based on selected attributes
  const selectedVariant = useMemo(() => {
    if (!product || !product.variants || product.variants.length === 0) return null;
    const activeVariants = product.variants.filter((v: any) => v.isActive !== false);
    const match = activeVariants.find((v: any) => 
      !v.attributes || v.attributes.length === 0 || v.attributes.every((a: any) => selectedAttributes[a.name] === a.value)
    );
    return match || activeVariants[0] || product.variants[0];
  }, [product, selectedAttributes]);

  // Find current selected color name
  const currentColorVal = useMemo(() => {
    const colorKey = Object.keys(selectedAttributes).find(k => ["colour", "color", "shade"].includes(k.toLowerCase()));
    return colorKey ? selectedAttributes[colorKey] : null;
  }, [selectedAttributes]);

  // Map of images per color variant group
  const colorImagesMap = useMemo(() => {
    if (!product || !product.variants) return {};
    const map: Record<string, string[]> = {};
    product.variants.forEach((v: any) => {
      const colorAttr = (v.attributes || []).find((a: any) => ["colour", "color", "shade"].includes((a.name || "").toLowerCase()));
      if (colorAttr && colorAttr.value) {
        const cVal = colorAttr.value;
        if (!map[cVal]) map[cVal] = [];
        const vImages = Array.isArray(v.images) && v.images.length > 0 ? v.images : (v.image ? [v.image] : []);
        vImages.forEach((img: string) => {
          if (img && !map[cVal].includes(img)) {
            map[cVal].push(img);
          }
        });
      }
    });
    return map;
  }, [product]);

  // Gallery images dynamically prioritize selected variant/color, while keeping all product images accessible
  const activeImages = useMemo(() => {
    const list: string[] = [];
    const addImg = (img?: string) => {
      if (img && typeof img === "string" && img.trim() && !list.includes(img.trim())) {
        list.push(img.trim());
      }
    };

    // 1. Variant specific images first
    if (selectedVariant?.images && Array.isArray(selectedVariant.images)) {
      selectedVariant.images.forEach(addImg);
    }
    if (selectedVariant?.image) {
      addImg(selectedVariant.image);
    }

    // 2. Color specific images
    if (currentColorVal && colorImagesMap[currentColorVal]) {
      colorImagesMap[currentColorVal].forEach(addImg);
    }

    // 3. Always append base product images so the view is never blocked/limited
    if (Array.isArray(product?.images)) {
      product.images.forEach(addImg);
    }

    return list.length > 0 ? list : (product?.images || []);
  }, [selectedVariant, currentColorVal, colorImagesMap, product]);

  useEffect(() => {
    setSelectedImage(0);
  }, [selectedVariant, currentColorVal]);

  const getColorThumbnail = (colorVal: string) => {
    if (colorImagesMap[colorVal] && colorImagesMap[colorVal].length > 0) {
      return colorImagesMap[colorVal][0];
    }
    const match = (product?.variants || []).find((v: any) =>
      v.attributes?.some((a: any) => ["colour", "color", "shade"].includes((a.name || "").toLowerCase()) && a.value.toLowerCase() === colorVal.toLowerCase())
    );
    if (match?.images?.[0]) return match.images[0];
    if (match?.image) return match.image;
    return product?.images?.[0] || "";
  };

  // Dynamic attributes list
  const attributesMap = useMemo(() => {
    if (!product) return {};
    const map: Record<string, string[]> = {};

    // 1. If product has configured attributes
    if (Array.isArray(product.attributes) && product.attributes.length > 0) {
      product.attributes.forEach((a: any) => {
        if (a?.name && Array.isArray(a?.values) && a.values.length > 0) {
          map[a.name] = a.values;
        }
      });
      if (Object.keys(map).length > 0) return map;
    }

    // 2. Infer from variants
    if (Array.isArray(product.variants)) {
      product.variants.forEach((v: any) => {
        if (v.attributes) {
          v.attributes.forEach((a: any) => {
            if (!map[a.name]) map[a.name] = [];
            if (!map[a.name].includes(a.value)) {
              map[a.name].push(a.value);
            }
          });
        }
      });
    }
    return map;
  }, [product]);

  // Check option compatibility and stock status
  const getOptionStatus = (attrName: string, value: string) => {
    if (!product || !product.variants || product.variants.length === 0) {
      return { exists: true, inStock: true, count: 0 };
    }

    const isColorAttr = ["colour", "color", "shade"].includes(attrName.toLowerCase());

    // Color cards should never be blocked/dimmed when selecting another attribute
    if (isColorAttr) {
      const colorVariants = product.variants.filter((v: any) =>
        v.isActive !== false &&
        v.attributes?.some(
          (a: any) => ["colour", "color", "shade"].includes((a.name || "").toLowerCase()) && (a.value || "").toLowerCase() === value.toLowerCase()
        )
      );
      if (colorVariants.length === 0) {
        return { exists: false, inStock: false, count: 0 };
      }
      const totalStock = colorVariants.reduce((sum: number, v: any) => sum + (Number(v.currentStock) || 0), 0);
      return { exists: true, inStock: totalStock > 0, count: totalStock };
    }

    const otherKeys = Object.keys(selectedAttributes).filter((k) => k !== attrName);

    // Strict match with all other currently selected attributes
    const matchingVariants = product.variants.filter((v: any) => {
      if (!v.attributes || v.attributes.length === 0) return true;
      const hasThisVal = v.attributes.some(
        (a: any) => a.name.toLowerCase() === attrName.toLowerCase() && a.value.toLowerCase() === value.toLowerCase()
      );
      if (!hasThisVal) return false;

      return otherKeys.every((ok) =>
        v.attributes.some(
          (a: any) => a.name.toLowerCase() === ok.toLowerCase() && a.value.toLowerCase() === (selectedAttributes[ok] || "").toLowerCase()
        )
      );
    });

    if (matchingVariants.length > 0) {
      const activeMatching = matchingVariants.filter((v: any) => v.isActive !== false);
      if (activeMatching.length === 0) {
        return { exists: false, inStock: false, count: 0 };
      }
      const availableStock = activeMatching.reduce((sum: number, v: any) => sum + (Number(v.currentStock) || 0), 0);
      return { exists: true, inStock: availableStock > 0, count: availableStock };
    }

    // Check if any active variant in the whole product has this value
    const anyVariantHasIt = product.variants.some((v: any) =>
      v.isActive !== false &&
      v.attributes?.some(
        (a: any) => a.name.toLowerCase() === attrName.toLowerCase() && a.value.toLowerCase() === value.toLowerCase()
      )
    );

    return { exists: anyVariantHasIt, inStock: true, count: 0 };
  };

  const handleAttributeSelect = (name: string, value: string) => {
    const candidate = { ...selectedAttributes, [name]: value };

    // Check if an exact active variant matches candidate
    const exactMatch = product.variants?.find((v: any) =>
      v.isActive !== false &&
      v.attributes &&
      v.attributes.every((a: any) => candidate[a.name] === a.value)
    );

    if (exactMatch) {
      setSelectedAttributes(candidate);
    } else {
      // Find best compatible variant that has this selected value
      const compatibleVariant = product.variants?.find((v: any) =>
        v.isActive !== false &&
        v.attributes?.some(
          (a: any) => a.name.toLowerCase() === name.toLowerCase() && a.value.toLowerCase() === value.toLowerCase()
        )
      );
      if (compatibleVariant?.attributes) {
        const nextAttrs: Record<string, string> = {};
        compatibleVariant.attributes.forEach((a: any) => {
          nextAttrs[a.name] = a.value;
        });
        setSelectedAttributes(nextAttrs);
      } else {
        setSelectedAttributes(candidate);
      }
    }
    setQuantity(1);
  };

  // Average rating calculated from real reviews
  const avgRating = useMemo(() => {
    if (reviews.length === 0) {
      return product?.rating ? Number(product.rating).toFixed(1) : "0.0";
    }
    const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews, product]);

  const handleOpenReviewModal = async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      toast.error("Please sign in to write a review");
      navigate.push("/login");
      return;
    }

    setCheckingEligibility(true);
    try {
      const status = await reviewsApi.canReview(id as string);
      if (!status.hasOrdered) {
        toast.error("Please order the product before writing a review");
        return;
      }
      if (status.alreadyReviewed) {
        toast.error("You have already reviewed this product");
        return;
      }
      setShowReviewModal(true);
    } catch (err: any) {
      setShowReviewModal(true);
    } finally {
      setCheckingEligibility(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      toast.error("Please write a review comment");
      return;
    }

    setSubmittingReview(true);
    try {
      await reviewsApi.create({
        productId: id as string,
        rating: reviewRating,
        title: reviewTitle.trim() || undefined,
        comment: reviewComment.trim(),
      });

      toast.success("Review submitted successfully! Thank you for your feedback.");
      setShowReviewModal(false);
      setReviewTitle("");
      setReviewComment("");
      setReviewRating(5);

      // Refresh reviews list
      const updatedReviews = await reviewsApi.listByProduct(id as string);
      setReviews(updatedReviews);
    } catch (err: any) {
      const msg = err.message || "Failed to submit review";
      if (msg.toLowerCase().includes("order")) {
        toast.error("Please order the product before writing a review");
      } else if (msg.toLowerCase().includes("already")) {
        toast.error("You have already reviewed this product");
      } else {
        toast.error(msg);
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > 50;
    const isRightSwipe = distance < -50;
    const totalImages = product?.images?.length || 0;
    if (totalImages <= 1) return;

    if (isLeftSwipe) {
      setSelectedImage((prev) => (prev + 1) % totalImages);
    } else if (isRightSwipe) {
      setSelectedImage((prev) => (prev - 1 + totalImages) % totalImages);
    }
  };

  const handleAddToCart = async () => {
    if (!selectedVariant) {
      toast.error("Please select all options");
      return;
    }
    if (selectedVariant.currentStock < quantity) {
      toast.error("Insufficient stock for selected options");
      return;
    }
    try {
      await addItem(product._id, selectedVariant.sku, quantity, {
        id: product._id,
        sku: selectedVariant.sku,
        name: product.title,
        price: selectedVariant.sellingPrice,
        image: selectedVariant.image || product.images[0],
        variant: {
          ...selectedVariant,
          _id: selectedVariant._id,
          attributes: Object.entries(selectedAttributes).map(([name, value]) => ({ name, value }))
        },
      });
      toast.success("Added to cart");
    } catch (err: any) {
      toast.error(err.message || "Failed to add to cart");
    }
  };

  const [buyingNow, setBuyingNow] = useState(false);

  const handleBuyNow = async () => {
    if (!selectedVariant) {
      toast.error("Please select all product options");
      return;
    }
    if (selectedVariant.currentStock < quantity) {
      toast.error("Insufficient stock for selected options");
      return;
    }
    closeDrawer();
    setBuyingNow(true);
    try {
      // Direct instant navigation to checkout with no delay
      router.push("/checkout");
      addItem(
        product._id,
        selectedVariant.sku,
        quantity,
        {
          id: product._id,
          sku: selectedVariant.sku,
          name: product.title,
          price: selectedVariant.sellingPrice,
          image: selectedVariant.image || product.images[0],
          variant: {
            ...selectedVariant,
            _id: selectedVariant._id,
            attributes: Object.entries(selectedAttributes).map(([name, value]) => ({ name, value })),
          },
        },
        false // Do not open side cart
      ).catch((err) => {
        console.error("Cart add error during Buy Now:", err);
      });
      closeDrawer();
    } catch (err: any) {
      toast.error(err.message || "Failed to proceed to checkout");
    } finally {
      setBuyingNow(false);
    }
  };

  const handleShareProduct = () => {
    setShareModalOpen(true);
  };

  if (loading) return <div className="p-12 text-center">Loading product...</div>;
  if (!product) return <div className="p-12 text-center">Product not found</div>;

  const currentPrice = (selectedVariant?.sellingPrice != null && Number(selectedVariant.sellingPrice) > 0)
    ? Number(selectedVariant.sellingPrice)
    : (product.offerPrice || product.price);
  const compareAtPrice = selectedVariant?.compareAtPrice != null && Number(selectedVariant.compareAtPrice) > currentPrice
    ? Number(selectedVariant.compareAtPrice)
    : (product.offerPrice && product.price > product.offerPrice ? Number(product.price) : null);
  const inStock = selectedVariant ? (selectedVariant.isActive !== false && Number(selectedVariant.currentStock) > 0) : product.isActive;
  const stockCount = selectedVariant ? Number(selectedVariant.currentStock || 0) : 0;

  return (
    <div className="min-h-screen bg-background dark:bg-transparent pt-4 sm:pt-8 pb-28 sm:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex mb-4 sm:mb-6 text-xs sm:text-sm font-medium text-muted-foreground">
          <Link href="/" className="hover:text-primary transition-colors">Home</Link>
          <ChevronLeft className="size-3.5 sm:size-4 mx-1.5 sm:mx-2 rotate-180" />
          <Link href="/products" className="hover:text-primary transition-colors">Products</Link>
          <ChevronLeft className="size-3.5 sm:size-4 mx-1.5 sm:mx-2 rotate-180" />
          <span className="text-foreground truncate">{product.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12 items-start">
          {/* Image Gallery Per Issues 15, 17, 54 */}
          <div className="space-y-4 max-w-md mx-auto w-full">
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="aspect-square relative overflow-hidden bg-muted/60 dark:bg-card rounded-2xl sm:rounded-3xl border border-border shadow-md select-none touch-pan-y"
            >
              <ImageWithFallback
                src={activeImages[selectedImage] || selectedVariant?.image || product.images?.[0] || ""}
                alt={product.title}
                className="w-full h-full object-cover transition-all duration-300"
              />
              {product.offerPrice && (
                <Badge className="absolute top-4 left-4 bg-red-600 text-white font-bold rounded-lg shadow-sm">
                  SALE
                </Badge>
              )}
              {activeImages.length > 1 && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1 bg-black/40 backdrop-blur-md rounded-full">
                  {activeImages.map((_: any, idx: number) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-all ${
                        selectedImage === idx ? "w-4 bg-white" : "w-1.5 bg-white/50"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
            {activeImages.length > 1 && (
              <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
                {activeImages.map((img: string, idx: number) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImage(idx)}
                    className={`aspect-square relative overflow-hidden bg-muted dark:bg-card rounded-xl border-2 transition-all cursor-pointer ${
                      selectedImage === idx ? "border-primary ring-2 ring-primary/20" : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <ImageWithFallback src={img} alt={`${product.title} ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="space-y-3 sm:space-y-8">
            <div>
              <div className="flex items-center justify-between mb-1 sm:mb-2">
                <span className="text-[11px] sm:text-sm font-semibold text-primary uppercase tracking-wider">{product.brand}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("reviews");
                    const el = document.getElementById("product-tabs");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex items-center gap-1 hover:opacity-80 transition-opacity cursor-pointer bg-transparent border-none p-0"
                >
                  <Star className={`size-3 sm:size-4 ${Number(avgRating) > 0 ? "fill-yellow-400 text-yellow-400" : "text-muted"}`} />
                  <span className="font-bold text-[11px] sm:text-sm text-foreground">{avgRating}</span>
                  <span className="text-[11px] sm:text-sm text-muted-foreground">({reviews.length})</span>
                </button>
              </div>
              <h1 className="text-sm sm:text-2xl md:text-3xl lg:text-4xl font-bold sm:font-extrabold text-foreground mb-1 sm:mb-3 leading-snug sm:leading-tight">{product.title}</h1>
              <div className="flex flex-col gap-0.5 mb-1.5 sm:mb-6">
                <div className="flex items-baseline gap-2 sm:gap-3">
                  <span className="text-lg sm:text-3xl md:text-4xl font-black text-primary">AED {currentPrice}</span>
                  {compareAtPrice && compareAtPrice > currentPrice && (
                    <span className="text-xs sm:text-lg text-muted-foreground line-through">AED {compareAtPrice}</span>
                  )}
                  {compareAtPrice && compareAtPrice > currentPrice && (
                    <Badge className="bg-emerald-600 text-white font-bold rounded-md text-[10px] sm:text-xs">
                      {Math.round(((compareAtPrice - currentPrice) / compareAtPrice) * 100)}% OFF
                    </Badge>
                  )}
                </div>
              </div>

              <p className="text-muted-foreground leading-relaxed text-xs sm:text-base line-clamp-2 sm:line-clamp-none">{product.description}</p>
            </div>

            <Separator className="bg-border my-1.5 sm:my-0" />

            {/* Dynamic Attributes Selection (Flipkart Style) */}
            {Object.keys(attributesMap).map(attrName => {
              const lowerName = attrName.toLowerCase();
              const isColorAttr = ["colour", "color", "shade"].includes(lowerName);
              const isSizeAttr = ["size", "sizes", "shoe size", "dimensions", "waist"].includes(lowerName);

              // 1. FLIPKART STYLE COLOR SELECTION (Thumbnail gallery cards)
              if (isColorAttr) {
                return (
                  <div key={attrName} className="space-y-1.5 sm:space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-widest flex items-baseline gap-1.5 sm:gap-2">
                        <span>Color:</span>
                        <span className="text-primary font-black normal-case text-xs sm:text-base">
                          {selectedAttributes[attrName] || "Select"}
                        </span>
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto pb-1 pt-0.5 scrollbar-none">
                      {attributesMap[attrName].map(value => {
                        const status = getOptionStatus(attrName, value);
                        const isSelected = selectedAttributes[attrName] === value;
                        const isUnavailable = !status.exists;
                        const isOOS = status.exists && !status.inStock;
                        const thumb = getColorThumbnail(value);
                        const hex = COLOR_HEX_MAP[value.toLowerCase()] || "#9ca3af";

                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => handleAttributeSelect(attrName, value)}
                            title={`${value}${isUnavailable ? " (Unavailable)" : isOOS ? " (Out of Stock)" : ""}`}
                            className={`group relative flex-shrink-0 flex flex-col items-center rounded-lg sm:rounded-xl p-1 sm:p-1.5 transition-all cursor-pointer ${
                              isSelected
                                ? "border-2 border-primary bg-primary/10 shadow-xs"
                                : isUnavailable
                                ? "opacity-40 cursor-not-allowed border border-border/40"
                                : "border border-border hover:border-primary/60 hover:opacity-100 opacity-90 bg-card"
                            }`}
                          >
                            <div className="w-11 sm:w-16 aspect-[4/5] rounded-md sm:rounded-lg overflow-hidden bg-muted/40 relative flex items-center justify-center">
                              {thumb ? (
                                <ImageWithFallback
                                  src={thumb}
                                  alt={value}
                                  className="w-full h-full object-cover transition-transform duration-200"
                                />
                              ) : (
                                <div
                                  className="w-full h-full flex items-center justify-center font-bold text-[10px] sm:text-xs"
                                  style={{ backgroundColor: hex }}
                                >
                                  {isSelected && <Check className="size-3.5 sm:size-4 text-white drop-shadow" />}
                                </div>
                              )}
                              {isOOS && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                  <span className="text-[8px] sm:text-[9px] font-bold text-white uppercase bg-red-600/90 px-1 py-0.5 rounded shadow">
                                    OOS
                                  </span>
                                </div>
                              )}
                            </div>
                            <span
                              className={`text-[10px] sm:text-xs font-semibold mt-1 max-w-[50px] sm:max-w-[64px] truncate text-center ${
                                isSelected ? "text-primary font-bold" : "text-muted-foreground"
                              }`}
                            >
                              {value}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // 2. FLIPKART STYLE SIZE SELECTION (Rectangular tiles + diagonal strikethrough for out of stock)
              if (isSizeAttr) {
                return (
                  <div key={attrName} className="space-y-1.5 sm:space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-1.5 sm:gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-widest">
                          Size:
                        </h3>
                        <span className="text-primary font-black text-xs sm:text-sm">
                          {selectedAttributes[attrName] || "Select"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 sm:gap-2.5">
                      {attributesMap[attrName].map(value => {
                        const status = getOptionStatus(attrName, value);
                        const isSelected = selectedAttributes[attrName] === value;
                        const isUnavailable = !status.exists;
                        const isOOS = status.exists && !status.inStock;

                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => handleAttributeSelect(attrName, value)}
                            title={`${value}${isUnavailable ? " (Unavailable)" : isOOS ? " (Out of Stock)" : ""}`}
                            className={`relative min-w-[42px] sm:min-w-[52px] h-8 sm:h-11 px-2.5 sm:px-4 flex items-center justify-center text-xs sm:text-sm font-bold rounded-md sm:rounded-lg border transition-all cursor-pointer select-none ${
                              isSelected && !isOOS && !isUnavailable
                                ? "border-2 border-primary bg-primary/10 text-primary shadow-xs font-black"
                                : isSelected && (isOOS || isUnavailable)
                                ? "border-2 border-primary bg-red-500/10 text-red-500 font-black"
                                : isOOS || isUnavailable
                                ? "border-dashed border-muted-foreground/35 text-muted-foreground/40 bg-muted/20 hover:border-muted-foreground/60"
                                : "border-border/80 text-foreground hover:border-primary/70 bg-card hover:bg-muted/30"
                            }`}
                          >
                            {/* Flipkart-style Diagonal Strikethrough for Out of Stock */}
                            {(isOOS || isUnavailable) && (
                              <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden rounded-md sm:rounded-lg">
                                <div className="w-[145%] h-[1.5px] bg-muted-foreground/40 rotate-[-28deg]" />
                              </div>
                            )}
                            <span>{value}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // 3. OTHER ATTRIBUTES (e.g. RAM, Storage, etc.)
              return (
                <div key={attrName} className="space-y-1.5 sm:space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-widest">
                      {attrName}: <span className="text-primary font-black normal-case">{selectedAttributes[attrName] || "Select"}</span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-1.5 sm:gap-2.5">
                    {attributesMap[attrName].map(value => {
                      const status = getOptionStatus(attrName, value);
                      const isSelected = selectedAttributes[attrName] === value;
                      const isUnavailable = !status.exists;
                      const isOOS = status.exists && !status.inStock;

                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => !isUnavailable && handleAttributeSelect(attrName, value)}
                          disabled={isUnavailable}
                          className={`min-w-[42px] sm:min-w-[50px] h-7.5 sm:h-10 px-2.5 sm:px-4 text-xs sm:text-sm font-bold transition-all border rounded-md sm:rounded-lg ${
                            isSelected
                              ? "bg-primary border-primary text-white shadow-xs sm:shadow-md sm:shadow-primary/20"
                              : isUnavailable
                              ? "border-dashed border-border/50 text-muted-foreground opacity-40 cursor-not-allowed bg-muted/40 line-through"
                              : isOOS
                              ? "border-dashed border-red-300 text-foreground hover:border-red-400 bg-red-50/30"
                              : "border-border text-foreground hover:border-primary hover:text-primary bg-card"
                          }`}
                        >
                          {value}
                          {isOOS && <span className="ml-1 text-[10px] sm:text-xs text-red-500 font-normal">(OOS)</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="space-y-3 sm:space-y-6">
              <div className="flex items-center gap-4 sm:gap-8">
                <div>
                  <h3 className="text-[11px] sm:text-xs font-bold text-foreground uppercase tracking-wider mb-1 sm:mb-2">Quantity</h3>
                  <div className="flex items-center border border-border rounded-lg sm:rounded-xl overflow-hidden bg-card">
                    <button onClick={() => setQuantity(q => Math.max(1, q - 1))} className="p-1.5 sm:p-2.5 hover:text-primary transition-colors border-r border-border disabled:opacity-50"><Minus className="size-3.5 sm:size-4" /></button>
                    <span className="w-9 sm:w-12 text-center font-bold text-foreground text-xs sm:text-sm">{quantity}</span>
                    <button 
                      onClick={() => setQuantity(q => Math.min(selectedVariant?.currentStock || 1, q + 1))} 
                      disabled={!selectedVariant || quantity >= selectedVariant.currentStock}
                      className="p-1.5 sm:p-2.5 hover:text-primary transition-colors border-l border-border disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Plus className="size-3.5 sm:size-4" />
                    </button>
                  </div>
                </div>
                <div className="pt-4 sm:pt-6">
                  {inStock ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs sm:text-sm flex items-center gap-1">
                      <Check className="size-3.5 sm:size-4" /> In Stock ({stockCount})
                    </span>
                  ) : (
                    <span className="text-red-500 font-bold text-xs sm:text-sm">Out of Stock</span>
                  )}
                </div>
              </div>

              {/* Action Buttons: Add to Cart, Buy Now, Share, Wishlist */}
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-2.5">
                <Button 
                  onClick={handleAddToCart} 
                  className="w-full sm:flex-1 h-10 sm:h-12 text-xs sm:text-sm font-bold uppercase tracking-wide transition-all active:scale-95 bg-orange-600 hover:bg-orange-700 text-white rounded-lg sm:rounded-xl shadow-sm sm:shadow-md border-0"
                  disabled={!inStock}
                >
                  <ShoppingCart className="size-3.5 sm:size-4 mr-1.5 sm:mr-2" /> Add to Cart
                </Button>
                <Button 
                  onClick={handleBuyNow} 
                  disabled={!inStock || buyingNow}
                  className="w-full sm:flex-1 h-10 sm:h-12 text-xs sm:text-sm font-bold uppercase tracking-wide transition-all active:scale-95 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg sm:rounded-xl shadow-sm sm:shadow-md border-0"
                >
                  <Zap className="size-3.5 sm:size-4 mr-1.5 sm:mr-2 fill-white" />
                  {buyingNow ? "Processing..." : "Buy Now"}
                </Button>
                <div className="flex gap-1.5 sm:gap-2 w-full sm:w-auto justify-end">
                  <Button 
                    variant="outline" 
                    onClick={handleShareProduct} 
                    className="h-10 sm:h-12 w-10 sm:w-12 rounded-lg sm:rounded-xl p-0 transition-all border border-border hover:border-blue-500 hover:text-blue-500 shrink-0"
                    title="Share this product"
                  >
                    <Share2 className="size-4 sm:size-5" />
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => toggleWishlist({
                      id: product._id,
                      name: product.title,
                      price: currentPrice,
                      originalPrice: product.price,
                      image: selectedVariant?.image || product.images?.[0],
                      category: product.category?.name || product.category || product.brand,
                    })} 
                    className={`h-10 sm:h-12 w-10 sm:w-12 rounded-lg sm:rounded-xl p-0 transition-all border shrink-0 ${
                      isInWishlist(product._id) 
                        ? "border-red-500 bg-red-500 text-white hover:bg-red-600 shadow-sm" 
                        : "border-border hover:border-red-500 hover:text-red-500"
                    }`}
                    title={isInWishlist(product._id) ? "Remove from wishlist" : "Add to wishlist"}
                  >
                    <Heart className={`size-4 sm:size-5 ${isInWishlist(product._id) ? "fill-white text-white" : ""}`} />
                  </Button>
                </div>
              </div>

              {/* Product Referral Program Banner */}
              {productRefSettings?.productEnabled !== false && (
                <div className="mt-2.5 sm:mt-5 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-r from-orange-500/15 via-amber-500/10 to-orange-500/5 border border-orange-400/40 dark:border-orange-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
                  <div className="space-y-0.5 sm:space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-black uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      <Zap className="size-3.5 sm:size-4 fill-orange-500 text-orange-500" />
                      <span>Product Referral Reward</span>
                    </div>
                    <p className="text-[11px] sm:text-sm text-foreground font-medium leading-relaxed">
                      {isFixedProductReward ? (
                        <>Refer this product to friends and earn flat <strong className="text-orange-600 dark:text-orange-400 font-bold">AED {productRefSettings?.productReferrerRewardValue || 25}</strong> in referral points on every purchase!</>
                      ) : (
                        <>Refer this product to friends and earn <strong className="text-orange-600 dark:text-orange-400 font-bold">{productRefSettings?.productReferrerRewardValue || 5}%</strong> of the product price in referral points when they buy!</>
                      )}
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={handleCopyProductReferral}
                    className="shrink-0 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs h-9 sm:h-11 px-3.5 sm:px-5 rounded-lg sm:rounded-xl shadow-sm sm:shadow-md gap-1.5 sm:gap-2"
                  >
                    {copiedProductLink ? <Check className="size-3.5 sm:size-4 text-white" /> : <Share2 className="size-3.5 sm:size-4" />}
                    <span>{copiedProductLink ? "Copied!" : "Refer & Earn"}</span>
                  </Button>
                </div>
              )}
            </div>

            <Separator className="bg-border my-1.5 sm:my-0" />

            {/* Service Highlights */}
            <div className="grid grid-cols-3 gap-2 sm:gap-6 py-1 sm:py-0">
              {[
                { icon: Truck, label: "Free Shipping", sub: "Orders over AED 100" },
                { icon: Shield, label: "Secure Payment", sub: "100% Secure" },
                { icon: RotateCcw, label: "Easy Returns", sub: "30-day policy" },
              ].map((item, idx) => (
                <div key={idx} className="text-center">
                  <div className="bg-muted p-2 sm:p-4 inline-block mb-1 sm:mb-3 rounded-xl sm:rounded-2xl">
                    <item.icon className="size-4 sm:size-6 text-primary" />
                  </div>
                  <h4 className="text-[11px] sm:text-sm font-bold text-foreground mb-0.5 sm:mb-1">{item.label}</h4>
                  <p className="text-[9px] sm:text-xs text-muted-foreground">{item.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Tabs Content */}
        <div className="mt-8 sm:mt-14">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full" id="product-tabs">
            <TabsList className="grid grid-cols-4 w-full h-auto p-1 bg-muted/60 rounded-xl border border-border">
              <TabsTrigger
                value="description"
                className="py-2.5 px-1 sm:px-3 rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all truncate"
              >
                <span className="sm:hidden">Overview</span>
                <span className="hidden sm:inline">Description</span>
              </TabsTrigger>
              <TabsTrigger
                value="specifications"
                className="py-2.5 px-1 sm:px-3 rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all truncate"
              >
                <span className="sm:hidden">Specs</span>
                <span className="hidden sm:inline">Specifications</span>
              </TabsTrigger>
              <TabsTrigger
                value="faqs"
                className="py-2.5 px-1 sm:px-3 rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all truncate"
              >
                <span>FAQs</span>
              </TabsTrigger>
              <TabsTrigger
                value="reviews"
                className="py-2.5 px-1 sm:px-3 rounded-lg font-bold text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all truncate"
              >
                <span>Reviews ({reviews.length})</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="description" className="mt-6 sm:mt-8">
              <div className="max-w-3xl">
                <p className="text-muted-foreground text-sm sm:text-base leading-relaxed mb-6">{product.description}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {product.specifications?.map((spec: any, idx: number) => (
                    <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-card border border-border/60">
                      <div className="size-5 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="size-3 text-primary" />
                      </div>
                      <span className="text-xs sm:text-sm text-foreground font-medium">{spec.key}: <span className="text-muted-foreground">{spec.value}</span></span>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="specifications" className="mt-6 sm:mt-8">
              {product.specifications && product.specifications.length > 0 ? (
                <div className="w-full max-w-3xl rounded-xl border border-border overflow-hidden divide-y divide-border bg-card">
                  {product.specifications.map((spec: any, idx: number) => (
                    <div key={idx} className={`flex items-center text-xs sm:text-sm ${idx % 2 === 0 ? "bg-muted/30" : ""}`}>
                      <div className="w-2/5 sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-r border-border truncate">{spec.key}</div>
                      <div className="w-3/5 sm:w-2/3 p-3 sm:p-4 text-foreground font-medium">{spec.value}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-muted-foreground text-sm italic py-4">
                  No specifications available for this product.
                </div>
              )}
            </TabsContent>

            <TabsContent value="faqs" className="mt-6 sm:mt-8">
              <div className="max-w-3xl space-y-3">
                <h3 className="text-base sm:text-lg font-bold text-foreground mb-3">Product FAQs</h3>
                {Array.isArray(product.faqs) && product.faqs.length > 0 ? (
                  product.faqs.map((faq: any, idx: number) => (
                    <div key={idx} className="p-3.5 sm:p-4 rounded-xl bg-card border border-border shadow-xs">
                      <h4 className="text-xs sm:text-sm font-bold text-foreground mb-1 flex items-start gap-2">
                        <span className="text-[var(--primary-color)] font-black">Q:</span>
                        <span>{faq.question || faq.q}</span>
                      </h4>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed pl-5">
                        {faq.answer || faq.a}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="text-muted-foreground text-sm italic py-4">
                    No FAQs available for this product.
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="reviews" className="mt-6 sm:mt-8">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                {/* Review Stats */}
                <div className="lg:col-span-1 space-y-6">
                  <div className="bg-muted p-8 text-center rounded-2xl border border-border">
                    <h3 className="text-5xl font-black text-foreground mb-2">{avgRating}</h3>
                    <div className="flex justify-center gap-1 mb-4">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`size-5 ${
                            s <= Math.round(Number(avgRating))
                              ? "fill-yellow-400 text-yellow-400"
                              : "text-muted"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-muted-foreground font-bold uppercase tracking-wider text-sm">
                      Based on {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
                    </p>
                  </div>
                  <Button
                    onClick={handleOpenReviewModal}
                    disabled={checkingEligibility}
                    className="w-full h-12 font-bold uppercase tracking-wider rounded-xl bg-[var(--primary-color)] hover:bg-orange-600 text-white flex items-center justify-center gap-2 shadow-md border-0"
                  >
                    {checkingEligibility ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Checking...</span>
                      </>
                    ) : (
                      <>
                        <MessageSquare className="size-4" />
                        <span>Write a Review</span>
                      </>
                    )}
                  </Button>
                </div>

                {/* Reviews List */}
                <div className="lg:col-span-2 space-y-8">
                  {reviews.length > 0 ? (
                    reviews.map((review) => (
                      <div key={review._id} className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-black text-foreground uppercase tracking-widest text-sm">
                                {review.user?.name || "Verified Customer"}
                              </h4>
                              {review.user && (
                                <span className="text-[10px] text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded font-semibold flex items-center gap-1">
                                  <Check className="size-3" /> Verified Purchase
                                </span>
                              )}
                            </div>
                            <div className="flex gap-1 mt-1">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`size-3 ${
                                    s <= review.rating ? "fill-yellow-400 text-yellow-400" : "text-muted"
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          <span className="text-sm text-muted-foreground font-medium">
                            {new Date(review.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        {review.title && (
                          <h5 className="font-bold text-foreground text-sm">{review.title}</h5>
                        )}
                        <p className="text-muted-foreground leading-relaxed text-sm">{review.comment}</p>
                        {review.images?.length > 0 && (
                          <div className="flex gap-4">
                            {review.images.map((img: string, i: number) => (
                              <div
                                key={i}
                                className="size-20 bg-muted dark:bg-card [border-radius:0!important] overflow-hidden"
                              >
                                <ImageWithFallback src={img} alt="Review" className="w-full h-full object-cover" />
                              </div>
                            ))}
                          </div>
                        )}
                        <Separator className="bg-muted dark:bg-border mt-8" />
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-12 text-muted-foreground font-medium">
                      No reviews yet. Be the first to review!
                    </div>
                  )}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Write a Review Modal */}
        {showReviewModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-background dark:bg-card border border-border rounded-xl w-full max-w-lg shadow-2xl p-6 sm:p-8 relative">
              <button
                onClick={() => setShowReviewModal(false)}
                className="absolute top-5 right-5 text-muted-foreground hover:text-foreground transition-colors"
                disabled={submittingReview}
              >
                <X className="size-5" />
              </button>

              <div className="mb-6">
                <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100 mb-2">Verified Customer Review</Badge>
                <h3 className="text-2xl font-bold text-foreground">Write a Review</h3>
                <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
                  For: <span className="font-semibold text-foreground">{product?.title}</span>
                </p>
              </div>

              <form onSubmit={handleSubmitReview} className="space-y-5">
                {/* Star rating selector */}
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">
                    Overall Rating *
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = (hoverRating || reviewRating) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(0)}
                            className="p-1 hover:scale-110 transition-transform focus:outline-none"
                          >
                            <Star
                              className={`size-7 ${
                                active
                                  ? "text-yellow-400 fill-yellow-400"
                                  : "text-gray-300 dark:text-gray-600 fill-gray-100 dark:fill-slate-800"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-sm font-bold text-orange-600 dark:text-orange-400 ml-2">
                      {reviewRating === 5 && "5 - Excellent"}
                      {reviewRating === 4 && "4 - Very Good"}
                      {reviewRating === 3 && "3 - Average"}
                      {reviewRating === 2 && "2 - Poor"}
                      {reviewRating === 1 && "1 - Terrible"}
                    </span>
                  </div>
                </div>

                {/* Review Headline / Title */}
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-1.5">
                    Review Headline (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Outstanding sound quality and comfortable fit!"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    maxLength={100}
                    className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-foreground"
                  />
                </div>

                {/* Review Comment */}
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-1.5">
                    Your Review *
                  </label>
                  <textarea
                    rows={4}
                    placeholder="What did you like or dislike about this product? How is the quality and performance?"
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-foreground resize-vertical"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowReviewModal(false)}
                    disabled={submittingReview}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingReview || !reviewComment.trim()}
                    className="bg-[var(--primary-color)] hover:bg-orange-600 text-white font-semibold flex items-center gap-2"
                  >
                    {submittingReview ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>Submit Review</span>
                    )}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      {/* Mobile Fixed Bottom Action Bar Per Issue 54 */}
      <div className="fixed bottom-0 left-0 right-0 z-50 p-3 bg-background/95 dark:bg-card/95 backdrop-blur-xl border-t border-border shadow-[0_-4px_25px_rgba(0,0,0,0.15)] flex items-center gap-2.5 md:hidden safe-area-inset-bottom">
        <div className="flex flex-col min-w-[85px] leading-tight">
          <span className="text-[10px] text-muted-foreground uppercase font-medium">Price</span>
          <span className="text-base font-extrabold text-[var(--primary-color)]">
            AED {currentPrice.toFixed(2)}
          </span>
        </div>
        <Button
          variant="outline"
          onClick={handleAddToCart}
          disabled={!inStock}
          className="flex-1 h-11 text-xs font-bold border-orange-500/40 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 rounded-xl"
        >
          <ShoppingCart className="size-3.5 mr-1.5" />
          Add to Cart
        </Button>
        <Button
          onClick={handleBuyNow}
          disabled={!inStock || buyingNow}
          className="flex-1 h-11 text-xs font-bold bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white shadow-md border-0 rounded-xl"
        >
          <Zap className="size-3.5 mr-1.5 fill-white" />
          {buyingNow ? "Opening..." : "Buy Now"}
        </Button>
      </div>

      </div>

      {/* Social Share Sheet Modal per Issue 34 */}
      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title={product.title}
        url={typeof window !== "undefined" ? window.location.href : ""}
        image={product.images?.[0]}
        description={`Check out ${product.title} on Global Premium - Nashyol!`}
      />
    </div>
  );
}


