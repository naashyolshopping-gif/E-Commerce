"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Star,
  Heart,
  Share2,
  Zap,
  ArrowRight,
  Truck,
  RotateCcw,
  Shield,
  Headphones,
  ShoppingBag,
  Sparkles,
  CreditCard,
  Award,
  Lock,
  Clock,
  Gift,
  Percent,
  HeartHandshake,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { resolveCategoryImage, getCategoryFallbackImage } from "@/utils/categoryImages";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { StarRating, formatRating } from "./StarRating";
import { HeroCarousel } from "./HeroCarousel";
import { AdBanner, Ad } from "./AdBanner";
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import { useCart } from "../contexts/CartContext";
import { shareProduct } from "@/services/share";
import { useWishlist } from "../contexts/WishlistContext";
import { toast } from "sonner";

// Icon mapping helper for service features
const ICON_MAP: Record<string, React.ElementType> = {
  Truck: Truck,
  RotateCcw: RotateCcw,
  Shield: Shield,
  Headphones: Headphones,
  ShoppingBag: ShoppingBag,
  Sparkles: Sparkles,
  CreditCard: CreditCard,
  Zap: Zap,
  Award: Award,
  Lock: Lock,
  Clock: Clock,
  Gift: Gift,
  Percent: Percent,
  HeartHandshake: HeartHandshake,
};

