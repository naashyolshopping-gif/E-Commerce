"use client";

import Link from "next/link";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { ArrowRight, ExternalLink } from "lucide-react";
import { ImageWithFallback } from "./figma/ImageWithFallback";

export interface Ad {
  id: string;
  title: string;
  description: string;
  image: string;
  buttonText: string;
  buttonLink: string;
  discount?: string;
  externalLink?: boolean;
  backgroundColor?: string;
  textColor?: string;
  type: "hero" | "banner" | "square" | "wide" | string;
}

interface AdBannerProps {
  ads: Ad[];
  className?: string;
}

export function AdBanner({ ads, className = "" }: AdBannerProps) {
  const heroAds = ads.filter((ad) => ad.type === "hero");
  const bannerAds = ads.filter((ad) => ad.type === "banner");
  const squareAds = ads.filter((ad) => ad.type === "square");
  const wideAds = ads.filter((ad) => ad.type === "wide");
  const otherAds = ads.filter(
    (ad) => !["hero", "banner", "square", "wide"].includes(ad.type)
  );

  return (
    <div className={`space-y-8 ${className}`}>
      {/* Hero Ads - Full Card Image with Dark Tint */}
      {heroAds.length > 0 && (
        <div className="space-y-6">
          {heroAds.map((ad) => (
            <AdBannerCard key={ad.id} ad={ad} />
          ))}
        </div>
      )}

      {/* Banner Ads */}
      {bannerAds.length > 0 && (
        <div className="grid grid-cols-1 gap-6">
          {bannerAds.map((ad) => (
            <AdBannerCard key={ad.id} ad={ad} />
          ))}
        </div>
      )}

      {/* Square Ads Grid - 2 columns */}
      {squareAds.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {squareAds.map((ad) => (
            <AdBannerCard key={ad.id} ad={ad} />
          ))}
        </div>
      )}

      {/* Wide Ads */}
      {wideAds.length > 0 && (
        <div className="space-y-4">
          {wideAds.map((ad) => (
            <AdBannerCard key={ad.id} ad={ad} />
          ))}
        </div>
      )}

      {/* Fallback for any custom type */}
      {otherAds.length > 0 && (
        <div className="space-y-6">
          {otherAds.map((ad) => (
            <AdBannerCard key={ad.id} ad={{ ...ad, type: "hero" }} />
          ))}
        </div>
      )}
    </div>
  );
}

interface AdBannerCardProps {
  ad: Ad;
  className?: string;
}

function resolveBannerBgClass(bg?: string, fallback = "bg-gradient-to-r from-slate-900 via-slate-800 to-orange-600") {
  const raw = (bg || "").trim();
  if (!raw) return fallback;
  if (raw.includes("bg-gradient") || raw.includes("bg-")) return raw;
  if (raw.includes("from-") || raw.includes("to-")) return `bg-gradient-to-r ${raw}`;
  return fallback;
}

