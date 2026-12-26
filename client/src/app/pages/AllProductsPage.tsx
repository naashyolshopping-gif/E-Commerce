"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Heart,
  Share2,
  Search,
  SlidersHorizontal,
  ShoppingBag,
  X,
  RotateCcw,
  Star,
  Check,
  PackageCheck,
  Tag,
  Banknote,
  Sparkles,
} from "lucide-react";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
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
import { StarRating, formatRating } from "../components/StarRating";
import { Pagination } from "../components/Pagination";
import { ShareModal } from "../components/ShareModal";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { toast } from "sonner";
import { productsApi, categoriesApi } from "@/services/api";

const ITEMS_PER_PAGE = 20;

const PRICE_RANGES = [
  { label: "Under AED 100", value: "0-100" },
  { label: "AED 100 – AED 500", value: "100-500" },
  { label: "AED 500 – AED 2,000", value: "500-2000" },
  { label: "AED 2,000 – AED 10,000", value: "2000-10000" },
  { label: "Over AED 10,000", value: "10000-9999999" },
];

function mapProduct(p: any) {
  const v = p.variants?.[0] || {};
  const sellingPrice = Number(v.sellingPrice || p.offerPrice || p.price || 0);
  const rawOrig = Number(
    v.compareAtPrice ||
      p.originalPrice ||
      (p.offerPrice && p.price > p.offerPrice ? p.price : 0)
  );
  const originalPrice = rawOrig > sellingPrice ? rawOrig : undefined;
  return {
    id: p._id,
    _id: p._id,
    sku: v.sku || p._id,
    name: p.title || p.name || "",
    category: p.category?.name || p.category || "",
    subcategory: p.subCategory || p.subcategory || "",
    price: sellingPrice,
    originalPrice,
    image:
      p.images?.[0] ||
      v.images?.[0] ||
      v.image ||
      "https://placehold.co/400x400?text=No+Image",
    rating: Number(p.rating ?? p.averageRating ?? 0),
    reviewsCount: Number(p.numReviews ?? p.reviewsCount ?? p.reviews?.length ?? 0),
    badge: originalPrice ? "Sale" : p.featured ? "Featured" : undefined,
    inStock: v.isActive !== false && (v.currentStock ?? 1) > 0,
    createdAt: p.createdAt || 0,
  };
}

