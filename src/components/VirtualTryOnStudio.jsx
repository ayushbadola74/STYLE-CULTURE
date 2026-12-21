import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Upload,
  Sparkles,
  RefreshCw,
  Download,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Search,
  X,
  Shirt,
  ShieldCheck,
  Columns2,
  SlidersHorizontal,
  ArrowRight,
  Lock,
  Camera,
} from 'lucide-react';
import {
  classifyProductForTryOn,
  deleteTryOnResult,
  generateVirtualTryOn,
  getProducts,
  getTryOnConfig,
} from '../services/api';
import { useAuth } from '../context/AuthContext';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp)$/i;
const STORAGE_KEY = 'styleculture_tryon_product';

const GENERATION_MESSAGES = [
  'Uploading securely to Hugging Face ZeroGPU...',
  'Waiting for an available GPU slice in the queue...',
  'Mapping garment structure and fabric proportions...',
  'Blending natural folds, shadows, and lighting...',
  'Preserving face, pose, and background details...',
  'Finalizing your virtual try-on preview...',
];

const ERROR_TITLES = {
  TRYON_QUOTA_EXHAUSTED: 'Daily Free GPU Quota Exhausted',
  TRYON_SPACE_UNAVAILABLE: 'Hugging Face Space Unavailable',
  TRYON_TIMEOUT: 'GPU Queue Timed Out',
  TRYON_DUPLICATE_COOLDOWN: 'Please Wait Before Retrying',
  TRYON_GENERATION_FAILED: 'Generation Failed',
};

