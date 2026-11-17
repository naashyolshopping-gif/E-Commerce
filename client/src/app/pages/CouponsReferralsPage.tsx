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
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { referralsApi, couponsApi } from "@/services/api";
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

  const fetchData = async () => {
    try {
      const [data, coupons] = await Promise.all([
        referralsApi.stats().catch(() => null),
        couponsApi.list().catch(() => []),
      ]);
      setStats(data);
      setAvailableCoupons(Array.isArray(coupons) ? coupons : []);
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
  const points = stats?.points ?? stats?.referralPoints ?? user?.referralPoints ?? user?.walletBalance ?? 0;
  const referralCount =
    stats?.referralCount ?? user?.referralCount ?? (stats?.referrals?.length || 0);
  const walletBalance =
    stats?.walletBalance ?? user?.walletBalance ?? points ?? 0;
  const referrals = stats?.referrals || [];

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
      {/* 1. Hero Card: Unique Referral Code */}
      <div className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-amber-600 to-amber-500 text-white p-6 md:p-8 rounded-3xl shadow-2xl">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-bold tracking-wider uppercase">
              <Gift className="size-3.5" /> Refer & Earn Rewards
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Your Unique Referral Code
            </h2>
            <p className="text-white/90 text-sm md:text-base leading-relaxed">
              Give this code to friends when they register an account. You earn{" "}
              <strong>{rewardPoints} referral points</strong> for each user who signs up with your code!
            </p>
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
                className="flex-1 bg-white text-orange-600 hover:bg-white/90 font-bold rounded-xl shadow-md gap-1.5 h-10 px-4 active:scale-95 transition-transform"
              >
                {copiedCode ? <Check className="size-4" /> : <Copy className="size-4" />}
                <span>{copiedCode ? "Copied" : "Copy Code"}</span>
              </Button>
              <Button
                onClick={handleShareOrCopyLink}
                variant="outline"
                className="bg-white/20 hover:bg-white/30 text-white border-white/40 rounded-xl font-bold h-10 px-3 active:scale-95 transition-transform"
                title="Share or copy referral registration link"
              >
                {copiedLink ? <Check className="size-4" /> : <Share2 className="size-4" />}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Referral Stats Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {/* Card 1: Total Points */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-gray-200/50 dark:border-gray-700/50 shadow-lg rounded-2xl bg-gradient-to-br from-orange-500/10 to-transparent">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-orange-500/20 text-orange-600 dark:text-orange-400 rounded-xl shrink-0">
              <Zap className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Total Referral Points
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground">
            {points}
            <span className="text-xs sm:text-base font-semibold text-muted-foreground ml-1.5">
              pts
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1 truncate">
            Shown in rewards wallet
          </p>
        </div>

        {/* Card 2: Friends Referred */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-gray-200/50 dark:border-gray-700/50 shadow-lg rounded-2xl">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-xl shrink-0">
              <Users className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Friends Referred
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground">
            {referralCount}
            <span className="text-xs sm:text-base font-semibold text-muted-foreground ml-1.5">
              registered
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate">
            +{rewardPoints} pts for each signup
          </p>
        </div>

        {/* Card 3: Referral Status */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-gray-200/50 dark:border-gray-700/50 shadow-lg rounded-2xl">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-purple-500/20 text-purple-600 dark:text-purple-400 rounded-xl shrink-0">
              <Award className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Referral Status
            </p>
          </div>
          <p className="text-xl sm:text-2xl md:text-3xl font-extrabold text-foreground truncate">
            Active Member
          </p>
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate">
            Earn rewards on every friend
          </p>
        </div>

        {/* Card 4: Wallet Balance */}
        <div className="glass-card p-4 sm:p-5 md:p-6 border border-gray-200/50 dark:border-gray-700/50 shadow-lg rounded-2xl bg-gradient-to-br from-emerald-500/10 to-transparent">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="p-2 sm:p-2.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
              <Wallet className="size-4 sm:size-5" />
            </div>
            <p className="text-muted-foreground text-xs sm:text-sm font-semibold truncate">
              Rewards Wallet
            </p>
          </div>
          <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-foreground">
            AED {Number(walletBalance).toFixed(2)}
          </p>
          <p className="text-[11px] sm:text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1 truncate">
            Redeemable at checkout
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
              className="h-12 px-6 font-bold rounded-xl bg-primary hover:bg-orange-600 text-white shrink-0 shadow-md active:scale-95 transition-transform"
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

      {/* 4. Referral Points & Activity */}
      <div className="glass-card p-6 md:p-8 border border-gray-200/50 dark:border-gray-700/50 shadow-xl rounded-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 shadow-lg rounded-xl">
              <Gift className="size-6 text-inverse" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-foreground">
                Referral Points & Activity
              </h2>
              <p className="text-sm text-muted-foreground">
                Friends who registered using your referral code and points earned
              </p>
            </div>
          </div>
          {referrals.length > 0 && (
            <Badge variant="outline" className="font-semibold text-xs">
              {referrals.length} Activities
            </Badge>
          )}
        </div>

        {referrals.length > 0 ? (
          <div className="space-y-3">
            {referrals.map((ref: any, idx: number) => (
              <div
                key={ref._id || idx}
                className="flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:shadow-md transition-shadow"
              >
                <div className="flex items-center gap-4">
                  <div className="p-2.5 bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 rounded-xl font-bold text-sm shrink-0">
                    {ref.type === "product" ? (
                      <ShoppingBag className="size-5" />
                    ) : (
                      (ref.name || "F").charAt(0).toUpperCase()
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-foreground">{ref.name || "Friend"}</p>
                    <p className="text-xs text-muted-foreground">
                      {ref.type === "product"
                        ? "Product Referral Purchase"
                        : `Joined using your referral code · ${ref.date}`}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-base">
                    +{ref.points || rewardPoints} pts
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
            ))}
          </div>
        ) : (
          <div className="text-center py-10 px-4 border border-dashed border-border rounded-2xl bg-muted/20">
            <div className="w-12 h-12 rounded-full bg-orange-100 dark:bg-orange-950/40 text-orange-600 mx-auto flex items-center justify-center mb-3">
              <Users className="size-6" />
            </div>
            <h3 className="font-bold text-foreground text-lg mb-1">No referrals yet</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mb-4">
              Share your unique referral code with friends and family. As soon as they register, you will receive referral points right here!
            </p>
            <Button
              onClick={handleCopyCode}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl active:scale-95 transition-transform"
            >
              <Copy className="size-4 mr-2" /> Copy Your Referral Code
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {content}
      </div>
    </div>
  );
}
