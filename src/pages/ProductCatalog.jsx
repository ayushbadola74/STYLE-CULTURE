import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  ArrowUpDown,
  X,
  RefreshCw,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import { getCatalogFacets, getCategories, getProducts } from '../services/api';

const LIMIT = 12;
const GENDER_FILTERS = new Set(['men', 'women', 'unisex']);

function parseInitialFilter(param) {
  const base = { category: 'all', gender: 'all', collection: 'all', brand: 'all' };
  if (!param) return base;
  if (typeof param === 'object') {
    return {
      category: param.category || 'all',
      gender: param.gender || 'all',
      collection: param.collection || 'all',
      brand: param.brand || 'all',
    };
  }
  if (typeof param !== 'string') return base;
  const normalized = param.trim().toLowerCase();
  if (!normalized || normalized === 'all' || normalized === 'view all') return base;
  if (GENDER_FILTERS.has(normalized)) {
    return { ...base, gender: param.trim() };
  }
  return { ...base, category: param.trim() };
}

export default function ProductCatalog({
  onSelectProduct,
  onFavoriteProduct,
  favoriteIds = [],
  initialCategory = 'all',
}) {
  const initialFilter = parseInitialFilter(initialCategory);

  const [facets, setFacets] = useState(null);
  const [categories, setCategories] = useState([]);
  const [facetsLoading, setFacetsLoading] = useState(true);
  const [facetsError, setFacetsError] = useState(null);

  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Advanced filter state
  const [selectedCategory, setSelectedCategory] = useState(initialFilter.category);
  const [selectedBrand, setSelectedBrand] = useState(initialFilter.brand);
  const [selectedCollection, setSelectedCollection] = useState(initialFilter.collection);
  const [selectedGender, setSelectedGender] = useState(initialFilter.gender);
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedColor, setSelectedColor] = useState('all');
  const [selectedOccasion, setSelectedOccasion] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [offset, setOffset] = useState(0);

  const activeRequestRef = useRef(null);

  // Sync incoming navigation param
  useEffect(() => {
    const next = parseInitialFilter(initialCategory);
    setSelectedCategory(next.category);
    setSelectedGender(next.gender);
    setSelectedCollection(next.collection);
    setSelectedBrand(next.brand);
  }, [initialCategory]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load live facets & categories
  const loadFacets = useCallback(async () => {
    setFacetsLoading(true);
    setFacetsError(null);
    try {
      const [facetData, catData] = await Promise.all([
        getCatalogFacets(),
        getCategories().catch(() => []),
      ]);
      setFacets(facetData || null);
      setCategories(Array.isArray(catData) ? catData : []);
    } catch (err) {
      setFacetsError(err.message || 'Unable to load filter options.');
      try {
        const catData = await getCategories();
        setCategories(Array.isArray(catData) ? catData : []);
      } catch {
        setCategories([]);
      }
    } finally {
      setFacetsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFacets();
  }, [loadFacets]);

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
          brand: selectedBrand !== 'all' ? selectedBrand : undefined,
          collection: selectedCollection !== 'all' ? selectedCollection : undefined,
          gender: selectedGender !== 'all' ? selectedGender : undefined,
          size: selectedSize !== 'all' ? selectedSize : undefined,
          color: selectedColor !== 'all' ? selectedColor : undefined,
          occasion: selectedOccasion !== 'all' ? selectedOccasion : undefined,
          min_price: minPrice !== '' ? Number(minPrice) : undefined,
          max_price: maxPrice !== '' ? Number(maxPrice) : undefined,
          on_sale: onSaleOnly || undefined,
          in_stock: inStockOnly || undefined,
          search: debouncedSearch || undefined,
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
            return [...prev, ...incoming.filter((p) => !seen.has(p.id ?? p.product_id))];
          });
        }
        setTotalProducts(Number(data.total ?? incoming.length));
        setOffset(currentOffset);
      } catch (err) {
        if (err?.code === 'ABORTED') return;
        setError(err.message || 'Unable to load catalog right now. Please try again.');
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
    [
      selectedCategory,
      selectedBrand,
      selectedCollection,
      selectedGender,
      selectedSize,
      selectedColor,
      selectedOccasion,
      minPrice,
      maxPrice,
      onSaleOnly,
      inStockOnly,
      debouncedSearch,
      sortBy,
    ]
  );

  useEffect(() => {
    loadCatalogData({ isInitial: true, currentOffset: 0 });
    return () => {
      if (activeRequestRef.current) activeRequestRef.current.abort();
    };
  }, [loadCatalogData]);

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSelectedBrand('all');
    setSelectedCollection('all');
    setSelectedGender('all');
    setSelectedSize('all');
    setSelectedColor('all');
    setSelectedOccasion('all');
    setMinPrice('');
    setMaxPrice('');
    setOnSaleOnly(false);
    setInStockOnly(false);
    setSearchInput('');
    setDebouncedSearch('');
    setSortBy('recommended');
  };

  const categoryOptions =
    categories.length > 0
      ? (() => {
          const countMap = new Map(
            (facets?.categories || []).map((f) => [String(f.value).toLowerCase(), f.count])
          );
          const parents = categories.filter((c) => !c.parent_id);
          const byParent = new Map();
          categories
            .filter((c) => c.parent_id)
            .forEach((child) => {
              const list = byParent.get(child.parent_id) || [];
              list.push(child);
              byParent.set(child.parent_id, list);
            });
          const ordered = [];
          parents.forEach((p) => {
            const kids = byParent.get(p.id) || [];
            const directCount = countMap.get(String(p.slug).toLowerCase()) || 0;
            const childCountSum = kids.reduce(
              (acc, k) => acc + (countMap.get(String(k.slug).toLowerCase()) || 0),
              0
            );
            ordered.push({
              label: p.name,
              value: p.slug,
              count: directCount + childCountSum,
              isChild: false,
            });
            kids.forEach((k) => {
              ordered.push({
                label: k.name,
                value: k.slug,
                count: countMap.get(String(k.slug).toLowerCase()) || 0,
                isChild: true,
              });
            });
          });
          // Include any orphan categories whose parent wasn't active
          const seen = new Set(ordered.map((o) => o.value));
          categories.forEach((c) => {
            if (!seen.has(c.slug)) {
              ordered.push({
                label: c.name,
                value: c.slug,
                count: countMap.get(String(c.slug).toLowerCase()) || 0,
                isChild: false,
              });
            }
          });
          return ordered;
        })()
      : (facets?.categories || []).map((c) => ({ ...c, isChild: false }));
  const brandOptions = facets?.brands || [];
  const collectionOptions = facets?.collections || [];
  const colorOptions = facets?.colors || [];
  const sizeOptions = facets?.sizes || [];
  const occasionOptions = facets?.occasions || [];
  const genderOptions =
    facets?.genders?.length > 0
      ? facets.genders
      : [
          { label: 'Men', value: 'Men' },
          { label: 'Women', value: 'Women' },
          { label: 'Unisex', value: 'Unisex' },
        ];

  const activeChips = [];
  if (selectedCategory !== 'all')
    activeChips.push({
      label: `Category: ${selectedCategory}`,
      clear: () => setSelectedCategory('all'),
    });
  if (selectedCollection !== 'all')
    activeChips.push({
      label: `Collection: ${selectedCollection}`,
      clear: () => setSelectedCollection('all'),
    });
  if (selectedBrand !== 'all')
    activeChips.push({ label: `Brand: ${selectedBrand}`, clear: () => setSelectedBrand('all') });
  if (selectedGender !== 'all')
    activeChips.push({ label: `Gender: ${selectedGender}`, clear: () => setSelectedGender('all') });
  if (selectedSize !== 'all')
    activeChips.push({ label: `Size: ${selectedSize}`, clear: () => setSelectedSize('all') });
  if (selectedColor !== 'all')
    activeChips.push({ label: `Color: ${selectedColor}`, clear: () => setSelectedColor('all') });
  if (selectedOccasion !== 'all')
    activeChips.push({
      label: `Occasion: ${selectedOccasion}`,
      clear: () => setSelectedOccasion('all'),
    });
  if (minPrice !== '' || maxPrice !== '')
    activeChips.push({
      label: `Price: ₹${minPrice || 0} – ${maxPrice ? `₹${maxPrice}` : 'Any'}`,
      clear: () => {
        setMinPrice('');
        setMaxPrice('');
      },
    });
  if (onSaleOnly) activeChips.push({ label: 'On Sale', clear: () => setOnSaleOnly(false) });
  if (inStockOnly) activeChips.push({ label: 'In Stock', clear: () => setInStockOnly(false) });
  if (debouncedSearch)
    activeChips.push({
      label: `"${debouncedSearch}"`,
      clear: () => {
        setSearchInput('');
        setDebouncedSearch('');
      },
    });

  const hasMore = products.length < totalProducts;

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Title & Search Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-[#D8D6D1] pb-8">
          <div>
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold block mb-1">
              POSTGRESQL LIVE CATALOG
            </span>
            <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
              Editorial Collection
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Search */}
            <div className="relative flex-1 md:w-80 bg-[#EFEDE8] border border-[#D8D6D1]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                type="text"
                placeholder="SEARCH NAME, BRAND, SKU, CATEGORY..."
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
                <option value="relevance">RELEVANCE</option>
                <option value="popularity">POPULARITY</option>
                <option value="newest">NEWEST</option>
                <option value="price-low">PRICE: LOW TO HIGH</option>
                <option value="price-high">PRICE: HIGH TO LOW</option>
                <option value="rating">HIGHEST RATED</option>
              </select>
            </div>

            {/* Mobile Filter Toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              className="md:hidden flex items-center gap-2 bg-[#000000] text-[#EFEDE8] px-4 py-2.5 text-xs uppercase tracking-wider font-bold"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
            </button>
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip, idx) => (
              <button
                key={idx}
                onClick={chip.clear}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#181818] text-[#EFEDE8] text-[10px] uppercase tracking-wider font-semibold"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
            <button
              onClick={handleResetFilters}
              className="text-[10px] uppercase tracking-widest font-bold text-[#777777] hover:text-[#000000] underline underline-offset-4 ml-2"
            >
              Clear All
            </button>
          </div>
        )}

        {/* Main Grid + Sidebar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Sidebar Filters */}
          <aside
            className={`${
              mobileFiltersOpen ? 'block' : 'hidden'
            } md:block md:col-span-3 space-y-6 bg-[#EFEDE8]/40 p-6 border border-[#D8D6D1] h-fit`}
          >
            {facetsError && (
              <div className="text-[10px] text-rose-700 flex items-center justify-between gap-2 pb-3 border-b border-[#D8D6D1]">
                <span>{facetsError}</span>
                <button
                  onClick={loadFacets}
                  className="underline font-bold uppercase tracking-wider shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Categories */}
            <div className="space-y-3">
              <span className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                CATEGORIES
              </span>
              <ul className="space-y-1.5 text-xs uppercase tracking-wider text-[#333333] max-h-56 overflow-y-auto">
                <li>
                  <button
                    onClick={() => setSelectedCategory('all')}
                    className={`hover:text-[#000000] transition-colors flex justify-between w-full text-left ${
                      selectedCategory === 'all'
                        ? 'font-bold text-[#000000] underline underline-offset-4'
                        : 'text-[#777777]'
                    }`}
                  >
                    <span>VIEW ALL</span>
                  </button>
                </li>
                {facetsLoading && categoryOptions.length === 0 ? (
                  <li className="text-[10px] text-[#777777] py-1">Loading...</li>
                ) : (
                  categoryOptions.map((cat) => {
                    const isActive =
                      selectedCategory.toLowerCase() === String(cat.value).toLowerCase() ||
                      selectedCategory.toLowerCase() === String(cat.label).toLowerCase();
                    return (
                      <li key={cat.value}>
                        <button
                          onClick={() => setSelectedCategory(cat.value)}
                          className={`hover:text-[#000000] transition-colors flex justify-between items-center w-full text-left ${
                            cat.isChild ? 'pl-3 text-[11px] normal-case tracking-normal' : ''
                          } ${
                            isActive
                              ? 'font-bold text-[#000000] underline underline-offset-4'
                              : cat.isChild
                              ? 'text-[#666666]'
                              : 'text-[#181818] font-medium'
                          }`}
                        >
                          <span className="truncate">
                            {cat.isChild ? `↳ ${cat.label}` : cat.label}
                          </span>
                          {cat.count !== null && cat.count !== undefined && cat.count > 0 && (
                            <span className="text-[10px] font-mono ml-2 text-[#777777]">
                              {cat.count}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>

            {/* Collection Filter */}
            {collectionOptions.length > 0 && (
              <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
                <label className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                  COLLECTION
                </label>
                <select
                  value={selectedCollection}
                  onChange={(e) => setSelectedCollection(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                >
                  <option value="all">All Collections</option>
                  {collectionOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Brand Filter */}
            {brandOptions.length > 0 && (
              <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
                <label className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                  BRAND
                </label>
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                >
                  <option value="all">All Brands</option>
                  {brandOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Gender Filter */}
            <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
              <span className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                GENDER
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedGender('all')}
                  className={`px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold border transition-colors ${
                    selectedGender === 'all'
                      ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                      : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                  }`}
                >
                  ALL
                </button>
                {genderOptions.map((g) => (
                  <button
                    key={g.value}
                    onClick={() => setSelectedGender(g.value)}
                    className={`px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold border transition-colors ${
                      selectedGender.toLowerCase() === String(g.value).toLowerCase()
                        ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                        : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Size Filter */}
            {sizeOptions.length > 0 && (
              <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
                <span className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                  SIZE
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setSelectedSize('all')}
                    className={`px-2.5 py-1 text-[10px] uppercase font-semibold border ${
                      selectedSize === 'all'
                        ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                        : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1]'
                    }`}
                  >
                    Any
                  </button>
                  {sizeOptions.map((sz) => (
                    <button
                      key={sz.value}
                      onClick={() => setSelectedSize(sz.value)}
                      className={`px-2.5 py-1 text-[10px] uppercase font-semibold border ${
                        selectedSize.toLowerCase() === String(sz.value).toLowerCase()
                          ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                          : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Color Filter */}
            {colorOptions.length > 0 && (
              <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
                <label className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                  COLOR
                </label>
                <select
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                >
                  <option value="all">All Colors</option>
                  {colorOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label} ({c.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Occasion Filter */}
            {occasionOptions.length > 0 && (
              <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
                <label className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                  OCCASION
                </label>
                <select
                  value={selectedOccasion}
                  onChange={(e) => setSelectedOccasion(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                  aria-label="Filter by occasion"
                >
                  <option value="all">All Occasions</option>
                  {occasionOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Price Range Inputs */}
            <div className="space-y-2 pt-4 border-t border-[#D8D6D1]">
              <span className="text-[10px] uppercase tracking-[0.3em] font-semibold text-[#777777] block">
                PRICE RANGE (INR)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  placeholder={facets?.price_min ? `Min ${Math.floor(facets.price_min)}` : 'Min'}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                  aria-label="Minimum price"
                />
                <input
                  type="number"
                  min="0"
                  placeholder={facets?.price_max ? `Max ${Math.ceil(facets.price_max)}` : 'Max'}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                  aria-label="Maximum price"
                />
              </div>
            </div>

            {/* Discount & Availability Toggles */}
            <div className="space-y-2.5 pt-4 border-t border-[#D8D6D1] text-xs text-[#333333]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onSaleOnly}
                  onChange={(e) => setOnSaleOnly(e.target.checked)}
                />
                <span>On Sale / Discounted only</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                <span>In Stock only</span>
              </label>
            </div>
          </aside>

          {/* Right Product Grid */}
          <div className="md:col-span-9 space-y-8">
            {error ? (
              <div className="p-16 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl font-light text-[#000000] block">
                  Unable to load catalog
                </span>
                <p className="text-xs text-[#777777] max-w-md mx-auto">{error}</p>
                <button
                  onClick={() => {
                    loadFacets();
                    loadCatalogData({ isInitial: true, currentOffset: 0 });
                  }}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>RETRY LOADING</span>
                </button>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl font-light text-[#777777] block">
                  {activeChips.length > 0
                    ? 'No styles found matching your filters.'
                    : 'No products are available in the catalog yet.'}
                </span>
                <p className="text-xs text-[#777777] max-w-md mx-auto">
                  {activeChips.length > 0
                    ? 'Try loosening your brand, size, color, price, or availability filters.'
                    : 'Import a supplier CSV or add products in the Admin Console.'}
                </p>
                {activeChips.length > 0 && (
                  <button
                    onClick={handleResetFilters}
                    className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-widest font-bold"
                  >
                    RESET ALL FILTERS
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-8">
                <div className="flex justify-between items-center text-[10px] uppercase tracking-[0.25em] text-[#777777]">
                  <span>
                    SHOWING {products.length} OF {totalProducts} STYLES
                  </span>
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

                {hasMore && (
                  <div className="text-center pt-8 border-t border-[#D8D6D1]">
                    <button
                      onClick={() =>
                        loadCatalogData({ isInitial: false, currentOffset: offset + LIMIT })
                      }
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
