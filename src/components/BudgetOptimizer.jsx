import React, { useState } from 'react';
import { Sliders, Sparkles, ArrowRight, Check } from 'lucide-react';
import { initialProducts } from '../data/productsData';

export default function BudgetOptimizer({ onGenerateLook }) {
  const [budget, setBudget] = useState(5000);

  // Proportional breakdown calculations
  const topAllocation = Math.round(budget * 0.20);
  const bottomAllocation = Math.round(budget * 0.28);
  const footwearAllocation = Math.round(budget * 0.38);
  const accAllocation = budget - (topAllocation + bottomAllocation + footwearAllocation);

  const presets = [1500, 2500, 5000, 7500, 10000, 15000];

  const handleGenerate = () => {
    if (onGenerateLook) {
      onGenerateLook(budget);
    }
  };

  return (
    <div className="bg-[#181818] text-[#EFEDE8] p-8 md:p-12 border border-[#333333] relative overflow-hidden my-16">
      {/* Background Accent */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-[#EFEDE8]/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-4xl mx-auto space-y-8 relative z-10">
        <div className="text-center space-y-3">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
            SMART ALGORITHM
          </span>
          <h2 className="font-serif-editorial text-3xl md:text-5xl font-light tracking-wide">
            Build My Look Under <span className="underline underline-offset-8 decoration-1">₹{budget.toLocaleString('en-IN')}</span>
          </h2>
          <p className="text-xs text-[#777777] max-w-xl mx-auto tracking-wider uppercase">
            Our AI budget optimizer dynamically allocates every rupee across apparel categories to maximize quality and aesthetic harmony.
          </p>
        </div>

        {/* Budget Slider & Input */}
        <div className="bg-[#000000] p-6 border border-[#333333] space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
            <label className="text-xs uppercase tracking-widest text-[#777777] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#EFEDE8]" />
              <span>MAXIMUM BUDGET TARGET</span>
            </label>
            <div className="flex items-center gap-2 bg-[#181818] px-4 py-2 border border-[#333333]">
              <span className="text-sm font-bold">₹</span>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Math.max(500, Number(e.target.value)))}
                className="bg-transparent text-sm font-bold text-[#EFEDE8] focus:outline-none w-24"
                step="250"
              />
            </div>
          </div>

          <input
            type="range"
            min="1000"
            max="20000"
            step="500"
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="w-full h-1.5 bg-[#333333] accent-[#EFEDE8] cursor-pointer"
          />

          {/* Preset Buttons */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2">
            {presets.map((val) => (
              <button
                key={val}
                onClick={() => setBudget(val)}
                className={`py-2 text-[11px] uppercase tracking-wider font-semibold border transition-all ${
                  budget === val
                    ? 'bg-[#EFEDE8] text-[#000000] border-[#EFEDE8]'
                    : 'bg-transparent text-[#777777] border-[#333333] hover:text-[#EFEDE8] hover:border-[#777777]'
                }`}
              >
                ₹{val.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        </div>

        {/* Visual Budget Breakdown Bars */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-[#000000] p-4 border border-[#333333] space-y-2">
            <span className="text-[10px] uppercase tracking-widest text-[#777777]">TOP / SHIRT (20%)</span>
            <div className="text-xl font-bold font-serif-editorial">₹{topAllocation.toLocaleString('en-IN')}</div>
            <div className="w-full h-1 bg-[#333333]">
              <div className="h-full bg-emerald-400" style={{ width: '20%' }} />
            </div>
          </div>

          <div className="bg-[#000000] p-4 border border-[#333333] space-y-2">
            <span className="text-[10px] uppercase tracking-widest text-[#777777]">BOTTOM / DENIM (28%)</span>
            <div className="text-xl font-bold font-serif-editorial">₹{bottomAllocation.toLocaleString('en-IN')}</div>
            <div className="w-full h-1 bg-[#333333]">
              <div className="h-full bg-amber-400" style={{ width: '28%' }} />
            </div>
          </div>

          <div className="bg-[#000000] p-4 border border-[#333333] space-y-2">
            <span className="text-[10px] uppercase tracking-widest text-[#777777]">FOOTWEAR (38%)</span>
            <div className="text-xl font-bold font-serif-editorial">₹{footwearAllocation.toLocaleString('en-IN')}</div>
            <div className="w-full h-1 bg-[#333333]">
              <div className="h-full bg-sky-400" style={{ width: '38%' }} />
            </div>
          </div>

          <div className="bg-[#000000] p-4 border border-[#333333] space-y-2">
            <span className="text-[10px] uppercase tracking-widest text-[#777777]">ACC / BELT (14%)</span>
            <div className="text-xl font-bold font-serif-editorial">₹{accAllocation.toLocaleString('en-IN')}</div>
            <div className="w-full h-1 bg-[#333333]">
              <div className="h-full bg-rose-400" style={{ width: '14%' }} />
            </div>
          </div>
        </div>

        {/* Generate Button */}
        <div className="text-center pt-4">
          <button
            onClick={handleGenerate}
            className="inline-flex items-center gap-3 bg-[#EFEDE8] text-[#000000] px-10 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#ffffff] transition-all transform hover:-translate-y-0.5"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>GENERATE OUTFIT UNDER ₹{budget.toLocaleString('en-IN')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
