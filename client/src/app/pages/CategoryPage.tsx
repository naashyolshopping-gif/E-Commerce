"use client";

import { useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Star,
  Heart,
  Share2,
  Zap,
  SlidersHorizontal,
  ShoppingBag,
  ChevronRight,
  Search,
  Check,
  RotateCcw,
  Tag,
  PackageCheck,
  Sparkles,
  X,
  Banknote,
} from "lucide-react";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { StarRating, formatRating } from "../components/StarRating";
import { Pagination } from "../components/Pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../components/ui/sheet";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { HeroCarousel } from "../components/HeroCarousel";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { toast } from "sonner";


// ─── Category Metadata ───────────────────────────────────────────────────────

const categoryMeta: Record<
  string,
  {
    title: string;
    subtitle: string;
    gradient: string;
    accentColor: string;
  }
> = {
  Fashion: {
    title: "Fashion",
    subtitle: "Discover the latest trends in clothing, footwear & accessories",
    gradient: "from-pink-600 via-rose-500 to-orange-400",
    accentColor: "#F43F5E",
  },
  Electronics: {
    title: "Electronics",
    subtitle: "Cutting-edge gadgets, devices & tech accessories",
    gradient: "from-blue-600 via-cyan-500 to-teal-400",
    accentColor: "#06B6D4",
  },
  "Home & Garden": {
    title: "Home & Garden",
    subtitle: "Everything you need to make your space beautiful",
    gradient: "from-green-600 via-emerald-500 to-teal-400",
    accentColor: "#10B981",
  },
  Sports: {
    title: "Sports",
    subtitle: "Premium gear for every sport & fitness goal",
    gradient: "from-orange-500 via-amber-500 to-yellow-400",
    accentColor: "#F59E0B",
  },
  Beauty: {
    title: "Beauty",
    subtitle: "Skincare, makeup & wellness essentials",
    gradient: "from-purple-600 via-pink-500 to-rose-400",
    accentColor: "#A855F7",
  },
  Books: {
    title: "Books",
    subtitle: "Explore worlds through fiction, knowledge & inspiration",
    gradient: "from-indigo-600 via-blue-500 to-sky-400",
    accentColor: "#6366F1",
  },
};



// ─── Inner Page Component ─────────────────────────────────────────────────────

import { productsApi, bannersApi } from "@/services/api";
import { shareProduct } from "@/services/share";
import { ShareModal } from "../components/ShareModal";
import { useEffect } from "react";
import { useCategorySubcategories } from "@/services/categorySubcategories";

function mapBackendProduct(p: any) {
  const v = p.variants?.[0] || {};
  const sellingPrice = Number(v.sellingPrice || p.offerPrice || p.price || 0);
  const rawOrig = Number(v.compareAtPrice || p.originalPrice || (p.offerPrice && p.price > p.offerPrice ? p.price : 0));
  const originalPrice = rawOrig > sellingPrice ? rawOrig : undefined;
  return {
    id: p._id,
    _id: p._id,
    name: p.title || p.name,
    category: p.category?.name || p.category || "",
    subcategory: p.subCategory || p.subcategory || "",
    price: sellingPrice,
    originalPrice,
    image: p.images?.[0] || v.images?.[0] || v.image || "https://placehold.co/400x400?text=No+Image",
    rating: typeof p.rating === "number" ? p.rating : 0,
    reviewsCount: typeof p.reviewsCount === "number" ? p.reviewsCount : (p.reviews?.length || 0),
    badge: originalPrice ? "Sale" : p.featured ? "Featured" : undefined,
    inStock: (v.currentStock ?? 1) > 0,
  };
}

