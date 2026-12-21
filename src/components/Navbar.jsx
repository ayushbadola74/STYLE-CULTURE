import React, { useState } from 'react';
import { Menu, Search, Heart, ShoppingBag, User, Sparkles } from 'lucide-react';
import FullscreenMenu from './FullscreenMenu';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function Navbar({ activePage, setActivePage, favoritesCount = 0, onOpenAuth }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { isAuthenticated, authUser, profile } = useAuth();
  const { cart, setCartOpen } = useCart();
  const isDarkHero = activePage === 'home';

  const accountLabel = isAuthenticated
    ? (profile?.name || authUser?.user_metadata?.full_name || authUser?.email?.split('@')[0] || 'ACCOUNT')
        .split(' ')[0]
        .toUpperCase()
    : 'SIGN IN';

  const textColor = isDarkHero ? 'text-[#EFEDE8]' : 'text-[#000000]';
  const subtextColor = isDarkHero ? 'text-[#EFEDE8]/70' : 'text-[#777777]';
  const navColor = isDarkHero ? 'text-[#EFEDE8]' : 'text-[#333333]';
  const borderColor = isDarkHero ? 'border-[#EFEDE8]/20' : 'border-[#D8D6D1]';
  const activeBorder = isDarkHero ? 'border-[#EFEDE8]' : 'border-[#000000]';

  return (
    <>
      <header className="absolute top-0 left-0 w-full z-40 bg-transparent transition-all">
        {/* ROW 1 — CENTERED BRAND */}
        <div className="py-5 text-center flex flex-col items-center justify-center">
          <button onClick={() => setActivePage('home')} className="group flex flex-col items-center">
            <span className={`font-serif-editorial text-3xl md:text-4xl tracking-[0.25em] font-bold ${textColor} group-hover:opacity-80 transition-opacity`}>
              STYLE CULTURE
            </span>
            <span className={`block text-[10px] uppercase tracking-[0.4em] ${subtextColor} mt-1 font-sans font-semibold`}>
              AI FASHION TECH
            </span>
          </button>
        </div>

        {/* ROW 2 — NAVIGATION */}
        <div className={`border-t ${borderColor}`}>
          <div className="max-w-[1400px] mx-auto px-4 md:px-8 h-12 flex items-center justify-between">
            {/* Left side: Menu & Nav Links */}
            <div className="flex items-center gap-8 lg:gap-12">
              <button
                onClick={() => setIsMenuOpen(true)}
                className={`p-1 -ml-3 md:-ml-4 ${textColor} hover:opacity-70 transition-opacity flex items-center gap-2`}
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-4 h-4 stroke-[1.5]" />
                <span className="text-xs uppercase tracking-[0.2em] font-bold">MENU</span>
              </button>

              <nav className={`hidden md:flex items-center gap-8 lg:gap-10 text-xs uppercase tracking-[0.2em] font-medium ${navColor}`}>
                <button 
                  onClick={() => setActivePage('home')} 
                  className={`hover:opacity-100 transition-colors ${activePage === 'home' ? `border-b-2 ${activeBorder} pb-0.5 text-[#EFEDE8] font-bold` : 'opacity-80'}`}
                >
                  HOME
                </button>
                <button 
                  onClick={() => setActivePage('ai-stylist')} 
                  className={`flex items-center gap-1.5 hover:opacity-100 transition-colors ${activePage === 'ai-stylist' ? `border-b-2 ${activeBorder} pb-0.5 font-bold ${textColor}` : 'opacity-80'}`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>AI STYLIST</span>
                </button>
                <button 
                  onClick={() => setActivePage('catalog')} 
                  className={`hover:opacity-100 transition-colors ${activePage === 'catalog' ? `border-b-2 ${activeBorder} pb-0.5 font-bold ${textColor}` : 'opacity-80'}`}
                >
                  COLLECTION
                </button>
                <button 
                  onClick={() => setActivePage('budget-collection')} 
                  className={`hover:opacity-100 transition-colors ${activePage === 'budget-collection' ? `border-b-2 ${activeBorder} pb-0.5 font-bold ${textColor}` : 'opacity-80'}`}
                >
                  BUDGET LOOKS
                </button>
                {isAuthenticated && profile?.role === 'admin' && (
                  <button
                    onClick={() => setActivePage('admin')}
                    className={`hover:opacity-100 transition-colors ${activePage === 'admin' ? `border-b-2 ${activeBorder} pb-0.5 font-bold ${textColor}` : 'opacity-80'}`}
                  >
                    ADMIN
                  </button>
                )}
              </nav>
            </div>

            {/* Right side: Actions */}
            <div className={`flex items-center gap-7 lg:gap-8 text-xs uppercase tracking-widest font-medium ${textColor}`}>
              <button 
                onClick={() => setActivePage('catalog')}
                className="p-1 hover:opacity-70 transition-opacity flex items-center gap-1.5" 
                title="Search Catalog"
              >
                <Search className="w-4 h-4 stroke-[1.5]" />
                <span className="hidden sm:inline text-[11px] font-bold">SEARCH</span>
              </button>
              
              <button 
                onClick={() => setActivePage('dashboard')}
                className="p-1 hover:opacity-70 transition-opacity flex items-center gap-1.5 relative"
                title="Wishlist"
              >
                <Heart className="w-4 h-4 stroke-[1.5]" />
                {favoritesCount > 0 && (
                  <span className={`absolute -top-1.5 -right-1.5 ${isDarkHero ? 'bg-[#EFEDE8] text-[#000000]' : 'bg-[#000000] text-[#EFEDE8]'} text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold`}>
                    {favoritesCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => setCartOpen(true)}
                className="p-1 hover:opacity-70 transition-opacity flex items-center gap-1.5 relative"
                title="Shopping Bag"
                aria-label="Open Shopping Bag"
              >
                <ShoppingBag className="w-4 h-4 stroke-[1.5]" />
                {(cart?.item_count || 0) > 0 && (
                  <span className={`absolute -top-1.5 -right-1.5 ${isDarkHero ? 'bg-[#EFEDE8] text-[#000000]' : 'bg-[#000000] text-[#EFEDE8]'} text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold`}>
                    {cart.item_count}
                  </span>
                )}
              </button>

              <button 
                onClick={() => (isAuthenticated ? setActivePage('dashboard') : onOpenAuth ? onOpenAuth('login') : setActivePage('dashboard'))}
                className={`flex items-center gap-1.5 ${textColor} font-bold hover:opacity-70 transition-opacity text-[11px]`}
              >
                <User className="w-4 h-4" />
                <span className="hidden sm:inline">{accountLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Fullscreen Drawer */}
      <FullscreenMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onNavigate={(page, param) => setActivePage(page, param)}
      />
    </>
  );
}
