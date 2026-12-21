import React, { useState, useEffect } from 'react';
import { Upload, Sparkles, Check, ArrowRight, RefreshCw, Bookmark, ShoppingBag, Sliders, ChevronLeft } from 'lucide-react';
import confetti from 'canvas-confetti';
import { generateAIRecommendation } from '../services/api';

export default function AIStylist({ initialBudget = 5000, onSaveOutfit, showToast }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingStepText, setLoadingStepText] = useState("Analyzing your preferences...");

  // Form State
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop");
  const [gender, setGender] = useState("Men");
  const [height, setHeight] = useState(175);
  const [bodyShape, setBodyShape] = useState("Athletic");
  const [skinTone, setSkinTone] = useState("Wheatish");
  const [size, setSize] = useState("M");
  const [style, setStyle] = useState("Smart Casual");
  const [occasion, setOccasion] = useState("Dinner");
  const [budget, setBudget] = useState(initialBudget);

  // Result State
  const [outfitResult, setOutfitResult] = useState(null);

  // Sync initial budget if passed from props
  useEffect(() => {
    if (initialBudget) setBudget(initialBudget);
  }, [initialBudget]);

  // Handle Photo Upload
  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result);
        setPhoto(file);
      };
      reader.readAsDataURL(file);
    }
  };

  // Submit and Generate Look
  const handleGenerateLook = async () => {
    setLoading(true);
    setStep(6); // Loading step

    const loadingTexts = [
      "Analyzing your preferences...",
      "Understanding your style profile...",
      "Matching color undertones...",
      "Searching product database...",
      "Optimizing your budget allocation..."
    ];

    let textIdx = 0;
    const interval = setInterval(() => {
      textIdx++;
      if (textIdx < loadingTexts.length) {
        setLoadingStepText(loadingTexts[textIdx]);
      }
    }, 600);

    try {
      const payload = {
        gender,
        height,
        body_shape: bodyShape,
        skin_tone: skinTone,
        size,
        style,
        occasion,
        budget,
        photo_url: photoPreview
      };

      const result = await generateAIRecommendation(payload);
      clearInterval(interval);
      setOutfitResult(result);
      setLoading(false);
      setStep(7); // Result step
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
    } catch (e) {
      clearInterval(interval);
      setLoading(false);
      showToast("Error generating style recommendation. Using fallback.", "error");
    }
  };

  const handleSaveCurrentOutfit = () => {
    if (outfitResult && onSaveOutfit) {
      onSaveOutfit(outfitResult);
      showToast("Look saved to your profile dashboard!");
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-12 px-6">
      <div className="max-w-4xl mx-auto">
        {/* Header Title */}
        <div className="text-center space-y-4 mb-12">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center justify-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>AI STYLIST CURATION ENGINE</span>
          </span>
          <h1 className="font-serif-editorial text-4xl md:text-6xl font-light text-[#000000]">
            YOUR STYLE, CURATED BY AI.
          </h1>
          <p className="text-xs uppercase tracking-widest text-[#777777] max-w-lg mx-auto">
            Tell us a little about yourself. We'll create a complete look designed around you within your budget.
          </p>
        </div>

        {/* Multi-Step Progress Indicator (Steps 1 to 5) */}
        {step <= 5 && (
          <div className="mb-12">
            <div className="flex justify-between items-center text-[10px] uppercase tracking-widest font-semibold text-[#777777] mb-3">
              <span>STEP 0{step} OF 05</span>
              <span>{['PHOTO', 'PROFILE', 'STYLE', 'OCCASION', 'BUDGET'][step - 1]}</span>
            </div>
            <div className="w-full h-1 bg-[#D8D6D1]">
              <div
                className="h-full bg-[#000000] transition-all duration-500"
                style={{ width: `${(step / 5) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* STEP 1: PHOTO UPLOAD */}
        {step === 1 && (
          <div className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 md:p-12 space-y-8 animate-fade-in">
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">START WITH YOU</h2>
              <p className="text-xs text-[#777777] uppercase tracking-wider">
                Upload a clear full-body photograph so we can create a more personalized recommendation.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              {/* Image Preview Box */}
              <div className="aspect-[3/4] bg-[#F7F7F5] border-2 border-dashed border-[#D8D6D1] relative overflow-hidden flex flex-col items-center justify-center p-4">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="User Preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center space-y-3 text-[#777777]">
                    <Upload className="w-8 h-8 mx-auto" />
                    <span className="text-xs uppercase tracking-widest block">NO PHOTO SELECTED</span>
                  </div>
                )}
              </div>

              {/* Upload Action */}
              <div className="space-y-6">
                <div className="p-6 bg-[#F7F7F5] border border-[#D8D6D1] space-y-4">
                  <label htmlFor="photo-input" className="cursor-pointer block">
                    <div className="bg-[#000000] text-[#EFEDE8] px-6 py-4 text-xs uppercase tracking-[0.2em] font-bold text-center hover:bg-[#333333] transition-colors flex items-center justify-center gap-2">
                      <Upload className="w-4 h-4" />
                      <span>+ ADD YOUR PHOTO</span>
                    </div>
                    <input
                      id="photo-input"
                      type="file"
                      accept="image/jpeg,image/png,image/heic"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[10px] text-[#777777] uppercase tracking-widest text-center">
                    SUPPORTED FORMATS: JPG, PNG, HEIC (MAX 10MB)
                  </p>
                </div>

                <button
                  onClick={() => setStep(2)}
                  className="w-full bg-[#181818] text-[#EFEDE8] py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#000000] transition-colors flex items-center justify-center gap-2"
                >
                  <span>CONTINUE TO PERSONAL DETAILS</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: PERSONAL PROFILE */}
        {step === 2 && (
          <div className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 md:p-12 space-y-8 animate-fade-in">
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">YOUR PERSONAL PROFILE</h2>
              <p className="text-xs text-[#777777] uppercase tracking-wider">
                Specify your physique attributes to help our computer vision algorithms match proportions.
              </p>
            </div>

            <div className="space-y-6">
              {/* Gender */}
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-widest font-semibold text-[#333333]">GENDER</label>
                <div className="grid grid-cols-3 gap-3">
                  {["Men", "Women", "Other"].map((g) => (
                    <button
                      key={g}
                      onClick={() => setGender(g)}
                      className={`py-3 text-xs uppercase tracking-wider font-semibold border transition-all ${
                        gender === g
                          ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                          : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Height Slider */}
              <div className="space-y-2 bg-[#F7F7F5] p-5 border border-[#D8D6D1]">
                <div className="flex justify-between items-center text-xs uppercase tracking-widest font-semibold">
                  <span>HEIGHT</span>
                  <span className="font-bold text-[#000000] text-sm">{height} CM</span>
                </div>
                <input
                  type="range"
                  min="140"
                  max="210"
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full h-1.5 bg-[#D8D6D1] accent-[#000000] cursor-pointer"
                />
              </div>

              {/* Body Shape */}
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-widest font-semibold text-[#333333]">BODY SHAPE</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {["Slim", "Athletic", "Average", "Broad", "Plus Size"].map((shape) => (
                    <button
                      key={shape}
                      onClick={() => setBodyShape(shape)}
                      className={`py-3 text-[11px] uppercase tracking-wider font-semibold border transition-all ${
                        bodyShape === shape
                          ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                          : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                      }`}
                    >
                      {shape}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skin Tone Neutral Tiles */}
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-widest font-semibold text-[#333333]">SKIN TONE</label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { name: "Fair", bg: "#F5E0D3" },
                    { name: "Medium", bg: "#E5C2A4" },
                    { name: "Wheatish", bg: "#C69674" },
                    { name: "Dusky", bg: "#8D5B3C" },
                    { name: "Deep", bg: "#52321C" }
                  ].map((tone) => (
                    <button
                      key={tone.name}
                      onClick={() => setSkinTone(tone.name)}
                      className={`p-3 border flex flex-col items-center gap-2 transition-all ${
                        skinTone === tone.name ? 'border-2 border-[#000000] shadow-md' : 'border-[#D8D6D1]'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full border border-black/10" style={{ backgroundColor: tone.bg }} />
                      <span className="text-[10px] uppercase font-semibold text-[#000000]">{tone.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Clothing Size */}
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-widest font-semibold text-[#333333]">PREFERRED SIZE</label>
                <div className="flex gap-2">
                  {["XS", "S", "M", "L", "XL", "XXL"].map((sz) => (
                    <button
                      key={sz}
                      onClick={() => setSize(sz)}
                      className={`flex-1 py-3 text-xs uppercase tracking-wider font-semibold border transition-all ${
                        size === sz
                          ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                          : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                onClick={() => setStep(1)}
                className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000] flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>BACK</span>
              </button>
              <button
                onClick={() => setStep(3)}
                className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] transition-colors flex items-center gap-2"
              >
                <span>CONTINUE TO STYLE</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: STYLE SELECTION */}
        {step === 3 && (
          <div className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 md:p-12 space-y-8 animate-fade-in">
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">WHAT DEFINES YOUR STYLE?</h2>
              <p className="text-xs text-[#777777] uppercase tracking-wider">
                Select your core fashion aesthetic preference.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { name: "Casual", img: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=400&auto=format&fit=crop" },
                { name: "Minimal", img: "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=400&auto=format&fit=crop" },
                { name: "Streetwear", img: "https://images.unsplash.com/photo-1509631179647-0177331693ae?q=80&w=400&auto=format&fit=crop" },
                { name: "Smart Casual", img: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?q=80&w=400&auto=format&fit=crop" },
                { name: "Formal", img: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=400&auto=format&fit=crop" },
                { name: "Old Money", img: "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?q=80&w=400&auto=format&fit=crop" },
                { name: "Sporty", img: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=400&auto=format&fit=crop" },
                { name: "Trendy", img: "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=400&auto=format&fit=crop" }
              ].map((st) => (
                <button
                  key={st.name}
                  onClick={() => setStyle(st.name)}
                  className={`group relative aspect-[3/4] overflow-hidden border transition-all text-left ${
                    style === st.name ? 'border-4 border-[#000000]' : 'border-[#D8D6D1]'
                  }`}
                >
                  <img
                    src={st.img}
                    alt={st.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#000000]/80 via-transparent to-transparent flex items-end p-4">
                    <span className="text-xs uppercase tracking-widest font-bold text-[#EFEDE8]">
                      {st.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                onClick={() => setStep(2)}
                className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000] flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>BACK</span>
              </button>
              <button
                onClick={() => setStep(4)}
                className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] transition-colors flex items-center gap-2"
              >
                <span>CONTINUE TO OCCASION</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: OCCASION */}
        {step === 4 && (
          <div className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 md:p-12 space-y-8 animate-fade-in">
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">WHERE ARE YOU GOING?</h2>
              <p className="text-xs text-[#777777] uppercase tracking-wider">
                Choose your target event or destination.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                "College", "Date", "Office", "Party", "Wedding",
                "Travel", "Dinner", "Interview", "Everyday", "Festival"
              ].map((occ) => (
                <button
                  key={occ}
                  onClick={() => setOccasion(occ)}
                  className={`p-5 text-xs uppercase tracking-widest font-bold border transition-all text-center ${
                    occasion === occ
                      ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                      : 'bg-[#F7F7F5] text-[#333333] border-[#D8D6D1] hover:border-[#000000]'
                  }`}
                >
                  {occ}
                </button>
              ))}
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                onClick={() => setStep(3)}
                className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000] flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>BACK</span>
              </button>
              <button
                onClick={() => setStep(5)}
                className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] transition-colors flex items-center gap-2"
              >
                <span>SET BUDGET</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: BUDGET */}
        {step === 5 && (
          <div className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 md:p-12 space-y-8 animate-fade-in">
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">HOW MUCH DO YOU WANT TO SPEND?</h2>
              <p className="text-xs text-[#777777] uppercase tracking-wider">
                We'll build the best complete look possible without exceeding your budget.
              </p>
            </div>

            <div className="bg-[#181818] text-[#EFEDE8] p-8 border border-[#333333] text-center space-y-6">
              <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777]">MAXIMUM TARGET BUDGET</span>
              <div className="font-serif-editorial text-5xl md:text-6xl font-light text-[#EFEDE8]">
                ₹{budget.toLocaleString('en-IN')}
              </div>

              <input
                type="range"
                min="1000"
                max="15000"
                step="500"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full h-1.5 bg-[#333333] accent-[#EFEDE8] cursor-pointer"
              />

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2">
                {[1500, 2500, 5000, 7500, 10000, 15000].map((bVal) => (
                  <button
                    key={bVal}
                    onClick={() => setBudget(bVal)}
                    className={`py-2 text-[11px] uppercase tracking-wider font-semibold border transition-all ${
                      budget === bVal
                        ? 'bg-[#EFEDE8] text-[#000000] border-[#EFEDE8]'
                        : 'bg-transparent text-[#777777] border-[#333333] hover:text-[#EFEDE8]'
                    }`}
                  >
                    ₹{bVal.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                onClick={() => setStep(4)}
                className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000] flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>BACK</span>
              </button>
              <button
                onClick={handleGenerateLook}
                className="bg-[#000000] text-[#EFEDE8] px-10 py-5 text-xs uppercase tracking-[0.25em] font-bold hover:bg-[#333333] transition-all flex items-center gap-3"
              >
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>CREATE MY LOOK →</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: ELEGANT LOADING ANIMATION */}
        {step === 6 && (
          <div className="bg-[#181818] text-[#EFEDE8] p-16 border border-[#333333] text-center space-y-8 animate-fade-in py-24">
            <div className="w-16 h-16 border-2 border-[#EFEDE8] border-t-transparent rounded-full animate-spin mx-auto" />
            <div className="space-y-3">
              <span className="text-[10px] uppercase tracking-[0.4em] text-[#777777]">AI STYLIST IN PROGRESS</span>
              <h2 className="font-serif-editorial text-3xl md:text-4xl font-light text-[#EFEDE8]">
                CURATING YOUR LOOK
              </h2>
              <p className="text-xs uppercase tracking-widest text-amber-400 font-mono animate-pulse-subtle">
                {loadingStepText}
              </p>
            </div>
          </div>
        )}

        {/* STEP 7: RECOMMENDATION RESULT PAGE */}
        {step === 7 && outfitResult && (
          <div className="space-y-12 animate-fade-in">
            {/* Top Edit Title */}
            <div className="bg-[#181818] text-[#EFEDE8] p-8 md:p-12 border border-[#333333] flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold block mb-2">
                  STYLE CULTURE EDIT
                </span>
                <h2 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#EFEDE8]">
                  YOUR personalized LOOK IS READY
                </h2>
                <p className="text-xs text-[#777777] uppercase tracking-wider mt-1">
                  Curated for {occasion} • {style} Aesthetic
                </p>
              </div>

              {/* Savings Box */}
              <div className="bg-[#000000] p-6 border border-[#333333] text-right">
                <span className="text-[10px] uppercase tracking-widest text-[#777777] block">BUDGET SUMMARY</span>
                <div className="text-xl font-bold font-serif-editorial text-[#EFEDE8] mt-1">
                  ₹{outfitResult.total.toLocaleString('en-IN')} <span className="text-xs text-[#777777]">/ ₹{outfitResult.budget.toLocaleString('en-IN')}</span>
                </div>
                <div className="text-xs text-emerald-400 uppercase tracking-widest font-semibold mt-1">
                  YOU SAVE ₹{outfitResult.saving.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* AI Styling Insight Note */}
            {outfitResult.ai_insights && (
              <div className="p-6 bg-[#EFEDE8] border-l-4 border-[#000000] space-y-2">
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#777777] font-semibold flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#000000]" />
                  <span>AI STYLIST RATIONALE</span>
                </span>
                <p className="text-xs text-[#181818] leading-relaxed font-sans italic">
                  "{outfitResult.ai_insights.styling_advice}"
                </p>
              </div>
            )}

            {/* Itemized Outfit Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {outfitResult.products.map((item, idx) => (
                <div key={idx} className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-4 flex flex-col justify-between space-y-3">
                  <div className="relative aspect-[3/4] bg-[#D8D6D1] overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 left-2 bg-[#000000] text-[#EFEDE8] text-[9px] font-mono px-2 py-0.5">
                      0{idx + 1}
                    </span>
                  </div>

                  <div>
                    <span className="text-[9px] uppercase tracking-widest text-[#777777] block">{item.category}</span>
                    <h3 className="text-xs uppercase font-bold text-[#000000] line-clamp-1">{item.name}</h3>
                    <div className="flex justify-between items-center mt-2 pt-2 border-t border-[#D8D6D1]">
                      <span className="text-[10px] uppercase text-[#777777]">{item.brand}</span>
                      <span className="text-xs font-bold text-[#000000]">₹{item.price.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="p-8 bg-[#EFEDE8]/50 border border-[#D8D6D1] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <button
                  onClick={handleSaveCurrentOutfit}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333] transition-colors flex items-center gap-2"
                >
                  <Bookmark className="w-4 h-4" />
                  <span>SAVE LOOK</span>
                </button>
                <a
                  href="#shop"
                  onClick={(e) => {
                    e.preventDefault();
                    showToast("Redirecting to retail partner stores...");
                  }}
                  className="border border-[#000000] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#000000] hover:text-[#EFEDE8] transition-colors flex items-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>SHOP THIS LOOK</span>
                </a>
              </div>

              <div className="flex items-center gap-4">
                <button
                  onClick={() => setStep(5)}
                  className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000]"
                >
                  CHANGE BUDGET
                </button>
                <button
                  onClick={() => setStep(1)}
                  className="text-xs uppercase tracking-widest font-semibold text-[#777777] hover:text-[#000000] flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>TRY ANOTHER LOOK</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
