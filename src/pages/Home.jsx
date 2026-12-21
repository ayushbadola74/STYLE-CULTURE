import React from 'react';
import { ArrowRight, ArrowUpRight, RefreshCw } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import BudgetOptimizer from '../components/BudgetOptimizer';
import FAQSection from '../components/FAQSection';

export default function Home({
  setActivePage,
  storefront = null,
  products = [],
  totalProducts = 0,
  productsLoading = false,
  productsError = null,
  onRetryProducts,
  onSelectProduct,
  onSelectCollection,
  onFavoriteProduct,
  favoriteIds = [],
}) {
  const sections = Array.isArray(storefront?.sections) ? storefront.sections : [];
  const activeProductCount =
    storefront?.total_active_products !== undefined
      ? storefront.total_active_products
      : totalProducts || products.length;

  const handleCta = (section) => {
    const target = (section?.cta_target || '').trim();
    if (section?.collection?.slug && onSelectCollection) {
      onSelectCollection(section.collection.slug);
      return;
    }
    if (target.startsWith('collection:') && onSelectCollection) {
      onSelectCollection(target.slice('collection:'.length));
      return;
    }
    if (['explore', 'catalog', 'ai-stylist', 'budget-collection', 'about'].includes(target)) {
      setActivePage(target);
      return;
    }
    if (section?.section_type === 'featured_collections') {
      setActivePage('explore');
      return;
    }
    setActivePage('catalog');
  };

  return (
    <div className="space-y-0">
      {/* 1. HERO SECTION */}
      <section className="relative min-h-[90vh] flex items-center justify-center bg-[#181818] text-[#EFEDE8] overflow-hidden">
        {/* Editorial Background Image */}
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=1920&auto=format&fit=crop"
            alt="Editorial Fashion Hero"
            className="w-full h-full object-cover opacity-35 filter contrast-125"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-transparent to-[#181818]/60" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center space-y-8 pt-36 pb-24">
          <div className="space-y-4">
            <h1 className="font-serif-editorial text-5xl sm:text-7xl md:text-8xl font-light tracking-tight leading-[0.95] text-[#EFEDE8]">
              STYLE THAT FITS YOU.<br />
              <span className="italic font-extralight text-[#EFEDE8]/80">AND YOUR BUDGET.</span>
            </h1>
            <p className="text-xs sm:text-sm uppercase tracking-[0.2em] text-[#EFEDE8]/70 max-w-2xl mx-auto font-sans pt-4 leading-relaxed">
              Get complete outfit recommendations tailored to your photo, body shape, occasion & exact budget limit.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-5 pt-4">
            <button
              onClick={() => setActivePage('ai-stylist')}
              className="w-full sm:w-auto bg-[#EFEDE8] text-[#000000] px-10 py-5 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#ffffff] transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-3"
            >
              <span>DISCOVER YOUR STYLE</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActivePage('catalog')}
              className="w-full sm:w-auto border border-[#EFEDE8]/40 text-[#EFEDE8] px-10 py-5 text-xs uppercase tracking-[0.25em] font-medium hover:bg-[#EFEDE8]/10 transition-colors"
            >
              EXPLORE LOOKS →
            </button>
          </div>
        </div>
      </section>

      {/* 2. PROBLEM & SOLUTION SECTION */}
      <section className="py-24 bg-[#F7F7F5] border-b border-[#D8D6D1]">
        <div className="max-w-7xl mx-auto px-6 space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
              THE FASHION DILEMMA
            </span>
            <h2 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
              Looking Good Shouldn't Break Your Budget.
            </h2>
            <p className="text-xs uppercase tracking-widest text-[#777777] leading-relaxed">
              Choosing an outfit shouldn't mean guessing what works, following every trend, or spending more than you planned.
            </p>
          </div>

          {/* Problem Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                title: "Color & Fit Confusion",
                desc: "Unsure which clothes suit your specific body shape or skin tone tone undertones."
              },
              {
                title: "Occasion Mismatch",
                desc: "Finding coordinated outfits for specific events like dinner dates, interviews or weddings."
              },
              {
                title: "Choice & Cost Overload",
                desc: "Endless scrolling across e-commerce apps leads to impulse overspending and unmatching clothes."
              }
            ].map((prob, i) => (
              <div key={i} className="p-8 bg-[#EFEDE8]/50 border border-[#D8D6D1] space-y-3">
                <span className="font-serif-editorial text-3xl text-[#777777] font-light">0{i + 1}</span>
                <h3 className="text-sm uppercase tracking-wider font-semibold text-[#000000]">{prob.title}</h3>
                <p className="text-xs text-[#777777] leading-relaxed font-sans">{prob.desc}</p>
              </div>
            ))}
          </div>

          {/* Solution Banner */}
          <div className="p-10 bg-[#181818] text-[#EFEDE8] border border-[#333333] flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-2">
              <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">THE STYLE CULTURE SOLUTION</span>
              <h3 className="font-serif-editorial text-3xl font-light">We don't just tell you what looks good.</h3>
              <p className="text-xs text-[#777777] uppercase tracking-wider">We tell you what looks good on YOU — strictly within YOUR budget.</p>
            </div>
            <button
              onClick={() => setActivePage('ai-stylist')}
              className="bg-[#EFEDE8] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#ffffff] transition-colors whitespace-nowrap"
            >
              GET STARTED NOW
            </button>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS (4 STEPS) */}
      <section className="py-24 bg-[#EFEDE8]/40 border-b border-[#D8D6D1]">
        <div className="max-w-7xl mx-auto px-6 space-y-16">
          <div className="text-center space-y-3">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
              SIMPLE 4-STEP PROCESS
            </span>
            <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
              How STYLE CULTURE Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              {
                step: "01",
                title: "UPLOAD PHOTO",
                desc: "Upload a clear full-body photo for AI tone and silhouette analysis."
              },
              {
                step: "02",
                title: "TELL US ABOUT YOU",
                desc: "Specify your gender, height, body shape, skin tone and clothing size."
              },
              {
                step: "03",
                title: "SET YOUR BUDGET",
                desc: "Pick your occasion and set your maximum target budget from ₹1,000 to ₹15,000+."
              },
              {
                step: "04",
                title: "DISCOVER YOUR LOOK",
                desc: "Our AI curates a complete outfit combo staying 100% within your budget."
              }
            ].map((s, i) => (
              <div key={i} className="bg-[#F7F7F5] p-8 border border-[#D8D6D1] space-y-4 hover:border-[#000000] transition-colors">
                <span className="font-serif-editorial text-4xl font-light text-[#000000]">{s.step}</span>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#000000]">{s.title}</h3>
                <p className="text-xs text-[#777777] leading-relaxed font-sans">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE BUDGET OPTIMIZER WIDGET */}
      <div className="max-w-7xl mx-auto px-6">
        <BudgetOptimizer onGenerateLook={(budget) => setActivePage('ai-stylist', { budget })} />
      </div>

      {/* 5. DYNAMIC DATABASE-DRIVEN STOREFRONT SECTIONS */}
      <section className="py-20 border-b border-[#D8D6D1] bg-[#F7F7F5]">
        <div className="max-w-7xl mx-auto px-6 space-y-20">
          {productsLoading ? (
            <div className="space-y-8">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-[#D8D6D1] pb-6">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
                    CURATED SELECTION
                  </span>
                  <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
                    Loading Storefront
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[...Array(4)].map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            </div>
          ) : productsError ? (
            <div className="p-12 text-center bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4">
              <p className="font-serif-editorial text-2xl font-light text-[#000000]">
                Storefront temporarily unavailable
              </p>
              <p className="text-xs text-[#777777] max-w-md mx-auto">{productsError}</p>
              {onRetryProducts && (
                <button
                  onClick={onRetryProducts}
                  className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>RETRY</span>
                </button>
              )}
            </div>
          ) : sections.length > 0 ? (
            sections.map((section, idx) => {
              const secKey = `${section.key}-${section.id}-${idx}`;

              if (section.section_type === 'banner') {
                return (
                  <div
                    key={secKey}
                    className="relative overflow-hidden bg-[#181818] text-[#EFEDE8] border border-[#333333] min-h-[280px] flex items-center"
                  >
                    {section.banner_image_url && (
                      <img
                        src={section.banner_image_url}
                        alt={section.title}
                        className="absolute inset-0 w-full h-full object-cover opacity-40"
                        loading="lazy"
                      />
                    )}
                    <div className="relative z-10 p-10 md:p-16 max-w-2xl space-y-4">
                      {section.subtitle && (
                        <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold block">
                          {section.subtitle}
                        </span>
                      )}
                      <h2 className="font-serif-editorial text-4xl md:text-5xl font-light">
                        {section.title}
                      </h2>
                      <button
                        onClick={() => handleCta(section)}
                        className="bg-[#EFEDE8] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-white inline-flex items-center gap-2"
                      >
                        <span>{section.cta_label || 'EXPLORE NOW'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              }

              if (
                section.section_type === 'featured_collections' &&
                section.collections.length > 0
              ) {
                return (
                  <div key={secKey} className="space-y-10">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-[#D8D6D1] pb-6">
                      <div>
                        <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
                          {section.subtitle || 'DYNAMIC COLLECTIONS'}
                        </span>
                        <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
                          {section.title}
                        </h2>
                      </div>
                      <button
                        onClick={() => handleCta(section)}
                        className="text-xs uppercase tracking-[0.2em] font-bold text-[#000000] hover:underline underline-offset-8"
                      >
                        {(section.cta_label || 'EXPLORE COLLECTIONS').toUpperCase()} →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                      {section.collections.map((coll) => (
                        <button
                          key={coll.id}
                          type="button"
                          onClick={() =>
                            onSelectCollection
                              ? onSelectCollection(coll.slug)
                              : setActivePage('explore')
                          }
                          className="group text-left bg-[#EFEDE8]/50 border border-[#D8D6D1] overflow-hidden hover:border-[#000000] transition-colors"
                        >
                          <div className="aspect-[4/3] bg-[#181818] relative overflow-hidden flex items-center justify-center">
                            {coll.banner_url ? (
                              <img
                                src={coll.banner_url}
                                alt={coll.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                                loading="lazy"
                              />
                            ) : (
                              <span className="font-serif-editorial text-2xl text-[#EFEDE8]/70 font-light px-4 text-center">
                                {coll.name}
                              </span>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-[#000000]/75 via-transparent to-transparent flex items-end p-4">
                              <div>
                                <h3 className="font-serif-editorial text-2xl text-[#EFEDE8] font-light">
                                  {coll.name}
                                </h3>
                                <p className="text-[10px] uppercase tracking-widest text-[#EFEDE8]/80">
                                  {coll.product_count ?? 0} styles
                                </p>
                              </div>
                            </div>
                          </div>
                          <div className="px-4 py-3 bg-[#F7F7F5] flex items-center justify-between text-[10px] uppercase tracking-widest font-bold text-[#000000]">
                            <span>View Collection</span>
                            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              if (!section.products || section.products.length === 0) {
                return null;
              }

              return (
                <div key={secKey} className="space-y-10">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-[#D8D6D1] pb-6">
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
                        {section.subtitle || 'CURATED FROM POSTGRESQL'}
                      </span>
                      <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
                        {section.title}
                      </h2>
                    </div>
                    <button
                      onClick={() => handleCta(section)}
                      className="text-xs uppercase tracking-[0.2em] font-bold text-[#000000] hover:underline underline-offset-8"
                    >
                      {(section.cta_label || `VIEW ALL PRODUCTS (${activeProductCount})`).toUpperCase()} →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {section.products.map((product) => (
                      <ProductCard
                        key={product.id ?? product.product_id}
                        product={product}
                        onSelect={onSelectProduct}
                        onFavorite={onFavoriteProduct}
                        isFavorite={favoriteIds.includes(product.id ?? product.product_id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })
          ) : products.length > 0 ? (
            <div className="space-y-10">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-[#D8D6D1] pb-6">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
                    CURATED SELECTION
                  </span>
                  <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
                    Featured Collection
                  </h2>
                </div>
                <button
                  onClick={() => setActivePage('catalog')}
                  className="text-xs uppercase tracking-[0.2em] font-bold text-[#000000] hover:underline underline-offset-8"
                >
                  VIEW ALL PRODUCTS ({activeProductCount}) →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {products.slice(0, 8).map((product) => (
                  <ProductCard
                    key={product.id ?? product.product_id}
                    product={product}
                    onSelect={onSelectProduct}
                    onFavorite={onFavoriteProduct}
                    isFavorite={favoriteIds.includes(product.id ?? product.product_id)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="p-12 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-2">
              <p className="font-serif-editorial text-2xl font-light text-[#777777]">
                No catalog products available yet.
              </p>
              <p className="text-xs text-[#777777]">
                Import a supplier CSV or add products in the Admin Console to populate the storefront.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 6. BUSINESS MODEL REVENUE STREAMS */}
      <section className="py-20 bg-[#181818] text-[#EFEDE8] border-b border-[#333333]">
        <div className="max-w-7xl mx-auto px-6 space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
              STARTUP REVENUE MODEL
            </span>
            <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#EFEDE8]">
              How STYLE CULTURE Grows & Monetizes
            </h2>
            <p className="text-xs uppercase tracking-widest text-[#777777]">
              Multiple scalable revenue streams supporting our ₹25 Lakh seed capitalization.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
            {[
              {
                num: "01",
                name: "Affiliate Commissions",
                desc: "Earn 8–15% commission on purchases directed to e-commerce partner brands."
              },
              {
                num: "02",
                name: "Premium Styling",
                desc: "Paid access to 1-on-1 fashion consultations & advance event lookbooks."
              },
              {
                num: "03",
                name: "Brand Partnerships",
                desc: "Featured placement for emerging Indian streetwear & sustainable fashion labels."
              },
              {
                num: "04",
                name: "Sponsored Recommendations",
                desc: "Promoted apparel item inclusions matching relevant user budget tiers."
              },
              {
                num: "05",
                name: "VIP Membership",
                desc: "Monthly subscription offering unlimited AI style generations & seasonal trend reports."
              }
            ].map((rev, idx) => (
              <div key={idx} className="p-6 bg-[#000000] border border-[#333333] space-y-3">
                <span className="text-xs font-mono text-[#777777]">{rev.num}</span>
                <h3 className="text-xs uppercase tracking-wider font-semibold text-[#EFEDE8]">{rev.name}</h3>
                <p className="text-[11px] text-[#777777] leading-relaxed font-sans">{rev.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ SECTION */}
      <FAQSection />
    </div>
  );
}
