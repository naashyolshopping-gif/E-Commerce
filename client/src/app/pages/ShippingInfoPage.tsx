"use client";

import { useEffect, useState } from "react";
import { Truck, Package, MapPin, Clock, DollarSign, Globe } from "lucide-react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Separator } from "../components/ui/separator";
import { cmsApi } from "../../services/api";
import { CmsRichContent } from "../components/CmsRichContent";

interface CmsPageData {
  title?: string;
  metaDescription?: string;
  content?: string;
  status?: string;
  updatedAt?: string;
  showBanner?: boolean;
  bannerTitle?: string;
  bannerSubtitle?: string;
}

export function ShippingInfoPage() {
  const [cmsPage, setCmsPage] = useState<CmsPageData | null>(null);
  const [cmsLoading, setCmsLoading] = useState(true);

  useEffect(() => {
    cmsApi
      .getPage("shipping-info")
      .then((data) => {
        if (data && data.status !== "Draft") {
          setCmsPage(data);
        }
      })
      .catch(() => {
        // Fallback to built-in layout when CMS page is unavailable
      })
      .finally(() => setCmsLoading(false));
  }, []);

  const shippingMethods = [
    {
      name: "Standard Shipping",
      icon: Package,
      price: "AED 10.00",
      freeThreshold: "AED 100+",
      time: "2-4 business days",
      description: "Reliable UAE delivery with tracking included",
      features: ["Tracking included", "Doorstep delivery across UAE", "Insured up to AED 500"],
    },
    {
      name: "Express Shipping",
      icon: Truck,
      price: "AED 25.00",
      freeThreshold: "AED 250+",
      time: "1-2 business days",
      description: "Fast priority delivery for urgent orders",
      features: ["Priority processing", "Real-time tracking", "Insured up to AED 1,000"],
    },
    {
      name: "Same-Day / Next-Day",
      icon: Clock,
      price: "AED 45.00",
      freeThreshold: "N/A",
      time: "Within 24 hours",
      description: "Rapid delivery for time-sensitive orders in major UAE cities",
      features: ["Priority courier dispatch", "Signature confirmation", "Insured up to AED 2,000"],
    },
  ];

  const shippingRegions = [
    {
      region: "Dubai & Sharjah",
      standard: "1-2 days",
      express: "Next day",
      overnight: "Same day",
    },
    {
      region: "Abu Dhabi, Ajman, RAK, Fujairah & UAQ",
      standard: "2-4 days",
      express: "1-2 days",
      overnight: "Next day",
    },
    {
      region: "GCC Countries (KSA, Oman, Kuwait, Bahrain, Qatar)",
      standard: "4-7 days",
      express: "2-4 days",
      overnight: "Not Available",
    },
  ];

  const lastUpdated = cmsPage?.updatedAt
    ? new Date(cmsPage.updatedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return (
    <div className="min-h-screen bg-muted dark:bg-transparent">
      {/* Header */}
      <div className="bg-background dark:bg-card/40 border-b border-border">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-12 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-lg flex items-center justify-center shrink-0">
              <Truck className="size-6 text-white" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              {cmsPage?.title || "Shipping Information"}
            </h1>
          </div>
          <p className="text-lg text-muted-foreground max-w-3xl">
            {cmsPage?.metaDescription ||
              "We offer multiple shipping options to get your order to you quickly and safely across the UAE and GCC. All orders include tracking and insurance."}
          </p>
          {lastUpdated && (
            <p className="text-sm text-muted-foreground mt-3">Last updated: {lastUpdated}</p>
          )}
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
        {/* Editable Highlight Banner (CMS-managed) */}
        {(() => {
          const showBanner = cmsPage ? cmsPage.showBanner !== false : true;
          const bannerTitle =
            cmsPage && cmsPage.bannerTitle !== undefined
              ? cmsPage.bannerTitle.trim()
              : "Free Standard Shipping";
          const bannerSubtitle =
            cmsPage && cmsPage.bannerSubtitle !== undefined
              ? cmsPage.bannerSubtitle.trim()
              : "On all eligible orders over AED 100 across the UAE";
          if (!showBanner || (!bannerTitle && !bannerSubtitle)) return null;
          return (
            <Card className="mb-12 p-8 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 text-white border-0">
              <div className="flex items-center justify-center gap-4 flex-wrap">
                <DollarSign className="size-8 text-white shrink-0" />
                <div className="text-center sm:text-left">
                  {bannerTitle && (
                    <h2 className="text-2xl font-bold text-white mb-1">{bannerTitle}</h2>
                  )}
                  {bannerSubtitle && (
                    <p className="text-lg text-white/90">{bannerSubtitle}</p>
                  )}
                </div>
              </div>
            </Card>
          );
        })()}

        {cmsLoading ? (
          <div className="space-y-4">
            <div className="h-32 rounded-xl bg-background/60 animate-pulse border border-border" />
            <div className="h-44 rounded-xl bg-background/60 animate-pulse border border-border" />
          </div>
        ) : cmsPage?.content ? (
          <CmsRichContent content={cmsPage.content} />
        ) : (
          <>
            {/* Fallback Shipping Methods */}
            <div className="mb-16">
              <h2 className="text-2xl font-bold text-foreground mb-6">Shipping Methods</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {shippingMethods.map((method, index) => {
                  const Icon = method.icon;
                  return (
                    <Card key={index} className="p-6">
                      <div className="mb-4">
                        <Icon className="size-10 text-[var(--primary-color)] mb-3" />
                        <h3 className="text-xl font-bold text-foreground mb-2">{method.name}</h3>
                        <p className="text-muted-foreground mb-3">{method.description}</p>
                      </div>
                      <div className="space-y-2 mb-4">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Cost:</span>
                          <span className="font-semibold text-foreground">{method.price}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Free on:</span>
                          <Badge className="bg-green-600 hover:bg-green-600 text-white">
                            {method.freeThreshold}
                          </Badge>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Delivery:</span>
                          <span className="font-semibold text-foreground">{method.time}</span>
                        </div>
                      </div>
                      <Separator className="my-4" />
                      <ul className="space-y-2">
                        {method.features.map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm text-muted-foreground">
                            <span className="text-green-600 dark:text-green-400 mt-0.5">✓</span>
                            {feature}
                          </li>
                        ))}
                      </ul>
                    </Card>
                  );
                })}
              </div>
            </div>

            {/* Shipping Times by Region */}
            <div className="mb-16">
              <h2 className="text-2xl font-bold text-foreground mb-6">Estimated Delivery Times</h2>
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">Region</th>
                        <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">Standard</th>
                        <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">Express</th>
                        <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">Priority</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y dark:divide-gray-800">
                      {shippingRegions.map((region, index) => (
                        <tr key={index}>
                          <td className="px-6 py-4 font-medium text-foreground">{region.region}</td>
                          <td className="px-6 py-4 text-muted-foreground">{region.standard}</td>
                          <td className="px-6 py-4 text-muted-foreground">{region.express}</td>
                          <td className="px-6 py-4 text-muted-foreground">{region.overnight}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Processing & Tracking */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="p-6">
                <Clock className="size-10 text-[var(--primary-color)] mb-4" />
                <h3 className="text-xl font-bold text-foreground mb-3">Order Processing</h3>
                <p className="text-muted-foreground">
                  All orders are processed within 24 hours on business days. Once shipped, you will receive tracking information immediately.
                </p>
              </Card>
              <Card className="p-6">
                <MapPin className="size-10 text-[var(--primary-color)] mb-4" />
                <h3 className="text-xl font-bold text-foreground mb-3">Package Tracking</h3>
                <p className="text-muted-foreground">
                  Track your package anytime through My Orders or our Track Order portal with live delivery updates.
                </p>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
