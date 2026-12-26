"use client";

import { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/queryClient";
import { clearApiCache } from "@/services/api";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => getQueryClient());

  useEffect(() => {
    const handleSessionReset = () => {
      clearApiCache();
      queryClient.clear();
    };

    window.addEventListener("auth:logout", handleSessionReset);
    window.addEventListener("auth:changed", handleSessionReset);
    return () => {
      window.removeEventListener("auth:logout", handleSessionReset);
      window.removeEventListener("auth:changed", handleSessionReset);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
