"use client";

import { useEffect, useState, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function ReferralParamCapture() {
  const searchParams = useSearchParams();
  useEffect(() => {
    const refCode = searchParams.get("ref") || searchParams.get("referral");
    if (refCode && typeof window !== "undefined") {
      try {
        localStorage.setItem("nashyol_ref_code", refCode.toUpperCase().trim());
      } catch {}
    }
  }, [searchParams]);
  return null;
}
import { Header } from "./Header";
import { Footer } from "./Footer";
import { BottomNav } from "./BottomNav";
import { FilterDrawer } from "./FilterDrawer";
import { useCart } from "../contexts/CartContext";
import { CartDrawer } from "./CartDrawer";
import { GlobalDelayedLoader } from "./BrandLoader";
import { settingsApi } from "@/services/api";
import { toast } from "sonner";
import { useRealtimeCustomerNotifications } from "../contexts/SocketContext";

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState("971500000000");
  const [showWhatsapp, setShowWhatsapp] = useState(true);
  const isAccountPage = pathname === "/account" || pathname?.startsWith("/account");

  useRealtimeCustomerNotifications((notif) => {
    if (notif?.title) {
      const notifId = `client_notif_${notif.id || notif.title}_${notif.message || ""}`;
      toast.info(notif.title, {
        id: notifId,
        description: notif.message || undefined,
        duration: 7000,
      });
    }
  });

  useEffect(() => {
    settingsApi
      .get()
      .then((res: any) => {
        if (!res) return;
        if (res.maintenance === true) {
          setIsMaintenance(true);
        }
        if (res.footerShowWhatsapp === false) {
          setShowWhatsapp(false);
        } else {
          setShowWhatsapp(true);
        }
        const rawPhone = res.footerWhatsappNumber || res.whatsappNumber || res.footerPhone;
        if (rawPhone) {
          const digits = String(rawPhone).replace(/\D/g, "");
          if (digits) setWhatsappNumber(digits);
        }
      })
      .catch(() => {});
  }, []);

  if (isMaintenance) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-900 text-white p-6 text-center selection:bg-orange-500 selection:text-white">
        <div className="w-20 h-20 rounded-2xl bg-orange-500/20 text-orange-400 flex items-center justify-center text-4xl mb-6 border border-orange-500/30 shadow-lg shadow-orange-500/10 animate-pulse">
          🛠️
        </div>
        <div className="font-mono text-xs uppercase tracking-widest text-orange-400 mb-2 font-bold">
          NAASHYOL System Update
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold mb-3 text-white">
          Platform Under Scheduled Maintenance
        </h1>
        <p className="max-w-md text-stone-400 text-sm sm:text-base mb-8 leading-relaxed">
          We are currently updating NAASHYOL to provide you with an even better shopping experience. We will be back online shortly!
        </p>
        <div className="text-xs text-stone-500 border-t border-stone-800 pt-4 max-w-sm">
          Need assistance with an existing order? Reach out to{" "}
          <a href="mailto:support@naashyol.com" className="text-orange-400 hover:underline">
            support@naashyol.com
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col w-full">
      {/* Global NAASHYOL Branded Loader (auto-appears whenever any page load is delayed) */}
      <GlobalDelayedLoader />
      <Suspense fallback={null}>
        <ReferralParamCapture />
      </Suspense>
      {/* Header - always visible */}
      <Header />
      <main className="flex-1 pb-24 md:pb-0">
        {children}
      </main>
      {/* Footer - On mobile (<md), only displayed on /account page per specification */}
      <div className={isAccountPage ? "block" : "hidden md:block"}>
        <Footer />
      </div>
      {/* Bottom nav - only on mobile */}
      <div className="md:hidden">
        <Suspense fallback={null}>
          <BottomNav />
        </Suspense>
      </div>
      {/* Floating WhatsApp Contact Button (Managed via Admin -> CMS -> Footer) */}
      {showWhatsapp && whatsappNumber && (
        <a
          href={`https://wa.me/${whatsappNumber}`}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-[98px] md:bottom-6 right-4 md:right-6 z-40 bg-[#25D366] hover:bg-[#1ebe5d] text-white size-13 md:size-14 rounded-full shadow-lg shadow-[#25D366]/30 hover:shadow-2xl transition-all duration-300 hover:scale-110 flex items-center justify-center group active:scale-95"
          aria-label="Contact us on WhatsApp"
          title="Chat with us on WhatsApp"
        >
          <svg
            viewBox="0 0 32 32"
            fill="currentColor"
            aria-hidden="true"
            className="size-7 text-white group-hover:scale-105 transition-transform"
          >
            <path d="M16.004 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.256.588 4.458 1.706 6.398L3.2 28.8l6.584-1.726A12.74 12.74 0 0 0 16.004 28.8c7.06 0 12.8-5.74 12.8-12.8s-5.74-12.8-12.8-12.8zm0 23.434a10.59 10.59 0 0 1-5.41-1.484l-.388-.23-3.908 1.024 1.042-3.81-.252-.402a10.606 10.606 0 0 1-1.628-5.732c0-5.864 4.772-10.634 10.636-10.634 2.842 0 5.514 1.108 7.522 3.118a10.568 10.568 0 0 1 3.114 7.516c0 5.864-4.772 10.634-10.636 10.634zm5.834-7.968c-.32-.16-1.89-.932-2.184-1.04-.292-.106-.506-.16-.72.16-.212.32-.824 1.04-1.01 1.252-.186.214-.372.24-.692.08-.32-.16-1.35-.498-2.572-1.586-.95-.848-1.592-1.894-1.778-2.214-.186-.32-.02-.492.14-.652.144-.144.32-.372.48-.56.16-.186.212-.32.32-.532.106-.214.054-.4-.026-.56-.08-.16-.72-1.734-.986-2.374-.26-.622-.524-.538-.72-.548-.186-.01-.4-.012-.612-.012-.214 0-.56.08-.852.4-.294.32-1.12 1.094-1.12 2.668s1.146 3.094 1.306 3.308c.16.214 2.256 3.446 5.466 4.832.764.33 1.36.526 1.824.674.766.244 1.464.21 2.016.126.614-.092 1.89-.772 2.156-1.518.266-.746.266-1.386.186-1.518-.08-.134-.292-.214-.612-.374z" />
          </svg>
        </a>
      )}
      {/* Global Filter Drawer */}
      <FilterDrawer />
      {/* Global Cart Drawer */}
      <CartDrawer />
    </div>
  );
}


