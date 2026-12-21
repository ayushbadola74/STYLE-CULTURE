// STYLE CULTURE Central API Service Layer
// Integrates live DummyJSON Products API with INR Currency Conversion & Caching

export const INR_CONVERSION_RATE = 85;

// Central conversion function: converts USD API price to INR ₹ rounded to nearest ₹10
export const convertToINR = (usdPrice) => {
  if (!usdPrice) return 0;
  return Math.round((usdPrice * INR_CONVERSION_RATE) / 10) * 10;
};

// Available DummyJSON fashion categories
export const FASHION_CATEGORIES = [
  { id: 'all', label: 'VIEW ALL', apiCategory: null },
  { id: 'mens-shirts', label: 'Men Shirts', apiCategory: 'mens-shirts', group: 'Men' },
  { id: 'mens-shoes', label: 'Men Shoes', apiCategory: 'mens-shoes', group: 'Men' },
  { id: 'mens-watches', label: 'Men Watches', apiCategory: 'mens-watches', group: 'Men' },
  { id: 'tops', label: 'Women Tops', apiCategory: 'tops', group: 'Women' },
  { id: 'womens-dresses', label: 'Women Dresses', apiCategory: 'womens-dresses', group: 'Women' },
  { id: 'womens-shoes', label: 'Women Shoes', apiCategory: 'womens-shoes', group: 'Women' },
  { id: 'womens-bags', label: 'Women Bags', apiCategory: 'womens-bags', group: 'Women' },
  { id: 'womens-jewellery', label: 'Women Jewellery', apiCategory: 'womens-jewellery', group: 'Women' },
  { id: 'womens-watches', label: 'Women Watches', apiCategory: 'womens-watches', group: 'Women' },
  { id: 'sunglasses', label: 'Sunglasses', apiCategory: 'sunglasses', group: 'Accessories' },
  { id: 'beauty', label: 'Beauty & Grooming', apiCategory: 'beauty', group: 'Grooming' },
  { id: 'fragrances', label: 'Fragrances', apiCategory: 'fragrances', group: 'Grooming' }
];

// Product Schema Normalizer
export const normalizeProduct = (item) => {
  const priceINR = convertToINR(item.price);
  
  let categoryName = "Apparel";
  if (["mens-shirts", "tops"].includes(item.category)) categoryName = "Shirts";
  else if (["mens-shoes", "womens-shoes"].includes(item.category)) categoryName = "Shoes";
  else if (["mens-watches", "womens-watches"].includes(item.category)) categoryName = "Watches";
  else if (["womens-bags"].includes(item.category)) categoryName = "Bags";
  else if (["womens-jewellery", "sunglasses"].includes(item.category)) categoryName = "Accessories";
  else if (["womens-dresses"].includes(item.category)) categoryName = "Dresses";
  else if (["beauty", "fragrances"].includes(item.category)) categoryName = "Grooming";

  return {
    id: item.id,
    product_id: `dj_${item.id}`,
    name: item.title,
    brand: item.brand || "STYLE CULTURE SELECT",
    category: categoryName,
    api_category: item.category,
    price: priceINR,
    usd_price: item.price,
    discountPercentage: item.discountPercentage || 0,
    rating: item.rating || 4.5,
    stock: item.stock || 20,
    description: item.description || "Curated fashion apparel designed for style and budget alignment.",
    image: item.thumbnail || (item.images && item.images[0]) || "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?q=80&w=800&auto=format&fit=crop",
    images: item.images || [item.thumbnail],
    color: item.category.includes("mens") ? "Black / Dark" : "Ivory / Beige",
    style: item.category.includes("mens") ? "Smart Casual" : "Minimal",
    occasion: ["Casual", "Dinner", "College", "Office"],
    whySuits: `Recommended for clean silhouette lines and understated color contrast.`
  };
};

// In-memory frontend cache for API responses
const apiCache = new Map();

