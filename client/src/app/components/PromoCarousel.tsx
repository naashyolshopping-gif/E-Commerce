"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Slider from "react-slick";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";

interface PromoCard {
  id: string;
  title: string;
  description: string;
  badge: string;
  emoji: string;
  buttonText: string;
  buttonLink: string;
  offer: string;
  gradient: string;
  badgeColor: string;
}

export function PromoCarousel() {
  const promoCards: PromoCard[] = [
    {
      id: "1",
      title: "Latest Smartphones",
      description: "Upgrade to the newest models with exclusive discounts",
      badge: "Tech Deals",
      emoji: "📱",
      buttonText: "Shop Now",
      buttonLink: "/products?category=Electronics",
      offer: "20% OFF",
      gradient: "from-purple-600 to-purple-800",
      badgeColor: "text-purple-600",
    },
    {
      id: "2",
      title: "Spring Collection",
      description: "Fresh styles for the new season - Limited stock!",
      badge: "Fashion",
      emoji: "👗",
      buttonText: "Discover",
      buttonLink: "/products?category=Fashion",
      offer: "Buy 2 Get 1",
      gradient: "from-pink-500 to-rose-600",
      badgeColor: "text-pink-600",
    },
    {
      id: "3",
      title: "Home Essentials",
      description: "Upgrade your living space with quality items",
      badge: "Home",
      emoji: "🏡",
      buttonText: "Browse",
      buttonLink: "/products?category=Home",
      offer: "Free Ship",
      gradient: "from-emerald-600 to-teal-700",
      badgeColor: "text-emerald-600",
    },
    {
      id: "4",
      title: "Fitness Gear Sale",
      description: "Get fit with premium sports equipment at great prices",
      badge: "Sports",
      emoji: "⚽",
      buttonText: "Shop",
      buttonLink: "/products?category=Sports",
      offer: "30% OFF",
      gradient: "from-orange-600 to-red-600",
      badgeColor: "text-orange-600",
    },
    {
      id: "5",
      title: "Beauty Essentials",
      description: "Premium skincare and cosmetics for glowing skin",
      badge: "Beauty",
      emoji: "💄",
      buttonText: "Explore",
      buttonLink: "/products?category=Beauty",
      offer: "15% OFF",
      gradient: "from-rose-500 to-pink-600",
      badgeColor: "text-rose-600",
    },
  ];

  const [activeMobileIndex, setActiveMobileIndex] = useState(0);

  const settings = {
    dots: false,
    infinite: true,
    speed: 800,
    slidesToShow: 3,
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
          slidesToShow: 2,
          slidesToScroll: 1,
        },
      },
      {
        breakpoint: 768,
        settings: {
          slidesToShow: 1,
          slidesToScroll: 1,
          centerMode: false,
          centerPadding: "0px",
        },
      },
    ],
  };

  const renderCardContent = (card: PromoCard) => (
    <Card
      className={`relative overflow-hidden group hover:shadow-xl transition-all hover:scale-[1.01] sm:hover:scale-[1.02] bg-gradient-to-br ${card.gradient} border-0 shadow-lg h-full rounded-2xl sm:rounded-3xl`}
    >
      <div className="p-4 sm:p-6 lg:p-8 flex flex-col justify-between min-h-[190px] xs:min-h-[210px] sm:min-h-[260px] lg:min-h-[280px]">
        <div className="space-y-1.5 sm:space-y-2.5 lg:space-y-3">
          <Badge
            className={`w-fit bg-background ${card.badgeColor} hover:bg-background border-0 font-bold px-2.5 py-1 text-xs shadow-sm`}
          >
            {card.emoji} {card.badge}
          </Badge>
          <h3 className="text-xl sm:text-2xl lg:text-3xl font-bold text-inverse leading-tight line-clamp-1 sm:line-clamp-2">
            {card.title}
          </h3>
          <p className="text-xs sm:text-sm lg:text-base text-inverse/90 leading-relaxed line-clamp-2">
            {card.description}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 sm:gap-4 mt-3 sm:mt-4 pt-2.5 sm:pt-4 border-t border-white/20">
          <Button
            size="sm"
            className="bg-background text-foreground hover:bg-muted shadow-md font-semibold px-4 sm:px-5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm flex-shrink-0"
            asChild
          >
            <Link href={card.buttonLink}>{card.buttonText}</Link>
          </Button>
          <div className="text-inverse font-bold text-base sm:text-lg lg:text-xl whitespace-nowrap flex-shrink-0 text-right">
            {card.offer}
          </div>
        </div>
      </div>
    </Card>
  );

  return (
    <div className="promo-carousel-container flash-deals-carousel w-full overflow-hidden px-4 sm:px-6 lg:px-8 py-3 sm:py-6 md:py-8">
      <div className="max-w-[1600px] mx-auto">
        {/* Mobile View: Touch-friendly horizontal swipeable snap cards */}
        <div className="md:hidden">
          <div className="flex gap-3 overflow-x-auto scroll-smooth pb-3 snap-x snap-mandatory no-scrollbar -mx-4 px-4">
            {promoCards.map((card, idx) => (
              <div
                key={card.id}
                className="w-[85vw] max-w-[340px] shrink-0 snap-center"
              >
                {renderCardContent(card)}
              </div>
            ))}
          </div>
        </div>

        {/* Desktop / Tablet View: Slick Carousel */}
        <div className="hidden md:block">
          <Slider {...settings}>
            {promoCards.map((card) => (
              <div key={card.id} className="px-2 lg:px-3 py-1 sm:py-2">
                {renderCardContent(card)}
              </div>
            ))}
          </Slider>
        </div>
      </div>
    </div>
  );
}