export default function VirtualTryOnStudio({
  initialProduct = null,
  onSelectProduct,
  onOpenAuth,
  showToast,
}) {
  const { isAuthenticated } = useAuth();
  const fileInputRef = useRef(null);

  // Provider config status (fetched honestly from backend)
  const [config, setConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(true);

  // Step 1: Uploaded user photo
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoMeta, setPhotoMeta] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Step 2: Selected catalog product (persisted in sessionStorage across navigation)
  const [selectedProduct, setSelectedProduct] = useState(() => {
    if (initialProduct) return initialProduct;
    try {
      const cached = sessionStorage.getItem(STORAGE_KEY);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [garmentCategoryOverride, setGarmentCategoryOverride] = useState('auto');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState('all');
  const [pickerProducts, setPickerProducts] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState('');

  // Step 3: Explicit privacy consent
  const [consentChecked, setConsentChecked] = useState(false);

  // Step 4 & 5: Generation & result state
  const [generating, setGenerating] = useState(false);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [genError, setGenError] = useState(null);
  const [result, setResult] = useState(null);
  const [compareMode, setCompareMode] = useState('slider'); // 'slider' | 'side-by-side'
  const [sliderPos, setSliderPos] = useState(50);

  // Sync incoming product from "AI Try On" button on Product Details modal
  useEffect(() => {
    if (initialProduct) {
      setSelectedProduct(initialProduct);
      const cls = classifyProductForTryOn(initialProduct);
      setGarmentCategoryOverride(cls.garmentCategory || 'auto');
      setResult(null);
      setGenError(null);
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(initialProduct));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [initialProduct]);

  // Persist selected product cleanly
  useEffect(() => {
    try {
      if (selectedProduct) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selectedProduct));
      }
    } catch {
      // ignore
    }
  }, [selectedProduct]);

  // Load Try-On readiness config from FastAPI
  useEffect(() => {
    let active = true;
    setConfigLoading(true);
    getTryOnConfig()
      .then((data) => {
        if (active) setConfig(data);
      })
      .catch(() => {
        if (active) {
          setConfig({
            configured: false,
            supported_formats: ['JPG', 'JPEG', 'PNG', 'WEBP'],
            max_file_size_mb: 5,
            min_dimension_px: 256,
            retention_hours: 24,
            privacy_notice:
              'Uploaded photographs are processed securely by an external AI provider when configured and are never published publicly.',
            setup_message:
              'Unable to reach Virtual Try-On configuration endpoint. Verify the backend server is running.',
          });
        }
      })
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Revoke object URL on change/unmount
  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  // Rotate progress messages during generation
  useEffect(() => {
    if (!generating) return undefined;
    const timer = setInterval(() => {
      setLoadingMsgIdx((prev) => (prev + 1) % GENERATION_MESSAGES.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [generating]);

  const loadPickerProducts = useCallback(async (search = '', category = 'all') => {
    setPickerLoading(true);
    setPickerError('');
    try {
      const res = await getProducts({
        search: search.trim() || undefined,
        category: category !== 'all' ? category : undefined,
        limit: 16,
        offset: 0,
        sort: 'recommended',
      });
      setPickerProducts(res.items || []);
    } catch (err) {
      setPickerError(err?.message || 'Unable to load catalog products.');
    } finally {
      setPickerLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pickerOpen) {
      loadPickerProducts('', pickerCategory);
    }
  }, [pickerOpen, pickerCategory, loadPickerProducts]);

  const maxBytes = ((config?.max_file_size_mb ?? 5) * 1024 * 1024);
  const minDim = config?.min_dimension_px ?? 256;

  const processSelectedFile = (file) => {
    setPhotoError('');
    if (!file) return;

    const validMime = ALLOWED_TYPES.includes(file.type) || file.type === 'image/jpg';
    const validExt = ALLOWED_EXT_RE.test(file.name || '');
    if (!validMime && !validExt) {
      setPhotoError('Unsupported format. Please upload a JPG, JPEG, PNG, or WEBP photograph.');
      return;
    }
    if (file.size > maxBytes) {
      setPhotoError(`Image exceeds maximum allowed size (${config?.max_file_size_mb ?? 5} MB).`);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth < minDim || probe.naturalHeight < minDim) {
        URL.revokeObjectURL(previewUrl);
        setPhotoError(
          `Photo resolution (${probe.naturalWidth}×${probe.naturalHeight} px) is too low. Please upload at least ${minDim}×${minDim} px for realistic fitting.`
        );
        return;
      }
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoFile(file);
      setPhotoPreview(previewUrl);
      setPhotoMeta({
        name: file.name,
        width: probe.naturalWidth,
        height: probe.naturalHeight,
        sizeKb: Math.round(file.size / 1024),
      });
      setResult(null);
      setGenError(null);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      setPhotoError('Could not read image file. Please try a different JPG, PNG, or WEBP photo.');
    };
    probe.src = previewUrl;
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    processSelectedFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    processSelectedFile(file);
  };

  const handleRemovePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoMeta(null);
    setPhotoError('');
    setResult(null);
    setGenError(null);
  };

  const productClassification = selectedProduct
    ? classifyProductForTryOn(selectedProduct)
    : { garmentCategory: 'auto', supported: false };

  const currentStep = result
    ? 5
    : generating
    ? 4
    : photoFile && selectedProduct
    ? 3
    : photoFile
    ? 2
    : 1;

  const canGenerate =
    Boolean(photoFile) &&
    Boolean(selectedProduct) &&
    productClassification.supported &&
    consentChecked &&
    Boolean(config?.configured) &&
    isAuthenticated &&
    !generating;

  const handleGenerate = async () => {
    setGenError(null);
    if (!isAuthenticated) {
      if (onOpenAuth) onOpenAuth('login');
      if (showToast) showToast('Please sign in to use AI Virtual Try-On.', 'error');
      return;
    }
    if (!photoFile) {
      setPhotoError('Please upload your photograph first.');
      return;
    }
    if (!selectedProduct) {
      setGenError({ message: 'Please select an outfit from the STYLE CULTURE catalog.' });
      return;
    }
    if (!productClassification.supported) {
      setGenError({
        message: `Selected item (${selectedProduct.category}) is not supported for garment try-on. Choose a shirt, top, jacket, trousers, dress, kurta, or saree.`,
      });
      return;
    }
    if (!consentChecked) {
      setGenError({
        message: 'Please confirm the privacy consent checkbox before generating.',
      });
      return;
    }
    if (!config?.configured) {
      setGenError({
        message:
          config?.setup_message ||
          'AI Virtual Try-On provider is not configured on the server yet.',
        status: 503,
      });
      return;
    }

    setLoadingMsgIdx(0);
    setGenerating(true);
    try {
      const data = await generateVirtualTryOn({
        photoFile,
        productId: selectedProduct.id,
        garmentCategory: garmentCategoryOverride || productClassification.garmentCategory || 'auto',
        consentExternalAi: true,
      });
      setResult(data);
      setSliderPos(50);
      if (showToast) showToast('Your virtual try-on look is ready!', 'success');
    } catch (err) {
      const msg = err?.message || 'Virtual Try-On generation failed. Please try again.';
      setGenError({ message: msg, status: err?.status || 0, code: err?.code || null });
      if (showToast) showToast(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadResult = () => {
    if (!result?.result_image_data_url) return;
    const ext = result.result_mime_type === 'image/jpeg' ? 'jpg' : result.result_mime_type === 'image/webp' ? 'webp' : 'png';
    const link = document.createElement('a');
    link.href = result.result_image_data_url;
    link.download = `styleculture-tryon-${selectedProduct?.sku || result.job_id}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDeleteResult = async () => {
    if (!result?.job_id) return;
    try {
      await deleteTryOnResult(result.job_id);
      setResult(null);
      if (showToast) showToast('Temporary generated image deleted.', 'success');
    } catch (err) {
      if (showToast) showToast(err?.message || 'Could not delete generated image.', 'error');
    }
  };

  const handleSelectCatalogItem = (item) => {
    setSelectedProduct(item);
    const cls = classifyProductForTryOn(item);
    setGarmentCategoryOverride(cls.garmentCategory || 'auto');
    setPickerOpen(false);
    setResult(null);
    setGenError(null);
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* 5-Step Progress Indicator */}
      <div className="bg-[#EFEDE8]/60 border border-[#D8D6D1] p-4 sm:p-5">
        <div className="flex flex-wrap justify-between items-center gap-2 text-[10px] uppercase tracking-[0.2em] font-semibold text-[#6B6A66] mb-3">
          <span>STEP 0{currentStep} OF 05</span>
          <span className="text-[#181818]">
            {[
              'UPLOAD YOUR PHOTO',
              'SELECT AN OUTFIT',
              'GENERATE MY LOOK',
              'GENERATING PREVIEW',
              'YOUR VIRTUAL TRY-ON',
            ][currentStep - 1]}
          </span>
        </div>
        <div className="w-full h-1 bg-[#D8D6D1]">
          <div
            className="h-full bg-[#181818] transition-all duration-500"
            style={{ width: `${(currentStep / 5) * 100}%` }}
          />
        </div>
      </div>

      {/* Honest Provider Configuration Notice */}
      {!configLoading && config && !config.configured && (
        <div className="p-5 bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
          <div className="space-y-1">
            <p className="font-bold uppercase tracking-wider text-[11px]">
              AI Virtual Try-On Provider Not Configured
            </p>
            <p className="leading-relaxed text-amber-900">
              {config.setup_message} No fake or placeholder images will be generated. You can still
              upload a photo, pick any catalog item, or switch to{' '}
              <span className="font-semibold">AI Outfit Stylist</span> for live Gemini styling
              recommendations.
            </p>
          </div>
        </div>
      )}

      {/* MAIN STUDIO WORKSPACE (Steps 1–3) */}
      {!result && !generating && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* STEP 1: PHOTO UPLOAD */}
          <div className="bg-[#EFEDE8]/45 border border-[#D8D6D1] p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#777777] font-semibold">
                STEP 01
              </span>
              <h2 className="font-serif-editorial text-2xl sm:text-3xl font-light text-[#181818]">
                Upload Your Photograph
              </h2>
              <p className="text-xs text-[#555555] leading-relaxed">
                For best realism, use a <strong className="text-[#181818]">well-lit, front-facing, preferably full-body photo</strong> against a simple background.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`relative aspect-[3/4] w-full border-2 border-dashed flex flex-col items-center justify-center overflow-hidden transition-colors ${
                dragActive
                  ? 'border-[#181818] bg-[#EFEDE8]'
                  : 'border-[#D8D6D1] bg-[#F7F7F5]'
              }`}
            >
              {photoPreview ? (
                <>
                  <img
                    src={photoPreview}
                    alt="Your uploaded portrait"
                    className="w-full h-full object-contain bg-[#EFEDE8]/40"
                  />
                  <div className="absolute top-3 right-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-[#181818]/90 text-[#F7F7F5] px-3 py-1.5 text-[10px] uppercase tracking-widest font-semibold hover:bg-[#000000]"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="bg-[#181818]/90 text-[#F7F7F5] p-1.5 hover:bg-rose-700"
                      aria-label="Remove uploaded photograph"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {photoMeta && (
                    <div className="absolute bottom-2 left-2 bg-[#181818]/80 text-[#F7F7F5] px-2.5 py-1 text-[10px] font-mono">
                      {photoMeta.width}×{photoMeta.height}px · {photoMeta.sizeKb} KB
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-8 text-center space-y-3 text-[#6B6A66] hover:text-[#181818] transition-colors w-full h-full flex flex-col items-center justify-center"
                >
                  <div className="w-12 h-12 rounded-full border border-[#D8D6D1] flex items-center justify-center bg-[#EFEDE8]/70">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs uppercase tracking-[0.2em] font-bold block text-[#181818]">
                      Click to Upload or Drag & Drop
                    </span>
                    <span className="text-[11px] block">
                      JPG, JPEG, PNG or WEBP · Max {config?.max_file_size_mb ?? 5} MB · Min {minDim}px
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest border border-[#181818] px-4 py-2 text-[#181818] font-semibold">
                    <Upload className="w-3.5 h-3.5" /> Choose Photo
                  </span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileInputChange}
              />
            </div>

            {photoError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{photoError}</span>
              </div>
            )}

            <ul className="grid grid-cols-2 gap-2 text-[11px] text-[#555555]">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Even, bright lighting
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Front-facing posture
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Full or 3/4 body visible
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Minimal clutter behind
              </li>
            </ul>
          </div>

          {/* STEP 2: SELECTED PRODUCT */}
          <div className="bg-[#EFEDE8]/45 border border-[#D8D6D1] p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#777777] font-semibold">
                  STEP 02
                </span>
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-light text-[#181818]">
                  Select an Outfit
                </h2>
                <p className="text-xs text-[#555555]">
                  Pick any shirt, top, jacket, trousers, dress, kurta, or saree from our catalog.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="shrink-0 border border-[#181818] px-3.5 py-2 text-[10px] uppercase tracking-widest font-bold text-[#181818] hover:bg-[#181818] hover:text-[#F7F7F5] transition-colors"
              >
                {selectedProduct ? 'Change' : 'Browse'}
              </button>
            </div>

            {selectedProduct ? (
              <div className="space-y-4 flex-1 flex flex-col">
                <div className="relative aspect-[3/4] w-full bg-[#D8D6D1] overflow-hidden border border-[#D8D6D1] flex items-center justify-center">
                  {selectedProduct.image ? (
                    <img
                      src={selectedProduct.image}
                      alt={selectedProduct.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] uppercase tracking-widest text-[#777777]">
                      No Product Image
                    </span>
                  )}
                  <span className="absolute top-3 left-3 bg-[#181818]/90 text-[#F7F7F5] text-[9px] uppercase tracking-widest px-2.5 py-1 font-semibold">
                    {productClassification.supported
                      ? `GARMENT: ${productClassification.garmentCategory.toUpperCase()}`
                      : 'NOT SUPPORTED'}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-start gap-3">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-[#777777] font-semibold">
                        {selectedProduct.brand} · {selectedProduct.category}
                      </span>
                      <h3 className="font-serif-editorial text-xl text-[#181818]">
                        {selectedProduct.name}
                      </h3>
                    </div>
                    <span className="text-base font-bold text-[#181818] shrink-0">
                      ₹{Number(selectedProduct.price || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {!productClassification.supported && (
                    <div className="mt-2 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Virtual Try-On supports wearable apparel (tops, bottoms, dresses, ethnic
                        wear). Please choose a clothing item.
                      </span>
                    </div>
                  )}

                  {productClassification.supported && (
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[10px] uppercase tracking-widest text-[#6B6A66] font-semibold">
                        Garment Fit Type
                      </label>
                      <select
                        value={garmentCategoryOverride}
                        onChange={(e) => setGarmentCategoryOverride(e.target.value)}
                        className="bg-[#F7F7F5] border border-[#D8D6D1] px-3 py-1.5 text-xs text-[#181818] focus:outline-none focus:border-[#181818]"
                      >
                        <option value="auto">Auto-detect</option>
                        <option value="tops">Tops / Shirts / Jackets</option>
                        <option value="bottoms">Bottoms / Trousers / Jeans</option>
                        <option value="one-pieces">One-Piece / Dress / Saree</option>
                      </select>
                    </div>
                  )}
                </div>

                {onSelectProduct && (
                  <button
                    type="button"
                    onClick={() => onSelectProduct(selectedProduct)}
                    className="text-[10px] uppercase tracking-widest font-semibold text-[#181818] underline underline-offset-4 self-start"
                  >
                    View Full Product Details →
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="aspect-[3/4] w-full border-2 border-dashed border-[#D8D6D1] bg-[#F7F7F5] flex flex-col items-center justify-center p-8 text-center space-y-3 text-[#6B6A66] hover:border-[#181818] hover:text-[#181818] transition-colors"
              >
                <div className="w-12 h-12 rounded-full border border-[#D8D6D1] flex items-center justify-center bg-[#EFEDE8]/70">
                  <Shirt className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs uppercase tracking-[0.2em] font-bold block text-[#181818]">
                    Select a Garment from Catalog
                  </span>
                  <span className="text-[11px] block">
                    Or click &ldquo;AI Try On&rdquo; on any apparel product page
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: PRIVACY CONSENT & GENERATE CTA */}
      {!result && !generating && (
        <div className="bg-[#EFEDE8]/65 border border-[#D8D6D1] p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#181818] shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="text-xs text-[#333333] leading-relaxed">
                {config?.privacy_notice ||
                  'Your uploaded photograph is transmitted securely to our external AI Virtual Try-On provider solely to generate your preview image. Original photographs are not stored permanently or used for model training by STYLE CULTURE.'}
              </p>
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#181818]">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 accent-[#181818]"
                />
                <span>
                  I understand and consent to sending my uploaded photograph to the configured
                  external AI Virtual Try-On provider to generate this preview.
                </span>
              </label>
            </div>
          </div>

          {genError && (
            <div
              className={`p-4 border text-xs flex flex-wrap items-center justify-between gap-3 ${
                genError.code === 'TRYON_QUOTA_EXHAUSTED' || genError.code === 'TRYON_SPACE_UNAVAILABLE'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <span className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="space-y-0.5 block">
                  {genError.code && ERROR_TITLES[genError.code] && (
                    <strong className="block uppercase tracking-wider text-[10px]">
                      {ERROR_TITLES[genError.code]}
                    </strong>
                  )}
                  <span>{genError.message}</span>
                </span>
              </span>
              {canGenerate && genError.code !== 'TRYON_QUOTA_EXHAUSTED' && (
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="border border-current px-3 py-1.5 text-[10px] uppercase tracking-widest font-bold hover:opacity-80"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#D8D6D1]">
            <div className="text-[11px] text-[#555555] space-y-0.5">
              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => onOpenAuth && onOpenAuth('login')}
                  className="inline-flex items-center gap-1.5 text-[#181818] font-semibold underline underline-offset-4"
                >
                  <Lock className="w-3.5 h-3.5" /> Sign in to generate your virtual try-on
                </button>
              ) : config?.configured ? (
                <>
                  <span className="block">
                    Active engine: <strong className="text-[#181818]">{config.provider_label}</strong>
                    {config.is_free_tier && (
                      <span className="ml-2 text-[9px] uppercase tracking-widest px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                        Free Hosted GPU
                      </span>
                    )}
                  </span>
                  {config.usage && (
                    <span className="block text-[10px] text-[#777777]">
                      Rolling 24h: {config.usage.generations_completed} run(s)
                      {config.usage.avg_gpu_seconds ? ` · avg ${config.usage.avg_gpu_seconds}s GPU` : ''}
                      {' '}· Shared free quota resets 24h after first daily use.
                    </span>
                  )}
                </>
              ) : (
                <span>Free Hugging Face ZeroGPU Space pending configuration on backend.</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="bg-[#181818] text-[#F7F7F5] px-8 py-4 text-xs uppercase tracking-[0.22em] font-bold inline-flex items-center gap-2 hover:bg-[#000000] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate My Look</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: GENERATION PROGRESS INDICATOR */}
      {generating && (
        <div className="bg-[#EFEDE8]/60 border border-[#D8D6D1] py-20 px-6 text-center space-y-6">
          <div className="w-16 h-16 mx-auto border-2 border-[#181818] border-t-transparent rounded-full animate-spin" />
          <div className="space-y-2 max-w-md mx-auto">
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold block">
              AI VIRTUAL TRY-ON IN PROGRESS
            </span>
            <h3 className="font-serif-editorial text-3xl font-light text-[#181818]">
              {GENERATION_MESSAGES[loadingMsgIdx]}
            </h3>
            <p className="text-xs text-[#6B6A66]">
              Hosted ZeroGPU requests may wait briefly in the shared GPU queue before rendering
              (typically 20–90 seconds). Please keep this page open.
            </p>
          </div>
        </div>
      )}

      {/* STEP 5: GENERATED RESULT + BEFORE / AFTER COMPARISON */}
      {result && !generating && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#EFEDE8]/60 border border-[#D8D6D1] px-6 py-4">
            <div>
              <span className="text-[10px] uppercase tracking-[0.25em] text-emerald-800 font-bold block">
                GENERATED SUCCESSFULLY · {(result.processing_ms / 1000).toFixed(1)}S
              </span>
              <h2 className="font-serif-editorial text-2xl sm:text-3xl font-light text-[#181818]">
                {result.product?.name}
              </h2>
            </div>

            <div className="flex border border-[#D8D6D1] bg-[#F7F7F5]">
              <button
                type="button"
                onClick={() => setCompareMode('slider')}
                className={`px-3.5 py-2 text-[10px] uppercase tracking-widest font-bold flex items-center gap-1.5 ${
                  compareMode === 'slider' ? 'bg-[#181818] text-[#F7F7F5]' : 'text-[#555555]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> Slider
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('side-by-side')}
                className={`px-3.5 py-2 text-[10px] uppercase tracking-widest font-bold flex items-center gap-1.5 ${
                  compareMode === 'side-by-side' ? 'bg-[#181818] text-[#F7F7F5]' : 'text-[#555555]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" /> Side by Side
              </button>
            </div>
          </div>

          {compareMode === 'slider' ? (
            <div className="max-w-xl mx-auto space-y-3">
              <div className="relative aspect-[3/4] w-full bg-[#EFEDE8] border border-[#D8D6D1] overflow-hidden select-none">
                {/* After (Generated Try-On) */}
                <img
                  src={result.result_image_data_url}
                  alt="AI Virtual Try-On result"
                  className="absolute inset-0 w-full h-full object-contain bg-[#EFEDE8]"
                />
                {/* Before (Original Photo clipped) */}
                {photoPreview && (
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                  >
                    <img
                      src={photoPreview}
                      alt="Original uploaded photograph"
                      className="w-full h-full object-contain bg-[#EFEDE8]"
                    />
                  </div>
                )}
                {/* Divider Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#181818] pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                />
                <span className="absolute top-3 left-3 bg-[#181818]/80 text-[#F7F7F5] text-[9px] uppercase tracking-widest px-2.5 py-1 font-semibold">
                  Before
                </span>
                <span className="absolute top-3 right-3 bg-[#181818]/80 text-[#F7F7F5] text-[9px] uppercase tracking-widest px-2.5 py-1 font-semibold">
                  Try-On
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sliderPos}
                  onChange={(e) => setSliderPos(Number(e.target.value))}
                  aria-label="Before and after comparison slider"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />
              </div>
              <p className="text-center text-[10px] uppercase tracking-widest text-[#777777]">
                Drag left or right to compare original vs virtual try-on
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border border-[#D8D6D1] bg-[#EFEDE8]/40 p-3 space-y-2">
                <span className="text-[10px] uppercase tracking-widest font-bold text-[#6B6A66] block">
                  Original Photograph
                </span>
                <div className="aspect-[3/4] bg-[#F7F7F5] overflow-hidden">
                  {photoPreview && (
                    <img src={photoPreview} alt="Original photograph" className="w-full h-full object-contain" />
                  )}
                </div>
              </div>
              <div className="border border-[#181818] bg-[#EFEDE8]/40 p-3 space-y-2">
                <span className="text-[10px] uppercase tracking-widest font-bold text-[#181818] block">
                  AI Virtual Try-On
                </span>
                <div className="aspect-[3/4] bg-[#F7F7F5] overflow-hidden">
                  <img
                    src={result.result_image_data_url}
                    alt="Generated virtual try-on"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="bg-[#EFEDE8]/60 border border-[#D8D6D1] p-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDownloadResult}
                className="bg-[#181818] text-[#F7F7F5] px-6 py-3 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#000000]"
              >
                <Download className="w-4 h-4" /> Download Image
              </button>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setPickerOpen(true);
                }}
                className="border border-[#181818] text-[#181818] px-5 py-3 text-xs uppercase tracking-widest font-bold hover:bg-[#181818] hover:text-[#F7F7F5] transition-colors"
              >
                Try Another Outfit
              </button>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  fileInputRef.current?.click();
                }}
                className="border border-[#D8D6D1] bg-[#F7F7F5] text-[#181818] px-5 py-3 text-xs uppercase tracking-widest font-semibold hover:border-[#181818]"
              >
                Change Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  handleGenerate();
                }}
                className="border border-[#D8D6D1] bg-[#F7F7F5] text-[#181818] px-5 py-3 text-xs uppercase tracking-widest font-semibold inline-flex items-center gap-1.5 hover:border-[#181818]"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Generate Another Look
              </button>
            </div>

            <button
              type="button"
              onClick={handleDeleteResult}
              className="text-[11px] uppercase tracking-widest text-rose-700 font-semibold inline-flex items-center gap-1.5 hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Result
            </button>
          </div>

          <p className="text-[11px] text-[#6B6A66] text-center">
            {result.privacy_note} · Powered by {result.provider} ({result.model_used}).
          </p>
        </div>
      )}

      {/* CATALOG PICKER MODAL */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/70 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="bg-[#F7F7F5] border border-[#D8D6D1] w-full max-w-4xl max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#D8D6D1] flex items-center justify-between gap-4">
              <div>
                <h3 className="font-serif-editorial text-2xl font-light text-[#181818]">
                  Choose an Outfit from Catalog
                </h3>
                <p className="text-[11px] text-[#6B6A66]">
                  Live STYLE CULTURE products fetched from PostgreSQL
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-2 text-[#6B6A66] hover:text-[#181818]"
                aria-label="Close outfit picker"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#D8D6D1] flex flex-wrap gap-3 items-center bg-[#EFEDE8]/40">
              <div className="flex-1 min-w-[200px] relative">
                <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadPickerProducts(pickerSearch, pickerCategory);
                  }}
                  placeholder="Search shirts, dresses, jackets, kurtas..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[#F7F7F5] border border-[#D8D6D1] focus:outline-none focus:border-[#181818]"
                />
              </div>
              <select
                value={pickerCategory}
                onChange={(e) => setPickerCategory(e.target.value)}
                className="px-3 py-2 text-xs bg-[#F7F7F5] border border-[#D8D6D1] focus:outline-none focus:border-[#181818]"
              >
                <option value="all">All Categories</option>
                <option value="mens-clothing">Men&apos;s Clothing</option>
                <option value="womens-clothing">Women&apos;s Clothing</option>
                <option value="ethnic-traditional-wear">Ethnic &amp; Traditional</option>
                <option value="winter-wear">Winter Wear</option>
                <option value="sportswear-activewear">Sportswear</option>
              </select>
              <button
                type="button"
                onClick={() => loadPickerProducts(pickerSearch, pickerCategory)}
                className="bg-[#181818] text-[#F7F7F5] px-4 py-2 text-[10px] uppercase tracking-widest font-bold"
              >
                Search
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {pickerLoading ? (
                <div className="py-12 text-center text-xs uppercase tracking-widest text-[#777777]">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Loading catalog...
                </div>
              ) : pickerError ? (
                <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {pickerError}
                </div>
              ) : pickerProducts.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#6B6A66]">
                  No products found. Try a different search term or category.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {pickerProducts.map((item) => {
                    const cls = classifyProductForTryOn(item);
                    return (
                      <button
                        key={item.id ?? item.sku}
                        type="button"
                        onClick={() => handleSelectCatalogItem(item)}
                        className="text-left border border-[#D8D6D1] bg-[#F7F7F5] hover:border-[#181818] transition-colors overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[3/4] bg-[#D8D6D1] relative overflow-hidden">
                          {item.image && (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          )}
                          <span
                            className={`absolute top-2 left-2 text-[8px] uppercase tracking-wider px-1.5 py-0.5 font-bold ${
                              cls.supported
                                ? 'bg-[#181818]/85 text-[#F7F7F5]'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            {cls.supported ? cls.garmentCategory : 'Non-apparel'}
                          </span>
                        </div>
                        <div className="p-2.5 space-y-0.5 flex-1">
                          <span className="text-[9px] uppercase tracking-wider text-[#777777] block truncate">
                            {item.brand}
                          </span>
                          <span className="text-[11px] font-semibold text-[#181818] line-clamp-1 block">
                            {item.name}
                          </span>
                          <span className="text-xs font-bold text-[#000000] block">
                            ₹{Number(item.price || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
