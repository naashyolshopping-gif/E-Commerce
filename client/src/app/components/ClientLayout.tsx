"use client";

import { useEffect, useState, Suspense } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { BottomNav } from "./BottomNav";
import { FilterDrawer } from "./FilterDrawer";
import { useCart } from "../contexts/CartContext";
import { CartDrawer } from "./CartDrawer";
import { settingsApi } from "@/services/api";
import { toast } from "sonner";
import { useRealtimeCustomerNotifications } from "../contexts/SocketContext";

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isMaintenance, setIsMaintenance] = useState(false);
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
        if (res && res.maintenance === true) {
          setIsMaintenance(true);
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
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Header - always visible */}
      <Header />
      <main className="flex-1 pb-16 md:pb-0">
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
      {/* Floating WhatsApp Contact Button (Per Issue 45) */}
      <a
        href="https://wa.me/971500000000"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-20 md:bottom-6 right-5 z-40 bg-[#25D366] hover:bg-[#20bd5a] text-white p-3.5 rounded-full shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-110 flex items-center justify-center group active:scale-95"
        aria-label="Contact us on WhatsApp"
        title="Chat with us on WhatsApp"
      >
        <MessageCircle className="size-6 text-white group-hover:rotate-12 transition-transform" />
      </a>
      {/* Global Filter Drawer */}
      <FilterDrawer />
      {/* Global Cart Drawer */}
      <CartDrawer />
    </div>
  );
}


