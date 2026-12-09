import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, ShoppingCart, User, Heart, Package, LogOut, ChevronDown, Sun, Moon, X, Gift, LayoutGrid, MapPin } from "lucide-react";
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
import { categoriesApi, homePageApi, settingsApi } from "@/services/api";

const logoImage = "/logo.png";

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
  const exploreRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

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

  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const [deliveryLocations, setDeliveryLocations] = useState<string[]>([]);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const locationContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showLocationModal) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (
        locationContainerRef.current &&
        !locationContainerRef.current.contains(event.target as Node)
      ) {
        setShowLocationModal(false);
      }
    };

    const handleWindowScroll = () => {
      setShowLocationModal(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowLocationModal(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    window.addEventListener("scroll", handleWindowScroll, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      window.removeEventListener("scroll", handleWindowScroll);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showLocationModal]);

  useEffect(() => {
    // Fetch admin-configured delivery locations from Settings
    settingsApi
      .get()
      .then((data: any) => {
        if (Array.isArray(data?.deliveryLocations) && data.deliveryLocations.length > 0) {
          setDeliveryLocations(data.deliveryLocations);
          if (typeof window !== "undefined") {
            const saved = localStorage.getItem("delivery_location");
            if (!saved || !data.deliveryLocations.includes(saved)) {
              setSelectedLocation(data.deliveryLocations[0]);
              localStorage.setItem("delivery_location", data.deliveryLocations[0]);
            } else {
              setSelectedLocation(saved);
            }
          }
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("delivery_location");
      if (saved) setSelectedLocation(saved);
      const handleLoc = () => {
        const val = localStorage.getItem("delivery_location");
        if (val) setSelectedLocation(val);
      };
      window.addEventListener("storage", handleLoc);
      window.addEventListener("location_changed", handleLoc);
      return () => {
        window.removeEventListener("storage", handleLoc);
        window.removeEventListener("location_changed", handleLoc);
      };
    }
  }, []);

  const handleSelectLocation = (loc: string) => {
    setSelectedLocation(loc);
    if (typeof window !== "undefined") {
      localStorage.setItem("delivery_location", loc);
      window.dispatchEvent(new Event("location_changed"));
    }
    setShowLocationModal(false);
  };

  // Dynamic promotional messages from CMS
  const [currentPromoIndex, setCurrentPromoIndex] = useState(0);
  const [topBarOffers, setTopBarOffers] = useState<string[]>([
    "✨ Free shipping on orders over AED 500",
    "🎉 20% OFF on your first order - Use code: WELCOME20",
    "🔥 Flash Sale! Up to 50% OFF on selected items",
    "💎 New Arrivals - Shop the latest trends now",
    "🎁 Earn reward points with every purchase",
  ]);
  const [supportText, setSupportText] = useState("24/7 Customer Support 🎧");
  const [isTopBarActive, setIsTopBarActive] = useState(true);
  const [rotationSpeed, setRotationSpeed] = useState(4000);

  useEffect(() => {
    homePageApi.getTopBarOffers()
      .then((res) => {
        if (res && res.success) {
          if (Array.isArray(res.messages) && res.messages.length > 0) {
            setTopBarOffers(res.messages);
          }
          if (res.supportText) setSupportText(res.supportText);
          if (res.isActive !== undefined) setIsTopBarActive(res.isActive);
          if (res.intervalSeconds) setRotationSpeed(res.intervalSeconds * 1000);
        }
      })
      .catch(() => {});
  }, []);

  // Rotate promotional messages
  useEffect(() => {
    if (topBarOffers.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentPromoIndex((prev) => (prev + 1) % topBarOffers.length);
    }, rotationSpeed);

    return () => clearInterval(interval);
  }, [topBarOffers, rotationSpeed]);

  const cartItemsCount = items.length;
  const isCheckoutPage = pathname?.startsWith("/checkout") ?? false;

  return (
    <header ref={headerRef} className="sticky top-0 z-50 w-full border-b glass-navbar shadow-lg">
      {/* Top Bar (hidden on mobile checkout to keep checkout header compact) */}
      {isTopBarActive && (
        <div
          className={`bg-gradient-to-r from-[var(--primary-color)] via-orange-500 to-orange-600 text-white overflow-hidden ${
            isCheckoutPage ? "hidden md:block" : ""
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-8 sm:h-9 md:h-10 text-xs sm:text-sm font-medium">

              <div className="flex-1 overflow-hidden pr-2">
                <p
                  key={currentPromoIndex}
                  className="animate-[slideIn_0.5s_ease-in-out] truncate text-[11px] sm:text-xs md:text-sm"
                >
                  {topBarOffers[currentPromoIndex] || topBarOffers[0]}
                </p>
              </div>

              <p className="shrink-0 text-white/90 text-[11px] sm:text-xs md:text-sm">
                {supportText}
              </p>

            </div>
          </div>
        </div>
      )}

      {/* Main Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 md:h-20 gap-2 sm:gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 flex-shrink-0">
            <img
              src={logoImage}
              alt="NAASHYOL"
              className="h-7 xs:h-8 sm:h-10 md:h-12 w-auto object-contain dark:brightness-0 dark:invert"
            />
          </Link>

          {/* Deliver To Location Selector - Desktop & Mobile */}
          <div className="relative flex-shrink-0" ref={locationContainerRef}>
            <button
              type="button"
              onClick={() => setShowLocationModal(!showLocationModal)}
              className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl hover:bg-muted/70 text-left transition-colors border border-border/40 hover:border-border cursor-pointer group"
              title="Choose delivery location"
            >
              <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-[var(--primary-color)]/10 text-[var(--primary-color)] flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                <MapPin className="size-3.5 sm:size-4" />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-[9px] sm:text-[10px] text-muted-foreground font-medium uppercase tracking-wider hidden xs:inline">Deliver to</span>
                <span className="text-[11px] sm:text-xs font-bold text-foreground truncate max-w-[80px] xs:max-w-[100px] sm:max-w-[120px] flex items-center gap-0.5">
                  {selectedLocation || "Select Location"}
                  <ChevronDown className={`size-3 text-muted-foreground transition-transform duration-200 ${showLocationModal ? "rotate-180 text-[var(--primary-color)]" : ""}`} />
                </span>
              </div>
            </button>

            {/* Dropdown Menu directly under Deliver To button */}
            {showLocationModal && (
              <div className="absolute top-full left-0 mt-2 w-72 sm:w-88 max-w-[calc(100vw-2rem)] bg-card border border-border rounded-2xl shadow-2xl z-[150] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between p-3 sm:p-3.5 border-b border-border bg-muted/40">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-md bg-[var(--primary-color)]/15 text-[var(--primary-color)]">
                      <MapPin className="size-3.5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Select Delivery Location</h4>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLocationModal(false)}
                    className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    aria-label="Close location dropdown"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="p-2 max-h-60 overflow-y-auto space-y-1 custom-scrollbar">
                  {deliveryLocations.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      No delivery locations configured in settings
                    </div>
                  ) : (
                    deliveryLocations.map((loc) => {
                      const isSelected = selectedLocation === loc;
                      return (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => handleSelectLocation(loc)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                            isSelected
                              ? "bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-white shadow-sm font-bold"
                              : "bg-muted/40 hover:bg-muted text-foreground"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <MapPin className={`size-3.5 shrink-0 ${isSelected ? "text-white" : "text-[var(--primary-color)]"}`} />
                            <span className="truncate">{loc}</span>
                          </div>
                          {isSelected && (
                            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full shrink-0">Active</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Search Bar - Desktop */}
          <div className="flex-1 max-w-2xl hidden md:block">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
              <Input
                type="search"
                placeholder="Search products, brands, and categories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 pr-4 h-12 bg-muted/50 border-border text-foreground placeholder:text-muted-foreground"
              />
            </form>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            {/* Theme Toggle - Visible on BOTH Desktop and Mobile */}
            <div className="flex items-center">
              <ThemeToggle />
            </div>

            {/* Wishlist - Hidden on mobile */}
            <Button
              variant="ghost"
              size="icon"
              className="relative hover:bg-muted text-foreground hidden md:flex"
              asChild
            >
              <Link href="/wishlist">
                <Heart className="size-5 text-muted-foreground hover:text-foreground" />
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
              className="relative hover:bg-muted text-foreground hidden md:flex"
              onClick={openDrawer}
            >
              <ShoppingCart className="size-5 text-muted-foreground hover:text-foreground transition-colors" />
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
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground font-medium" asChild>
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
                      className="flex items-center gap-2"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <img
                        src={logoImage}
                        alt="NAASHYOL"
                        className="h-10 w-auto object-contain dark:brightness-0 dark:invert"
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
                        All Products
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
                                  <span>{cat.icon || "📦"}</span>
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
                                          <span className="text-sm shrink-0">{subIcon}</span>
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

        {/* Mobile Search Bar - Below logo on mobile only (hidden on checkout for focused UX) */}
        {!isCheckoutPage && (
          <div className="md:hidden pb-3 pt-1">
            <form onSubmit={handleSearchSubmit} className="relative mb-2">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
              <Input
                type="search"
                placeholder="Search products, brands..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 pr-4 h-10 bg-muted/50 border-border text-foreground placeholder:text-muted-foreground rounded-full touch-manipulation text-xs"
                style={{
                  WebkitUserSelect: 'text',
                  userSelect: 'text',
                  touchAction: 'manipulation',
                }}
                autoComplete="off"
              />
            </form>
          </div>
        )}
      </div>

      {/* Categories Navigation */}
      <div className="border-t border-border bg-background/95 backdrop-blur hidden md:block relative z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex items-center gap-3 lg:gap-5 xl:gap-6 h-12 overflow-visible">
            <Link
              href="/products"
              className="text-sm font-semibold text-foreground hover:text-[var(--primary-color)] transition-colors py-3 whitespace-nowrap shrink-0"
            >
              All Products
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
                  className={`relative group py-3 shrink-0 ${
                    index === 3 ? "hidden lg:block" : index >= 4 ? "hidden xl:block" : ""
                  }`}
                  onMouseEnter={() => {
                    setHoveredCatSlug(cat.slug || cat.name);
                    setExploreOpen(false);
                  }}
                  onMouseLeave={() => setHoveredCatSlug(null)}
                >
                  <Link
                    href={catTarget}
                    className="flex items-center gap-1.5 text-sm font-medium text-foreground/85 hover:text-[var(--primary-color)] transition-colors whitespace-nowrap"
                  >
                    <span className="text-base">{cat.icon || "📦"}</span>
                    <span>{cat.name}</span>
                    {hasSubs && (
                      <ChevronDown className="size-3.5 text-muted-foreground group-hover:text-[var(--primary-color)] transition-transform duration-200 group-hover:rotate-180" />
                    )}
                  </Link>

                  {/* Hover Mega Dropdown */}
                  {hasSubs && (
                    <div
                      className={`absolute top-full ${
                        isRightAligned ? "right-0 left-auto" : "left-0 right-auto"
                      } w-[520px] max-w-[calc(100vw-3rem)] pt-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all duration-200 z-50`}
                    >
                      <div className="bg-background/95 dark:bg-card/95 backdrop-blur-xl border border-border rounded-2xl shadow-2xl p-5 overflow-hidden">
                        <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60">
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl">{cat.icon || "📦"}</span>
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
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                  exploreOpen
                    ? "bg-[var(--primary-color)] text-white shadow-md shadow-orange-500/25"
                    : "text-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/40 hover:border-[var(--primary-color)]"
                }`}
                aria-expanded={exploreOpen}
                aria-label="Explore Categories"
              >
                <LayoutGrid className="size-3.5" />
                <span>Explore Categories</span>
                {otherCategories.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                      exploreOpen
                        ? "bg-white/25 text-white"
                        : "bg-[var(--primary-color)]/15 text-[var(--primary-color)]"
                    }`}
                  >
                    +{otherCategories.length}
                  </span>
                )}
                <ChevronDown
                  className={`size-3 transition-transform duration-200 ${
                    exploreOpen ? "rotate-180" : ""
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
                                      <span className="text-base">{cat.icon || "📦"}</span>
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
                              <span className="text-base shrink-0">{cat.icon || "📦"}</span>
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


