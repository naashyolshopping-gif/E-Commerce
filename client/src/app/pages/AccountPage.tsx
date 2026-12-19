"use client";

import { useEffect, useState, useRef } from "react";
import { User, Package, Heart, Gift, Settings, LogOut, Mail, Phone, MapPin, Award, RotateCcw, AlertCircle, CheckCircle2, Clock, XCircle, Ticket, Star, TrendingUp, Zap, Copy, Check, Share2, Users, Camera, Upload, Trash2, Loader2, Search, FileText, Eye, EyeOff, Truck, Printer, CreditCard, Plus, Pencil } from "lucide-react";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Separator } from "../components/ui/separator";
import { Badge } from "../components/ui/badge";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../contexts/AuthContext";
import { addressesApi, ordersApi, returnsApi, reviewsApi, referralsApi, couponsApi, uploadApi, paymentsApi, authApi, settingsApi } from "../../services/api";
import { validateUserImageFile, ALLOWED_USER_IMAGE_ACCEPT, MAX_USER_IMAGE_SIZE_MB } from "@/utils/imageUploadValidation";
import { COUNTRIES, getCountryCodeByName, getCountryNameByCode } from "@/utils/countries";
import { toast } from "sonner";
import { OrdersPage } from "./OrdersPage";
import { WishlistPage } from "./WishlistPage";
import { CouponsReferralsPage } from "./CouponsReferralsPage";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../components/ui/dialog";

const VALID_TABS = ["profile", "orders", "returns", "reviews", "wishlist", "rewards"];

