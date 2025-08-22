import type { Product, ProductImage } from "../services/api";

interface ProductCardProps {
  product: Product;
  fallbackImage: string;

  onWishlist?: (product: Product) => void;
  onViewDetails?: (product: Product) => void;
  theme?: "purple" | "pink" | "blue" | "teal";
}

function ProductCard({
  product,
  fallbackImage,

  onWishlist,
  onViewDetails,
  theme = "purple",
}: ProductCardProps) {
  // Theme configurations
  const themeConfig = {
    purple: {
      priceColor: "text-purple-600",
      tryOnGradient:
        "bg-gradient-to-r from-purple-600 via-pink-500 to-indigo-600",
      wishlistBorder: "border-purple-500 text-purple-500 hover:bg-purple-500",
      viewDetailsHover: "hover:bg-purple-500",
    },
    pink: {
      priceColor: "text-pink-600",
      tryOnGradient:
        "bg-gradient-to-r from-pink-600 via-rose-500 to-purple-600",
      wishlistBorder: "border-pink-500 text-pink-500 hover:bg-pink-500",
      viewDetailsHover: "hover:bg-pink-500",
    },
    blue: {
      priceColor: "text-blue-600",
      tryOnGradient:
        "bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600",
      wishlistBorder: "border-blue-500 text-blue-500 hover:bg-blue-500",
      viewDetailsHover: "hover:bg-blue-500",
    },
    teal: {
      priceColor: "text-teal-600",
      tryOnGradient: "bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-600",
      wishlistBorder: "border-teal-500 text-teal-500 hover:bg-teal-500",
      viewDetailsHover: "hover:bg-teal-500",
    },
  };

  const currentTheme = themeConfig[theme];
  // Helper function to convert Base64 to data URL
  const getImageDataUrl = (image: ProductImage): string => {
    // Check if data already includes data URL prefix
    if (image.data.startsWith("data:")) {
      return image.data;
    }
    return `data:${image.content_type};base64,${image.data}`;
  };

  // Function to get image URL or fallback
  const getImageUrl = (product: Product) => {
    if (product.images && product.images.length > 0) {
      // Use the primary image or first available image from backend
      const primaryImage = product.images.find((img) => img.is_primary);
      const imageToUse = primaryImage || product.images[0];
      try {
        const imageUrl = getImageDataUrl(imageToUse);
        if (imageUrl && imageUrl.length > 50) {
          // Basic validation that we have actual image data
          return imageUrl;
        }
      } catch (error) {
        console.error("Error processing image:", error);
      }
    }
    return fallbackImage;
  };

  return (
    <div className="group bg-white rounded-xl shadow-lg overflow-hidden transform transition-all duration-300 hover:scale-105 hover:shadow-2xl">
      <div className="relative h-96 overflow-hidden">
        <img
          src={getImageUrl(product)}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
        />
        <div className="absolute inset-0 group-hover:bg-opacity-20 transition-opacity duration-300 flex items-center justify-center">
          <button
            onClick={() => onViewDetails?.(product)}
            className={`opacity-0 group-hover:opacity-100 bg-white text-gray-800 px-6 py-3 rounded-lg font-semibold transform translate-y-4 group-hover:translate-y-0 transition-all duration-300 ${currentTheme.viewDetailsHover} hover:text-white`}
          >
            View Details
          </button>
        </div>
      </div>
      <div className="p-6">
        <h3 className="text-xl font-bold mb-2 text-gray-800">{product.name}</h3>
        <p className="text-gray-600 mb-4 leading-relaxed">
          {product.description}
        </p>
        <div className="mb-4">
          <span className={`text-2xl font-bold ${currentTheme.priceColor}`}>
            ${product.price}
          </span>
          <span className="text-sm text-gray-500 ml-2">• {product.fabric}</span>
        </div>
        <div className="mb-4">
          <span className="text-sm text-gray-600">Available Sizes: </span>
          <div className="flex gap-1 mt-1">
            {product.available_sizes.map((size) => (
              <span
                key={size}
                className="text-xs bg-gray-100 px-2 py-1 rounded"
              >
                {size}
              </span>
            ))}
          </div>
        </div>
        <div className="flex justify-between items-center">
          <button
            onClick={() => onWishlist?.(product)}
            className={`border-2 ${currentTheme.wishlistBorder} px-4 py-2 rounded-xl font-medium transition-all duration-300 hover:text-white hover:shadow-lg`}
          >
            <div className="flex items-center space-x-2">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              <span>Wishlist</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

export default ProductCard;
