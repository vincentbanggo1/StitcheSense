import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService } from "../../services/api";
import type {
  ProductCreateAdmin,
  ProductUpdateAdmin,
} from "../../services/api";

// Query Keys
export const productKeys = {
  all: ["products"] as const,
  lists: () => [...productKeys.all, "list"] as const,
  list: (filters: Record<string, unknown>) =>
    [...productKeys.lists(), { filters }] as const,
  details: () => [...productKeys.all, "detail"] as const,
  detail: (id: string) => [...productKeys.details(), id] as const,
  featured: () => [...productKeys.all, "featured"] as const,
  byCategory: (category: string) =>
    [...productKeys.all, "category", category] as const,
};

// Get all products query
export const useProducts = (params?: {
  category?: string;
  featured?: boolean;
  skip?: number;
  limit?: number;
}) => {
  return useQuery({
    queryKey: productKeys.list(params || {}),
    queryFn: () => apiService.getProducts(params),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// Get single product query
export const useProduct = (id: string) => {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: () => apiService.getProduct(id),
    enabled: !!id,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// Get featured products query
export const useFeaturedProducts = () => {
  return useQuery({
    queryKey: productKeys.featured(),
    queryFn: () => apiService.getFeaturedProducts(),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// Get products by category query
export const useProductsByCategory = (category: string) => {
  return useQuery({
    queryKey: productKeys.byCategory(category),
    queryFn: () => apiService.getProductsByCategory(category),
    enabled: !!category,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// Admin Product Queries
export const adminProductKeys = {
  all: ["admin", "products"] as const,
  lists: () => [...adminProductKeys.all, "list"] as const,
  list: (filters: Record<string, unknown>) =>
    [...adminProductKeys.lists(), { filters }] as const,
  details: () => [...adminProductKeys.all, "detail"] as const,
  detail: (id: string) => [...adminProductKeys.details(), id] as const,
};

// Admin: Get all products query
export const useAdminProducts = (params?: {
  skip?: number;
  limit?: number;
  category?: string;
  search?: string;
  is_active?: boolean;
  is_featured?: boolean;
}) => {
  return useQuery({
    queryKey: adminProductKeys.list(params || {}),
    queryFn: () => apiService.getAllProductsAdmin(params),
    staleTime: 2 * 60 * 1000, // 2 minutes for admin data
  });
};

// Admin: Get single product query
export const useAdminProduct = (id: string) => {
  return useQuery({
    queryKey: adminProductKeys.detail(id),
    queryFn: () => apiService.getProductByIdAdmin(id),
    enabled: !!id,
    staleTime: 2 * 60 * 1000, // 2 minutes for admin data
  });
};

// Product Mutations
export const useCreateProduct = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productData: ProductCreateAdmin) =>
      apiService.createProductAdmin(productData),
    onSuccess: () => {
      // Invalidate and refetch products
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
    },
  });
};

export const useUpdateProduct = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ProductUpdateAdmin }) =>
      apiService.updateProductAdmin(id, data),
    onSuccess: (updatedProduct) => {
      // Update the specific product in cache
      queryClient.setQueryData(
        productKeys.detail(updatedProduct._id),
        updatedProduct
      );
      queryClient.setQueryData(
        adminProductKeys.detail(updatedProduct._id),
        updatedProduct
      );

      // Invalidate lists to ensure consistency
      queryClient.invalidateQueries({ queryKey: productKeys.lists() });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.lists() });
      queryClient.invalidateQueries({ queryKey: productKeys.featured() });
    },
  });
};

export const useDeleteProduct = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiService.deleteProductAdmin(id),
    onSuccess: () => {
      // Invalidate all product queries
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
    },
  });
};

export const useToggleProductFeatured = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiService.toggleProductFeatured(id),
    onSuccess: (updatedProduct) => {
      // Update the specific product in cache
      queryClient.setQueryData(
        productKeys.detail(updatedProduct._id),
        updatedProduct
      );
      queryClient.setQueryData(
        adminProductKeys.detail(updatedProduct._id),
        updatedProduct
      );

      // Invalidate featured products and lists
      queryClient.invalidateQueries({ queryKey: productKeys.featured() });
      queryClient.invalidateQueries({ queryKey: productKeys.lists() });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.lists() });
    },
  });
};

export const useToggleProductActive = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiService.toggleProductActive(id),
    onSuccess: (updatedProduct) => {
      // Update the specific product in cache
      queryClient.setQueryData(
        productKeys.detail(updatedProduct._id),
        updatedProduct
      );
      queryClient.setQueryData(
        adminProductKeys.detail(updatedProduct._id),
        updatedProduct
      );

      // Invalidate lists
      queryClient.invalidateQueries({ queryKey: productKeys.lists() });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.lists() });
    },
  });
};

// Bulk operations
export const useBulkUpdateProducts = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      productIds,
      updates,
    }: {
      productIds: string[];
      updates: Record<string, unknown>;
    }) => apiService.bulkUpdateProducts(productIds, updates),
    onSuccess: () => {
      // Invalidate all product queries since multiple products changed
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
    },
  });
};

export const useBulkDeleteProducts = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productIds: string[]) =>
      apiService.bulkDeleteProducts(productIds),
    onSuccess: () => {
      // Invalidate all product queries since multiple products were deleted
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
    },
  });
};

// File upload mutations
export const useUploadProductImage = () => {
  return useMutation({
    mutationFn: (file: File) => apiService.uploadProductImage(file),
  });
};

export const useUploadArModel = () => {
  return useMutation({
    mutationFn: (file: File) => apiService.uploadArModel(file),
  });
};

export const useDeleteProductImage = () => {
  return useMutation({
    mutationFn: (filename: string) => apiService.deleteProductImage(filename),
  });
};
