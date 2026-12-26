import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminQueryKeys } from "../lib/queryClient";
import {
  dashboardAPI,
  productsAPI,
  categoriesAPI,
  settingsAPI,
  cacheAPI,
  clearAdminApiCache,
} from "../services/api";

export function useAdminDashboardQuery() {
  return useQuery({
    queryKey: adminQueryKeys.dashboard,
    queryFn: () => dashboardAPI.getStats(),
    staleTime: 45 * 1000,
  });
}

export function useAdminProductsQuery(params) {
  return useQuery({
    queryKey: adminQueryKeys.products(params),
    queryFn: () => productsAPI.getAll(params),
    staleTime: 30 * 1000,
  });
}

export function useAdminCategoriesQuery() {
  return useQuery({
    queryKey: adminQueryKeys.categories,
    queryFn: () => categoriesAPI.getAll(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useAdminSettingsQuery() {
  return useQuery({
    queryKey: adminQueryKeys.settings,
    queryFn: () => settingsAPI.get(),
    staleTime: 60 * 1000,
  });
}

export function useAdminCacheHealthQuery(options = {}) {
  return useQuery({
    queryKey: adminQueryKeys.cacheHealth,
    queryFn: () => cacheAPI.getHealth(),
    staleTime: 10 * 1000,
    enabled: options.enabled ?? true,
  });
}

export function useInvalidateAdminCacheMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => cacheAPI.invalidate(payload),
    onSuccess: () => {
      clearAdminApiCache();
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}
