import React, { useState } from 'react';
import { User, Bookmark, Heart, History, Sparkles, Trash2, ArrowRight } from 'lucide-react';
import ProductCard from '../components/ProductCard';

export default function Dashboard({ savedOutfits = [], favorites = [], onSelectProduct, onRemoveSavedOutfit, onRemoveFavorite, setActivePage }) {
  const [activeTab, setActiveTab] = useState('saved-looks');

  // User Profile Metadata
  const userProfile = {
    name: "Alex Sharma",
    photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop",
    height: "175 cm",
    bodyShape: "Athletic",
    skinTone: "Wheatish",
    preferredStyle: "Smart Casual",
    size: "M",
    savedBudget: "₹5,000"
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-12 px-6">
      <div className="max-w-7xl mx-auto space-y-12">
        {/* Profile Banner */}
        <div className="bg-[#181818] text-[#EFEDE8] p-8 md:p-12 border border-[#333333] flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
            <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#EFEDE8] bg-[#333333]">
              <img
                src={userProfile.photo}
                alt={userProfile.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">
                PERSONALIZED DASHBOARD
              </span>
              <h1 className="font-serif-editorial text-3xl md:text-4xl font-light text-[#EFEDE8]">
                Welcome back, {userProfile.name}
              </h1>
              <p className="text-xs text-[#777777] uppercase tracking-widest">
                MY STYLE CULTURE MEMBER • CAPSTONE MVP
              </p>
            </div>
          </div>

          <button
            onClick={() => setActivePage('ai-stylist')}
            className="bg-[#EFEDE8] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#ffffff] transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>CREATE NEW OUTFIT</span>
          </button>
        </div>

        {/* Profile Attributes Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: "HEIGHT", val: userProfile.height },
            { label: "BODY SHAPE", val: userProfile.bodyShape },
            { label: "SKIN TONE", val: userProfile.skinTone },
            { label: "PREFERRED SIZE", val: userProfile.size },
            { label: "STYLE PROFILE", val: userProfile.preferredStyle },
            { label: "TARGET BUDGET", val: userProfile.savedBudget }
          ].map((item, idx) => (
            <div key={idx} className="bg-[#EFEDE8]/50 p-4 border border-[#D8D6D1] space-y-1">
              <span className="text-[9px] uppercase tracking-widest text-[#777777] block">{item.label}</span>
              <div className="text-xs font-bold text-[#000000] uppercase tracking-wider">{item.val}</div>
            </div>
          ))}
        </div>

        {/* Dashboard Navigation Tabs */}
        <div className="flex border-b border-[#D8D6D1] text-xs uppercase tracking-widest font-semibold gap-8">
          <button
            onClick={() => setActiveTab('saved-looks')}
            className={`pb-4 transition-colors flex items-center gap-2 ${
              activeTab === 'saved-looks' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>SAVED LOOKS ({savedOutfits.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('favorites')}
            className={`pb-4 transition-colors flex items-center gap-2 ${
              activeTab === 'favorites' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Heart className="w-4 h-4" />
            <span>FAVORITE PRODUCTS ({favorites.length})</span>
          </button>
        </div>

        {/* TAB 1: SAVED LOOKS */}
        {activeTab === 'saved-looks' && (
          <div className="space-y-8">
            {savedOutfits.length === 0 ? (
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl text-[#777777]">No saved outfits yet</span>
                <p className="text-xs text-[#777777] uppercase tracking-widest">
                  Use our AI Stylist to curate and save complete outfits staying within your budget target.
                </p>
                <button
                  onClick={() => setActivePage('ai-stylist')}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold"
                >
                  CURATE FIRST LOOK →
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {savedOutfits.map((outfit, index) => (
                  <div key={index} className="bg-[#EFEDE8]/40 border border-[#D8D6D1] p-8 space-y-6">
                    <div className="flex justify-between items-start gap-4 border-b border-[#D8D6D1] pb-6">
                      <div>
                        <span className="text-[10px] uppercase tracking-[0.3em] text-amber-600 font-semibold">
                          SAVED LOOK #{index + 1}
                        </span>
                        <h3 className="font-serif-editorial text-3xl font-light text-[#000000]">
                          {outfit.look_name || "Smart Casual Edit"}
                        </h3>
                        <p className="text-xs text-[#777777] uppercase tracking-wider mt-1">
                          Occasion: {outfit.occasion || "Dinner"}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-xs text-[#777777] uppercase">TOTAL</div>
                          <div className="font-serif-editorial text-2xl font-bold">₹{outfit.total.toLocaleString('en-IN')}</div>
                        </div>
                        <button
                          onClick={() => onRemoveSavedOutfit(index)}
                          className="p-2 border border-[#D8D6D1] text-[#777777] hover:text-rose-600 hover:border-rose-600 transition-colors"
                          title="Remove Outfit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Outfit Products Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                      {outfit.products.map((item, i) => (
                        <div key={i} className="bg-[#F7F7F5] border border-[#D8D6D1] p-4 space-y-2">
                          <div className="aspect-[3/4] overflow-hidden bg-[#D8D6D1]">
                            <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <span className="text-[9px] uppercase tracking-widest text-[#777777]">{item.category}</span>
                            <h4 className="text-xs font-bold text-[#000000] line-clamp-1">{item.name}</h4>
                            <p className="text-xs font-bold text-[#000000] mt-1">₹{item.price.toLocaleString('en-IN')}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FAVORITE PRODUCTS */}
        {activeTab === 'favorites' && (
          <div>
            {favorites.length === 0 ? (
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl text-[#777777]">No favorite products yet</span>
                <p className="text-xs text-[#777777] uppercase tracking-widest">
                  Browse our editorial catalog and click the heart icon to save products here.
                </p>
                <button
                  onClick={() => setActivePage('catalog')}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold"
                >
                  EXPLORE CATALOG →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {favorites.map((product) => (
                  <ProductCard
                    key={product.id || product.product_id}
                    product={product}
                    onSelect={onSelectProduct}
                    onFavorite={() => onRemoveFavorite(product.id || product.product_id)}
                    isFavorite={true}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
