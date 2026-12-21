import React, { useState } from 'react';
import { DollarSign, Sparkles, ArrowRight, Check } from 'lucide-react';
import { initialProducts } from '../data/productsData';

export default function BudgetCollection({ onSelectOutfit }) {
  const [activeTier, setActiveTier] = useState("5000");

  const tiers = [
    { id: "2000", label: "UNDER ₹2,000", max: 2000 },
    { id: "3000", label: "UNDER ₹3,000", max: 3000 },
    { id: "5000", label: "UNDER ₹5,000", max: 5000 },
    { id: "10000", label: "UNDER ₹10,000", max: 10000 },
    { id: "premium", label: "PREMIUM LOOKS", max: 25000 }
  ];

  // Helper to generate curated outfit combos for tier
  const getOutfitsForTier = (maxBudget) => {
    const tops = initialProducts.filter(p => ["Shirts", "T-shirts", "Polo Shirts"].includes(p.category));
    const bottoms = initialProducts.filter(p => ["Jeans", "Trousers"].includes(p.category));
    const shoes = initialProducts.filter(p => ["Sneakers", "Formal Shoes"].includes(p.category));
    const accs = initialProducts.filter(p => ["Watches", "Belts", "Accessories", "Bags"].includes(p.category));

    const combos = [];
    let count = 0;

    for (const top of tops) {
      for (const bottom of bottoms) {
        for (const shoe of shoes) {
          const total = top.price + bottom.price + shoe.price;
          if (total <= maxBudget && count < 4) {
            const rem = maxBudget - total;
            const validAcc = accs.find(a => a.price <= rem);
            const items = [top, bottom, shoe];
            if (validAcc) items.push(validAcc);

            const finalPrice = items.reduce((a, b) => a + b.price, 0);
            combos.push({
              title: `${top.style} Complete Look`,
              items,
              total: finalPrice,
              budget: maxBudget,
              savings: maxBudget - finalPrice
            });
            count++;
          }
        }
      }
    }
    return combos;
  };

  const currentTierObj = tiers.find(t => t.id === activeTier) || tiers[2];
  const outfits = getOutfitsForTier(currentTierObj.max);

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-12 px-6">
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center justify-center gap-2">
            <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
            <span>CURATED OUTFIT COMBINATIONS</span>
          </span>
          <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
            STYLE BY BUDGET
          </h1>
          <p className="text-xs uppercase tracking-widest text-[#777777]">
            Complete head-to-toe coordinated outfits grouped by total cost tier.
          </p>
        </div>

        {/* Tier Buttons Bar */}
        <div className="flex flex-wrap justify-center gap-3">
          {tiers.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTier(t.id)}
              className={`px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold border transition-all ${
                activeTier === t.id
                  ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                  : 'bg-[#EFEDE8] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Outfits List */}
        <div className="space-y-12 pt-6">
          {outfits.map((outfit, index) => (
            <div key={index} className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#D8D6D1] pb-6">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
                    LOOK 0{index + 1}
                  </span>
                  <h3 className="font-serif-editorial text-3xl font-light text-[#000000]">
                    {outfit.title}
                  </h3>
                </div>

                <div className="bg-[#181818] text-[#EFEDE8] p-4 border border-[#333333] text-right">
                  <div className="text-xs text-[#777777] uppercase tracking-widest">TOTAL PRICE</div>
                  <div className="font-serif-editorial text-2xl font-bold">
                    ₹{outfit.total.toLocaleString('en-IN')}{' '}
                    <span className="text-xs font-sans text-emerald-400 font-normal">
                      (SAVE ₹{outfit.savings.toLocaleString('en-IN')})
                    </span>
                  </div>
                </div>
              </div>

              {/* Items Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {outfit.items.map((item, i) => (
                  <div key={i} className="bg-[#F7F7F5] border border-[#D8D6D1] p-4 space-y-3">
                    <div className="aspect-[3/4] bg-[#D8D6D1] overflow-hidden">
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <span className="text-[9px] uppercase tracking-widest text-[#777777]">{item.category}</span>
                      <h4 className="text-xs font-bold text-[#000000] line-clamp-1">{item.name}</h4>
                      <p className="text-xs text-[#000000] font-bold mt-1">₹{item.price.toLocaleString('en-IN')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
