import React, { useState, useEffect, useCallback } from 'react';
import { ArrowUpRight, ArrowLeft, RefreshCw, AlertCircle, ChevronDown } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import { getCollections, getCollectionBySlug } from '../services/api';

const PAGE_LIMIT = 12;

export default function ExploreStyles({
  initialCollectionSlug = null,
  onSelectStyle,
  onSelectProduct,
  onFavoriteProduct,
  favoriteIds = [],
  onNavigateCatalog,
}) {
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Selected dynamic collection detail state
  const [activeSlug, setActiveSlug] = useState(initialCollectionSlug || null);
  const [detailCollection, setDetailCollection] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [detailTotal, setDetailTotal] = useState(0);
  const [detailOffset, setDetailOffset] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailLoadingMore, setDetailLoadingMore] = useState(false);
  const [detailError, setDetailError] = useState(null);

  useEffect(() => {
    setActiveSlug(initialCollectionSlug || null);
  }, [initialCollectionSlug]);

  const loadCollections = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCollections();
      setCollections(Array.isArray(data) ? data : []);
    } catch (err) {
      setCollections([]);
      setError(err.message || 'Unable to load collections right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  const loadCollectionDetail = useCallback(
    async (slug, { append = false, nextOffset = 0 } = {}) => {
      if (!slug) return;
      if (append) {
        setDetailLoadingMore(true);
      } else {
        setDetailLoading(true);
        setDetailError(null);
      }
      try {
        const res = await getCollectionBySlug(slug, {
          limit: PAGE_LIMIT,
          offset: nextOffset,
        });
        setDetailCollection(res.collection);
        setDetailTotal(res.total);
        setDetailOffset(nextOffset);
        if (append) {
          setDetailItems((prev) => {
            const seen = new Set(prev.map((p) => p.id ?? p.product_id));
            return [...prev, ...(res.items || []).filter((p) => !seen.has(p.id ?? p.product_id))];
          });
        } else {
          setDetailItems(res.items || []);
        }
      } catch (err) {
        if (!append) {
          setDetailCollection(null);
          setDetailItems([]);
          setDetailTotal(0);
        }
        setDetailError(err.message || 'Unable to load collection details.');
      } finally {
        setDetailLoading(false);
        setDetailLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeSlug) {
      loadCollectionDetail(activeSlug, { append: false, nextOffset: 0 });
    } else {
      setDetailCollection(null);
      setDetailItems([]);
      setDetailTotal(0);
      setDetailError(null);
    }
  }, [activeSlug, loadCollectionDetail]);

  if (activeSlug) {
    const hasMore = detailItems.length < detailTotal;
    return (
      <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              onClick={() => setActiveSlug(null)}
              className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000] inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>BACK TO ALL COLLECTIONS</span>
            </button>
            {onNavigateCatalog && (
              <button
                onClick={() => onNavigateCatalog({ collection: activeSlug })}
                className="text-xs uppercase tracking-widest font-bold text-[#000000] hover:underline underline-offset-4"
              >
                FILTER IN FULL CATALOG →
              </button>
            )}
          </div>

          {detailLoading ? (
            <div className="space-y-8">
              <div className="h-56 bg-[#EFEDE8] border border-[#D8D6D1] animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[...Array(4)].map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            </div>
          ) : detailError && !detailCollection ? (
            <div className="p-16 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
              <AlertCircle className="w-8 h-8 text-rose-700 mx-auto" />
              <h1 className="font-serif-editorial text-3xl font-light text-[#000000]">
                Collection unavailable
              </h1>
              <p className="text-xs text-[#777777] max-w-md mx-auto">{detailError}</p>
              <button
                onClick={() => loadCollectionDetail(activeSlug, { append: false, nextOffset: 0 })}
                className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>RETRY</span>
              </button>
            </div>
          ) : (
            <>
              {/* Collection Banner */}
              <div className="relative bg-[#181818] text-[#EFEDE8] border border-[#333333] overflow-hidden min-h-[240px] flex items-end">
                {detailCollection?.banner_url && (
                  <img
                    src={detailCollection.banner_url}
                    alt={detailCollection.name}
                    className="absolute inset-0 w-full h-full object-cover opacity-45"
                  />
                )}
                <div className="relative z-10 p-8 md:p-12 space-y-3 bg-gradient-to-t from-[#000000]/80 via-[#000000]/30 to-transparent w-full">
                  <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold block">
                    {detailCollection?.is_featured ? 'FEATURED COLLECTION' : 'CURATED COLLECTION'} •{' '}
                    {detailTotal} ITEMS
                  </span>
                  <h1 className="font-serif-editorial text-4xl md:text-6xl font-light">
                    {detailCollection?.name || activeSlug}
                  </h1>
                  {detailCollection?.description && (
                    <p className="text-xs text-[#EFEDE8]/80 max-w-2xl leading-relaxed font-sans">
                      {detailCollection.description}
                    </p>
                  )}
                </div>
              </div>

              {detailError && (
                <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {detailError}
                </div>
              )}

              {detailItems.length === 0 ? (
                <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-2">
                  <p className="font-serif-editorial text-2xl font-light text-[#777777]">
                    No active products in this collection yet.
                  </p>
                  <p className="text-xs text-[#777777]">
                    Assign products to this collection from the Admin Console.
                  </p>
                </div>
              ) : (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {detailItems.map((product) => (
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
                    <div className="text-center pt-6 border-t border-[#D8D6D1]">
                      <button
                        disabled={detailLoadingMore}
                        onClick={() =>
                          loadCollectionDetail(activeSlug, {
                            append: true,
                            nextOffset: detailOffset + PAGE_LIMIT,
                          })
                        }
                        className="bg-[#000000] text-[#EFEDE8] px-10 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] inline-flex items-center gap-2 disabled:opacity-60"
                      >
                        {detailLoadingMore ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                            <span>LOADING...</span>
                          </>
                        ) : (
                          <>
                            <span>LOAD MORE</span>
                            <ChevronDown className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
            DATABASE-DRIVEN CURATION
          </span>
          <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
            COLLECTIONS
          </h1>
          <p className="text-xs uppercase tracking-widest text-[#777777]">
            Explore dynamic collections managed directly in PostgreSQL.
          </p>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="aspect-[3/4] bg-[#EFEDE8] border border-[#D8D6D1] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-16 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
            <AlertCircle className="w-8 h-8 text-rose-700 mx-auto" />
            <p className="font-serif-editorial text-2xl font-light text-[#000000]">
              Unable to load collections
            </p>
            <p className="text-xs text-[#777777] max-w-md mx-auto">{error}</p>
            <button
              onClick={loadCollections}
              className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>RETRY</span>
            </button>
          </div>
        ) : collections.length === 0 ? (
          <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
            <p className="font-serif-editorial text-3xl font-light text-[#777777]">
              No dynamic collections published yet.
            </p>
            <p className="text-xs text-[#777777] max-w-md mx-auto">
              Administrators can create unlimited collections (New Arrivals, Summer, Streetwear,
              Formal, Party Wear, etc.) and assign catalog products in the Admin Console.
            </p>
            {onSelectStyle && (
              <button
                onClick={() => onSelectStyle('all')}
                className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-widest font-bold"
              >
                BROWSE FULL CATALOG
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {collections.map((coll) => (
              <button
                key={coll.id}
                type="button"
                onClick={() => setActiveSlug(coll.slug)}
                className="group cursor-pointer text-left bg-[#EFEDE8]/50 border border-[#D8D6D1] overflow-hidden transition-all hover:border-[#000000]"
              >
                <div className="aspect-[3/4] overflow-hidden bg-[#181818] relative flex items-center justify-center">
                  {coll.banner_url ? (
                    <img
                      src={coll.banner_url}
                      alt={coll.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      loading="lazy"
                    />
                  ) : (
                    <span className="font-serif-editorial text-3xl font-light text-[#EFEDE8]/70 px-6 text-center">
                      {coll.name}
                    </span>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#000000]/85 via-transparent to-transparent flex items-end p-6">
                    <div className="text-[#EFEDE8] space-y-1">
                      <span className="text-[9px] uppercase tracking-[0.25em] text-amber-400 font-semibold block">
                        {coll.product_count ?? 0} PRODUCTS
                      </span>
                      <h3 className="font-serif-editorial text-2xl font-light tracking-wide">
                        {coll.name}
                      </h3>
                      {coll.description && (
                        <p className="text-[10px] text-[#EFEDE8]/75 leading-normal font-sans line-clamp-2">
                          {coll.description}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-[#F7F7F5] flex justify-between items-center text-xs uppercase tracking-widest font-bold text-[#000000]">
                  <span>EXPLORE COLLECTION</span>
                  <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