function AdBannerCard({ ad, className = "" }: AdBannerCardProps) {
  const heroBg = resolveBannerBgClass(
    ad.backgroundColor,
    "bg-gradient-to-r from-slate-900 via-slate-800 to-orange-700"
  );
  const bannerBg = resolveBannerBgClass(
    ad.backgroundColor,
    "bg-gradient-to-r from-purple-700 via-indigo-700 to-pink-600"
  );
  const squareBg = resolveBannerBgClass(
    ad.backgroundColor,
    "bg-gradient-to-br from-blue-700 to-cyan-700"
  );
  const wideBg = resolveBannerBgClass(
    ad.backgroundColor,
    "bg-gradient-to-r from-emerald-700 to-teal-700"
  );

  const hasImage = Boolean(ad.image && ad.image.trim());

  const renderCtaButton = (btnClass: string) => (
    <Button
      size="default"
      className={btnClass}
      asChild={!ad.externalLink}
    >
      {ad.externalLink ? (
        <a href={ad.buttonLink} target="_blank" rel="noopener noreferrer">
          {ad.buttonText || "Shop Now"}
          <ExternalLink className="size-4 sm:size-5 ml-2 inline" />
        </a>
      ) : (
        <Link href={ad.buttonLink || "/all-products"}>
          {ad.buttonText || "Shop Now"}
          <ArrowRight className="size-4 sm:size-5 ml-2 inline" />
        </Link>
      )}
    </Button>
  );

  return (
    <>
      {ad.type === "hero" && (
        <div
          className={`group relative overflow-hidden rounded-2xl sm:rounded-3xl shadow-2xl min-h-[260px] sm:min-h-[340px] lg:min-h-[420px] flex items-center ${
            !hasImage ? heroBg : "bg-slate-950"
          } ${className}`}
        >
          {/* Full-Card Edge-to-Edge Background Image */}
          {hasImage && (
            <div className="absolute inset-0 z-0">
              <ImageWithFallback
                src={ad.image}
                alt={ad.title}
                className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              {/* Rich Dark Gradient Tint for Crisp Text Readability */}
              <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/55 to-black/25" />
            </div>
          )}

          <div className="relative z-10 w-full max-w-2xl p-6 sm:p-10 lg:p-16 flex flex-col justify-center space-y-3 sm:space-y-4 md:space-y-5 text-left items-start">
            {ad.discount && (
              <Badge className="w-fit bg-[var(--primary-color)] text-white hover:bg-orange-600 border-0 text-xs sm:text-sm md:text-base px-3 sm:px-4 py-1 sm:py-1.5 font-bold shadow-md rounded-full">
                {ad.discount}
              </Badge>
            )}
            <h2
              className={`text-2xl sm:text-4xl lg:text-5xl font-extrabold leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] ${
                ad.textColor || "text-white"
              }`}
            >
              {ad.title}
            </h2>
            {ad.description && (
              <p
                className={`text-sm sm:text-base md:text-lg lg:text-xl leading-relaxed max-w-xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)] ${
                  ad.textColor || "text-white/95"
                }`}
              >
                {ad.description}
              </p>
            )}
            <div className="pt-2">
              {renderCtaButton(
                "bg-white text-[var(--primary-color)] hover:bg-orange-50 text-sm sm:text-base md:text-lg h-11 sm:h-12 lg:h-14 px-6 sm:px-8 shadow-xl font-bold rounded-full transition-transform hover:scale-105"
              )}
            </div>
          </div>
        </div>
      )}

      {ad.type === "banner" && (
        <Card
          className={`group relative overflow-hidden rounded-2xl sm:rounded-3xl shadow-xl hover:shadow-2xl transition-shadow min-h-[240px] sm:min-h-[320px] flex items-center border-0 ${
            !hasImage ? bannerBg : "bg-slate-950"
          } ${className}`}
        >
          {hasImage && (
            <div className="absolute inset-0 z-0">
              <ImageWithFallback
                src={ad.image}
                alt={ad.title}
                className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/55 to-black/25" />
            </div>
          )}

          <div className="relative z-10 w-full max-w-2xl p-6 sm:p-10 md:p-12 flex flex-col justify-center space-y-3 sm:space-y-4 text-left items-start">
            {ad.discount && (
              <Badge className="w-fit bg-[var(--primary-color)] text-white hover:bg-orange-600 border-0 font-bold text-xs sm:text-sm px-3 py-1 rounded-full shadow-md">
                {ad.discount}
              </Badge>
            )}
            <h3
              className={`text-2xl sm:text-3xl md:text-4xl font-extrabold leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] ${
                ad.textColor || "text-white"
              }`}
            >
              {ad.title}
            </h3>
            <p
              className={`text-sm sm:text-base md:text-lg max-w-xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)] ${
                ad.textColor || "text-white/95"
              }`}
            >
              {ad.description}
            </p>
            <div className="pt-1">
              {renderCtaButton(
                "bg-white text-[var(--primary-color)] hover:bg-orange-50 shadow-xl h-10 sm:h-12 px-6 sm:px-7 text-sm sm:text-base font-bold rounded-full transition-transform hover:scale-105"
              )}
            </div>
          </div>
        </Card>
      )}

      {ad.type === "square" && (
        <Card
          className={`relative overflow-hidden group hover:shadow-2xl transition-all hover:scale-[1.01] rounded-2xl sm:rounded-3xl border-0 shadow-xl min-h-[280px] sm:min-h-[340px] flex flex-col justify-end ${
            !hasImage ? squareBg : "bg-slate-950"
          } ${className}`}
        >
          {hasImage && (
            <div className="absolute inset-0 z-0">
              <ImageWithFallback
                src={ad.image}
                alt={ad.title}
                className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/20" />
            </div>
          )}

          <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-end h-full space-y-3 sm:space-y-4">
            {ad.discount && (
              <Badge className="w-fit bg-[var(--primary-color)] text-white hover:bg-orange-600 border-0 font-bold text-xs sm:text-sm px-3 py-1 rounded-full shadow-md">
                {ad.discount}
              </Badge>
            )}
            <h3
              className={`text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] ${
                ad.textColor || "text-white"
              }`}
            >
              {ad.title}
            </h3>
            <p
              className={`text-sm sm:text-base leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)] ${
                ad.textColor || "text-white/95"
              }`}
            >
              {ad.description}
            </p>
            <div className="pt-2">
              {renderCtaButton(
                "bg-white text-[var(--primary-color)] hover:bg-orange-50 shadow-xl h-10 sm:h-11 px-5 sm:px-6 text-sm sm:text-base font-bold rounded-full"
              )}
            </div>
          </div>
        </Card>
      )}

      {ad.type === "wide" && (
        <Card
          className={`relative overflow-hidden group hover:shadow-xl transition-all rounded-2xl sm:rounded-3xl border-0 shadow-lg min-h-[200px] sm:min-h-[240px] flex items-center ${
            !hasImage ? wideBg : "bg-slate-950"
          } ${className}`}
        >
          {hasImage && (
            <div className="absolute inset-0 z-0">
              <ImageWithFallback
                src={ad.image}
                alt={ad.title}
                className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/55 to-black/25" />
            </div>
          )}

          <div className="relative z-10 w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 p-6 sm:p-8 md:p-10">
            <div className="flex-1 space-y-2 sm:space-y-3 text-left max-w-2xl">
              {ad.discount && (
                <Badge className="bg-[var(--primary-color)] text-white hover:bg-orange-600 border-0 font-bold text-xs sm:text-sm px-3 py-1 rounded-full shadow-md">
                  {ad.discount}
                </Badge>
              )}
              <h3
                className={`text-xl sm:text-3xl font-extrabold drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] ${
                  ad.textColor || "text-white"
                }`}
              >
                {ad.title}
              </h3>
              <p
                className={`text-sm sm:text-base md:text-lg drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)] ${
                  ad.textColor || "text-white/95"
                }`}
              >
                {ad.description}
              </p>
            </div>
            <div className="shrink-0">
              {renderCtaButton(
                "bg-white text-[var(--primary-color)] hover:bg-orange-50 shadow-xl h-10 sm:h-12 px-6 text-sm sm:text-base font-bold rounded-full w-full sm:w-auto"
              )}
            </div>
          </div>
        </Card>
      )}
    </>
  );
}
