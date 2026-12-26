import { useState, useEffect } from "react";
import { bannersApi, productsApi, homePageApi } from "@/services/api";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { MobileHomeView } from "../components/MobileHomeView";
import { HomePageSectionRenderer } from "../components/HomePageSectionRenderer";
import { BrandLoader } from "../components/BrandLoader";

interface HeroSlide {
  id: string;
  bannerId?: string;
  image: string;
  mobileImage?: string;
  title: string;
  description: string;
  buttonText: string;
  buttonLink: string;
  textPosition: string;
}

function mapApiProduct(p: Record<string, unknown>) {
  const cat = p.category as Record<string, unknown> | undefined;
  const images = (p.images as string[] | undefined) || [];
  const variants = (p.variants as Array<Record<string, unknown>> | undefined) || [];
  const firstVariant = variants[0] || {};

  const sellingPrice = Number(firstVariant.sellingPrice ?? p.offerPrice ?? p.price ?? 0);
  const rawOrig = Number(firstVariant.compareAtPrice ?? p.originalPrice ?? (p.offerPrice != null && Number(p.price) > Number(p.offerPrice) ? p.price : 0));
  const originalPrice = rawOrig > sellingPrice ? rawOrig : undefined;

  return {
    id: (p._id as string) ?? "",
    name: (p.title as string) ?? (p.name as string) ?? "",
    category: (cat?.name as string) ?? "",
    price: sellingPrice,
    originalPrice,
    image: images[0] || (Array.isArray(firstVariant.images) ? (firstVariant.images[0] as string) : "") || (firstVariant.image as string) || "",
    badge: originalPrice != null ? "Sale" : undefined,
    rating: typeof p.rating === "number" ? p.rating : 0,
    reviews: typeof p.numReviews === "number" ? p.numReviews : (Array.isArray(p.reviews) ? p.reviews.length : 0),
    inStock: ((firstVariant.currentStock as number) ?? (p.stock as number) ?? 1) > 0,
  };
}

