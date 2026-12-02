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

  return (
    <div className={`space-y-8 ${className}`}>
      {/* Hero Ads - Full Width Large */}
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

  const content = (
    <>
      {ad.type === "hero" && (
        <div
          className={`relative overflow-hidden rounded-2xl shadow-2xl ${heroBg} ${className}`}
          style={{
            backgroundColor: "#0f172a",
            backgroundImage: "linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #c2410c 100%)",
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 lg:gap-8 items-center p-4 sm:p-8 lg:p-14">
            <div className="flex flex-col justify-center space-y-2.5 sm:space-y-4 md:space-y-6 text-center lg:text-left items-center lg:items-start">
              {ad.discount && (
                <Badge className="w-fit bg-white text-[var(--primary-color)] hover:bg-white border-0 text-[10px] sm:text-sm md:text-base px-2.5 sm:px-4 py-0.5 sm:py-1.5 font-bold shadow-sm">
                  {ad.discount}
                </Badge>
              )}
              <h2
                className={`text-lg xs:text-xl sm:text-3xl lg:text-5xl font-bold leading-tight drop-shadow-sm ${
                  ad.textColor || "text-white"
                }`}
              >
                {ad.title}
              </h2>
              {ad.description && (
                <p
                  className={`text-xs sm:text-sm md:text-base lg:text-xl leading-relaxed max-w-lg line-clamp-2 sm:line-clamp-none ${
                    ad.textColor || "text-white/90"
                  }`}
                >
                  {ad.description}
                </p>
              )}
              <div className="pt-1">
                <Button
                  size="default"
                  className="bg-white text-[var(--primary-color)] hover:bg-orange-50 text-xs sm:text-sm md:text-base h-9 sm:h-12 lg:h-14 px-4 sm:px-7 shadow-lg font-semibold rounded-xl"
                  asChild={!ad.externalLink}
                >
                  {ad.externalLink ? (
                    <a
                      href={ad.buttonLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {ad.buttonText || "Shop Now"}
                      <ExternalLink className="size-4 sm:size-5 ml-2 inline" />
                    </a>
                  ) : (
                    <Link href={ad.buttonLink || "#"}>
                      {ad.buttonText || "Shop Now"}
                      <ArrowRight className="size-4 sm:size-5 ml-2 inline" />
                    </Link>
                  )}
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-center w-full max-w-xs sm:max-w-sm lg:max-w-none mx-auto order-first lg:order-last">
              <div className="relative w-full">
                <div className="absolute inset-0 bg-background/10 rounded-2xl blur-xl"></div>
                <ImageWithFallback
                  src={ad.image}
                  alt={ad.title}
                  className="relative rounded-2xl shadow-xl max-h-40 xs:max-h-48 sm:max-h-72 lg:max-h-96 w-full object-cover border-2 sm:border-4 border-white/20"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {ad.type === "banner" && (
        <Card
          className={`relative overflow-hidden shadow-xl hover:shadow-2xl transition-shadow ${bannerBg} border-0 ${className}`}
          style={{
            backgroundColor: "#312e81",
            backgroundImage: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #db2777 100%)",
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-[1fr,auto] gap-5 sm:gap-6 items-center p-5 sm:p-8 md:p-10">
            <div className="flex flex-col justify-center space-y-3 sm:space-y-4 text-center md:text-left items-center md:items-start">
              {ad.discount && (
                <Badge className="w-fit bg-white text-purple-600 hover:bg-white border-0 font-bold text-xs sm:text-sm px-2.5 sm:px-3 py-1">
                  {ad.discount}
                </Badge>
              )}
              <h3
                className={`text-lg xs:text-xl sm:text-2xl md:text-4xl font-bold leading-tight ${
                  ad.textColor || "text-white"
                }`}
              >
                {ad.title}
              </h3>
              <p
                className={`text-xs sm:text-sm md:text-base lg:text-lg max-w-lg ${
                  ad.textColor || "text-white/90"
                }`}
              >
                {ad.description}
              </p>
              <div>
                <Button
                  size="default"
                  className="bg-background text-foreground hover:bg-muted shadow-lg h-9 sm:h-11 md:h-12 px-4 sm:px-6 text-xs sm:text-sm md:text-base font-semibold rounded-xl"
                  asChild={!ad.externalLink}
                >
                  {ad.externalLink ? (
                    <a
                      href={ad.buttonLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {ad.buttonText || "Shop Now"}
                      <ExternalLink className="size-4 ml-2 inline" />
                    </a>
                  ) : (
                    <Link href={ad.buttonLink || "#"}>
                      {ad.buttonText || "Shop Now"}
                      <ArrowRight className="size-4 ml-2 inline" />
                    </Link>
                  )}
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-center md:justify-end w-full max-w-xs md:max-w-none mx-auto">
              <ImageWithFallback
                src={ad.image}
                alt={ad.title}
                className="rounded-xl max-h-48 sm:max-h-64 w-auto max-w-full object-cover shadow-xl border-2 sm:border-4 border-white/20"
              />
            </div>
          </div>
        </Card>
      )}

      {ad.type === "square" && (
        <Card
          className={`relative overflow-hidden group hover:shadow-2xl transition-all hover:scale-[1.02] ${squareBg} border-0 shadow-xl ${className}`}
          style={{
            backgroundColor: "#1d4ed8",
            backgroundImage: "linear-gradient(135deg, #1d4ed8 0%, #0284c7 100%)",
          }}
        >
          <div className="p-5 sm:p-8 flex flex-col h-full min-h-[240px] sm:min-h-[300px]">
            <div className="flex-1 space-y-3 sm:space-y-4">
              {ad.discount && (
                <Badge className="w-fit bg-white text-blue-600 hover:bg-white border-0 font-bold text-xs px-2.5 py-0.5 sm:py-1">
                  {ad.discount}
                </Badge>
              )}
              <h3
                className={`text-lg sm:text-2xl lg:text-3xl font-bold leading-tight ${
                  ad.textColor || "text-white"
                }`}
              >
                {ad.title}
              </h3>
              <p
                className={`text-xs sm:text-sm md:text-base leading-relaxed ${
                  ad.textColor || "text-white/90"
                }`}
              >
                {ad.description}
              </p>
            </div>
            <div className="flex items-end justify-between gap-3 sm:gap-4 mt-4 sm:mt-6">
              <Button
                size="default"
                className="bg-background text-foreground hover:bg-muted shadow-lg h-9 sm:h-11 px-4 sm:px-6 text-xs sm:text-sm font-semibold rounded-xl"
                asChild={!ad.externalLink}
              >
                {ad.externalLink ? (
                  <a
                    href={ad.buttonLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {ad.buttonText || "Shop Now"}
                  </a>
                ) : (
                  <Link href={ad.buttonLink || "#"}>{ad.buttonText || "Shop Now"}</Link>
                )}
              </Button>
              <ImageWithFallback
                src={ad.image}
                alt={ad.title}
                className="size-16 sm:size-24 rounded-xl object-cover shadow-lg border-2 border-white/30 shrink-0"
              />
            </div>
          </div>
        </Card>
      )}

      {ad.type === "wide" && (
        <Card
          className={`relative overflow-hidden group hover:shadow-xl transition-all ${wideBg} border-0 shadow-lg ${className}`}
          style={{
            backgroundColor: "#047857",
            backgroundImage: "linear-gradient(135deg, #047857 0%, #0d9488 100%)",
          }}
        >
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 p-4 sm:p-6 md:p-8">
            <ImageWithFallback
              src={ad.image}
              alt={ad.title}
              className="size-24 sm:size-32 rounded-xl object-cover flex-shrink-0 shadow-lg border-2 sm:border-4 border-white/30"
            />
            <div className="flex-1 space-y-2 sm:space-y-3 text-center sm:text-left">
              {ad.discount && (
                <Badge className="bg-white text-green-600 hover:bg-white border-0 font-bold text-xs px-2.5 py-0.5 sm:py-1">
                  {ad.discount}
                </Badge>
              )}
              <h3
                className={`text-lg sm:text-2xl font-bold ${
                  ad.textColor || "text-white"
                }`}
              >
                {ad.title}
              </h3>
              <p
                className={`text-xs sm:text-base ${
                  ad.textColor || "text-white/90"
                }`}
              >
                {ad.description}
              </p>
            </div>
            <Button
              size="default"
              className="bg-background text-foreground hover:bg-muted flex-shrink-0 shadow-lg h-9 sm:h-11 md:h-12 px-4 sm:px-6 text-xs sm:text-sm font-semibold rounded-xl w-full sm:w-auto"
              asChild={!ad.externalLink}
            >
              {ad.externalLink ? (
                <a
                  href={ad.buttonLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {ad.buttonText || "Shop Now"}
                </a>
              ) : (
                <Link href={ad.buttonLink || "#"}>{ad.buttonText || "Shop Now"}</Link>
              )}
            </Button>
          </div>
        </Card>
      )}
    </>
  );

  return content;
}


