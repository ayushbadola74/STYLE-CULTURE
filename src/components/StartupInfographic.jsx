import React from 'react';
import { PieChart, Cpu, Megaphone, Users, Layout, Handshake, ShieldCheck } from 'lucide-react';

export default function StartupInfographic() {
  const budgetAllocations = [
    {
      title: "Technology & AI",
      amount: "₹8 Lakh",
      percentage: "32%",
      icon: Cpu,
      desc: "AI styling engine, FastAPI recommendation server, Cloudinary image pipeline & infrastructure."
    },
    {
      title: "Marketing & Growth",
      amount: "₹5 Lakh",
      percentage: "20%",
      icon: Megaphone,
      desc: "Social media campaigns, fashion influencer collaborations, performance ads & brand awareness."
    },
    {
      title: "Team & Operations",
      amount: "₹5 Lakh",
      percentage: "20%",
      icon: Users,
      desc: "Core leadership stipends, customer success, fashion stylist curation & operational logistics."
    },
    {
      title: "Product & UI/UX",
      amount: "₹3 Lakh",
      percentage: "12%",
      icon: Layout,
      desc: "Editorial design system, interactive styling workflow, responsive web application."
    },
    {
      title: "Brand Partnerships",
      amount: "₹2 Lakh",
      percentage: "8%",
      icon: Handshake,
      desc: "Direct affiliate integration with major Indian apparel retailers & e-commerce partners."
    },
    {
      title: "Legal & Contingency",
      amount: "₹2 Lakh",
      percentage: "8%",
      icon: ShieldCheck,
      desc: "Startup registration, IP protection, software licenses & emergency buffer."
    }
  ];

  return (
    <section className="py-20 border-t border-[#D8D6D1] bg-[#EFEDE8]/30">
      <div className="max-w-7xl mx-auto px-6">
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center justify-center gap-2">
            <PieChart className="w-3.5 h-3.5" />
            <span>CAPSTONE STARTUP ALLOCATION</span>
          </span>
          <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
            Building the Future of Personalized Fashion
          </h2>
          <p className="text-xs uppercase tracking-widest text-[#777777]">
            Planned Seed Capital Investment: <span className="font-bold text-[#000000]">₹25 LAKH</span>
          </p>
        </div>

        {/* Infographic Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {budgetAllocations.map((item, index) => {
            const IconComponent = item.icon;
            return (
              <div
                key={index}
                className="bg-[#F7F7F5] p-8 border border-[#D8D6D1] flex flex-col justify-between hover:border-[#000000] transition-all group"
              >
                <div>
                  <div className="flex justify-between items-start mb-6">
                    <div className="p-3 bg-[#181818] text-[#EFEDE8] group-hover:bg-[#000000] transition-colors">
                      <IconComponent className="w-5 h-5 stroke-[1.5]" />
                    </div>
                    <span className="font-serif-editorial text-2xl font-light text-[#777777]">
                      {item.percentage}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold uppercase tracking-wider text-[#000000] mb-2">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#777777] leading-relaxed mb-6 font-sans">
                    {item.desc}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#D8D6D1] flex justify-between items-center">
                  <span className="text-[10px] uppercase tracking-widest text-[#777777]">ALLOCATED</span>
                  <span className="text-sm font-bold text-[#000000] font-serif-editorial">
                    {item.amount}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Total Summary Footer */}
        <div className="mt-12 p-8 bg-[#181818] text-[#EFEDE8] flex flex-col md:flex-row justify-between items-center gap-6 border border-[#333333]">
          <div>
            <h4 className="text-xs uppercase tracking-[0.2em] font-semibold text-[#EFEDE8]">
              TOTAL STARTUP PROJECT CAPITAL
            </h4>
            <p className="text-xs text-[#777777] mt-1">
              Structured to launch MVP across Tier 1 & Tier 2 Indian fashion tech markets.
            </p>
          </div>
          <div className="font-serif-editorial text-4xl md:text-5xl font-light tracking-wide text-[#EFEDE8]">
            ₹25,00,000
          </div>
        </div>
      </div>
    </section>
  );
}
