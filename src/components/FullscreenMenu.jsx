import React from 'react';
import { X, ArrowRight } from 'lucide-react';

export default function FullscreenMenu({ isOpen, onClose, onNavigate }) {
  if (!isOpen) return null;

  const handleLinkClick = (page, param = null) => {
    onNavigate(page, param);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex bg-[#F7F7F5] animate-fade-in overflow-y-auto">
      <div className="w-full max-w-7xl mx-auto px-6 py-8 flex flex-col justify-between min-h-screen">
        {/* Top bar */}
        <div className="flex justify-between items-center pb-8 border-b border-[#D8D6D1]">
          <span className="text-xs uppercase tracking-[0.25em] text-[#777777] font-medium">NAVIGATION</span>
          <button
            onClick={onClose}
            className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] font-medium hover:opacity-70 transition-opacity"
          >
            <span>× CLOSE</span>
          </button>
        </div>

        {/* Menu content */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 my-12">
          {/* Main Links */}
          <div className="md:col-span-6 space-y-4">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777]">MAIN DIRECTORY</span>
            <div className="space-y-3 pt-2">
              {[
                { name: "WOMEN", page: "catalog", filter: "Women" },
                { name: "MEN", page: "catalog", filter: "Men" },
                { name: "AI STYLIST", page: "ai-stylist" },
                { name: "EXPLORE LOOKS", page: "explore" },
                { name: "COLLECTIONS", page: "catalog" },
                { name: "BUDGET LOOKS", page: "budget-collection" },
                { name: "MY DASHBOARD", page: "dashboard" },
                { name: "ABOUT STYLE CULTURE", page: "about" },
              ].map((item, idx) => (
                <div key={idx} className="group flex items-center justify-between border-b border-[#D8D6D1]/40 pb-3">
                  <button
                    onClick={() => handleLinkClick(item.page, item.filter)}
                    className="font-serif-editorial text-3xl md:text-5xl font-light hover:italic transition-all text-left"
                  >
                    {item.name}
                  </button>
                  <ArrowRight className="w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity text-[#181818]" />
                </div>
              ))}
            </div>
          </div>

          {/* Secondary Categories & Occasions */}
          <div className="md:col-span-3 space-y-4">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777]">CATEGORIES</span>
            <ul className="space-y-2.5 text-xs tracking-wider uppercase text-[#333333] pt-2">
              {["OUTERWEAR", "SHIRTS", "T-SHIRTS", "TROUSERS", "JEANS", "SWEATERS", "SHOES", "ACCESSORIES"].map((cat, i) => (
                <li key={i}>
                  <button 
                    onClick={() => handleLinkClick("catalog", cat)}
                    className="hover:text-[#000000] hover:underline underline-offset-4"
                  >
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-4">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777]">OCCASIONS</span>
            <ul className="space-y-2.5 text-xs tracking-wider uppercase text-[#333333] pt-2">
              {["COLLEGE", "CASUAL", "OFFICE", "PARTY", "WEDDING", "DINNER", "TRAVEL"].map((occ, i) => (
                <li key={i}>
                  <button 
                    onClick={() => handleLinkClick("explore", occ)}
                    className="hover:text-[#000000] hover:underline underline-offset-4"
                  >
                    {occ}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="pt-8 border-t border-[#D8D6D1] flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <button
            onClick={() => handleLinkClick("ai-stylist")}
            className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.25em] font-medium hover:bg-[#333333] transition-colors"
          >
            FIND YOUR STYLE →
          </button>
          <div className="flex gap-8 text-[11px] uppercase tracking-widest text-[#777777]">
            <span>CONTACT@STYLECULTURE.IN</span>
            <span>CAPSTONE 2026</span>
            <span>INDIA</span>
          </div>
        </div>
      </div>
    </div>
  );
}
