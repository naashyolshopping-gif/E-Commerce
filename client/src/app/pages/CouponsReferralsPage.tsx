"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Gift,
  Copy,
  Check,
  Share2,
  Users,
  Trophy,
  Tag,
  Clock,
  Sparkles,
  Zap,
  Award,
  Wallet,
  ShoppingBag,
  Loader2,
  CheckCircle2,
  Globe,
  Link2,
  ExternalLink,
  ArrowRight,
  Info,
  Eye,
  Percent,
} from "lucide-react";
import Link from "next/link";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { referralsApi, couponsApi, productsApi } from "@/services/api";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { useAuth } from "../contexts/AuthContext";

interface CouponsReferralsPageProps {
  embedded?: boolean;
}

export function CouponsReferralsPage({ embedded = false }: CouponsReferralsPageProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [availableCoupons, setAvailableCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [applyCode, setApplyCode] = useState("");
  const [applying, setApplying] = useState(false);
  const [activityFilter, setActivityFilter] = useState<"all" | "general" | "product">("all");
  const [customProductLinkInput, setCustomProductLinkInput] = useState("");
  const [generatedProductLink, setGeneratedProductLink] = useState("");
  const [copiedCustomLink, setCopiedCustomLink] = useState(false);
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [copiedProductId, setCopiedProductId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const [data, coupons, prodsRes] = await Promise.all([
        referralsApi.stats().catch(() => null),
        couponsApi.list().catch(() => []),
        productsApi.list({ limit: 6 }).catch(() => null),
      ]);
      setStats(data);
      setAvailableCoupons(Array.isArray(coupons) ? coupons : []);
      const prods = Array.isArray(prodsRes) ? prodsRes : (prodsRes?.products || []);
      setTopProducts(prods);
    } catch (err) {
      console.error("Error loading rewards data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [user]);

  const referralCode =
    stats?.referralCode || user?.referralCode || "NASHYOL";
  const referralLink =
    typeof window !== "undefined"
      ? `${window.location.origin}/register?ref=${referralCode}`
      : "";
  const rewardPoints = stats?.referrerRewardValue || 100;
  const generalPoints = stats?.generalReferralPoints ?? 0;
  const productPoints = stats?.productReferralPoints ?? 0;
  const points = stats?.points ?? stats?.referralPoints ?? (generalPoints + productPoints);
  const referralCount =
    stats?.referralCount ?? user?.referralCount ?? (stats?.referrals?.length || 0);
  const walletBalance =
    stats?.walletBalance ?? user?.walletBalance ?? points ?? 0;
  const referrals = stats?.referrals || [];

  const isFixedProductReward = String(stats?.productReferrerRewardType || "").toLowerCase().includes("fix");
  const productRewardRate = isFixedProductReward
    ? `AED ${stats?.productReferrerRewardValue || 25}`
    : `${stats?.productReferrerRewardValue || 5}%`;

  const generalReferrals = referrals.filter((r: any) => r.type !== "product");
  const productReferrals = referrals.filter((r: any) => r.type === "product" && r.rewardGranted !== false);
  const websiteReferralCount =
    stats?.websiteReferralCount ?? stats?.referralCount ?? generalReferrals.length;
  const productReferralCount =
    stats?.productReferralCount ?? productReferrals.length;

  const formatPts = (val: number) => {
    const rounded = Math.round((Number(val) || 0) * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, "");
  };

  const filteredReferrals = referrals.filter((r: any) => {
    if (activityFilter === "general") return r.type !== "product";
    if (activityFilter === "product") return r.type === "product";
    return true;
  });

  const handleGenerateCustomLink = () => {
    const input = customProductLinkInput.trim();
    if (!input) {
      toast.error("Please enter a product URL, slug, or ID");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    try {
      if (input.startsWith("http://") || input.startsWith("https://")) {
        const urlObj = new URL(input);
        urlObj.searchParams.set("pref", referralCode);
        setGeneratedProductLink(urlObj.toString());
        toast.success("Product referral link generated!");
        return;
      }
    } catch (e) {}

    const cleanPath = input.startsWith("/products/") ? input : input.startsWith("/") ? `/products${input}` : `/products/${input}`;
    const full = `${origin}${cleanPath}${cleanPath.includes("?") ? "&" : "?"}pref=${referralCode}`;
    setGeneratedProductLink(full);
    toast.success("Product referral link generated!");
  };

  const handleCopyCustomLink = () => {
    if (!generatedProductLink) return;
    navigator.clipboard.writeText(generatedProductLink);
    setCopiedCustomLink(true);
    toast.success("Product referral link copied!");
    setTimeout(() => setCopiedCustomLink(false), 2000);
  };

  const handleShareCustomLink = async () => {
    if (!generatedProductLink) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Recommended Product on NASHYOL",
          text: `Check out this product on NASHYOL!`,
          url: generatedProductLink,
        });
        toast.success("Shared successfully!");
        return;
      } catch (err) {}
    }
    handleCopyCustomLink();
  };

  const handleCopyProductRef = (prod: any) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const prodId = prod._id || prod.id || prod.slug;
    const link = `${origin}/products/${prodId}?pref=${referralCode}`;
    navigator.clipboard.writeText(link);
    setCopiedProductId(prod._id || prod.id);
    toast.success(`Referral link for "${prod.title}" copied!`);
    setTimeout(() => setCopiedProductId(null), 2000);
  };

  const handleShareProductRef = async (prod: any) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const prodId = prod._id || prod.id || prod.slug;
    const link = `${origin}/products/${prodId}?pref=${referralCode}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: prod.title,
          text: `Check out ${prod.title} on NASHYOL!`,
          url: link,
        });
        toast.success("Shared successfully!");
        return;
      } catch (e) {}
    }
    handleCopyProductRef(prod);
  };

  const handleCopyCode = () => {
    if (!referralCode) return;
    navigator.clipboard.writeText(referralCode);
    setCopiedCode(true);
    toast.success("Referral code copied to clipboard!");
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShareOrCopyLink = async () => {
    if (!referralLink) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Join me on NASHYOL",
          text: `Use my referral code ${referralCode} to sign up and get rewards!`,
          url: referralLink,
        });
        toast.success("Shared successfully!");
        return;
      } catch (err) {
        // User cancelled or share failed, fallback to copy
      }
    }
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    toast.success("Referral link copied!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleApplyReferral = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = applyCode.trim().toUpperCase();
    if (!clean) {
      toast.error("Please enter a referral code");
      return;
    }
    setApplying(true);
    try {
      const res = await referralsApi.apply(clean);
      toast.success(res.message || "Referral code applied successfully!");
      setApplyCode("");
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to apply referral code");
    } finally {
      setApplying(false);
    }
  };

  const handleCopyCoupon = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCoupon(code);
    toast.success(`Coupon code "${code}" copied!`);
    setTimeout(() => setCopiedCoupon(null), 2000);
  };

  if (!user && !embedded) {
    return (
      <div className="min-h-screen pt-28 pb-12 flex items-center justify-center px-4">
        <div className="glass-card max-w-md w-full p-8 text-center border border-gray-200/50 dark:border-gray-700/50 shadow-xl rounded-2xl">
          <div className="w-16 h-16 rounded-2xl bg-orange-500/10 text-primary mx-auto flex items-center justify-center mb-4">
            <Gift className="size-8" />
          </div>
          <h2 className="text-2xl font-black text-foreground mb-2">Rewards Program</h2>
          <p className="text-muted-foreground text-sm mb-6">
            Please log in to your account to view your referral code, track rewards points, and access exclusive discount coupons.
          </p>
          <Button
            onClick={() => router.push("/login?redirect=/account?tab=rewards")}
            className="w-full bg-primary hover:bg-orange-600 text-white font-bold h-11 rounded-xl shadow-md"
          >
            Log In to View Rewards
          </Button>
        </div>
      </div>
    );
  }

  const content = (
    <div className="space-y-6">
      {/* 1. Hero Card: Unique Referral Code (Website Referral) */}
      <div className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-amber-600 to-amber-500 text-white p-6 md:p-8 rounded-3xl shadow-2xl">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-bold tracking-wider uppercase">
              <Globe className="size-3.5" /> Website Referral Program
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Your Unique Website Referral Code
            </h2>
            <p className="text-white/90 text-sm md:text-base leading-relaxed">
              Give this code or registration link to friends. When they create an account, you earn{" "}
              <strong>{rewardPoints} referral points</strong> added straight to your Rewards Wallet!
            </p>
            {referralLink && (
              <div className="pt-1 flex items-center gap-2 max-w-lg">
                <div className="flex-1 min-w-0 bg-black/20 border border-white/25 rounded-xl px-3 py-2 text-xs font-mono text-white/95 truncate select-all">
                  {referralLink}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(referralLink);
                    setCopiedLink(true);
                    toast.success("Website referral link copied!");
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="bg-white/20 hover:bg-white/30 text-white border border-white/30 rounded-xl font-bold h-9 px-3 shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="size-3.5 mr-1" /> : <Link2 className="size-3.5 mr-1" />}
                  <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                </Button>
              </div>
            )}
          </div>

          <div className="bg-white/15 backdrop-blur-lg border border-white/30 p-4 md:p-5 rounded-2xl flex flex-col items-center gap-3 shrink-0 w-full md:w-auto">
            <span className="text-xs uppercase font-bold tracking-widest text-white/80">
              Referral Code
            </span>
            <div className="font-mono text-3xl md:text-4xl font-black tracking-widest text-white px-5 py-1.5 bg-black/20 rounded-xl border border-white/20 select-all text-center w-full">
              {referralCode}
            </div>
            <div className="flex items-center gap-2 w-full">
              <Button
                onClick={handleCopyCode}
                className="flex-1 bg-white text-orange-600 hover:bg-white/90 font-bold rounded-xl shadow-md gap-1.5 h-10 px-4 active:scale-95 transition-transform cursor-pointer"
              >
                {copiedCode ? <Check className="size-4" /> : <Copy className="size-4" />}
                <span>{copiedCode ? "Copied" : "Copy Code"}</span>
              </Button>
              <Button
                onClick={handleShareOrCopyLink}
                variant="outline"
                className="bg-white/20 hover:bg-white/30 text-white border-white/40 rounded-xl font-bold h-10 px-3 active:scale-95 transition-transform cursor-pointer"
                title="Share or copy referral registration link"
              >
                {copiedLink ? <Check className="size-4" /> : <Share2 className="size-4" />}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Referral Stats Summary Row - Wallet & Source Breakdown */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {/* Card 1: Total Rewards Points Balance (no AED amount conversion on user side for security) */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-emerald-500/30 dark:border-emerald-500/20 shadow-lg rounded-2xl bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent overflow-hidden">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
              <Wallet className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Rewards Points
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-black text-emerald-600 dark:text-emerald-400 truncate">
            {formatPts(points)}
            <span className="text-xs sm:text-base font-semibold text-emerald-600/80 dark:text-emerald-400/80 ml-1.5">
              pts
            </span>
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-[10px] sm:text-xs text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
              ✓ Total Rewards Balance
            </span>
          </div>
        </div>

        {/* Card 2: Website Referral Points */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-blue-500/30 dark:border-blue-500/20 shadow-lg rounded-2xl bg-gradient-to-br from-blue-500/10 to-transparent overflow-hidden">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-xl shrink-0">
              <Globe className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Website Referral Pts
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground truncate">
            {formatPts(generalPoints)}
            <span className="text-xs sm:text-base font-semibold text-muted-foreground ml-1.5">
              pts
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-blue-600 dark:text-blue-400 font-medium mt-1 truncate">
            From {websiteReferralCount} {websiteReferralCount === 1 ? "friend account" : "friend accounts"}
          </p>
        </div>

        {/* Card 3: Product Referral Points */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-purple-500/30 dark:border-purple-500/20 shadow-lg rounded-2xl bg-gradient-to-br from-purple-500/10 to-transparent">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-purple-500/20 text-purple-600 dark:text-purple-400 rounded-xl shrink-0">
              <ShoppingBag className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Product Referral Pts
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground">
            {formatPts(productPoints)}
            <span className="text-xs sm:text-base font-semibold text-muted-foreground ml-1.5">
              pts
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-purple-600 dark:text-purple-400 font-medium mt-1 truncate">
            From {productReferralCount} {productReferralCount === 1 ? "product sale" : "product sales"} ({productRewardRate})
          </p>
        </div>

        {/* Card 4: Total Website Referred Accounts */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-gray-200/50 dark:border-gray-700/50 shadow-lg rounded-2xl">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-orange-500/20 text-orange-600 dark:text-orange-400 rounded-xl shrink-0">
              <Award className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Total Referrals
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground truncate">
            {websiteReferralCount}
            <span className="text-xs sm:text-base font-semibold text-muted-foreground ml-1.5">
              {websiteReferralCount === 1 ? "account" : "accounts"}
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate">
            Joined via your referral code/link
          </p>
        </div>
      </div>

      {/* 3. Apply Referral Code from a Friend */}
      <div className="glass-card p-6 md:p-8 border border-gray-200/50 dark:border-gray-700/50 shadow-xl rounded-2xl space-y-4">
        <div>
          <h3 className="text-xl font-bold text-foreground">
            Got a referral code from a friend?
          </h3>
          <p className="text-sm text-muted-foreground mt-1">
            Enter their code below to link your account and earn rewards on your purchases.
          </p>
        </div>

        {(user as any)?.referredBy || stats?.isReferred ? (
          <div className="flex items-center gap-2.5 p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm font-medium">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>You have already joined using a referral code. Happy shopping!</span>
          </div>
        ) : (
          <form onSubmit={handleApplyReferral} className="flex flex-col sm:flex-row gap-3 max-w-md">
            <Input
              placeholder="ENTER CODE (E.G. FRIEND50)"
              value={applyCode}
              onChange={(e) => setApplyCode(e.target.value.toUpperCase())}
              className="h-12 uppercase font-mono tracking-wider rounded-xl border-border bg-card"
              disabled={applying}
            />
            <Button
              type="submit"
              disabled={applying || !applyCode.trim()}
              className="h-12 px-6 font-bold rounded-xl bg-primary hover:bg-orange-600 text-white shrink-0 shadow-md active:scale-95 transition-transform cursor-pointer"
            >
              {applying ? (
                <>
                  <Loader2 className="size-4 mr-2 animate-spin" />
                  Applying...
                </>
              ) : (
                "Apply Code"
              )}
            </Button>
          </form>
        )}
      </div>

      {/* Dedicated Product Referral Section (hidden when embedded in Account page) */}
      {!embedded && (
      <div className="glass-card p-6 md:p-8 border border-purple-500/30 dark:border-purple-500/20 shadow-xl rounded-3xl bg-gradient-to-br from-purple-950/20 via-background to-background relative overflow-hidden space-y-6">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-44 h-44 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30 text-xs font-bold uppercase tracking-wider">
              <ShoppingBag className="size-3.5" /> Product Referral Program
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold text-foreground tracking-tight">
              Refer Specific Products & Earn Commission
            </h2>
            <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
              Share individual products with friends and on social media. When someone buys a product using your link, you earn <strong>{productRewardRate} in referral points</strong> directly credited to your Rewards Wallet!
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 bg-purple-500/10 border border-purple-500/30 px-4 py-2.5 rounded-2xl">
            <Percent className="size-5 text-purple-600 dark:text-purple-400 shrink-0" />
            <div>
              <span className="text-[10px] text-muted-foreground uppercase font-bold block">Reward Rate</span>
              <span className="text-sm font-extrabold text-foreground">{productRewardRate} Points / Sale</span>
            </div>
          </div>
        </div>

        {/* 1. Custom Product Referral Link Generator */}
        <div className="p-4 sm:p-5 bg-card/80 border border-border rounded-2xl space-y-3">
          <div className="flex items-center gap-2 text-foreground font-bold text-sm">
            <Link2 className="size-4 text-purple-600 dark:text-purple-400" />
            <span>Generate Referral Link for Any Product</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Paste any product link or product ID from our store below to generate your unique personal referral tracking link:
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              placeholder="e.g. /products/6aef0db6cd4ce06c73a57eaa or paste product URL..."
              value={customProductLinkInput}
              onChange={(e) => setCustomProductLinkInput(e.target.value)}
              className="h-11 rounded-xl bg-background border-border text-xs sm:text-sm font-medium"
            />
            <Button
              type="button"
              onClick={handleGenerateCustomLink}
              className="h-11 px-5 font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              Generate Link
            </Button>
          </div>

          {generatedProductLink && (
            <div className="p-3 bg-muted/40 rounded-xl border border-purple-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
              <span className="text-xs font-mono text-purple-600 dark:text-purple-400 truncate select-all flex-1">
                {generatedProductLink}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={handleCopyCustomLink}
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg text-xs h-8 px-3 cursor-pointer"
                >
                  {copiedCustomLink ? <Check className="size-3.5 mr-1" /> : <Copy className="size-3.5 mr-1" />}
                  <span>{copiedCustomLink ? "Copied" : "Copy Link"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleShareCustomLink}
                  className="border-purple-500/40 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 font-bold rounded-lg text-xs h-8 px-2.5 cursor-pointer"
                >
                  <Share2 className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* 2. Popular Products to Refer (1-Click Share) */}
        {topProducts.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-purple-500" /> Top Products Ready to Refer (1-Click Share)
              </span>
              <Link
                href="/products"
                className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-bold flex items-center gap-1"
              >
                Browse All Products <ArrowRight className="size-3" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {topProducts.slice(0, 6).map((prod) => {
                const prodId = prod._id || prod.id;
                const isCopied = copiedProductId === prodId;
                const price = Number(prod.offerPrice || prod.price || 0);
                const estReward = isFixedProductReward
                  ? productRewardRate
                  : `AED ${((price * (stats?.productReferrerRewardValue || 5)) / 100).toFixed(2)}`;

                return (
                  <div
                    key={prodId}
                    className="p-3 bg-card border border-border/80 hover:border-purple-500/40 rounded-2xl flex gap-3 items-center justify-between transition-all hover:shadow-md"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-muted shrink-0 border border-border">
                        <ImageWithFallback
                          src={prod.images?.[0] || prod.image || ""}
                          alt={prod.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{prod.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          AED {price.toFixed(2)}{" "}
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-1">
                            • Earn ~{estReward}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => handleCopyProductRef(prod)}
                        title="Copy Referral Link for this product"
                        className={`h-8 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isCopied
                            ? "bg-emerald-600 text-white"
                            : "bg-purple-600 hover:bg-purple-700 text-white"
                        }`}
                      >
                        {isCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        <span className="ml-1 hidden sm:inline">{isCopied ? "Copied" : "Copy"}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleShareProductRef(prod)}
                        title="Share Product Referral"
                        className="h-8 px-2 border-border text-foreground hover:bg-muted rounded-lg cursor-pointer"
                      >
                        <Share2 className="size-3.5" />
                      </Button>
                      <Link
                        href={`/products/${prod.slug || prodId}`}
                        title="View Product"
                        className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted cursor-pointer"
                      >
                        <ExternalLink className="size-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* 4. Referral Points & Activity with Clear Source Indicator */}
      <div className="glass-card p-6 md:p-8 border border-gray-200/50 dark:border-gray-700/50 shadow-xl rounded-2xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 shadow-lg rounded-xl">
              <Gift className="size-6 text-inverse" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-foreground">
                Referral Points & Activity
              </h2>
              <p className="text-sm text-muted-foreground">
                Track whether each point in your wallet was earned from a <strong>Website Referral</strong> or a <strong>Product Referral</strong>
              </p>
            </div>
          </div>

          {/* Activity Source Filter Tabs */}
          <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border shrink-0 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActivityFilter("all")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activityFilter === "all"
                  ? "bg-primary text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({referrals.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityFilter("general")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activityFilter === "general"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              🌐 Website ({generalReferrals.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityFilter("product")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activityFilter === "product"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              🛍️ Products ({productReferrals.length})
            </button>
          </div>
        </div>

        {/* Points Aggregation Informational Alert */}
        <div className="flex items-center gap-2.5 p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-700 dark:text-blue-300 text-xs font-medium">
          <Info className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <span>
            <strong>Rewards Points Summary:</strong> All points from Website Signups (<strong>{formatPts(generalPoints)} pts</strong>) and Product Purchases (<strong>{formatPts(productPoints)} pts</strong>) accumulate into your Rewards Points balance (<strong>{formatPts(points)} pts</strong>).
          </span>
        </div>

        {filteredReferrals.length > 0 ? (
          <div className="space-y-3">
            {filteredReferrals.map((ref: any, idx: number) => {
              const isProduct = ref.type === "product";

              return (
                <div
                  key={ref._id || idx}
                  className="flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Icon or Thumbnail */}
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 border ${
                        isProduct
                          ? "bg-purple-100 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border-purple-500/30 overflow-hidden"
                          : "bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-500/30"
                      }`}
                    >
                      {isProduct ? (
                        ref.productImage ? (
                          <ImageWithFallback
                            src={ref.productImage}
                            alt={ref.productTitle || "Product"}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ShoppingBag className="size-5" />
                        )
                      ) : (
                        (ref.name || "F").charAt(0).toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-foreground truncate text-sm">
                          {isProduct ? (ref.productTitle || ref.name || "Shared Product") : (ref.name || "Friend")}
                        </p>
                        {/* Clear Source Badge */}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            isProduct
                              ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30"
                              : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                          }`}
                        >
                          {isProduct ? "🛍️ Product Referral" : "🌐 Website Referral"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {isProduct
                          ? `Commission earned from ${ref.buyerName || "a friend"} purchasing this product · ${ref.date}`
                          : `Account linked with your website referral code (${ref.email || "User"}) · ${ref.date}`}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-3">
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-base">
                      +{formatPts(ref.points ?? rewardPoints)} pts
                    </span>
                    <div className="text-[11px] mt-0.5">
                      <Badge
                        variant="outline"
                        className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-semibold text-[10px]"
                      >
                        {ref.status || "Rewarded"}
                      </Badge>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10 px-4 border border-dashed border-border rounded-2xl bg-muted/20">
            <div className="w-12 h-12 rounded-full bg-orange-100 dark:bg-orange-950/40 text-orange-600 mx-auto flex items-center justify-center mb-3">
              {activityFilter === "product" ? <ShoppingBag className="size-6" /> : <Users className="size-6" />}
            </div>
            <h3 className="font-bold text-foreground text-lg mb-1">
              {activityFilter === "product"
                ? "No product referrals yet"
                : activityFilter === "general"
                ? "No website signups yet"
                : "No referrals yet"}
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mb-4">
              {activityFilter === "product"
                ? "Share individual product referral links with friends. Once they purchase, your product referral points will appear here!"
                : "Share your referral code or registration link with friends and family. As soon as they sign up, you earn points right here!"}
            </p>
            <Button
              onClick={activityFilter === "product" ? handleGenerateCustomLink : handleCopyCode}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl active:scale-95 transition-transform cursor-pointer"
            >
              {activityFilter === "product" ? (
                <>
                  <Share2 className="size-4 mr-2" /> Share Products
                </>
              ) : (
                <>
                  <Copy className="size-4 mr-2" /> Copy Referral Code
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {/* 5. Available Coupons & Vouchers */}
      <div className="glass-card p-6 md:p-8 border border-gray-200/50 dark:border-gray-700/50 shadow-xl rounded-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-amber-500 to-orange-500 shadow-lg rounded-xl">
              <Tag className="size-6 text-inverse" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-foreground">
                Available Coupons & Vouchers
              </h2>
              <p className="text-sm text-muted-foreground">
                Active discount codes ready to use on your next order
              </p>
            </div>
          </div>
          {availableCoupons.length > 0 && (
            <Badge variant="outline" className="font-semibold text-xs border-green-500 text-green-600">
              {availableCoupons.length} Active
            </Badge>
          )}
        </div>

        {availableCoupons.length === 0 ? (
          <div className="text-center py-10 px-4 border border-dashed border-border rounded-2xl bg-muted/20">
            <Tag className="size-12 mx-auto text-muted-foreground mb-3 opacity-50" />
            <h3 className="text-lg font-bold text-foreground mb-1">No Active Coupons</h3>
            <p className="text-muted-foreground text-sm max-w-md mx-auto">
              Check back soon for exclusive promotions, seasonal deals, and discount vouchers!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            {availableCoupons.map((coupon) => (
              <div
                key={coupon.id || coupon._id}
                className="group relative overflow-hidden border border-border shadow-md rounded-2xl bg-card flex flex-col sm:flex-row hover:shadow-lg transition-all"
              >
                <div className="bg-gradient-to-br from-primary to-orange-600 sm:w-1/3 p-6 flex flex-col items-center justify-center text-white text-center relative overflow-hidden shrink-0">
                  <div className="relative z-10">
                    <p className="text-3xl font-black">
                      {coupon.discount || coupon.discountValue || 10}
                      {coupon.discountType === "fixed" ? " AED" : "%"}
                    </p>
                    <p className="text-xs font-bold uppercase tracking-widest mt-0.5 opacity-90">
                      OFF
                    </p>
                  </div>
                  <div className="absolute top-0 left-0 w-full h-full flex items-center justify-center opacity-10 pointer-events-none">
                    <Tag className="size-28 rotate-12" />
                  </div>
                </div>
                <div className="flex-1 p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <h4 className="text-lg font-black text-foreground uppercase tracking-tight font-mono">
                        {coupon.code}
                      </h4>
                      <Badge
                        variant="outline"
                        className="rounded-full font-bold border-green-500 text-green-600 text-[10px] shrink-0"
                      >
                        ACTIVE
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed line-clamp-2">
                      {coupon.description || coupon.details || "Special discount voucher"}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                      <Clock className="size-3.5 text-muted-foreground/70" />
                      <span>
                        Expires:{" "}
                        {coupon.expiryDate
                          ? new Date(coupon.expiryDate).toLocaleDateString()
                          : "30 days"}
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyCoupon(coupon.code)}
                      className="w-full h-9 rounded-xl font-bold border border-border hover:border-primary hover:text-primary transition-all active:scale-95"
                    >
                      {copiedCoupon === coupon.code ? (
                        <>
                          <Check className="size-3.5 mr-1.5 text-green-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5 mr-1.5" />
                          Copy Code
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="min-h-screen bg-muted/30 dark:bg-transparent pt-24 pb-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10">
        {content}
      </div>
    </div>
  );
}
