// STYLE CULTURE Central Catalog API Service Layer
// Live marketplace/catalog endpoints are backed by the FastAPI + PostgreSQL API.
// Authenticated requests share the same apiClient (Supabase Bearer token support).

import { apiRequest } from './apiClient';

export const INR_CONVERSION_RATE = 85;

// Preserved helper export (used by legacy AI Stylist compatibility block and re-exports)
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
// Supports both getProducts({ category, search, maxPrice, style, gender, sort, limit, offset, signal })
// and legacy positional getProducts(limit, offset).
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
    products: items, // Convenience alias matching existing callers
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

// ---------------------------------------------------------------------------
// Legacy AI Stylist Compatibility Block
// Strictly preserved so src/pages/AIStylist.jsx keeps working unchanged during Phase 3.
// Scheduled for backend /api/style/recommend integration in Phase 4.
// ---------------------------------------------------------------------------
async function fetchLegacyDummyJsonCategory(category) {
  const res = await fetch(`https://dummyjson.com/products/category/${category}?limit=20&skip=0`);
  if (!res.ok) throw new Error('Category API request failed');
  const data = await res.json();
  return {
    products: (data.products || []).map((item) => {
      let categoryName = 'Apparel';
      if (['mens-shirts', 'tops'].includes(item.category)) categoryName = 'Shirts';
      else if (['mens-shoes', 'womens-shoes'].includes(item.category)) categoryName = 'Shoes';
      else if (['mens-watches', 'womens-watches'].includes(item.category)) categoryName = 'Watches';
      return {
        id: item.id,
        product_id: `dj_${item.id}`,
        name: item.title,
        brand: item.brand || 'STYLE CULTURE SELECT',
        category: categoryName,
        api_category: item.category,
        price: convertToINR(item.price),
        rating: item.rating || 4.5,
        image: item.thumbnail || (item.images && item.images[0]) || null,
        color: item.category.includes('mens') ? 'Black / Dark' : 'Ivory / Beige',
      };
    }),
  };
}

export const generateAIRecommendation = async (userPreferences) => {
  const budget = Number(userPreferences.budget) || 5000;
  const style = userPreferences.style || 'Smart Casual';
  const occasion = userPreferences.occasion || 'Dinner';

  try {
    const [shirtsData, shoesData, watchesData, topsData] = await Promise.all([
      fetchLegacyDummyJsonCategory('mens-shirts').catch(() => ({ products: [] })),
      fetchLegacyDummyJsonCategory('mens-shoes').catch(() => ({ products: [] })),
      fetchLegacyDummyJsonCategory('mens-watches').catch(() => ({ products: [] })),
      fetchLegacyDummyJsonCategory('tops').catch(() => ({ products: [] })),
    ]);

    const tops = [...shirtsData.products, ...topsData.products];
    const footwear = shoesData.products;
    const accessories = watchesData.products;

    let bestOutfit = null;
    let maxSpend = -1;

    for (const top of tops) {
      for (const shoe of footwear) {
        const corePrice = top.price + shoe.price;
        if (corePrice <= budget) {
          const remaining = budget - corePrice;
          const validAccs = accessories.filter((a) => a.price <= remaining);

          const selectedItems = [top, shoe];
          if (validAccs.length > 0) {
            validAccs.sort((a, b) => b.price - a.price);
            selectedItems.push(validAccs[0]);
          }

          const total = selectedItems.reduce((sum, item) => sum + item.price, 0);
          if (total > maxSpend) {
            maxSpend = total;
            bestOutfit = {
              outfit_id: `outfit_${Date.now()}`,
              look_name: `${style} Edit`,
              occasion,
              products: selectedItems,
              total,
              budget,
              saving: budget - total,
              ai_insights: {
                recommended_colors: [top.color, shoe.color],
                styling_advice: `Curated live from catalog API for your ${userPreferences.body_shape || 'Athletic'} build and ${userPreferences.skin_tone || 'Wheatish'} undertones. Seamlessly balances visual aesthetics under ₹${budget.toLocaleString('en-IN')}.`,
              },
            };
          }
        }
      }
    }

    if (bestOutfit) return bestOutfit;
  } catch (err) {
    console.warn('Error running live API outfit recommendation:', err);
  }

  return {
    outfit_id: `outfit_${Date.now()}`,
    look_name: `${style} Edit`,
    occasion,
    products: [],
    total: 0,
    budget,
    saving: budget,
    ai_insights: {
      styling_advice:
        'Try increasing your budget target slightly to build a complete look with available items.',
    },
  };
};
