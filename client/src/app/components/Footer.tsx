"use client";

import Link from "next/link";
import {
  Facebook,
  Twitter,
  Instagram,
  Youtube,
  Mail,
  Phone,
  MapPin,
  ExternalLink,
} from "lucide-react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Separator } from "./ui/separator";
import { toast } from "sonner";
import { useState, useEffect } from "react";

import { homePageApi, settingsApi, supportTicketsApi } from "@/services/api";
import { resolveMediaUrl } from "@/utils/mediaUrl";

export function Footer() {
  const currentYear = new Date().getFullYear();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [unreadSupportCount, setUnreadSupportCount] = useState<number>(0);
  const [footerSettings, setFooterSettings] = useState<any>({
    // Newsletter
    showNewsletter: true,
    newsletterTitle: "📧 Subscribe to Our Newsletter",
    newsletterSubtitle: "Get the latest deals and exclusive offers delivered to your inbox",
    newsletterPlaceholder: "Enter your email",
    newsletterButton: "Subscribe",

    // Logo & About
    logo: "",
    showLogo: true,
    about: "Your trusted marketplace for premium products. Quality guaranteed, delivered with care.",
    showAbout: true,

    // Social
    showSocial: true,
    facebook: "https://facebook.com",
    showFacebook: true,
    twitter: "https://twitter.com",
    showTwitter: true,
    instagram: "https://instagram.com",
    showInstagram: true,
    youtube: "https://youtube.com",
    showYoutube: true,

    // Quick Links
    showQuickLinks: true,
    quickLinksTitle: "Quick Links",
    quickLinks: [
      { id: "ql-1", label: "Shop All Products", url: "/all-products", show: true },
      { id: "ql-2", label: "My Account", url: "/account", show: true },
      { id: "ql-3", label: "Track Order", url: "/orders", show: true },
      { id: "ql-4", label: "Wishlist", url: "/wishlist", show: true },
      { id: "ql-5", label: "Rewards Program", url: "/account?tab=rewards", show: true },
    ],

    // Customer Service
    showCustomerService: true,
    customerServiceTitle: "Customer Service",
    customerServiceLinks: [
      { id: "cs-1", label: "Help Center", url: "/help-center", show: true },
      { id: "cs-2", label: "Blog & Guides", url: "/blog", show: true },
      { id: "cs-3", label: "Shipping Info", url: "/shipping-info", show: true },
      { id: "cs-4", label: "Returns & Refunds", url: "/returns-refunds", show: true },
      { id: "cs-5", label: "Privacy Policy", url: "/privacy-policy", show: true },
      { id: "cs-6", label: "Terms & Conditions", url: "/terms-conditions", show: true },
    ],

    // Contact
    showContact: true,
    contactTitle: "Contact Us",
    address: "Apartment 1402, Boulevard Plaza Tower 1",
    showAddress: true,
    phone: "+1 (555) 123-45690",
    showPhone: true,
    email: "support@naashyol.com",
    showEmail: true,

    // Bottom Bar & Developer Credit
    showBottomBar: true,
    credit: "Designed and Developed by SciPy Technologies",
    showCredit: true,
    copyright: "NAASHYOL. All rights reserved.",
    showCopyright: true,
    showBottomLinks: true,
    bottomLinks: [
      { id: "bl-1", label: "Privacy", url: "/privacy-policy", show: true },
      { id: "bl-2", label: "Terms", url: "/terms-conditions", show: true },
      { id: "bl-3", label: "Help", url: "/help-center", show: true },
    ],
  });

  useEffect(() => {
    const checkUnread = () => {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      if (!token) {
        setUnreadSupportCount(0);
        return;
      }
      supportTicketsApi
        .getUnreadCount()
        .then((res) => {
          if (res && typeof res.unreadCount === "number") {
            setUnreadSupportCount(res.unreadCount);
          }
        })
        .catch(() => { });
    };

    checkUnread();
    const interval = setInterval(checkUnread, 15000);
    window.addEventListener("support_message_read", checkUnread);
    window.addEventListener("support_message_sent", checkUnread);

    return () => {
      clearInterval(interval);
      window.removeEventListener("support_message_read", checkUnread);
      window.removeEventListener("support_message_sent", checkUnread);
    };
  }, []);

  useEffect(() => {
    settingsApi
      .get()
      .then((res: any) => {
        if (res) {
          setFooterSettings((prev: any) => ({
            ...prev,
            platformName: res.platformName || "NAASHYOL",

            // Newsletter
            showNewsletter: res.footerShowNewsletter !== undefined ? res.footerShowNewsletter : prev.showNewsletter,
            newsletterTitle: res.footerNewsletterTitle || prev.newsletterTitle,
            newsletterSubtitle: res.footerNewsletterSubtitle || prev.newsletterSubtitle,
            newsletterPlaceholder: res.footerNewsletterPlaceholder || prev.newsletterPlaceholder,
            newsletterButton: res.footerNewsletterButton || prev.newsletterButton,

            // Logo & About
            logo: res.footerLogo || res.storeLogo || prev.logo,
            showLogo: res.footerShowLogo !== undefined ? res.footerShowLogo : prev.showLogo,
            about: res.footerAbout || prev.about,
            showAbout: res.footerShowAbout !== undefined ? res.footerShowAbout : prev.showAbout,

            // Social
            showSocial: res.footerShowSocial !== undefined ? res.footerShowSocial : prev.showSocial,
            facebook: res.footerFacebook || res.socialFacebook || prev.facebook,
            showFacebook: res.footerShowFacebook !== undefined ? res.footerShowFacebook : prev.showFacebook,
            twitter: res.footerTwitter || res.socialTwitter || prev.twitter,
            showTwitter: res.footerShowTwitter !== undefined ? res.footerShowTwitter : prev.showTwitter,
            instagram: res.footerInstagram || res.socialInstagram || prev.instagram,
            showInstagram: res.footerShowInstagram !== undefined ? res.footerShowInstagram : prev.showInstagram,
            youtube: res.footerYoutube || res.socialYoutube || prev.youtube,
            showYoutube: res.footerShowYoutube !== undefined ? res.footerShowYoutube : prev.showYoutube,

            // Quick Links
            showQuickLinks: res.footerShowQuickLinks !== undefined ? res.footerShowQuickLinks : prev.showQuickLinks,
            quickLinksTitle: res.footerQuickLinksTitle || prev.quickLinksTitle,
            quickLinks: Array.isArray(res.footerQuickLinks) && res.footerQuickLinks.length > 0 ? res.footerQuickLinks : prev.quickLinks,

            // Customer Service
            showCustomerService: res.footerShowCustomerService !== undefined ? res.footerShowCustomerService : prev.showCustomerService,
            customerServiceTitle: res.footerCustomerServiceTitle || prev.customerServiceTitle,
            customerServiceLinks: Array.isArray(res.footerCustomerServiceLinks) && res.footerCustomerServiceLinks.length > 0 ? res.footerCustomerServiceLinks : prev.customerServiceLinks,

            // Contact
            showContact: res.footerShowContact !== undefined ? res.footerShowContact : prev.showContact,
            contactTitle: res.footerContactTitle || prev.contactTitle,
            address: res.footerAddress || res.storeAddress || prev.address,
            showAddress: res.footerShowAddress !== undefined ? res.footerShowAddress : prev.showAddress,
            phone: res.footerPhone || res.storePhone || prev.phone,
            showPhone: res.footerShowPhone !== undefined ? res.footerShowPhone : prev.showPhone,
            email: res.supportEmail || res.footerEmail || res.storeEmail || prev.email,
            showEmail: res.footerShowEmail !== undefined ? res.footerShowEmail : prev.showEmail,

            // Bottom Bar & Developer Credit
            showBottomBar: res.footerShowBottomBar !== undefined ? res.footerShowBottomBar : prev.showBottomBar,
            credit: res.footerCredit !== undefined ? res.footerCredit : prev.credit,
            showCredit: res.footerShowCredit !== undefined ? res.footerShowCredit : prev.showCredit,
            copyright: res.footerCopyright || res.copyright || prev.copyright,
            showCopyright: res.footerShowCopyright !== undefined ? res.footerShowCopyright : prev.showCopyright,
            showBottomLinks: res.footerShowBottomLinks !== undefined ? res.footerShowBottomLinks : prev.showBottomLinks,
            bottomLinks: Array.isArray(res.footerBottomLinks) && res.footerBottomLinks.length > 0 ? res.footerBottomLinks : prev.bottomLinks,
          }));
        }
      })
      .catch(() => { });
  }, []);

  const handleSubscribe = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error("Please enter your email address");
      return;
    }
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!EMAIL_REGEX.test(cleanEmail)) {
      toast.error("Please enter a valid email address (e.g. name@example.com)");
      return;
    }
    setSubmitting(true);
    try {
      const res = await homePageApi.subscribeNewsletter(cleanEmail);
      toast.success(res.message || "Thank you for subscribing!");
      setEmail("");
    } catch (err: any) {
      toast.error(err.message || "Failed to subscribe");
    } finally {
      setSubmitting(false);
    }
  };

  const hasVisibleSocials =
    footerSettings.showSocial &&
    ((footerSettings.showFacebook && footerSettings.facebook) ||
      (footerSettings.showTwitter && footerSettings.twitter) ||
      (footerSettings.showInstagram && footerSettings.instagram) ||
      (footerSettings.showYoutube && footerSettings.youtube));

  const showBrandCol = footerSettings.showLogo || footerSettings.showAbout || hasVisibleSocials;

  const activeQuickLinks = (footerSettings.quickLinks || []).filter((l: any) => l.show !== false);
  const showQuickLinksCol = footerSettings.showQuickLinks && activeQuickLinks.length > 0;

  const activeCustomerServiceLinks = (footerSettings.customerServiceLinks || []).filter((l: any) => l.show !== false);
  const showCustomerServiceCol = footerSettings.showCustomerService && activeCustomerServiceLinks.length > 0;

  const showContactCol =
    footerSettings.showContact &&
    ((footerSettings.showAddress && footerSettings.address) ||
      (footerSettings.showPhone && footerSettings.phone) ||
      (footerSettings.showEmail && footerSettings.email));

  const activeColsCount = [showBrandCol, showQuickLinksCol, showCustomerServiceCol, showContactCol].filter(Boolean).length;

  return (
    <footer className="glass-navbar border-t border-border mt-auto w-full overflow-hidden">
      {/* Newsletter Section */}
      {footerSettings.showNewsletter && (
        <div className="gradient-bg-orange relative overflow-hidden">
          <div className="absolute inset-0 bg-inverse/10" />
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 relative z-10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 md:gap-8 items-center">
              <div>
                <h3 className="text-xl sm:text-2xl font-bold text-inverse mb-1 sm:mb-2">
                  {footerSettings.newsletterTitle || "📧 Subscribe to Our Newsletter"}
                </h3>
                <p className="text-xs sm:text-sm md:text-base text-inverse/90">
                  {footerSettings.newsletterSubtitle || "Get the latest deals and exclusive offers delivered to your inbox"}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 w-full">
                <Input
                  type="email"
                  placeholder={footerSettings.newsletterPlaceholder || "Enter your email"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSubscribe();
                    }
                  }}
                  className="glass-input bg-background/90 h-10 sm:h-12 border-white/30 text-xs sm:text-sm"
                />
                <Button
                  onClick={handleSubscribe}
                  disabled={submitting}
                  className="glass-button text-inverse px-6 sm:px-8 h-10 sm:h-12 transition-all hover:scale-105 border border-white/20 text-xs sm:text-sm font-semibold w-full sm:w-auto"
                >
                  {submitting ? "Subscribing..." : (footerSettings.newsletterButton || "Subscribe")}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Footer Content */}
      {activeColsCount > 0 && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12">
          <div
            className={`grid grid-cols-1 ${
              activeColsCount === 1
                ? "sm:grid-cols-1 max-w-xl"
                : activeColsCount === 2
                ? "sm:grid-cols-2"
                : activeColsCount === 3
                ? "sm:grid-cols-2 lg:grid-cols-3"
                : "sm:grid-cols-2 lg:grid-cols-4"
            } gap-6 sm:gap-8`}
          >
            {/* Column 1: About & Brand */}
            {showBrandCol && (
              <div>
                {footerSettings.showLogo && (
                  <Link href="/" className="flex items-center mb-3 sm:mb-4">
                    {footerSettings.logo ? (
                      <img
                        src={resolveMediaUrl(footerSettings.logo)}
                        alt="NAASHYOL"
                        loading="lazy"
                        decoding="async"
                        className="h-8 sm:h-10 w-auto object-contain dark:brightness-0 dark:invert"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <span className="text-xl sm:text-2xl font-black tracking-tight text-foreground font-mono">
                        NAA<span className="text-orange-500">SHYOL</span>
                      </span>
                    )}
                  </Link>
                )}
                {footerSettings.showAbout && footerSettings.about && (
                  <p className="text-xs sm:text-sm mb-4 text-muted-foreground leading-relaxed">
                    {footerSettings.about}
                  </p>
                )}
                {hasVisibleSocials && (
                  <div className="flex gap-2.5 sm:gap-3">
                    {footerSettings.showFacebook && footerSettings.facebook && (
                      <a
                        href={footerSettings.facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Facebook"
                        className="size-8 sm:size-9 glass-card rounded-full flex items-center justify-center hover:bg-orange-500 hover:text-white transition-all hover:scale-110 text-muted-foreground"
                      >
                        <Facebook className="size-3.5 sm:size-4" />
                      </a>
                    )}
                    {footerSettings.showTwitter && footerSettings.twitter && (
                      <a
                        href={footerSettings.twitter}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Twitter / X"
                        className="size-8 sm:size-9 glass-card rounded-full flex items-center justify-center hover:bg-orange-500 hover:text-white transition-all hover:scale-110 text-muted-foreground"
                      >
                        <Twitter className="size-3.5 sm:size-4" />
                      </a>
                    )}
                    {footerSettings.showInstagram && footerSettings.instagram && (
                      <a
                        href={footerSettings.instagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Instagram"
                        className="size-8 sm:size-9 glass-card rounded-full flex items-center justify-center hover:bg-orange-500 hover:text-white transition-all hover:scale-110 text-muted-foreground"
                      >
                        <Instagram className="size-3.5 sm:size-4" />
                      </a>
                    )}
                    {footerSettings.showYoutube && footerSettings.youtube && (
                      <a
                        href={footerSettings.youtube}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="YouTube"
                        className="size-8 sm:size-9 glass-card rounded-full flex items-center justify-center hover:bg-orange-500 hover:text-white transition-all hover:scale-110 text-muted-foreground"
                      >
                        <Youtube className="size-3.5 sm:size-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Column 2: Quick Links */}
            {showQuickLinksCol && (
              <div>
                <h4 className="text-foreground font-semibold mb-4">{footerSettings.quickLinksTitle || "Quick Links"}</h4>
                <ul className="space-y-2 text-sm">
                  {activeQuickLinks.map((link: any, idx: number) => (
                    <li key={link.id || idx}>
                      <Link
                        href={link.url}
                        className="text-muted-foreground hover:text-primary transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Column 3: Customer Service */}
            {showCustomerServiceCol && (
              <div>
                <h4 className="text-foreground font-semibold mb-4">{footerSettings.customerServiceTitle || "Customer Service"}</h4>
                <ul className="space-y-2 text-sm">
                  {activeCustomerServiceLinks.map((link: any, idx: number) => {
                    const isHelp = link.url === "/help-center" || (link.label || "").toLowerCase().includes("help");
                    return (
                      <li key={link.id || idx}>
                        <Link
                          href={link.url}
                          className="text-muted-foreground hover:text-primary transition-colors inline-flex items-center gap-1.5"
                        >
                          <span>{link.label}</span>
                          {isHelp && unreadSupportCount > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold bg-orange-500 text-white rounded-full animate-pulse shadow-sm">
                              {unreadSupportCount}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Column 4: Contact Us */}
            {showContactCol && (
              <div>
                <h4 className="text-foreground font-semibold mb-4">{footerSettings.contactTitle || "Contact Us"}</h4>
                <ul className="space-y-3 text-sm">
                  {footerSettings.showAddress && footerSettings.address && (
                    <li className="flex items-start gap-3">
                      <MapPin className="size-5 text-orange-500 flex-shrink-0 mt-0.5" />
                      <span className="text-muted-foreground">{footerSettings.address}</span>
                    </li>
                  )}
                  {footerSettings.showPhone && footerSettings.phone && (
                    <li className="flex items-center gap-3">
                      <Phone className="size-5 text-orange-500 flex-shrink-0" />
                      <a href={`tel:${footerSettings.phone}`} className="text-muted-foreground hover:text-orange-500 transition-colors">
                        {footerSettings.phone}
                      </a>
                    </li>
                  )}
                  {footerSettings.showEmail && footerSettings.email && (
                    <li className="flex items-center gap-3">
                      <Mail className="size-5 text-orange-500 flex-shrink-0" />
                      <a href={`mailto:${footerSettings.email}`} className="text-muted-foreground hover:text-orange-500 transition-colors">
                        {footerSettings.email}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Footer Bar */}
      {footerSettings.showBottomBar && (
        <>
          <Separator className="bg-border" />
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 text-xs sm:text-sm text-muted-foreground text-center md:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2">
                {footerSettings.showCopyright && (
                  <p>
                    {footerSettings.copyright
                      ? (footerSettings.copyright.includes("©")
                          ? footerSettings.copyright
                          : `© ${currentYear} ${footerSettings.copyright}`)
                      : `© ${currentYear} ${footerSettings.platformName || "NAASHYOL"}. All rights reserved.`}
                  </p>
                )}
                {footerSettings.showCopyright && footerSettings.showCredit && footerSettings.credit && (
                  <span className="hidden sm:inline text-muted-foreground/40">•</span>
                )}
                {footerSettings.showCredit && footerSettings.credit && (
                  <p className="font-medium text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                    {footerSettings.credit}
                  </p>
                )}
              </div>
              {footerSettings.showBottomLinks && (
                <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
                  {(footerSettings.bottomLinks || [])
                    .filter((l: any) => l.show !== false)
                    .map((link: any, idx: number) => {
                      const isHelp = link.url === "/help-center" || (link.label || "").toLowerCase().includes("help");
                      return (
                        <Link
                          key={link.id || idx}
                          href={link.url}
                          className="hover:text-primary transition-colors inline-flex items-center gap-1 py-1"
                        >
                          <span>{link.label}</span>
                          {isHelp && unreadSupportCount > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[9px] font-bold bg-orange-500 text-white rounded-full animate-pulse">
                              {unreadSupportCount}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </footer>
  );
}


