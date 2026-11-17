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

export function Footer() {
  const currentYear = new Date().getFullYear();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [unreadSupportCount, setUnreadSupportCount] = useState<number>(0);
  const [footerSettings, setFooterSettings] = useState<any>({
    logo: "",
    about: "Your trusted marketplace for premium products. Quality guaranteed, delivered with care.",
    facebook: "https://facebook.com",
    twitter: "https://twitter.com",
    instagram: "https://instagram.com",
    youtube: "https://youtube.com",
    address: "123 Market Street, San Francisco, CA 94103",
    phone: "+1 (555) 123-4567",
    email: "support@NAASHYOL.com",
    credit: "Designed and Developed by SciPy Technologies",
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
            logo: res.footerLogo || res.storeLogo || prev.logo,
            about: res.footerAbout || prev.about,
            facebook: res.footerFacebook || res.socialFacebook || prev.facebook,
            twitter: res.footerTwitter || res.socialTwitter || prev.twitter,
            instagram: res.footerInstagram || res.socialInstagram || prev.instagram,
            youtube: res.footerYoutube || res.socialYoutube || prev.youtube,
            address: res.footerAddress || res.storeAddress || prev.address,
            phone: res.footerPhone || res.storePhone || prev.phone,
            email: res.supportEmail || res.footerEmail || res.storeEmail || prev.email,
            credit: res.footerCredit || "Designed and Developed by SciPy Technologies",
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

  return (
    <footer className="glass-navbar border-t border-border mt-auto w-full overflow-hidden">
      {/* Newsletter Section */}
      <div className="gradient-bg-orange relative overflow-hidden">
        <div className="absolute inset-0 bg-inverse/10" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 md:gap-8 items-center">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-inverse mb-1 sm:mb-2">
                📧 Subscribe to Our Newsletter
              </h3>
              <p className="text-xs sm:text-sm md:text-base text-inverse/90">
                Get the latest deals and exclusive offers delivered to your
                inbox
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 w-full">
              <Input
                type="email"
                placeholder="Enter your email"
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
                className="glass-button text-inverse px-6 sm:px-8 h-10 sm:h-12 transition-all hover:scale-105 border border-white/20 text-xs sm:text-sm font-semibold w-full sm:w-auto"
              >
                Subscribe
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          {/* About */}
          <div>
            <Link href="/" className="flex items-center mb-3 sm:mb-4">
              {footerSettings.logo ? (
                <img
                  src={footerSettings.logo}
                  alt="NAASHYOL"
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
            <p className="text-xs sm:text-sm mb-4 text-muted-foreground leading-relaxed">
              {footerSettings.about}
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              {footerSettings.facebook && (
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
              {footerSettings.twitter && (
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
              {footerSettings.instagram && (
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
              {footerSettings.youtube && (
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
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-foreground font-semibold mb-4">Quick Links</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/products"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Shop All Products
                </Link>
              </li>
              <li>
                <Link href="/account"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  My Account
                </Link>
              </li>
              <li>
                <Link href="/orders"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Track Order
                </Link>
              </li>
              <li>
                <Link href="/wishlist"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Wishlist
                </Link>
              </li>
              <li>
                <Link href="/account?tab=rewards"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Rewards Program
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Service */}
          <div>
            <h4 className="text-foreground font-semibold mb-4">Customer Service</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/help-center" className="text-muted-foreground hover:text-primary transition-colors inline-flex items-center gap-1.5">
                  <span>Help Center</span>
                  {unreadSupportCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold bg-orange-500 text-white rounded-full animate-pulse shadow-sm">
                      {unreadSupportCount}
                    </span>
                  )}
                </Link>
              </li>
              <li>
                <Link href="/blog" className="text-muted-foreground hover:text-primary transition-colors">
                  Blog & Guides
                </Link>
              </li>
              <li>
                <Link href="/shipping-info" className="text-muted-foreground hover:text-primary transition-colors">
                  Shipping Info
                </Link>
              </li>
              <li>
                <Link href="/returns-refunds" className="text-muted-foreground hover:text-primary transition-colors">
                  Returns & Refunds
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="text-muted-foreground hover:text-primary transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms-conditions" className="text-muted-foreground hover:text-primary transition-colors">
                  Terms & Conditions
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-foreground font-semibold mb-4">Contact Us</h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-3">
                <MapPin className="size-5 text-orange-500 flex-shrink-0 mt-0.5" />
                <span className="text-muted-foreground">{footerSettings.address}</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="size-5 text-orange-500 flex-shrink-0" />
                <a href={`tel:${footerSettings.phone}`} className="text-muted-foreground hover:text-orange-500 transition-colors">
                  {footerSettings.phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="size-5 text-orange-500 flex-shrink-0" />
                <a href={`mailto:${footerSettings.email}`} className="text-muted-foreground hover:text-orange-500 transition-colors">
                  {footerSettings.email}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <Separator className="bg-border" />

      {/* Bottom Footer */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 text-xs sm:text-sm text-muted-foreground text-center md:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2">
            <p>© {currentYear} {footerSettings.platformName || "NAASHYOL"}. All rights reserved.</p>
            <span className="hidden sm:inline text-muted-foreground/40">•</span>
            <p className="font-medium text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              {footerSettings.credit || "Designed and Developed by SciPy Technologies"}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
            <Link href="/privacy-policy" className="hover:text-primary transition-colors py-1">
              Privacy
            </Link>
            <Link href="/terms-conditions" className="hover:text-primary transition-colors py-1">
              Terms
            </Link>
            <Link href="/help-center" className="hover:text-primary transition-colors inline-flex items-center gap-1 py-1">
              <span>Help</span>
              {unreadSupportCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[9px] font-bold bg-orange-500 text-white rounded-full animate-pulse">
                  {unreadSupportCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}


