import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 min default; overridden per domain hook
        gcTime: 10 * 60 * 1000, // 10 min garbage collection
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: (failureCount, error: any) => {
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
}

let browserQueryClient: QueryClient | undefined;

/**
 * Next.js 15 safe QueryClient accessor:
 * - Server: ALWAYS returns a fresh request-scoped QueryClient (zero cross-user leakage).
 * - Browser: Reuses a single QueryClient across renders.
 */
export function getQueryClient() {
  if (typeof window === "undefined") {
    return createQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = createQueryClient();
  }
  return browserQueryClient;
}

export const queryKeys = {
  products: {
    all: ["products"] as const,
    list: (params?: Record<string, unknown>) => ["products", "list", params || {}] as const,
    detail: (id: string) => ["products", "detail", id] as const,
    featured: (limit = 12) => ["products", "featured", limit] as const,
    offers: (limit = 12) => ["products", "offers", limit] as const,
  },
  categories: {
    all: ["categories"] as const,
    active: () => ["categories", "active"] as const,
  },
  brands: {
    all: ["brands"] as const,
  },
  homepage: {
    all: ["homepage"] as const,
    sections: () => ["homepage", "sections"] as const,
    banners: () => ["homepage", "banners"] as const,
    topBar: () => ["homepage", "top-bar"] as const,
  },
  search: {
    suggestions: (q: string) => ["search", "suggestions", q.trim().toLowerCase()] as const,
    results: (q: string, filters?: Record<string, unknown>) =>
      ["search", "results", q.trim().toLowerCase(), filters || {}] as const,
  },
  settings: {
    public: () => ["settings", "public"] as const,
  },
};
