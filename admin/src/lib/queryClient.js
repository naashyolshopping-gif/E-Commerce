import { QueryClient } from "@tanstack/react-query";

export const adminQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000, // Short TTL for admin dashboard & listings
      gcTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error) => {
        const status = error?.status ?? error?.response?.status;
        if (status && status >= 400 && status < 500) return false;
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

export const adminQueryKeys = {
  dashboard: ["admin", "dashboard"],
  products: (params) => ["admin", "products", params || {}],
  categories: ["admin", "categories"],
  brands: ["admin", "brands"],
  reports: (params) => ["admin", "reports", params || {}],
  settings: ["admin", "settings"],
  cacheHealth: ["admin", "cache", "health"],
};
