import React from 'react';
import { Target, Sparkles, DollarSign, ShieldCheck, ArrowRight } from 'lucide-react';

export default function AboutUs({ setActivePage }) {
  const goals = [
    "Make personal styling affordable for everyone in India.",
    "Help users discover outfits specifically suited to their body shape and skin tone.",
    "Reduce the daily stress and choice fatigue of deciding what to wear.",
    "Encourage smarter, conscious fashion spending within defined budget targets.",
    "Build a scalable, accessible AI-powered fashion ecosystem."
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-7xl mx-auto space-y-20">
        {/* Main Brand Hero Statement */}
        <div className="text-center max-w-4xl mx-auto space-y-6">
          <span className="text-[10px] uppercase tracking-[0.4em] text-[#777777] font-semibold">
            ABOUT STYLE CULTURE
          </span>
          <h1 className="font-serif-editorial text-5xl sm:text-7xl md:text-8xl font-light leading-[0.95] text-[#000000]">
            FASHION SHOULD FEEL PERSONAL.<br />
            <span className="italic font-extralight text-[#777777]">NOT EXPENSIVE.</span>
          </h1>
          <p className="text-xs sm:text-sm uppercase tracking-[0.2em] text-[#333333] max-w-2xl mx-auto font-sans leading-relaxed pt-4">
            STYLE CULTURE was created to make personalized styling accessible to everyone. Instead of asking people to blindly follow trends, we help them discover what works for them — and what works within their budget.
          </p>
        </div>

        {/* Vision & Mission Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-[#181818] text-[#EFEDE8] p-10 border border-[#333333] space-y-4">
            <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">OUR VISION</span>
            <h2 className="font-serif-editorial text-3xl font-light">
              To make personalized fashion accessible and affordable for everyone.
            </h2>
            <p className="text-xs text-[#777777] leading-relaxed font-sans">
              We envision a future where high-end personal styling is no longer restricted to luxury boutique clients. Every individual can access an AI stylist tailored to their exact physique and wallet limit.
            </p>
          </div>

          <div className="bg-[#EFEDE8] text-[#000000] p-10 border border-[#D8D6D1] space-y-4">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">OUR MISSION</span>
            <h2 className="font-serif-editorial text-3xl font-light">
              To help people confidently choose what to wear by combining AI personalization with budget-first fashion.
            </h2>
            <p className="text-xs text-[#333333] leading-relaxed font-sans">
              By combining computer vision, generative AI and smart budget optimization, we provide complete head-to-toe recommendations that empower users to look elevated every day.
            </p>
          </div>
        </div>

        {/* 5 Startup Goals List */}
        <div className="bg-[#F7F7F5] border border-[#D8D6D1] p-10 space-y-8">
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center gap-2">
              <Target className="w-4 h-4 text-[#000000]" />
              <span>CAPSTONE OBJECTIVES</span>
            </span>
            <h2 className="font-serif-editorial text-4xl font-light text-[#000000]">Our Strategic Goals</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
            {goals.map((g, i) => (
              <div key={i} className="bg-[#EFEDE8]/50 p-6 border border-[#D8D6D1] space-y-3">
                <span className="font-serif-editorial text-3xl font-light text-[#777777]">0{i + 1}</span>
                <p className="text-xs text-[#181818] leading-relaxed font-sans">{g}</p>
              </div>
            ))}
          </div>
        </div>


        {/* Bottom CTA */}
        <div className="bg-[#181818] text-[#EFEDE8] p-12 text-center space-y-6 border border-[#333333]">
          <h2 className="font-serif-editorial text-4xl font-light">Ready to experience AI-powered styling?</h2>
          <p className="text-xs text-[#777777] uppercase tracking-widest max-w-lg mx-auto">
            Try our interactive prototype demo now and build your first look within your exact budget target.
          </p>
          <button
            onClick={() => setActivePage('ai-stylist')}
            className="bg-[#EFEDE8] text-[#000000] px-10 py-5 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#ffffff] transition-colors inline-flex items-center gap-3"
          >
            <span>LAUNCH AI STYLIST</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
