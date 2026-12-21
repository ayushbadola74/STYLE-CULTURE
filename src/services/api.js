// STYLE CULTURE Central Scalable Marketplace & AI Stylist API Service Layer
// All live catalog, collection, storefront, budget, and AI styling calls go strictly through FastAPI.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { apiRequest } from './apiClient';

export const INR_CONVERSION_RATE = 85;

// Preserved helper exports for backwards compatibility
export const convertToINR = (usdPrice) => {
  if (!usdPrice) return 0;
  return Math.round((usdPrice * INR_CONVERSION_RATE) / 10) * 10;
};
export const FASHION_CATEGORIES = [];

// Normalize FastAPI ProductResponse schema (handles Decimal values serialized as JSON strings)
export const normalizeProduct = (item) => {
  if (!item) return null;

  const sortedImages = Array.isArray(item.images)
    ? [...item.images].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    : [];
  const primaryImageObj = sortedImages.find((img) => img.is_primary) || sortedImages[0] || null;
  const imageUrls = sortedImages.map((img) => img.image_url).filter(Boolean);

  const variants = Array.isArray(item.variants)
    ? item.variants.map((v) => ({
        ...v,
        price: Number(v.price ?? 0),
        discount_percentage: Number(v.discount_percentage ?? 0),
        stock_quantity: Number(v.stock_quantity ?? 0),
      }))
    : [];

  const inventoryItems = Array.isArray(item.inventory_items) ? item.inventory_items : [];
  let totalStock = null;
  if (variants.length > 0) {
    totalStock = variants
      .filter((v) => v.is_active !== false)
      .reduce((sum, v) => sum + Number(v.stock_quantity ?? 0), 0);
  } else if (inventoryItems.length > 0) {
    totalStock = inventoryItems.reduce((sum, inv) => sum + Number(inv.quantity_available ?? 0), 0);
  }

  const numericPrice = item.price !== null && item.price !== undefined ? Number(item.price) : 0;
  const numericDiscount =
    item.discount_percentage !== null && item.discount_percentage !== undefined
      ? Number(item.discount_percentage)
      : 0;
  const numericRating =
    item.rating !== null && item.rating !== undefined ? Number(item.rating) : null;

  return {
    id: item.id,
    sku: item.sku,
    external_id: item.external_id || null,
    product_id: item.external_id || item.sku || String(item.id),
    name: item.name,
    brand: item.brand,
    brand_id: item.brand_id || null,
    category: item.category?.name || 'Uncategorized',
    category_slug: item.category?.slug || null,
    category_id: item.category_id,
    price: Number.isFinite(numericPrice) ? numericPrice : 0,
    currency: item.currency || 'INR',
    discountPercentage: Number.isFinite(numericDiscount) ? numericDiscount : 0,
    rating: numericRating !== null && Number.isFinite(numericRating) ? numericRating : null,
    stock: totalStock,
    variants,
    inventory_items: inventoryItems,
    specifications:
      item.specifications && typeof item.specifications === 'object' ? item.specifications : null,
    description: item.description || '',
    image: primaryImageObj?.image_url || imageUrls[0] || null,
    images: imageUrls,
    color: item.color || null,
    style: item.style || null,
    gender: item.gender || null,
    occasions: Array.isArray(item.occasions) ? item.occasions : [],
    sizes: Array.isArray(item.sizes) ? item.sizes : [],
    whySuits: item.why_suits || null,
    affiliate_url: item.affiliate_url || null,
    is_trending: Boolean(item.is_trending),
    is_best_seller: Boolean(item.is_best_seller),
    is_featured: Boolean(item.is_featured),
    popularity_score: Number(item.popularity_score ?? 0),
    is_demo: Boolean(item.is_demo),
    is_active: item.is_active !== false,
  };
};

// 1. Public Categories, Brands, Collections, Facets, Storefront
export const getCategories = async ({ signal } = {}) => {
  const data = await apiRequest('/api/categories', { method: 'GET', signal });
  return Array.isArray(data) ? data : [];
};

export const getBrands = async ({ signal } = {}) => {
  const data = await apiRequest('/api/brands', { method: 'GET', signal });
  return Array.isArray(data) ? data : [];
};

export const getCollections = async ({ featured, signal } = {}) => {
  const query = {};
  if (featured === true || featured === false) query.featured = String(featured);
  const data = await apiRequest('/api/collections', { method: 'GET', query, signal });
  return Array.isArray(data) ? data : [];
};

export const getCollectionBySlug = async (slug, { limit = 20, offset = 0, signal } = {}) => {
  const data = await apiRequest(`/api/collections/${encodeURIComponent(slug)}`, {
    method: 'GET',
    query: { limit, offset },
    signal,
  });
  return {
    collection: data?.collection || null,
    items: Array.isArray(data?.items) ? data.items.map(normalizeProduct).filter(Boolean) : [],
    total: Number(data?.total ?? 0),
    limit: Number(data?.limit ?? limit),
    offset: Number(data?.offset ?? offset),
  };
};

export const getCatalogFacets = async ({ signal } = {}) => {
  return apiRequest('/api/catalog/facets', { method: 'GET', signal });
};

