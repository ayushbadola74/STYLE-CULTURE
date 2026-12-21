import React, { useState, useEffect } from 'react';
import { Heart, Star, Eye } from 'lucide-react';

export default function ProductCard({ product, onSelect, onFavorite, isFavorite = false }) {
  const hasRating = product.rating !== null && product.rating !== undefined;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [product.image]);

  return (
    <div className="group flex flex-col bg-[#EFEDE8]/50 border border-[#D8D6D1] transition-all hover:shadow-lg">
      {/* Product Image Container */}
      <div className="relative aspect-[3/4] overflow-hidden bg-[#EFEDE8] flex items-center justify-center">
        {product.image && !imgFailed ? (
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className="text-[10px] uppercase tracking-[0.25em] text-[#777777]">
            No Image
          </span>
        )}

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1 z-10 items-start">
          <span className="bg-[#000000] text-[#EFEDE8] text-[9px] uppercase tracking-widest px-2 py-1 font-medium">
            {product.brand}
          </span>
          {product.discountPercentage > 0 && (
            <span className="bg-[#181818] text-emerald-400 text-[8px] uppercase tracking-wider px-1.5 py-0.5 font-bold border border-emerald-400/30">
              -{Math.round(product.discountPercentage)}% OFF
            </span>
          )}
          {product.is_demo && (
            <span className="bg-[#EFEDE8]/95 text-[#333333] text-[8px] uppercase tracking-wider px-1.5 py-0.5 font-semibold border border-[#D8D6D1]">
              DEMO
            </span>
          )}
        </div>

        {/* Favorite Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onFavorite(product);
          }}
          className={`absolute top-3 right-3 p-2 rounded-full transition-all z-10 ${
            isFavorite
              ? 'bg-[#000000] text-rose-500'
              : 'bg-[#F7F7F5]/80 text-[#000000] hover:bg-[#000000] hover:text-[#EFEDE8]'
          }`}
          title={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
          aria-label={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
        >
          <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-500' : ''}`} />
        </button>

        {/* Hover Quick Action */}
        <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#000000]/80 to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-300 flex items-center justify-between">
          <span className="text-[10px] text-[#EFEDE8] uppercase tracking-widest font-medium">
            {product.category}
          </span>
          <button
            onClick={() => onSelect && onSelect(product)}
            className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest bg-[#EFEDE8] text-[#000000] px-3 py-1.5 font-bold hover:bg-[#000000] hover:text-[#EFEDE8] transition-colors"
          >
            <Eye className="w-3 h-3" />
            <span>VIEW DETAILS</span>
          </button>
        </div>
      </div>

      {/* Details Container */}
      <div className="p-4 flex flex-col justify-between flex-1 space-y-2 bg-[#F7F7F5]">
        <div>
          <div className="flex justify-between items-start gap-2">
            <h3 className="text-xs uppercase tracking-wider font-semibold text-[#181818] line-clamp-1">
              {product.name}
            </h3>
            <span className="text-xs font-bold text-[#000000] whitespace-nowrap">
              ₹{Number(product.price || 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex items-center justify-between mt-1 text-[10px] text-[#777777]">
            <span className="uppercase tracking-widest">{product.category}</span>
            {hasRating && (
              <div className="flex items-center gap-1 text-amber-600 font-medium">
                <Star className="w-3 h-3 fill-amber-500" />
                <span>{Number(product.rating).toFixed(1)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Why it suits user insight pill */}
        {product.whySuits && (
          <p className="text-[10px] text-[#333333] bg-[#EFEDE8] p-2 border-l-2 border-[#000000] italic leading-relaxed line-clamp-2">
            "{product.whySuits}"
          </p>
        )}
      </div>
    </div>
  );
}
