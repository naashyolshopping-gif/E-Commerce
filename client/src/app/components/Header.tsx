import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, ShoppingCart, User, Heart, Package, LogOut, ChevronDown, Sun, Moon, X, Gift, LayoutGrid } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./ui/sheet";
import { useFilter } from "../contexts/FilterContext";
import { useCart } from "../contexts/CartContext";
import { useWishlist } from "../contexts/WishlistContext";
import { useAuth } from "../contexts/AuthContext";
import { CartDrawer } from "./CartDrawer";
import { useTheme } from "../contexts/ThemeContext";
import { categoriesApi, homePageApi } from "@/services/api";
import { resolveMediaUrl } from "@/utils/mediaUrl";

const logoLightImage = "/logo.png";
const logoDarkImage = "/logo-dark.png";

export function Header() {
  const navigate = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [hoveredCatSlug, setHoveredCatSlug] = useState<string | null>(null);
  const [mobileExpandedCat, setMobileExpandedCat] = useState<string | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const exploreRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof window === "undefined") return;
    const updateHeaderHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty("--site-header-height", `${h}px`);
      }
    };
    updateHeaderHeight();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateHeaderHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateHeaderHeight);
    return () => window.removeEventListener("resize", updateHeaderHeight);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (exploreRef.current && !exploreRef.current.contains(event.target as Node)) {
        setExploreOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExploreOpen(false);
      }
    }

    if (exploreOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exploreOpen]);

  useEffect(() => {
    setExploreOpen(false);
  }, [pathname]);

  useEffect(() => {
    categoriesApi.list(true)
      .then((data) => {
        const list = Array.isArray(data) ? data : (data as any)?.data || [];
        if (Array.isArray(list)) {
          setCategories(list.filter((c: any) => c.isActive !== false));
        }
      })
      .catch((err) => console.error("Header categories fetch error:", err));
  }, []);

  const navCategories = categories;
  const VISIBLE_COUNT = 5;
  const visibleCategories = navCategories.slice(0, VISIBLE_COUNT);
  const otherCategories = navCategories.slice(VISIBLE_COUNT);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate.push(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
      setMobileMenuOpen(false);
    }
  };

  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const { wishlistCount } = useWishlist();
  const { items, updateQuantity, removeItem, openDrawer, isDrawerOpen } = useCart();

  // Dynamic promotional messages from CMS
  const [currentPromoIndex, setCurrentPromoIndex] = useState(0);
  const [topBarOffers, setTopBarOffers] = useState<string[]>([]);
  const [supportText, setSupportText] = useState("");
  const [isTopBarActive, setIsTopBarActive] = useState(false);
  const [rotationSpeed, setRotationSpeed] = useState(4000);
  const [showSupportText, setShowSupportText] = useState(false);
  const [useSupportMarquee, setUseSupportMarquee] = useState(false);
  const promoBarInnerRef = useRef<HTMLDivElement>(null);
  const promoOfferMeasureRef = useRef<HTMLSpanElement>(null);
  const supportMeasureRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    homePageApi.getTopBarOffers()
      .then((res) => {
        if (res && res.success) {
          setTopBarOffers(Array.isArray(res.messages) ? res.messages : []);
          setSupportText(res.supportText || "");
          if (res.isActive !== undefined) setIsTopBarActive(Boolean(res.isActive));
          if (res.intervalSeconds) setRotationSpeed(res.intervalSeconds * 1000);
        }
      })
      .catch(() => { });
  }, []);

  // Rotate promotional messages
  useEffect(() => {
    if (topBarOffers.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentPromoIndex((prev) => (prev + 1) % topBarOffers.length);
    }, rotationSpeed);

    return () => clearInterval(interval);
  }, [topBarOffers, rotationSpeed]);

  const currentPromoText = topBarOffers[currentPromoIndex] || topBarOffers[0] || "";

  // Hide right-side support text on mobile (< 768px) and whenever it would collide with the top offer
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isTopBarActive || !supportText.trim() || !currentPromoText) {
      setShowSupportText(false);
      setUseSupportMarquee(false);
      return;
    }

    const MAX_SUPPORT_WIDTH = 380;
    const COLLISION_GAP = 32;

    const evaluateFit = () => {
      if (window.innerWidth < 768) {
        setShowSupportText(false);
        setUseSupportMarquee(false);
        return;
      }
      const container = promoBarInnerRef.current;
      const offerEl = promoOfferMeasureRef.current;
      const supportEl = supportMeasureRef.current;
      if (!container || !offerEl || !supportEl) return;

      const availableWidth = container.clientWidth;
      const offerWidth = offerEl.offsetWidth;
      const naturalSupportWidth = supportEl.offsetWidth;
      const effectiveSupportWidth = Math.min(naturalSupportWidth, MAX_SUPPORT_WIDTH);

      const canShowBoth = availableWidth >= offerWidth + effectiveSupportWidth + COLLISION_GAP;
      setShowSupportText(canShowBoth);
      setUseSupportMarquee(canShowBoth && naturalSupportWidth > MAX_SUPPORT_WIDTH);
    };

    evaluateFit();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && promoBarInnerRef.current) {
      ro = new ResizeObserver(evaluateFit);
      ro.observe(promoBarInnerRef.current);
    }
    window.addEventListener("resize", evaluateFit);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", evaluateFit);
    };
  }, [isTopBarActive, currentPromoText, supportText]);

  const cartItemsCount = items.length;
  const isCheckoutPage = pathname?.startsWith("/checkout") ?? false;

  return (
    <header ref={headerRef} className="sticky top-0 z-50 w-full transition-shadow duration-200">
      {/* Top Promo Bar (hidden on mobile checkout to keep checkout header compact) */}
      {isTopBarActive && topBarOffers.length > 0 && (
        <div
          className={`bg-gradient-to-r from-[var(--primary-color)] via-orange-500 to-orange-600 text-white overflow-hidden ${isCheckoutPage ? "hidden md:block" : ""
            }`}
        >
          <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-10">
            <div
              ref={promoBarInnerRef}
              className={`relative flex items-center ${showSupportText ? "justify-between gap-6" : "justify-center md:justify-start"
                } min-h-8 sm:min-h-9 md:min-h-10 py-1 sm:py-1.5 font-medium`}
            >
              {/* Hidden single-line width measurers (prevent flicker during resize collision checks) */}
              <span
                ref={promoOfferMeasureRef}
                aria-hidden="true"
                className="pointer-events-none invisible absolute whitespace-nowrap text-[11px] sm:text-xs md:text-sm font-semibold tracking-normal sm:tracking-wide"
              >
                {currentPromoText}
              </span>
              {supportText && (
                <span
                  ref={supportMeasureRef}
                  aria-hidden="true"
                  className="pointer-events-none invisible absolute whitespace-nowrap text-xs md:text-sm font-semibold"
                >
                  {supportText}
                </span>
              )}

              {/* Top Offer Message (full width on mobile and whenever right item hides to prevent collision) */}
              <div className="min-w-0 flex-1 overflow-hidden">
                <p
                  key={currentPromoIndex}
                  className={`animate-[slideIn_0.5s_ease-in-out] text-[11px] leading-snug sm:text-xs md:text-sm sm:leading-normal font-semibold tracking-normal sm:tracking-wide ${showSupportText
                    ? "truncate text-left"
                    : "text-center md:text-left line-clamp-2 md:line-clamp-1 md:truncate"
                    }`}
                >
                  {currentPromoText}
                </p>
              </div>

              {/* Right Support Text — Hidden on mobile (<768px) and auto-hidden if about to collide */}
              {supportText && showSupportText && (
                <div className="hidden md:block shrink-0 max-w-[380px]">
                  {useSupportMarquee ? (
                    <div className="promo-marquee-container w-[360px]">
                      <div className="promo-marquee-track text-white/95 text-xs md:text-sm font-semibold">
                        <span className="inline-flex items-center pr-10">
                          {supportText}
                        </span>
                        <span className="inline-flex items-center pr-10" aria-hidden="true">
                          {supportText}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="inline-flex items-center whitespace-nowrap text-white/95 text-xs md:text-sm font-semibold">
                      {supportText}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Header — Solid non-transparent bar on desktop and mobile */}
      <div className="w-full bg-white dark:bg-[#0b0f17] border-b border-border/80 shadow-xs">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-10">
          <div className="flex items-center justify-between h-14 sm:h-16 md:h-[74px] gap-2 sm:gap-4 lg:gap-6">
            {/* Logo */}
            <Link href="/" className="inline-flex items-center shrink-0 py-1">
              <img
                src={logoLightImage}
                alt="NAASHYOL - Your Kind Of Find"
                className="h-9 sm:h-10 md:h-11 w-auto object-contain object-left block dark:hidden select-none"
              />
              <img
                src={logoDarkImage}
                alt="NAASHYOL - Your Kind Of Find"
                className="h-9 sm:h-10 md:h-11 w-auto object-contain object-left hidden dark:block select-none"
              />
            </Link>

            {/* Mobile Inline Search Bar — Single row beside Logo & Theme Toggle, compact & fully rounded */}
            {!isCheckoutPage && (
              <div className="flex-1 min-w-0 max-w-[175px] sm:max-w-[250px] ml-auto md:hidden">
                <form onSubmit={handleSearchSubmit} className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                  <Input
                    type="search"
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 pr-3 h-9 bg-muted/60 border-border/80 text-foreground placeholder:text-muted-foreground rounded-full text-[16px] leading-none focus-visible:ring-1 focus-visible:ring-[var(--primary-color)]"
                    style={{
                      fontSize: "16px",
                      WebkitUserSelect: "text",
                      userSelect: "text",
                      touchAction: "manipulation",
                    }}
                    autoComplete="off"
                  />
                </form>
              </div>
            )}

            {/* Search Bar - Desktop (Compact & Fully Rounded to keep focus on Logo) */}
            <div className="w-full max-w-[300px] lg:max-w-[360px] hidden md:block">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                <Input
                  type="search"
                  placeholder="Search products..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 h-10 bg-muted/55 border-border/80 text-foreground placeholder:text-muted-foreground rounded-full text-sm focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]/40 focus-visible:border-[var(--primary-color)]"
                />
              </form>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Theme Toggle - Properly aligned on BOTH Desktop and Mobile */}
              <div className="flex items-center justify-center">
                <ThemeToggle />
              </div>

              {/* Wishlist - Hidden on mobile */}
              <Button
                variant="ghost"
                size="icon"
                className="relative hover:bg-muted text-foreground hidden md:flex rounded-full"
                asChild
              >
                <Link href="/wishlist" aria-label="Wishlist">
                  <Heart className="size-5 text-foreground/80 hover:text-foreground" />
                  {wishlistCount > 0 && (
                    <Badge
                      className="absolute -top-1 -right-1 size-5 flex items-center justify-center p-0 bg-[var(--primary-color)] hover:bg-[var(--primary-color)] text-inverse text-xs font-bold"
                    >
                      {wishlistCount}
                    </Badge>
                  )}
                </Link>
              </Button>

              {/* Cart - Hidden on mobile */}
              <Button
                variant="ghost"
                size="icon"
                className="relative hover:bg-muted text-foreground hidden md:flex rounded-full"
                onClick={openDrawer}
                aria-label="Shopping Cart"
              >
                <ShoppingCart className="size-5 text-foreground/80 hover:text-foreground transition-colors" />
                {cartItemsCount > 0 && (
                  <Badge
                    className="absolute -top-1 -right-1 size-5 flex items-center justify-center p-0 bg-[var(--primary-color)] hover:bg-[var(--primary-color)] text-inverse text-xs font-bold"
                  >
                    {cartItemsCount}
                  </Badge>
                )}
              </Button>

              {/* User Menu - Hidden on mobile */}
              <div className="hidden md:block">
                {user ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="hover:bg-muted text-foreground rounded-full overflow-hidden p-0"
                      >
                        {user.avatar ? (
                          <img src={user.avatar} alt={user.name} className="size-8 rounded-full object-cover" />
                        ) : (
                          <div className="size-8 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] font-bold text-xs flex items-center justify-center border border-[var(--primary-color)]/30">
                            {(user.name?.trim()?.charAt(0) || "U").toUpperCase()}
                          </div>
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <div className="flex items-center gap-3 p-2">
                        <div className="size-10 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-full flex items-center justify-center text-inverse font-semibold overflow-hidden shrink-0">
                          {user.avatar ? (
                            <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                          ) : (
                            <span>{(user.name?.trim()?.charAt(0) || "U").toUpperCase()}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm text-foreground truncate">{user.name}</p>
                          <p className="text-xs text-muted-foreground truncate">{user.phone || user.email}</p>
                        </div>
                      </div>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link href="/account" className="cursor-pointer">
                          <User className="size-4 mr-2" />
                          My Account
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/orders" className="cursor-pointer">
                          <Package className="size-4 mr-2" />
                          My Orders
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/account?tab=rewards" className="cursor-pointer">
                          <Gift className="size-4 mr-2" />
                          Rewards & Coupons
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-red-600 dark:text-red-400 cursor-pointer"
                        onClick={() => { logout(); navigate.push("/"); }}
                      >
                        <LogOut className="size-4 mr-2" />
                        Logout
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Button variant="ghost" size="sm" className="text-foreground hover:text-[var(--primary-color)] font-semibold text-sm px-3 rounded-full" asChild>
                    <Link href="/login">Login</Link>
                  </Button>
                )}
              </div>

              {/* Mobile Hamburger Menu has been removed per issue 11 */}
              {false && (
                <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                  <SheetTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hidden md:hidden hover:bg-muted text-foreground active:scale-95 transition-transform touch-manipulation"
                      style={{
                        WebkitTapHighlightColor: 'transparent',
                        touchAction: 'manipulation',
                      }}
                    >
                      <Menu className="size-5 text-muted-foreground hover:text-foreground" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-80">
                    <SheetHeader className="sr-only">
                      <SheetTitle>Mobile Menu</SheetTitle>
                      <SheetDescription>Navigate through NAASHYOL marketplace</SheetDescription>
                    </SheetHeader>
                    <div className="flex flex-col h-full">
                      <div className="flex items-center justify-between mb-6">
                        <Link
                          href="/"
                          className="inline-flex items-center shrink-0"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          <img
                            src={logoLightImage}
                            alt="NAASHYOL - Your Kind Of Find"
                            className="h-9 sm:h-10 md:h-11 w-auto object-contain object-left block dark:hidden select-none"
                          />
                          <img
                            src={logoDarkImage}
                            alt="NAASHYOL - Your Kind Of Find"
                            className="h-9 sm:h-10 md:h-11 w-auto object-contain object-left hidden dark:block select-none"
                          />
                        </Link>
                      </div>

                      {/* User Info */}
                      <div className="flex items-center gap-3 p-4 glass-card rounded-xl mb-4">
                        {user ? (
                          <>
                            <div className="size-12 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-full flex items-center justify-center text-inverse font-semibold overflow-hidden shrink-0">
                              {user.avatar ? (
                                <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-lg">{(user.name?.trim()?.charAt(0) || "U").toUpperCase()}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-sm dark:text-inverse truncate">{user.name}</p>
                              <p className="text-xs text-muted-foreground truncate">{user.phone || user.email}</p>
                            </div>
                          </>
                        ) : (
                          <Link
                            href="/login"
                            className="flex items-center gap-3 w-full"
                            onClick={() => setMobileMenuOpen(false)}
                          >
                            <div className="size-12 bg-muted rounded-full flex items-center justify-center">
                              <User className="size-6 text-muted-foreground" />
                            </div>
                            <span className="font-medium text-sm text-muted-foreground">Login</span>
                          </Link>
                        )}
                      </div>

                      {/* Mobile Navigation */}
                      <nav className="flex-1 overflow-y-auto">
                        <div className="space-y-1">
                          <Link
                            href="/"
                            className="block px-4 py-3 rounded-lg hover:bg-muted font-medium text-foreground transition-colors active:scale-95 touch-manipulation"
                            onClick={() => setMobileMenuOpen(false)}
                            style={{
                              WebkitTapHighlightColor: 'transparent',
                              touchAction: 'manipulation',
                            }}
                          >
                            Home
                          </Link>
                          <Link
                            href="/products"
                            className="block px-4 py-3 rounded-lg hover:bg-muted font-medium text-foreground transition-colors active:scale-95 touch-manipulation"
                            onClick={() => setMobileMenuOpen(false)}
                            style={{
                              WebkitTapHighlightColor: 'transparent',
                              touchAction: 'manipulation',
                            }}
                          >
                            All Categories
                          </Link>
                          <div className="px-4 py-2 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              Categories
                            </span>
                            <Link
                              href="/category"
                              onClick={() => setMobileMenuOpen(false)}
                              className="text-xs font-semibold text-[var(--primary-color)] hover:underline"
                            >
                              All Categories
                            </Link>
                          </div>

                          <div className="space-y-1">
                            {navCategories.map((cat) => {
                              const isExpanded = mobileExpandedCat === (cat.slug || cat.name);
                              const activeSubs = Array.isArray(cat.subCategories)
                                ? cat.subCategories.filter((sub: any) => sub && sub.isActive !== false && sub.name)
                                : [];
                              const hasSubs = activeSubs.length > 0;

                              return (
                                <div key={cat._id || cat.slug || cat.name} className="rounded-xl overflow-hidden">
                                  <div className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-muted">
                                    <Link
                                      href={`/category?category=${encodeURIComponent(cat.name)}`}
                                      onClick={() => setMobileMenuOpen(false)}
                                      className="flex items-center gap-2 flex-1 font-medium text-sm text-foreground"
                                    >
                                      {cat.image ? (
                                        <img
                                          src={cat.image}
                                          alt={cat.name}
                                          className="size-6 rounded-md object-cover shrink-0 border border-border"
                                        />
                                      ) : (
                                        <span>{cat.icon || "📦"}</span>
                                      )}
                                      <span>{cat.name}</span>
                                    </Link>
                                    {hasSubs && (
                                      <button
                                        type="button"
                                        onClick={() => setMobileExpandedCat(isExpanded ? null : (cat.slug || cat.name))}
                                        className="p-1 rounded-lg hover:bg-muted-foreground/10 text-muted-foreground"
                                        aria-label="Toggle subcategories"
                                      >
                                        <ChevronDown className={`size-4 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
                                      </button>
                                    )}
                                  </div>

                                  {isExpanded && hasSubs && (
                                    <div className="pl-6 pr-2 py-1 space-y-0.5 bg-muted/40 rounded-xl mb-1">
                                      {activeSubs.map((sub: any) => {
                                        const subName = typeof sub === "string" ? sub : sub.name;
                                        const subCount = sub.productCount || 0;
                                        const subIcon = sub.icon || "📁";
                                        return (
                                          <Link
                                            key={sub._id || sub.slug || subName}
                                            href={`/category?category=${encodeURIComponent(cat.name)}&subcategory=${encodeURIComponent(subName)}`}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="flex items-center justify-between py-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors"
                                          >
                                            <div className="flex items-center gap-2 truncate">
                                              {sub.image ? (
                                                <img
                                                  src={sub.image}
                                                  alt={subName}
                                                  className="size-5 rounded object-cover shrink-0 border border-border"
                                                />
                                              ) : (
                                                <span className="text-sm shrink-0">{subIcon}</span>
                                              )}
                                              <span className="truncate">{subName}</span>
                                            </div>
                                            {subCount > 0 && (
                                              <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full shrink-0">
                                                {subCount}
                                              </span>
                                            )}
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="h-px bg-border my-3" />

                          <Link
                            href="/wishlist"
                            className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-muted font-medium text-foreground transition-colors active:scale-95 touch-manipulation"
                            onClick={() => setMobileMenuOpen(false)}
                            style={{
                              WebkitTapHighlightColor: 'transparent',
                              touchAction: 'manipulation',
                            }}
                          >
                            <Heart className="size-5" />
                            Wishlist
                            {wishlistCount > 0 && (
                              <Badge className="ml-auto bg-[var(--primary-color)] hover:bg-[var(--primary-color)] text-inverse">
                                {wishlistCount}
                              </Badge>
                            )}
                          </Link>

                          <Link
                            href="/orders"
                            className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-muted font-medium text-foreground transition-colors active:scale-95 touch-manipulation"
                            onClick={() => setMobileMenuOpen(false)}
                            style={{
                              WebkitTapHighlightColor: 'transparent',
                              touchAction: 'manipulation',
                            }}
                          >
                            <Package className="size-5" />
                            My Orders
                          </Link>

                          <Link
                            href="/account?tab=rewards"
                            className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-muted font-medium text-foreground transition-colors active:scale-95 touch-manipulation"
                            onClick={() => setMobileMenuOpen(false)}
                            style={{
                              WebkitTapHighlightColor: 'transparent',
                              touchAction: 'manipulation',
                            }}
                          >
                            <Gift className="size-5" />
                            Rewards & Coupons
                          </Link>

                          {user && (
                            <button
                              type="button"
                              onClick={() => {
                                logout();
                                setMobileMenuOpen(false);
                                navigate.push("/");
                              }}
                              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-red-500/10 text-red-600 dark:text-red-400 font-medium transition-colors text-left"
                            >
                              <LogOut className="size-5" />
                              Logout
                            </button>
                          )}

                          <div className="h-px bg-border my-3" />

                          <div className="px-4 py-2 text-sm font-semibold text-muted-foreground">
                            Theme
                          </div>
                          <div className="px-4 py-2">
                            <ThemeToggle />
                          </div>
                        </div>
                      </nav>
                    </div>
                  </SheetContent>
                </Sheet>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Categories Navigation — Translucent glass when scrolled */}
      <div
        className={`hidden md:block relative z-40 border-b transition-all duration-300 ${isScrolled
          ? "bg-white/65 dark:bg-[#0b0f17]/65 backdrop-blur-md border-border/50 shadow-sm"
          : "bg-white/95 dark:bg-[#0b0f17]/95 border-border/80"
          }`}
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
          <nav className="flex items-center gap-4 lg:gap-6 xl:gap-7 h-12 overflow-visible">
            <Link
              href="/all-products"
              className={`text-[15px] font-bold transition-colors py-3 whitespace-nowrap shrink-0 ${pathname === "/all-products"
                ? "text-[var(--primary-color)]"
                : "text-foreground hover:text-[var(--primary-color)]"
                }`}
            >
              All Products
            </Link>

            <Link
              href="/products"
              className={`text-[15px] font-semibold transition-colors py-3 whitespace-nowrap shrink-0 ${pathname === "/products"
                ? "text-[var(--primary-color)]"
                : "text-foreground/85 hover:text-[var(--primary-color)]"
                }`}
            >
              All Categories
            </Link>

            {visibleCategories.map((cat, index) => {
              const activeSubs = Array.isArray(cat.subCategories)
                ? cat.subCategories.filter((sub: any) => sub && sub.isActive !== false && sub.name)
                : [];
              const hasSubs = activeSubs.length > 0;
              const catTarget = `/category?category=${encodeURIComponent(cat.name)}`;
              const isRightAligned = index >= 2;

              return (
                <div
                  key={cat._id || cat.slug || cat.name}
                  className={`relative group py-3 shrink-0 ${index === 3 ? "hidden lg:block" : index >= 4 ? "hidden xl:block" : ""
                    }`}
                  onMouseEnter={() => {
                    setHoveredCatSlug(cat.slug || cat.name);
                    setExploreOpen(false);
                  }}
                  onMouseLeave={() => setHoveredCatSlug(null)}
                >
                  <Link
                    href={catTarget}
                    className="flex items-center gap-1.5 text-[15px] font-medium text-foreground/90 hover:text-[var(--primary-color)] transition-colors whitespace-nowrap"
                  >
                    {cat.image ? (
                      <img
                        src={resolveMediaUrl(cat.image)}
                        alt={cat.name}
                        loading="lazy"
                        decoding="async"
                        className="size-5 rounded-md object-cover shrink-0 border border-border/60"
                      />
                    ) : (
                      <span className="text-base">{cat.icon || "📦"}</span>
                    )}
                    <span>{cat.name}</span>
                    {hasSubs && (
                      <ChevronDown className="size-3.5 text-muted-foreground group-hover:text-[var(--primary-color)] transition-transform duration-200 group-hover:rotate-180" />
                    )}
                  </Link>

                  {/* Hover Mega Dropdown */}
                  {hasSubs && (
                    <div
                      className={`absolute top-full ${isRightAligned ? "right-0 left-auto" : "left-0 right-auto"
                        } w-[520px] max-w-[calc(100vw-3rem)] pt-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all duration-200 z-50`}
                    >
                      <div className="bg-background/95 dark:bg-card/95 backdrop-blur-xl border border-border rounded-2xl shadow-2xl p-5 overflow-hidden">
                        <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60">
                          <div className="flex items-center gap-2.5">
                            {cat.image ? (
                              <img
                                src={cat.image}
                                alt={cat.name}
                                className="size-10 rounded-xl object-cover shrink-0 border border-border"
                              />
                            ) : (
                              <span className="text-2xl">{cat.icon || "📦"}</span>
                            )}
                            <div>
                              <h4 className="font-bold text-sm text-foreground">{cat.name}</h4>
                              <p className="text-xs text-muted-foreground line-clamp-1">
                                {cat.description || "Browse top categories"}
                              </p>
                            </div>
                          </div>
                          <Link
                            href={catTarget}
                            className="text-xs font-semibold text-[var(--primary-color)] hover:underline shrink-0 flex items-center gap-1"
                          >
                            View All
                            <span>→</span>
                          </Link>
                        </div>

                        <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                          {activeSubs.map((sub: any) => {
                            const subName = typeof sub === "string" ? sub : sub.name;
                            const subCount = sub.productCount || 0;
                            const subIcon = sub.icon || "📁";
                            return (
                              <Link
                                key={sub._id || sub.slug || subName}
                                href={`/category?category=${encodeURIComponent(cat.name)}&subcategory=${encodeURIComponent(subName)}`}
                                className="flex items-center justify-between p-2 rounded-xl hover:bg-muted/70 transition-colors group/item"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {sub.image ? (
                                    <img
                                      src={sub.image}
                                      alt={subName}
                                      className="size-6 rounded-md object-cover shrink-0 border border-border"
                                    />
                                  ) : (
                                    <span className="text-sm shrink-0">{subIcon}</span>
                                  )}
                                  <span className="text-xs font-medium text-foreground group-hover/item:text-[var(--primary-color)] truncate transition-colors">
                                    {subName}
                                  </span>
                                </div>
                                {subCount > 0 && (
                                  <span className="ml-2 text-[10px] font-semibold text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full shrink-0 group-hover/item:bg-[var(--primary-color)]/10 group-hover/item:text-[var(--primary-color)]">
                                    {subCount}
                                  </span>
                                )}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Explore Categories Trigger & Popover */}
            <div className="relative ml-auto py-2 shrink-0" ref={exploreRef}>
              <button
                type="button"
                onClick={() => setExploreOpen((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-bold transition-all cursor-pointer ${exploreOpen
                  ? "bg-[var(--primary-color)] text-white shadow-md shadow-orange-500/25"
                  : "text-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/45 hover:border-[var(--primary-color)]"
                  }`}
                aria-expanded={exploreOpen}
                aria-label="Explore Categories"
              >
                <LayoutGrid className="size-3.5" />
                <span>Explore Categories</span>
                {otherCategories.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${exploreOpen
                      ? "bg-white/25 text-white"
                      : "bg-[var(--primary-color)]/15 text-[var(--primary-color)]"
                      }`}
                  >
                    +{otherCategories.length}
                  </span>
                )}
                <ChevronDown
                  className={`size-3 transition-transform duration-200 ${exploreOpen ? "rotate-180" : ""
                    }`}
                />
              </button>

              {/* Explore Categories Dropdown (shown when Explore Categories is pressed) */}
              {exploreOpen && (
                <div className="absolute top-full right-0 mt-2 w-[620px] max-w-[calc(100vw-2rem)] z-50 animate-in fade-in-0 zoom-in-95 duration-150">
                  <div className="bg-background/95 dark:bg-card/95 backdrop-blur-xl border border-border rounded-2xl shadow-2xl p-5 overflow-hidden flex flex-col max-h-[78vh]">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-3 mb-4 border-b border-border/70 shrink-0">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-xl bg-[var(--primary-color)]/15 text-[var(--primary-color)] flex items-center justify-center font-bold">
                          <LayoutGrid className="size-4" />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground">
                            Explore Categories
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            Browse all {navCategories.length} categories &amp; subcategories
                          </p>
                        </div>
                      </div>

                      <Link
                        href="/category"
                        onClick={() => setExploreOpen(false)}
                        className="text-xs font-semibold text-[var(--primary-color)] hover:underline flex items-center gap-1 shrink-0"
                      >
                        View All Page
                        <span>→</span>
                      </Link>
                    </div>

                    {/* Scrollable Body */}
                    <div className="overflow-y-auto pr-1 space-y-5">
                      {/* Other Categories (the ones not shown in the top bar) */}
                      {otherCategories.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-2.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                              More Categories ({otherCategories.length})
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {otherCategories.map((cat) => {
                              const activeSubs = Array.isArray(cat.subCategories)
                                ? cat.subCategories.filter(
                                  (sub: any) => sub && sub.isActive !== false && sub.name
                                )
                                : [];
                              const catTarget = `/category?category=${encodeURIComponent(
                                cat.name
                              )}`;

                              return (
                                <div
                                  key={cat._id || cat.slug || cat.name}
                                  className="p-3 rounded-xl border border-border bg-card/60 hover:border-[var(--primary-color)]/60 transition-colors"
                                >
                                  <div className="flex items-center justify-between mb-2">
                                    <Link
                                      href={catTarget}
                                      onClick={() => setExploreOpen(false)}
                                      className="flex items-center gap-2 font-semibold text-xs text-foreground hover:text-[var(--primary-color)] transition-colors"
                                    >
                                      {cat.image ? (
                                        <img
                                          src={cat.image}
                                          alt={cat.name}
                                          className="size-6 rounded-md object-cover shrink-0 border border-border"
                                        />
                                      ) : (
                                        <span className="text-base">{cat.icon || "📦"}</span>
                                      )}
                                      <span className="truncate">{cat.name}</span>
                                    </Link>
                                    <Link
                                      href={catTarget}
                                      onClick={() => setExploreOpen(false)}
                                      className="text-[10px] text-[var(--primary-color)] hover:underline font-medium shrink-0"
                                    >
                                      All →
                                    </Link>
                                  </div>

                                  {activeSubs.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                      {activeSubs.slice(0, 6).map((sub: any) => {
                                        const subName =
                                          typeof sub === "string" ? sub : sub.name;
                                        return (
                                          <Link
                                            key={sub._id || sub.slug || subName}
                                            href={`/category?category=${encodeURIComponent(
                                              cat.name
                                            )}&subcategory=${encodeURIComponent(subName)}`}
                                            onClick={() => setExploreOpen(false)}
                                            className="text-[10px] px-2 py-0.5 rounded-md bg-muted/80 hover:bg-[var(--primary-color)] hover:text-white text-muted-foreground transition-colors truncate max-w-[130px]"
                                          >
                                            {subName}
                                          </Link>
                                        );
                                      })}
                                      {activeSubs.length > 6 && (
                                        <Link
                                          href={catTarget}
                                          onClick={() => setExploreOpen(false)}
                                          className="text-[10px] px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground font-semibold hover:text-foreground"
                                        >
                                          +{activeSubs.length - 6} more
                                        </Link>
                                      )}
                                    </div>
                                  ) : (
                                    <p className="text-[10px] text-muted-foreground">
                                      No subcategories
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* All Categories Quick Directory */}
                      <div>
                        <div className="flex items-center justify-between mb-2.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            All Categories Directory
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {navCategories.map((cat) => (
                            <Link
                              key={cat._id || cat.slug || cat.name}
                              href={`/category?category=${encodeURIComponent(cat.name)}`}
                              onClick={() => setExploreOpen(false)}
                              className="flex items-center gap-2 p-2 rounded-xl bg-muted/50 hover:bg-muted hover:border-[var(--primary-color)]/30 border border-transparent transition-all group/item"
                            >
                              {cat.image ? (
                                <img
                                  src={cat.image}
                                  alt={cat.name}
                                  className="size-7 rounded-lg object-cover shrink-0 border border-border"
                                />
                              ) : (
                                <span className="text-base shrink-0">{cat.icon || "📦"}</span>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-foreground group-hover/item:text-[var(--primary-color)] truncate transition-colors">
                                  {cat.name}
                                </p>
                                {cat.subCategories?.length > 0 && (
                                  <p className="text-[10px] text-muted-foreground">
                                    {cat.subCategories.length} subcategories
                                  </p>
                                )}
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </nav>
        </div>
      </div>

    </header>
  );
}


