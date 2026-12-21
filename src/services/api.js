// STYLE CULTURE Central Catalog & AI Stylist API Service Layer
// All live catalog and AI styling calls go strictly through the FastAPI backend.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { apiRequest } from './apiClient';

export const INR_CONVERSION_RATE = 85;

// Preserved helper export for backwards compatibility
export const convertToINR = (usdPrice) => {
  if (!usdPrice) return 0;
  return Math.round((usdPrice * INR_CONVERSION_RATE) / 10) * 10;
};

// Preserved constant export for backwards compatibility (catalog UI loads live categories from /api/categories)
export const FASHION_CATEGORIES = [];

// Normalize FastAPI ProductResponse schema (handles Decimal values serialized as JSON strings)
export const normalizeProduct = (item) => {
  if (!item) return null;

  const sortedImages = Array.isArray(item.images)
    ? [...item.images].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    : [];
  const primaryImageObj = sortedImages.find((img) => img.is_primary) || sortedImages[0] || null;
  const imageUrls = sortedImages.map((img) => img.image_url).filter(Boolean);

  const inventoryItems = Array.isArray(item.inventory_items) ? item.inventory_items : [];
  const hasInventoryData = inventoryItems.length > 0;
  const totalStock = hasInventoryData
    ? inventoryItems.reduce((sum, inv) => sum + Number(inv.quantity_available ?? 0), 0)
    : null;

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
    category: item.category?.name || 'Uncategorized',
    category_slug: item.category?.slug || null,
    category_id: item.category_id,
    price: Number.isFinite(numericPrice) ? numericPrice : 0,
    currency: item.currency || 'INR',
    discountPercentage: Number.isFinite(numericDiscount) ? numericDiscount : 0,
    rating: numericRating !== null && Number.isFinite(numericRating) ? numericRating : null,
    stock: totalStock,
    inventory_items: inventoryItems,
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
    is_active: item.is_active !== false,
  };
};

// 1. Fetch active categories from FastAPI (GET /api/categories)
export const getCategories = async ({ signal } = {}) => {
  const data = await apiRequest('/api/categories', { method: 'GET', signal });
  return Array.isArray(data) ? data : [];
};

// 2. Fetch paginated, filtered, sorted products from FastAPI (GET /api/products)
export const getProducts = async (paramsOrLimit = {}, legacyOffset = 0) => {
  const params =
    typeof paramsOrLimit === 'number'
      ? { limit: paramsOrLimit, offset: legacyOffset }
      : paramsOrLimit || {};

  const {
    category,
    search,
    maxPrice,
    max_price,
    style,
    gender,
    sort,
    limit = 12,
    offset = 0,
    signal,
  } = params;

  const query = {
    limit,
    offset,
    sort: sort || 'recommended',
  };

  if (category && category !== 'all' && category.toUpperCase() !== 'VIEW ALL') {
    query.category = category;
  }
  if (search && search.trim()) {
    query.search = search.trim();
  }
  const effectiveMaxPrice = max_price !== undefined ? max_price : maxPrice;
  if (effectiveMaxPrice !== undefined && effectiveMaxPrice !== null && effectiveMaxPrice !== '') {
    query.max_price = effectiveMaxPrice;
  }
  if (style && style.trim() && style.toLowerCase() !== 'all') {
    query.style = style.trim();
  }
  if (gender && gender.trim() && gender.toLowerCase() !== 'all') {
    query.gender = gender.trim();
  }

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

// 3. Fetch products by category name or slug
export const getProductsByCategory = (category, limit = 12, offset = 0, extra = {}) =>
  getProducts({ ...extra, category, limit, offset });

// 4. Search products via backend query
export const searchProducts = (query, extra = {}) => {
  if (!query || !query.trim()) {
    return getProducts({ ...extra });
  }
  return getProducts({ ...extra, search: query.trim() });
};

// 5. Fetch single product detail from FastAPI (GET /api/products/{product_identifier})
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

// 6. Generate real Google Gemini outfit recommendation via FastAPI (POST /api/style/recommend)
// Sends Authorization header automatically when the user is signed in (guest styling stays supported).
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

// 7. Build deterministic balanced outfits from real PostgreSQL products (POST /api/budget/build)
export const buildBudgetOutfits = async (params = {}, { signal } = {}) => {
  const payload = {
    budget: Number(params.budget),
    variant_offset: Number(params.variant_offset || 0),
  };

  if (params.occasion && params.occasion.trim()) {
    payload.occasion = params.occasion.trim();
  }
  if (params.style && params.style.trim()) {
    payload.style = params.style.trim();
  }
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
