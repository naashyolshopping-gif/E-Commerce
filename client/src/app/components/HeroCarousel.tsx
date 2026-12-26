"use client";

import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import { bannersApi } from "@/services/api";
import { resolveMediaUrl, buildResponsiveMediaSrcSet } from "@/utils/mediaUrl";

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
}

export function HeroCarousel({ slides, autoPlayInterval = 5000 }: HeroCarouselProps) {
  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, autoPlayInterval);

    return () => clearInterval(timer);
  }, [slides.length, autoPlayInterval]);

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

  const activeSlideHasMobileImage = Boolean(slides[currentSlide]?.mobileImage);

  return (
    <div
      className={`relative w-full overflow-hidden group select-none ${
        activeSlideHasMobileImage
          ? "aspect-[4/5] sm:aspect-auto sm:h-[420px] md:h-[520px] lg:h-[600px] xl:h-[660px]"
          : "h-[230px] xs:h-[270px] sm:h-[420px] md:h-[520px] lg:h-[600px] xl:h-[660px]"
      }`}
    >
      {/* Slides */}
      <div className="relative w-full h-full">
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-all duration-700 ease-in-out ${
              index === currentSlide
                ? "opacity-100 translate-x-0 z-10"
                : index < currentSlide
                ? "opacity-0 -translate-x-full z-0"
                : "opacity-0 translate-x-full z-0"
            }`}
          >
            {slide.mobileImage ? (
              <picture className="w-full h-full">
                <source
                  media="(max-width: 640px)"
                  srcSet={buildResponsiveMediaSrcSet(resolveMediaUrl(slide.mobileImage)) || resolveMediaUrl(slide.mobileImage)}
                  sizes="100vw"
                />
                <img
                  src={resolveMediaUrl(slide.image)}
                  srcSet={buildResponsiveMediaSrcSet(resolveMediaUrl(slide.image))}
                  sizes="100vw"
                  alt={slide.title || `Slide ${index + 1}`}
                  className="w-full h-full object-cover object-center"
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                />
              </picture>
            ) : (
              <img
                src={resolveMediaUrl(slide.image)}
                srcSet={buildResponsiveMediaSrcSet(resolveMediaUrl(slide.image))}
                sizes="100vw"
                alt={slide.title || `Slide ${index + 1}`}
                className="w-full h-full object-cover object-center"
                loading={index === 0 ? "eager" : "lazy"}
                decoding="async"
              />
            )}
            
            {/* Overlay for better text visibility in both light and dark modes */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/30" />

            {/* Text Content Overlay */}
            {(slide.title || slide.description || slide.buttonText) && (
              <div
                className={`absolute inset-0 flex items-center px-4 sm:px-6 lg:px-8 ${
                  slide.textPosition === "left"
                    ? "justify-start text-left"
                    : slide.textPosition === "right"
                    ? "justify-end text-right"
                    : "justify-center text-center"
                }`}
              >
                <div
                  className={`max-w-xl md:max-w-2xl ${
                    slide.textPosition === "center" ? "mx-auto text-center" : ""
                  }`}
                >
                  {slide.title && (
                    <h2 className="text-2xl xs:text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-white mb-2 sm:mb-3 md:mb-4 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] leading-tight line-clamp-2 sm:line-clamp-3">
                      {slide.title}
                    </h2>
                  )}
                  {slide.description && (
                    <p
                      className={`text-sm sm:text-base md:text-lg lg:text-xl text-white/95 font-medium mb-3.5 sm:mb-5 md:mb-6 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)] line-clamp-2 sm:line-clamp-3 max-w-xl ${
                        slide.textPosition === "center" || !slide.textPosition ? "mx-auto" : ""
                      }`}
                    >
                      {slide.description}
                    </p>
                  )}
                  {slide.buttonText && slide.buttonLink && (
                    <Button
                      size="sm"
                      className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-sm sm:text-base md:text-lg font-bold h-10 sm:h-11 md:h-12 lg:h-14 px-5 sm:px-6 md:px-8 rounded-full shadow-xl hover:shadow-2xl transition-all hover:scale-105 active:scale-95 touch-manipulation"
                      style={{
                        WebkitTapHighlightColor: 'transparent',
                        touchAction: 'manipulation',
                      }}
                      asChild
                    >
                      <Link
                        href={slide.buttonLink}
                        onClick={() => {
                          const targetId = slide.bannerId || (slide.id && slide.id.length > 10 ? slide.id : undefined);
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
        ))}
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


