import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Toast from './components/Toast';
import AuthModal from './components/AuthModal';
import Home from './pages/Home';
import AIStylist from './pages/AIStylist';
import ProductCatalog from './pages/ProductCatalog';
import BudgetCollection from './pages/BudgetCollection';
import ExploreStyles from './pages/ExploreStyles';
import Dashboard from './pages/Dashboard';
import AboutUs from './pages/AboutUs';
import { getProducts, getProductById } from './services/api';
import { X, Sparkles, Heart, Check, Tag } from 'lucide-react';

export default function App() {
  const [activePage, setActivePage] = useState('home');
  const [pageParam, setPageParam] = useState(null);
  
  // Data state
  const [products, setProducts] = useState([]);
  
  // LocalStorage Persistence for Saved Looks & Favorites (Sections 11 & 12)
  const [savedOutfits, setSavedOutfits] = useState(() => {
    try {
      const stored = localStorage.getItem('styleculture_saved_looks');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  const [favorites, setFavorites] = useState(() => {
    try {
      const stored = localStorage.getItem('styleculture_favorites');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });
  
  // Modal detail state
  const [selectedProductDetail, setSelectedProductDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Toast notification state
  const [toast, setToast] = useState({ message: '', type: 'success' });

  // Auth modal state
  const [authModal, setAuthModal] = useState({ open: false, mode: 'login' });

  const openAuthModal = (mode = 'login') => {
    setAuthModal({ open: true, mode });
  };

  // Sync state with localStorage
  useEffect(() => {
    try {
      localStorage.setItem('styleculture_saved_looks', JSON.stringify(savedOutfits));
    } catch (e) {
      console.warn("localStorage setItem failed:", e);
    }
  }, [savedOutfits]);

  useEffect(() => {
    try {
      localStorage.setItem('styleculture_favorites', JSON.stringify(favorites));
    } catch (e) {
      console.warn("localStorage setItem failed:", e);
    }
  }, [favorites]);

  // Load initial products from API
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const data = await getProducts(12, 0);
        if (data && data.products) {
          setProducts(data.products);
        }
      } catch (err) {
        console.warn("Initial API load failed:", err);
      }
    };
    loadInitialData();
  }, []);

  const handleNavigate = (page, param = null) => {
    setActivePage(page);
    setPageParam(param);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const handleSaveOutfit = (outfit) => {
    setSavedOutfits(prev => [outfit, ...prev]);
  };

  const handleRemoveSavedOutfit = (index) => {
    setSavedOutfits(prev => prev.filter((_, i) => i !== index));
    showToast("Outfit removed from dashboard.");
  };

  const handleFavoriteProduct = (product) => {
    const pId = product.id || product.product_id;
    if (favorites.some(f => (f.id || f.product_id) === pId)) {
      setFavorites(prev => prev.filter(f => (f.id || f.product_id) !== pId));
      showToast("Removed from favorites.");
    } else {
      setFavorites(prev => [product, ...prev]);
      showToast("Added to your favorites!");
    }
  };

  const handleRemoveFavorite = (id) => {
    setFavorites(prev => prev.filter(f => (f.id || f.product_id) !== id));
    showToast("Removed from favorites.");
  };

  // Open Product Details Modal with Live API Fetch
  const handleSelectProduct = async (product) => {
    setSelectedProductDetail(product);
    if (product.id) {
      setLoadingDetail(true);
      try {
        const fullDetail = await getProductById(product.id);
        if (fullDetail) {
          setSelectedProductDetail(fullDetail);
        }
      } catch (err) {
        console.warn("Error fetching full product details:", err);
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  const favoriteIds = favorites.map(f => f.id || f.product_id);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#181818]">
      {/* Header */}
      <Navbar
        activePage={activePage}
        setActivePage={handleNavigate}
        favoritesCount={favorites.length}
        onOpenAuth={openAuthModal}
      />

      {/* Main Content Router */}
      <main className="flex-1">
        {activePage === 'home' && (
          <Home
            setActivePage={handleNavigate}
            products={products}
            onSelectProduct={handleSelectProduct}
            onFavoriteProduct={handleFavoriteProduct}
            favoriteIds={favoriteIds}
          />
        )}

        {activePage === 'ai-stylist' && (
          <AIStylist
            initialBudget={pageParam?.budget || 5000}
            onSaveOutfit={handleSaveOutfit}
            showToast={showToast}
          />
        )}

        {activePage === 'catalog' && (
          <ProductCatalog
            onSelectProduct={handleSelectProduct}
            onFavoriteProduct={handleFavoriteProduct}
            favoriteIds={favoriteIds}
            initialCategory={typeof pageParam === 'string' ? pageParam : 'all'}
          />
        )}

        {activePage === 'budget-collection' && (
          <BudgetCollection
            onSelectOutfit={(outfit) => {
              handleSaveOutfit(outfit);
              showToast("Budget Look saved to dashboard!");
            }}
          />
        )}

        {activePage === 'explore' && (
          <ExploreStyles
            onSelectStyle={(styleName) => {
              handleNavigate('catalog');
            }}
          />
        )}

        {activePage === 'dashboard' && (
          <Dashboard
            savedOutfits={savedOutfits}
            favorites={favorites}
            onSelectProduct={handleSelectProduct}
            onRemoveSavedOutfit={handleRemoveSavedOutfit}
            onRemoveFavorite={handleRemoveFavorite}
            setActivePage={handleNavigate}
            onOpenAuth={openAuthModal}
            showToast={showToast}
          />
        )}

        {activePage === 'about' && (
          <AboutUs setActivePage={handleNavigate} />
        )}
      </main>

      {/* Product Details Modal (Section 7) */}
      {selectedProductDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#F7F7F5] max-w-2xl w-full border border-[#D8D6D1] p-8 relative space-y-6 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedProductDetail(null)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="aspect-[3/4] bg-[#D8D6D1] overflow-hidden relative">
                <img
                  src={selectedProductDetail.image}
                  alt={selectedProductDetail.name}
                  className="w-full h-full object-cover"
                />
                {selectedProductDetail.discountPercentage > 0 && (
                  <span className="absolute top-3 left-3 bg-[#181818] text-emerald-400 text-[9px] uppercase tracking-widest px-2 py-1 font-bold border border-emerald-400/30">
                    -{Math.round(selectedProductDetail.discountPercentage)}% OFF
                  </span>
                )}
              </div>

              <div className="space-y-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#777777] font-semibold">
                    {selectedProductDetail.brand}
                  </span>
                  <h2 className="font-serif-editorial text-2xl font-bold text-[#000000] mt-1">
                    {selectedProductDetail.name}
                  </h2>

                  <div className="text-xl font-bold font-serif-editorial text-[#000000] mt-2 flex items-center gap-2">
                    <span>₹{selectedProductDetail.price.toLocaleString('en-IN')}</span>
                    <span className="text-[10px] text-[#777777] font-sans font-normal uppercase tracking-widest">
                      (PROTOTYPE PRICE)
                    </span>
                  </div>

                  <p className="text-xs text-[#333333] leading-relaxed mt-3 font-sans">
                    {selectedProductDetail.description}
                  </p>

                  <div className="mt-4 pt-4 border-t border-[#D8D6D1] space-y-2 text-xs text-[#333333]">
                    <p><span className="font-bold">CATEGORY:</span> {selectedProductDetail.category}</p>
                    <p><span className="font-bold">STOCK AVAILABILITY:</span> {selectedProductDetail.stock || 15} UNITS IN STOCK</p>
                    <p><span className="font-bold">RATING:</span> ⭐ {selectedProductDetail.rating} / 5</p>
                  </div>
                </div>

                <div className="space-y-2 pt-4">
                  <button
                    onClick={() => {
                      handleFavoriteProduct(selectedProductDetail);
                      setSelectedProductDetail(null);
                    }}
                    className="w-full bg-[#000000] text-[#EFEDE8] py-3.5 text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 hover:bg-[#333333] transition-colors"
                  >
                    <Heart className="w-4 h-4 fill-current text-rose-500" />
                    <span>ADD TO FAVORITES</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onSuccess={(message) => showToast(message, 'success')}
      />

      {/* Global Toast */}
      {toast.message && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ message: '', type: 'success' })}
        />
      )}

      {/* Footer */}
      <Footer setActivePage={handleNavigate} />
    </div>
  );
}
