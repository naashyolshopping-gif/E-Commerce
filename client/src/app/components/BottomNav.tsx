"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Home, ShoppingCart, User, LayoutGrid, Gift } from "lucide-react";
import { Badge } from "./ui/badge";
import { useCart } from "../contexts/CartContext";

export function BottomNav() {
  const { items } = useCart();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const navigate = useRouter();
  const currentTab = searchParams?.get("tab");
  
  // Product detail page and checkout page have their own dedicated fixed bottom action bars
  if (pathname.startsWith("/products/") || pathname.startsWith("/checkout")) {
    return null;
  }

  const cartItemsCount = items.length;

  const navItems = [
    {
      label: "Home",
      icon: Home,
      path: "/",
    },
    {
      label: "Categories",
      icon: LayoutGrid,
      path: "/products",
    },
    {
      label: "Coupons",
      icon: Gift,
      path: "/account?tab=rewards",
    },
    {
      label: "Cart",
      icon: ShoppingCart,
      path: "/cart",
      badge: cartItemsCount,
    },
    {
      label: "Account",
      icon: User,
      path: "/account",
    },
  ];

  const isActive = (path: string) => {
    if (path === "/") {
      return pathname === "/";
    }
    if (path.includes("?tab=rewards") || path === "/coupons") {
      return pathname === "/coupons" || (pathname === "/account" && currentTab === "rewards");
    }
    if (path === "/account") {
      return pathname === "/account" && currentTab !== "rewards";
    }
    return pathname.startsWith(path);
  };

  const handleClick = (path: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    navigate.push(path);
  };

  return (
    <nav className="md:hidden fixed -bottom-[2px] left-0 right-0 z-[9999] bg-background dark:bg-card rounded-t-2xl border-t border-border/80 shadow-[0_-6px_24px_rgba(0,0,0,0.14)] dark:shadow-[0_-8px_28px_rgba(0,0,0,0.5)] pb-[calc(env(safe-area-inset-bottom,0px)+2px)]">
      <div className="grid grid-cols-5 px-2 py-1.5 max-w-screen-sm mx-auto min-h-[64px] items-center">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);

          return (
            <div
              key={item.label}
              onClick={() => handleClick(item.path)}
              className="flex flex-col items-center justify-center gap-1 py-0.5 px-0.5 rounded-xl transition-all relative cursor-pointer select-none"
              style={{
                WebkitTapHighlightColor: 'transparent',
                touchAction: 'manipulation',
              }}
            >
              <div className={`relative flex items-center justify-center w-9 h-9 rounded-full transition-all duration-200 ${
                active 
                  ? "bg-[var(--primary-color)] text-white shadow-md shadow-[var(--primary-color)]/30" 
                  : "bg-muted/70 text-muted-foreground"
              }`}>
                <Icon 
                  className={`size-5 transition-all pointer-events-none ${active ? "scale-105" : ""}`}
                  strokeWidth={2.2}
                />
                {item.badge !== undefined && item.badge > 0 && (
                  <Badge className="absolute -top-1 -right-1 min-w-[16px] h-[16px] flex items-center justify-center px-1 bg-red-500 hover:bg-red-500 text-white text-[9px] font-bold border border-white dark:border-gray-900 rounded-full shadow pointer-events-none">
                    {item.badge > 99 ? '99+' : item.badge}
                  </Badge>
                )}
              </div>
              <span className={`text-[10px] leading-tight font-semibold transition-colors pointer-events-none ${
                active 
                  ? "text-[var(--primary-color)] font-bold" 
                  : "text-muted-foreground"
              }`}>
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </nav>
  );
}