export const getStorefront = async ({ signal } = {}) => {
  const data = await apiRequest('/api/storefront', { method: 'GET', signal });
  const sections = Array.isArray(data?.sections)
    ? data.sections.map((sec) => ({
        ...sec,
        products: Array.isArray(sec.products)
          ? sec.products.map(normalizeProduct).filter(Boolean)
          : [],
        collections: Array.isArray(sec.collections) ? sec.collections : [],
      }))
    : [];
  return {
    sections,
    total_active_products: Number(data?.total_active_products ?? 0),
    total_active_collections: Number(data?.total_active_collections ?? 0),
  };
};

// 2. Paginated, filtered, sorted products (GET /api/products)
export const getProducts = async (paramsOrLimit = {}, legacyOffset = 0) => {
  const params =
    typeof paramsOrLimit === 'number'
      ? { limit: paramsOrLimit, offset: legacyOffset }
      : paramsOrLimit || {};

  const {
    category,
    brand,
    collection,
    search,
    minPrice,
    min_price,
    maxPrice,
    max_price,
    size,
    color,
    occasion,
    style,
    gender,
    onSale,
    on_sale,
    inStock,
    in_stock,
    sort,
    limit = 12,
    offset = 0,
    page,
    signal,
  } = params;

  const query = {
    limit,
    offset,
    sort: sort || 'recommended',
  };

  if (page) query.page = page;
  if (category && category !== 'all' && category.toUpperCase() !== 'VIEW ALL') {
    query.category = category;
  }
  if (brand && brand !== 'all') query.brand = brand;
  if (collection && collection !== 'all') query.collection = collection;
  if (search && search.trim()) query.search = search.trim();
  const effMin = min_price !== undefined ? min_price : minPrice;
  if (effMin !== undefined && effMin !== null && effMin !== '') query.min_price = effMin;
  const effMax = max_price !== undefined ? max_price : maxPrice;
  if (effMax !== undefined && effMax !== null && effMax !== '') query.max_price = effMax;
  if (size && size !== 'all') query.size = size;
  if (color && color !== 'all') query.color = color;
  if (occasion && occasion !== 'all') query.occasion = occasion;
  if (style && style.trim() && style.toLowerCase() !== 'all') query.style = style.trim();
  if (gender && gender.trim() && gender.toLowerCase() !== 'all') query.gender = gender.trim();
  if (onSale || on_sale) query.on_sale = 'true';
  if (inStock || in_stock) query.in_stock = 'true';

  const data = await apiRequest('/api/products', { method: 'GET', query, signal });
  const items = Array.isArray(data?.items) ? data.items.map(normalizeProduct).filter(Boolean) : [];

  return {
    items,
    products: items,
    total: Number(data?.total ?? items.length),
    limit: Number(data?.limit ?? limit),
    offset: Number(data?.offset ?? offset),
  };
};

export const getProductsByCategory = (category, limit = 12, offset = 0, extra = {}) =>
  getProducts({ ...extra, category, limit, offset });

export const searchProducts = (query, extra = {}) => {
  if (!query || !query.trim()) return getProducts({ ...extra });
  return getProducts({ ...extra, search: query.trim() });
};

export const getProductById = async (productIdentifier, { signal } = {}) => {
  if (productIdentifier === undefined || productIdentifier === null || productIdentifier === '') {
    throw new Error('Product identifier is required.');
  }
  const data = await apiRequest(
    `/api/products/${encodeURIComponent(String(productIdentifier))}`,
    { method: 'GET', signal }
  );
  return normalizeProduct(data);
};

export const getRelatedProducts = async (productIdentifier, { limit = 4, signal } = {}) => {
  if (productIdentifier === undefined || productIdentifier === null || productIdentifier === '') {
    return [];
  }
  const data = await apiRequest(
    `/api/products/${encodeURIComponent(String(productIdentifier))}/related`,
    { method: 'GET', query: { limit }, signal }
  );
  return Array.isArray(data) ? data.map(normalizeProduct).filter(Boolean) : [];
};

// 3. Google Gemini AI Stylist (POST /api/style/recommend)
export const generateAIRecommendation = async (
  userPreferences,
  { photoFile = null, signal = undefined } = {}
) => {
  const payload = {
    budget: Number(userPreferences.budget) || 5000,
    style: userPreferences.style || 'Smart Casual',
    occasion: userPreferences.occasion || 'Dinner',
  };

  if (userPreferences.gender) payload.gender = userPreferences.gender;
  if (userPreferences.height) payload.height = Number(userPreferences.height);
  if (userPreferences.body_shape) payload.body_shape = userPreferences.body_shape;
  if (userPreferences.skin_tone) payload.skin_tone = userPreferences.skin_tone;
  if (userPreferences.size) payload.size = userPreferences.size;
  if (Array.isArray(userPreferences.preferred_colors) && userPreferences.preferred_colors.length > 0) {
    payload.preferred_colors = userPreferences.preferred_colors;
  }
  if (userPreferences.notes && userPreferences.notes.trim()) {
    payload.notes = userPreferences.notes.trim();
  }

  let hasSession = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      hasSession = Boolean(data?.session?.access_token);
    } catch {
      hasSession = false;
    }
  }

  let body;
  if (photoFile) {
    const formData = new FormData();
    formData.append('preferences', JSON.stringify(payload));
    formData.append('photo', photoFile);
    body = formData;
  } else {
    body = payload;
  }

  return apiRequest('/api/style/recommend', {
    method: 'POST',
    body,
    auth: hasSession,
    timeoutMs: 40000,
    signal,
  });
};

