import React, { useState, useEffect, useCallback, useRef } from 'react';
import { DollarSign, RefreshCw, Bookmark, AlertCircle, Sliders } from 'lucide-react';
import { buildBudgetOutfits } from '../services/api';
import ProductCardSkeleton from '../components/ProductCardSkeleton';

const TIERS = [
  { id: '2000', label: 'UNDER ₹2,000', max: 2000 },
  { id: '3000', label: 'UNDER ₹3,000', max: 3000 },
  { id: '5000', label: 'UNDER ₹5,000', max: 5000 },
  { id: '10000', label: 'UNDER ₹10,000', max: 10000 },
  { id: 'premium', label: 'PREMIUM LOOKS', max: 25000 },
];

const OCCASION_OPTIONS = [
  '',
  'College',
  'Casual',
  'Date',
  'Office',
  'Party',
  'Dinner',
  'Travel',
  'Wedding',
  'Interview',
];

const STYLE_OPTIONS = [
  '',
  'Smart Casual',
  'Minimal',
  'Streetwear',
  'Casual',
  'Formal',
  'Old Money',
];

export default function BudgetCollection({ onSelectOutfit }) {
  const [activeTier, setActiveTier] = useState('5000');
  const [customBudget, setCustomBudget] = useState('5000');
  const [occasion, setOccasion] = useState('');
  const [style, setStyle] = useState('');
  const [gender, setGender] = useState('all');
  const [colorsInput, setColorsInput] = useState('');
  const [variantOffset, setVariantOffset] = useState(0);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [validationError, setValidationError] = useState('');

  const activeRequestRef = useRef(null);

  const runBuilder = useCallback(
    async ({ budgetValue, nextOffset = 0 } = {}) => {
      const numericBudget = Number(budgetValue);
      if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
        setValidationError('Please enter a valid budget greater than ₹0.');
        return;
      }
      if (numericBudget > 1000000) {
        setValidationError('Budget must not exceed ₹10,00,000.');
        return;
      }
      setValidationError('');

      if (activeRequestRef.current) {
        activeRequestRef.current.abort();
      }
      const controller = new AbortController();
      activeRequestRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const preferredColors = colorsInput
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

        const data = await buildBudgetOutfits(
          {
            budget: numericBudget,
            occasion: occasion || undefined,
            style: style || undefined,
            gender: gender !== 'all' ? gender : undefined,
            preferred_colors: preferredColors.length > 0 ? preferredColors : undefined,
            variant_offset: nextOffset,
          },
          { signal: controller.signal }
        );

        setResult(data);
        setVariantOffset(nextOffset);
      } catch (err) {
        if (err?.code === 'ABORTED') return;
        setResult(null);
        setError(err?.message || 'Unable to build outfits right now. Please try again.');
      } finally {
        if (activeRequestRef.current === controller) {
          activeRequestRef.current = null;
          setLoading(false);
        }
      }
    },
    [occasion, style, gender, colorsInput]
  );

  // Trigger initial load and reload when tier/filters change
  useEffect(() => {
    const num = Number(customBudget);
    if (Number.isFinite(num) && num > 0) {
      runBuilder({ budgetValue: num, nextOffset: 0 });
    }
    return () => {
      if (activeRequestRef.current) {
        activeRequestRef.current.abort();
      }
    };
    // Intentionally triggers on filter/tier changes via explicit handler below for custom input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [occasion, style, gender]);

  const handleSelectTier = (tier) => {
    setActiveTier(tier.id);
    setCustomBudget(String(tier.max));
    runBuilder({ budgetValue: tier.max, nextOffset: 0 });
  };

  const handleApplyFilters = (e) => {
    e.preventDefault();
    setActiveTier('');
    runBuilder({ budgetValue: customBudget, nextOffset: 0 });
  };

  const handleRegenerate = () => {
    const candidateOffset = variantOffset + 4;
    const nextOffset =
      result?.has_more_variants && candidateOffset <= 50 ? candidateOffset : 0;
    runBuilder({ budgetValue: customBudget, nextOffset });
  };

  const handleSaveLook = (outfit) => {
    if (!onSelectOutfit) return;
    onSelectOutfit({
      outfit_id: outfit.outfit_id,
      look_name: outfit.look_name,
      occasion: result?.occasion || 'Everyday',
      products: outfit.items.map((item) => ({
        ...item,
      })),
      total: outfit.total,
      budget: outfit.budget,
      saving: outfit.remaining_budget,
    });
  };

  const outfits = result?.outfits || [];

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-12 px-6">
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center justify-center gap-2">
            <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
            <span>CURATED OUTFIT COMBINATIONS</span>
          </span>
          <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
            STYLE BY BUDGET
          </h1>
          <p className="text-xs uppercase tracking-widest text-[#777777]">
            Balanced head-to-toe outfits built strictly from real PostgreSQL catalog prices.
          </p>
        </div>

        {/* Tier Buttons Bar */}
        <div className="flex flex-wrap justify-center gap-3">
          {TIERS.map((t) => (
            <button
              key={t.id}
              onClick={() => handleSelectTier(t)}
              className={`px-6 sm:px-8 py-3.5 text-xs uppercase tracking-[0.2em] font-bold border transition-all ${
                activeTier === t.id
                  ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                  : 'bg-[#EFEDE8] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Compact Budget & Filter Controls */}
        <form
          onSubmit={handleApplyFilters}
          className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
        >
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333] flex items-center gap-1">
              <Sliders className="w-3 h-3" />
              <span>MAX BUDGET (₹)</span>
            </label>
            <input
              type="number"
              min="1"
              max="1000000"
              step="100"
              value={customBudget}
              onChange={(e) => {
                setCustomBudget(e.target.value);
                setActiveTier('');
              }}
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
              aria-label="Maximum budget in INR"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
              OCCASION
            </label>
            <select
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
            >
              {OCCASION_OPTIONS.map((opt) => (
                <option key={opt || 'all'} value={opt}>
                  {opt || 'All Occasions'}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
              STYLE
            </label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
            >
              {STYLE_OPTIONS.map((opt) => (
                <option key={opt || 'all'} value={opt}>
                  {opt || 'All Styles'}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
              GENDER
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
            >
              <option value="all">All</option>
              <option value="Men">Men</option>
              <option value="Women">Women</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
              COLORS (OPTIONAL)
            </label>
            <input
              type="text"
              value={colorsInput}
              onChange={(e) => setColorsInput(e.target.value)}
              placeholder="Black, Ivory"
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-[#000000] text-[#EFEDE8] px-4 py-2.5 text-xs uppercase tracking-widest font-bold hover:bg-[#333333] disabled:opacity-50"
            >
              BUILD
            </button>
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={loading || !result || outfits.length === 0}
              className="px-3 py-2.5 border border-[#000000] text-[#000000] hover:bg-[#000000] hover:text-[#EFEDE8] disabled:opacity-40 transition-colors"
              title="Regenerate outfits"
              aria-label="Regenerate outfits"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </form>

        {validationError && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Content Area: Loading / Error / Empty / Outfits */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-4">
            {[...Array(4)].map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <div className="p-16 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
            <AlertCircle className="w-8 h-8 text-rose-700 mx-auto" />
            <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
              Unable to build outfits
            </h2>
            <p className="text-xs text-[#777777] max-w-md mx-auto">{error}</p>
            <button
              onClick={() => runBuilder({ budgetValue: customBudget, nextOffset: 0 })}
              className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>RETRY</span>
            </button>
          </div>
        ) : result?.status === 'no_match' || outfits.length === 0 ? (
          <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
            <h2 className="font-serif-editorial text-3xl font-light text-[#777777]">
              No matching outfits found
            </h2>
            <p className="text-xs text-[#777777] max-w-lg mx-auto">
              {result?.message ||
                'Try increasing your budget or adjusting your selected occasion, style, or gender filters.'}
            </p>
            <button
              onClick={() => {
                setOccasion('');
                setStyle('');
                setGender('all');
                setColorsInput('');
                setActiveTier('10000');
                setCustomBudget('10000');
                runBuilder({ budgetValue: 10000, nextOffset: 0 });
              }}
              className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold hover:bg-[#333333]"
            >
              TRY UNDER ₹10,000
            </button>
          </div>
        ) : (
          <div className="space-y-10 pt-2">
            <div className="flex flex-wrap justify-between items-center gap-3 text-[10px] uppercase tracking-[0.25em] text-[#777777]">
              <span>{result.message}</span>
              {result.has_more_variants && (
                <button
                  onClick={handleRegenerate}
                  className="text-[#000000] font-bold underline underline-offset-4 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>SHOW NEXT COMBINATIONS</span>
                </button>
              )}
            </div>

            {outfits.map((outfit, index) => (
              <div key={outfit.outfit_id} className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#D8D6D1] pb-6">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
                      LOOK 0{index + 1} • {outfit.utilization_pct}% BUDGET USED
                    </span>
                    <h3 className="font-serif-editorial text-3xl font-light text-[#000000]">
                      {outfit.look_name}
                    </h3>
                    <p className="text-xs text-[#333333] max-w-2xl leading-relaxed">
                      {outfit.explanation}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="bg-[#181818] text-[#EFEDE8] p-4 border border-[#333333] text-right">
                      <div className="text-[10px] text-[#A3A3A3] uppercase tracking-widest">
                        TOTAL PRICE
                      </div>
                      <div className="font-serif-editorial text-2xl font-bold">
                        ₹{Number(outfit.total).toLocaleString('en-IN')}{' '}
                        <span className="text-xs font-sans text-emerald-400 font-normal">
                          (₹{Number(outfit.remaining_budget).toLocaleString('en-IN')} LEFT)
                        </span>
                      </div>
                    </div>

                    {onSelectOutfit && (
                      <button
                        onClick={() => handleSaveLook(outfit)}
                        className="border border-[#000000] text-[#000000] px-5 py-4 text-xs uppercase tracking-widest font-bold hover:bg-[#000000] hover:text-[#EFEDE8] transition-colors inline-flex items-center gap-2"
                      >
                        <Bookmark className="w-4 h-4" />
                        <span>SAVE</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Real PostgreSQL Product Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {outfit.items.map((item) => (
                    <div key={item.id} className="bg-[#F7F7F5] border border-[#D8D6D1] p-4 space-y-3">
                      <div className="aspect-[3/4] bg-[#D8D6D1] overflow-hidden flex items-center justify-center relative">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-[10px] uppercase tracking-widest text-[#777777]">
                            No Image
                          </span>
                        )}
                        <span className="absolute top-2 left-2 bg-[#000000] text-[#EFEDE8] text-[9px] uppercase tracking-widest px-2 py-0.5">
                          {item.slot}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[9px] uppercase tracking-widest text-[#777777] block">
                          {item.category} • {item.brand}
                        </span>
                        <h4 className="text-xs font-bold text-[#000000] line-clamp-1">
                          {item.name}
                        </h4>
                        <div className="flex justify-between items-center pt-1">
                          <p className="text-xs text-[#000000] font-bold">
                            ₹{Number(item.price).toLocaleString('en-IN')}
                          </p>
                          <span className="text-[10px] text-[#777777]">
                            {item.allocation_share_pct}%
                          </span>
                        </div>
                        {item.stock_available !== null && item.stock_available !== undefined && (
                          <p className="text-[10px] text-emerald-700 font-medium">
                            {item.stock_available} in stock
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
