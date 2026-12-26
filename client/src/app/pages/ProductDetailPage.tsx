"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Star, ShoppingCart, Heart, Share2, Truck, Shield, BadgeCheck, RotateCcw, ChevronLeft, ChevronRight, Plus, Minus, Zap, Check, AlertCircle, MessageSquare, X, Loader2, Sliders, Info, Tag, Maximize2, ZoomIn, ZoomOut, Upload, ImagePlus, Scale } from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { Separator } from "../components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { toast } from "sonner";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { BrandLoader } from "../components/BrandLoader";
import { ShareModal } from "../components/ShareModal";
import { ProductCard } from "../components/ProductCard";
import { StarRating, formatRating } from "../components/StarRating";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { useAuth } from "../contexts/AuthContext";
import { productsApi, reviewsApi, referralsApi, couponsApi, uploadApi } from "@/services/api";
import { validateUserImageFile, ALLOWED_USER_IMAGE_ACCEPT, MAX_USER_IMAGE_SIZE_MB } from "@/utils/imageUploadValidation";
import { useRealtimeProductLive } from "../contexts/SocketContext";
import { VariantRenderer, VariantAttributeConfig, OptionStatus } from "../components/variants";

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
      .catch(() => { });
  }, []);

  const [activeProductRefCode, setActiveProductRefCode] = useState<string | null>(null);

  useEffect(() => {
    if (product && typeof window !== "undefined") {
      // Remove any legacy persistent product referral key so direct visits never inherit old referrals
      try {
        localStorage.removeItem("nashyol_pref_" + product._id);
      } catch {}

      // Only activate product referral when this specific product has Product Referral enabled
      // AND was explicitly opened via a referral link (?pref=... or ?ref=...)
      const isThisProductRefEnabled = Boolean(product?.productReferral?.enabled);
      const prefFromUrl = searchParams?.get("pref") || searchParams?.get("ref");
      const myOwnCode = user?.referralCode?.toUpperCase().trim() || "";
      if (isThisProductRefEnabled && prefFromUrl) {
        const cleanPref = prefFromUrl.toUpperCase().trim();
        if (cleanPref && cleanPref !== myOwnCode) {
          setActiveProductRefCode(cleanPref);
        } else {
          setActiveProductRefCode(null);
        }
      } else {
        setActiveProductRefCode(null);
      }
    }
  }, [product, searchParams, user?.referralCode]);

  const prodRefConfig = product?.productReferral || null;
  const isProductReferralActive = Boolean(prodRefConfig?.enabled) && productRefSettings?.productEnabled !== false;

  const isFixedProductReward = String(prodRefConfig?.referrerRewardType || "Percentage (%)").toLowerCase().includes("fix");
  const productRewardVal = Number(prodRefConfig?.referrerRewardValue ?? 0);
  const productRewardLabel = isFixedProductReward
    ? `AED ${productRewardVal}`
    : `${productRewardVal}%`;

  const isPercentBuyerDiscount = String(prodRefConfig?.customerDiscountType || "Percentage (%)").toLowerCase().includes("percent");
  const buyerDiscountVal = Number(prodRefConfig?.customerDiscountValue ?? 0);
  const buyerDiscountLabel = buyerDiscountVal > 0
    ? (isPercentBuyerDiscount ? `${buyerDiscountVal}% OFF` : `AED ${buyerDiscountVal.toFixed(2)} OFF`)
    : "";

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
    const prodId = product._id || product.id;
    const url = `${window.location.origin}/products/${prodId}?pref=${code}`;
    navigator.clipboard.writeText(url);
    setCopiedProductLink(true);
    toast.success(
      buyerDiscountLabel
        ? `Referral link copied! Friends get ${buyerDiscountLabel} & you earn ${productRewardLabel}!`
        : `Product referral link copied! Earn ${productRewardLabel} in points when friends buy!`
    );
    setTimeout(() => setCopiedProductLink(false), 2500);
  };

  // Review Modal states
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewImages, setReviewImages] = useState<string[]>([]);
  const [uploadingReviewImage, setUploadingReviewImage] = useState(false);
  const reviewFileInputRef = useRef<HTMLInputElement>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [activeTab, setActiveTab] = useState("description");

  // Coupon discount preview state
  const [couponInput, setCouponInput] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [checkedCoupon, setCheckedCoupon] = useState<{
    code: string;
    discountAmount: number;
    discountType?: string;
    discountValue?: number;
    finalAmount: number;
    description?: string;
  } | null>(null);

  // Flipkart-style Fullscreen Image-Only Gallery Lightbox
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [reviewImagePreview, setReviewImagePreview] = useState<string | null>(null);

  // Similar Products state
  const [similarProducts, setSimilarProducts] = useState<any[]>([]);
  const similarScrollRef = useRef<HTMLDivElement>(null);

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

  // Normalized Flipkart-style Dynamic Variant Attributes Configuration
  const normalizedAttributes = useMemo<VariantAttributeConfig[]>(() => {
    if (!product) return [];

    if (Array.isArray(product.attributes) && product.attributes.length > 0) {
      return product.attributes.map((a: any, aIdx: number) => {
        const rawVals = Array.isArray(a.values) ? a.values : (a.rawValues || []);
        const normVals = rawVals.map((v: any, vIdx: number) => {
          if (typeof v === "object" && v !== null) {
            const valStr = String(v.value || v.label || "").trim();
            return {
              id: v.id || `val-${aIdx}-${vIdx}`,
              value: valStr,
              label: String(v.label || valStr).trim(),
              image: v.image || "",
              colorCode: v.colorCode || COLOR_HEX_MAP[valStr.toLowerCase()] || "",
              secondaryColorCode: v.secondaryColorCode || "",
              isActive: v.isActive !== false,
              displayOrder: Number(v.displayOrder ?? vIdx),
            };
          }
          const valStr = String(v).trim();
          return {
            id: `val-${aIdx}-${vIdx}`,
            value: valStr,
            label: valStr,
            image: "",
            colorCode: COLOR_HEX_MAP[valStr.toLowerCase()] || "",
            secondaryColorCode: "",
            isActive: true,
            displayOrder: vIdx,
          };
        }).filter((v: any) => v.value);

        const lowerName = (a.name || "").toLowerCase();
        const hasImg = normVals.some((v: any) => v.image);
        const hasColor = normVals.some((v: any) => v.colorCode) || ["color", "colour", "shade"].includes(lowerName);
        const fallbackDisplay = hasImg ? "image-swatch" : hasColor ? "color-swatch" : "button";

        return {
          id: a.id || `attr-${aIdx}`,
          name: a.name,
          label: a.label || a.name,
          slug: a.slug,
          displayType: a.displayType || fallbackDisplay,
          displayOrder: Number(a.displayOrder ?? aIdx),
          required: a.required !== false,
          controlsGallery: a.controlsGallery !== false,
          isFilterable: a.isFilterable !== false,
          isVariant: a.isVariant !== false,
          values: normVals,
        };
      });
    }

    // Fallback: Infer attributes from variants (for legacy data)
    if (Array.isArray(product.variants) && product.variants.length > 0) {
      const attrMap: Record<string, Set<string>> = {};
      product.variants.forEach((v: any) => {
        (v.attributes || []).forEach((a: any) => {
          if (a?.name && a?.value) {
            if (!attrMap[a.name]) attrMap[a.name] = new Set();
            attrMap[a.name].add(a.value);
          }
        });
      });
      return Object.keys(attrMap).map((name, aIdx) => {
        const isColor = ["colour", "color", "shade"].includes(name.toLowerCase());
        const values = Array.from(attrMap[name]).map((val, vIdx) => ({
          id: `val-${aIdx}-${vIdx}`,
          value: val,
          label: val,
          image: "",
          colorCode: isColor ? COLOR_HEX_MAP[val.toLowerCase()] || "#9ca3af" : "",
          secondaryColorCode: "",
          isActive: true,
          displayOrder: vIdx,
        }));
        return {
          id: `attr-${aIdx}`,
          name,
          label: name,
          displayType: isColor ? "color-swatch" : "button",
          displayOrder: aIdx,
          required: true,
          controlsGallery: isColor,
          isFilterable: true,
          isVariant: true,
          values,
        };
      });
    }

    return [];
  }, [product]);

  // Reset active slide when navigating to a new product
  useEffect(() => {
    setSelectedImage(0);
  }, [product?._id]);

  // Product specs page displays ONLY the selected variant's images (keeping the Product Standard Image
  // strictly for catalog product cards), falling back to product.images only if the product has no variant images.
  const activeImages = useMemo(() => {
    const primaryList: string[] = [];
    const addPrimary = (img?: string) => {
      if (img && typeof img === "string" && img.trim() && !primaryList.includes(img.trim())) {
        primaryList.push(img.trim());
      }
    };
    if (Array.isArray(product?.images)) {
      product.images.forEach(addPrimary);
    }

    const variantList: string[] = [];
    const addVariant = (img?: string) => {
      if (img && typeof img === "string" && img.trim() && !variantList.includes(img.trim())) {
        variantList.push(img.trim());
      }
    };

    // 1. Selected variant's own multiple images
    if (selectedVariant?.images && Array.isArray(selectedVariant.images) && selectedVariant.images.length > 0) {
      selectedVariant.images.forEach(addVariant);
    }
    if (selectedVariant?.image) {
      addVariant(selectedVariant.image);
    }

    // 2. Attribute option image(s) where controlsGallery is active
    normalizedAttributes.forEach((attr: any) => {
      if (attr.controlsGallery !== false) {
        const selVal = selectedAttributes[attr.name];
        if (selVal) {
          const valObj = attr.values?.find((v: any) => (v.value || "").toLowerCase() === selVal.toLowerCase());
          if (Array.isArray(valObj?.images)) {
            valObj.images.forEach(addVariant);
          }
          if (valObj?.image) {
            addVariant(valObj.image);
          }
        }
      }
    });

    // 3. Color-specific gallery images
    if (currentColorVal && colorImagesMap[currentColorVal]) {
      colorImagesMap[currentColorVal].forEach(addVariant);
    }

    // Always prefer the selected variant's images on the Product Specs page so the catalog Standard Image stays card-only
    return variantList.length > 0 ? variantList : primaryList;
  }, [selectedVariant, currentColorVal, colorImagesMap, product, normalizedAttributes, selectedAttributes]);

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

  // Clean specifications list
  const customSpecs = useMemo(() => {
    if (!product || !Array.isArray(product.specifications)) return [];
    return product.specifications
      .map((s: any) => ({
        key: typeof s?.key === "string" ? s.key.trim() : (s?.name || s?.title || "").trim(),
        value: typeof s?.value === "string" ? s.value.trim() : (s?.val || "").trim(),
      }))
      .filter((s: any) => s.key || s.value);
  }, [product]);

  const categoryName = useMemo(() => {
    if (!product?.category) return "";
    if (typeof product.category === "string") return product.category;
    return product.category?.name || "";
  }, [product]);

  // Fetch similar products in the same category (excluding current product)
  useEffect(() => {
    if (!product?._id) return;
    let cancelled = false;
    const catParam =
      typeof product.category === "object"
        ? product.category?.slug || product.category?.name || product.category?._id
        : product.category;

    const loadSimilar = async () => {
      try {
        const res = catParam
          ? await productsApi.list({ category: String(catParam), limit: 12 })
          : await productsApi.list({ limit: 12 });
        let list = Array.isArray(res?.products) ? res.products : Array.isArray(res) ? res : [];
        list = list.filter((p: any) => String(p._id || p.id) !== String(product._id));

        if (list.length < 4) {
          const fallbackRes = await productsApi.featured(10).catch(() => []);
          const fallbackList = Array.isArray(fallbackRes) ? fallbackRes : [];
          for (const item of fallbackList) {
            const itemId = String(item._id || item.id);
            if (itemId !== String(product._id) && !list.some((x: any) => String(x._id || x.id) === itemId)) {
              list.push(item);
            }
          }
        }
        if (!cancelled) {
          setSimilarProducts(list.slice(0, 10));
        }
      } catch {
        if (!cancelled) setSimilarProducts([]);
      }
    };
    loadSimilar();
    return () => {
      cancelled = true;
    };
  }, [product?._id, product?.category]);

  // Keyboard navigation inside image-only lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === "ArrowLeft" && activeImages.length > 1) {
        setSelectedImage((prev) => (prev - 1 + activeImages.length) % activeImages.length);
        setLightboxZoomed(false);
      } else if (e.key === "ArrowRight" && activeImages.length > 1) {
        setSelectedImage((prev) => (prev + 1) % activeImages.length);
        setLightboxZoomed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, activeImages.length]);

  // Check option compatibility, stock status, live prices, and images (Flipkart Dependent Selection)
  const getOptionStatus = (attrName: string, value: string): OptionStatus => {
    if (!product || !product.variants || product.variants.length === 0) {
      return { exists: true, inStock: true, count: 0 };
    }

    const otherKeys = Object.keys(selectedAttributes).filter((k) => k.toLowerCase() !== attrName.toLowerCase());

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

    const activeMatching = matchingVariants.filter((v: any) => v.isActive !== false);

    if (activeMatching.length > 0) {
      const availableStock = activeMatching.reduce((sum: number, v: any) => sum + (Number(v.currentStock) || 0), 0);
      const firstVar = activeMatching[0];
      const price = firstVar.sellingPrice;
      const compareAtPrice = firstVar.compareAtPrice;
      const discountPercent =
        price && compareAtPrice && compareAtPrice > price
          ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
          : null;
      const varImg = firstVar.image || (Array.isArray(firstVar.images) ? firstVar.images[0] : "");

      return {
        exists: true,
        inStock: availableStock > 0,
        count: availableStock,
        price,
        compareAtPrice,
        discountPercent,
        sku: firstVar.sku,
        image: varImg,
      };
    }

    // Check if any active variant in the whole product has this value
    const anyVariantMatching = product.variants.filter((v: any) =>
      v.isActive !== false &&
      v.attributes?.some(
        (a: any) => a.name.toLowerCase() === attrName.toLowerCase() && a.value.toLowerCase() === value.toLowerCase()
      )
    );

    if (anyVariantMatching.length > 0) {
      const anyStock = anyVariantMatching.reduce((sum: number, v: any) => sum + (Number(v.currentStock) || 0), 0);
      const firstAny = anyVariantMatching[0];
      const price = firstAny.sellingPrice;
      const compareAtPrice = firstAny.compareAtPrice;
      const varImg = firstAny.image || (Array.isArray(firstAny.images) ? firstAny.images[0] : "");

      return {
        exists: true,
        inStock: anyStock > 0,
        count: anyStock,
        price,
        compareAtPrice,
        sku: firstAny.sku,
        image: varImg,
      };
    }

    return { exists: false, inStock: false, count: 0 };
  };

  const handleAttributeSelect = (name: string, value: string) => {
    setSelectedImage(0);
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

  // Average rating calculated identically to Backend (authoritative approved reviews)
  const avgRating = useMemo(() => {
    if (reviews.length === 0) {
      return formatRating(product?.rating ?? product?.averageRating ?? 0);
    }
    const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return formatRating(sum / reviews.length);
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

  const handleReviewImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = 5 - reviewImages.length;
    if (remainingSlots <= 0) {
      toast.error("You can upload up to 5 images per review");
      if (reviewFileInputRef.current) reviewFileInputRef.current.value = "";
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setUploadingReviewImage(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of toProcess) {
        const validation = validateUserImageFile(file);
        if (!validation.valid) {
          toast.error(validation.error || "Invalid image file");
          continue;
        }
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        try {
          const res = await uploadApi.uploadBase64({ image: base64, folder: "reviews" });
          uploadedUrls.push(res?.url || base64);
        } catch {
          uploadedUrls.push(base64);
        }
      }
      if (uploadedUrls.length > 0) {
        setReviewImages((prev) => [...prev, ...uploadedUrls].slice(0, 5));
        toast.success(`${uploadedUrls.length} photo${uploadedUrls.length > 1 ? "s" : ""} attached`);
      }
    } catch {
      toast.error("Failed to upload review image");
    } finally {
      setUploadingReviewImage(false);
      if (reviewFileInputRef.current) reviewFileInputRef.current.value = "";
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
        images: reviewImages,
      });

      toast.success("Review submitted successfully! Thank you for your feedback.");
      setShowReviewModal(false);
      setReviewTitle("");
      setReviewComment("");
      setReviewImages([]);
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
    const totalImages = activeImages.length || 0;
    if (totalImages <= 1) return;

    if (isLeftSwipe) {
      setSelectedImage((prev) => (prev + 1) % totalImages);
    } else if (isRightSwipe) {
      setSelectedImage((prev) => (prev - 1 + totalImages) % totalImages);
    }
  };

  const handlePrevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (activeImages.length <= 1) return;
    setSelectedImage((prev) => (prev - 1 + activeImages.length) % activeImages.length);
  };

  const handleNextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (activeImages.length <= 1) return;
    setSelectedImage((prev) => (prev + 1) % activeImages.length);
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
        productReferralCode: isProductReferralActive ? (activeProductRefCode || null) : null,
        productReferral: product.productReferral || null,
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
          productReferralCode: isProductReferralActive ? (activeProductRefCode || null) : null,
          productReferral: product.productReferral || null,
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

  if (loading) return <BrandLoader message="Loading product details..." />;
  if (!product) return <div className="p-12 text-center">Product not found</div>;

  const isMultiVariantProduct = Array.isArray(product.variants) && product.variants.length > 1;
  const currentPrice = selectedVariant
    ? Number(selectedVariant.sellingPrice ?? product.offerPrice ?? product.price ?? 0)
    : Number(product.offerPrice || product.price || 0);

  // For multi-variant products, strictly use the selected variant's own compareAtPrice
  // so one variant's discount never leaks onto a different variant.
  // For single-variant / simple products, also support top-level originalPrice / offerPrice fallback.
  const rawCompareAt = isMultiVariantProduct && selectedVariant
    ? (selectedVariant.compareAtPrice != null && Number(selectedVariant.compareAtPrice) > currentPrice
        ? Number(selectedVariant.compareAtPrice)
        : null)
    : (selectedVariant?.compareAtPrice != null && Number(selectedVariant.compareAtPrice) > currentPrice
        ? Number(selectedVariant.compareAtPrice)
        : product.originalPrice != null && Number(product.originalPrice) > currentPrice
        ? Number(product.originalPrice)
        : (product.offerPrice && Number(product.price) > Number(product.offerPrice) ? Number(product.price) : null));
  const compareAtPrice = rawCompareAt && rawCompareAt > currentPrice ? rawCompareAt : null;
  const discountPercent = compareAtPrice
    ? Math.round(((compareAtPrice - currentPrice) / compareAtPrice) * 100)
    : 0;
  const inStock = selectedVariant ? (selectedVariant.isActive !== false && Number(selectedVariant.currentStock) > 0) : product.isActive;
  const stockCount = selectedVariant ? Number(selectedVariant.currentStock || 0) : 0;
  const buyNowAmount = Number(currentPrice || 0) * quantity;
  const formattedBuyNowAmount = buyNowAmount.toLocaleString("en-US", {
    minimumFractionDigits: buyNowAmount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  // Product weight visible to customers (dimensions, fragile, packageSize are backend-only for delivery)
  const productWeightVal = selectedVariant?.weight != null && Number(selectedVariant.weight) > 0
    ? Number(selectedVariant.weight)
    : (product.weight != null && Number(product.weight) > 0 ? Number(product.weight) : null);
  const productWeightUnit = product.weightUnit || "kg";
  const productWeightDisplay = productWeightVal != null ? `${productWeightVal} ${productWeightUnit}` : null;

  const handleCheckProductCoupon = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      toast.error("Please enter a coupon code");
      return;
    }
    setCheckingCoupon(true);
    try {
      const itemSubtotal = Number(currentPrice || 0) * quantity;
      const res = await couponsApi.validate(clean, itemSubtotal, [
        {
          productId: product._id,
          price: Number(currentPrice || 0),
          quantity,
          name: product.title,
          category: categoryName,
          subCategory: product.subCategory || "",
        },
      ]);
      if (res && res.valid) {
        const discountAmt = Number(res.discountAmount) || 0;
        const finalAmt = Math.max(0, itemSubtotal - discountAmt);
        const appliedCode = (res.code || clean).toUpperCase();
        setCheckedCoupon({
          code: appliedCode,
          discountAmount: discountAmt,
          discountType: res.discountType,
          discountValue: res.discountValue,
          finalAmount: finalAmt,
          description: res.description,
        });
        try {
          sessionStorage.setItem("nashyol_applied_coupon", appliedCode);
        } catch {}
        toast.success(`Coupon "${appliedCode}" valid! Discount: AED ${discountAmt.toFixed(2)}`);
      } else {
        setCheckedCoupon(null);
        toast.error(res?.message || "Invalid or inapplicable coupon code");
      }
    } catch (err: any) {
      setCheckedCoupon(null);
      toast.error(err.message || "Invalid or expired coupon code");
    } finally {
      setCheckingCoupon(false);
    }
  };

  return (
    <div className="min-h-screen bg-background dark:bg-transparent pt-4 sm:pt-8 pb-28 sm:pb-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Breadcrumb */}
        <nav className="flex mb-4 sm:mb-6 text-xs sm:text-sm font-medium text-muted-foreground">
          <Link href="/" className="hover:text-primary transition-colors">Home</Link>
          <ChevronLeft className="size-3.5 sm:size-4 mx-1.5 sm:mx-2 rotate-180" />
          <Link href="/products" className="hover:text-primary transition-colors">Products</Link>
          <ChevronLeft className="size-3.5 sm:size-4 mx-1.5 sm:mx-2 rotate-180" />
          <span className="text-foreground truncate">{product.title}</span>
        </nav>

        {/* Main Product Details Section (Sticky Boundary for Gallery & Purchase Actions) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-stretch">
          {/* LEFT COLUMN — Sticky Product Image Gallery */}
          <div className="min-w-0">
            <div className="product-gallery-sticky max-w-lg lg:max-w-none mx-auto w-full space-y-3">
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onClick={() => {
                if (activeImages.length > 0 || product.images?.[0]) {
                  setLightboxOpen(true);
                  setLightboxZoomed(false);
                }
              }}
              className="group aspect-square relative overflow-hidden bg-muted/60 dark:bg-card rounded-2xl sm:rounded-3xl border border-border shadow-md select-none touch-pan-y cursor-zoom-in"
              title="Click to view full-screen image gallery"
            >
              <ImageWithFallback
                src={activeImages[selectedImage] || selectedVariant?.image || product.images?.[0] || ""}
                alt={product.title}
                priority
                sizePreset="detail"
                className="w-full h-full object-cover transition-all duration-300"
              />
              {compareAtPrice && compareAtPrice > currentPrice && (
                <Badge className="absolute top-4 left-4 bg-red-600 text-white font-bold rounded-lg shadow-sm">
                  SALE
                </Badge>
              )}

              {/* Fullscreen Image-Only View Trigger Badge */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(true);
                  setLightboxZoomed(false);
                }}
                aria-label="Open full-screen image view"
                title="View full-screen images"
                className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-md transition-all cursor-pointer hover:scale-105"
              >
                <Maximize2 className="size-4" />
              </button>

              {/* Minimal transparent glass-like navigation buttons for desktop (if more than one image available) */}
              {activeImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    title="Previous Image"
                    aria-label="Previous Image"
                    className="hidden sm:flex absolute left-3.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full items-center justify-center bg-black/30 hover:bg-black/55 backdrop-blur-md border border-white/20 text-white shadow-lg transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 group-hover:opacity-100 opacity-85"
                  >
                    <ChevronLeft className="size-5 text-white drop-shadow" />
                  </button>

                  <button
                    type="button"
                    onClick={handleNextImage}
                    title="Next Image"
                    aria-label="Next Image"
                    className="hidden sm:flex absolute right-3.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full items-center justify-center bg-black/30 hover:bg-black/55 backdrop-blur-md border border-white/20 text-white shadow-lg transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 group-hover:opacity-100 opacity-85"
                  >
                    <ChevronRight className="size-5 text-white drop-shadow" />
                  </button>
                </>
              )}

              {/* Dot Indicators */}
              {activeImages.length > 1 && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1 bg-black/40 backdrop-blur-md rounded-full pointer-events-none">
                  {activeImages.map((_: any, idx: number) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-all ${selectedImage === idx ? "w-4 bg-white" : "w-1.5 bg-white/50"
                        }`}
                    />
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>

          {/* RIGHT COLUMN — Independently Scrolling Product Information + Sticky Purchase Actions */}
          <div className="min-w-0 flex flex-col">
            <div className="space-y-3 sm:space-y-8 pb-6">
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
                  className="flex items-center gap-1.5 hover:opacity-80 transition-opacity cursor-pointer bg-transparent border-none p-0"
                >
                  <StarRating rating={Number(avgRating)} starClassName="size-3 sm:size-3.5" />
                  <span className="font-bold text-[11px] sm:text-sm text-foreground">{avgRating}</span>
                  <span className="text-[11px] sm:text-sm text-muted-foreground">({reviews.length})</span>
                </button>
              </div>
              <h1 className="text-sm sm:text-lg md:text-xl lg:text-[22px] font-bold text-foreground mb-1 sm:mb-2.5 leading-snug">{product.title}</h1>
              <div className="flex flex-col gap-1 mb-1.5 sm:mb-6">
                <div className="flex flex-wrap items-baseline gap-2 sm:gap-3">
                  {compareAtPrice && discountPercent > 0 && (
                    <span className="inline-flex items-center text-sm sm:text-xl md:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
                      ↓{discountPercent}%
                    </span>
                  )}
                  {compareAtPrice && compareAtPrice > currentPrice && (
                    <span className="text-sm sm:text-xl md:text-2xl text-muted-foreground line-through font-medium">
                      AED {compareAtPrice.toLocaleString("en-US", { minimumFractionDigits: compareAtPrice % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                    </span>
                  )}
                  <span className="text-xl sm:text-3xl md:text-4xl font-black text-foreground">
                    AED {currentPrice.toLocaleString("en-US", { minimumFractionDigits: currentPrice % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                {compareAtPrice && compareAtPrice > currentPrice && (
                  <p className="text-xs sm:text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    You save AED {(compareAtPrice - currentPrice).toFixed(2)} ({discountPercent}% off)
                  </p>
                )}
              </div>

              <p className="text-muted-foreground leading-relaxed text-xs sm:text-base line-clamp-2 sm:line-clamp-none">{product.description}</p>
            </div>

            <Separator className="bg-border my-1.5 sm:my-0" />

            {/* Flipkart-Style Dynamic Variant Engine */}
            {normalizedAttributes.map((attrConfig: any) => (
              <VariantRenderer
                key={attrConfig.id || attrConfig.name}
                attribute={attrConfig}
                selectedValue={selectedAttributes[attrConfig.name] || ""}
                onSelect={handleAttributeSelect}
                getOptionStatus={getOptionStatus}
                productImages={product?.images}
                allVariants={product?.variants}
              />
            ))}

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
                <div className="pt-4 sm:pt-6 flex flex-wrap items-center gap-3">
                  {!inStock ? (
                    <span className="text-red-500 font-bold text-xs sm:text-sm">Out of Stock</span>
                  ) : stockCount < 10 ? (
                    <span className="text-amber-600 dark:text-amber-400 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30">
                      <AlertCircle className="size-3.5 sm:size-4" /> Limited Stock
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs sm:text-sm flex items-center gap-1">
                      <Check className="size-3.5 sm:size-4" /> In Stock
                    </span>
                  )}
                  {productWeightDisplay && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted border border-border text-xs font-semibold text-foreground">
                      <Scale className="size-3.5 text-primary" />
                      Weight: {productWeightDisplay}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons (Mobile inline; Desktop/Tablet use Sticky Purchase Actions Bar at bottom of right column) */}
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-2.5 md:hidden">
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
                  className="w-full sm:flex-1 h-12 text-xs sm:text-sm font-bold transition-all active:scale-95 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg sm:rounded-xl shadow-sm sm:shadow-md border-0 py-1 inline-flex items-center justify-center text-center"
                >
                  <span className="flex flex-col items-center justify-center leading-tight text-center">
                    <span className="uppercase tracking-wide font-bold">
                      {buyingNow ? "Processing..." : "Buy Now"}
                    </span>
                    {!buyingNow && (
                      <span className="text-[11px] font-semibold text-white/95 normal-case tracking-normal">
                        at AED {formattedBuyNowAmount}
                      </span>
                    )}
                  </span>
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
                      originalPrice: compareAtPrice || undefined,
                      image: selectedVariant?.image || product.images?.[0],
                      category: product.category?.name || product.category || product.brand,
                    })}
                    className={`h-10 sm:h-12 w-10 sm:w-12 rounded-lg sm:rounded-xl p-0 transition-all border shrink-0 ${isInWishlist(product._id)
                      ? "border-red-500 bg-red-500 text-white hover:bg-red-600 shadow-sm"
                      : "border-border hover:border-red-500 hover:text-red-500"
                      }`}
                    title={isInWishlist(product._id) ? "Remove from wishlist" : "Add to wishlist"}
                  >
                    <Heart className={`size-4 sm:size-5 ${isInWishlist(product._id) ? "fill-white text-white" : ""}`} />
                  </Button>
                </div>
              </div>

              {/* Coupon Redeem / Check Discount Section */}
              <div className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-card border border-border shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-foreground">
                    <Tag className="size-4 text-[var(--primary-color)]" />
                    <span>Have a Coupon? Check Your Discount</span>
                  </div>
                  {checkedCoupon && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckedCoupon(null);
                        setCouponInput("");
                        try {
                          sessionStorage.removeItem("nashyol_applied_coupon");
                        } catch {}
                      }}
                      className="text-xs text-muted-foreground hover:text-red-500 flex items-center gap-1 cursor-pointer"
                    >
                      <X className="size-3.5" /> Remove
                    </button>
                  )}
                </div>

                <form onSubmit={handleCheckProductCoupon} className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code (e.g. NAASHYOL50)"
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm font-mono uppercase text-foreground placeholder:text-muted-foreground placeholder:normal-case placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  <Button
                    type="submit"
                    disabled={checkingCoupon || !couponInput.trim()}
                    className="h-10 px-4 rounded-xl bg-[var(--primary-color)] hover:bg-orange-600 text-white font-bold text-xs sm:text-sm shrink-0 border-0 cursor-pointer"
                  >
                    {checkingCoupon ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
                  </Button>
                </form>

                {checkedCoupon && (
                  <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-bold text-emerald-700 dark:text-emerald-400">
                        ✓ {checkedCoupon.code} Applied — You save AED {checkedCoupon.discountAmount.toFixed(2)}
                        {checkedCoupon.discountType === "percentage" && checkedCoupon.discountValue
                          ? ` (${checkedCoupon.discountValue}% OFF)`
                          : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Discount will automatically apply in your Cart &amp; Checkout.
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className="text-[11px] text-muted-foreground line-through mr-1.5">
                        AED {(Number(currentPrice || 0) * quantity).toFixed(2)}
                      </span>
                      <span className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                        AED {checkedCoupon.finalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Active Buyer Product Referral Discount Banner */}
              {isProductReferralActive && activeProductRefCode && buyerDiscountVal > 0 && (
                <div className="mt-2.5 sm:mt-4 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/5 border border-emerald-500/40 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <Check className="size-3.5 sm:size-4" />
                      <span>Referral Discount Unlocked ({activeProductRefCode})</span>
                    </div>
                    <p className="text-[11px] sm:text-sm text-foreground font-medium leading-relaxed">
                      You get <strong className="text-emerald-600 dark:text-emerald-400 font-extrabold">{buyerDiscountLabel}</strong> on this product through a friend&apos;s referral link — applied automatically at checkout!
                    </p>
                  </div>
                </div>
              )}

              {/* Product Referral Program Banner */}
              {isProductReferralActive && (
                <div className="mt-2.5 sm:mt-5 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-r from-orange-500/15 via-amber-500/10 to-orange-500/5 border border-orange-400/40 dark:border-orange-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
                  <div className="space-y-0.5 sm:space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-black uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      <Zap className="size-3.5 sm:size-4 fill-orange-500 text-orange-500" />
                      <span>Product Referral Reward</span>
                    </div>
                    <p className="text-[11px] sm:text-sm text-foreground font-medium leading-relaxed">
                      {isFixedProductReward ? (
                        <>Refer this product to friends and earn flat <strong className="text-orange-600 dark:text-orange-400 font-bold">AED {productRewardVal}</strong> in referral points on every purchase{buyerDiscountLabel ? <> — and your friend gets <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{buyerDiscountLabel}</strong></> : null}!</>
                      ) : (
                        <>Refer this product to friends and earn <strong className="text-orange-600 dark:text-orange-400 font-bold">{productRewardVal}%</strong> of the product price in referral points when they buy{buyerDiscountLabel ? <> — and your friend gets <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{buyerDiscountLabel}</strong></> : null}!</>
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

            <Separator className="bg-border my-4 sm:my-6" />

            {/* Service Highlights */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-2 sm:pt-3">
              {[
                { icon: BadgeCheck, label: "Trusted Shopping", sub: "Trust in Every Purchase" },
                { icon: Shield, label: "Secure Payment", sub: "100% Secure" },
                { icon: Truck, label: "Fast Delivery", sub: "Delivery in 2-3 days" },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-col items-center text-center p-3 sm:p-4 rounded-2xl bg-muted/50 dark:bg-card/80 border border-border/70 transition-colors"
                >
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-background dark:bg-muted border border-border/60 flex items-center justify-center mb-2.5 shadow-xs">
                    <item.icon className="size-4 sm:size-5 text-primary" />
                  </div>
                  <h4 className="text-[11px] sm:text-sm font-bold text-foreground mb-0.5 leading-tight">{item.label}</h4>
                  <p className="text-[10px] sm:text-xs text-muted-foreground leading-snug">{item.sub}</p>
                </div>
              ))}
            </div>
            {/* Product Details Tabs (Description, Specifications, FAQs, Reviews) inside Right Column */}
            <div
              className="mt-6 sm:mt-8 pt-4 sm:pt-6 border-t border-border"
              id="product-tabs"
              style={{ scrollMarginTop: "calc(var(--site-header-height, 168px) + 16px)" }}
            >
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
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
              <div className="max-w-3xl space-y-6">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-foreground uppercase tracking-wider mb-3">
                    Product Description
                  </h3>
                  <div className="p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-card border border-border shadow-xs">
                    <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                      {product.description || "No description provided for this product."}
                    </p>
                  </div>
                </div>

                {customSpecs.length > 0 && (
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-wider mb-3">
                      Key Highlights
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {customSpecs.map((spec: any, idx: number) => (
                        <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-card border border-border/70 shadow-xs hover:border-primary/40 transition-colors">
                          <div className="size-5 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Check className="size-3 text-primary" />
                          </div>
                          <div className="text-xs sm:text-sm break-words">
                            <span className="text-foreground font-semibold">{spec.key}: </span>
                            <span className="text-muted-foreground font-medium">{spec.value}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="specifications" className="mt-6 sm:mt-8">
              <div className="max-w-3xl space-y-6">
                {/* General Information Card */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Info className="size-4 sm:size-5 text-primary" />
                    <h3 className="text-sm sm:text-base font-bold text-foreground uppercase tracking-wider">
                      General Information
                    </h3>
                  </div>

                  <div className="w-full rounded-xl sm:rounded-2xl border border-border overflow-hidden divide-y divide-border bg-card shadow-xs">
                    {product.brand && (
                      <div className="flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm bg-muted/15">
                        <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70">
                          Brand
                        </div>
                        <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-medium">
                          {product.brand}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm bg-card">
                      <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70">
                        Product Name
                      </div>
                      <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-medium">
                        {product.title}
                      </div>
                    </div>

                    {categoryName && (
                      <div className="flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm bg-muted/15">
                        <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70">
                          Category
                        </div>
                        <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-medium">
                          {categoryName} {product.subCategory ? `› ${product.subCategory}` : ""}
                        </div>
                      </div>
                    )}

                    {selectedVariant?.sku && (
                      <div className="flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm bg-card">
                        <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70">
                          SKU / Model
                        </div>
                        <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-mono font-medium">
                          {selectedVariant.sku}
                        </div>
                      </div>
                    )}

                    {productWeightDisplay && (
                      <div className="flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm bg-muted/15">
                        <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70">
                          Product Weight
                        </div>
                        <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-medium">
                          {productWeightDisplay}
                        </div>
                      </div>
                    )}

                    {selectedVariant?.attributes && selectedVariant.attributes.length > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm bg-muted/15">
                        <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70">
                          Selected Configuration
                        </div>
                        <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-medium">
                          {selectedVariant.attributes.map((a: any) => `${a.name}: ${a.value}`).join(" • ")}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Technical / Detailed Specifications */}
                {customSpecs.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Sliders className="size-4 sm:size-5 text-primary" />
                      <h3 className="text-sm sm:text-base font-bold text-foreground uppercase tracking-wider">
                        Technical Specifications
                      </h3>
                    </div>

                    <div className="w-full rounded-xl sm:rounded-2xl border border-border overflow-hidden divide-y divide-border bg-card shadow-xs">
                      {customSpecs.map((spec: any, idx: number) => (
                        <div
                          key={idx}
                          className={`flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm transition-colors hover:bg-muted/30 ${idx % 2 === 0 ? "bg-muted/15" : "bg-card"
                            }`}
                        >
                          <div className="w-full sm:w-1/3 p-3 sm:p-4 font-semibold text-muted-foreground border-b sm:border-b-0 sm:border-r border-border/70 break-words">
                            {spec.key}
                          </div>
                          <div className="w-full sm:w-2/3 p-3 sm:p-4 text-foreground font-medium break-words leading-relaxed">
                            {spec.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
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
              <div className="grid grid-cols-1 gap-6">
                {/* Review Stats */}
                <div className="space-y-4">
                  <div className="bg-muted p-6 text-center rounded-2xl border border-border">
                    <h3 className="text-5xl font-black text-foreground mb-2">{avgRating}</h3>
                    <div className="flex justify-center mb-4">
                      <StarRating rating={Number(avgRating)} size="lg" className="gap-1" />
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
                <div className="space-y-6">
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
                            <div className="mt-1">
                              <StarRating rating={review.rating} size="xs" className="gap-1" />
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
                          <div className="flex flex-wrap gap-2.5 pt-1">
                            {review.images.map((img: string, i: number) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setReviewImagePreview(img)}
                                className="size-20 rounded-xl bg-muted dark:bg-card border border-border overflow-hidden hover:opacity-90 hover:scale-105 transition-all cursor-zoom-in"
                                title="View full review image"
                              >
                                <ImageWithFallback src={img} alt={`Review photo ${i + 1}`} className="w-full h-full object-cover" />
                              </button>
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
            </div>

            {/* Desktop & Tablet Sticky Purchase Actions Bar (constrained to Product Details Section) */}
            <div className="hidden md:block sticky bottom-0 z-20 mt-auto -mx-2 px-2 pt-3 pb-3.5 bg-background/95 backdrop-blur-md border-t border-border/80 shadow-[0_-8px_24px_-6px_rgba(0,0,0,0.12)] dark:shadow-[0_-10px_28px_-6px_rgba(0,0,0,0.55)] rounded-b-xl">
              <div className="flex items-center gap-2.5">
                <Button
                  onClick={handleAddToCart}
                  className="flex-1 h-[52px] text-sm font-bold uppercase tracking-wide transition-all active:scale-95 bg-orange-600 hover:bg-orange-700 text-white rounded-xl shadow-md border-0"
                  disabled={!inStock}
                >
                  <ShoppingCart className="size-4 mr-2" /> Add to Cart
                </Button>
                <Button
                  onClick={handleBuyNow}
                  disabled={!inStock || buyingNow}
                  className="flex-1 h-[52px] text-sm font-bold transition-all active:scale-95 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl shadow-md border-0 py-1 inline-flex items-center justify-center text-center"
                >
                  <span className="flex flex-col items-center justify-center leading-tight text-center">
                    <span className="uppercase tracking-wide font-bold text-[13px]">
                      {buyingNow ? "Processing..." : "Buy Now"}
                    </span>
                    {!buyingNow && (
                      <span className="text-[12px] font-semibold text-white/95 normal-case tracking-normal mt-0.5">
                        at AED {formattedBuyNowAmount}
                      </span>
                    )}
                  </span>
                </Button>
                <Button
                  variant="outline"
                  onClick={handleShareProduct}
                  className="h-[52px] w-[52px] rounded-xl p-0 transition-all border border-border hover:border-blue-500 hover:text-blue-500 shrink-0"
                  title="Share this product"
                >
                  <Share2 className="size-5" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => toggleWishlist({
                    id: product._id,
                    name: product.title,
                    price: currentPrice,
                    originalPrice: compareAtPrice || undefined,
                    image: selectedVariant?.image || product.images?.[0],
                    category: product.category?.name || product.category || product.brand,
                  })}
                  className={`h-[52px] w-[52px] rounded-xl p-0 transition-all border shrink-0 ${isInWishlist(product._id)
                    ? "border-red-500 bg-red-500 text-white hover:bg-red-600 shadow-sm"
                    : "border-border hover:border-red-500 hover:text-red-500"
                    }`}
                  title={isInWishlist(product._id) ? "Remove from wishlist" : "Add to wishlist"}
                >
                  <Heart className={`size-5 ${isInWishlist(product._id) ? "fill-white text-white" : ""}`} />
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Similar Products Section (Right after Product Features / Tabs) */}
        {similarProducts.length > 0 && (
          <section className="mt-12 sm:mt-16 pt-8 border-t border-border">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
                  Similar Products
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  More products you might like{categoryName ? ` in ${categoryName}` : ""}
                </p>
              </div>
              {similarProducts.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const el = similarScrollRef.current;
                      if (!el) return;
                      const step = Math.max(280, Math.floor(el.clientWidth * 0.75));
                      el.scrollBy({ left: -step, behavior: "smooth" });
                    }}
                    aria-label="Scroll similar products left"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-border bg-card hover:bg-muted flex items-center justify-center text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const el = similarScrollRef.current;
                      if (!el) return;
                      const step = Math.max(280, Math.floor(el.clientWidth * 0.75));
                      el.scrollBy({ left: step, behavior: "smooth" });
                    }}
                    aria-label="Scroll similar products right"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-border bg-card hover:bg-muted flex items-center justify-center text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={similarScrollRef}
              className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto -mx-3 px-3 py-3 -my-2 scroll-px-3 scroll-smooth snap-x snap-mandatory no-scrollbar"
            >
              {similarProducts.map((sim: any) => {
                const firstVar = sim.variants?.[0];
                const simPrice = Number(firstVar?.sellingPrice || sim.offerPrice || sim.price || 0);
                const simOrig = Number(firstVar?.compareAtPrice || sim.originalPrice || (sim.offerPrice && sim.price > sim.offerPrice ? sim.price : 0)) || undefined;
                const totalStock = Array.isArray(sim.variants) && sim.variants.length > 0
                  ? sim.variants.reduce((acc: number, v: any) => acc + (Number(v.currentStock) || 0), 0)
                  : Number(sim.stock ?? 1);
                return (
                  <div
                    key={sim._id || sim.id}
                    className="w-[172px] xs:w-[180px] sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] shrink-0 snap-start flex"
                  >
                    <ProductCard
                      product={{
                        id: sim._id || sim.id,
                        name: sim.title || sim.name,
                        image: sim.images?.[0] || sim.image || firstVar?.images?.[0] || firstVar?.image || "",
                        price: simPrice,
                        originalPrice: simOrig && simOrig > simPrice ? simOrig : undefined,
                        category: sim.category?.name || (typeof sim.category === "string" ? sim.category : categoryName || "Featured"),
                        rating: Number(sim.rating ?? sim.averageRating ?? 0),
                        reviews: Number(sim.numReviews ?? sim.reviewsCount ?? sim.totalReviews ?? 0),
                        inStock: totalStock > 0 && sim.isActive !== false,
                        sku: firstVar?.sku || sim._id,
                        defaultVariant: firstVar ? { sku: firstVar.sku } : undefined,
                        description: sim.description,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Flipkart-Style Fullscreen Image-Only Gallery Lightbox */}
        {lightboxOpen && (
          <div
            className="fixed inset-0 z-[70] bg-white dark:bg-zinc-950 flex flex-col items-center justify-center animate-in fade-in duration-150 select-none"
            onClick={() => {
              setLightboxOpen(false);
              setLightboxZoomed(false);
            }}
          >
            {/* Top Bar: Close & Zoom */}
            <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(false);
                  setLightboxZoomed(false);
                }}
                aria-label="Close image viewer"
                className="pointer-events-auto w-10 h-10 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-gray-200 dark:border-zinc-700 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-zinc-800 flex items-center justify-center shadow-md cursor-pointer transition-all"
              >
                <X className="size-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxZoomed((z) => !z);
                }}
                aria-label={lightboxZoomed ? "Zoom out" : "Zoom in"}
                className="pointer-events-auto h-10 px-3.5 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-gray-200 dark:border-zinc-700 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 text-xs font-semibold shadow-md cursor-pointer transition-all"
              >
                {lightboxZoomed ? <ZoomOut className="size-4" /> : <ZoomIn className="size-4" />}
                <span>{lightboxZoomed ? "Reset" : "Zoom"}</span>
              </button>
            </div>

            {/* Left / Right Navigation */}
            {activeImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePrevImage(e);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Previous image"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-10 h-16 sm:w-12 sm:h-20 rounded-xl bg-white/95 dark:bg-zinc-900/95 border border-gray-200 dark:border-zinc-700 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-zinc-800 flex items-center justify-center shadow-lg cursor-pointer transition-all"
                >
                  <ChevronLeft className="size-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNextImage(e);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Next image"
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-10 h-16 sm:w-12 sm:h-20 rounded-xl bg-white/95 dark:bg-zinc-900/95 border border-gray-200 dark:border-zinc-700 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-zinc-800 flex items-center justify-center shadow-lg cursor-pointer transition-all"
                >
                  <ChevronRight className="size-6" />
                </button>
              </>
            )}

            {/* Main Image Canvas */}
            <div
              className="w-full h-full flex items-center justify-center p-6 sm:p-14 overflow-auto"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <img
                src={activeImages[selectedImage] || selectedVariant?.image || product.images?.[0] || ""}
                alt={product.title}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxZoomed((z) => !z);
                }}
                className={`transition-transform duration-300 object-contain rounded-lg ${
                  lightboxZoomed
                    ? "scale-150 cursor-zoom-out max-h-none"
                    : "max-h-[78vh] max-w-[88vw] cursor-zoom-in"
                }`}
              />
            </div>

            {/* Bottom Pagination Dots (Flipkart style) */}
            {activeImages.length > 1 && (
              <div
                className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-gray-200 dark:border-zinc-700 shadow-sm"
                onClick={(e) => e.stopPropagation()}
              >
                {activeImages.map((_: any, idx: number) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedImage(idx);
                      setLightboxZoomed(false);
                    }}
                    aria-label={`View image ${idx + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      selectedImage === idx
                        ? "w-5 bg-gray-900 dark:bg-white"
                        : "w-2 bg-gray-300 dark:bg-zinc-600 hover:bg-gray-500"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Review Photo Fullscreen Preview */}
        {reviewImagePreview && (
          <div
            className="fixed inset-0 z-[75] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setReviewImagePreview(null)}
          >
            <button
              type="button"
              onClick={() => setReviewImagePreview(null)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="size-5" />
            </button>
            <img
              src={reviewImagePreview}
              alt="Customer review photo"
              className="max-h-[85vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}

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
                              className={`size-7 ${active
                                ? "text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400"
                                : "text-slate-500 dark:text-slate-400 fill-transparent"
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

                {/* Upload Review Photos */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-semibold text-foreground">
                      Add Photos (Optional)
                    </label>
                    <span className="text-xs text-muted-foreground">
                      {reviewImages.length}/5 images · Max {MAX_USER_IMAGE_SIZE_MB}MB each (JPG, PNG, WebP)
                    </span>
                  </div>
                  <input
                    ref={reviewFileInputRef}
                    type="file"
                    accept={ALLOWED_USER_IMAGE_ACCEPT}
                    multiple
                    onChange={handleReviewImagesSelect}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2.5">
                    {reviewImages.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="relative size-16 rounded-xl overflow-hidden border border-border bg-muted group"
                      >
                        <img src={imgUrl} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setReviewImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 size-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer"
                          title="Remove photo"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                    {reviewImages.length < 5 && (
                      <button
                        type="button"
                        onClick={() => reviewFileInputRef.current?.click()}
                        disabled={uploadingReviewImage || submittingReview}
                        className="h-16 px-3.5 rounded-xl border-2 border-dashed border-border hover:border-[var(--primary-color)] bg-muted/30 hover:bg-muted/60 text-muted-foreground hover:text-foreground flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                      >
                        {uploadingReviewImage ? (
                          <>
                            <Loader2 className="size-4 animate-spin text-[var(--primary-color)]" />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <ImagePlus className="size-4 text-[var(--primary-color)]" />
                            <span>Upload Images</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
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
        {/* Mobile Floating Glassmorphism Bottom Action Bar */}
        <div className="md:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-3 right-3 z-50 pointer-events-none flex justify-center">
          <div
            className="pointer-events-auto w-full max-w-md rounded-full bg-white/55 dark:bg-[#0f172a]/55 backdrop-blur-2xl backdrop-saturate-200 border border-white/65 dark:border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.16),inset_0_1px_1px_rgba(255,255,255,0.85)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.15)] px-3 py-2 flex items-center gap-2"
            style={{
              WebkitBackdropFilter: "blur(28px) saturate(200%)",
            }}
          >
            <div className="flex flex-col shrink-0 pl-1.5 leading-tight">
              <span className="text-[9.5px] text-slate-700/80 dark:text-white/70 uppercase font-semibold tracking-wider">
                Price
              </span>
              <span className="text-sm font-extrabold text-[var(--primary-color)] whitespace-nowrap">
                AED {currentPrice.toFixed(2)}
              </span>
            </div>
            <Button
              variant="outline"
              onClick={handleAddToCart}
              disabled={!inStock}
              className="flex-1 h-11 px-2.5 text-xs font-bold bg-white/75 dark:bg-white/10 border-orange-500/45 text-orange-600 dark:text-orange-400 hover:bg-orange-500/15 rounded-full shadow-xs whitespace-nowrap"
            >
              <ShoppingCart className="size-3.5 mr-1 shrink-0" />
              Add to Cart
            </Button>
            <Button
              onClick={handleBuyNow}
              disabled={!inStock || buyingNow}
              className="flex-1 h-11 px-2.5 text-xs font-bold bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-md shadow-[var(--primary-color)]/35 border-0 rounded-full py-1 inline-flex items-center justify-center text-center whitespace-nowrap"
            >
              <span className="flex flex-col items-center justify-center leading-tight text-center">
                <span className="font-bold">
                  {buyingNow ? "Opening..." : "Buy Now"}
                </span>
                {!buyingNow && (
                  <span className="text-[10px] font-semibold text-white/95">
                    at AED {formattedBuyNowAmount}
                  </span>
                )}
              </span>
            </Button>
          </div>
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


