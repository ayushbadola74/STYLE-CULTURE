import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export default function ExploreStyles({ onSelectStyle }) {
  const styleCategories = [
    {
      name: "STREETWEAR",
      desc: "Heavyweight drapes, relaxed silhouettes & oversized urban graphics.",
      img: "https://images.unsplash.com/photo-1509631179647-0177331693ae?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "MINIMAL",
      desc: "Clean architectural lines, monochrome palette & understated luxury.",
      img: "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "OLD MONEY",
      desc: "Textured knits, tailored pleats, suede loafers & refined elegance.",
      img: "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "SMART CASUAL",
      desc: "Linen shirts, structured chinos & minimal calfskin leather sneakers.",
      img: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "FORMAL",
      desc: "Double-breasted blazers, crisp collars & polished dress footwear.",
      img: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "COLLEGE",
      desc: "Boxy tees, relaxed straight denim & everyday comfort trainers.",
      img: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "PARTY & EVENING",
      desc: "Statement jackets, silk blends & bold accessories.",
      img: "https://images.unsplash.com/photo-1564257631407-4deb1f99d992?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "WEDDING & FESTIVAL",
      desc: "Contemporary traditional fusion & rich neutral tones.",
      img: "https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?q=80&w=800&auto=format&fit=crop"
    }
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-12 px-6">
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
            EDITORIAL INSPIRATION
          </span>
          <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
            EXPLORE STYLES
          </h1>
          <p className="text-xs uppercase tracking-widest text-[#777777]">
            Select an aesthetic tile to generate AI outfits matching that look.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {styleCategories.map((st, i) => (
            <div
              key={i}
              onClick={() => onSelectStyle(st.name)}
              className="group cursor-pointer bg-[#EFEDE8]/50 border border-[#D8D6D1] overflow-hidden transition-all hover:border-[#000000]"
            >
              <div className="aspect-[3/4] overflow-hidden bg-[#D8D6D1] relative">
                <img
                  src={st.img}
                  alt={st.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#000000]/80 via-transparent to-transparent flex items-end p-6">
                  <div className="text-[#EFEDE8] space-y-1">
                    <h3 className="font-serif-editorial text-2xl font-light tracking-wide">{st.name}</h3>
                    <p className="text-[10px] text-[#EFEDE8]/70 leading-normal font-sans line-clamp-2">{st.desc}</p>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-[#F7F7F5] flex justify-between items-center text-xs uppercase tracking-widest font-bold text-[#000000]">
                <span>CURATE THIS LOOK</span>
                <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