export function AllProductsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialSearch = searchParams.get("search") || "";
  const initialCategory = searchParams.get("category") || "all";

  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [sortBy, setSortBy] = useState("featured");
  const [selectedPriceRange, setSelectedPriceRange] = useState("");
  const [selectedMinRating, setSelectedMinRating] = useState<number | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [shareItem, setShareItem] = useState<any>(null);

  const { addItem, closeDrawer } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();

  useEffect(() => {
    setSearchQuery(searchParams.get("search") || "");
    const catParam = searchParams.get("category");
    if (catParam) setSelectedCategory(catParam);
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      productsApi.list({ limit: 500 }).catch(() => ({ products: [] })),
      categoriesApi.list(true).catch(() => []),
    ])
      .then(([prodRes, catRes]) => {
        const raw = Array.isArray(prodRes) ? prodRes : prodRes?.products || [];
        setProducts(raw.map(mapProduct));

        const rawCats = Array.isArray(catRes) ? catRes : (catRes as any)?.data || [];
        setCategories(rawCats.filter((c: any) => c && c.isActive !== false));
      })
      .catch((err) => console.error("AllProductsPage fetch error:", err))
      .finally(() => setLoading(false));
  }, []);

  // Reset pagination whenever filters/search/sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, sortBy, selectedPriceRange, selectedMinRating, inStockOnly, onSaleOnly]);

  const filteredProducts = useMemo(() => {
    let result = [...products];

    if (selectedCategory && selectedCategory !== "all") {
      const target = selectedCategory.toLowerCase();
      result = result.filter(
        (p) => (p.category || "").toLowerCase() === target
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (p.subcategory || "").toLowerCase().includes(q)
      );
    }

    if (selectedPriceRange) {
      const [min, max] = selectedPriceRange.split("-").map(Number);
      result = result.filter((p) => {
        const price = Number(p.price) || 0;
        return price >= min && (isNaN(max) || price <= max);
      });
    }

    if (selectedMinRating !== null) {
      result = result.filter((p) => (Number(p.rating) || 0) >= selectedMinRating);
    }

    if (inStockOnly) {
      result = result.filter((p) => p.inStock === true);
    }

    if (onSaleOnly) {
      result = result.filter(
        (p) => Boolean(p.originalPrice) || p.badge?.toLowerCase().includes("sale")
      );
    }

    if (sortBy === "price-low") {
      result.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (sortBy === "price-high") {
      result.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (sortBy === "rating") {
      result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    } else if (sortBy === "newest") {
      result.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    } else if (sortBy === "featured") {
      result.sort((a, b) =>
        b.badge === "Featured" || b.badge === "Sale" ? 1 : -1
      );
    }

    return result;
  }, [
    products,
    selectedCategory,
    searchQuery,
    selectedPriceRange,
    selectedMinRating,
    inStockOnly,
    onSaleOnly,
    sortBy,
  ]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const activeFilterCount =
    (selectedPriceRange ? 1 : 0) +
    (selectedMinRating !== null ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (onSaleOnly ? 1 : 0) +
    (selectedCategory !== "all" ? 1 : 0);

  const clearAllFilters = () => {
    setSelectedCategory("all");
    setSelectedPriceRange("");
    setSelectedMinRating(null);
    setInStockOnly(false);
    setOnSaleOnly(false);
    setSearchQuery("");
  };

  return (
    <div className="min-h-screen bg-background dark:bg-transparent relative w-full">
      {/* Page Header */}
      <div className="border-b border-border/70 bg-card/60 backdrop-blur-sm">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground tracking-tight mb-1.5">
                All Products
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground">
                Explore every item in our collection — {filteredProducts.length} product
                {filteredProducts.length === 1 ? "" : "s"} available
              </p>
            </div>
            <Link href="/products">
              <Button variant="outline" className="rounded-full text-sm font-semibold">
                Browse by Category
              </Button>
            </Link>
          </div>

          {/* Quick Category Pills */}
          {categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-5 pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`px-4 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition-all cursor-pointer border ${
                  selectedCategory === "all"
                    ? "bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-sm"
                    : "bg-card hover:bg-muted text-foreground border-border"
                }`}
              >
                All ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat._id || cat.name}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`px-4 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition-all cursor-pointer border ${
                    selectedCategory.toLowerCase() === (cat.name || "").toLowerCase()
                      ? "bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-sm"
                      : "bg-card hover:bg-muted text-foreground border-border"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <Input
              type="search"
              placeholder="Search all products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-9 h-11 rounded-full bg-card border-border text-sm sm:text-base"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 size-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Filter Sheet */}
            <Sheet open={isFilterOpen} onOpenChange={setIsFilterOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  className={`h-11 px-4 rounded-full flex items-center gap-2 text-sm font-semibold cursor-pointer ${
                    activeFilterCount > 0
                      ? "border-[var(--primary-color)] bg-[var(--primary-color)]/10 text-[var(--primary-color)]"
                      : "border-border bg-card text-foreground"
                  }`}
                >
                  <SlidersHorizontal className="size-4" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <Badge className="bg-[var(--primary-color)] text-white text-xs px-1.5 h-5 min-w-5 flex items-center justify-center rounded-full border-0">
                      {activeFilterCount}
                    </Badge>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[330px] sm:w-[380px] p-0 gap-0 flex flex-col bg-card border-r border-border overflow-hidden"
              >
                <SheetHeader className="px-6 pt-5 pb-4 pr-14 border-b border-border shrink-0">
                  <SheetTitle className="text-lg font-extrabold text-foreground">
                    Filter Products
                  </SheetTitle>
                  <SheetDescription className="text-xs text-muted-foreground">
                    Narrow down {products.length} total products
                  </SheetDescription>
                </SheetHeader>

                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                  {/* Price Range */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Banknote className="size-4 text-[var(--primary-color)]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Price Range
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {PRICE_RANGES.map((r) => {
                        const active = selectedPriceRange === r.value;
                        return (
                          <button
                            key={r.value}
                            type="button"
                            onClick={() => setSelectedPriceRange(active ? "" : r.value)}
                            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-sm cursor-pointer transition-all ${
                              active
                                ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] font-semibold text-foreground"
                                : "bg-muted/35 border-border/70 text-foreground/85 hover:bg-muted/70"
                            }`}
                          >
                            <span>{r.label}</span>
                            {active && <Check className="size-4 text-[var(--primary-color)]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Customer Rating */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Star className="size-4 text-[var(--primary-color)]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Customer Rating
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {[4, 3, 2].map((rating) => {
                        const active = selectedMinRating === rating;
                        return (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => setSelectedMinRating(active ? null : rating)}
                            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-sm cursor-pointer transition-all ${
                              active
                                ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] font-semibold text-foreground"
                                : "bg-muted/35 border-border/70 text-foreground/85 hover:bg-muted/70"
                            }`}
                          >
                            <span>{rating}.0★ &amp; Up</span>
                            {active && <Check className="size-4 text-[var(--primary-color)]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Availability & Deals */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Sparkles className="size-4 text-[var(--primary-color)]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Availability &amp; Deals
                      </h3>
                    </div>
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setInStockOnly(!inStockOnly)}
                        className={`w-full flex items-center justify-between p-3 rounded-xl border text-sm cursor-pointer ${
                          inStockOnly
                            ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] font-semibold"
                            : "bg-muted/35 border-border/70"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <PackageCheck className="size-4 text-[var(--primary-color)]" />
                          In Stock Only
                        </span>
                        {inStockOnly && <Check className="size-4 text-[var(--primary-color)]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setOnSaleOnly(!onSaleOnly)}
                        className={`w-full flex items-center justify-between p-3 rounded-xl border text-sm cursor-pointer ${
                          onSaleOnly
                            ? "bg-[var(--primary-color)]/12 border-[var(--primary-color)] font-semibold"
                            : "bg-muted/35 border-border/70"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Tag className="size-4 text-[var(--primary-color)]" />
                          On Sale Only
                        </span>
                        {onSaleOnly && <Check className="size-4 text-[var(--primary-color)]" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-border flex items-center gap-3 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearAllFilters}
                    className="h-11 px-4 rounded-xl font-semibold cursor-pointer"
                  >
                    <RotateCcw className="size-4 mr-1.5" />
                    Reset
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="flex-1 h-11 rounded-xl bg-[var(--primary-color)] hover:bg-orange-600 text-white font-bold border-0 cursor-pointer"
                  >
                    Show {filteredProducts.length} Products
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            {/* Sort */}
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-48 h-11 rounded-full bg-card text-foreground border-border text-sm font-medium">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent className="bg-card border-border rounded-xl">
                <SelectItem value="featured">Featured</SelectItem>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="price-low">Price: Low to High</SelectItem>
                <SelectItem value="price-high">Price: High to Low</SelectItem>
                <SelectItem value="rating">Top Rated</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5 animate-pulse">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="rounded-2xl bg-card border border-border overflow-hidden">
                <div className="aspect-square bg-muted/60" />
                <div className="p-3.5 space-y-2">
                  <div className="h-4 bg-muted/60 rounded w-3/4" />
                  <div className="h-4 bg-muted/40 rounded w-1/2" />
                  <div className="h-8 bg-muted/50 rounded-lg mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <ShoppingBag className="size-16 text-muted-foreground mb-4" />
            <h3 className="text-xl font-bold text-foreground mb-2">No products found</h3>
            <p className="text-base text-muted-foreground mb-6">
              Try adjusting your search or clearing active filters to see all available products.
            </p>
            <Button
              onClick={clearAllFilters}
              className="bg-[var(--primary-color)] hover:bg-orange-600 text-white rounded-full px-6 border-0"
            >
              Reset All Filters
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 items-stretch">
              {paginatedProducts.map((product) => (
                <div
                  key={product.id}
                  className="bg-card border border-border group overflow-hidden hover:scale-[1.02] transition-all duration-300 rounded-2xl shadow-sm hover:shadow-xl flex flex-col"
                >
                  <Link
                    href={`/products/${product.id}`}
                    className="relative block w-full aspect-square overflow-hidden bg-muted shrink-0"
                  >
                    {product.badge && (
                      <Badge className="absolute top-2.5 right-2.5 z-10 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-white text-xs px-2 py-0.5 border-0">
                        {product.badge}
                      </Badge>
                    )}
                    {!product.inStock && (
                      <Badge className="absolute top-2.5 right-2.5 z-10 bg-red-600 text-white text-xs px-2 py-0.5 border-0">
                        Out of Stock
                      </Badge>
                    )}
                    <div className="absolute top-2 left-2 z-10 flex flex-col gap-1.5">
                      <button
                        type="button"
                        className={`size-7 sm:size-8 rounded-full flex items-center justify-center backdrop-blur-md transition-all border shadow-sm cursor-pointer ${
                          isInWishlist(product.id)
                            ? "bg-red-500 text-white border-red-500"
                            : "bg-black/35 hover:bg-black/65 text-white border-white/25"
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
                            reviews: product.reviewsCount,
                          });
                        }}
                        aria-label="Toggle wishlist"
                      >
                        <Heart
                          className={`size-3.5 sm:size-4 ${
                            isInWishlist(product.id) ? "fill-white text-white" : "text-white"
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        className="size-7 sm:size-8 rounded-full flex items-center justify-center bg-black/35 hover:bg-black/65 text-white border border-white/25 backdrop-blur-md transition-all shadow-sm cursor-pointer"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setShareItem(product);
                        }}
                        aria-label="Share product"
                      >
                        <Share2 className="size-3.5 sm:size-4 text-white" />
                      </button>
                    </div>
                    <ImageWithFallback
                      src={product.image}
                      alt={product.name}
                      className="absolute inset-0 object-cover w-full h-full group-hover:scale-110 transition-transform duration-500"
                    />
                  </Link>

                  <div className="p-3 sm:p-4 flex-1 flex flex-col">
                    {product.category && !product.category.match(/^[0-9a-fA-F]{24}$/) && (
                      <Badge variant="outline" className="mb-1.5 w-fit text-xs border-border text-muted-foreground">
                        {product.category}
                      </Badge>
                    )}
                    <h3 className="font-semibold text-sm sm:text-base text-foreground mb-1.5 line-clamp-2 min-h-[2.5rem] leading-snug">
                      <Link
                        href={`/products/${product.id}`}
                        className="hover:text-[var(--primary-color)] transition-colors"
                      >
                        {product.name}
                      </Link>
                    </h3>
                    <div className="flex items-center gap-1.5 mb-2">
                      <StarRating rating={product.rating} starClassName="size-3.5" />
                      <span className="text-xs sm:text-sm text-muted-foreground">
                        {formatRating(product.rating)} ({product.reviewsCount || 0})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-1.5 mb-3 mt-auto">
                      {product.originalPrice && product.originalPrice > product.price && (
                        <span className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                          ↓{Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)}%
                        </span>
                      )}
                      {product.originalPrice && product.originalPrice > product.price && (
                        <span className="text-xs sm:text-sm text-muted-foreground line-through">
                          AED {Number(product.originalPrice).toLocaleString()}
                        </span>
                      )}
                      <span className="text-base sm:text-lg font-extrabold text-foreground">
                        AED {Number(product.price).toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Button
                        className="w-full bg-[var(--primary-color)] hover:bg-orange-600 h-8 sm:h-9 text-xs sm:text-sm font-semibold border-0 text-white px-1.5 truncate rounded-lg cursor-pointer"
                        disabled={!product.inStock}
                        onClick={async (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (product.inStock) {
                            try {
                              await addItem(product.id, product.sku || product.id, 1, {
                                id: product.id,
                                sku: product.sku || product.id,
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
                        className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white h-8 sm:h-9 text-xs sm:text-sm font-bold border-0 px-2 shadow-sm rounded-lg inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
                        disabled={!product.inStock}
                        onClick={async (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (product.inStock) {
                            try {
                              closeDrawer();
                              await addItem(
                                product.id,
                                product.sku || product.id,
                                1,
                                {
                                  id: product.id,
                                  sku: product.sku || product.id,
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
              totalItems={filteredProducts.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
              itemLabel="products"
            />
          </>
        )}
      </div>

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
        description={`Check out ${shareItem?.name} on NAASHYOL!`}
      />
    </div>
  );
}
