import { useParams, useNavigate } from "react-router";
import { useProducts } from "../hooks/useProducts";
import Navigation from "../components/Navigation";
import { useState } from "react";
import ARGownTryOn from "../components/ARComponents/ARGownTryOn";
import type { Product } from "../services/api";

// Import fallback images
import weddingGown1 from "../assets/Gown-imgs/image1.png";
import weddingGown2 from "../assets/Gown-imgs/image2.png";
import weddingGown3 from "../assets/Gown-imgs/image3.png";
import weddingGown4 from "../assets/Gown-imgs/image4.png";
import weddingGown5 from "../assets/Gown-imgs/image5.png";
import weddingGown6 from "../assets/Gown-imgs/image6.png";

function WeddingGownDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getProductsByCategory, loading, error } = useProducts();
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [showARTryOn, setShowARTryOn] = useState(false);

  // Get wedding gowns and find the specific product
  const weddingGowns = getProductsByCategory("wedding");
  const product = weddingGowns.find((gown) => gown._id === id);

  // Fallback images array
  const fallbackImages = [
    weddingGown1,
    weddingGown2,
    weddingGown3,
    weddingGown4,
    weddingGown5,
    weddingGown6,
  ];

  // Get fallback image for this product
  const getFallbackImage = (productId: string) => {
    const index =
      Math.abs(productId.split("").reduce((a, b) => a + b.charCodeAt(0), 0)) %
      fallbackImages.length;
    return fallbackImages[index];
  };

  // Get product image or fallback
  const getProductImage = (product: Product) => {
    if (product.images && product.images.length > 0) {
      const primaryImage =
        product.images.find((img) => img.is_primary) || product.images[0];
      return `data:${primaryImage.content_type};base64,${primaryImage.data}`;
    }
    return getFallbackImage(product._id);
  };

  if (loading) {
    return (
      <div className="wedding-gown-details-page min-h-screen bg-white font-['Tinos']">
        <Navigation />
        <div className="flex justify-center items-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-purple-500 mx-auto mb-4"></div>
            <p className="text-xl text-gray-600">
              Loading wedding gown details...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="wedding-gown-details-page min-h-screen bg-white font-['Tinos']">
        <Navigation />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-red-600 mb-4">
              Error Loading Wedding Gown
            </h2>
            <p className="text-gray-600 mb-4">{error}</p>
            <button
              onClick={() => navigate("/gowns/wedding")}
              className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700 transition-colors"
            >
              Back to Wedding Gowns
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="wedding-gown-details-page min-h-screen bg-white font-['Tinos']">
        <Navigation />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              Wedding Gown Not Found
            </h2>
            <p className="text-gray-600 mb-4">
              The wedding gown you're looking for doesn't exist.
            </p>
            <button
              onClick={() => navigate("/gowns/wedding")}
              className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700 transition-colors"
            >
              Back to Wedding Gowns
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleAddToCart = () => {
    if (!selectedSize) {
      alert("Please select a size before adding to cart.");
      return;
    }
    // TODO: Implement add to cart functionality
    console.log(`Adding ${product.name} (Size: ${selectedSize}) to cart`);
    alert(`${product.name} (Size: ${selectedSize}) added to cart!`);
  };

  return (
    <div className="wedding-gown-details-page min-h-screen bg-white font-['Tinos']">
      <Navigation />

      {/* AR Try-On Modal */}
      {showARTryOn ? (
        <ARGownTryOn gown={product} onClose={() => setShowARTryOn(false)} />
      ) : (
        <div className="container mx-auto px-4 py-8">
          {/* Breadcrumb */}
          <nav className="mb-8">
            <ol className="flex items-center space-x-2 text-sm text-gray-600">
              <li>
                <button
                  onClick={() => navigate("/")}
                  className="hover:text-purple-600 transition-colors"
                >
                  Home
                </button>
              </li>
              <li>→</li>
              <li>
                <button
                  onClick={() => navigate("/gowns")}
                  className="hover:text-purple-600 transition-colors"
                >
                  Gowns
                </button>
              </li>
              <li>→</li>
              <li>
                <button
                  onClick={() => navigate("/gowns/wedding")}
                  className="hover:text-purple-600 transition-colors"
                >
                  Wedding Gowns
                </button>
              </li>
              <li>→</li>
              <li className="text-gray-800 font-medium">{product.name}</li>
            </ol>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Product Image */}
            <div className="space-y-4">
              <div className="aspect-[3/4] rounded-lg overflow-hidden shadow-lg">
                <img
                  src={getProductImage(product)}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Additional Images */}
              {product.images && product.images.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {product.images.slice(0, 4).map((image, index) => (
                    <div
                      key={index}
                      className="aspect-square rounded-lg overflow-hidden"
                    >
                      <img
                        src={`data:${image.content_type};base64,${image.data}`}
                        alt={`${product.name} view ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Product Details */}
            <div className="space-y-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-800 mb-2">
                  {product.name}
                </h1>
                <p className="text-2xl font-semibold text-purple-600">
                  ₱{product.price.toLocaleString()}
                </p>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-2">
                  Description
                </h3>
                <p className="text-gray-600 leading-relaxed">
                  {product.description}
                </p>
              </div>

              {/* Product Details Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="font-semibold text-gray-800">Fabric</h4>
                  <p className="text-gray-600">{product.fabric}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-gray-800">Color</h4>
                  <p className="text-gray-600">{product.color}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-gray-800">Stock</h4>
                  <p className="text-gray-600">
                    {product.stock_quantity} available
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-gray-800">Category</h4>
                  <p className="text-gray-600 capitalize">{product.category}</p>
                </div>
              </div>

              {/* Size Selection */}
              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-3">
                  Select Size
                </h3>
                <div className="grid grid-cols-4 gap-2">
                  {product.available_sizes.map((size) => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`py-2 px-4 border rounded-lg text-center transition-colors ${
                        selectedSize === size
                          ? "border-purple-600 bg-purple-600 text-white"
                          : "border-gray-300 text-gray-700 hover:border-purple-600 hover:text-purple-600"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              {/* Care Instructions */}
              {product.care_instructions && (
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-2">
                    Care Instructions
                  </h3>
                  <p className="text-gray-600">{product.care_instructions}</p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  onClick={handleAddToCart}
                  className="w-full bg-purple-600 text-white py-3 px-6 rounded-lg font-semibold hover:bg-purple-700 transition-colors"
                >
                  Add to Cart
                </button>

                {/* AR Try-On Button - Always show for testing */}
                <button
                  onClick={() => setShowARTryOn(true)}
                  className="w-full bg-gradient-to-r from-purple-600 via-pink-500 to-indigo-600 text-white py-3 px-6 rounded-lg font-semibold hover:opacity-90 transition-opacity flex items-center justify-center space-x-2"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                    />
                  </svg>
                  <span>Try On with AR</span>
                  <span className="text-xs bg-white/20 px-2 py-1 rounded-full">
                    ✨ NEW
                  </span>
                </button>

                <button
                  onClick={() => navigate("/gowns/wedding")}
                  className="w-full border border-gray-300 text-gray-700 py-3 px-6 rounded-lg font-semibold hover:border-purple-600 hover:text-purple-600 transition-colors"
                >
                  Back to Wedding Gowns
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WeddingGownDetails;