function CategoryPageInner() {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category") ?? "Fashion";
  const subcategoryParam = searchParams.get("subcategory");

  const { subcategories, categoryPoster } = useCategorySubcategories(categoryParam);

  // Resolve promotional/branding poster for the active subcategory (or parent category when no subcategory is selected)
  const activePoster = useMemo(() => {
    if (subcategoryParam) {
      const target = subcategoryParam.trim().toLowerCase();
      const matchedSub = subcategories.find(
        (sc) =>
          sc.name.trim().toLowerCase() === target ||
          (sc.slug && sc.slug.trim().toLowerCase() === target)
      );
      if (matchedSub?.posterImage) {
        return {
          image: matchedSub.posterImage,
          title: matchedSub.posterTitle || "",
          titlePosition: matchedSub.posterTitlePosition || "bottom-left",
        };
      }
      return null;
    }
    return categoryPoster?.image ? categoryPoster : null;
  }, [subcategoryParam, subcategories, categoryPoster]);

  const meta = categoryMeta[categoryParam] || {
    title: categoryParam,
    subtitle: "Explore our collection of quality products",
    gradient: "from-orange-600 via-amber-500 to-yellow-400",
    accentColor: "#F97316",
  };

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState("featured");
  const [selectedPriceRange, setSelectedPriceRange] = useState<string>("");
  const [selectedMinRating, setSelectedMinRating] = useState<number | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [showAllSubs, setShowAllSubs] = useState(false);
  const SUBCAT_LIMIT = 8;
  const router = useRouter();
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const { addItem, closeDrawer } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const [allBanners, setAllBanners] = useState<any[]>([]);
  const [isMobileView, setIsMobileView] = useState(false);
  const [activePopupBanner, setActivePopupBanner] = useState<any>(null);
  const [activeFloatBanner, setActiveFloatBanner] = useState<any>(null);
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>([]);
  const [shareItem, setShareItem] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 20;

  useEffect(() => {
    const check = () => setIsMobileView(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [categoryParam, subcategoryParam, sortBy, selectedPriceRange, selectedMinRating, inStockOnly, onSaleOnly, categorySearch]);

  useEffect(() => {
    // Reset active popups when navigating to a different category
    setActivePopupBanner(null);
    setActiveFloatBanner(null);
    setDismissedPopupIds([]);
  }, [categoryParam]);

  useEffect(() => {
    bannersApi.list().then((list) => {
      if (Array.isArray(list)) {
        setAllBanners(list.filter((b) => b.isActive !== false));
      }
    }).catch(() => {});
  }, []);

  const matchesActiveCategory = (b: any) => {
    const isCategoryTarget =
      b.targetPage === "category" ||
      b.position === "Category Page" ||
      (b as any).placement === "Category Page";
    if (!isCategoryTarget) return false;

    const targetCatName = (
      (typeof b.targetCategory === "object" ? b.targetCategory?.name : "") ||
      b.targetCategoryName ||
      ""
    )
      .trim()
      .toLowerCase();

    if (!targetCatName) return true; // All live category pages
    return targetCatName === (categoryParam || "").trim().toLowerCase();
  };

  const categoryBanners = useMemo(
    () =>
      allBanners.filter((b) => {
        if (b.type === "popup" || !matchesActiveCategory(b)) return false;
        if (!b.image && b.mobileImage && !isMobileView) return false;
        return Boolean(b.image || b.mobileImage);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allBanners, categoryParam, isMobileView]
  );

  const categoryPopupBanners = useMemo(
    () =>
      allBanners.filter(
        (b) =>
          b.type === "popup" &&
          matchesActiveCategory(b) &&
          (isMobileView ? Boolean(b.mobileImage || b.image) : Boolean(b.image))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allBanners, categoryParam, isMobileView]
  );

  // Trigger category-targeted popups (Immediate / On Load & Bottom Corner Float)
  useEffect(() => {
    if (categoryPopupBanners.length === 0) return;

    const onLoadBanner = categoryPopupBanners.find(
      (b: any) =>
        !dismissedPopupIds.includes(b._id || b.title) &&
        (b.position?.includes("Immediate") ||
          b.position?.includes("On Load") ||
          !b.position ||
          b.position === "Category Page")
    );
    if (onLoadBanner && !activePopupBanner) {
      const timer = setTimeout(() => {
        setActivePopupBanner(onLoadBanner);
      }, 2000);
      return () => clearTimeout(timer);
    }

    const floatBanner = categoryPopupBanners.find(
      (b: any) =>
        !dismissedPopupIds.includes(b._id || b.title) &&
        b.position?.includes("Bottom Corner")
    );
    if (floatBanner && !activeFloatBanner) {
      setActiveFloatBanner(floatBanner);
    }
  }, [categoryPopupBanners, dismissedPopupIds, activePopupBanner, activeFloatBanner]);

  // Scroll triggers (40% & 80%) for category-targeted popups
  useEffect(() => {
    if (categoryPopupBanners.length === 0) return;
    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const totalHeight = document.documentElement.scrollHeight;
        if (totalHeight <= 0) return;
        const scrollPercent = (window.scrollY + window.innerHeight) / totalHeight;

        if (scrollPercent >= 0.75) {
          const bottomBanner = categoryPopupBanners.find(
            (b: any) =>
              !dismissedPopupIds.includes(b._id || b.title) &&
              (b.position?.includes("80%") || b.position?.includes("Bottom Page"))
          );
          if (bottomBanner && !activePopupBanner) {
            setActivePopupBanner(bottomBanner);
            return;
          }
        }
        if (scrollPercent >= 0.4) {
          const midBanner = categoryPopupBanners.find(
            (b: any) =>
              !dismissedPopupIds.includes(b._id || b.title) &&
              (b.position?.includes("40%") || b.position?.includes("Mid Page"))
          );
          if (midBanner && !activePopupBanner) {
            setActivePopupBanner(midBanner);
          }
        }
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [categoryPopupBanners, dismissedPopupIds, activePopupBanner]);

  const dismissCategoryPopup = (banner: any) => {
    const id = banner?._id || banner?.title || "cat-popup";
    setDismissedPopupIds((prev) => [...prev, id]);
    setActivePopupBanner(null);
  };

  const dismissCategoryFloat = (banner: any) => {
    const id = banner?._id || banner?.title || "cat-float";
    setDismissedPopupIds((prev) => [...prev, id]);
    setActiveFloatBanner(null);
  };

  useEffect(() => {
    setLoading(true);
    productsApi.list({
      category: categoryParam,
      subcategory: subcategoryParam || undefined,
      limit: 500,
    })
      .then((res) => {
        const raw = Array.isArray(res) ? res : res.products || [];
        let mapped = raw.map(mapBackendProduct);
        if (subcategoryParam) {
          const normalize = (s: string) => (s || "").toLowerCase().replace(/[\s\-_&,]+/g, "");
          const subNorm = normalize(subcategoryParam);
          const subFiltered = mapped.filter((p) => {
            const prodSubNorm = normalize(p.subcategory);
            const prodNameNorm = normalize(p.name);
            return prodSubNorm.includes(subNorm) || subNorm.includes(prodSubNorm) || prodNameNorm.includes(subNorm);
          });
          if (subFiltered.length > 0) {
            mapped = subFiltered;
          }
        }
        setProducts(mapped);
      })
      .catch((err) => {
        console.error("Category products fetch error:", err);
        setProducts([]);
      })
      .finally(() => setLoading(false));
  }, [categoryParam, subcategoryParam]);

  const priceRanges = [
    { label: "Under AED 1,000", value: "0-1000" },
    { label: "AED 1,000 – AED 5,000", value: "1000-5000" },
    { label: "AED 5,000 – AED 20,000", value: "5000-20000" },
    { label: "AED 20,000 – AED 50,000", value: "20000-50000" },
    { label: "Over AED 50,000", value: "50000-999999" },
  ];

  // Client-side filtering & sorting
  const filteredAndSortedProducts = useMemo(() => {
    let result = [...products];

    // Search query filter
    if (categorySearch.trim()) {
      const q = categorySearch.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subcategory?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q)
      );
    }

    // 1. Price Range
    if (selectedPriceRange) {
      const [min, max] = selectedPriceRange.split("-").map(Number);
      result = result.filter((p) => {
        const price = Number(p.price) || 0;
        return price >= min && (isNaN(max) || price <= max);
      });
    }

    // 2. Minimum Rating
    if (selectedMinRating !== null) {
      result = result.filter((p) => (Number(p.rating) || 0) >= selectedMinRating);
    }

    // 3. In Stock Only
    if (inStockOnly) {
      result = result.filter((p) => p.inStock === true);
    }

    // 4. On Sale Only
    if (onSaleOnly) {
      result = result.filter((p) => Boolean(p.originalPrice) || p.badge?.toLowerCase().includes("sale"));
    }

    // 5. Sorting
    if (sortBy === "price-low") {
      result.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (sortBy === "price-high") {
      result.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (sortBy === "rating") {
      result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    } else if (sortBy === "newest") {
      result.sort((a, b) => (new Date(b.createdAt || 0).getTime()) - (new Date(a.createdAt || 0).getTime()));
    } else if (sortBy === "featured") {
      result.sort((a, b) => (b.badge === "Featured" || b.badge === "Sale" ? -1 : 1));
    }

    return result;
  }, [products, selectedPriceRange, selectedMinRating, inStockOnly, onSaleOnly, sortBy, categorySearch]);

  const activeFilterCount = (selectedPriceRange ? 1 : 0) + (selectedMinRating !== null ? 1 : 0) + (inStockOnly ? 1 : 0) + (onSaleOnly ? 1 : 0);

  const clearAllFilters = () => {
    setSelectedPriceRange("");
    setSelectedMinRating(null);
    setInStockOnly(false);
    setOnSaleOnly(false);
  };

  const selectedPriceLabel = priceRanges.find((r) => r.value === selectedPriceRange)?.label;

  const FilterContent = () => (
    <div className="space-y-7">
      {/* Price Range Section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Banknote className="size-4 text-[var(--primary-color)]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Price Range
            </h3>
          </div>
          {selectedPriceRange && (
            <button
              type="button"
              onClick={() => setSelectedPriceRange("")}
              className="text-[11px] font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setSelectedPriceRange("")}
            aria-pressed={selectedPriceRange === ""}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-sm transition-all duration-200 cursor-pointer ${
              selectedPriceRange === ""
                ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] text-foreground font-semibold shadow-sm shadow-orange-500/10"
                : "bg-muted/35 hover:bg-muted/70 border-border/70 hover:border-border text-foreground/85"
            }`}
          >
            <span>All Prices</span>
            <span
              className={`size-5 rounded-full flex items-center justify-center border transition-all ${
                selectedPriceRange === ""
                  ? "bg-[var(--primary-color)] border-[var(--primary-color)] text-white"
                  : "border-muted-foreground/40 bg-transparent"
              }`}
            >
              {selectedPriceRange === "" && <Check className="size-3 stroke-[3]" />}
            </span>
          </button>
          {priceRanges.map((r) => {
            const isSelected = selectedPriceRange === r.value;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => setSelectedPriceRange(isSelected ? "" : r.value)}
                aria-pressed={isSelected}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-sm transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] text-foreground font-semibold shadow-sm shadow-orange-500/10"
                    : "bg-muted/35 hover:bg-muted/70 border-border/70 hover:border-border text-foreground/85"
                }`}
              >
                <span>{r.label}</span>
                <span
                  className={`size-5 rounded-full flex items-center justify-center border transition-all ${
                    isSelected
                      ? "bg-[var(--primary-color)] border-[var(--primary-color)] text-white"
                      : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {isSelected && <Check className="size-3 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-border/60" />

      {/* Customer Rating Section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Star className="size-4 text-[var(--primary-color)] fill-[var(--primary-color)]/20" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Customer Rating
            </h3>
          </div>
          {selectedMinRating !== null && (
            <button
              type="button"
              onClick={() => setSelectedMinRating(null)}
              className="text-[11px] font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
        <div className="space-y-2">
          {[5, 4, 3].map((rating) => {
            const isSelected = selectedMinRating === rating;
            return (
              <button
                key={rating}
                type="button"
                onClick={() => setSelectedMinRating(isSelected ? null : rating)}
                aria-pressed={isSelected}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] shadow-sm shadow-orange-500/10"
                    : "bg-muted/35 hover:bg-muted/70 border-border/70 hover:border-border"
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`size-3.5 ${
                          i < rating
                            ? "fill-[var(--primary-color)] text-[var(--primary-color)]"
                            : "text-muted-foreground/35"
                        }`}
                      />
                    ))}
                  </div>
                  <span
                    className={`text-sm ${
                      isSelected ? "font-semibold text-foreground" : "text-foreground/85"
                    }`}
                  >
                    {rating === 5 ? "5.0 Stars" : `${rating}.0 & Up`}
                  </span>
                </div>
                <span
                  className={`size-5 rounded-full flex items-center justify-center border transition-all ${
                    isSelected
                      ? "bg-[var(--primary-color)] border-[var(--primary-color)] text-white"
                      : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {isSelected && <Check className="size-3 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-border/60" />

      {/* Availability & Deals Section */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="size-4 text-[var(--primary-color)]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Availability &amp; Deals
          </h3>
        </div>
        <div className="space-y-2.5">
          {/* In Stock Toggle Card */}
          <button
            type="button"
            role="switch"
            aria-checked={inStockOnly}
            onClick={() => setInStockOnly(!inStockOnly)}
            className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
              inStockOnly
                ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] shadow-sm shadow-orange-500/10"
                : "bg-muted/35 hover:bg-muted/70 border-border/70 hover:border-border"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`size-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                  inStockOnly
                    ? "bg-[var(--primary-color)]/20 text-[var(--primary-color)]"
                    : "bg-background/70 text-muted-foreground border border-border/60"
                }`}
              >
                <PackageCheck className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground leading-tight">In Stock Only</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">Hide out-of-stock items</p>
              </div>
            </div>
            <div
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
                inStockOnly
                  ? "bg-gradient-to-r from-[var(--primary-color)] to-orange-600 shadow-inner"
                  : "bg-muted-foreground/30"
              }`}
            >
              <div
                className={`size-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                  inStockOnly ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </div>
          </button>

          {/* On Sale Toggle Card */}
          <button
            type="button"
            role="switch"
            aria-checked={onSaleOnly}
            onClick={() => setOnSaleOnly(!onSaleOnly)}
            className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
              onSaleOnly
                ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] shadow-sm shadow-orange-500/10"
                : "bg-muted/35 hover:bg-muted/70 border-border/70 hover:border-border"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`size-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                  onSaleOnly
                    ? "bg-[var(--primary-color)]/20 text-[var(--primary-color)]"
                    : "bg-background/70 text-muted-foreground border border-border/60"
                }`}
              >
                <Tag className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground leading-tight">On Sale Only</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">Show discounted deals</p>
              </div>
            </div>
            <div
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
                onSaleOnly
                  ? "bg-gradient-to-r from-[var(--primary-color)] to-orange-600 shadow-inner"
                  : "bg-muted-foreground/30"
              }`}
            >
              <div
                className={`size-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                  onSaleOnly ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </div>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background dark:bg-transparent relative w-full">

      {/* Ambient background blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-gradient-to-br from-orange-500/25 via-red-500/15 to-pink-500/10 rounded-full blur-3xl" />
        <div className="absolute top-1/4 right-0 w-96 h-96 bg-gradient-to-br from-purple-500/20 via-blue-500/15 to-cyan-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-1/2 w-96 h-96 bg-gradient-to-br from-pink-500/15 via-orange-500/15 to-yellow-500/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10">

        {/* ── 1. HERO HEADER ─────────────────────────────────────────────────── */}
        <div className={`bg-gradient-to-r ${meta.gradient} relative overflow-hidden`}>
          {/* Decorative overlay pattern */}
          <div className="absolute inset-0 opacity-10"
            style={{ backgroundImage: "radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)", backgroundSize: "60px 60px" }}
          />
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-6 relative">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-white/85 text-sm mb-1.5">
              <Link href="/all-products" className="hover:text-white transition-colors">All Products</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              {subcategoryParam ? (
                <>
                  <Link href={`/category?category=${encodeURIComponent(categoryParam)}`} className="hover:text-white transition-colors">
                    {categoryParam}
                  </Link>
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span className="text-white font-medium">{subcategoryParam}</span>
                </>
              ) : (
                <span className="text-white font-medium">{categoryParam}</span>
              )}
            </nav>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white mb-1 tracking-tight leading-tight">
              {subcategoryParam ?? meta.title}
            </h1>
            <p className="text-white/95 text-sm sm:text-base max-w-2xl leading-snug">
              {meta.subtitle}
            </p>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-white text-xs sm:text-sm font-medium px-3.5 py-1 rounded-full">
                <ShoppingBag className="w-3.5 h-3.5" />
                {products.length} products
              </span>
              <Link href="/all-products"
                className="inline-flex items-center gap-1.5 bg-background text-foreground text-xs sm:text-sm font-semibold px-3.5 py-1 rounded-full hover:bg-background/90 transition-colors"
              >
                All Products
              </Link>
            </div>
          </div>
        </div>

        {/* ── 2. SUBCATEGORY ICON GRID ────────────────────────────────────────── */}
        {subcategories.length > 0 && (
          <section className="py-8 bg-background dark:bg-transparent border-b border-border">
            <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
              <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold text-foreground">Browse {categoryParam}</h2>
                  {subcategoryParam && (
                    <Link
                      href={`/category?category=${encodeURIComponent(categoryParam)}`}
                      className="text-xs bg-[var(--primary-color)]/20 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/30 border border-[var(--primary-color)]/30 px-3 py-1 rounded-full font-semibold transition-colors inline-flex items-center gap-1"
                    >
                      Showing: {subcategoryParam} <span className="opacity-70">✕ Clear</span>
                    </Link>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground text-sm font-medium">{subcategories.length} categories</span>
                  {subcategories.length > SUBCAT_LIMIT && (
                    <button
                      onClick={() => setShowAllSubs(!showAllSubs)}
                      className="text-xs bg-[var(--primary-color)]/10 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/20 border border-[var(--primary-color)]/30 px-3 py-1 rounded-full font-medium transition-colors cursor-pointer"
                    >
                      {showAllSubs ? `Show Less (${SUBCAT_LIMIT})` : `View All (${subcategories.length})`}
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-8 gap-2 sm:gap-3">
                {(showAllSubs ? subcategories : subcategories.slice(0, SUBCAT_LIMIT)).map((cat) => {
                  const isActive = subcategoryParam?.toLowerCase() === cat.name.toLowerCase();
                  const targetHref = isActive
                    ? `/category?category=${encodeURIComponent(categoryParam)}`
                    : `/category?category=${encodeURIComponent(categoryParam)}&subcategory=${encodeURIComponent(cat.name)}`;
                  return (
                    <Link
                      key={cat.name}
                      href={targetHref}
                      className="group flex flex-col items-center"
                    >
                      <div className={`relative w-full aspect-square rounded-xl overflow-hidden mb-1.5 transition-all duration-300 hover:scale-105
                        ${isActive
                          ? "ring-2 ring-[var(--primary-color)] shadow-lg shadow-orange-500/40 scale-105"
                          : "hover:shadow-lg hover:shadow-white/10"
                        }`}
                      >
                        <ImageWithFallback
                          src={cat.image}
                          alt={cat.name}
                          className="absolute inset-0 object-cover w-full h-full group-hover:scale-110 transition-transform duration-300"
                        />
                        {isActive && (
                          <div className="absolute inset-0 bg-[var(--primary-color)]/15 pointer-events-none" />
                        )}
                      </div>
                      <p className={`text-[11px] sm:text-xs text-center font-semibold line-clamp-2 leading-tight transition-colors mt-1
                        ${isActive ? "text-[var(--primary-color)] font-bold" : "text-foreground group-hover:text-[var(--primary-color)]"}`}
                      >
                        {cat.name}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ── 7. PRODUCT GRID ─────────────────────────────────────────────────── */}
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-10">

          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
            <div>
              <h2 className="text-xl font-bold text-foreground">
                {subcategoryParam ? subcategoryParam : categoryParam} Products
              </h2>
              <p className="text-muted-foreground text-sm mt-0.5">
                Showing {filteredAndSortedProducts.length} {filteredAndSortedProducts.length !== products.length ? `of ${products.length} ` : ""}products
              </p>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
              {/* Category Search Bar Per Issue 21 */}
              <div className="relative flex-1 sm:w-60 min-w-[160px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                <Input
                  type="text"
                  placeholder="Search products..."
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  className="pl-10 pr-8 h-10 text-xs sm:text-sm bg-card/85 backdrop-blur-sm border-border/80 focus-visible:border-[var(--primary-color)] rounded-xl shadow-xs"
                />
                {categorySearch && (
                  <button
                    type="button"
                    onClick={() => setCategorySearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 size-5 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Sheet */}
              <Sheet open={isFilterSheetOpen} onOpenChange={setIsFilterSheetOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    className={`h-10 px-4 rounded-xl flex items-center gap-2 font-semibold transition-all shadow-xs cursor-pointer ${
                      activeFilterCount > 0
                        ? "border-[var(--primary-color)]/60 bg-[var(--primary-color)]/10 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/15"
                        : "text-foreground border-border/80 bg-card/85 backdrop-blur-sm hover:bg-muted hover:border-border"
                    }`}
                  >
                    <SlidersHorizontal className="size-4" />
                    <span>Filters</span>
                    {activeFilterCount > 0 && (
                      <Badge className="ml-0.5 bg-[var(--primary-color)] text-white text-[10px] font-bold px-1.5 py-0 h-5 min-w-5 flex items-center justify-center rounded-full border-0">
                        {activeFilterCount}
                      </Badge>
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  className="w-[330px] sm:w-[380px] p-0 gap-0 flex flex-col bg-card/95 backdrop-blur-2xl border-r border-border/80 shadow-2xl overflow-hidden"
                >
                  <SheetHeader className="px-6 pt-5 pb-4 pr-14 border-b border-border/70 bg-gradient-to-b from-[var(--primary-color)]/[0.08] via-[var(--primary-color)]/[0.02] to-transparent shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded-xl bg-gradient-to-br from-[var(--primary-color)]/20 to-orange-600/10 border border-[var(--primary-color)]/30 flex items-center justify-center text-[var(--primary-color)] shadow-sm shrink-0">
                        <SlidersHorizontal className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <SheetTitle className="text-lg font-extrabold tracking-tight text-foreground">
                            Filters
                          </SheetTitle>
                          {activeFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center px-2 py-0.5 text-[11px] font-bold rounded-full bg-[var(--primary-color)] text-white shadow-sm">
                              {activeFilterCount} active
                            </span>
                          )}
                        </div>
                        <SheetDescription className="text-xs text-muted-foreground mt-0.5 truncate">
                          Refine {products.length} {products.length === 1 ? "item" : "items"} in {subcategoryParam || categoryParam}
                        </SheetDescription>
                      </div>
                    </div>
                  </SheetHeader>

                  <div className="flex-1 overflow-y-auto px-6 py-5 no-scrollbar">
                    <FilterContent />
                  </div>

                  <div className="px-6 py-4 border-t border-border/70 bg-card/90 backdrop-blur-md flex items-center gap-3 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={clearAllFilters}
                      disabled={activeFilterCount === 0}
                      className="h-11 px-4 rounded-xl border-border/80 bg-transparent hover:bg-muted text-foreground font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="size-3.5 mr-1.5" />
                      Reset
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setIsFilterSheetOpen(false)}
                      className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-500 hover:to-orange-700 text-white font-bold shadow-lg shadow-orange-500/20 border-0 cursor-pointer"
                    >
                      Show {filteredAndSortedProducts.length} {filteredAndSortedProducts.length === 1 ? "Product" : "Products"}
                    </Button>
                  </div>
                </SheetContent>
              </Sheet>

              {/* Sort */}
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-full sm:w-44 h-10 rounded-xl bg-card/85 backdrop-blur-sm text-foreground border-border/80 shadow-xs">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border rounded-xl">
                  <SelectItem value="featured">Featured</SelectItem>
                  <SelectItem value="price-low">Price: Low to High</SelectItem>
                  <SelectItem value="price-high">Price: High to Low</SelectItem>
                  <SelectItem value="rating">Top Rated</SelectItem>
                  <SelectItem value="newest">Newest</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Active Filter Pills */}
          {(activeFilterCount > 0 || categorySearch.trim()) && (
            <div className="flex flex-wrap items-center gap-2 mb-6 -mt-2">
              <span className="text-xs font-medium text-muted-foreground mr-1">Active:</span>
              {categorySearch.trim() && (
                <button
                  type="button"
                  onClick={() => setCategorySearch("")}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--primary-color)]/12 border border-[var(--primary-color)]/30 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/20 transition-colors cursor-pointer"
                >
                  <span>&ldquo;{categorySearch.trim()}&rdquo;</span>
                  <X className="size-3" />
                </button>
              )}
              {selectedPriceLabel && (
                <button
                  type="button"
                  onClick={() => setSelectedPriceRange("")}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--primary-color)]/12 border border-[var(--primary-color)]/30 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/20 transition-colors cursor-pointer"
                >
                  <span>{selectedPriceLabel}</span>
                  <X className="size-3" />
                </button>
              )}
              {selectedMinRating !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedMinRating(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--primary-color)]/12 border border-[var(--primary-color)]/30 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/20 transition-colors cursor-pointer"
                >
                  <span>{selectedMinRating}★ &amp; Up</span>
                  <X className="size-3" />
                </button>
              )}
              {inStockOnly && (
                <button
                  type="button"
                  onClick={() => setInStockOnly(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--primary-color)]/12 border border-[var(--primary-color)]/30 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/20 transition-colors cursor-pointer"
                >
                  <span>In Stock</span>
                  <X className="size-3" />
                </button>
              )}
              {onSaleOnly && (
                <button
                  type="button"
                  onClick={() => setOnSaleOnly(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--primary-color)]/12 border border-[var(--primary-color)]/30 text-[var(--primary-color)] hover:bg-[var(--primary-color)]/20 transition-colors cursor-pointer"
                >
                  <span>On Sale</span>
                  <X className="size-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  clearAllFilters();
                  setCategorySearch("");
                }}
                className="text-xs font-semibold text-muted-foreground hover:text-foreground underline underline-offset-2 ml-1 cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Category Placement Carousel / Card Banner */}
          {categoryBanners.length > 0 && (
            <div className="mb-8 rounded-3xl overflow-hidden border border-border shadow-md bg-card">
              {categoryBanners.length > 1 ? (
                <HeroCarousel
                  variant="card"
                  slides={categoryBanners.map((b, i) => ({
                    id: b._id || String(i),
                    bannerId: b._id,
                    image: b.image || b.mobileImage || "",
                    mobileImage: b.mobileImage || "",
                    title: b.title || "",
                    description: b.subtitle || "",
                    buttonText: b.linkText || "",
                    buttonLink: b.link || "",
                    textPosition: "left",
                  }))}
                  autoPlayInterval={5000}
                />
              ) : (
                <div className="relative min-h-[220px] sm:min-h-[280px] md:min-h-[320px] w-full overflow-hidden flex items-center">
                  <ImageWithFallback
                    src={
                      isMobileView && categoryBanners[0].mobileImage
                        ? categoryBanners[0].mobileImage
                        : categoryBanners[0].image || categoryBanners[0].mobileImage
                    }
                    alt={categoryBanners[0].title || "Special Promotion"}
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  {(categoryBanners[0].title || categoryBanners[0].subtitle || categoryBanners[0].linkText) && (
                    <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-black/20 flex items-center p-6 sm:p-10">
                      <div className="max-w-xl text-white">
                        {categoryBanners[0].title && (
                          <h3 className="text-2xl sm:text-3xl font-extrabold mb-2 drop-shadow-md">
                            {categoryBanners[0].title}
                          </h3>
                        )}
                        {categoryBanners[0].subtitle && (
                          <p className="text-sm sm:text-base text-white/95 mb-4 drop-shadow">
                            {categoryBanners[0].subtitle}
                          </p>
                        )}
                        {categoryBanners[0].linkText && (
                          <Link
                            href={categoryBanners[0].link || `/category?category=${encodeURIComponent(categoryParam)}`}
                            onClick={() => {
                              if (categoryBanners[0]._id) {
                                bannersApi.click(categoryBanners[0]._id).catch(() => {});
                              }
                            }}
                          >
                            <Button size="sm" className="bg-[var(--primary-color)] hover:bg-orange-600 text-white font-bold rounded-full px-6 h-10 text-sm border-0 shadow-lg">
                              {categoryBanners[0].linkText}
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Category / Subcategory Promotional Branding Poster (Centered & Compact) */}
          {activePoster?.image && (() => {
            const pos = activePoster.titlePosition || "bottom-left";
            const positionLayoutMap: Record<string, string> = {
              "top-left": "items-start justify-start text-left bg-gradient-to-b from-black/70 via-black/20 to-transparent",
              "top-center": "items-start justify-center text-center bg-gradient-to-b from-black/70 via-black/20 to-transparent",
              "top-right": "items-start justify-end text-right bg-gradient-to-b from-black/70 via-black/20 to-transparent",
              "middle-left": "items-center justify-start text-left bg-gradient-to-r from-black/65 via-black/25 to-transparent",
              "center": "items-center justify-center text-center bg-black/30",
              "middle-right": "items-center justify-end text-right bg-gradient-to-l from-black/65 via-black/25 to-transparent",
              "bottom-left": "items-end justify-start text-left bg-gradient-to-t from-black/75 via-black/25 to-transparent",
              "bottom-center": "items-end justify-center text-center bg-gradient-to-t from-black/75 via-black/25 to-transparent",
              "bottom-right": "items-end justify-end text-right bg-gradient-to-t from-black/75 via-black/25 to-transparent",
            };
            return (
              <div className="mb-8 mx-auto w-full max-w-2xl lg:max-w-3xl rounded-2xl sm:rounded-3xl overflow-hidden border border-border/70 shadow-xl bg-card">
                <div className="relative w-full overflow-hidden">
                  <ImageWithFallback
                    src={activePoster.image}
                    alt={activePoster.title || `${subcategoryParam || categoryParam} Poster`}
                    priority
                    sizePreset="hero"
                    className="block w-full h-auto max-h-[380px] sm:max-h-[420px] object-cover"
                  />
                  {activePoster.title && (
                    <div
                      className={`absolute inset-0 flex p-4 sm:p-6 md:p-7 ${
                        positionLayoutMap[pos] || positionLayoutMap["bottom-left"]
                      }`}
                    >
                      <h3 className="text-base sm:text-xl md:text-2xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] leading-tight max-w-[85%]">
                        {activePoster.title}
                      </h3>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Grid or Empty State */}
          {filteredAndSortedProducts.length === 0 ? (
            products.length === 0 && activePoster?.image ? null : (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <ShoppingBag className="w-16 h-16 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold text-foreground mb-2">
                {products.length === 0 ? "No products found" : "No products match current filters"}
              </h3>
              <p className="text-muted-foreground mb-6">
                {products.length === 0
                  ? `We couldn't find any products in this ${subcategoryParam ? "subcategory" : "category"} yet.`
                  : "Try clearing or adjusting your selected filters to see more results."}
              </p>
              {products.length === 0 ? (
                <Link href={`/category?category=${encodeURIComponent(categoryParam)}`}>
                  <Button className="bg-[var(--primary-color)] hover:bg-orange-600 border-0">
                    View All {categoryParam}
                  </Button>
                </Link>
              ) : (
                <Button
                  onClick={clearAllFilters}
                  className="bg-[var(--primary-color)] hover:bg-orange-600 border-0"
                >
                  Clear Filters
                </Button>
              )}
            </div>
            )
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 items-stretch">
                {filteredAndSortedProducts
                  .slice(
                    (currentPage - 1) * ITEMS_PER_PAGE,
                    currentPage * ITEMS_PER_PAGE
                  )
                  .map((product, index) => (
                <div
                  key={product.id}
                  className="bg-card border border-border group overflow-hidden hover:scale-[1.02] transition-all duration-300 rounded-xl shadow-sm hover:shadow-lg flex flex-col"
                  style={{ animationDelay: `${(index % 10) * 0.04}s` }}
                >
                  <Link
                    href={`/products/${product.id}`}
                    className="relative block w-full aspect-square overflow-hidden bg-muted shrink-0"
                  >
                    {product.badge && (
                      <Badge className="absolute top-2 right-2 z-10 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-inverse text-[9px] px-1.5 py-0.5 border-0">
                        {product.badge}
                      </Badge>
                    )}
                    {!product.inStock && (
                      <Badge className="absolute top-2 right-2 z-10 bg-red-600 text-inverse text-[9px] px-1.5 py-0.5">
                        Out of Stock
                      </Badge>
                    )}
                    <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-10 flex flex-col gap-1.5">
                      <button
                        type="button"
                        className={`size-6 sm:size-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all duration-200 transform hover:scale-110 active:scale-95 border shadow-sm ${
                          isInWishlist(product.id)
                            ? "bg-red-500 text-white border-red-500"
                            : "bg-black/30 hover:bg-black/60 text-white border-white/20 hover:border-white/40"
                        }`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleWishlist({
                            id: product.id,
                            name: product.name,
                            price: product.price,
                            originalPrice: product.originalPrice,
                            image: product.image,
                            category: product.category,
                            rating: product.rating,
                            reviews: product.reviews,
                          });
                        }}
                        title={isInWishlist(product.id) ? "Remove from wishlist" : "Add to wishlist"}
                        aria-label={isInWishlist(product.id) ? "Remove from wishlist" : "Add to wishlist"}
                      >
                        <Heart
                          className={`size-3 sm:size-3.5 transition-all ${
                            isInWishlist(product.id)
                              ? "fill-white text-white"
                              : "text-white"
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        className="size-6 sm:size-7 rounded-full flex items-center justify-center bg-black/30 hover:bg-black/60 text-white border border-white/20 hover:border-white/40 backdrop-blur-md transition-all duration-200 transform hover:scale-110 active:scale-95 shadow-sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setShareItem(product);
                        }}
                        title="Share product"
                        aria-label="Share product"
                      >
                        <Share2 className="size-3 sm:size-3.5 text-white" />
                      </button>
                    </div>
                    <ImageWithFallback
                      src={product.image}
                      alt={product.name}
                      className="absolute inset-0 object-cover w-full h-full group-hover:scale-110 transition-transform duration-500"
                    />
                  </Link>

                  <div className="p-3 sm:p-4 flex-1 flex flex-col">
                    <Badge variant="outline" className="mb-1.5 w-fit text-xs border-border text-muted-foreground">
                      {product.category}
                    </Badge>
                    <h3 className="font-semibold text-sm sm:text-base text-foreground mb-1.5 line-clamp-2 min-h-[2.4rem] leading-snug">
                      <Link href={`/products/${product.id}`} className="hover:text-[var(--primary-color)] transition-colors">
                        {product.name}
                      </Link>
                    </h3>
                    <div className="flex items-center gap-1.5 mb-2">
                      <StarRating rating={product.rating} starClassName="size-3.5" />
                      <span className="text-xs sm:text-sm text-muted-foreground">
                        {formatRating(product.rating)} ({product.reviewsCount ?? product.reviews ?? 0})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-1.5 mb-2.5 mt-auto">
                      {product.originalPrice && product.originalPrice > product.price && (
                        <span className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                          ↓{Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)}%
                        </span>
                      )}
                      {product.originalPrice && product.originalPrice > product.price && (
                        <span className="text-xs sm:text-sm text-muted-foreground line-through">AED {product.originalPrice}</span>
                      )}
                      <span className="text-base sm:text-lg font-extrabold text-foreground">AED {product.price}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 mt-2">
                      <Button
                        className="w-full bg-[var(--primary-color)] hover:bg-orange-600 h-8 sm:h-9 text-xs sm:text-sm font-semibold border-0 px-1.5 truncate rounded-lg"
                        disabled={!product.inStock}
                        onClick={async (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (product.inStock) {
                            try {
                              await addItem(product.id, (product as any).sku || product.id, 1, {
                                id: product.id,
                                sku: (product as any).sku || product.id,
                                name: product.name,
                                price: product.price,
                                image: product.image,
                              });
                              toast.success(`${product.name} added to cart!`, { id: `cart-${product.id}` });
                            } catch (error) {
                              toast.error(error instanceof Error ? error.message : "Failed to add to cart");
                            }
                          }
                        }}
                      >
                        {product.inStock ? "Add to Cart" : "Out of Stock"}
                      </Button>
                      <Button
                        className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white h-8 sm:h-9 text-xs sm:text-sm font-bold border-0 px-2 shadow-sm inline-flex items-center justify-center text-center leading-none whitespace-nowrap rounded-lg"
                        disabled={!product.inStock}
                        onClick={async (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (product.inStock) {
                            try {
                              closeDrawer();
                              await addItem(
                                product.id,
                                (product as any).sku || product.id,
                                1,
                                {
                                  id: product.id,
                                  sku: (product as any).sku || product.id,
                                  name: product.name,
                                  price: product.price,
                                  image: product.image,
                                },
                                false
                              );
                              closeDrawer();
                              router.push("/checkout");
                            } catch (error) {
                              toast.error(error instanceof Error ? error.message : "Failed to proceed to checkout");
                            }
                          }
                        }}
                      >
                        Buy Now
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
              <Pagination
                currentPage={currentPage}
                totalItems={filteredAndSortedProducts.length}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setCurrentPage}
                itemLabel="products"
              />
            </>
          )}
        </div>

      </div>

      {/* Category-Targeted Popup Modal */}
      {activePopupBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in duration-300">
          <div className="relative bg-white dark:bg-stone-900 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden max-w-lg w-full max-h-[90vh] flex flex-col border border-orange-200 dark:border-stone-800">
            <button
              type="button"
              onClick={() => dismissCategoryPopup(activePopupBanner)}
              className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center font-bold text-lg shadow-md cursor-pointer"
              aria-label="Close popup"
            >
              ×
            </button>
            <div className="relative h-48 sm:h-64 w-full bg-stone-100 dark:bg-stone-800 shrink-0">
              <ImageWithFallback
                src={
                  isMobileView && activePopupBanner.mobileImage
                    ? activePopupBanner.mobileImage
                    : activePopupBanner.image || activePopupBanner.mobileImage
                }
                alt={activePopupBanner.title || "Category Offer"}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 sm:p-6 text-center overflow-y-auto">
              {activePopupBanner.title && (
                <h3 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-white mb-2">
                  {activePopupBanner.title}
                </h3>
              )}
              {activePopupBanner.subtitle && (
                <p className="text-sm text-stone-600 dark:text-stone-300 mb-5 line-clamp-3">
                  {activePopupBanner.subtitle}
                </p>
              )}
              <Link
                href={activePopupBanner.link || `/category?category=${encodeURIComponent(categoryParam)}`}
                onClick={() => {
                  if (activePopupBanner._id) {
                    bannersApi.click(activePopupBanner._id).catch(() => {});
                  }
                  dismissCategoryPopup(activePopupBanner);
                }}
                className="inline-block w-full py-3 px-5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-lg text-sm sm:text-base transition-colors"
              >
                {activePopupBanner.linkText || "Shop Now"}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Category-Targeted Floating Bottom Corner Ad */}
      {activeFloatBanner && !activePopupBanner && (
        <div className="fixed bottom-20 right-3 sm:bottom-6 sm:right-6 z-40 max-w-[calc(100vw-1.5rem)] sm:max-w-xs w-full bg-white dark:bg-stone-900 border border-orange-200 dark:border-stone-800 rounded-2xl shadow-2xl overflow-hidden p-3 animate-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0">
              <ImageWithFallback
                src={
                  isMobileView && activeFloatBanner.mobileImage
                    ? activeFloatBanner.mobileImage
                    : activeFloatBanner.image || activeFloatBanner.mobileImage
                }
                alt={activeFloatBanner.title || "Offer"}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-bold text-stone-900 dark:text-white truncate">
                {activeFloatBanner.title || "Exclusive Offer"}
              </h4>
              <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                {activeFloatBanner.subtitle || "Special deal in this category"}
              </p>
              <Link
                href={activeFloatBanner.link || `/category?category=${encodeURIComponent(categoryParam)}`}
                onClick={() => {
                  if (activeFloatBanner._id) {
                    bannersApi.click(activeFloatBanner._id).catch(() => {});
                  }
                  dismissCategoryFloat(activeFloatBanner);
                }}
                className="inline-block text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline mt-1"
              >
                {activeFloatBanner.linkText || "View Deal →"}
              </Link>
            </div>
            <button
              type="button"
              onClick={() => dismissCategoryFloat(activeFloatBanner)}
              className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 text-sm font-bold p-1 self-start cursor-pointer"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Social Share Sheet Modal per Issue 34 */}
      <ShareModal
        isOpen={Boolean(shareItem)}
        onClose={() => setShareItem(null)}
        title={shareItem?.name || "Product"}
        url={
          shareItem
            ? `${typeof window !== "undefined" ? window.location.origin : ""}/products/${shareItem.id || shareItem._id}`
            : ""
        }
        image={shareItem?.image}
        description={`Check out ${shareItem?.name} on Global Premium - Nashyol!`}
      />
    </div>
  );
}

// ─── Export with Suspense ─────────────────────────────────────────────────────

export function CategoryPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background dark:bg-transparent flex items-center justify-center">
        <div className="text-foreground text-lg animate-pulse">Loading…</div>
      </div>
    }>
      <CategoryPageInner />
    </Suspense>
  );
}
