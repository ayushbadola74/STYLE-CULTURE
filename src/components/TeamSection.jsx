import React from 'react';

export default function TeamSection() {
  const teamMembers = [
    {
      name: "Ayush Badola",
      role: "CHIEF EXECUTIVE OFFICER (CEO)",
      bio: "Leads vision, strategy, investor fundraising & overall fashion-tech platform growth.",
      image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "Riya Verma",
      role: "CHIEF OPERATING OFFICER (COO)",
      bio: "Oversees daily operations, retail brand partnerships & vendor coordination.",
      image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "Ashish Sharma",
      role: "CHIEF TECHNOLOGY OFFICER (CTO)",
      bio: "Architects the AI recommendation engine, FastAPI backend & computer vision models.",
      image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "Sneha Kapoor",
      role: "CHIEF MARKETING OFFICER (CMO)",
      bio: "Drives brand positioning, fashion influencer campaigns & Gen-Z customer acquisition.",
      image: "https://images.unsplash.com/photo-1517841905240-472988babdf9?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "Vikramaditya Roy",
      role: "CHIEF FINANCIAL OFFICER (CFO)",
      bio: "Manages unit economics, budget optimization algorithms & financial planning.",
      image: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?q=80&w=800&auto=format&fit=crop"
    },
    {
      name: "Ananya Mehta",
      role: "CHIEF HUMAN RESOURCES (CHO)",
      bio: "Builds company culture, talent acquisition & fashion industry advisor relations.",
      image: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=800&auto=format&fit=crop"
    }
  ];

  return (
    <section className="py-20 border-t border-[#D8D6D1] bg-[#F7F7F5]">
      <div className="max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
            LEADERSHIP & FOUNDERS
          </span>
          <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
            The Team Behind STYLE CULTURE
          </h2>
          <p className="text-xs uppercase tracking-widest text-[#777777]">
            Combining fashion curation, software engineering & financial strategy.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {teamMembers.map((member, index) => (
            <div key={index} className="group border border-[#D8D6D1] bg-[#EFEDE8]/40 p-5 transition-all hover:border-[#000000]">
              <div className="aspect-[3/4] overflow-hidden mb-5 bg-[#D8D6D1]">
                <img
                  src={member.image}
                  alt={member.name}
                  className="w-full h-full object-cover grayscale contrast-125 group-hover:scale-105 transition-transform duration-700"
                />
              </div>
              <h3 className="font-serif-editorial text-2xl font-normal text-[#000000]">
                {member.name}
              </h3>
              <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#777777] my-2">
                {member.role}
              </p>
              <p className="text-xs text-[#333333] leading-relaxed">
                {member.bio}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
