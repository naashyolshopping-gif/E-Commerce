"use client";

import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import { bannersApi } from "@/services/api";
import {
  resolveMediaUrl,
  buildResponsiveMediaSrcSet,
  buildOptimizedMediaSrc,
  isCdnMediaUrl,
  toBackendOriginMediaUrl,
  markCdnHostHealthy,
  reportCdnImageFailure,
  subscribeCdnFailover,
  isCdnHostUnreachable,
} from "@/utils/mediaUrl";

export interface HeroSlide {
  id: string;
  bannerId?: string;
  image: string;
  mobileImage?: string;
  title?: string;
  description?: string;
  buttonText?: string;
  buttonLink?: string;
  textPosition?: "left" | "center" | "right" | string;
}

interface HeroCarouselProps {
  slides: HeroSlide[];
  autoPlayInterval?: number;
  variant?: "hero" | "card";
}

export function HeroCarousel({
  slides,
  autoPlayInterval = 5000,
  variant = "hero",
}: HeroCarouselProps) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [useOriginFailover, setUseOriginFailover] = useState(() => isCdnHostUnreachable());
  const [failedResponsiveIds, setFailedResponsiveIds] = useState<Record<string, boolean>>({});
  const [retryMap, setRetryMap] = useState<Record<string, number>>({});

  useEffect(() => {
    return subscribeCdnFailover(() => {
      setUseOriginFailover(true);
      setFailedResponsiveIds({});
      setRetryMap({});
    });
  }, []);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, autoPlayInterval);

    return () => clearInterval(timer);
  }, [slides.length, autoPlayInterval]);

  // Gently preload the next slide image so transitions feel instant
  useEffect(() => {
    if (typeof window === "undefined" || slides.length <= 1) return;
    const nextSlide = slides[(currentSlide + 1) % slides.length];
    if (!nextSlide) return;
    const isNarrow = window.innerWidth < 640;
    const rawNext = resolveMediaUrl(
      isNarrow ? nextSlide.mobileImage || nextSlide.image : nextSlide.image || nextSlide.mobileImage
    );
    if (!rawNext) return;
    const preloadImg = new window.Image();
    preloadImg.src = buildOptimizedMediaSrc(rawNext, isNarrow ? 640 : 1200);
  }, [currentSlide, slides]);

  useEffect(() => {
    if (currentSlide >= slides.length && slides.length > 0) {
      setCurrentSlide(0);
    }
  }, [slides.length, currentSlide]);

  const goToSlide = (index: number) => {
    setCurrentSlide(index);
  };

  const goToPrevious = () => {
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goToNext = () => {
    setCurrentSlide((prev) => (prev + 1) % slides.length);
  };

  if (!slides || slides.length === 0) return null;

  const isCardVariant = variant === "card";

  return (
    <div
      className={`relative w-full overflow-hidden group select-none bg-black/5 dark:bg-black/20 ${
        isCardVariant ? "h-[220px] sm:h-[260px] md:h-[300px]" : ""
      }`}
    >
      {/* Slides — Home page ("hero") uses natural image aspect ratio (100% visible, zero cropping); non-home ("card") stays a compact banner card */}
      <div className={`relative w-full ${isCardVariant ? "h-full" : ""}`}>
        {slides.map((slide, index) => {
          const isActive = index === currentSlide;
          const rawDesktopUrl = resolveMediaUrl(slide.image || slide.mobileImage || "");
          const rawMobileUrl = resolveMediaUrl(slide.mobileImage || slide.image || "");
          const desktopUrl =
            useOriginFailover && isCdnMediaUrl(rawDesktopUrl)
              ? toBackendOriginMediaUrl(rawDesktopUrl)
              : rawDesktopUrl;
          const mobileUrl =
            useOriginFailover && isCdnMediaUrl(rawMobileUrl)
              ? toBackendOriginMediaUrl(rawMobileUrl)
              : rawMobileUrl;
          const hasDistinctMobileImage = Boolean(slide.mobileImage && slide.image && mobileUrl !== desktopUrl);
          const disableSrcSet = Boolean(failedResponsiveIds[slide.id]);
          const retryCount = retryMap[slide.id] || 0;
          const effectiveDesktopSrc = disableSrcSet
            ? retryCount > 0
              ? `${desktopUrl}${desktopUrl.includes("?") ? "&" : "?"}_r=${retryCount}`
              : desktopUrl
            : buildOptimizedMediaSrc(desktopUrl, 1200);

          const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
            if (isCdnMediaUrl(e.currentTarget.currentSrc || desktopUrl)) {
              markCdnHostHealthy();
            }
          };

          const handleImgError = () => {
            if (!useOriginFailover && (isCdnMediaUrl(rawDesktopUrl) || isCdnMediaUrl(rawMobileUrl))) {
              reportCdnImageFailure();
              setUseOriginFailover(true);
              return;
            }
            if (!disableSrcSet) {
              setFailedResponsiveIds((prev) => ({ ...prev, [slide.id]: true }));
            } else if (retryCount < 2) {
              setTimeout(() => {
                setRetryMap((prev) => ({ ...prev, [slide.id]: (prev[slide.id] || 0) + 1 }));
              }, 750 * (retryCount + 1));
            }
          };

          const imgClassName = isCardVariant
            ? "block w-full h-full object-cover object-center"
            : isActive
            ? "block w-full h-auto max-w-full"
            : "block w-full h-full object-contain";

          return (
            <div
              key={slide.id}
              className={`w-full transition-opacity duration-500 ease-in-out ${
                isCardVariant
                  ? `absolute inset-0 h-full ${
                      isActive ? "opacity-100 z-10" : "opacity-0 pointer-events-none z-0"
                    }`
                  : isActive
                  ? "relative opacity-100 z-10"
                  : "absolute inset-0 opacity-0 pointer-events-none z-0"
              }`}
              aria-hidden={!isActive}
            >
              {hasDistinctMobileImage ? (
                <picture className="block w-full h-full">
                  <source
                    media="(max-width: 639px)"
                    srcSet={
                      disableSrcSet
                        ? mobileUrl
                        : buildResponsiveMediaSrcSet(mobileUrl, "hero") || mobileUrl
                    }
                    sizes="100vw"
                  />
                  <img
                    src={effectiveDesktopSrc}
                    srcSet={disableSrcSet ? undefined : buildResponsiveMediaSrcSet(desktopUrl, "hero")}
                    sizes="100vw"
                    alt={slide.title || `Slide ${index + 1}`}
                    className={imgClassName}
                    loading={index === 0 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    decoding={index === 0 ? "sync" : "async"}
                    onLoad={handleImgLoad}
                    onError={handleImgError}
                  />
                </picture>
              ) : (
                <img
                  src={effectiveDesktopSrc}
                  srcSet={disableSrcSet ? undefined : buildResponsiveMediaSrcSet(desktopUrl, "hero")}
                  sizes="100vw"
                  alt={slide.title || `Slide ${index + 1}`}
                  className={imgClassName}
                  loading={index === 0 ? "eager" : "lazy"}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  decoding={index === 0 ? "sync" : "async"}
                  onLoad={handleImgLoad}
                  onError={handleImgError}
                />
              )}

              {/* Clickable full-banner link for image-only slides that specify a destination link */}
              {!slide.title && !slide.description && !slide.buttonText && slide.buttonLink && (
                <Link
                  href={slide.buttonLink}
                  aria-label={`Banner ${index + 1}`}
                  className="absolute inset-0 z-10 block"
                  onClick={() => {
                    const targetId =
                      slide.bannerId ||
                      (slide.id && slide.id.length > 10 ? slide.id : undefined);
                    if (targetId) {
                      bannersApi.click(targetId).catch(() => {});
                    }
                  }}
                />
              )}

              {/* Subtle overlay for text visibility in both light and dark modes */}
              {(slide.title || slide.description || slide.buttonText) && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/35 to-black/20 pointer-events-none" />
              )}

              {/* Text Content Overlay — Scales cleanly with shrunk banners */}
              {(slide.title || slide.description || slide.buttonText) && (
                <div
                  className={`absolute inset-0 flex items-center px-9 sm:px-14 md:px-16 py-2 sm:py-4 ${
                    slide.textPosition === "left"
                      ? "justify-start text-left"
                      : slide.textPosition === "right"
                      ? "justify-end text-right"
                      : "justify-center text-center"
                  }`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-xl md:max-w-2xl ${
                      slide.textPosition === "center" || !slide.textPosition
                        ? "mx-auto text-center"
                        : ""
                    }`}
                  >
                    {slide.title && (
                      <h2 className="text-sm xs:text-base sm:text-2xl md:text-4xl lg:text-5xl xl:text-6xl font-extrabold text-white mb-0.5 sm:mb-2 md:mb-3 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] leading-tight line-clamp-2">
                        {slide.title}
                      </h2>
                    )}
                    {slide.description && (
                      <p
                        className={`text-[10px] xs:text-xs sm:text-sm md:text-base lg:text-xl text-white/95 font-medium mb-1.5 sm:mb-3 md:mb-5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)] line-clamp-1 sm:line-clamp-2 md:line-clamp-3 max-w-xl ${
                          slide.textPosition === "center" || !slide.textPosition ? "mx-auto" : ""
                        }`}
                      >
                        {slide.description}
                      </p>
                    )}
                    {slide.buttonText && slide.buttonLink && (
                      <Button
                        size="sm"
                        className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-[10px] xs:text-xs sm:text-sm md:text-base lg:text-lg font-bold h-6 xs:h-7 sm:h-9 md:h-11 lg:h-13 px-3 xs:px-4 sm:px-6 md:px-8 rounded-full shadow-xl hover:shadow-2xl transition-all hover:scale-105 active:scale-95 touch-manipulation"
                        style={{
                          WebkitTapHighlightColor: "transparent",
                          touchAction: "manipulation",
                        }}
                        asChild
                      >
                        <Link
                          href={slide.buttonLink}
                          onClick={() => {
                            const targetId =
                              slide.bannerId ||
                              (slide.id && slide.id.length > 10 ? slide.id : undefined);
                            if (targetId) {
                              bannersApi.click(targetId).catch(() => {});
                            }
                          }}
                        >
                          {slide.buttonText}
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Navigation Arrows - Translucent sleek pills */}
      {slides.length > 1 && (
        <>
          <Button
            variant="ghost"
            size="icon"
            className="absolute left-1.5 sm:left-3 md:left-4 top-1/2 -translate-y-1/2 opacity-75 md:opacity-0 group-hover:opacity-100 hover:opacity-100 transition-all bg-black/40 hover:bg-black/70 text-white backdrop-blur-md border border-white/20 rounded-full size-7 sm:size-9 md:size-10 active:scale-95 touch-manipulation shadow-md z-20 cursor-pointer"
            style={{
              WebkitTapHighlightColor: 'transparent',
              touchAction: 'manipulation',
            }}
            onClick={goToPrevious}
            aria-label="Previous slide"
          >
            <ChevronLeft className="size-3.5 sm:size-5 text-white" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-1.5 sm:right-3 md:right-4 top-1/2 -translate-y-1/2 opacity-75 md:opacity-0 group-hover:opacity-100 hover:opacity-100 transition-all bg-black/40 hover:bg-black/70 text-white backdrop-blur-md border border-white/20 rounded-full size-7 sm:size-9 md:size-10 active:scale-95 touch-manipulation shadow-md z-20 cursor-pointer"
            style={{
              WebkitTapHighlightColor: 'transparent',
              touchAction: 'manipulation',
            }}
            onClick={goToNext}
            aria-label="Next slide"
          >
            <ChevronRight className="size-3.5 sm:size-5 text-white" />
          </Button>

          {/* Dots Navigation */}
          <div className="absolute bottom-2 sm:bottom-3 md:bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-1 sm:gap-1.5 md:gap-2 px-2 sm:px-2.5 py-1 bg-black/25 backdrop-blur-xs rounded-full z-20">
            {slides.map((_, index) => (
              <button
                key={index}
                onClick={() => goToSlide(index)}
                className={`transition-all duration-300 rounded-full touch-manipulation active:scale-90 cursor-pointer ${
                  index === currentSlide
                    ? "w-4 sm:w-6 md:w-8 h-1 sm:h-1.5 bg-[var(--primary-color)]"
                    : "w-1.5 sm:w-2 h-1 sm:h-1.5 bg-white/60 hover:bg-white/95"
                }`}
                style={{
                  WebkitTapHighlightColor: 'transparent',
                  touchAction: 'manipulation',
                }}
                aria-label={`Go to slide ${index + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}


