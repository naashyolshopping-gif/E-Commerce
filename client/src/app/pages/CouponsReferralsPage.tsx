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
  ChevronRight,
  Sparkles,
  ShoppingBag,
  Info,
} from "lucide-react";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { toast } from "sonner";
import { referralsApi, couponsApi } from "@/services/api";
import { useAuth } from "../contexts/AuthContext";

export function CouponsReferralsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedReferral, setCopiedReferral] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [availableCoupons, setAvailableCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [applyCode, setApplyCode] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [data, coupons] = await Promise.all([
          referralsApi.stats().catch(() => null),
          couponsApi.list().catch(() => []),
        ]);
        setStats(data);
        setAvailableCoupons(Array.isArray(coupons) ? coupons : []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    if (user) fetchData();
  }, [user]);

  const handleApplyReferral = async () => {
    if (!applyCode.trim()) return;
    try {
      const res = await referralsApi.apply(applyCode);
      toast.success(res.message);
      const data = await referralsApi.stats();
      setStats(data);
      setApplyCode("");
    } catch (err: any) {
      toast.error(err.message || "Failed to apply code");
    }
  };

  const isGeneralEnabled = stats?.generalEnabled !== false;
  const referralCode = stats?.referralCode || user?.referralCode || "LOGIN TO SEE";
  const referralLink = typeof window !== "undefined" ? `${window.location.origin}/register?ref=${referralCode}` : "";
  const rewardPoints = stats?.referrerRewardValue || 100;

  const handleCopyCoupon = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success("Coupon code copied!");
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCopyReferralLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedReferral(true);
    toast.success("Referral link copied!");
    setTimeout(() => setCopiedReferral(false), 2000);
  };

  if (!user) {
    return (
      <div className="min-h-screen pt-24 pb-12 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Please login to see your rewards</h2>
          <Button onClick={() => router.push("/login")}>Login</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted dark:bg-transparent pt-24 pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div className="flex items-center gap-4">
            <div className="p-4 bg-primary/10 rounded-2xl">
              <Gift className="size-8 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-foreground">
                {isGeneralEnabled ? "Rewards & Referrals" : "My Coupons & Discounts"}
              </h1>
              <p className="text-muted-foreground">
                {isGeneralEnabled ? "Share with friends and earn rewards" : "View your available discounts and vouchers"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-card p-2 pl-4 rounded-2xl border shadow-sm">
            <div>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Wallet Balance</p>
              <p className="text-xl font-black text-primary">AED {(stats?.walletBalance ?? stats?.points ?? 0).toFixed(2)}</p>
            </div>
            <Button size="icon" variant="ghost" className="rounded-xl"><ChevronRight className="size-5" /></Button>
          </div>
        </div>

        <Tabs defaultValue={isGeneralEnabled ? "referrals" : "coupons"} className="space-y-8">
          <TabsList className="bg-card p-1.5 rounded-2xl border shadow-sm w-full md:w-auto h-auto">
            {isGeneralEnabled && (
              <TabsTrigger value="referrals" className="rounded-xl px-8 py-3 font-bold data-[state=active]:bg-primary data-[state=active]:text-inverse transition-all">
                <Users className="size-4 mr-2" />
                Referrals
              </TabsTrigger>
            )}
            <TabsTrigger value="coupons" className="rounded-xl px-8 py-3 font-bold data-[state=active]:bg-primary data-[state=active]:text-inverse transition-all">
              <Tag className="size-4 mr-2" />
              My Coupons
            </TabsTrigger>
          </TabsList>

          {isGeneralEnabled && (
            <TabsContent value="referrals" className="space-y-8 animate-in fade-in duration-500">
              {/* Referral Hero Card */}
              <Card className="overflow-hidden border-0 shadow-xl rounded-[2.5rem] bg-gradient-to-br from-primary via-orange-600 to-amber-600 p-8 md:p-12 text-inverse relative">
                <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
                  <div className="space-y-6">
                    <Badge className="bg-background/20 text-inverse border-0 py-1.5 px-4 rounded-full font-bold uppercase tracking-wider">
                      Referral Program
                    </Badge>
                    <h2 className="text-4xl md:text-5xl font-black leading-tight">
                      Refer a Friend, Get <span className="text-amber-200">{rewardPoints} Points</span>
                    </h2>
                    <p className="text-inverse/90 text-lg font-medium leading-relaxed">
                      Share your unique referral link. When friends register with your code, you'll earn {rewardPoints} referral points added directly to your rewards balance.
                    </p>

                    <div className="space-y-4 pt-4">
                      <p className="text-sm font-bold uppercase tracking-widest text-inverse/70">Your Referral Code</p>
                      <div className="flex gap-3">
                        <div className="flex-1 bg-background/15 backdrop-blur-md border border-white/30 rounded-2xl px-6 py-4 font-mono text-2xl font-black tracking-widest">
                          {referralCode}
                        </div>
                        <Button onClick={handleCopyReferralLink} className="h-full px-8 bg-background text-primary hover:bg-orange-50 font-black rounded-2xl shadow-lg">
                          {copiedReferral ? <Check className="size-6 text-green-600" /> : <Copy className="size-6" />}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* 4 Stat Cards: Total Referrals, Total Earned, General Points, Product Points */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-background/15 backdrop-blur-md border border-white/20 p-5 rounded-3xl">
                      <div className="bg-background/20 p-2.5 rounded-2xl w-fit mb-3">
                        <Users className="size-5 text-inverse" />
                      </div>
                      <p className="text-xs font-bold text-inverse/70 uppercase tracking-wider mb-1">Total Referrals</p>
                      <p className="text-3xl font-black">{stats?.referralCount || 0}</p>
                    </div>

                    <div className="bg-background/15 backdrop-blur-md border border-white/20 p-5 rounded-3xl">
                      <div className="bg-background/20 p-2.5 rounded-2xl w-fit mb-3">
                        <Trophy className="size-5 text-amber-200" />
                      </div>
                      <p className="text-xs font-bold text-inverse/70 uppercase tracking-wider mb-1">Total Points Earned</p>
                      <p className="text-3xl font-black text-amber-200">{Math.round(stats?.totalEarnedRewards || 0)} <span className="text-sm font-bold">Pts</span></p>
                    </div>

                    <div className="bg-background/15 backdrop-blur-md border border-white/20 p-5 rounded-3xl">
                      <div className="bg-background/20 p-2.5 rounded-2xl w-fit mb-3">
                        <Gift className="size-5 text-inverse" />
                      </div>
                      <p className="text-xs font-bold text-inverse/70 uppercase tracking-wider mb-1">General Referral Pts</p>
                      <p className="text-2xl font-black">{Math.round(stats?.generalReferralPoints || 0)} <span className="text-xs font-bold">Pts</span></p>
                    </div>

                    <div className="bg-background/15 backdrop-blur-md border border-white/20 p-5 rounded-3xl">
                      <div className="bg-background/20 p-2.5 rounded-2xl w-fit mb-3">
                        <Sparkles className="size-5 text-amber-200" />
                      </div>
                      <p className="text-xs font-bold text-inverse/70 uppercase tracking-wider mb-1">Product Referral Pts</p>
                      <p className="text-2xl font-black text-amber-200">{Math.round(stats?.productReferralPoints || 0)} <span className="text-xs font-bold">Pts</span></p>
                    </div>
                  </div>
                </div>
                <Sparkles className="absolute top-10 right-10 size-32 text-inverse/5 pointer-events-none" />
              </Card>

              {/* Apply Referral Code */}
              <Card className="p-8 border-0 shadow-sm rounded-3xl bg-card">
                <h3 className="text-xl font-bold mb-2">Got a referral code from a friend?</h3>
                <p className="text-muted-foreground mb-6">Enter their code below to link your account and earn rewards on your purchases.</p>
                <div className="flex gap-4 max-w-md">
                  <Input 
                    placeholder="Enter code (e.g. FRIEND50)" 
                    value={applyCode}
                    onChange={(e) => setApplyCode(e.target.value.toUpperCase())}
                    className="rounded-xl h-12 uppercase font-mono tracking-wider"
                  />
                  <Button onClick={handleApplyReferral} className="h-12 px-8 font-bold rounded-xl bg-primary hover:bg-orange-600 text-white">
                    Apply Code
                  </Button>
                </div>
              </Card>

              {/* Referral Activity / History */}
              {Array.isArray(stats?.referrals) && stats.referrals.length > 0 && (
                <Card className="p-8 border-0 shadow-sm rounded-3xl bg-card space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold text-foreground">Referral Activity</h3>
                    <Badge variant="outline" className="font-semibold text-xs">{stats.referrals.length} Activities</Badge>
                  </div>
                  <div className="divide-y divide-border">
                    {stats.referrals.map((ref: any, idx: number) => (
                      <div key={ref._id || idx} className="py-3.5 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-2.5 rounded-xl ${ref.type === "product" ? "bg-amber-500/10 text-amber-600" : "bg-primary/10 text-primary"}`}>
                            {ref.type === "product" ? <ShoppingBag className="size-5" /> : <Users className="size-5" />}
                          </div>
                          <div>
                            <p className="font-bold text-foreground text-sm">{ref.name}</p>
                            <p className="text-xs text-muted-foreground">{ref.type === "product" ? "Product Referral Purchase" : `Joined using code • ${ref.date}`}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-black text-emerald-600 text-sm">+{ref.points} Pts</span>
                          <span className="block text-[11px] text-muted-foreground uppercase">{ref.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </TabsContent>
          )}

          <TabsContent value="coupons" className="space-y-6 animate-in fade-in duration-500">
            {availableCoupons.length === 0 ? (
              <Card className="p-12 text-center border-0 shadow-sm rounded-3xl bg-card">
                <Tag className="size-12 mx-auto text-muted-foreground mb-4 opacity-50" />
                <h3 className="text-lg font-bold text-foreground mb-2">No Active Coupons</h3>
                <p className="text-muted-foreground text-sm">Check back soon for special promotions, discounts, and rewards!</p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {availableCoupons.map((coupon) => (
                  <Card key={coupon.id || coupon._id} className="group relative overflow-hidden border-0 shadow-md rounded-3xl bg-card flex flex-col sm:flex-row">
                    <div className="bg-gradient-to-br from-primary to-orange-600 sm:w-1/3 p-8 flex flex-col items-center justify-center text-inverse text-center relative overflow-hidden">
                      <div className="relative z-10">
                        <p className="text-4xl font-black">{coupon.discount || coupon.discountValue}{coupon.discountType === "percentage" ? "%" : "$"}</p>
                        <p className="text-sm font-bold uppercase tracking-widest mt-1 opacity-80">OFF</p>
                      </div>
                      <div className="absolute top-0 left-0 w-full h-full flex items-center justify-center opacity-10">
                        <Tag className="size-32 rotate-12" />
                      </div>
                    </div>
                    <div className="flex-1 p-8">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="text-xl font-black text-foreground uppercase tracking-tight">{coupon.code}</h3>
                        <Badge variant="outline" className="rounded-full font-bold border-green-500 text-green-600">ACTIVE</Badge>
                      </div>
                      <p className="text-muted-foreground font-medium mb-6">{coupon.description || coupon.details || "Special discount coupon"}</p>
                      <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground uppercase tracking-widest mb-6">
                        <Clock className="size-3.5" />
                        Expires {coupon.expiryDate ? new Date(coupon.expiryDate).toLocaleDateString() : "30 days"}
                      </div>
                      <Button 
                        variant="outline" 
                        onClick={() => handleCopyCoupon(coupon.code)}
                        className="w-full h-12 rounded-xl font-bold border-2 border-border hover:border-primary hover:text-primary transition-all group"
                      >
                        {copiedCode === coupon.code ? <Check className="size-4 mr-2" /> : <Copy className="size-4 mr-2 group-hover:scale-110 transition-transform" />}
                        {copiedCode === coupon.code ? "Copied!" : "Copy Code"}
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
