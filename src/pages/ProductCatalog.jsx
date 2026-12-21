import React, { useState, useEffect, useCallback } from 'react';
import { Search, ArrowUpDown, X, RefreshCw, Sparkles, ChevronDown } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import { getProducts, getProductsByCategory, searchProducts, FASHION_CATEGORIES } from '../services/api';

export default function ProductCatalog({ onSelectProduct, onFavoriteProduct, favoriteIds, initialCategory = "all" }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  
  // Filtering & Pagination State
  const [selectedCatId, setSelectedCatId] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("recommended");
  const [maxPrice, setMaxPrice] = useState(15000);
  const [skip, setSkip] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const LIMIT = 12;

  // Primary API Data Fetching
  const loadCatalogData = useCallback(async (isInitial = true, currentSkip = 0) => {
    if (isInitial) {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }

    try {
      let data = { products: [], total: 0 };

      if (searchQuery.trim()) {
        data = await searchProducts(searchQuery);
      } else if (selectedCatId && selectedCatId !== 'all') {
        data = await getProductsByCategory(selectedCatId, LIMIT, currentSkip);
      } else {
        data = await getProducts(LIMIT, currentSkip);
      }

      if (isInitial) {
        setProducts(data.products || []);
      } else {
        setProducts(prev => [...prev, ...(data.products || [])]);
      }

      setHasMore((currentSkip + LIMIT) < (data.total || 100));
    } catch (err) {
      console.error("Catalog API Fetch Error:", err);
      setError("Unable to load styles right now. Please try again.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [selectedCatId, searchQuery]);

  // Trigger data fetch on category or search change
  useEffect(() => {
    setSkip(0);
    loadCatalogData(true, 0);
  }, [selectedCatId, searchQuery, loadCatalogData]);

  // Load More handler for pagination
  const handleLoadMore = () => {
    const nextSkip = skip + LIMIT;
    setSkip(nextSkip);
    loadCatalogData(false, nextSkip);
  };

  // Sort and Price filtering in memory
  const displayedProducts = React.useMemo(() => {
    let list = [...products];

    if (maxPrice) {
      list = list.filter(p => p.price <= maxPrice);
    }

    if (sortBy === "price-low") {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === "price-high") {
      list.sort((a, b) => b.price - a.price);
    } else if (sortBy === "rating") {
      list.sort((a, b) => b.rating - a.rating);
    }

    return list;
  }, [products, maxPrice, sortBy]);

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Title & Search Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-[#D8D6D1] pb-8">
          <div>
            <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
              Editorial Collection
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 md:w-72 bg-[#EFEDE8] border border-[#D8D6D1]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                placeholder="SEARCH SHIRTS, SHOES, DRESSES..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 bg-transparent text-xs uppercase tracking-wider text-[#000000] focus:outline-none placeholder:text-[#777777]"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#000000]">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-2 bg-[#EFEDE8] border border-[#D8D6D1] px-4 py-2 text-xs uppercase tracking-wider">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#777777]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent text-xs font-medium uppercase tracking-wider text-[#000000] focus:outline-none cursor-pointer"
              >
                <option value="recommended">SORT: RECOMMENDED</option>
                <option value="price-low">PRICE: LOW TO HIGH</option>
                <option value="price-high">PRICE: HIGH TO LOW</option>
                <option value="rating">HIGHEST RATED</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main Grid + Sidebar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Sidebar Category Navigation */}
          <div className="md:col-span-3 space-y-6 bg-[#EFEDE8]/40 p-6 border border-[#D8D6D1] h-fit">
            <div className="space-y-3">
              <span className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                CATEGORIES (LIVE API)
              </span>
              <ul className="space-y-2 text-xs uppercase tracking-wider text-[#333333]">
                {FASHION_CATEGORIES.map((cat) => (
                  <li key={cat.id}>
                    <button
                      onClick={() => {
                        setSelectedCatId(cat.apiCategory || 'all');
                        setSearchQuery('');
                      }}
                      className={`hover:text-[#000000] transition-colors block text-left w-full ${
                        (selectedCatId === cat.apiCategory) || (selectedCatId === 'all' && cat.id === 'all')
                          ? 'font-bold text-[#000000] underline underline-offset-4'
                          : 'text-[#777777]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Price Filter Slider */}
            <div className="space-y-3 pt-4 border-t border-[#D8D6D1]">
              <div className="flex justify-between items-center text-[10px] uppercase tracking-wider text-[#777777]">
                <span>MAX BUDGET FILTER</span>
                <span className="font-bold text-[#000000]">₹{maxPrice.toLocaleString('en-IN')}</span>
              </div>
              <input
                type="range"
                min="1000"
                max="25000"
                step="500"
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full h-1.5 bg-[#D8D6D1] accent-[#000000] cursor-pointer"
              />
            </div>
          </div>

          {/* Right Product Grid */}
          <div className="md:col-span-9 space-y-8">
            {/* Status & Error Handling */}
            {error ? (
              <div className="p-16 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl font-light text-[#000000] block">{error}</span>
                <button
                  onClick={() => loadCatalogData(true, 0)}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>RETRY LOADING</span>
                </button>
              </div>
            ) : loading ? (
              /* Skeleton Loader Grid */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : displayedProducts.length === 0 ? (
              /* Empty State */
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl font-light text-[#777777] block">
                  No styles found in this collection.
                </span>
                <button
                  onClick={() => {
                    setSelectedCatId('all');
                    setSearchQuery('');
                    setMaxPrice(15000);
                  }}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-widest font-bold"
                >
                  EXPLORE ALL STYLES
                </button>
              </div>
            ) : (
              /* Product Grid */
              <div className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {displayedProducts.map((product) => (
                    <ProductCard
                      key={product.id || product.product_id}
                      product={product}
                      onSelect={onSelectProduct}
                      onFavorite={onFavoriteProduct}
                      isFavorite={favoriteIds.includes(product.id || product.product_id)}
                    />
                  ))}
                </div>

                {/* Load More Pagination */}
                {hasMore && !searchQuery && (
                  <div className="text-center pt-8 border-t border-[#D8D6D1]">
                    <button
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="bg-[#000000] text-[#EFEDE8] px-10 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] transition-colors inline-flex items-center gap-2"
                    >
                      {loadingMore ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                          <span>LOADING MORE STYLES...</span>
                        </>
                      ) : (
                        <>
                          <span>LOAD MORE STYLES</span>
                          <ChevronDown className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
