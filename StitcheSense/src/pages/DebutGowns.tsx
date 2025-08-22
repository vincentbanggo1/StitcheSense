import Navigation from "../components/Navigation";
import { useProducts } from "../hooks/useProducts";

import ProductCard from "../components/ProductCard";

import { useNavigate } from "react-router";
// Import debut gown images
import debutGown1 from "../assets/Gown-imgs/Debut-Gowns/image1.png";
import debutGown2 from "../assets/Gown-imgs/Debut-Gowns/image2.png";
import debutGown3 from "../assets/Gown-imgs/Debut-Gowns/image3.png";
import debutGown4 from "../assets/Gown-imgs/Debut-Gowns/image4.png";
import debutGown5 from "../assets/Gown-imgs/Debut-Gowns/image5.png";
import debutGown6 from "../assets/Gown-imgs/Debut-Gowns/image6.png";

function DebutGowns() {
  const navigate = useNavigate();
  const { getProductsByCategory, loading, error } = useProducts();

  // Get debut gowns from API
  const debutGowns = getProductsByCategory("debut");

  // Fallback images array for products without images
  const fallbackImages = [
    debutGown1,
    debutGown2,
    debutGown3,
    debutGown4,
    debutGown5,
    debutGown6,
  ];

  if (loading) {
    return (
      <div className="debut-gowns-page min-h-screen bg-white font-['Tinos']">
        <Navigation />
        <div className="flex justify-center items-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-pink-500 mx-auto mb-4"></div>
            <p className="text-xl text-gray-600">Loading debut gowns...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="debut-gowns-page min-h-screen bg-white font-['Tinos']">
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
    <div className="debut-gowns-page min-h-screen bg-white font-['Tinos']">
      <Navigation />

      <div className="max-w-7xl mx-auto px-8 py-16">
        {/* Header Section */}
        <div className="text-center mb-16">
          <h1 className="text-5xl font-bold mb-8 text-gray-800">
            Debut Gowns Collection
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            Celebrate your coming of age with our stunning debut gown
            collection. Each gown is designed to make your 18th birthday
            celebration truly magical and unforgettable.
          </p>
        </div>

        {/* Breadcrumb */}
        <div className="mb-8">
          <nav className="flex text-gray-500 text-sm">
            <a href="/gowns" className="hover:text-pink-500">
              Gowns
            </a>
            <span className="mx-2">/</span>
            <span className="text-gray-800">Debut Gowns</span>
          </nav>
        </div>

        {debutGowns.length === 0 ? (
          <div className="text-center py-16">
            <h3 className="text-xl font-semibold text-gray-600 mb-4">
              No Debut Gowns Available
            </h3>
            <p className="text-gray-500">
              Please check back later for new arrivals.
            </p>
          </div>
        ) : (
          <>
            {/* Gowns Grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
              {debutGowns.map((gown, index) => (
                <ProductCard
                  key={gown._id}
                  product={gown}
                  fallbackImage={fallbackImages[index % fallbackImages.length]}
                  theme="pink"
                  onViewDetails={(product) => {
                    navigate(`/gowns/debut/${product._id}`);
                  }}
                  onWishlist={(product) => {
                    // Handle wishlist action
                    console.log("Add to wishlist:", product.name);
                  }}
                />
              ))}
            </div>

            {/* CTA Section */}
            <div className="text-center bg-gradient-to-r from-pink-50 to-purple-50 rounded-xl p-12">
              <h2 className="text-3xl font-bold mb-4 text-gray-800">
                Ready for Your Debut?
              </h2>
              <p className="text-lg text-gray-600 mb-6">
                Make your 18th birthday celebration perfect with our AI
                measurement technology and expert styling consultation.
              </p>
              <div className="flex justify-center gap-4 flex-wrap">
                <button className="bg-gradient-to-r from-pink-500 to-pink-600 text-white px-8 py-4 rounded-lg font-semibold transition-all duration-300 hover:from-pink-600 hover:to-pink-700 hover:shadow-lg">
                  Get AI Measurements
                </button>
                <button className="border-2 border-pink-500 text-pink-500 px-8 py-4 rounded-lg font-semibold transition-all duration-300 hover:bg-pink-500 hover:text-white">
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

export default DebutGowns;