export function AccountPage() {
  const navigate = useRouter();
  const searchParams = useSearchParams();
  const paramTab = searchParams?.get("tab");
  const [activeTab, setActiveTab] = useState(
    paramTab && VALID_TABS.includes(paramTab) ? paramTab : "profile"
  );

  useEffect(() => {
    const tab = searchParams?.get("tab");
    if (tab && VALID_TABS.includes(tab)) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    navigate.replace(`/account?tab=${val}`, { scroll: false });
  };
  const { user, loading: authLoading, updateUser, updateAvatar, logout } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState({ street: "", city: "", state: "", pincode: "", country: "", countryCode: "" });
  const [addressId, setAddressId] = useState<string | null>(null);
  const [addressesList, setAddressesList] = useState<any[]>([]);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressForm, setAddressForm] = useState({
    firstName: "",
    lastName: "",
    fullName: "",
    phone: "",
    street: "",
    city: "",
    state: "",
    pincode: "",
    country: "",
    countryCode: "",
    type: "Home",
    isDefault: false,
  });
  const [savingAddrModal, setSavingAddrModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [orders, setOrders] = useState<Array<{ _id: string; orderNumber?: string; returnStatus?: string; items: Array<{ title?: string; quantity: number; price: number; attributes?: Array<{ name: string; value: string }> }>; totalAmount: number; orderStatus: string; createdAt: string }>>([]);
  const [returns, setReturns] = useState<Array<{ id: string; orderNumber: string; productName: string; status: string; requestDate: string; refundAmount: number; reason: string; isForceReturn?: boolean; adminNotes?: string }>>([]);
  const [reviews, setReviews] = useState<Array<{ _id: string; rating: number; comment: string; isApproved: boolean; createdAt: string; product?: { title?: string } }>>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [referralStats, setReferralStats] = useState<any>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [userCoupons, setUserCoupons] = useState<any[]>([]);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [gdprEnabled, setGdprEnabled] = useState(true);
  const [exportingData, setExportingData] = useState(false);

  const fetchAddresses = () => {
    addressesApi.list()
      .then((items) => {
        const list = Array.isArray(items) ? items : [];
        setAddressesList(list);
        const def = (list.find((a: any) => a.isDefault) || list[0]) as any;
        if (def) {
          setAddressId(def._id || null);
          setAddress({
            street: def.street || "",
            city: def.city || "",
            state: def.state || "",
            pincode: def.pincode || "",
            country: def.country || getCountryNameByCode(def.countryCode) || "",
            countryCode: def.countryCode || getCountryCodeByName(def.country) || "",
          });
        }
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    if (!authLoading && !user) navigate.replace("/login?redirect=/account");
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setEmail(user.email || "");
    setPhone(user.phone || "");

    fetchAddresses();

    referralsApi.stats()
      .then((data) => setReferralStats(data))
      .catch(() => undefined);

    couponsApi.list()
      .then((data) => setUserCoupons(Array.isArray(data) ? data : []))
      .catch(() => undefined);

    setActivityLoading(true);
    Promise.all([ordersApi.myOrders(), returnsApi.myReturns(), reviewsApi.myReviews()])
      .then(([ordersData, returnsData, reviewsData]) => {
        setOrders(ordersData);
        setReturns(returnsData.map((item: any) => ({
          id: item._id,
          orderNumber: (item.orderId as any)?.orderNumber || (item.orderId?._id ? `ORD-${item.orderId._id.slice(-6).toUpperCase()}` : (item.orderId ? `ORD-${String(item.orderId).slice(-6).toUpperCase()}` : "Order")),
          productName: item.items?.map((entry: any) => entry.productId?.title || "Product").join(", ") || "Returned product",
          status: item.status,
          requestDate: item.createdAt,
          refundAmount: item.refundAmount || 0,
          reason: item.reason || (item.isForce ? "Force Return / Refund" : "Return requested"),
          isForceReturn: Boolean(item.isForce || item.tag?.includes("Force") || item.type?.includes("Force")),
          adminNotes: item.adminNotes || "",
        })));
        setReviews(reviewsData);
      })
      .catch(() => toast.error("Unable to load your account activity"))
      .finally(() => setActivityLoading(false));
  }, [user]);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateUser(name, email, phone);
      toast.success("Profile updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const saveAddress = async () => {
    if (!user || !name || !phone || !address.street || !address.city || !address.state || !address.pincode) {
      toast.error("Complete all address fields first");
      return;
    }
    setSavingAddress(true);
    try {
      const body = { fullName: name, phone, ...address, isDefault: true };
      const saved = addressId ? await addressesApi.update(addressId, body) : await addressesApi.add(body);
      setAddressId((saved as { _id?: string })._id || addressId);
      toast.success("Address saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save address");
    } finally {
      setSavingAddress(false);
    }
  };

  const handleOpenAddAddress = () => {
    setEditingAddressId(null);
    const defaultName = (name || user?.name || "").trim();
    const parts = defaultName.split(/\s+/).filter(Boolean);
    setAddressForm({
      firstName: parts[0] || "",
      lastName: parts.slice(1).join(" ") || "",
      fullName: defaultName,
      phone: phone || user?.phone || "",
      street: "",
      city: "",
      state: "",
      pincode: "",
      country: "",
      countryCode: "",
      type: "Home",
      isDefault: addressesList.length === 0,
    });
    setAddressModalOpen(true);
  };

  const handleOpenEditAddress = (addr: any) => {
    setEditingAddressId(addr._id);
    const rawFull = (addr.fullName || name || "").trim();
    const parts = rawFull.split(/\s+/).filter(Boolean);
    const fName = addr.firstName || parts[0] || "";
    const lName = addr.lastName || parts.slice(1).join(" ") || "";
    const resolvedCode = (addr.countryCode || getCountryCodeByName(addr.country) || "").toUpperCase();
    const resolvedName = addr.country || getCountryNameByCode(resolvedCode) || "";
    setAddressForm({
      firstName: fName,
      lastName: lName,
      fullName: `${fName} ${lName}`.trim() || rawFull,
      phone: addr.phone || phone || "",
      street: addr.street || "",
      city: addr.city || "",
      state: addr.state || "",
      pincode: addr.pincode || "",
      country: resolvedName,
      countryCode: resolvedCode,
      type: addr.type || "Home",
      isDefault: Boolean(addr.isDefault),
    });
    setAddressModalOpen(true);
  };

  const handleSaveAddressModal = async () => {
    if (
      !addressForm.firstName.trim() ||
      !addressForm.lastName.trim() ||
      !addressForm.phone.trim() ||
      !addressForm.street.trim() ||
      !addressForm.city.trim() ||
      !addressForm.state.trim() ||
      !addressForm.pincode.trim() ||
      !addressForm.countryCode.trim()
    ) {
      toast.error("Please fill in all address fields including Country, First Name and Last Name");
      return;
    }
    const payload = {
      ...addressForm,
      firstName: addressForm.firstName.trim(),
      lastName: addressForm.lastName.trim(),
      fullName: `${addressForm.firstName.trim()} ${addressForm.lastName.trim()}`.trim(),
      countryCode: addressForm.countryCode.trim().toUpperCase(),
      country: addressForm.country.trim() || getCountryNameByCode(addressForm.countryCode),
    };
    setSavingAddrModal(true);
    try {
      if (editingAddressId) {
        await addressesApi.update(editingAddressId, payload);
        toast.success("Address updated successfully!");
      } else {
        await addressesApi.add(payload);
        toast.success("Address added successfully!");
      }
      setAddressModalOpen(false);
      fetchAddresses();
    } catch (err: any) {
      toast.error(err.message || "Failed to save address");
    } finally {
      setSavingAddrModal(false);
    }
  };

  const handleSetDefaultAddress = async (id: string) => {
    try {
      await addressesApi.update(id, { isDefault: true });
      toast.success("Default address updated!");
      fetchAddresses();
    } catch (err: any) {
      toast.error(err.message || "Failed to set default address");
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await addressesApi.delete(id);
      toast.success("Address removed!");
      fetchAddresses();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete address");
    }
  };

  useEffect(() => {
    settingsApi.get()
      .then((s: any) => {
        if (s && s.gdpr !== undefined) {
          setGdprEnabled(s.gdpr !== false);
        }
      })
      .catch(() => {});
  }, []);

  const handleExportData = async () => {
    try {
      setExportingData(true);
      const data = await authApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nashyol-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Personal data exported successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to export data");
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      toast.error("Please enter your account password to confirm deletion.");
      return;
    }
    setDeletingAccount(true);
    try {
      await authApi.deleteAccount(deletePassword);
      toast.success("Your account has been deleted permanently.");
      await logout();
      navigate.push("/login");
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || "";
      if (errMsg.toLowerCase().includes("password") || errMsg.toLowerCase().includes("incorrect") || errMsg.toLowerCase().includes("invalid")) {
        toast.error("Incorrect password! Account deletion cancelled.");
      } else {
        toast.error(errMsg || "Failed to delete account. Incorrect password.");
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUserImageFile(file);
    if (!validation.valid) {
      toast.error(validation.error || `Image size must be less than ${MAX_USER_IMAGE_SIZE_MB}MB`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      setUploadingAvatar(true);
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        try {
          // Attempt to upload to upload endpoint
          const uploadRes = await uploadApi.uploadBase64({ image: base64, folder: "avatars" });
          const avatarUrl = uploadRes.url || base64;
          await updateAvatar(avatarUrl);
          toast.success("Profile picture updated successfully!");
        } catch {
          // Fallback to storing base64 image data directly
          try {
            await updateAvatar(base64);
            toast.success("Profile picture updated!");
          } catch (innerErr: any) {
            toast.error(innerErr.message || "Failed to update profile picture");
          }
        } finally {
          setUploadingAvatar(false);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setUploadingAvatar(false);
      toast.error(err.message || "Error reading image file");
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      setUploadingAvatar(true);
      await updateAvatar("");
      toast.success("Profile picture removed");
    } catch {
      toast.error("Failed to remove profile picture");
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (authLoading || !user) return <div className="min-h-screen flex items-center justify-center">Loading...</div>;

  const getStatusIcon = (status: string) => {
    const s = (status || "").toLowerCase();
    switch (s) {
      case "refunded":
        return <CheckCircle2 className="size-5 text-emerald-500" />;
      case "approved":
        return <CheckCircle2 className="size-5 text-green-500" />;
      case "pending":
        return <Clock className="size-5 text-yellow-500" />;
      case "processing":
        return <AlertCircle className="size-5 text-blue-500" />;
      case "rejected":
        return <XCircle className="size-5 text-red-500" />;
      default:
        return <Clock className="size-5 text-muted-foreground" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    const variants: Record<string, { className: string; label: string }> = {
      refunded: {
        className: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800",
        label: "Refunded",
      },
      approved: {
        className: "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800",
        label: "Approved",
      },
      pending: {
        className: "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800",
        label: "Pending Review",
      },
      processing: {
        className: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800",
        label: "Processing",
      },
      rejected: {
        className: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800",
        label: "Rejected",
      },
    };

    const variant = variants[s] || variants.pending;
    return (
      <Badge className={variant.className}>
        {variant.label}
      </Badge>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 dark:from-transparent dark:via-transparent dark:to-transparent dark:bg-transparent pb-20 md:pb-0">
      {/* Enhanced Hero Header with Glassmorphic Effect */}
      <div className="relative overflow-hidden">
        {/* Decorative Background */}
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 dark:from-orange-600 dark:to-orange-800"></div>
        <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg%20width=%2260%22%20height=%2260%22%20viewBox=%220%200%2060%2060%22%20xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cpath%20d=%22M36%2018c3.314%200%206%202.686%206%206s-2.686%206-6%206-6-2.686-6-6%202.686-6%206-6z%22%20fill=%22%23fff%22%20fill-opacity=%220.05%22/%3E%3C/svg%3E')] opacity-30"></div>
        
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 md:gap-6">
              {/* Avatar with Camera Upload & First Letter Fallback */}
              <div className="relative group">
                <div className="absolute inset-0 bg-background/30 rounded-full blur-xl"></div>
                <div className="relative size-20 md:size-24 bg-gradient-to-br from-white to-orange-100 dark:from-orange-200 dark:to-orange-300 rounded-full flex items-center justify-center text-[var(--primary-color)] font-bold text-2xl md:text-3xl flex-shrink-0 shadow-2xl ring-4 ring-white/50 overflow-hidden">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(user.name?.trim()?.charAt(0) || "U").toUpperCase()}</span>
                  )}

                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                      <Loader2 className="size-6 text-white animate-spin" />
                    </div>
                  )}
                </div>

                {/* Camera upload action button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="absolute -bottom-1 -right-1 size-7 md:size-8 bg-[var(--primary-color)] hover:bg-orange-600 text-white rounded-full border-2 border-white dark:border-gray-900 shadow-lg flex items-center justify-center transition-transform hover:scale-110 active:scale-95 cursor-pointer disabled:opacity-50"
                  title={`Upload profile picture (Max ${MAX_USER_IMAGE_SIZE_MB}MB · JPG, PNG, WebP)`}
                >
                  <Camera className="size-3.5 md:size-4" />
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_USER_IMAGE_ACCEPT}
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
              </div>
              
              {/* User Info */}
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl md:text-4xl font-bold text-inverse truncate mb-1 drop-shadow-lg">{user.name}</h1>
                <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-4">
                  {user.email && (
                    <div className="flex items-center gap-2 text-inverse/90 text-sm md:text-base">
                      <Mail className="size-4" />
                      <span className="truncate">{user.email}</span>
                    </div>
                  )}
                  {(user.phone || phone) && (
                    <div className="flex items-center gap-2 text-inverse/90 text-sm md:text-base">
                      <Phone className="size-4" />
                      <span>{user.phone || phone}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Logout button in Hero Header */}
            <div className="flex items-center">
              <Button
                variant="outline"
                onClick={async () => {
                  await logout();
                  toast.success("Logged out successfully");
                  navigate.push("/login");
                }}
                className="bg-white/10 hover:bg-white/20 text-inverse border-white/30 backdrop-blur-md shadow-md gap-2 font-medium"
              >
                <LogOut className="size-4" />
                <span>Logout</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          {/* Glassmorphic Tabs */}
          <TabsList className="glass-card grid w-full grid-cols-3 md:grid-cols-6 mb-6 md:mb-8 h-auto p-1.5 border border-gray-200/50 dark:border-gray-700/50 shadow-lg rounded-xl">
            <TabsTrigger value="profile" className="flex-col md:flex-row gap-1 md:gap-2 py-3 md:py-2.5 text-xs md:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-[var(--primary-color)] data-[state=active]:to-orange-600 data-[state=active]:text-inverse data-[state=active]:shadow-lg transition-all rounded-lg min-h-[60px] md:min-h-[48px]">
              <User className="size-5 md:size-5" />
              <span className="text-[10px] md:text-sm">Profile</span>
            </TabsTrigger>
            <TabsTrigger value="orders" className="flex-col md:flex-row gap-1 md:gap-2 py-3 md:py-2.5 text-xs md:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-[var(--primary-color)] data-[state=active]:to-orange-600 data-[state=active]:text-inverse data-[state=active]:shadow-lg transition-all rounded-lg min-h-[60px] md:min-h-[48px]">
              <Package className="size-5" />
              <span className="text-[10px] md:text-sm">Orders</span>
            </TabsTrigger>
            <TabsTrigger value="returns" className="flex-col md:flex-row gap-1 md:gap-2 py-3 md:py-2.5 text-xs md:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-[var(--primary-color)] data-[state=active]:to-orange-600 data-[state=active]:text-inverse data-[state=active]:shadow-lg transition-all rounded-lg min-h-[60px] md:min-h-[48px]">
              <RotateCcw className="size-5 md:size-5" />
              <span className="text-[10px] md:text-sm">Returns</span>
            </TabsTrigger>
            <TabsTrigger value="reviews" className="flex-col md:flex-row gap-1 md:gap-2 py-3 md:py-2.5 text-xs md:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-[var(--primary-color)] data-[state=active]:to-orange-600 data-[state=active]:text-inverse data-[state=active]:shadow-lg transition-all rounded-lg min-h-[60px] md:min-h-[48px]">
              <Star className="size-5" />
              <span className="text-[10px] md:text-sm">Reviews</span>
            </TabsTrigger>
            <TabsTrigger value="wishlist" className="flex-col md:flex-row gap-1 md:gap-2 py-3 md:py-2.5 text-xs md:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-[var(--primary-color)] data-[state=active]:to-orange-600 data-[state=active]:text-inverse data-[state=active]:shadow-lg transition-all rounded-lg min-h-[60px] md:min-h-[48px]">
              <Heart className="size-5 md:size-5" />
              <span className="text-[10px] md:text-sm">Wishlist</span>
            </TabsTrigger>
            <TabsTrigger value="rewards" className="flex-col md:flex-row gap-1 md:gap-2 py-3 md:py-2.5 text-xs md:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-[var(--primary-color)] data-[state=active]:to-orange-600 data-[state=active]:text-inverse data-[state=active]:shadow-lg transition-all rounded-lg min-h-[60px] md:min-h-[48px]">
              <Gift className="size-5 md:size-5" />
              <span className="text-[10px] md:text-sm">Rewards</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="space-y-4 md:space-y-6">
            {/* Personal Information Display Card (Read-Only) */}
            <div className="glass-panel p-6 md:p-8 max-w-2xl hover:shadow-2xl transition-all duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 md:mb-8">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-2xl shadow-lg">
                    <User className="size-5 md:size-6 text-inverse" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-bold text-foreground">
                      Profile Information
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Account details are fixed after registration
                    </p>
                  </div>
                </div>
                {Boolean(user?.isVerified || orders.length > 0) ? (
                  <Badge variant="outline" className="w-fit bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 font-semibold px-3 py-1 flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5" />
                    Verified Account
                  </Badge>
                ) : (
                  <Badge variant="outline" className="w-fit bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400 font-semibold px-3 py-1 flex items-center gap-1.5" title="Make at least 1 purchase to get verified">
                    <AlertCircle className="size-3.5" />
                    Unverified Account
                  </Badge>
                )}
              </div>

              {/* Profile Photo Management Row */}
              <div className="mb-6 p-4 rounded-xl bg-background/80 dark:bg-card/80 border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="size-14 rounded-full bg-gradient-to-br from-[var(--primary-color)] to-orange-600 text-inverse font-bold text-xl flex items-center justify-center overflow-hidden border-2 border-[var(--primary-color)]/20 shadow-md shrink-0">
                    {user.avatar ? (
                      <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{(user.name?.trim()?.charAt(0) || "U").toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Profile Picture</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {user.avatar ? "Custom photo is set" : `Showing first letter "${(user.name?.trim()?.charAt(0) || "U").toUpperCase()}"`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="gap-1.5 text-xs font-medium"
                  >
                    {uploadingAvatar ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                    <span>{user.avatar ? "Change Photo" : "Upload Photo"}</span>
                  </Button>
                  {user.avatar && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveAvatar}
                      disabled={uploadingAvatar}
                      className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 text-xs gap-1"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Remove</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Full Name Display */}
                <div className="p-4 rounded-xl bg-background/70 dark:bg-card/70 border border-border shadow-sm">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1.5">
                    <User className="size-4 text-[var(--primary-color)]" />
                    <span className="text-xs font-semibold uppercase tracking-wider">Full Name</span>
                  </div>
                  <p className="text-base font-bold text-foreground truncate">
                    {user.name || name || "—"}
                  </p>
                </div>

                {/* Phone Number Display */}
                <div className="p-4 rounded-xl bg-background/70 dark:bg-card/70 border border-border shadow-sm">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1.5">
                    <Phone className="size-4 text-[var(--primary-color)]" />
                    <span className="text-xs font-semibold uppercase tracking-wider">Phone Number</span>
                  </div>
                  <p className="text-base font-bold text-foreground truncate">
                    {user.phone || phone || "Not provided"}
                  </p>
                </div>

                {/* Email Address Display */}
                <div className="p-4 rounded-xl bg-background/70 dark:bg-card/70 border border-border shadow-sm md:col-span-2">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1.5">
                    <Mail className="size-4 text-[var(--primary-color)]" />
                    <span className="text-xs font-semibold uppercase tracking-wider">Email Address</span>
                  </div>
                  <p className="text-base font-bold text-foreground truncate font-mono">
                    {user.email || email || "—"}
                  </p>
                </div>
              </div>
            </div>

            {/* Delivery Addresses Management per Issue 40 */}
            <div className="glass-card p-5 md:p-7 max-w-2xl border border-gray-200/50 dark:border-gray-700/50 shadow-xl hover:shadow-2xl transition-shadow duration-300">
              <div className="flex items-center justify-between gap-3 mb-5 md:mb-7 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-xl shadow-lg">
                    <MapPin className="size-5 md:size-6 text-inverse" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-bold text-foreground">
                      Delivery Addresses
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Manage your delivery locations & select default shipping address
                    </p>
                  </div>
                </div>
                <Button
                  onClick={handleOpenAddAddress}
                  className="bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-semibold text-xs sm:text-sm h-10 px-4 rounded-xl shadow-md gap-1.5"
                >
                  <Plus className="size-4" />
                  <span>Add New Address</span>
                </Button>
              </div>

              {addressesList.length === 0 ? (
                <div className="text-center py-8 px-4 border border-dashed border-border rounded-2xl bg-card/40">
                  <MapPin className="size-10 text-muted-foreground/60 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-foreground">No saved addresses yet</p>
                  <p className="text-xs text-muted-foreground mt-1 mb-4">Add your shipping address for fast 1-click checkout</p>
                  <Button
                    onClick={handleOpenAddAddress}
                    variant="outline"
                    className="border-orange-500/40 text-[var(--primary-color)] hover:bg-orange-500/10 text-xs font-semibold rounded-xl"
                  >
                    + Add Your First Address
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  {addressesList.map((addr: any) => (
                    <div
                      key={addr._id}
                      className={`relative p-4 rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                        addr.isDefault
                          ? "bg-orange-500/5 dark:bg-orange-500/10 border-[var(--primary-color)] shadow-sm"
                          : "bg-card/70 border-border hover:border-gray-400 dark:hover:border-gray-600"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {addr.type || "Home"}
                          </span>
                          {addr.isDefault && (
                            <Badge className="bg-emerald-600 text-white text-[10px] px-2 py-0.5 font-bold border-0">
                              ✓ Default
                            </Badge>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-foreground mb-1">{addr.fullName}</h4>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mb-2 font-mono">
                          <Phone className="size-3" /> {addr.phone}
                        </p>
                        <p className="text-xs text-foreground/90 leading-relaxed">
                          {addr.street}, {addr.city}, {addr.state} - <span className="font-mono font-semibold">{addr.pincode}</span>
                          {(addr.country || addr.countryCode) && (
                            <span className="block text-[11px] text-muted-foreground mt-0.5 font-medium">
                              {addr.country || getCountryNameByCode(addr.countryCode)} {addr.countryCode ? `(${addr.countryCode})` : ""}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-border/60 gap-2">
                        {!addr.isDefault ? (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr._id)}
                            className="text-xs text-[var(--primary-color)] hover:underline font-semibold cursor-pointer"
                          >
                            Set as Default
                          </button>
                        ) : (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">Primary Address</span>
                        )}
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => handleOpenEditAddress(addr)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            title="Edit Address"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr._id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Delete Address"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Address Dialog Modal */}
            <Dialog open={addressModalOpen} onOpenChange={setAddressModalOpen}>
              <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-foreground">
                    {editingAddressId ? "Edit Delivery Address" : "Add New Delivery Address"}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Provide accurate contact and address details for smooth package delivery.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">First Name *</Label>
                      <Input
                        value={addressForm.firstName}
                        onChange={(e) => setAddressForm({ ...addressForm, firstName: e.target.value, fullName: `${e.target.value} ${addressForm.lastName}`.trim() })}
                        placeholder="e.g. John"
                        className="h-10 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Last Name *</Label>
                      <Input
                        value={addressForm.lastName}
                        onChange={(e) => setAddressForm({ ...addressForm, lastName: e.target.value, fullName: `${addressForm.firstName} ${e.target.value}`.trim() })}
                        placeholder="e.g. Doe"
                        className="h-10 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Phone Number *</Label>
                    <Input
                      value={addressForm.phone}
                      onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                      placeholder="e.g. +971 50 123 4567"
                      className="h-10 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Street / Building / Flat *</Label>
                    <Input
                      value={addressForm.street}
                      onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                      placeholder="e.g. Flat 402, Al Barsha Heights, Street 12"
                      className="h-10 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">City *</Label>
                      <Input
                        value={addressForm.city}
                        onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                        placeholder="Dubai"
                        className="h-10 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">State / Emirate *</Label>
                      <Input
                        value={addressForm.state}
                        onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                        placeholder="Dubai"
                        className="h-10 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">ZIP / Pincode *</Label>
                      <Input
                        value={addressForm.pincode}
                        onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value })}
                        placeholder="00000"
                        className="h-10 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="modal-country" className="text-xs font-semibold">Country *</Label>
                    <select
                      id="modal-country"
                      value={addressForm.countryCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setAddressForm({
                          ...addressForm,
                          countryCode: code,
                          country: getCountryNameByCode(code),
                        });
                      }}
                      className="w-full h-10 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)] cursor-pointer"
                    >
                      <option value="">Select Country</option>
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Address Type</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {["Home", "Office", "Other"].map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setAddressForm({ ...addressForm, type: t })}
                          className={`h-9 rounded-xl text-xs font-semibold border transition-all ${
                            addressForm.type === t
                              ? "bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-xs"
                              : "bg-card border-border hover:bg-muted text-foreground"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="addr-is-default"
                      checked={addressForm.isDefault}
                      onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
                      className="rounded border-gray-300 text-[var(--primary-color)] focus:ring-[var(--primary-color)] cursor-pointer"
                    />
                    <Label htmlFor="addr-is-default" className="text-xs cursor-pointer text-foreground">
                      Make this my default shipping address
                    </Label>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setAddressModalOpen(false)}
                      disabled={savingAddrModal}
                      className="text-xs h-10 px-4"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={handleSaveAddressModal}
                      disabled={savingAddrModal}
                      className="bg-[var(--primary-color)] hover:bg-orange-600 text-white font-semibold text-xs h-10 px-5 shadow-sm"
                    >
                      {savingAddrModal ? "Saving..." : editingAddressId ? "Update Address" : "Save Address"}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            {/* GDPR Data Privacy & Portability Section */}
            {gdprEnabled && (
              <div className="glass-panel p-6 md:p-8 max-w-2xl border border-border/80 rounded-3xl shadow-sm space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-2xl">
                    <FileText className="size-6" />
                  </div>
                  <div>
                    <h3 className="text-lg md:text-xl font-bold text-foreground">
                      Data Privacy & Compliance (GDPR)
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Download a machine-readable copy of your personal data or request account erasure
                    </p>
                  </div>
                </div>
                <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
                  In compliance with GDPR Article 20 (Right to Data Portability), you can export all your personal profile details, saved addresses, orders, and reviews at any time.
                </p>
                <Button
                  type="button"
                  onClick={handleExportData}
                  disabled={exportingData}
                  variant="outline"
                  className="border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-semibold text-xs md:text-sm h-11 px-5 gap-2 rounded-xl"
                >
                  {exportingData ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Exporting Data...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="size-4 rotate-180" />
                      <span>Export My Personal Data (JSON)</span>
                    </>
                  )}
                </Button>
              </div>
            )}

            {/* Danger Zone: Permanent Account Deletion (Always available to users) */}
            <div className="p-6 md:p-8 max-w-2xl bg-red-50/80 dark:bg-red-950/20 border border-red-200/80 dark:border-red-900/60 rounded-3xl shadow-md space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-red-500/10 dark:bg-red-500/20 rounded-2xl">
                  <AlertCircle className="size-6 text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h3 className="text-lg md:text-xl font-bold text-red-700 dark:text-red-400">
                    Danger Zone - Delete Account
                  </h3>
                  <p className="text-xs text-red-600/80 dark:text-red-300/80 mt-0.5">
                    Permanently delete your profile and user account (Right to Erasure)
                  </p>
                </div>
              </div>
              <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
                Once you delete your account, all your personal information, saved preferences, and account history will be permanently erased. This action is irreversible and requires confirmation.
              </p>
              <Button
                variant="destructive"
                onClick={() => {
                  setDeletePassword("");
                  setDeleteModalOpen(true);
                }}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs md:text-sm h-11 px-6 gap-2 rounded-xl shadow-md transition-all"
              >
                <Trash2 className="size-4" />
                <span>Delete Account Permanently</span>
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="orders">
            <OrdersPage hideHero={true} />
          </TabsContent>

          <TabsContent value="returns">
            <div className="space-y-4 md:space-y-6">
              {activityLoading ? <p className="text-muted-foreground">Loading your returns...</p> : returns.length === 0 ? (
                <div className="glass-card p-8 text-center text-muted-foreground">You have no returned products.</div>
              ) : returns.map((ret) => (
                <div key={ret.id} className="glass-card p-5 md:p-7 max-w-2xl border border-gray-200/50 dark:border-gray-700/50 shadow-xl hover:shadow-2xl transition-shadow duration-300">
                  <div className="flex items-center gap-3 mb-5 md:mb-7">
                    <div className="p-3 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-xl shadow-lg">
                      <RotateCcw className="size-5 md:size-6 text-inverse" />
                    </div>
                    <div>
                      <h2 className="text-xl md:text-2xl font-bold text-foreground">
                        {ret.isForceReturn ? "Force Return / Refund" : "Return Request"}
                      </h2>
                      {ret.isForceReturn && (
                        <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                          Initiated by Administrator
                        </span>
                      )}
                    </div>
                  </div>

                  {ret.isForceReturn && (
                    <div className="mb-5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                      <RotateCcw className="size-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div className="flex-1 space-y-1">
                        <div className="font-bold flex items-center justify-between">
                          <span>Force Return Initiated by Administrator</span>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                            Admin Action
                          </span>
                        </div>
                        {ret.reason && (
                          <p className="text-xs">
                            <span className="font-semibold text-amber-950 dark:text-amber-100">Admin Reason: </span>
                            <span>{ret.reason}</span>
                          </p>
                        )}
                        {ret.adminNotes && (
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            <span className="font-semibold">Admin Notes: </span>
                            <span>{ret.adminNotes}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                      <div className="space-y-2">
                        <Label className="text-sm md:text-base font-semibold text-muted-foreground flex items-center gap-2">
                          Order Number
                        </Label>
                        <Input 
                          defaultValue={ret.orderNumber} 
                          className="glass-input border-gray-300 dark:border-gray-600 focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/20 h-12 text-base" 
                          readOnly
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm md:text-base font-semibold text-muted-foreground flex items-center gap-2">
                          Product Name
                        </Label>
                        <Input 
                          defaultValue={ret.productName} 
                          className="glass-input border-gray-300 dark:border-gray-600 focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/20 h-12 text-base" 
                          readOnly
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-sm md:text-base font-semibold text-muted-foreground flex items-center gap-2">
                        <Mail className="size-4" />
                        Request Date
                      </Label>
                      <Input 
                        defaultValue={ret.requestDate} 
                        className="glass-input border-gray-300 dark:border-gray-600 focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/20 h-12 text-base" 
                        readOnly
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-sm md:text-base font-semibold text-muted-foreground flex items-center gap-2">
                        <Phone className="size-4" />
                        Refund Amount
                      </Label>
                      <Input 
                        defaultValue={`AED ${ret.refundAmount.toFixed(2)}`} 
                        className="glass-input border-gray-300 dark:border-gray-600 focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/20 h-12 text-base" 
                        readOnly
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-sm md:text-base font-semibold text-muted-foreground flex items-center gap-2">
                        <MapPin className="size-4" />
                        Reason
                      </Label>
                      <Input 
                        defaultValue={ret.reason} 
                        className="glass-input border-gray-300 dark:border-gray-600 focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/20 h-12 text-base" 
                        readOnly
                      />
                    </div>
                    
                    <div className="pt-2">
                      <div className="flex items-center gap-4">
                        {getStatusIcon(ret.status)}
                        {getStatusBadge(ret.status)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="reviews" className="space-y-4 md:space-y-6">
            {activityLoading ? <p className="text-muted-foreground">Loading your reviews...</p> : reviews.length === 0 ? (
              <div className="glass-card p-8 text-center text-muted-foreground">You have not written any reviews.</div>
            ) : reviews.map((review) => (
              <div key={review._id} className="glass-card p-5 md:p-7 max-w-3xl border border-gray-200/50 dark:border-gray-700/50 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <h2 className="text-lg font-bold text-foreground">{review.product?.title || "Product review"}</h2>
                  <Badge className={review.isApproved ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}>
                    {review.isApproved ? "Published" : "Pending"}
                  </Badge>
                </div>
                <div className="flex items-center gap-1 text-yellow-500 mb-3" aria-label={`${review.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }, (_, index) => <Star key={index} className={`size-4 ${index < review.rating ? "fill-current" : "text-muted-foreground"}`} />)}
                </div>
                <p className="text-foreground">{review.comment}</p>
                <p className="text-sm text-muted-foreground mt-3">{new Date(review.createdAt).toLocaleDateString()}</p>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="wishlist">
            <WishlistPage hideHero={true} />
          </TabsContent>

          <TabsContent value="rewards">
            <CouponsReferralsPage embedded={true} />
          </TabsContent>
        </Tabs>
      </div>

      {/* Permanent Delete Account Confirmation Modal */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-full">
                <AlertCircle className="size-6 text-red-600 dark:text-red-400" />
              </div>
              <DialogTitle className="text-xl font-bold text-red-600 dark:text-red-400">
                Confirm Account Deletion
              </DialogTitle>
            </div>
            <DialogDescription className="pt-3 text-sm text-muted-foreground">
              Are you sure you want to permanently delete your account? All your personal details will be erased immediately. <strong className="text-foreground">This action cannot be undone.</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground">
                Enter your account password to confirm deletion:
              </Label>
              <div className="relative">
                <Input
                  type={showDeletePassword ? "text" : "password"}
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your password"
                  className="text-sm pr-10 border-red-300 dark:border-red-800 focus:border-red-500 focus:ring-red-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowDeletePassword(!showDeletePassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 transition-colors"
                  aria-label={showDeletePassword ? "Hide password" : "Show password"}
                >
                  {showDeletePassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deletingAccount}
                className="h-10 text-xs font-medium"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDeleteAccount}
                disabled={deletingAccount || !deletePassword}
                className="bg-red-600 hover:bg-red-700 h-10 text-xs font-bold gap-2"
              >
                {deletingAccount ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                <span>Yes, Delete Permanently</span>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}