// Subtle lightweight scroll reveal wrapper
function ScrollSection({
  children,
  id,
  className = "",
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = React.useState(true);

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "80px 0px", threshold: 0.02 }
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      id={id}
      className={`scroll-mt-20 md:scroll-mt-24 w-full transition-all duration-500 ease-out ${
        isVisible ? "opacity-100 translate-y-0" : "opacity-90 translate-y-2"
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface HomePageSectionRendererProps {
  sections: any[];
  heroSlides?: any[];
  featuredProducts?: any[];
}

export function HomePageSectionRenderer({
  sections = [],
  heroSlides = [],
  featuredProducts = [],
}: HomePageSectionRendererProps) {
  if (!Array.isArray(sections) || sections.length === 0) {
    return null;
  }

  return (
    <>
      {sections.map((section, index) => {
        if (section.isActive === false) return null;
        if (section.sectionKey === "top_bar_offers" || section.sectionKey === "rewards" || section.sectionKey === "newsletter") return null;
        const sectionId = section.sectionKey || section._id || `section-${index}`;

        try {
          switch (section.sectionType) {
            case "hero_banner":
              return (
                <section
                  key={section._id || section.sectionKey || index}
                  id={sectionId}
                  className="relative overflow-hidden w-full scroll-mt-20 md:scroll-mt-24"
                >
                  <HeroCarousel slides={heroSlides} autoPlayInterval={5000} />
                </section>
              );

            case "service_features":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <ServiceFeaturesSection section={section} />
                </ScrollSection>
              );

            case "promo_carousel":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <PromoCarouselSection section={section} />
                </ScrollSection>
              );

            case "quick_categories":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <QuickCategoriesSection section={section} />
                </ScrollSection>
              );

            case "loved_ones":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <LovedOnesSection section={section} />
                </ScrollSection>
              );

            case "promotional_cards":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <PromotionalCardsSection section={section} />
                </ScrollSection>
              );

            case "three_card_showcase":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <ThreeCardShowcaseSection section={section} />
                </ScrollSection>
              );

            case "clearance_offers":
            case "top_offer":
            case "top_offers":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <ClearanceOffersSection section={section} />
                </ScrollSection>
              );

            case "shop_by_category":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <ShopByCategorySection section={section} />
                </ScrollSection>
              );

            case "special_offers":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <SpecialOffersSection section={section} />
                </ScrollSection>
              );

            case "category_products":
            case "product_grid":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <CategoryProductsSection section={section} />
                </ScrollSection>
              );

            case "featured_products":
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <FeaturedProductsSection
                    section={section}
                    featuredProducts={featuredProducts}
                  />
                </ScrollSection>
              );

            case "top_bar_config":
            case "rewards":
            case "newsletter":
              return null;

            case "custom":
            default:
              return (
                <ScrollSection key={section._id || section.sectionKey || index} id={sectionId}>
                  <CustomSection section={section} />
                </ScrollSection>
              );
          }
        } catch (err) {
          console.error(`Error rendering section ${section?.sectionKey}:`, err);
          return null;
        }
      })}
    </>
  );
}

// ── 1. SERVICE FEATURES SECTION ──
function ServiceFeaturesSection({ section }: { section: any }) {
  const items = Array.isArray(section.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;
  const sectionTitle = section.heading || section.title || section.name;

  return (
    <section className="py-6 sm:py-8 md:py-12 relative w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {sectionTitle && (
          <div className="mb-4 sm:mb-6 text-center md:text-left">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
              {sectionTitle}
            </h2>
            {section.subtitle && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">{section.subtitle}</p>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {items.map((feature: any, index: number) => {
            const IconComp = ICON_MAP[feature.icon] || Truck;
            const hasPngImage = Boolean(feature.image && typeof feature.image === "string" && feature.image.trim());
            const CardBody = (
              <div
                className="glass-card p-2.5 sm:p-4 rounded-xl flex items-center gap-2 sm:gap-3 hover:scale-[1.02] sm:hover:scale-105 transition-transform h-full"
              >
                <div className="p-2 sm:p-2.5 md:p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-lg text-white shadow-md shrink-0 flex items-center justify-center size-9 sm:size-11 md:size-12">
                  {hasPngImage ? (
                    <img
                      src={feature.image}
                      alt={feature.title || feature.name || "Feature Icon"}
                      className="size-5 sm:size-6 object-contain"
                    />
                  ) : (
                    <IconComp className="size-4 sm:size-5 text-white" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-xs sm:text-sm text-foreground truncate">
                    {feature.title || feature.name}
                  </h3>
                  <p className="text-[10px] sm:text-xs text-muted-foreground line-clamp-1">
                    {feature.description || feature.subtitle}
                  </p>
                </div>
              </div>
            );

            return feature.link ? (
              <Link key={feature._id || index} href={feature.link} className="block h-full">
                {CardBody}
              </Link>
            ) : (
              <div key={feature._id || index} className="h-full">
                {CardBody}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── 2. PROMO CAROUSEL / FLASH DEALS ──
function PromoCarouselSection({ section }: { section: any }) {
  const [activeMobileIndex, setActiveMobileIndex] = React.useState(0);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const items = Array.isArray(section?.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;

  const handleScroll = () => {
    if (scrollRef.current) {
      const scrollLeft = scrollRef.current.scrollLeft;
      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 300;
      const index = Math.round(scrollLeft / cardWidth);
      setActiveMobileIndex(Math.min(Math.max(0, index), items.length - 1));
    }
  };

  const settings = {
    dots: false,
    infinite: items.length > 3,
    speed: 800,
    slidesToShow: Math.min(3, items.length),
    slidesToScroll: 1,
    autoplay: true,
    autoplaySpeed: 4000,
    cssEase: "ease-in-out",
    pauseOnHover: true,
    arrows: false,
    rtl: false,
    responsive: [
      {
        breakpoint: 1024,
        settings: {
          slidesToShow: Math.min(2, items.length),
          slidesToScroll: 1,
        },
      },
      {
        breakpoint: 768,
        settings: {
          slidesToShow: 1,
          slidesToScroll: 1,
        },
      },
    ],
  };

  const renderCardContent = (card: any) => {
    const cardImg = card.image || card.imageUrl || card.img || card.bannerImage;

    return (
      <Card
        className={`relative overflow-hidden group hover:shadow-xl transition-all duration-300 hover:scale-[1.01] sm:hover:scale-[1.02] ${
          !cardImg
            ? `bg-gradient-to-br ${card.gradient || "from-orange-500 to-amber-500"}`
            : "bg-muted"
        } border-0 shadow-lg h-full rounded-2xl sm:rounded-3xl flex flex-col justify-between`}
      >
        {cardImg && (
          <div className="absolute inset-0 z-0">
            <ImageWithFallback
              src={cardImg}
              alt={card.title || card.name || "Promo"}
              className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
            />
            {/* Rich gradient overlay for strong text and button legibility */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
          </div>
        )}

        <div className="relative z-10 p-4 sm:p-6 lg:p-8 flex flex-col justify-between min-h-[190px] xs:min-h-[210px] sm:min-h-[260px] lg:min-h-[280px] h-full flex-1">
          <div className="space-y-1.5 sm:space-y-2.5 lg:space-y-3">
            {card.badge && (
              <Badge
                className={`w-fit bg-background ${
                  card.badgeColor || "text-orange-600"
                } hover:bg-background border-0 font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 text-[11px] sm:text-xs shadow-sm`}
              >
                {card.emoji} {card.badge}
              </Badge>
            )}
            <h3 className="text-lg xs:text-xl sm:text-2xl lg:text-3xl font-bold text-white drop-shadow-md leading-tight line-clamp-1 sm:line-clamp-2">
              {card.title || card.name}
            </h3>
            {(card.description || card.subtitle) && (
              <p className="text-xs sm:text-sm lg:text-base text-white/90 drop-shadow-sm leading-relaxed line-clamp-2">
                {card.description || card.subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 sm:gap-4 mt-3 sm:mt-4 pt-2.5 sm:pt-4 border-t border-white/20">
            <Button
              size="sm"
              className="bg-background text-foreground hover:bg-muted shadow-md font-semibold px-4 sm:px-5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm flex-shrink-0"
              asChild
            >
              <Link href={card.buttonLink || card.link || "/category"}>
                {card.buttonText || "Shop Now"}
              </Link>
            </Button>
            {(card.offer || card.discount || card.price) && (
              <div className="text-white font-bold text-sm sm:text-lg lg:text-xl whitespace-nowrap flex-shrink-0 text-right drop-shadow-sm">
                {card.offer || card.discount || card.price}
              </div>
            )}
          </div>
        </div>
      </Card>
    );
  };

  const sectionTitle = section?.heading || section?.title || section?.name;

  return (
    <section
      className={`promo-carousel-container flash-deals-carousel py-6 sm:py-8 md:py-10 bg-transparent w-full ${
        items.length > 3 ? "pb-12 sm:pb-14" : ""
      }`}
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {sectionTitle && (
          <div className="mb-4 sm:mb-6">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
              {sectionTitle}
            </h2>
            {section?.subtitle && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">{section.subtitle}</p>
            )}
          </div>
        )}

        {/* Mobile View: Touch-friendly horizontal swipeable snap cards */}
        <div className="md:hidden">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex gap-3 overflow-x-auto scroll-smooth pb-3 snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:-mx-6 sm:px-6"
          >
            {items.map((card: any, idx: number) => (
              <div
                key={card._id || idx}
                className="w-[82vw] max-w-[340px] shrink-0 snap-start"
              >
                {renderCardContent(card)}
              </div>
            ))}
          </div>
          {items.length > 1 && (
            <div className="flex justify-center items-center gap-1.5 pt-1">
              {items.map((_: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => {
                    if (scrollRef.current) {
                      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 300;
                      scrollRef.current.scrollTo({ left: idx * (cardWidth + 12), behavior: "smooth" });
                    }
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    activeMobileIndex === idx
                      ? "w-5 bg-[var(--primary-color)]"
                      : "w-1.5 bg-muted-foreground/30"
                  }`}
                  aria-label={`Slide ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Desktop / Tablet View: Grid when <= 3 cards, or Slick Carousel when > 3 cards with flush margins */}
        <div className="hidden md:block">
          {items.length <= 3 ? (
            <div
              className={`grid gap-4 md:gap-6 ${
                items.length === 1
                  ? "grid-cols-1"
                  : items.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}
            >
              {items.map((card: any, idx: number) => (
                <div key={card._id || idx} className="h-full">
                  {renderCardContent(card)}
                </div>
              ))}
            </div>
          ) : (
            <div className="-mx-2 lg:-mx-3">
              <Slider {...settings}>
                {items.map((card: any, idx: number) => (
                  <div key={card._id || idx} className="px-2 lg:px-3 py-1 sm:py-2">
                    {renderCardContent(card)}
                  </div>
                ))}
              </Slider>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ── 3. QUICK CATEGORIES GRID ──
function QuickCategoriesSection({ section }: { section: any }) {
  const items = Array.isArray(section.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;
  const sectionTitle = section.heading || section.title || section.name;

  return (
    <section className="py-4 sm:py-6 md:py-8 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {sectionTitle && (
          <div className="mb-3 sm:mb-5">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
              {sectionTitle}
            </h2>
            {section.subtitle && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">{section.subtitle}</p>
            )}
          </div>
        )}
        <div className="grid grid-cols-4 xs:grid-cols-5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 sm:gap-3">
          {items.map((cat: any, index: number) => {
            const catImg = cat.image || cat.imageUrl || cat.img || cat.icon;
            return (
              <Link
                key={cat._id || index}
                href={cat.link || `/category?category=Fashion&subcategory=${encodeURIComponent(cat.name || cat.title)}`}
                className="group flex flex-col items-center"
              >
                <div className="relative w-full aspect-square rounded-xl sm:rounded-2xl overflow-hidden mb-1.5 sm:mb-2 bg-muted hover:shadow-lg transition-all duration-300 hover:scale-105 border border-border/60">
                  <ImageWithFallback
                    src={catImg}
                    alt={cat.name || cat.title}
                    className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-300"
                  />
                </div>
                <p className="text-[10px] xs:text-[11px] sm:text-xs text-center text-foreground font-bold line-clamp-2 px-0.5 leading-tight">
                  {cat.name || cat.title}
                </p>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── 4. SHOP FOR LOVED ONES ──
function LovedOnesSection({ section }: { section: any }) {
  const [activeMobileIndex, setActiveMobileIndex] = React.useState(0);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const items = Array.isArray(section?.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;

  const handleScroll = () => {
    if (scrollRef.current) {
      const scrollLeft = scrollRef.current.scrollLeft;
      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 220;
      const index = Math.round(scrollLeft / (cardWidth + 12));
      setActiveMobileIndex(Math.min(Math.max(0, index), items.length - 1));
    }
  };

  const renderLovedOneCard = (item: any, isMobile = false) => (
    <Link
      href={item.link || `/category?category=Fashion`}
      className={`group relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br ${
        item.gradient || "from-blue-400 to-blue-500"
      } ${isMobile ? "aspect-[3/4] w-full" : "aspect-[4/3]"} hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] sm:hover:scale-105 block h-full`}
    >
      <ImageWithFallback
        src={item.image || item.imageUrl || item.img || item.bannerImage}
        alt={item.title || item.name}
        className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
      <div className="absolute bottom-3 left-3 right-3 sm:bottom-6 sm:left-6 sm:right-6">
        {item.badge && (
          <div className="inline-block bg-green-400 text-foreground font-bold px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs mb-1 sm:mb-2 shadow-sm">
            {item.badge}
          </div>
        )}
        <h3 className="text-base sm:text-2xl md:text-3xl font-bold text-white mb-0.5 sm:mb-1 line-clamp-1 drop-shadow-sm">
          {item.title || item.name}
        </h3>
        {(item.subtitle || item.description) && (
          <p className="text-white/90 text-[11px] sm:text-sm line-clamp-1 drop-shadow-sm">
            {item.subtitle || item.description}
          </p>
        )}
      </div>
    </Link>
  );

  return (
    <section className="py-5 sm:py-8 md:py-12 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground mb-3 sm:mb-6 md:mb-8">
          {section.heading || section.title || section.name || "Shop for Loved Ones"}
        </h2>

        {/* Mobile View: Horizontal swipeable snap track */}
        <div className="sm:hidden">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex gap-3 overflow-x-auto scroll-smooth pb-2.5 snap-x snap-mandatory no-scrollbar -mx-4 px-4"
          >
            {items.map((item: any, index: number) => (
              <div
                key={item._id || index}
                className="w-[58vw] xs:w-[50vw] max-w-[240px] shrink-0 snap-start"
              >
                {renderLovedOneCard(item, true)}
              </div>
            ))}
          </div>
          {items.length > 1 && (
            <div className="flex justify-center items-center gap-1.5 pt-1">
              {items.map((_: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => {
                    if (scrollRef.current) {
                      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 220;
                      scrollRef.current.scrollTo({ left: idx * (cardWidth + 12), behavior: "smooth" });
                    }
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    activeMobileIndex === idx
                      ? "w-5 bg-[var(--primary-color)]"
                      : "w-1.5 bg-muted-foreground/30"
                  }`}
                  aria-label={`Slide ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Desktop View: Grid */}
        <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5 md:gap-6">
          {items.map((item: any, index: number) => (
            <div key={item._id || index}>
              {renderLovedOneCard(item, false)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── 5. PROMOTIONAL CARDS (Basant Panchami Specials) ──
function PromotionalCardsSection({ section }: { section: any }) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const items = Array.isArray(section.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;

  const scrollByAmount = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const step = Math.max(280, Math.floor(scrollRef.current.clientWidth * 0.75));
    scrollRef.current.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
  };

  return (
    <section className="py-6 sm:py-8 md:py-12 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between gap-3 mb-3 sm:mb-6">
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
            {section.heading || section.title || section.name || "🌸 Basant Panchami Specials"}
          </h2>
          {items.length > 1 && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollByAmount("left")}
                aria-label="Scroll left"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="size-4 sm:size-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByAmount("right")}
                aria-label="Scroll right"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
              >
                <ChevronRight className="size-4 sm:size-5" />
              </button>
            </div>
          )}
        </div>
        <div className="relative group/promo">
          <div
            ref={scrollRef}
            className="flex gap-3 sm:gap-4 overflow-x-auto scroll-smooth -mx-3 px-3 py-3 -my-1.5 scroll-px-3 snap-x snap-mandatory no-scrollbar"
          >
            {items.map((item: any, index: number) => (
              <Link
                key={item._id || index}
                href={item.link || `/category?category=Fashion`}
                className="group flex-shrink-0 snap-start w-[calc((100%-0.75rem)/2)] sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)]"
              >
                <div
                  className={`${
                    item.gradient ? `bg-gradient-to-br ${item.gradient}` : "bg-gradient-to-br from-yellow-200 to-yellow-300"
                  } rounded-2xl sm:rounded-3xl overflow-hidden hover:shadow-xl hover:-translate-y-1 transition-all duration-300`}
                >
                  <div className="aspect-[3/4] relative w-full overflow-hidden">
                    <ImageWithFallback
                      src={resolveCategoryImage(item.image || item.imageUrl || item.img || item.bannerImage, item.name || item.title)}
                      fallbackSrc={getCategoryFallbackImage(item.name || item.title)}
                      alt={item.name || item.title}
                      className="absolute inset-0 object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4 bg-gradient-to-t from-black/80 via-black/35 to-transparent">
                      <div className="flex items-center justify-between text-white">
                        <div className="min-w-0 flex-1 mr-2">
                          <h3 className="font-bold text-sm sm:text-base md:text-lg truncate">
                            {item.name || item.title}
                          </h3>
                          <p className="text-xs sm:text-sm font-semibold truncate text-white/90">
                            {item.price || item.discount}
                          </p>
                        </div>
                        <div className="text-2xl sm:text-3xl md:text-4xl shrink-0">
                          {item.emoji || "🌸"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── 6. CLEARANCE OFFERS ──
function ClearanceOffersSection({ section }: { section: any }) {
  const items = Array.isArray(section.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;

  return (
    <section className="py-6 sm:py-8 md:py-12 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="mb-4 sm:mb-6 md:mb-8">
          <div className="flex items-center gap-2 mb-1">
            {section.badge && (
              <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase bg-orange-500/20 text-orange-500 border border-orange-500/30">
                {section.badge}
              </span>
            )}
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
              {section.heading || section.title || "🔥 Clearance offers"}
            </h2>
          </div>
          {section.subtitle && (
            <p className="text-xs sm:text-sm md:text-base text-muted-foreground">{section.subtitle}</p>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6">
          {items.map((item: any, index: number) => (
            <Link
              key={item._id || index}
              href={item.link || `/category?category=Fashion`}
              className="group block"
            >
              <div className="bg-muted dark:bg-card rounded-xl sm:rounded-2xl md:rounded-3xl overflow-hidden hover:shadow-xl transition-all duration-300 hover:scale-[1.02] sm:hover:scale-[1.03] border-2 border-orange-400 dark:border-orange-500 h-full flex flex-col">
                <div className="aspect-[3/4] relative overflow-hidden bg-muted">
                  <ImageWithFallback
                    src={item.image || item.imageUrl || item.img || item.bannerImage}
                    alt={item.name || item.title}
                    className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                  />
                  {item.badge && (
                    <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-red-600 text-white text-[10px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 rounded-md shadow">
                      {item.badge}
                    </div>
                  )}
                </div>
                <div className="p-2.5 sm:p-4 bg-card flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-xs sm:text-sm md:text-base text-foreground mb-0.5 sm:mb-1 line-clamp-1">
                      {item.name || item.title}
                    </h3>
                    {item.subtitle && (
                      <p className="text-[10px] sm:text-xs text-muted-foreground mb-1 line-clamp-1">{item.subtitle}</p>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm md:text-base font-bold text-green-600 dark:text-green-400 mt-1">
                    {item.price || item.discount || item.offer || "Special Deal"}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── CUSTOM SECTION ──
function CustomSection({ section }: { section: any }) {
  const [activeMobileIndex, setActiveMobileIndex] = React.useState(0);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const items = Array.isArray(section?.items) ? section.items.filter((it: any) => it.isActive !== false) : [];
  const hasItems = items.length > 0;
  const { subtitle, badge, description } = section || {};
  const title = section?.heading || section?.title || section?.name;

  if (!hasItems && !title && !description) return null;

  const hasAnyImage = items.some((it: any) => Boolean(it.image || it.imageUrl || it.img || it.bannerImage));

  const handleScroll = () => {
    if (scrollRef.current) {
      const scrollLeft = scrollRef.current.scrollLeft;
      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 260;
      const index = Math.round(scrollLeft / (cardWidth + 12));
      setActiveMobileIndex(Math.min(Math.max(0, index), items.length - 1));
    }
  };

  return (
    <section className="py-5 sm:py-8 md:py-12 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {(title || subtitle) && (
          <div className="mb-3.5 sm:mb-6 md:mb-8">
            <div className="flex items-center gap-2 mb-1">
              {badge && (
                <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase bg-orange-500/20 text-orange-500 border border-orange-500/30">
                  {badge}
                </span>
              )}
              <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
                {title}
              </h2>
            </div>
            {subtitle && (
              <p className="text-xs sm:text-sm md:text-base text-muted-foreground">{subtitle}</p>
            )}
            {description && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-3xl leading-relaxed">{description}</p>
            )}
          </div>
        )}

        {hasItems && (
          <>
            {/* Case 1: Items have NO images (e.g. top_bar_offers, text announcement & offer lists) */}
            {!hasAnyImage ? (
              <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3">
                {items.map((item: any, index: number) => {
                  const itemEmoji = item.emoji || (item.title?.match(/[\u{1F300}-\u{1F9FF}]/u)?.[0]) || "📢";
                  const cleanTitle = item.title ? item.title.replace(/^[\u{1F300}-\u{1F9FF}\s]+/u, "").trim() : (item.name || item.text);
                  return (
                    <Link
                      key={item._id || index}
                      href={item.link || item.buttonLink || "/products"}
                      className="group p-2.5 sm:p-3.5 rounded-xl border border-border/80 bg-card hover:bg-muted/40 hover:border-[var(--primary-color)]/60 transition-all flex items-center gap-2.5 sm:gap-3 shadow-sm min-h-[52px] sm:min-h-[58px]"
                    >
                      <div className="size-8 sm:size-9 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 text-sm sm:text-base font-bold shadow-xs">
                        {itemEmoji}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs sm:text-sm font-semibold text-foreground group-hover:text-[var(--primary-color)] transition-colors line-clamp-2 leading-snug">
                          {cleanTitle || item.title}
                        </h4>
                        {(item.subtitle || item.description) && (
                          <p className="text-[10px] sm:text-xs text-muted-foreground line-clamp-1 mt-0.5">
                            {item.subtitle || item.description}
                          </p>
                        )}
                      </div>
                      <ArrowRight className="size-3.5 sm:size-4 text-muted-foreground/60 group-hover:text-[var(--primary-color)] group-hover:translate-x-0.5 transition-all shrink-0" />
                    </Link>
                  );
                })}
              </div>
            ) : (
              /* Case 2: Items HAVE images (e.g. Onam special offer, visual promo collections) */
              <>
                {/* Mobile View: Horizontal swipeable snap cards */}
                <div className="sm:hidden">
                  <div
                    ref={scrollRef}
                    onScroll={handleScroll}
                    className="flex gap-3 overflow-x-auto scroll-smooth pb-3 snap-x snap-mandatory no-scrollbar -mx-4 px-4"
                  >
                    {items.map((item: any, index: number) => (
                      <Link
                        key={item._id || index}
                        href={item.link || item.buttonLink || "/category"}
                        className="group relative overflow-hidden rounded-2xl border border-border bg-card flex flex-col justify-between w-[72vw] max-w-[280px] shrink-0 snap-center aspect-[4/5] shadow-lg"
                      >
                        {(item.image || item.imageUrl || item.img || item.bannerImage) && (
                          <div className="absolute inset-0 z-0">
                            <ImageWithFallback
                              src={item.image || item.imageUrl || item.img || item.bannerImage}
                              alt={item.title || item.name || "Promo"}
                              className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                          </div>
                        )}
                        <div className="relative z-10 p-3.5 flex flex-col justify-between h-full">
                          <div>
                            {item.badge && (
                              <span className="inline-block bg-orange-500 text-white font-bold px-2 py-0.5 rounded-full text-[10px] shadow-sm">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-white drop-shadow mb-1 line-clamp-2">
                              {item.title || item.name}
                            </h3>
                            {(item.subtitle || item.description) && (
                              <p className="text-[11px] text-gray-200 line-clamp-2 drop-shadow mb-1.5">
                                {item.subtitle || item.description}
                              </p>
                            )}
                            {(item.price || item.offer || item.discount) && (
                              <span className="inline-block text-sm font-black text-amber-400 drop-shadow">
                                {item.price || item.offer || item.discount}
                              </span>
                            )}
                            {item.buttonText && (
                              <div className="mt-2">
                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-[10px] shadow-md transition-colors">
                                  {item.buttonText} &rarr;
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                  {items.length > 1 && (
                    <div className="flex justify-center items-center gap-1.5 pt-1">
                      {items.map((_: any, idx: number) => (
                        <button
                          key={idx}
                          onClick={() => {
                            if (scrollRef.current) {
                              const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 260;
                              scrollRef.current.scrollTo({ left: idx * (cardWidth + 12), behavior: "smooth" });
                            }
                          }}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            activeMobileIndex === idx
                              ? "w-5 bg-[var(--primary-color)]"
                              : "w-1.5 bg-muted-foreground/30"
                          }`}
                          aria-label={`Slide ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Desktop View: Grid */}
                <div
                  className={`hidden sm:grid gap-4 md:gap-6 ${
                    items.length === 1
                      ? "grid-cols-1"
                      : items.length === 2
                      ? "grid-cols-2"
                      : items.length === 3
                      ? "grid-cols-2 lg:grid-cols-3"
                      : "grid-cols-2 lg:grid-cols-4"
                  }`}
                >
                  {items.map((item: any, index: number) => (
                    <Link
                      key={item._id || index}
                      href={item.link || item.buttonLink || "/category"}
                      className={`group relative overflow-hidden rounded-xl sm:rounded-2xl md:rounded-3xl transition-all duration-300 hover:scale-[1.01] sm:hover:scale-[1.02] hover:shadow-xl border border-border bg-card flex flex-col justify-between ${
                        items.length === 1 ? "md:aspect-[21/9]" : "aspect-[3/4]"
                      }`}
                    >
                      {(item.image || item.imageUrl || item.img || item.bannerImage) && (
                        <div className="absolute inset-0 z-0">
                          <ImageWithFallback
                            src={item.image || item.imageUrl || item.img || item.bannerImage}
                            alt={item.title || item.name || "Promo"}
                            className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                        </div>
                      )}
                      <div className="relative z-10 p-3.5 sm:p-5 flex flex-col justify-between h-full">
                        <div>
                          {item.badge && (
                            <span className="inline-block bg-orange-500 text-white font-bold px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs mb-1.5 sm:mb-2 shadow-sm">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <div>
                          <h3 className="text-base sm:text-xl md:text-2xl font-bold text-white drop-shadow mb-1 line-clamp-2">
                            {item.title || item.name}
                          </h3>
                          {(item.subtitle || item.description) && (
                            <p className="text-[11px] sm:text-xs md:text-sm text-gray-200 line-clamp-2 drop-shadow mb-1.5 sm:mb-2">
                              {item.subtitle || item.description}
                            </p>
                          )}
                          {(item.price || item.offer || item.discount) && (
                            <span className="inline-block text-sm sm:text-base md:text-lg font-black text-amber-400 drop-shadow">
                              {item.price || item.offer || item.discount}
                            </span>
                          )}
                          {item.buttonText && (
                            <div className="mt-2 sm:mt-3">
                              <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-[10px] sm:text-xs shadow-md transition-colors">
                                {item.buttonText} &rarr;
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

// ── 7. SHOP BY CATEGORY ──
const categoryCardGradients = [
  "from-blue-600/80 to-blue-700/80",
  "from-pink-600/80 to-rose-700/80",
  "from-emerald-600/80 to-teal-700/80",
  "from-orange-600/80 to-amber-700/80",
  "from-purple-600/80 to-indigo-700/80",
  "from-amber-600/80 to-yellow-700/80",
  "from-cyan-600/80 to-blue-700/80",
];

function ShopByCategorySection({ section }: { section: any }) {
  const items = Array.isArray(section.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;

  return (
    <section className="py-8 sm:py-12 md:py-16 lg:py-20 w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between mb-6 sm:mb-8 md:mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground mb-1">
              {section.heading || section.title || "Shop by Category"}
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground line-clamp-1">
              {section.subtitle || "Find exactly what you're looking for"}
            </p>
          </div>
          <Button variant="ghost" className="text-[var(--primary-color)] text-sm sm:text-base font-bold px-3 sm:px-5 py-2 h-auto shrink-0" asChild>
            <Link href={section.settings?.viewAllLink || "/products"}>
              View All
              <ArrowRight className="size-4 sm:size-5 ml-1.5 inline" />
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-5 md:gap-6 items-stretch">
          {items.map((cat: any, index: number) => {
            return (
              <Link
                key={cat._id || index}
                href={cat.link || `/category?category=${encodeURIComponent(cat.name || cat.title)}`}
                className="group block h-full"
              >
                <Card className="p-0 gap-0 h-full overflow-hidden hover:shadow-2xl transition-all duration-300 border border-border hover:border-[var(--primary-color)] bg-card rounded-2xl sm:rounded-3xl hover:scale-[1.03]">
                  <div className="relative w-full aspect-[4/5] sm:aspect-[4/4.4] overflow-hidden bg-slate-900">
                    <ImageWithFallback
                      src={resolveCategoryImage(cat.image || cat.imageUrl || cat.img, cat.name || cat.title)}
                      fallbackSrc={getCategoryFallbackImage(cat.name || cat.title)}
                      alt={cat.name || cat.title}
                      className="absolute inset-0 object-cover w-full h-full group-hover:scale-110 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent transition-opacity" />
                    <div className="absolute inset-0 flex flex-col items-center justify-end text-center p-4 sm:p-5 z-10">
                      <h3 className="font-extrabold text-base sm:text-lg md:text-xl leading-snug mb-1 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] line-clamp-2">
                        {cat.name || cat.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-white/90 font-semibold drop-shadow-sm">
                        Explore Collection →
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── 7B. FULL-SCREEN 3-CARD SHOWCASE (Repeatable Edge-to-Edge Section) ──
function ThreeCardShowcaseSection({ section }: { section: any }) {
  const rawItems = Array.isArray(section.items)
    ? section.items.filter((it: any) => it && it.isActive !== false)
    : [];
  if (rawItems.length === 0) return null;

  const cards = rawItems.slice(0, 3);
  const sectionTitle = section.heading || section.title;

  return (
    <section className="w-full py-4 sm:py-6 md:py-8 overflow-hidden">
      {(sectionTitle || section.subtitle) && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 mb-4 sm:mb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              {section.badge && (
                <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase bg-orange-500/15 text-[var(--primary-color)] border border-orange-500/30 mb-2">
                  {section.badge}
                </span>
              )}
              {sectionTitle && (
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground tracking-tight">
                  {sectionTitle}
                </h2>
              )}
              {section.subtitle && (
                <p className="text-sm sm:text-base text-muted-foreground mt-1">
                  {section.subtitle}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Edge-to-Edge 3-Card Grid covering Phone, Laptop & Large Desktop */}
      <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-0.5 sm:gap-1 bg-border/30">
        {cards.map((card: any, idx: number) => {
          const cardImg = card.image || card.imageUrl || card.img || card.bannerImage;
          const targetHref = card.link || card.buttonLink || "/all-products";
          return (
            <Link
              key={card._id || idx}
              href={targetHref}
              className="group relative block w-full min-h-[340px] xs:min-h-[380px] sm:min-h-[440px] md:min-h-[520px] lg:min-h-[600px] xl:min-h-[680px] overflow-hidden bg-slate-950"
            >
              {cardImg ? (
                <ImageWithFallback
                  src={cardImg}
                  alt={card.title || card.name || `Showcase ${idx + 1}`}
                  className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-orange-950" />
              )}

              {/* Rich Dark Tint Overlay for Crisp Text Visibility */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15 group-hover:from-black/90 transition-colors duration-300" />

              <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-8 lg:p-10 text-left">
                {card.badge && (
                  <Badge className="w-fit bg-[var(--primary-color)] text-white hover:bg-orange-600 border-0 text-xs sm:text-sm font-bold px-3 py-1 rounded-full mb-3 shadow-md">
                    {card.badge}
                  </Badge>
                )}
                {(card.title || card.name) && (
                  <h3 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] leading-tight mb-2">
                    {card.title || card.name}
                  </h3>
                )}
                {(card.subtitle || card.description) && (
                  <p className="text-sm sm:text-base lg:text-lg text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] line-clamp-2 max-w-md mb-4">
                    {card.subtitle || card.description}
                  </p>
                )}
                {(card.price || card.offer || card.discount) && (
                  <p className="text-base sm:text-lg font-extrabold text-amber-400 drop-shadow mb-4">
                    {card.price || card.offer || card.discount}
                  </p>
                )}
                <div>
                  <span className="inline-flex items-center gap-2 bg-white text-slate-900 group-hover:bg-[var(--primary-color)] group-hover:text-white font-bold text-sm sm:text-base px-5 sm:px-6 py-2.5 sm:py-3 rounded-full shadow-lg transition-all duration-300">
                    <span>{card.buttonText || "Shop Now"}</span>
                    <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// ── 8. SPECIAL OFFERS & PROMOTIONS (AdBanner) ──
function SpecialOffersSection({ section }: { section: any }) {
  const [activeMobileIndex, setActiveMobileIndex] = React.useState(0);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const items = Array.isArray(section?.items) && section.items.length > 0 ? section.items : [];
  if (items.length === 0) return null;

  const ads: Ad[] = items.map((it: any, i: number) => ({
    id: it._id || String(i),
    title: it.title || it.name || "",
    description: it.description || it.subtitle || "",
    image: it.image || it.imageUrl || it.img || it.bannerImage || "",
    buttonText: it.buttonText || "Shop Now",
    buttonLink: it.buttonLink || it.link || "/category",
    discount: it.discount || it.offer,
    type: it.type || "hero",
    backgroundColor: it.backgroundColor || it.gradient,
    textColor: it.textColor,
  }));

  const handleScroll = () => {
    if (scrollRef.current) {
      const scrollLeft = scrollRef.current.scrollLeft;
      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 300;
      const index = Math.round(scrollLeft / (cardWidth + 12));
      setActiveMobileIndex(Math.min(Math.max(0, index), ads.length - 1));
    }
  };

  return (
    <section className="py-6 sm:py-12 md:py-16 lg:py-20 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="text-center mb-4 sm:mb-8 md:mb-12">
          {section.badge && (
            <Badge className="bg-[var(--primary-color)] text-white hover:bg-orange-600 mb-2 sm:mb-4 text-[10px] sm:text-xs md:text-sm px-2.5 sm:px-4 py-0.5 sm:py-1 font-bold shadow-md border-0">
              {section.badge}
            </Badge>
          )}
          <h2 className="text-xl xs:text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-1.5 sm:mb-3 tracking-tight">
            {section.heading || section.title || "Special Offers & Promotions"}
          </h2>
          {section.subtitle && (
            <p className="text-xs sm:text-sm md:text-base lg:text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed line-clamp-2 sm:line-clamp-none">
              {section.subtitle}
            </p>
          )}
        </div>

        {/* Mobile View: Touch-friendly horizontal swipeable snap cards */}
        <div className="md:hidden">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex gap-3 overflow-x-auto scroll-smooth pb-3 snap-x snap-mandatory no-scrollbar -mx-4 px-4"
          >
            {ads.map((ad: Ad) => (
              <div
                key={ad.id}
                className="w-[88vw] max-w-[380px] shrink-0 snap-center"
              >
                <div
                  className={`relative overflow-hidden rounded-2xl shadow-xl min-h-[260px] flex flex-col justify-end p-5 ${
                    !ad.image
                      ? ad.backgroundColor && (ad.backgroundColor.includes("bg-") || ad.backgroundColor.includes("bg-gradient"))
                        ? ad.backgroundColor
                        : ad.backgroundColor && ad.backgroundColor.includes("from-")
                        ? `bg-gradient-to-r ${ad.backgroundColor}`
                        : "bg-gradient-to-r from-slate-900 via-slate-800 to-orange-600"
                      : "bg-slate-950"
                  }`}
                >
                  {/* Full-Card Background Image with Dark Tint */}
                  {ad.image && (
                    <div className="absolute inset-0 z-0">
                      <ImageWithFallback
                        src={ad.image}
                        alt={ad.title}
                        className="w-full h-full object-cover object-center"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/25" />
                    </div>
                  )}

                  <div className="relative z-10 flex flex-col justify-end space-y-2.5">
                    {ad.discount && (
                      <Badge className="w-fit bg-[var(--primary-color)] text-white hover:bg-orange-600 border-0 text-xs font-bold px-3 py-1 rounded-full shadow-md">
                        {ad.discount}
                      </Badge>
                    )}

                    <div className="space-y-1">
                      <h3 className={`text-xl font-extrabold leading-tight line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)] ${ad.textColor || "text-white"}`}>
                        {ad.title}
                      </h3>
                      <p className={`text-sm leading-relaxed line-clamp-2 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] ${ad.textColor ? ad.textColor : "text-white/95"}`}>
                        {ad.description}
                      </p>
                    </div>

                    <div className="pt-2">
                      <Button
                        size="sm"
                        className="bg-white text-[var(--primary-color)] hover:bg-orange-50 text-sm h-10 px-5 font-bold shadow-lg rounded-full"
                        asChild={!ad.externalLink}
                      >
                        {ad.externalLink ? (
                          <a href={ad.buttonLink} target="_blank" rel="noopener noreferrer">
                            {ad.buttonText || "Shop Now"}
                            <ArrowRight className="size-4 ml-1.5 inline" />
                          </a>
                        ) : (
                          <Link href={ad.buttonLink || "/all-products"}>
                            {ad.buttonText || "Shop Now"}
                            <ArrowRight className="size-4 ml-1.5 inline" />
                          </Link>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {ads.length > 1 && (
            <div className="flex justify-center items-center gap-1.5 pt-1">
              {ads.map((_: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => {
                    if (scrollRef.current) {
                      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 300;
                      scrollRef.current.scrollTo({ left: idx * (cardWidth + 12), behavior: "smooth" });
                    }
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    activeMobileIndex === idx
                      ? "w-5 bg-[var(--primary-color)]"
                      : "w-1.5 bg-muted-foreground/30"
                  }`}
                  aria-label={`Slide ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Desktop View: Full AdBanner */}
        <div className="hidden md:block">
          <AdBanner ads={ads} />
        </div>
      </div>
    </section>
  );
}

// ── 9. CATEGORY PRODUCTS SECTION (Electronics, Fashion, etc.) ──
function CategoryProductsSection({ section }: { section: any }) {
  const dynamicProducts = Array.isArray(section.dynamicProducts) ? section.dynamicProducts : [];
  const subCategories = Array.isArray(section.subCategories) ? section.subCategories : [];
  const categoryName = section.categoryName || (section.title || "").replace(/\s*Products$/i, "").trim();
  const router = useRouter();
  const { addItem, closeDrawer } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();

  if (dynamicProducts.length === 0) return null;

  const viewAll = section.settings?.viewAllLink || `/products?category=${encodeURIComponent(categoryName)}`;

  return (
    <section className="py-6 sm:py-8 md:py-12 bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between mb-3 sm:mb-5">
          <div className="min-w-0 flex-1 mr-2">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground truncate">{section.heading || section.title}</h2>
            {section.subtitle && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 line-clamp-1">{section.subtitle}</p>
            )}
          </div>
          <Link
            href={viewAll}
            className="text-[var(--primary-color)] hover:text-orange-600 font-semibold text-xs sm:text-sm shrink-0"
          >
            View All →
          </Link>
        </div>

        {/* Real Subcategories from DB (single line limit) */}
        {subCategories.length > 0 && (
          <div className="mb-4 sm:mb-6 md:mb-8">
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-8 gap-2 sm:gap-3">
              {subCategories.slice(0, 8).map((sub: any) => {
                const subTarget = `/category?category=${encodeURIComponent(categoryName)}&subcategory=${encodeURIComponent(sub.name)}`;
                return (
                  <Link
                    key={sub._id || sub.name}
                    href={subTarget}
                    className="group flex flex-col items-center text-center"
                  >
                    <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-1 sm:mb-1.5 bg-muted/80 border border-border/60 hover:border-[var(--primary-color)] transition-all duration-300 group-hover:scale-105 shadow-sm hover:shadow-md flex items-center justify-center">
                      <ImageWithFallback
                        src={resolveCategoryImage(sub.image, sub.name)}
                        fallbackSrc={getCategoryFallbackImage(sub.name)}
                        alt={sub.name}
                        className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-300"
                      />
                    </div>
                    <p className="text-[10px] sm:text-xs text-foreground/85 group-hover:text-[var(--primary-color)] font-medium line-clamp-2 leading-tight transition-colors">
                      {sub.name}
                    </p>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic product cards from backend (single line limit: 4 cards) */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {dynamicProducts.slice(0, 4).map((product: any, index: number) => (
            <div
              key={product.id}
              className="glass-card group overflow-hidden hover:scale-[1.01] sm:hover:scale-105 transition-all duration-300 rounded-xl flex flex-col justify-between"
            >
              <div>
                <Link
                  href={`/products/${product.id}`}
                  className="relative block aspect-square overflow-hidden bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900"
                >
                  {product.badge && (
                    <Badge className="absolute top-1 right-1 sm:top-2 sm:right-2 z-10 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-inverse hover:from-[var(--primary-color)] hover:to-orange-600 text-[8px] xs:text-[9px] sm:text-[10px] px-1.5 py-0.5 border-0">
                      {product.badge}
                    </Badge>
                  )}
                  {product.inStock === false && (
                    <Badge className="absolute top-1 right-1 sm:top-2 sm:right-2 z-10 bg-red-600 text-inverse text-[8px] xs:text-[9px] sm:text-[10px] px-1.5 py-0.5 border-0">
                      Out of Stock
                    </Badge>
                  )}
                  <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-10 flex flex-col gap-1 sm:gap-1.5">
                    <Button
                      size="icon"
                      variant="secondary"
                      className={`opacity-100 transition-all size-6 sm:size-7 shadow-sm ${
                        isInWishlist(product.id)
                          ? "bg-red-500 text-white hover:bg-red-600 border-0"
                          : "bg-background/90 dark:bg-card text-foreground hover:bg-muted"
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
                          rating: typeof product.rating === "number" ? product.rating : 0,
                          reviews: product.reviews || 0,
                        });
                      }}
                      title={isInWishlist(product.id) ? "Remove from wishlist" : "Add to wishlist"}
                    >
                      <Heart
                        className={`size-3 sm:size-3.5 transition-all ${
                          isInWishlist(product.id)
                            ? "fill-white text-white"
                            : "text-muted-foreground hover:text-red-500"
                        }`}
                      />
                    </Button>
                    <Button
                      size="icon"
                      variant="secondary"
                      className="opacity-100 transition-all size-6 sm:size-7 shadow-sm bg-background/90 dark:bg-card text-foreground hover:bg-[var(--primary-color)] hover:text-white border-0"
                      onClick={(e) => shareProduct(e, product)}
                      title="Share product"
                    >
                      <Share2 className="size-3 sm:size-3.5 text-muted-foreground hover:text-white" />
                    </Button>
                  </div>
                  <ImageWithFallback
                    src={product.image}
                    alt={product.name}
                    className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                  />
                </Link>
                <div className="p-2.5 sm:p-4">
                  <Badge variant="outline" className="mb-1.5 text-[11px] sm:text-xs glass-sm">
                    {product.category}
                  </Badge>
                  <h3 className="font-semibold text-sm sm:text-base text-foreground mb-1.5 line-clamp-2 min-h-[2.4rem] sm:min-h-[2.8rem] leading-snug">
                    <Link href={`/products/${product.id}`} className="hover:text-[var(--primary-color)] transition-colors">
                      {product.name}
                    </Link>
                  </h3>
                  <div className="flex items-center gap-1.5 mb-1.5 sm:mb-2">
                    <StarRating rating={product.rating} starClassName="size-3 sm:size-3.5" />
                    <span className="text-xs sm:text-sm text-muted-foreground">
                      {formatRating(product.rating)} ({product.reviews || 0})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 mb-2">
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
                    <span className="text-base sm:text-lg md:text-xl font-extrabold text-foreground">
                      AED {Number(product.price || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-4">
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <Button
                    className="w-full bg-[var(--primary-color)] text-white hover:bg-orange-600 h-8 sm:h-9 text-xs sm:text-sm font-semibold transition-all duration-200 border-0 px-1.5 truncate rounded-lg"
                    disabled={product.inStock === false}
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (product.inStock !== false) {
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
                    {product.inStock === false ? "Out of Stock" : "Add to Cart"}
                  </Button>
                  <Button
                    className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white h-8 sm:h-9 text-xs sm:text-sm font-bold border-0 px-2 shadow-sm rounded-lg inline-flex items-center justify-center text-center leading-none whitespace-nowrap"
                    disabled={product.inStock === false}
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (product.inStock !== false) {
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
      </div>
    </section>
  );
}

// ── 10. FEATURED PRODUCTS SECTION ──
function FeaturedProductsSection({ section, featuredProducts = [] }: { section: any; featuredProducts: any[] }) {
  const router = useRouter();
  const { addItem, closeDrawer } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();

  // Prioritize manually added/arranged products for this section if present, fallback to global featured products
  const productsToDisplay =
    Array.isArray(section.dynamicProducts) && section.dynamicProducts.length > 0
      ? section.dynamicProducts
      : Array.isArray(featuredProducts) && featuredProducts.length > 0
      ? featuredProducts
      : [];

  if (!productsToDisplay || productsToDisplay.length === 0) return null;

  return (
    <section className="py-6 sm:py-8 md:py-12 lg:py-16 relative bg-transparent w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between mb-4 sm:mb-6 md:mb-8">
          <div className="min-w-0 flex-1 mr-2">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground truncate">
              {section.heading || section.title || "⭐ Featured Products"}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 line-clamp-1">
              {section.subtitle || "Hand-picked items just for you"}
            </p>
          </div>
          <Button
            className="inline-flex items-center gap-1.5 px-3 sm:px-5 py-1.5 sm:py-2 text-xs sm:text-sm rounded-xl bg-[var(--primary-color)] text-white hover:bg-orange-600 shadow-md hover:shadow-lg border-0 shrink-0 h-auto"
            asChild
          >
            <Link
              href={
                section.settings?.viewAllLink && section.settings.viewAllLink !== "/category"
                  ? section.settings.viewAllLink
                  : "/all-products"
              }
            >
              View All
              <ArrowRight className="size-3.5 sm:size-4 ml-1 inline" />
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {productsToDisplay.map((product) => (
            <div
              key={product.id}
              className="glass-card group overflow-hidden hover:scale-[1.01] sm:hover:scale-105 transition-all duration-300 rounded-xl flex flex-col justify-between"
            >
              <div>
                <Link
                  href={`/products/${product.id}`}
                  className="relative block aspect-square overflow-hidden bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900"
                >
                  {product.badge && (
                    <Badge className="absolute top-1 right-1 sm:top-2 sm:right-2 z-10 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-inverse hover:from-[var(--primary-color)] hover:to-orange-600 text-[8px] xs:text-[9px] sm:text-[10px] px-1.5 py-0.5 border-0">
                      {product.badge}
                    </Badge>
                  )}
                  <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-10 flex flex-col gap-1 sm:gap-1.5">
                    <Button
                      size="icon"
                      variant="secondary"
                      className={`opacity-100 transition-all size-6 sm:size-7 shadow-sm ${
                        isInWishlist(product.id)
                          ? "bg-red-500 text-white hover:bg-red-600 border-0"
                          : "bg-background/90 dark:bg-card text-foreground hover:bg-muted"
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
                    >
                      <Heart
                        className={`size-3 sm:size-3.5 transition-all ${
                          isInWishlist(product.id)
                            ? "fill-white text-white"
                            : "text-muted-foreground hover:text-red-500"
                        }`}
                      />
                    </Button>
                    <Button
                      size="icon"
                      variant="secondary"
                      className="opacity-100 transition-all size-6 sm:size-7 shadow-sm bg-background/90 dark:bg-card text-foreground hover:bg-[var(--primary-color)] hover:text-white border-0"
                      onClick={(e) => shareProduct(e, product)}
                      title="Share product"
                    >
                      <Share2 className="size-3 sm:size-3.5 text-muted-foreground hover:text-white" />
                    </Button>
                  </div>
                  <ImageWithFallback
                    src={product.image}
                    alt={product.name}
                    className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                  />
                </Link>
                <div className="p-2.5 sm:p-4">
                  <Badge variant="outline" className="mb-1.5 text-[11px] sm:text-xs glass-sm">
                    {product.category}
                  </Badge>
                  <h3 className="font-semibold text-sm sm:text-base text-foreground mb-1.5 line-clamp-2 min-h-[2.4rem] sm:min-h-[2.8rem] leading-snug">
                    <Link href={`/products/${product.id}`} className="hover:text-[var(--primary-color)] transition-colors">
                      {product.name}
                    </Link>
                  </h3>
                  <div className="flex items-center gap-1.5 mb-1.5 sm:mb-2">
                    <StarRating rating={product.rating} starClassName="size-3 sm:size-3.5" />
                    <span className="text-xs sm:text-sm text-muted-foreground">
                      {formatRating(product.rating)} ({product.reviews || 0})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 mb-2">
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
                    <span className="text-base sm:text-lg md:text-xl font-extrabold text-foreground">
                      AED {Number(product.price || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-4">
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <Button
                    className="w-full bg-[var(--primary-color)] text-white hover:bg-orange-600 h-8 sm:h-9 text-xs sm:text-sm font-semibold transition-all duration-200 border-0 px-1.5 truncate rounded-lg"
                    disabled={product.inStock === false}
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (product.inStock !== false) {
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
                    {product.inStock === false ? "Out of Stock" : "Add to Cart"}
                  </Button>
                  <Button
                    className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white h-8 sm:h-9 text-xs sm:text-sm font-bold border-0 px-2 shadow-sm rounded-lg inline-flex items-center justify-center text-center leading-none whitespace-nowrap"
                    disabled={product.inStock === false}
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (product.inStock !== false) {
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
      </div>
    </section>
  );
}

// ── 11. REWARDS SECTION ──
function RewardsSection({ section }: { section: any }) {
  if (!section || section.isActive === false) return null;
  return (
    <section className="py-6 sm:py-10 md:py-16 w-full overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        <Card className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 text-white p-6 sm:p-8 md:p-12 rounded-2xl sm:rounded-3xl shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/10 rounded-full -ml-24 -mb-24 pointer-events-none" />

          <div className="relative z-10 text-center max-w-3xl mx-auto">
            <h2 className="text-xl xs:text-2xl sm:text-3xl md:text-4xl font-bold mb-2 sm:mb-4 text-white">
              {section.title || "Join Our Rewards Program"}
            </h2>
            <p className="text-xs sm:text-sm md:text-base lg:text-lg text-white/90 mb-4 sm:mb-6 md:mb-8 max-w-2xl mx-auto leading-relaxed">
              {section.description ||
                "Earn points with every purchase and get exclusive discounts. Refer friends and get even more rewards!"}
            </p>
            <Button
              size="default"
              className="bg-white text-[var(--primary-color)] hover:bg-gray-100 text-xs sm:text-sm md:text-base h-10 sm:h-12 md:h-14 px-5 sm:px-7 font-bold shadow-md border-0 rounded-xl"
              asChild
            >
              <Link href={section.settings?.buttonLink || "/rewards"}>
                {section.settings?.buttonText || "Learn More"}
                <ArrowRight className="size-4 sm:size-5 ml-1.5 inline" />
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    </section>
  );
}

// ── 12. NEWSLETTER SECTION ──
function NewsletterSection({ section }: { section: any }) {
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@")) {
      toast.error("Please enter a valid email address");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/cms/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to subscribe");
      toast.success(data.message || "Thank you for subscribing!");
      setEmail("");
    } catch (err: any) {
      toast.error(err.message || "Subscription failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-8 sm:py-10 md:py-12 gradient-bg-orange relative overflow-hidden w-full">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 md:gap-8 items-center">
          <div>
            <h3 className="text-xl sm:text-2xl font-bold text-inverse mb-1.5 sm:mb-2">
              {section.title || "📧 Subscribe to Our Newsletter"}
            </h3>
            <p className="text-xs sm:text-sm md:text-base text-inverse/90">
              {section.description || "Get the latest deals and exclusive offers delivered to your inbox"}
            </p>
          </div>
          <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 w-full">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={section.settings?.placeholder || "Enter your email"}
              className="glass-input bg-background/90 h-10 sm:h-12 border-white/30 rounded-lg px-4 flex-1 text-xs sm:text-sm text-foreground focus:outline-none"
            />
            <Button
              type="submit"
              disabled={submitting}
              className="glass-button text-inverse px-5 sm:px-8 h-10 sm:h-12 transition-all hover:scale-105 border border-white/20 text-xs sm:text-sm font-semibold w-full sm:w-auto"
            >
              {submitting ? "..." : section.settings?.buttonText || "Subscribe"}
            </Button>
          </form>
        </div>
      </div>
    </section>
  );
}
