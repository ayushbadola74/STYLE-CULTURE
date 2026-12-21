import React, { useState, useEffect, useCallback } from 'react';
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
import AdminDashboard from './pages/AdminDashboard';
import AboutUs from './pages/AboutUs';
import { getProducts, getProductById } from './services/api';
import { X, Heart, RefreshCw, AlertCircle } from 'lucide-react';

export default function App() {
  const [activePage, setActivePage] = useState('home');
  const [pageParam, setPageParam] = useState(null);
  
  // Data state (backed by FastAPI + PostgreSQL)
  const [products, setProducts] = useState([]);
  const [productsTotal, setProductsTotal] = useState(0);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(null);
  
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
  const [detailError, setDetailError] = useState(null);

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

  // Load initial featured products from FastAPI backend
  const loadInitialData = useCallback(async () => {
    setProductsLoading(true);
    setProductsError(null);
    try {
      const data = await getProducts({ limit: 8, offset: 0 });
      setProducts(data.items || []);
      setProductsTotal(Number(data.total ?? 0));
    } catch (err) {
      setProducts([]);
      setProductsTotal(0);
      setProductsError(err.message || 'Unable to load catalog products.');
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Close product detail modal on Escape key
  useEffect(() => {
    if (!selectedProductDetail) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedProductDetail(null);
        setDetailError(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedProductDetail]);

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

  // Open Product Details Modal with live FastAPI fetch
  const fetchProductDetail = async (identifier) => {
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const fullDetail = await getProductById(identifier);
      if (fullDetail) {
        setSelectedProductDetail(fullDetail);
      }
    } catch (err) {
      setDetailError(err.message || 'Unable to refresh product details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSelectProduct = async (product) => {
    setSelectedProductDetail(product);
    setDetailError(null);
    const identifier = product.id ?? product.sku ?? product.product_id;
    if (identifier !== undefined && identifier !== null && identifier !== '') {
      await fetchProductDetail(identifier);
    }
  };

  const favoriteIds = favorites.map(f => f.id ?? f.product_id);
  const selectedProductIsFavorite = selectedProductDetail
    ? favoriteIds.includes(selectedProductDetail.id ?? selectedProductDetail.product_id)
    : false;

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
            totalProducts={productsTotal}
            productsLoading={productsLoading}
            productsError={productsError}
            onRetryProducts={loadInitialData}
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

        {activePage === 'admin' && (
          <AdminDashboard
            onOpenAuth={openAuthModal}
            showToast={showToast}
          />
        )}

        {activePage === 'about' && (
          <AboutUs setActivePage={handleNavigate} />
        )}
      </main>

      {/* Product Details Modal */}
      {selectedProductDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm animate-fade-in"
          onClick={() => {
            setSelectedProductDetail(null);
            setDetailError(null);
          }}
        >
          <div
            className="bg-[#F7F7F5] max-w-2xl w-full border border-[#D8D6D1] p-8 relative space-y-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={selectedProductDetail.name}
          >
            <button
              onClick={() => {
                setSelectedProductDetail(null);
                setDetailError(null);
              }}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close product details"
            >
              <X className="w-5 h-5" />
            </button>

            {detailError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{detailError}</span>
                </span>
                <button
                  onClick={() => {
                    const id =
                      selectedProductDetail.id ??
                      selectedProductDetail.sku ??
                      selectedProductDetail.product_id;
                    if (id !== undefined && id !== null && id !== '') {
                      fetchProductDetail(id);
                    }
                  }}
                  className="text-[10px] uppercase tracking-widest font-bold border border-rose-300 px-2.5 py-1 hover:bg-rose-100"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="aspect-[3/4] bg-[#D8D6D1] overflow-hidden relative flex items-center justify-center">
                {selectedProductDetail.image ? (
                  <img
                    src={selectedProductDetail.image}
                    alt={selectedProductDetail.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] uppercase tracking-[0.25em] text-[#777777]">
                    No Image
                  </span>
                )}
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
                    <span>₹{Number(selectedProductDetail.price || 0).toLocaleString('en-IN')}</span>
                    {loadingDetail && (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#777777]" />
                    )}
                  </div>

                  {selectedProductDetail.description && (
                    <p className="text-xs text-[#333333] leading-relaxed mt-3 font-sans">
                      {selectedProductDetail.description}
                    </p>
                  )}

                  <div className="mt-4 pt-4 border-t border-[#D8D6D1] space-y-2 text-xs text-[#333333]">
                    <p>
                      <span className="font-bold">CATEGORY:</span> {selectedProductDetail.category}
                    </p>
                    <p>
                      <span className="font-bold">STOCK:</span>{' '}
                      {selectedProductDetail.stock === null ||
                      selectedProductDetail.stock === undefined
                        ? 'Not listed'
                        : selectedProductDetail.stock > 0
                        ? `${selectedProductDetail.stock} units available`
                        : 'Out of stock'}
                    </p>
                    {selectedProductDetail.rating !== null &&
                      selectedProductDetail.rating !== undefined && (
                        <p>
                          <span className="font-bold">RATING:</span> ⭐{' '}
                          {Number(selectedProductDetail.rating).toFixed(1)} / 5
                        </p>
                      )}
                  </div>
                </div>

                <div className="space-y-2 pt-4">
                  <button
                    onClick={() => handleFavoriteProduct(selectedProductDetail)}
                    className="w-full bg-[#000000] text-[#EFEDE8] py-3.5 text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 hover:bg-[#333333] transition-colors"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        selectedProductIsFavorite ? 'fill-current text-rose-500' : ''
                      }`}
                    />
                    <span>
                      {selectedProductIsFavorite ? 'REMOVE FROM FAVORITES' : 'ADD TO FAVORITES'}
                    </span>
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
