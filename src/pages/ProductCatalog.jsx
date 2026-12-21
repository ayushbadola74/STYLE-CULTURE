import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Search, ArrowUpDown, X, RefreshCw, ChevronDown } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import { getCategories, getProducts } from '../services/api';

const LIMIT = 12;
const DEFAULT_MAX_PRICE = 15000;
const GENDER_FILTERS = new Set(['men', 'women']);

function parseInitialFilter(param) {
  if (!param || typeof param !== 'string') {
    return { category: 'all', gender: 'all' };
  }
  const normalized = param.trim().toLowerCase();
  if (!normalized || normalized === 'all' || normalized === 'view all') {
    return { category: 'all', gender: 'all' };
  }
  if (GENDER_FILTERS.has(normalized)) {
    return { category: 'all', gender: param.trim() };
  }
  return { category: param.trim(), gender: 'all' };
}

export default function ProductCatalog({
  onSelectProduct,
  onFavoriteProduct,
  favoriteIds,
  initialCategory = 'all',
}) {
  const initialFilter = parseInitialFilter(initialCategory);

  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);

  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  // Filtering, Sorting & Pagination State
  const [selectedCategory, setSelectedCategory] = useState(initialFilter.category);
  const [selectedGender, setSelectedGender] = useState(initialFilter.gender);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [maxPrice, setMaxPrice] = useState(DEFAULT_MAX_PRICE);
  const [offset, setOffset] = useState(0);

  const activeRequestRef = useRef(null);

  // Sync incoming navigation param from FullscreenMenu / Home
  useEffect(() => {
    const next = parseInitialFilter(initialCategory);
    setSelectedCategory(next.category);
    setSelectedGender(next.gender);
  }, [initialCategory]);

  // Debounce search input so we don't fire a backend query per keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch categories from FastAPI backend (GET /api/categories)
  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (err) {
      setCategories([]);
      setCategoriesError(err.message || 'Unable to load categories.');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  // Fetch products from FastAPI backend (GET /api/products)
  const loadCatalogData = useCallback(
    async ({ isInitial = true, currentOffset = 0 } = {}) => {
      if (activeRequestRef.current) {
        activeRequestRef.current.abort();
      }
      const controller = new AbortController();
      activeRequestRef.current = controller;

      if (isInitial) {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const data = await getProducts({
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          gender: selectedGender !== 'all' ? selectedGender : undefined,
          search: debouncedSearch || undefined,
          maxPrice: maxPrice < 25000 ? maxPrice : undefined,
          sort: sortBy,
          limit: LIMIT,
          offset: currentOffset,
          signal: controller.signal,
        });

        const incoming = data.items || [];
        if (isInitial) {
          setProducts(incoming);
        } else {
          setProducts((prev) => {
            const seen = new Set(prev.map((p) => p.id ?? p.product_id));
            const uniqueNext = incoming.filter((p) => !seen.has(p.id ?? p.product_id));
            return [...prev, ...uniqueNext];
          });
        }

        setTotalProducts(Number(data.total ?? incoming.length));
        setOffset(currentOffset);
      } catch (err) {
        if (err?.code === 'ABORTED') return;
        setError(err.message || 'Unable to load styles right now. Please try again.');
        if (isInitial) {
          setProducts([]);
          setTotalProducts(0);
        }
      } finally {
        if (activeRequestRef.current === controller) {
          activeRequestRef.current = null;
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [selectedCategory, selectedGender, debouncedSearch, maxPrice, sortBy]
  );

  useEffect(() => {
    loadCatalogData({ isInitial: true, currentOffset: 0 });
    return () => {
      if (activeRequestRef.current) {
        activeRequestRef.current.abort();
      }
    };
  }, [loadCatalogData]);

  const handleLoadMore = () => {
    loadCatalogData({ isInitial: false, currentOffset: offset + LIMIT });
  };

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSelectedGender('all');
    setSearchInput('');
    setDebouncedSearch('');
    setMaxPrice(DEFAULT_MAX_PRICE);
    setSortBy('recommended');
  };

  const hasMore = products.length < totalProducts;
  const hasActiveFilter =
    selectedCategory !== 'all' ||
    selectedGender !== 'all' ||
    Boolean(debouncedSearch) ||
    maxPrice < 25000;

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Title & Search Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-[#D8D6D1] pb-8">
          <div>
            <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
              Editorial Collection
            </h1>
            {(selectedGender !== 'all' || selectedCategory !== 'all') && (
              <p className="text-[10px] uppercase tracking-[0.25em] text-[#777777] mt-2">
                FILTER:{' '}
                {[selectedGender !== 'all' ? selectedGender : null, selectedCategory !== 'all' ? selectedCategory : null]
                  .filter(Boolean)
                  .join(' / ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 md:w-72 bg-[#EFEDE8] border border-[#D8D6D1]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                placeholder="SEARCH SHIRTS, SHOES, BRANDS..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 bg-transparent text-xs uppercase tracking-wider text-[#000000] focus:outline-none placeholder:text-[#777777]"
              />
              {searchInput && (
                <button
                  onClick={() => setSearchInput('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#000000]"
                  aria-label="Clear search"
                >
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
                aria-label="Sort products"
              >
                <option value="recommended">SORT: RECOMMENDED</option>
                <option value="newest">NEWEST</option>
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
                CATEGORIES
              </span>
              <ul className="space-y-2 text-xs uppercase tracking-wider text-[#333333]">
                <li>
                  <button
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedGender('all');
                      setSearchInput('');
                    }}
                    className={`hover:text-[#000000] transition-colors block text-left w-full ${
                      selectedCategory === 'all' && selectedGender === 'all'
                        ? 'font-bold text-[#000000] underline underline-offset-4'
                        : 'text-[#777777]'
                    }`}
                  >
                    VIEW ALL
                  </button>
                </li>

                {categoriesLoading ? (
                  <li className="text-[10px] text-[#777777] py-2">Loading categories...</li>
                ) : categoriesError ? (
                  <li className="space-y-2 py-2">
                    <p className="text-[10px] text-rose-700 normal-case tracking-normal">
                      {categoriesError}
                    </p>
                    <button
                      onClick={loadCategories}
                      className="text-[10px] uppercase tracking-widest font-bold text-[#000000] underline underline-offset-4 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  </li>
                ) : categories.length === 0 ? (
                  <li className="text-[10px] text-[#777777] normal-case tracking-normal py-2">
                    No categories available yet.
                  </li>
                ) : (
                  categories.map((cat) => {
                    const isActive =
                      selectedCategory.toLowerCase() === cat.slug.toLowerCase() ||
                      selectedCategory.toLowerCase() === cat.name.toLowerCase();
                    return (
                      <li key={cat.id}>
                        <button
                          onClick={() => {
                            setSelectedCategory(cat.slug);
                            setSearchInput('');
                          }}
                          className={`hover:text-[#000000] transition-colors block text-left w-full ${
                            isActive
                              ? 'font-bold text-[#000000] underline underline-offset-4'
                              : 'text-[#777777]'
                          }`}
                        >
                          {cat.name}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>

            {/* Gender Filter */}
            <div className="space-y-3 pt-4 border-t border-[#D8D6D1]">
              <span className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                GENDER
              </span>
              <div className="flex flex-wrap gap-2">
                {['all', 'Men', 'Women'].map((g) => (
                  <button
                    key={g}
                    onClick={() => setSelectedGender(g)}
                    className={`px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold border transition-colors ${
                      selectedGender.toLowerCase() === g.toLowerCase()
                        ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                        : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                    }`}
                  >
                    {g === 'all' ? 'ALL' : g}
                  </button>
                ))}
              </div>
            </div>

            {/* Price Filter Slider */}
            <div className="space-y-3 pt-4 border-t border-[#D8D6D1]">
              <div className="flex justify-between items-center text-[10px] uppercase tracking-wider text-[#777777]">
                <span>MAX BUDGET FILTER</span>
                <span className="font-bold text-[#000000]">
                  {maxPrice >= 25000 ? 'ALL PRICES' : `₹${maxPrice.toLocaleString('en-IN')}`}
                </span>
              </div>
              <input
                type="range"
                min="1000"
                max="25000"
                step="500"
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full h-1.5 bg-[#D8D6D1] accent-[#000000] cursor-pointer"
                aria-label="Maximum price filter"
              />
            </div>
          </div>

          {/* Right Product Grid */}
          <div className="md:col-span-9 space-y-8">
            {/* Status & Error Handling */}
            {error ? (
              <div className="p-16 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl font-light text-[#000000] block">
                  Unable to load catalog
                </span>
                <p className="text-xs text-[#777777] max-w-md mx-auto">{error}</p>
                <button
                  onClick={() => {
                    loadCategories();
                    loadCatalogData({ isInitial: true, currentOffset: 0 });
                  }}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333] transition-colors"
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
            ) : products.length === 0 ? (
              /* Empty Catalog vs Empty Category/Filter State */
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl font-light text-[#777777] block">
                  {hasActiveFilter
                    ? 'No styles found matching your selection.'
                    : 'No products are available in the catalog yet.'}
                </span>
                <p className="text-xs text-[#777777] max-w-md mx-auto">
                  {hasActiveFilter
                    ? 'Try clearing your category, gender, search, or budget filter.'
                    : 'Once products are added to the PostgreSQL catalog, they will appear here automatically.'}
                </p>
                {hasActiveFilter && (
                  <button
                    onClick={handleResetFilters}
                    className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-widest font-bold"
                  >
                    EXPLORE ALL STYLES
                  </button>
                )}
              </div>
            ) : (
              /* Product Grid */
              <div className="space-y-8">
                <div className="text-[10px] uppercase tracking-[0.25em] text-[#777777]">
                  SHOWING {products.length} OF {totalProducts} STYLES
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {products.map((product) => (
                    <ProductCard
                      key={product.id ?? product.product_id}
                      product={product}
                      onSelect={onSelectProduct}
                      onFavorite={onFavoriteProduct}
                      isFavorite={favoriteIds.includes(product.id ?? product.product_id)}
                    />
                  ))}
                </div>

                {/* Load More Pagination */}
                {hasMore && (
                  <div className="text-center pt-8 border-t border-[#D8D6D1]">
                    <button
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="bg-[#000000] text-[#EFEDE8] px-10 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] transition-colors inline-flex items-center gap-2 disabled:opacity-60"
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
