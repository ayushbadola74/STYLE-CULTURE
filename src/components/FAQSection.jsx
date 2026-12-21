import React, { useState } from 'react';
import { Plus, Minus, HelpCircle } from 'lucide-react';

export default function FAQSection() {
  const [openIdx, setOpenIdx] = useState(0);

  const faqs = [
    {
      q: "How does STYLE CULTURE work?",
      a: "STYLE CULTURE takes your full-body photo, height, body shape, skin tone, clothing size, occasion, and maximum budget target. Our Gemini AI analyzes color harmonies and body proportions, while our backend recommendation engine selects real products staying strictly within your budget."
    },
    {
      q: "How does the AI analyze my style?",
      a: "Our computer vision & Gemini LLM pipeline analyzes undertones, contrast ratios, and structural framing. It maps your appearance to ideal clothing cuts, necklines, and color combinations suitable for your selected occasion."
    },
    {
      q: "Why do I need to upload a photo?",
      a: "Uploading a clear full-body photo allows our AI to detect skin tone undertones and shoulder-to-waist ratios, ensuring recommended items complement your real physique rather than generic standard charts."
    },
    {
      q: "How does the budget recommendation work?",
      a: "Our backend Budget Optimizer computes dynamic price allocations across tops, bottoms, footwear, and accessories. It queries our product database to generate a complete outfit whose combined price sum is strictly less than or equal to your maximum budget."
    },
    {
      q: "Can I change my budget?",
      a: "Yes! You can adjust your budget anytime using our interactive slider or presets (e.g. ₹1,500 to ₹15,000+). The system will instantly recalculate and re-curate a fresh complete look under the new budget limit."
    },
    {
      q: "Can I choose a specific occasion?",
      a: "Absolutely. Choose from College, Date, Office, Party, Wedding, Travel, Dinner, Interview, Everyday, or Festival to ensure recommended style formality matches your destination."
    },
    {
      q: "Does STYLE CULTURE sell the clothes directly?",
      a: "STYLE CULTURE operates on an affiliate & marketplace partner model. When you click 'Shop Look', we direct you to partner brand stores (Zara, H&M, Ajio, Myntra, etc.) where you can purchase directly."
    },
    {
      q: "Can I save my favorite outfits?",
      a: "Yes. Every generated look can be saved to your personalized Dashboard ('My Style Culture') under Saved Looks or added to your Favorites for quick access during shopping."
    }
  ];

  return (
    <section className="py-20 border-t border-[#D8D6D1] bg-[#F7F7F5]">
      <div className="max-w-4xl mx-auto px-6">
        <div className="text-center space-y-3 mb-16">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center justify-center gap-2">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>KNOWLEDGE BASE</span>
          </span>
          <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="border border-[#D8D6D1] bg-[#EFEDE8]/40 transition-all"
              >
                <button
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  className="w-full p-6 text-left flex justify-between items-center gap-4 hover:bg-[#EFEDE8]"
                >
                  <span className="font-serif-editorial text-xl md:text-2xl text-[#000000] font-normal">
                    {faq.q}
                  </span>
                  <div className="p-1 border border-[#000000]">
                    {isOpen ? <Minus className="w-4 h-4 text-[#000000]" /> : <Plus className="w-4 h-4 text-[#000000]" />}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-6 pb-6 text-xs text-[#333333] leading-relaxed font-sans border-t border-[#D8D6D1]/50 pt-4">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