// 1. Fetch Paginated Products (all fashion categories)
export const getProducts = async (limit = 20, skip = 0) => {
  const cacheKey = `products_${limit}_${skip}`;
  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  try {
    const res = await fetch(`https://dummyjson.com/products?limit=${limit}&skip=${skip}`);
    if (!res.ok) throw new Error("API request failed");
    const data = await res.json();
    
    // Filter to fashion-related categories
    const fashionCatIds = FASHION_CATEGORIES.map(c => c.apiCategory).filter(Boolean);
    const fashionProducts = data.products
      .filter(p => fashionCatIds.includes(p.category) || p.category.includes('mens') || p.category.includes('womens') || p.category.includes('tops') || p.category.includes('shoes') || p.category.includes('sunglasses') || p.category.includes('fragrances'))
      .map(normalizeProduct);

    const result = {
      products: fashionProducts.length > 0 ? fashionProducts : data.products.map(normalizeProduct),
      total: data.total,
      limit: data.limit,
      skip: data.skip
    };

    apiCache.set(cacheKey, result);
    return result;
  } catch (error) {
    console.error("Error fetching getProducts:", error);
    throw error;
  }
};

// 2. Fetch Products By Category
export const getProductsByCategory = async (category, limit = 20, skip = 0) => {
  const cacheKey = `category_${category}_${limit}_${skip}`;
  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  try {
    const res = await fetch(`https://dummyjson.com/products/category/${category}?limit=${limit}&skip=${skip}`);
    if (!res.ok) throw new Error("Category API request failed");
    const data = await res.json();

    const result = {
      products: data.products.map(normalizeProduct),
      total: data.total,
      limit: data.limit,
      skip: data.skip
    };

    apiCache.set(cacheKey, result);
    return result;
  } catch (error) {
    console.error(`Error fetching category ${category}:`, error);
    throw error;
  }
};

// 3. Search Products
export const searchProducts = async (query) => {
  if (!query || !query.trim()) return { products: [] };
  const cacheKey = `search_${query.trim().toLowerCase()}`;
  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  try {
    const res = await fetch(`https://dummyjson.com/products/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error("Search API request failed");
    const data = await res.json();

    const result = {
      products: data.products.map(normalizeProduct),
      total: data.total
    };

    apiCache.set(cacheKey, result);
    return result;
  } catch (error) {
    console.error(`Error searching products query ${query}:`, error);
    throw error;
  }
};

// 4. Get Product Details By ID
export const getProductById = async (id) => {
  const cacheKey = `product_${id}`;
  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  try {
    const res = await fetch(`https://dummyjson.com/products/${id}`);
    if (!res.ok) throw new Error("Product Details API request failed");
    const data = await res.json();
    const result = normalizeProduct(data);
    apiCache.set(cacheKey, result);
    return result;
  } catch (error) {
    console.error(`Error fetching product details id ${id}:`, error);
    throw error;
  }
};

// 5. Dynamic AI Recommendation & Budget Optimizer on Live API Data
export const generateAIRecommendation = async (userPreferences) => {
  const budget = Number(userPreferences.budget) || 5000;
  const style = userPreferences.style || "Smart Casual";
  const occasion = userPreferences.occasion || "Dinner";

  try {
    // Fetch multiple fashion categories concurrently to build complete outfit
    const [shirtsData, shoesData, watchesData, topsData] = await Promise.all([
      getProductsByCategory('mens-shirts').catch(() => ({ products: [] })),
      getProductsByCategory('mens-shoes').catch(() => ({ products: [] })),
      getProductsByCategory('mens-watches').catch(() => ({ products: [] })),
      getProductsByCategory('tops').catch(() => ({ products: [] }))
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
          const validAccs = accessories.filter(a => a.price <= remaining);
          
          let selectedItems = [top, shoe];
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
              occasion: occasion,
              products: selectedItems,
              total: total,
              budget: budget,
              saving: budget - total,
              ai_insights: {
                recommended_colors: [top.color, shoe.color],
                styling_advice: `Curated live from catalog API for your ${userPreferences.body_shape || 'Athletic'} build and ${userPreferences.skin_tone || 'Wheatish'} undertones. Seamlessly balances visual aesthetics under ₹${budget.toLocaleString('en-IN')}.`
              }
            };
          }
        }
      }
    }

    if (bestOutfit) return bestOutfit;
  } catch (err) {
    console.warn("Error running live API outfit recommendation:", err);
  }

  // Fallback if API products combination exceeds exact budget limit
  return {
    outfit_id: `outfit_${Date.now()}`,
    look_name: `${style} Edit`,
    occasion: occasion,
    products: [],
    total: 0,
    budget: budget,
    saving: budget,
    ai_insights: {
      styling_advice: `Try increasing your budget target slightly to build a complete look with available items.`
    }
  };
};
