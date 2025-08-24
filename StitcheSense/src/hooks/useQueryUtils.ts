import { useQueryClient } from "@tanstack/react-query";
import { productKeys, authKeys, adminKeys } from "./queries";
import type { Product, User } from "../services/api";

/**
 * Utility hook for common TanStack Query operations
 * Provides easy access to invalidation, prefetching, and cache management
 */
export const useQueryUtils = () => {
  const queryClient = useQueryClient();

  return {
    // Cache invalidation helpers
    invalidateAuth: () =>
      queryClient.invalidateQueries({ queryKey: authKeys.all }),
    invalidateProducts: () =>
      queryClient.invalidateQueries({ queryKey: productKeys.all }),
    invalidateAdmin: () =>
      queryClient.invalidateQueries({ queryKey: adminKeys.all }),
    invalidateAll: () => queryClient.clear(),

    // Prefetching helpers
    prefetchProducts: () =>
      queryClient.prefetchQuery({
        queryKey: productKeys.lists(),
        queryFn: () =>
          import("../services/api").then(({ apiService }) =>
            apiService.getProducts()
          ),
        staleTime: 5 * 60 * 1000,
      }),

    prefetchFeaturedProducts: () =>
      queryClient.prefetchQuery({
        queryKey: productKeys.featured(),
        queryFn: () =>
          import("../services/api").then(({ apiService }) =>
            apiService.getFeaturedProducts()
          ),
        staleTime: 5 * 60 * 1000,
      }),

    // Cache management
    removeProductCache: (productId: string) => {
      queryClient.removeQueries({ queryKey: productKeys.detail(productId) });
    },

    removeAuthCache: () => {
      queryClient.removeQueries({ queryKey: authKeys.all });
    },

    // Manual cache updates
    updateProductInCache: (
      productId: string,
      updater: (oldData: Product | undefined) => Product
    ) => {
      queryClient.setQueryData(productKeys.detail(productId), updater);
    },

    updateUserInCache: (updater: (oldData: User | undefined) => User) => {
      queryClient.setQueryData(authKeys.currentUser(), updater);
    },

    // Get cached data
    getCachedProducts: () => queryClient.getQueryData(productKeys.lists()),
    getCachedUser: () => queryClient.getQueryData(authKeys.currentUser()),
    getCachedProduct: (productId: string) =>
      queryClient.getQueryData(productKeys.detail(productId)),

    // Query state checks
    isProductLoading: (productId: string) => {
      const query = queryClient.getQueryState(productKeys.detail(productId));
      return query?.status === "pending";
    },

    isUserLoading: () => {
      const query = queryClient.getQueryState(authKeys.currentUser());
      return query?.status === "pending";
    },
  };
};
