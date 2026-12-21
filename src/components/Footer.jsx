import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export default function Footer({ setActivePage }) {
  return (
    <footer className="bg-[#181818] text-[#EFEDE8] pt-20 pb-12 border-t border-[#333333]">
      <div className="max-w-7xl mx-auto px-6 space-y-16">
        {/* Large Brand Statement */}
        <div className="border-b border-[#333333] pb-16 flex flex-col md:flex-row justify-between items-start md:items-end gap-8">
          <div>
            <span className="text-[10px] uppercase tracking-[0.4em] text-[#777777] font-semibold block mb-4">
              THE STYLE CULTURE PHILOSOPHY
            </span>
            <h2 className="font-serif-editorial text-4xl sm:text-6xl md:text-7xl font-light tracking-wide text-[#EFEDE8]">
              STYLE SMARTER.<br />
              <span className="italic font-extralight text-[#777777]">SPEND BETTER.</span>
            </h2>
          </div>

          <button
            onClick={() => {
              setActivePage('ai-stylist');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 bg-[#EFEDE8] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#ffffff] transition-colors"
          >
            <span>LAUNCH AI STYLIST</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        {/* Links Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 text-xs tracking-widest uppercase">
          {/* Col 1 */}
          <div className="space-y-4">
            <span className="text-[10px] text-[#777777] tracking-[0.3em]">DIRECTORY</span>
            <ul className="space-y-2.5 text-[#EFEDE8]/80">
              <li>
                <button onClick={() => setActivePage('home')} className="hover:text-[#EFEDE8] hover:underline">
                  HOME
                </button>
              </li>
              <li>
                <button onClick={() => setActivePage('ai-stylist')} className="hover:text-[#EFEDE8] hover:underline">
                  AI STYLIST
                </button>
              </li>
              <li>
                <button onClick={() => setActivePage('catalog')} className="hover:text-[#EFEDE8] hover:underline">
                  COLLECTION
                </button>
              </li>
              <li>
                <button onClick={() => setActivePage('explore')} className="hover:text-[#EFEDE8] hover:underline">
                  EXPLORE LOOKS
                </button>
              </li>
            </ul>
          </div>

          {/* Col 2 */}
          <div className="space-y-4">
            <span className="text-[10px] text-[#777777] tracking-[0.3em]">STARTUP</span>
            <ul className="space-y-2.5 text-[#EFEDE8]/80">
              <li>
                <button onClick={() => setActivePage('about')} className="hover:text-[#EFEDE8] hover:underline">
                  ABOUT US
                </button>
              </li>
              <li>
                <button onClick={() => setActivePage('about')} className="hover:text-[#EFEDE8] hover:underline">
                  CAPSTONE PROJECT
                </button>
              </li>
              <li>
                <button onClick={() => setActivePage('about')} className="hover:text-[#EFEDE8] hover:underline">
                  BUSINESS MODEL
                </button>
              </li>
              <li>
                <button onClick={() => setActivePage('about')} className="hover:text-[#EFEDE8] hover:underline">
                  THE TEAM
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3 */}
          <div className="space-y-4">
            <span className="text-[10px] text-[#777777] tracking-[0.3em]">SOCIAL MEDIA</span>
            <ul className="space-y-2.5 text-[#EFEDE8]/80">
              <li>
                <a href="#instagram" className="flex items-center gap-1 hover:text-[#EFEDE8]">
                  <span>INSTAGRAM</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a href="#linkedin" className="flex items-center gap-1 hover:text-[#EFEDE8]">
                  <span>LINKEDIN</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a href="#youtube" className="flex items-center gap-1 hover:text-[#EFEDE8]">
                  <span>YOUTUBE</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4 */}
          <div className="space-y-4">
            <span className="text-[10px] text-[#777777] tracking-[0.3em]">CAPSTONE METADATA</span>
            <p className="text-[11px] text-[#777777] lowercase tracking-normal font-sans leading-relaxed">
              STYLE CULTURE is an AI personal styling prototype designed for MBA/Engineering Capstone presentation.
            </p>
            <div className="text-[10px] text-[#EFEDE8] font-mono">
              STATUS: MVP ACTIVE
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-12 border-t border-[#333333] flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] uppercase tracking-widest text-[#777777]">
          <span>© 2026 STYLE CULTURE. ALL RIGHTS RESERVED.</span>
          <span>WE DON'T JUST TELL YOU WHAT LOOKS GOOD — WE TELL YOU WHAT LOOKS GOOD ON YOU WITHIN YOUR BUDGET.</span>
          <span>INDIA</span>
        </div>
      </div>
    </footer>
  );
}
