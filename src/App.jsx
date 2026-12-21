import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Toast from './components/Toast';
import AuthModal from './components/AuthModal';
import CartDrawer from './components/CartDrawer';
import Home from './pages/Home';
import AIStylist from './pages/AIStylist';
import ProductCatalog from './pages/ProductCatalog';
import BudgetCollection from './pages/BudgetCollection';
import ExploreStyles from './pages/ExploreStyles';
import Checkout from './pages/Checkout';
import Dashboard from './pages/Dashboard';
import AdminDashboard from './pages/AdminDashboard';
import AboutUs from './pages/AboutUs';
import { getStorefront, getProductById, getRelatedProducts, classifyProductForTryOn } from './services/api';
import {
  addWishlistItemApi,
  fetchWishlist,
  moveWishlistToCartApi,
  removeWishlistItemApi,
} from './services/commerceApi';
import { useAuth } from './context/AuthContext';
import { useCart } from './context/CartContext';
import { X, Heart, ShoppingBag, RefreshCw, AlertCircle, Sparkles } from 'lucide-react';

export default function App() {
  const { isAuthenticated, profile } = useAuth();
  const { addItem: addCartItem, setCartOpen, refreshCart } = useCart();

  const [activePage, setActivePage] = useState('home');
  const [pageParam, setPageParam] = useState(null);
  const [addingToBag, setAddingToBag] = useState(false);

  // Dynamic storefront state (backed by FastAPI + PostgreSQL)
  const [storefront, setStorefront] = useState(null);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(null);

  // LocalStorage Persistence for Saved Looks & Favorites
  const [savedOutfits, setSavedOutfits] = useState(() => {
    try {
      const stored = localStorage.getItem('styleculture_saved_looks');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState(() => {
    try {
      const stored = localStorage.getItem('styleculture_favorites');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Modal detail state
  const [selectedProductDetail, setSelectedProductDetail] = useState(null);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [detailImgFailed, setDetailImgFailed] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState(null);

  // Toast & Auth modal
  const [toast, setToast] = useState({ message: '', type: 'success' });
  const [authModal, setAuthModal] = useState({ open: false, mode: 'login' });

  const openAuthModal = (mode = 'login') => {
    setAuthModal({ open: true, mode });
  };

  useEffect(() => {
    try {
      localStorage.setItem('styleculture_saved_looks', JSON.stringify(savedOutfits));
    } catch (e) {
      console.warn('localStorage setItem failed:', e);
    }
  }, [savedOutfits]);

  useEffect(() => {
    try {
      localStorage.setItem('styleculture_favorites', JSON.stringify(favorites));
    } catch (e) {
      console.warn('localStorage setItem failed:', e);
    }
  }, [favorites]);

  // Load dynamic homepage storefront from FastAPI (GET /api/storefront)
  const loadStorefront = useCallback(async () => {
    setProductsLoading(true);
    setProductsError(null);
    try {
      const data = await getStorefront();
      setStorefront(data);
    } catch (err) {
      setStorefront(null);
      setProductsError(err.message || 'Unable to load storefront.');
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStorefront();
  }, [loadStorefront]);

  // Sync wishlist from PostgreSQL when authenticated
  useEffect(() => {
    if (!isAuthenticated || !profile) return;
    fetchWishlist()
      .then((rows) => {
        if (Array.isArray(rows)) {
          setFavorites(
            rows.map((w) => ({
              id: w.product_id,
              wishlist_id: w.id,
              product_id: w.product_id,
              variant_id: w.variant_id,
              sku: w.sku,
              name: w.name,
              brand: w.brand,
              category: w.category,
              price: Number(w.price),
              discountPercentage: Number(w.discount_percentage || 0),
              image: w.image,
              size: w.size,
              color: w.color,
              rating: w.rating !== null ? Number(w.rating) : null,
              is_demo: Boolean(w.is_demo),
            }))
          );
        }
      })
      .catch(() => {});
  }, [isAuthenticated, profile]);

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

  const handleSelectCollection = (slug) => {
    handleNavigate('explore', { collectionSlug: slug });
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const handleSaveOutfit = (outfit) => {
    setSavedOutfits((prev) => [outfit, ...prev]);
  };

  const handleRemoveSavedOutfit = (index) => {
    setSavedOutfits((prev) => prev.filter((_, i) => i !== index));
    showToast('Outfit removed from dashboard.');
  };

  const handleFavoriteProduct = async (product, variant = null) => {
    const pId = product.id || product.product_id;
    const existing = favorites.find((f) => (f.id || f.product_id) === pId);
    if (existing) {
      setFavorites((prev) => prev.filter((f) => (f.id || f.product_id) !== pId));
      if (isAuthenticated && profile && existing.wishlist_id) {
        await removeWishlistItemApi(existing.wishlist_id).catch(() => {});
      }
      showToast('Removed from wishlist.');
      return;
    }

    if (isAuthenticated && profile && Number.isFinite(Number(product.id))) {
      try {
        const saved = await addWishlistItemApi({
          product_id: Number(product.id),
          variant_id: variant?.id ? Number(variant.id) : null,
          size: variant?.size || null,
          color: variant?.color || product.color || null,
        });
        setFavorites((prev) => [
          { ...product, wishlist_id: saved.id, variant_id: saved.variant_id, size: saved.size },
          ...prev,
        ]);
        showToast('Saved to your wishlist!');
        return;
      } catch (err) {
        showToast(err.message || 'Could not save to wishlist.', 'error');
        return;
      }
    }

    setFavorites((prev) => [product, ...prev]);
    showToast('Saved to your wishlist!');
  };

  const handleRemoveFavorite = async (id, wishlistId = null) => {
    setFavorites((prev) => prev.filter((f) => (f.id || f.product_id) !== id));
    if (isAuthenticated && profile && wishlistId) {
      await removeWishlistItemApi(wishlistId).catch(() => {});
    }
    showToast('Removed from wishlist.');
  };

  const handleMoveFavoriteToCart = async (product) => {
    try {
      if (isAuthenticated && profile && product.wishlist_id) {
        await moveWishlistToCartApi(product.wishlist_id);
        setFavorites((prev) => prev.filter((f) => f.wishlist_id !== product.wishlist_id));
        await refreshCart();
      } else {
        await addCartItem({ product, size: product.size || null, color: product.color || null, quantity: 1 });
        setFavorites((prev) => prev.filter((f) => (f.id || f.product_id) !== (product.id || product.product_id)));
      }
      setCartOpen(true);
      showToast('Moved to shopping bag!', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to move item to bag.', 'error');
    }
  };

  const handleAddToBag = async (product, variant = null) => {
    setAddingToBag(true);
    try {
      await addCartItem({
        product,
        variant,
        size: variant?.size || (Array.isArray(product.sizes) && product.sizes[0]) || null,
        color: variant?.color || product.color || null,
        quantity: 1,
      });
      setSelectedProductDetail(null);
      setCartOpen(true);
      showToast('Added to shopping bag!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not add item to bag.', 'error');
    } finally {
      setAddingToBag(false);
    }
  };

  const fetchProductDetail = async (identifier) => {
    setLoadingDetail(true);
    setDetailError(null);
    setDetailImgFailed(false);
    try {
      const [fullDetail, related] = await Promise.all([
        getProductById(identifier),
        getRelatedProducts(identifier, { limit: 4 }).catch(() => []),
      ]);
      if (fullDetail) {
        setSelectedProductDetail(fullDetail);
        setSelectedImageIdx(0);
        const firstActiveVariant = Array.isArray(fullDetail.variants)
          ? fullDetail.variants.find((v) => v.is_active !== false)
          : null;
        setSelectedVariantId(firstActiveVariant ? firstActiveVariant.id : null);
      }
      setRelatedProducts(Array.isArray(related) ? related : []);
    } catch (err) {
      setDetailError(err.message || 'Unable to refresh product details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSelectProduct = async (product) => {
    setSelectedProductDetail(product);
    setSelectedImageIdx(0);
    setDetailImgFailed(false);
    setRelatedProducts([]);
    const firstActiveVariant = Array.isArray(product.variants)
      ? product.variants.find((v) => v.is_active !== false)
      : null;
    setSelectedVariantId(firstActiveVariant ? firstActiveVariant.id : null);
    setDetailError(null);
    const identifier = product.id ?? product.sku ?? product.product_id;
    if (identifier !== undefined && identifier !== null && identifier !== '') {
      await fetchProductDetail(identifier);
    }
  };

  const favoriteIds = favorites.map((f) => f.id ?? f.product_id);
  const selectedProductIsFavorite = selectedProductDetail
    ? favoriteIds.includes(selectedProductDetail.id ?? selectedProductDetail.product_id)
    : false;

  // Derived gallery / variant / spec display for Product Detail Modal
  const detailImages = selectedProductDetail
    ? Array.isArray(selectedProductDetail.images) && selectedProductDetail.images.length > 0
      ? selectedProductDetail.images
      : selectedProductDetail.image
      ? [selectedProductDetail.image]
      : []
    : [];
  const activeDetailImage = detailImages[selectedImageIdx] || detailImages[0] || null;
  const activeVariants = Array.isArray(selectedProductDetail?.variants)
    ? selectedProductDetail.variants.filter((v) => v.is_active !== false)
    : [];
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || null;
  const displayedPrice = selectedVariant
    ? Number(selectedVariant.price)
    : Number(selectedProductDetail?.price || 0);
  const displayedDiscount = selectedVariant
    ? Number(selectedVariant.discount_percentage || 0)
    : Number(selectedProductDetail?.discountPercentage || 0);
  const displayedSku = selectedVariant?.sku || selectedProductDetail?.sku || null;
  const displayedStock = selectedVariant
    ? Number(selectedVariant.stock_quantity ?? 0)
    : selectedProductDetail?.stock;
  const specEntries =
    selectedProductDetail?.specifications &&
    typeof selectedProductDetail.specifications === 'object'
      ? Object.entries(selectedProductDetail.specifications)
      : [];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#181818]">
      <Navbar
        activePage={activePage}
        setActivePage={handleNavigate}
        favoritesCount={favorites.length}
        onOpenAuth={openAuthModal}
      />

      <main className="flex-1">
        {activePage === 'home' && (
          <Home
            setActivePage={handleNavigate}
            storefront={storefront}
            totalProducts={storefront?.total_active_products ?? 0}
            productsLoading={productsLoading}
            productsError={productsError}
            onRetryProducts={loadStorefront}
            onSelectProduct={handleSelectProduct}
            onSelectCollection={handleSelectCollection}
            onFavoriteProduct={handleFavoriteProduct}
            favoriteIds={favoriteIds}
          />
        )}

        {activePage === 'ai-stylist' && (
          <AIStylist
            initialBudget={pageParam?.budget || 5000}
            initialMode={pageParam?.mode || 'try-on'}
            initialProduct={pageParam?.product || null}
            onSaveOutfit={handleSaveOutfit}
            onSelectProduct={handleSelectProduct}
            onOpenAuth={openAuthModal}
            showToast={showToast}
          />
        )}

        {activePage === 'catalog' && (
          <ProductCatalog
            onSelectProduct={handleSelectProduct}
            onFavoriteProduct={handleFavoriteProduct}
            favoriteIds={favoriteIds}
            initialCategory={pageParam ?? 'all'}
          />
        )}

        {activePage === 'budget-collection' && (
          <BudgetCollection
            onSelectOutfit={(outfit) => {
              handleSaveOutfit(outfit);
              showToast('Budget Look saved to dashboard!');
            }}
          />
        )}

        {activePage === 'explore' && (
          <ExploreStyles
            initialCollectionSlug={pageParam?.collectionSlug || null}
            onSelectStyle={() => handleNavigate('catalog')}
            onSelectProduct={handleSelectProduct}
            onFavoriteProduct={handleFavoriteProduct}
            favoriteIds={favoriteIds}
            onNavigateCatalog={(filters) => handleNavigate('catalog', filters)}
          />
        )}

        {activePage === 'dashboard' && (
          <Dashboard
            savedOutfits={savedOutfits}
            favorites={favorites}
            initialTab={pageParam?.tab || 'saved-looks'}
            onSelectProduct={handleSelectProduct}
            onRemoveSavedOutfit={handleRemoveSavedOutfit}
            onRemoveFavorite={handleRemoveFavorite}
            onMoveFavoriteToCart={handleMoveFavoriteToCart}
            setActivePage={handleNavigate}
            onOpenAuth={openAuthModal}
            showToast={showToast}
          />
        )}

        {activePage === 'checkout' && (
          <Checkout
            setActivePage={handleNavigate}
            onOpenAuth={openAuthModal}
            showToast={showToast}
          />
        )}

        {activePage === 'admin' && (
          <AdminDashboard onOpenAuth={openAuthModal} showToast={showToast} />
        )}

        {activePage === 'about' && <AboutUs setActivePage={handleNavigate} />}
      </main>

      {/* Upgraded Product Details Modal */}
      {selectedProductDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm animate-fade-in"
          onClick={() => {
            setSelectedProductDetail(null);
            setDetailError(null);
          }}
        >
          <div
            className="bg-[#F7F7F5] max-w-3xl w-full border border-[#D8D6D1] p-8 relative space-y-6 max-h-[90vh] overflow-y-auto"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
              {/* Multi-image gallery */}
              <div className="space-y-3">
                <div className="aspect-[3/4] bg-[#D8D6D1] overflow-hidden relative flex items-center justify-center">
                  {activeDetailImage && !detailImgFailed ? (
                    <img
                      src={activeDetailImage}
                      alt={selectedProductDetail.name}
                      className="w-full h-full object-cover"
                      onError={() => setDetailImgFailed(true)}
                    />
                  ) : (
                    <span className="text-[10px] uppercase tracking-[0.25em] text-[#777777]">
                      No Image
                    </span>
                  )}
                  <div className="absolute top-3 left-3 flex flex-col gap-1 items-start">
                    {displayedDiscount > 0 && (
                      <span className="bg-[#181818] text-emerald-400 text-[9px] uppercase tracking-widest px-2 py-1 font-bold border border-emerald-400/30">
                        -{Math.round(displayedDiscount)}% OFF
                      </span>
                    )}
                    {selectedProductDetail.is_demo && (
                      <span className="bg-[#EFEDE8]/95 text-[#333333] text-[8px] uppercase tracking-widest px-2 py-0.5 font-bold border border-[#D8D6D1]">
                        DEMO DATA
                      </span>
                    )}
                  </div>
                </div>

                {detailImages.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {detailImages.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedImageIdx(idx);
                          setDetailImgFailed(false);
                        }}
                        className={`w-14 h-16 shrink-0 border overflow-hidden ${
                          idx === selectedImageIdx
                            ? 'border-2 border-[#000000]'
                            : 'border-[#D8D6D1] opacity-70 hover:opacity-100'
                        }`}
                        aria-label={`View image ${idx + 1}`}
                      >
                        <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Details & Variant Selector */}
              <div className="space-y-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#777777] font-semibold">
                    {selectedProductDetail.brand}
                  </span>
                  <h2 className="font-serif-editorial text-3xl font-light text-[#000000] mt-1">
                    {selectedProductDetail.name}
                  </h2>

                  <div className="text-2xl font-bold font-serif-editorial text-[#000000] mt-2 flex items-center gap-2">
                    <span>₹{displayedPrice.toLocaleString('en-IN')}</span>
                    {loadingDetail && (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#777777]" />
                    )}
                  </div>

                  {selectedProductDetail.description && (
                    <p className="text-xs text-[#333333] leading-relaxed mt-3 font-sans">
                      {selectedProductDetail.description}
                    </p>
                  )}

                  {/* Interactive Variant Selector */}
                  {activeVariants.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-[#D8D6D1] space-y-2">
                      <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
                        SELECT VARIANT (SIZE / COLOR)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {activeVariants.map((variant) => {
                          const label = [variant.size, variant.color]
                            .filter(Boolean)
                            .join(' / ') || variant.sku;
                          const out = Number(variant.stock_quantity ?? 0) <= 0;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() => setSelectedVariantId(variant.id)}
                              className={`px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold border transition-colors ${
                                selectedVariantId === variant.id
                                  ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                                  : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                              } ${out ? 'opacity-50 line-through' : ''}`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 pt-4 border-t border-[#D8D6D1] space-y-1.5 text-xs text-[#333333]">
                    {displayedSku && (
                      <p>
                        <span className="font-bold">SKU:</span>{' '}
                        <span className="font-mono text-[11px]">{displayedSku}</span>
                      </p>
                    )}
                    <p>
                      <span className="font-bold">CATEGORY:</span> {selectedProductDetail.category}
                    </p>
                    <p>
                      <span className="font-bold">STOCK:</span>{' '}
                      {displayedStock === null || displayedStock === undefined
                        ? 'Not listed (no live inventory feed)'
                        : displayedStock > 0
                        ? `${displayedStock} units available${
                            selectedProductDetail.is_demo ? ' (sample data)' : ''
                          }`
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

                  {/* Specifications Table */}
                  {specEntries.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-[#D8D6D1] space-y-2">
                      <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
                        SPECIFICATIONS
                      </span>
                      <div className="border border-[#D8D6D1] divide-y divide-[#D8D6D1] text-[11px]">
                        {specEntries.map(([k, v]) => (
                          <div key={k} className="grid grid-cols-2 gap-2 px-3 py-1.5 bg-[#EFEDE8]/40">
                            <span className="font-semibold uppercase tracking-wider text-[#555555]">
                              {k}
                            </span>
                            <span className="text-[#181818]">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-4">
                  {classifyProductForTryOn(selectedProductDetail).supported && (
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = {
                          ...selectedProductDetail,
                          image: activeDetailImage || selectedProductDetail.image,
                        };
                        try {
                          sessionStorage.setItem(
                            'styleculture_tryon_product',
                            JSON.stringify(chosen)
                          );
                        } catch {
                          // ignore quota errors
                        }
                        setSelectedProductDetail(null);
                        setDetailError(null);
                        handleNavigate('ai-stylist', { mode: 'try-on', product: chosen });
                      }}
                      className="w-full bg-[#EFEDE8] border border-[#181818] text-[#181818] py-3 text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 hover:bg-[#181818] hover:text-[#F7F7F5] transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>AI TRY ON</span>
                    </button>
                  )}
                  <button
                    disabled={
                      addingToBag ||
                      (displayedStock !== null &&
                        displayedStock !== undefined &&
                        displayedStock <= 0)
                    }
                    onClick={() => handleAddToBag(selectedProductDetail, selectedVariant)}
                    className="w-full bg-[#000000] text-[#EFEDE8] py-3.5 text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 hover:bg-[#333333] transition-colors disabled:opacity-50"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>
                      {displayedStock !== null &&
                      displayedStock !== undefined &&
                      displayedStock <= 0
                        ? 'OUT OF STOCK'
                        : addingToBag
                        ? 'ADDING...'
                        : 'ADD TO BAG'}
                    </span>
                  </button>
                  <button
                    onClick={() => handleFavoriteProduct(selectedProductDetail, selectedVariant)}
                    className="w-full border border-[#000000] text-[#000000] py-3 text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 hover:bg-[#EFEDE8] transition-colors"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        selectedProductIsFavorite ? 'fill-current text-rose-500' : ''
                      }`}
                    />
                    <span>
                      {selectedProductIsFavorite ? 'REMOVE FROM WISHLIST' : 'SAVE TO WISHLIST'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Related Products */}
            {relatedProducts.length > 0 && (
              <div className="pt-6 border-t border-[#D8D6D1] space-y-4">
                <span className="text-[10px] uppercase tracking-[0.3em] font-bold text-[#777777] block">
                  RELATED STYLES
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {relatedProducts.map((rel) => (
                    <button
                      key={rel.id ?? rel.sku}
                      type="button"
                      onClick={() => handleSelectProduct(rel)}
                      className="text-left border border-[#D8D6D1] bg-[#EFEDE8]/40 hover:border-[#000000] transition-colors overflow-hidden"
                    >
                      <div className="aspect-[3/4] bg-[#D8D6D1] overflow-hidden flex items-center justify-center">
                        {rel.image ? (
                          <img
                            src={rel.image}
                            alt={rel.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <span className="text-[9px] uppercase text-[#777777]">No Image</span>
                        )}
                      </div>
                      <div className="p-2 space-y-0.5 bg-[#F7F7F5]">
                        <div className="text-[10px] font-semibold text-[#181818] line-clamp-1">
                          {rel.name}
                        </div>
                        <div className="text-[10px] font-bold text-[#000000]">
                          ₹{Number(rel.price || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <CartDrawer
        onCheckout={() => handleNavigate('checkout')}
        showToast={showToast}
      />

      <AuthModal
        isOpen={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onSuccess={(message) => showToast(message, 'success')}
      />

      {toast.message && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ message: '', type: 'success' })}
        />
      )}

      <Footer setActivePage={handleNavigate} />
    </div>
  );
}
