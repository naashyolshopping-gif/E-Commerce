"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import {
  productsApi,
  categoriesApi,
  bannersApi,
  homePageApi,
  settingsApi,
  clearApiCache,
} from "@/services/api";

export function useProductsQuery(
  params?: {
    search?: string;
    category?: string;
    subcategory?: string;
    brand?: string;
    minPrice?: number;
    maxPrice?: number;
    sort?: string;
    page?: number;
    limit?: number;
  },
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.products.list(params),
    queryFn: () => productsApi.list(params),
    staleTime: params?.search ? 90 * 1000 : 5 * 60 * 1000,
    enabled: options?.enabled ?? true,
  });
}

export function useProductDetailQuery(id?: string) {
  return useQuery({
    queryKey: queryKeys.products.detail(id || ""),
    queryFn: () => productsApi.byId(id as string),
    enabled: Boolean(id),
    staleTime: 2 * 60 * 1000,
  });
}

export function useFeaturedProductsQuery(limit = 12) {
  return useQuery({
    queryKey: queryKeys.products.featured(limit),
    queryFn: () => productsApi.featured(limit),
    staleTime: 5 * 60 * 1000,
  });
}

export function useOfferProductsQuery(limit = 12) {
  return useQuery({
    queryKey: queryKeys.products.offers(limit),
    queryFn: () => productsApi.offers(limit),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCategoriesQuery() {
  return useQuery({
    queryKey: queryKeys.categories.active(),
    queryFn: () => categoriesApi.list(true),
    staleTime: 30 * 60 * 1000,
  });
}

export function useBrandsQuery() {
  return useQuery({
    queryKey: queryKeys.brands.all,
    queryFn: () => productsApi.brands(),
    staleTime: 30 * 60 * 1000,
  });
}

export function useHomepageQuery() {
  return useQuery({
    queryKey: queryKeys.homepage.sections(),
    queryFn: () => homePageApi.getHomePage(),
    staleTime: 10 * 60 * 1000,
  });
}

export function useBannersQuery() {
  return useQuery({
    queryKey: queryKeys.homepage.banners(),
    queryFn: () => bannersApi.list(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useSearchSuggestionsQuery(q: string, limit = 8) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: queryKeys.search.suggestions(trimmed),
    queryFn: () => productsApi.searchSuggestions(trimmed, limit),
    enabled: trimmed.length >= 2,
    staleTime: 60 * 1000,
  });
}

export function useSearchResultsQuery(q: string, filters?: Record<string, unknown>) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: queryKeys.search.results(trimmed, filters),
    queryFn: () => productsApi.list({ search: trimmed, ...(filters as any) }),
    enabled: trimmed.length > 0,
    staleTime: 90 * 1000,
  });
}

export function usePublicSettingsQuery() {
  return useQuery({
    queryKey: queryKeys.settings.public(),
    queryFn: () => settingsApi.get(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useInvalidateStorefrontCache() {
  const queryClient = useQueryClient();
  return {
    invalidateProduct: (id?: string) => {
      clearApiCache("/api/products");
      if (id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.all });
    },
    invalidateCategories: () => {
      clearApiCache("/api/categories");
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
    clearAll: () => {
      clearApiCache();
      queryClient.clear();
    },
  };
}