export function HomePage() {
  const [isMobile, setIsMobile] = useState(false);
  const [sections, setSections] = useState<any[]>([]);
  const [sectionsLoading, setSectionsLoading] = useState(true);
  const [apiBanners, setApiBanners] = useState<Array<{ _id?: string; image?: string; mobileImage?: string; title?: string; subtitle?: string; link?: string; linkText?: string; type?: string; position?: string; targetPage?: string; targetCategory?: any; targetCategoryName?: string; isActive?: boolean }>>([]);
  const [apiFeatured, setApiFeatured] = useState<Array<{ id: string; name: string; category: string; price: number; originalPrice?: number; image: string; badge?: string; rating: number; reviews: number; inStock?: boolean }>>([]);
  const [activePopupBanner, setActivePopupBanner] = useState<any>(null);
  const [activeFloatBanner, setActiveFloatBanner] = useState<any>(null);
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>([]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Progressive independent fetching: render Hero/Banners, Sections, and Featured as each arrives (never block on slowest call)
  useEffect(() => {
    let mounted = true;

    bannersApi
      .list()
      .then((banners) => {
        if (mounted && Array.isArray(banners)) {
          setApiBanners(banners);
        }
      })
      .catch(() => {});

    homePageApi
      .getHomePage()
      .then((homeData) => {
        if (!mounted) return;
        if (homeData && Array.isArray(homeData.sections)) {
          setSections(
            homeData.sections.filter(
              (s: any) => !["top_bar_offers", "rewards", "newsletter"].includes(s.sectionKey)
            )
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setSectionsLoading(false);
      });

    productsApi
      .featured(12)
      .then((featured) => {
        if (mounted && Array.isArray(featured)) {
          setApiFeatured(featured.map(mapApiProduct));
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const isHomepageBanner = (b: any) => {
    if (b.targetPage) {
      return b.targetPage === "homepage" || b.targetPage === "all";
    }
    const pos = String(b.position || b.placement || "").toLowerCase();
    return !pos || pos === "homepage hero" || pos.startsWith("homepage") || pos.includes("bottom corner");
  };

  const cardBanners = apiBanners.filter((b) => {
    if (b.type === "popup" || !isHomepageBanner(b)) return false;
    // If a banner ONLY has mobileImage (no desktop image), display it on mobile screens only
    if (!b.image && b.mobileImage && !isMobile) return false;
    return Boolean(b.image || b.mobileImage);
  });

  const popupBanners = apiBanners.filter(
    (b) =>
      b.type === "popup" &&
      b.isActive !== false &&
      isHomepageBanner(b) &&
      (isMobile ? Boolean(b.mobileImage || b.image) : Boolean(b.image))
  );

  // Trigger popups based on their configured placement / trigger conditions
  useEffect(() => {
    if (popupBanners.length === 0) return;

    // 1. Immediate / On Load Trigger
    const onLoadBanner = popupBanners.find(
      (b: any) =>
        !dismissedPopupIds.includes(b._id || b.title) &&
        (b.position?.includes("Immediate") ||
          b.position?.includes("On Load") ||
          b.placement?.includes("Immediate") ||
          b.placement?.includes("On Load"))
    );
    if (onLoadBanner && !activePopupBanner) {
      const timer = setTimeout(() => {
        setActivePopupBanner(onLoadBanner);
      }, 2500);
      return () => clearTimeout(timer);
    }

    // 2. Floating Bottom Corner Trigger
    const floatBanner = popupBanners.find(
      (b: any) =>
        !dismissedPopupIds.includes(b._id || b.title) &&
        (b.position?.includes("Bottom Corner") ||
          b.placement?.includes("Bottom Corner"))
    );
    if (floatBanner && !activeFloatBanner) {
      setActiveFloatBanner(floatBanner);
    }
  }, [popupBanners, dismissedPopupIds, activePopupBanner, activeFloatBanner]);

  // Scroll triggers: Mid Page (40%) and Bottom Page (80%) optimized with requestAnimationFrame
  useEffect(() => {
    if (popupBanners.length === 0) return;

    let rafId: number | null = null;

    const handleScroll = () => {
      if (rafId) return;

      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const scrollPosition = window.scrollY + window.innerHeight;
        const totalHeight = document.documentElement.scrollHeight;
        if (totalHeight <= 0) return;

        const scrollPercent = scrollPosition / totalHeight;

        if (scrollPercent >= 0.75) {
          const bottomBanner = popupBanners.find(
            (b: any) =>
              !dismissedPopupIds.includes(b._id || b.title) &&
              (b.position?.includes("80%") ||
                b.position?.includes("Bottom Page") ||
                b.placement?.includes("80%") ||
                b.placement?.includes("Bottom Page"))
          );
          if (bottomBanner && !activePopupBanner) {
            setActivePopupBanner(bottomBanner);
            return;
          }
        }

        if (scrollPercent >= 0.4) {
          const midBanner = popupBanners.find(
            (b: any) =>
              !dismissedPopupIds.includes(b._id || b.title) &&
              (!b.position ||
                b.position === "Homepage Hero" ||
                b.position?.includes("40%") ||
                b.position?.includes("Mid Page") ||
                b.placement?.includes("40%") ||
                b.placement?.includes("Mid Page"))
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
  }, [popupBanners, dismissedPopupIds, activePopupBanner]);

  const handleDismissPopup = (banner: any) => {
    const id = banner?._id || banner?.title || "default";
    setDismissedPopupIds((prev) => [...prev, id]);
    setActivePopupBanner(null);
  };

  const handleDismissFloat = (banner: any) => {
    const id = banner?._id || banner?.title || "default";
    setDismissedPopupIds((prev) => [...prev, id]);
    setActiveFloatBanner(null);
  };

  const getPopupImg = (url?: string) => {
    const resolved = resolveMediaUrl(url);
    return resolved || "/placeholder-image.jpg";
  };

  const heroSlides: HeroSlide[] = cardBanners.map((b, i) => ({
    id: b._id || String(i),
    bannerId: b._id,
    image: b.image || b.mobileImage || "",
    mobileImage: b.mobileImage || "",
    title: b.title || "",
    description: b.subtitle || "",
    buttonText: b.linkText || "",
    buttonLink: b.link || "",
    textPosition: "center" as const,
  }));

  const featuredProducts = apiFeatured;

  return (
    <div className="min-h-screen relative bg-background dark:bg-transparent w-full">
      {/* Background blur accents - hardware accelerated to prevent scroll repaints */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 transform-gpu contain-strict">
        <div className="absolute -left-16 top-10 h-72 w-72 rounded-full bg-gradient-to-br from-stone-300/80 via-orange-200/60 to-transparent blur-3xl dark:opacity-10 will-change-transform" />
        <div className="absolute right-0 top-1/4 h-80 w-80 rounded-full bg-gradient-to-br from-orange-300/50 via-amber-200/30 to-transparent blur-3xl dark:opacity-10 will-change-transform" />
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-gradient-to-br from-stone-200/75 via-orange-100/60 to-transparent blur-3xl dark:opacity-10 will-change-transform" />
      </div>

      {/* Dynamic Content rendered via CMS Section Renderer across all devices */}
      <div className="relative z-10 w-full">
        {sectionsLoading && sections.length === 0 ? (
          <BrandLoader message="Loading your kind of find..." />
        ) : (
          <HomePageSectionRenderer
            sections={sections}
            heroSlides={heroSlides}
            featuredProducts={featuredProducts}
          />
        )}
      </div>

      {/* Dedicated Popup Modal for manual trigger/placement */}
      {activePopupBanner && (() => {
        const popupImgSrc = getPopupImg(
          isMobile && activePopupBanner.mobileImage
            ? activePopupBanner.mobileImage
            : activePopupBanner.image || activePopupBanner.mobileImage
        );
        const popupCta = (activePopupBanner.linkText || activePopupBanner.ctaText || "").trim();
        const hasPopupText = Boolean(
          (activePopupBanner.title || "").trim() ||
            (activePopupBanner.subtitle || "").trim() ||
            popupCta
        );
        const handlePopupClick = () => {
          if (activePopupBanner._id) {
            bannersApi.click(activePopupBanner._id).catch(() => {});
          }
          handleDismissPopup(activePopupBanner);
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3.5 sm:p-6 animate-in fade-in duration-300">
            <div className="relative bg-white dark:bg-stone-900 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden max-w-lg w-full max-h-[90vh] flex flex-col border border-orange-200 dark:border-stone-800 transition-all">
              {/* Close Button */}
              <button
                onClick={() => handleDismissPopup(activePopupBanner)}
                className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center font-bold text-lg shadow-md transition-all cursor-pointer"
                aria-label="Close popup"
              >
                ×
              </button>

              {hasPopupText ? (
                <>
                  {/* Popup Image */}
                  <div className="relative h-44 xs:h-52 sm:h-64 w-full bg-stone-100 dark:bg-stone-800 shrink-0">
                    <img
                      src={popupImgSrc}
                      alt={activePopupBanner.title || "Special Offer"}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = "/placeholder-image.jpg";
                      }}
                    />
                    <span className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 bg-orange-600 text-white text-[10px] sm:text-[11px] font-extrabold px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full uppercase tracking-wider shadow">
                      {activePopupBanner.badge || "Special Offer"}
                    </span>
                  </div>

                  {/* Content Area */}
                  <div className="p-4 sm:p-6 text-center overflow-y-auto">
                    {activePopupBanner.title && (
                      <h3 className="text-base sm:text-xl font-bold text-stone-900 dark:text-white mb-1.5 sm:mb-2 leading-tight">
                        {activePopupBanner.title}
                      </h3>
                    )}
                    {activePopupBanner.subtitle && (
                      <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mb-4 sm:mb-5 line-clamp-3">
                        {activePopupBanner.subtitle}
                      </p>
                    )}
                    {popupCta && (
                      <a
                        href={activePopupBanner.link || "/category"}
                        onClick={handlePopupClick}
                        className="inline-block w-full py-2.5 sm:py-3 px-4 sm:px-5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-lg shadow-orange-500/25 transition-all transform hover:-translate-y-0.5 text-xs sm:text-base cursor-pointer"
                      >
                        {popupCta}
                      </a>
                    )}
                  </div>
                </>
              ) : (
                /* Pure Image-Only Popup */
                <div className="relative w-full bg-stone-100 dark:bg-stone-900">
                  {activePopupBanner.link ? (
                    <a href={activePopupBanner.link} onClick={handlePopupClick} className="block w-full">
                      <img
                        src={popupImgSrc}
                        alt="Promotional offer"
                        className="block w-full h-auto max-h-[82vh] object-contain"
                        onError={(e) => {
                          e.currentTarget.src = "/placeholder-image.jpg";
                        }}
                      />
                    </a>
                  ) : (
                    <img
                      src={popupImgSrc}
                      alt="Promotional offer"
                      className="block w-full h-auto max-h-[82vh] object-contain"
                      onError={(e) => {
                        e.currentTarget.src = "/placeholder-image.jpg";
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Floating Bottom-Right Corner Ad Widget */}
      {activeFloatBanner && !activePopupBanner && (
        <div className="fixed bottom-20 right-3 sm:bottom-6 sm:right-6 z-40 max-w-[calc(100vw-1.5rem)] sm:max-w-xs w-full bg-white dark:bg-stone-900 border border-orange-200 dark:border-stone-800 rounded-2xl shadow-2xl overflow-hidden p-2.5 sm:p-3 animate-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0">
              <img
                src={getPopupImg((isMobile && activeFloatBanner.mobileImage) ? activeFloatBanner.mobileImage : (activeFloatBanner.image || activeFloatBanner.mobileImage))}
                alt={activeFloatBanner.title || "Offer"}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold text-stone-900 dark:text-white truncate">
                {activeFloatBanner.title || "Exclusive Offer"}
              </h4>
              <p className="text-[10px] sm:text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                {activeFloatBanner.subtitle || "Check out new discounts"}
              </p>
              <a
                href={activeFloatBanner.link || "/category"}
                onClick={() => handleDismissFloat(activeFloatBanner)}
                className="inline-block text-[10px] sm:text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline mt-1"
              >
                {activeFloatBanner.linkText || "View Deal →"}
              </a>
            </div>
            <button
              onClick={() => handleDismissFloat(activeFloatBanner)}
              className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 text-sm font-bold p-1 self-start cursor-pointer"
              title="Close"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
