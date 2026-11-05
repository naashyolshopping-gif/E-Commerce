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
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { useAuth } from "../contexts/AuthContext";
import { productsApi, reviewsApi, referralsApi } from "@/services/api";

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useRouter();
  const { addItem } = useCart();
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

  // Find selected variant based on selected attributes
  const selectedVariant = useMemo(() => {
    if (!product || !product.variants) return null;
    return product.variants.find((v: any) => 
      !v.attributes || v.attributes.length === 0 || v.attributes.every((a: any) => selectedAttributes[a.name] === a.value)
    );
  }, [product, selectedAttributes]);

  // Get unique values for each attribute
  const attributesMap = useMemo(() => {
    if (!product || !product.variants) return {};
    const map: Record<string, Set<string>> = {};
    product.variants.forEach((v: any) => {
      if (v.attributes) {
        v.attributes.forEach((a: any) => {
          if (!map[a.name]) map[a.name] = new Set();
          map[a.name].add(a.value);
        });
      }
    });
    return map;
  }, [product]);

  const handleAttributeSelect = (name: string, value: string) => {
    setSelectedAttributes(prev => ({ ...prev, [name]: value }));
    setQuantity(1); // Reset quantity when changing variant
  };

  const isOptionOutOfStock = (attrName: string, value: string) => {
    if (!product || !product.variants) return false;
    
    // Find all variants that have this attribute value
    const matchingVariants = product.variants.filter((v: any) => 
      v.attributes?.some((a: any) => a.name === attrName && a.value === value)
    );
    
    if (matchingVariants.length === 0) return false;
    
    // If ALL matching variants have 0 stock, it is out of stock
    return matchingVariants.every((v: any) => v.currentStock <= 0);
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
          attributes: Object.entries(selectedAttributes).map(([name, value]) => ({ name, value }))
        },
      });
      toast.success("Added to cart");
    } catch (err: any) {
      toast.error(err.message || "Failed to add to cart");
    }
  };

  if (loading) return <div className="p-12 text-center">Loading product...</div>;
  if (!product) return <div className="p-12 text-center">Product not found</div>;

  const currentPrice = selectedVariant?.sellingPrice || product.offerPrice || product.price;
  const inStock = selectedVariant ? selectedVariant.currentStock > 0 : product.isActive;
  const stockCount = selectedVariant ? selectedVariant.currentStock : 0;

  return (
    <div className="min-h-screen bg-background dark:bg-transparent pt-20 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex mb-8 text-sm font-medium text-muted-foreground">
          <Link href="/" className="hover:text-primary transition-colors">Home</Link>
          <ChevronLeft className="size-4 mx-2 rotate-180" />
          <Link href="/products" className="hover:text-primary transition-colors">Products</Link>
          <ChevronLeft className="size-4 mx-2 rotate-180" />
          <span className="text-foreground truncate">{product.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Image Gallery */}
          <div className="space-y-4">
            <div className="aspect-square relative overflow-hidden bg-muted dark:bg-card [border-radius:0!important]">
              <ImageWithFallback
                src={selectedVariant?.image || product.images[selectedImage]}
                alt={product.title}
                className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
              />
              {product.offerPrice && (
                <Badge className="absolute top-4 left-4 bg-red-600 text-inverse font-bold [border-radius:0!important]">
                  SALE
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-4 gap-4">
              {product.images.map((img: string, idx: number) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImage(idx)}
                  className={`aspect-square relative overflow-hidden bg-muted dark:bg-card [border-radius:0!important] border-2 transition-all ${
                    selectedImage === idx ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  <ImageWithFallback src={img} alt={`${product.title} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          {/* Product Details */}
          <div className="space-y-8">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-primary uppercase tracking-wider">{product.brand}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("reviews");
                    const el = document.getElementById("product-tabs");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex items-center gap-1 hover:opacity-80 transition-opacity cursor-pointer bg-transparent border-none p-0"
                >
                  <Star className={`size-4 ${Number(avgRating) > 0 ? "fill-yellow-400 text-yellow-400" : "text-muted"}`} />
                  <span className="font-bold text-foreground">{avgRating}</span>
                  <span className="text-muted-foreground">({reviews.length} {reviews.length === 1 ? "review" : "reviews"})</span>
                </button>
              </div>
              <h1 className="text-4xl font-extrabold text-foreground mb-4 leading-tight">{product.title}</h1>
              <div className="flex items-end gap-4 mb-6">
                <span className="text-4xl font-black text-primary">AED {currentPrice}</span>
                {product.offerPrice && (
                  <span className="text-xl text-muted-foreground dark:text-muted-foreground line-through mb-1">AED {product.price}</span>
                )}
              </div>
              <p className="text-muted-foreground leading-relaxed text-lg">{product.description}</p>
            </div>

            <Separator className="bg-border" />

            {/* Dynamic Attributes Selection */}
            {Object.keys(attributesMap).map(attrName => (
              <div key={attrName}>
                <h3 className="text-sm font-bold text-foreground uppercase tracking-widest mb-4">{attrName}</h3>
                <div className="flex flex-wrap gap-3">
                  {Array.from(attributesMap[attrName]).map(value => {
                    const isOOS = isOptionOutOfStock(attrName, value as string);
                    return (
                      <button
                        key={value as string}
                        onClick={() => !isOOS && handleAttributeSelect(attrName, value as string)}
                        disabled={isOOS}
                        className={`px-6 py-2 text-sm font-bold transition-all border-2 [border-radius:0!important] ${
                          selectedAttributes[attrName] === value
                            ? "bg-primary border-primary text-inverse shadow-lg shadow-primary/20"
                            : isOOS
                            ? "border-border text-muted-foreground opacity-50 cursor-not-allowed bg-muted"
                            : "border-border text-muted-foreground hover:border-primary hover:text-primary"
                        }`}
                      >
                        {value as string} {isOOS ? "— Out of Stock" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="space-y-6">
              <div className="flex items-center gap-8">
                <div>
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-widest mb-4">Quantity</h3>
                  <div className="flex items-center border-2 border-border [border-radius:0!important]">
                    <button onClick={() => setQuantity(q => Math.max(1, q - 1))} className="p-3 hover:text-primary transition-colors border-r border-border disabled:opacity-50"><Minus className="size-4" /></button>
                    <span className="w-16 text-center font-bold text-foreground">{quantity}</span>
                    <button 
                      onClick={() => setQuantity(q => Math.min(selectedVariant?.currentStock || 1, q + 1))} 
                      disabled={!selectedVariant || quantity >= selectedVariant.currentStock}
                      className="p-3 hover:text-primary transition-colors border-l border-border disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>
                <div className="pt-8">
                  {inStock ? (
                    <span className="text-green-600 font-bold flex items-center gap-2">
                      <Check className="size-5" /> In Stock ({stockCount} available)
                    </span>
                  ) : (
                    <span className="text-red-600 font-bold">Out of Stock</span>
                  )}
                </div>
              </div>

              <div className="flex gap-4">
                <Button 
                  onClick={handleAddToCart} 
                  className="flex-1 h-16 text-lg font-black uppercase tracking-widest [border-radius:0!important] transition-transform active:scale-95"
                  disabled={!inStock}
                >
                  <ShoppingCart className="size-5 mr-3" /> Add to Cart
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
                  className={`size-16 p-0 transition-all border-2 ${
                    isInWishlist(product._id) 
                      ? "border-red-500 bg-red-500 text-white hover:bg-red-600" 
                      : "border-border hover:border-red-500 hover:text-red-500"
                  }`}
                >
                  <Heart className={`size-6 ${isInWishlist(product._id) ? "fill-white text-white" : ""}`} />
                </Button>
              </div>

              {/* Product Referral Program Banner */}
              {productRefSettings?.productEnabled !== false && (
                <div className="mt-5 p-4 rounded-2xl bg-gradient-to-r from-orange-500/15 via-amber-500/10 to-orange-500/5 border border-orange-400/40 dark:border-orange-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      <Zap className="size-4 fill-orange-500 text-orange-500" />
                      <span>Product Referral Reward</span>
                    </div>
                    <p className="text-xs sm:text-sm text-foreground font-medium leading-relaxed">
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
                    className="shrink-0 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs h-11 px-5 rounded-xl shadow-md gap-2"
                  >
                    {copiedProductLink ? <Check className="size-4 text-white" /> : <Share2 className="size-4" />}
                    <span>{copiedProductLink ? "Copied Link!" : "Refer & Earn"}</span>
                  </Button>
                </div>
              )}
            </div>

            <Separator className="bg-border" />

            {/* Service Highlights */}
            <div className="grid grid-cols-3 gap-6">
              {[
                { icon: Truck, label: "Free Shipping", sub: "Orders over AED 100" },
                { icon: Shield, label: "Secure Payment", sub: "100% Secure payment" },
                { icon: RotateCcw, label: "Easy Returns", sub: "30-day return policy" },
              ].map((item, idx) => (
                <div key={idx} className="text-center">
                  <div className="bg-muted p-4 inline-block mb-3 [border-radius:0!important]">
                    <item.icon className="size-6 text-primary" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground mb-1">{item.label}</h4>
                  <p className="text-xs text-muted-foreground">{item.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Tabs Content */}
        <div className="mt-20">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full" id="product-tabs">
            <TabsList className="w-full justify-start border-b bg-transparent h-14 p-0 gap-8 [border-radius:0!important]">
              <TabsTrigger value="description" className="h-14 border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent [border-radius:0!important] font-bold uppercase tracking-widest px-0">Description</TabsTrigger>
              <TabsTrigger value="specifications" className="h-14 border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent [border-radius:0!important] font-bold uppercase tracking-widest px-0">Specifications</TabsTrigger>
              <TabsTrigger value="reviews" className="h-14 border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent [border-radius:0!important] font-bold uppercase tracking-widest px-0">Reviews ({reviews.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="description" className="mt-12">
              <div className="max-w-3xl">
                <p className="text-muted-foreground text-lg leading-relaxed mb-8">{product.description}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {product.specifications?.map((spec: any, idx: number) => (
                    <div key={idx} className="flex items-start gap-4">
                      <div className="size-6 bg-primary/10 flex items-center justify-center flex-shrink-0 mt-1">
                        <Check className="size-4 text-primary" />
                      </div>
                      <span className="text-muted-foreground font-medium">{spec.key}: {spec.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="specifications" className="mt-12">
              {product.specifications && product.specifications.length > 0 ? (
                <div className="max-w-2xl border-2 border-gray-100 dark:border-gray-900">
                  {product.specifications.map((spec: any, idx: number) => (
                    <div key={idx} className={`flex border-b border-gray-100 dark:border-gray-900 last:border-0 ${idx % 2 === 0 ? "bg-muted/50 dark:bg-card/50" : ""}`}>
                      <div className="w-1/3 p-4 font-bold text-foreground uppercase tracking-wider text-xs border-r border-gray-100 dark:border-gray-900">{spec.key}</div>
                      <div className="w-2/3 p-4 text-muted-foreground text-sm">{spec.value}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-muted-foreground text-sm italic py-4">
                  No specifications available for this product.
                </div>
              )}
            </TabsContent>

            <TabsContent value="reviews" className="mt-12">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                {/* Review Stats */}
                <div className="lg:col-span-1 space-y-6">
                  <div className="bg-muted p-8 text-center [border-radius:0!important]">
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
                    className="w-full h-14 font-bold uppercase tracking-widest [border-radius:0!important] bg-[var(--primary-color)] hover:bg-orange-600 text-white flex items-center justify-center gap-2"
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
      </div>
    </div>
  );
}


