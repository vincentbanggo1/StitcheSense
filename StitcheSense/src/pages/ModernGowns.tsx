import Navigation from "../components/Navigation";
import { useProducts } from "../hooks/useProducts";
import type { Product } from "../services/api";
import ARGownTryOn from "../components/ARComponents/ARGownTryOn";
import { useState } from "react";
// Import modern gown images
import modernGown1 from "../assets/Gown-imgs/Modern-Gowns/image1.png";
import modernGown2 from "../assets/Gown-imgs/Modern-Gowns/image2.png";
import modernGown3 from "../assets/Gown-imgs/Modern-Gowns/image3.png";
import modernGown4 from "../assets/Gown-imgs/Modern-Gowns/image4.png";
import modernGown5 from "../assets/Gown-imgs/Modern-Gowns/image5.png";
import modernGown6 from "../assets/Gown-imgs/Modern-Gowns/image6.png";

function ModernGowns() {
  const { getProductsByCategory, loading, error } = useProducts();
  const [selectedGownForTryOn, setSelectedGownForTryOn] = useState<Product | null>(null);
  
  // Get modern gowns from API
  const modernGowns = getProductsByCategory("modern");
  
  // Fallback images array
  const fallbackImages = [modernGown1, modernGown2, modernGown3, modernGown4, modernGown5, modernGown6];
  
  // Function to get image URL or fallback
  const getImageUrl = (gown: Product, index: number) => {
    if (gown.images && gown.images.length > 0) {
      const primaryImage = gown.images.find(img => img.is_primary);
      const imageToUse = primaryImage || gown.images[0];
      try {
        const imageUrl = imageToUse.data.startsWith('data:') ? imageToUse.data : `data:${imageToUse.content_type};base64,${imageToUse.data}`;
        if (imageUrl && imageUrl.length > 50) {
          return imageUrl;
        }
      } catch (error) {
        console.error('Error processing image:', error);
      }
    }
    return fallbackImages[index % fallbackImages.length];
  };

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
            <h2 className="text-2xl font-bold text-red-600 mb-4">Error Loading Gowns</h2>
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
          <h1 className="text-5xl font-bold mb-8 text-gray-800">Modern Gowns Collection</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            Embrace contemporary elegance with our modern gown collection. 
            These designs feature cutting-edge style and sophisticated details for the fashion-forward woman.
          </p>
        </div>

        {/* Breadcrumb */}
        <div className="mb-8">
          <nav className="flex text-gray-500 text-sm">
            <a href="/gowns" className="hover:text-teal-500">Gowns</a>
            <span className="mx-2">/</span>
            <span className="text-gray-800">Modern Gowns</span>
          </nav>
        </div>

        {modernGowns.length === 0 ? (
          <div className="text-center py-16">
            <h3 className="text-xl font-semibold text-gray-600 mb-4">No Modern Gowns Available</h3>
            <p className="text-gray-500">Please check back later for new arrivals.</p>
          </div>
        ) : (
          <>
            {/* Gowns Grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
          {modernGowns.map((gown, index) => (
            <div key={gown._id} className="group bg-white rounded-xl shadow-lg overflow-hidden transform transition-all duration-300 hover:scale-105 hover:shadow-2xl">
              <div className="relative h-96 overflow-hidden">
                <img 
                  src={getImageUrl(gown, index)} 
                  alt={gown.name}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-opacity duration-300 flex items-center justify-center">
                  <button className="opacity-0 group-hover:opacity-100 bg-white text-gray-800 px-6 py-3 rounded-lg font-semibold transform translate-y-4 group-hover:translate-y-0 transition-all duration-300 hover:bg-teal-500 hover:text-white">
                    View Details
                  </button>
                </div>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold mb-2 text-gray-800">{gown.name}</h3>
                <p className="text-gray-600 mb-4 leading-relaxed">{gown.description}</p>
                <div className="mb-4">
                  <span className="text-2xl font-bold text-teal-600">${gown.price}</span>
                  <span className="text-sm text-gray-500 ml-2">• {gown.fabric}</span>
                </div>
                <div className="mb-4">
                  <span className="text-sm text-gray-600">Available Sizes: </span>
                  <div className="flex gap-1 mt-1">
                    {gown.available_sizes.map((size) => (
                      <span key={size} className="text-xs bg-gray-100 px-2 py-1 rounded">
                        {size}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex justify-between items-center">
                  <button 
                    onClick={() => setSelectedGownForTryOn(gown)}
                    className="group bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-600 text-white px-6 py-3 rounded-xl font-semibold transition-all duration-300 hover:shadow-xl hover:scale-105 transform flex items-center space-x-2"
                  >
                    <svg className="w-5 h-5 group-hover:animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <span>Virtual Try-On</span>
                    <span className="text-xs bg-white/20 px-2 py-1 rounded-full">AR</span>
                  </button>
                  <button className="border-2 border-teal-500 text-teal-500 px-4 py-2 rounded-xl font-medium transition-all duration-300 hover:bg-teal-500 hover:text-white hover:shadow-lg">
                    <div className="flex items-center space-x-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                      <span>Wishlist</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* CTA Section */}
        <div className="text-center bg-gradient-to-r from-teal-50 to-blue-50 rounded-xl p-12">
          <h2 className="text-3xl font-bold mb-4 text-gray-800">Discover Your Modern Style</h2>
          <p className="text-lg text-gray-600 mb-6">
            Experience the perfect fit with our innovative AI measurement technology and contemporary design consultation.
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

      {/* AR Try-On Modal */}
      {selectedGownForTryOn && (
        <ARGownTryOn 
          gown={selectedGownForTryOn} 
          onClose={() => setSelectedGownForTryOn(null)} 
        />
      )}
    </div>
  )
}

export default ModernGowns
