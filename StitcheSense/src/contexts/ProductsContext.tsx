import React, { createContext } from "react";
import type { ReactNode } from "react";
import { useProducts, useFeaturedProducts } from "../hooks/queries";
import type { Product } from "../services/api";

interface ProductsContextType {
  products: Product[];
  featuredProducts: Product[];
  loading: boolean;
  error: string | null;
  getProductsByCategory: (category: string) => Product[];
  refreshProducts: () => void;
}

const ProductsContext = createContext<ProductsContextType | undefined>(
  undefined
);

interface ProductsProviderProps {
  children: ReactNode;
}

export const ProductsProvider: React.FC<ProductsProviderProps> = ({
  children,
}) => {
  // Use TanStack Query hooks
  const {
    data: products = [],
    isLoading: productsLoading,
    error: productsError,
    refetch: refetchProducts,
  } = useProducts();

  const {
    data: featuredProducts = [],
    isLoading: featuredLoading,
    error: featuredError,
    refetch: refetchFeatured,
  } = useFeaturedProducts();

  const loading = productsLoading || featuredLoading;
  const error = productsError?.message || featuredError?.message || null;

  const getProductsByCategory = (category: string): Product[] => {
    return products.filter((product) => product.category === category);
  };

  const refreshProducts = () => {
    refetchProducts();
    refetchFeatured();
  };

  const value: ProductsContextType = {
    products,
    featuredProducts,
    loading,
    error,
    getProductsByCategory,
    refreshProducts,
  };

  return (
    <ProductsContext.Provider value={value}>
      {children}
    </ProductsContext.Provider>
  );
};

export { ProductsContext };
