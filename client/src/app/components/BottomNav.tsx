"use client";

import { usePathname, useRouter } from "next/navigation";
import { Home, ShoppingCart, User, LayoutGrid, ShoppingBag } from "lucide-react";
import { Badge } from "./ui/badge";
import { useCart } from "../contexts/CartContext";

export function BottomNav() {
  const { items } = useCart();
  const pathname = usePathname();
  const navigate = useRouter();
  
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
      label: "All Products",
      icon: ShoppingBag,
      path: "/all-products",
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
    if (path === "/all-products") {
      return pathname === "/all-products";
    }
    if (path === "/products") {
      return pathname === "/products" || pathname === "/category";
    }
    return pathname.startsWith(path);
  };

  const handleClick = (path: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    navigate.push(path);
  };

  return (
    <div className="md:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-3 right-3 z-[9999] pointer-events-none flex justify-center">
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto w-full max-w-md rounded-full bg-white/55 dark:bg-[#0f172a]/55 backdrop-blur-2xl backdrop-saturate-200 border border-white/65 dark:border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.16),inset_0_1px_1px_rgba(255,255,255,0.85)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.15)] px-2.5 py-1.5"
        style={{
          WebkitBackdropFilter: "blur(28px) saturate(200%)",
        }}
      >
        <div className="grid grid-cols-5 items-center min-h-[58px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);

            return (
              <div
                key={item.label}
                onClick={() => handleClick(item.path)}
                className="flex flex-col items-center justify-center gap-0.5 py-0.5 px-0.5 rounded-full transition-all relative cursor-pointer select-none"
                style={{
                  WebkitTapHighlightColor: 'transparent',
                  touchAction: 'manipulation',
                }}
              >
                <div className={`relative flex items-center justify-center w-9 h-9 rounded-full transition-all duration-200 ${
                  active 
                    ? "bg-[var(--primary-color)] text-white shadow-md shadow-[var(--primary-color)]/40 scale-105" 
                    : "bg-black/5 dark:bg-white/10 text-slate-800 dark:text-white/85"
                }`}>
                  <Icon 
                    className="size-[18px] transition-all pointer-events-none"
                    strokeWidth={2.2}
                  />
                  {item.badge !== undefined && item.badge > 0 && (
                    <Badge className="absolute -top-1 -right-1 min-w-[16px] h-[16px] flex items-center justify-center px-1 bg-red-500 hover:bg-red-500 text-white text-[9px] font-bold border border-white dark:border-gray-900 rounded-full shadow pointer-events-none">
                      {item.badge > 99 ? '99+' : item.badge}
                    </Badge>
                  )}
                </div>
                <span className={`text-[10px] leading-tight whitespace-nowrap font-semibold transition-colors pointer-events-none ${
                  active 
                    ? "text-[var(--primary-color)] font-bold" 
                    : "text-slate-800/90 dark:text-white/85"
                }`}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </nav>
    </div>
  );
}


