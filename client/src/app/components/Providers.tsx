"use client";

import { ThemeProvider } from "../contexts/ThemeContext";
import { FilterProvider } from "../contexts/FilterContext";
import { AuthProvider } from "../contexts/AuthContext";
import { SocketProvider } from "../contexts/SocketContext";
import { CartProvider } from "../contexts/CartContext";
import { WishlistProvider } from "../contexts/WishlistContext";
import { QueryProvider } from "./QueryProvider";
import { Toaster } from "./ui/sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <ThemeProvider>
        <FilterProvider>
          <AuthProvider>
            <SocketProvider>
              <WishlistProvider>
                <CartProvider>
                  {children}
                  <Toaster position="top-right" richColors />
                </CartProvider>
              </WishlistProvider>
            </SocketProvider>
          </AuthProvider>
        </FilterProvider>
      </ThemeProvider>
    </QueryProvider>
  );
}


