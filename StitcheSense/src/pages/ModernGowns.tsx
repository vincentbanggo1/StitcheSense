import Navigation from "../components/Navigation";
import { useProducts } from "../hooks/useProducts";

import ProductCard from "../components/ProductCard";

import { useNavigate } from "react-router";
// Import modern gown images
import modernGown1 from "../assets/Gown-imgs/Modern-Gowns/image1.png";
import modernGown2 from "../assets/Gown-imgs/Modern-Gowns/image2.png";
import modernGown3 from "../assets/Gown-imgs/Modern-Gowns/image3.png";
import modernGown4 from "../assets/Gown-imgs/Modern-Gowns/image4.png";
import modernGown5 from "../assets/Gown-imgs/Modern-Gowns/image5.png";
import modernGown6 from "../assets/Gown-imgs/Modern-Gowns/image6.png";

function ModernGowns() {
  const navigate = useNavigate();
  const { getProductsByCategory, loading, error } = useProducts();

  // Get modern gowns from API
  const modernGowns = getProductsByCategory("modern");

  // Fallback images array
  const fallbackImages = [
    modernGown1,
    modernGown2,
    modernGown3,
    modernGown4,
    modernGown5,
    modernGown6,
  ];

  if (loading) {
    return (
      <div className="modern-gowns-page min-h-screen bg-white font-['Tinos']">
        <Navigation />
        <div className="flex justify-center items-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-teal-500 mx-auto mb-4"></div>
            <p className="text-xl text-gray-600">Loading modern gowns...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="modern-gowns-page min-h-screen bg-white font-['Tinos']">
        <Navigation />
        <div className="max-w-7xl mx-auto px-8 py-16">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-red-600 mb-4">
              Error Loading Gowns
            </h2>
            <p className="text-gray-600">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modern-gowns-page min-h-screen bg-white font-['Tinos']">
      <Navigation />

      <div className="max-w-7xl mx-auto px-8 py-16">
        {/* Header Section */}
        <div className="text-center mb-16">
          <h1 className="text-5xl font-bold mb-8 text-gray-800">
            Modern Gowns Collection
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            Embrace contemporary elegance with our modern gown collection. These
            designs feature cutting-edge style and sophisticated details for the
            fashion-forward woman.
          </p>
        </div>

        {/* Breadcrumb */}
        <div className="mb-8">
          <nav className="flex text-gray-500 text-sm">
            <a href="/gowns" className="hover:text-teal-500">
              Gowns
            </a>
            <span className="mx-2">/</span>
            <span className="text-gray-800">Modern Gowns</span>
          </nav>
        </div>

        {modernGowns.length === 0 ? (
          <div className="text-center py-16">
            <h3 className="text-xl font-semibold text-gray-600 mb-4">
              No Modern Gowns Available
            </h3>
            <p className="text-gray-500">
              Please check back later for new arrivals.
            </p>
          </div>
        ) : (
          <>
            {/* Gowns Grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
              {modernGowns.map((gown, index) => (
                <ProductCard
                  key={gown._id}
                  product={gown}
                  fallbackImage={fallbackImages[index % fallbackImages.length]}
                  theme="teal"
                  onViewDetails={(product) => {
                    navigate(`/gowns/modern/${product._id}`);
                  }}
                  onWishlist={(product) => {
                    // Handle wishlist action
                    console.log("Add to wishlist:", product.name);
                  }}
                />
              ))}
            </div>

            {/* CTA Section */}
            <div className="text-center bg-gradient-to-r from-teal-50 to-blue-50 rounded-xl p-12">
              <h2 className="text-3xl font-bold mb-4 text-gray-800">
                Discover Your Modern Style
              </h2>
              <p className="text-lg text-gray-600 mb-6">
                Experience the perfect fit with our innovative AI measurement
                technology and contemporary design consultation.
              </p>
              <div className="flex justify-center gap-4 flex-wrap">
                <button className="bg-gradient-to-r from-teal-500 to-teal-600 text-white px-8 py-4 rounded-lg font-semibold transition-all duration-300 hover:from-teal-600 hover:to-teal-700 hover:shadow-lg">
                  Get AI Measurements
                </button>
                <button className="border-2 border-teal-500 text-teal-500 px-8 py-4 rounded-lg font-semibold transition-all duration-300 hover:bg-teal-500 hover:text-white">
                  Schedule Consultation
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default ModernGowns;