// 4. Deterministic Budget Outfit Builder (POST /api/budget/build)
export const buildBudgetOutfits = async (params = {}, { signal } = {}) => {
  const payload = {
    budget: Number(params.budget),
    variant_offset: Number(params.variant_offset || 0),
  };

  if (params.occasion && params.occasion.trim()) payload.occasion = params.occasion.trim();
  if (params.style && params.style.trim()) payload.style = params.style.trim();
  if (params.gender && params.gender.trim() && params.gender.toLowerCase() !== 'all') {
    payload.gender = params.gender.trim();
  }
  if (Array.isArray(params.preferred_colors) && params.preferred_colors.length > 0) {
    payload.preferred_colors = params.preferred_colors;
  }
  if (Array.isArray(params.required_categories) && params.required_categories.length > 0) {
    payload.required_categories = params.required_categories;
  }

  return apiRequest('/api/budget/build', {
    method: 'POST',
    body: payload,
    signal,
  });
};

// 5. AI Virtual Try-On (dedicated image-to-image provider via FastAPI)
const TRYON_ONE_PIECE_KW = [
  'dress', 'saree', 'sari', 'jumpsuit', 'gown', 'suit', 'lehenga', 'co-ord', 'coord', 'romper', 'kaftan', 'anarkali',
];
const TRYON_BOTTOM_KW = [
  'jean', 'trouser', 'pant', 'short', 'skirt', 'jogger', 'chino', 'legging', 'cargo', 'slack', 'palazzo', 'dhoti',
];
const TRYON_TOP_KW = [
  'shirt', 't-shirt', 'tshirt', 'tee', 'top', 'blouse', 'jacket', 'coat', 'hoodie', 'sweatshirt',
  'sweater', 'pullover', 'cardigan', 'blazer', 'kurta', 'sherwani', 'tunic', 'knitwear', 'winter', 'outerwear', 'polo', 'vest',
];
const TRYON_UNSUPPORTED_KW = [
  'watch', 'jewel', 'necklace', 'earring', 'bracelet', 'ring', 'bag', 'backpack', 'wallet', 'belt',
  'sunglass', 'eyewear', 'perfume', 'beauty', 'cosmetic', 'cap', 'hat', 'scarf', 'sock', 'shoe',
  'sneaker', 'boot', 'loafer', 'heel', 'sandal', 'footwear', 'accessor',
];

const matchesWholeWord = (text, keywords) =>
  keywords.some((kw) => new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:e?s)?\\b`, 'i').test(text));

export const classifyProductForTryOn = (product) => {
  const hay = `${product?.category || ''} ${product?.name || ''}`.toLowerCase();
  if (
    matchesWholeWord(hay, TRYON_UNSUPPORTED_KW) &&
    !matchesWholeWord(hay, ['shirt', 'dress', 'jacket', 'trouser', 'jean', 'kurta', 'saree', 'hoodie', 'blazer', 'sweater', 'coat', 'top'])
  ) {
    return { garmentCategory: 'auto', supported: false };
  }
  if (matchesWholeWord(hay, TRYON_ONE_PIECE_KW)) {
    return { garmentCategory: 'one-pieces', supported: true };
  }
  if (matchesWholeWord(hay, TRYON_BOTTOM_KW)) {
    return { garmentCategory: 'bottoms', supported: true };
  }
  if (matchesWholeWord(hay, TRYON_TOP_KW)) {
    return { garmentCategory: 'tops', supported: true };
  }
  if (matchesWholeWord(hay, TRYON_UNSUPPORTED_KW)) {
    return { garmentCategory: 'auto', supported: false };
  }
  return { garmentCategory: 'auto', supported: true };
};

export const getTryOnConfig = async ({ signal } = {}) => {
  return apiRequest('/api/tryon/config', { method: 'GET', signal });
};

export const generateVirtualTryOn = async ({
  photoFile,
  productId,
  garmentCategory = 'auto',
  consentExternalAi = false,
  signal = undefined,
}) => {
  const formData = new FormData();
  formData.append('photo', photoFile);
  formData.append('product_id', String(productId));
  formData.append('garment_category', garmentCategory);
  formData.append('consent_external_ai', consentExternalAi ? 'true' : 'false');

  return apiRequest('/api/tryon/generate', {
    method: 'POST',
    body: formData,
    auth: true,
    timeoutMs: 110000,
    signal,
  });
};

export const deleteTryOnResult = async (jobId) => {
  return apiRequest(`/api/tryon/results/${encodeURIComponent(jobId)}`, {
    method: 'DELETE',
    auth: true,
  });
};
