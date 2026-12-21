import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Lock,
  Plus,
  Edit3,
  Trash2,
  Search,
  RefreshCw,
  X,
  Image as ImageIcon,
  Star,
  AlertCircle,
  Package,
  FolderTree,
  Layers,
  Tag,
  Sliders,
  LayoutGrid,
  Upload,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandsTab from '../components/admin/BrandsTab';
import CollectionsTab from '../components/admin/CollectionsTab';
import VariantsTab from '../components/admin/VariantsTab';
import HomepageTab from '../components/admin/HomepageTab';
import BulkImportTab from '../components/admin/BulkImportTab';
import OrdersTab from '../components/admin/OrdersTab';
import { listAdminBrands } from '../services/adminMarketplaceApi';
import {
  listAdminProducts,
  createAdminProduct,
  updateAdminProduct,
  setAdminProductStatus,
  deleteAdminProduct,
  addAdminProductImage,
  updateAdminProductImage,
  deleteAdminProductImage,
  listAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  setAdminCategoryStatus,
  deleteAdminCategory,
} from '../services/adminApi';

const EMPTY_PRODUCT_FORM = {
  sku: '',
  external_id: '',
  name: '',
  brand: '',
  brand_id: '',
  category_id: '',
  price: '',
  discount_percentage: '0',
  color: '',
  style: '',
  gender: 'Unisex',
  occasions: '',
  sizes: '',
  rating: '',
  description: '',
  specifications: '',
  why_suits: '',
  affiliate_url: '',
  primary_image_url: '',
  is_trending: false,
  is_best_seller: false,
  is_featured: false,
  popularity_score: '0',
  is_demo: false,
  is_active: true,
};

const EMPTY_CATEGORY_FORM = {
  name: '',
  slug: '',
  description: '',
  parent_id: '',
  is_active: true,
};

function parseCsv(raw) {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function AdminDashboard({ onOpenAuth, showToast }) {
  const { isAuthenticated, authLoading, profile, profileLoading } = useAuth();
  const isAdmin = isAuthenticated && profile?.role === 'admin';

  const [activeTab, setActiveTab] = useState('products');

  // Categories & Brands
  const [categories, setCategories] = useState([]);
  const [catLoading, setCatLoading] = useState(false);
  const [catError, setCatError] = useState('');
  const [brands, setBrands] = useState([]);

  // Products
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [prodLoading, setProdLoading] = useState(false);
  const [prodError, setProdError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const LIMIT = 10;

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [productFormError, setProductFormError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Image metadata state (inside Edit Product modal)
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newImageAlt, setNewImageAlt] = useState('');
  const [newImagePrimary, setNewImagePrimary] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);

  // Category modal state
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY_FORM);
  const [categoryFormError, setCategoryFormError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'product'|'category', id, label }
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadCategories = useCallback(async () => {
    if (!isAdmin) return;
    setCatLoading(true);
    setCatError('');
    try {
      const data = await listAdminCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      setCatError(err.message || 'Unable to load categories.');
    } finally {
      setCatLoading(false);
    }
  }, [isAdmin]);

  const loadProducts = useCallback(async () => {
    if (!isAdmin) return;
    setProdLoading(true);
    setProdError('');
    try {
      const isActiveParam =
        statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : undefined;
      const data = await listAdminProducts({
        search: searchQuery || undefined,
        category_id: categoryFilter ? Number(categoryFilter) : undefined,
        is_active: isActiveParam,
        limit: LIMIT,
        offset,
      });
      setProducts(data.items || []);
      setTotalProducts(Number(data.total ?? 0));
    } catch (err) {
      setProdError(err.message || 'Unable to load products.');
    } finally {
      setProdLoading(false);
    }
  }, [isAdmin, searchQuery, categoryFilter, statusFilter, offset]);

  useEffect(() => {
    if (isAdmin) {
      loadCategories();
      listAdminBrands()
        .then((data) => setBrands(Array.isArray(data) ? data : []))
        .catch(() => setBrands([]));
    }
  }, [isAdmin, loadCategories]);

  useEffect(() => {
    if (isAdmin) {
      loadProducts();
    }
  }, [isAdmin, loadProducts]);

  // Product modal handlers
  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      category_id: categories[0]?.id ? String(categories[0].id) : '',
    });
    setProductFormError('');
    setNewImageUrl('');
    setNewImageAlt('');
    setNewImagePrimary(false);
    setProductModalOpen(true);
  };

  const openEditProduct = (product) => {
    setEditingProduct(product);
    setProductForm({
      sku: product.sku || '',
      external_id: product.external_id || '',
      name: product.name || '',
      brand: product.brand || '',
      brand_id: product.brand_id ? String(product.brand_id) : '',
      category_id: product.category_id ? String(product.category_id) : '',
      price: product.price ?? '',
      discount_percentage: product.discount_percentage ?? '0',
      color: product.color || '',
      style: product.style || '',
      gender: product.gender || 'Unisex',
      occasions: Array.isArray(product.occasions) ? product.occasions.join(', ') : '',
      sizes: Array.isArray(product.sizes) ? product.sizes.join(', ') : '',
      rating: product.rating ?? '',
      description: product.description || '',
      specifications:
        product.specifications && typeof product.specifications === 'object'
          ? JSON.stringify(product.specifications, null, 2)
          : '',
      why_suits: product.why_suits || '',
      affiliate_url: product.affiliate_url || '',
      primary_image_url: '',
      is_trending: Boolean(product.is_trending),
      is_best_seller: Boolean(product.is_best_seller),
      is_featured: Boolean(product.is_featured),
      popularity_score: String(product.popularity_score ?? 0),
      is_demo: Boolean(product.is_demo),
      is_active: Boolean(product.is_active),
    });
    setProductFormError('');
    setNewImageUrl('');
    setNewImageAlt('');
    setNewImagePrimary(false);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setProductFormError('');

    if (!productForm.sku.trim() || !productForm.name.trim() || !productForm.brand.trim()) {
      setProductFormError('SKU, Name, and Brand are required.');
      return;
    }
    if (!productForm.category_id) {
      setProductFormError('Please select a category.');
      return;
    }
    const priceNum = Number(productForm.price);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setProductFormError('Price must be a non-negative number.');
      return;
    }
    const discountNum = Number(productForm.discount_percentage || 0);
    if (!Number.isFinite(discountNum) || discountNum < 0 || discountNum > 100) {
      setProductFormError('Discount must be between 0 and 100.');
      return;
    }

    let parsedSpecs = null;
    if (productForm.specifications && productForm.specifications.trim()) {
      try {
        const raw = JSON.parse(productForm.specifications.trim());
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          setProductFormError('Specifications must be a valid JSON object (e.g. {"Fabric":"Cotton"}).');
          return;
        }
        parsedSpecs = raw;
      } catch {
        setProductFormError('Specifications must be valid JSON.');
        return;
      }
    }

    const payload = {
      sku: productForm.sku.trim(),
      external_id: productForm.external_id.trim() || null,
      name: productForm.name.trim(),
      brand: productForm.brand.trim(),
      brand_id: productForm.brand_id ? Number(productForm.brand_id) : null,
      category_id: Number(productForm.category_id),
      price: priceNum,
      discount_percentage: discountNum,
      color: productForm.color.trim() || null,
      style: productForm.style.trim() || null,
      gender: productForm.gender || null,
      occasions: parseCsv(productForm.occasions),
      sizes: parseCsv(productForm.sizes),
      rating: productForm.rating !== '' ? Number(productForm.rating) : null,
      description: productForm.description.trim() || null,
      specifications: parsedSpecs,
      why_suits: productForm.why_suits.trim() || null,
      affiliate_url: productForm.affiliate_url.trim() || null,
      is_trending: Boolean(productForm.is_trending),
      is_best_seller: Boolean(productForm.is_best_seller),
      is_featured: Boolean(productForm.is_featured),
      popularity_score: Math.max(0, parseInt(productForm.popularity_score, 10) || 0),
      is_demo: Boolean(productForm.is_demo),
      is_active: Boolean(productForm.is_active),
    };

    setSavingProduct(true);
    try {
      if (editingProduct) {
        await updateAdminProduct(editingProduct.id, payload);
        if (showToast) showToast('Product updated.', 'success');
      } else {
        const createPayload = {
          ...payload,
          images: productForm.primary_image_url.trim()
            ? [
                {
                  image_url: productForm.primary_image_url.trim(),
                  alt_text: productForm.name.trim(),
                  is_primary: true,
                  sort_order: 0,
                },
              ]
            : [],
        };
        await createAdminProduct(createPayload);
        if (showToast) showToast('Product created.', 'success');
      }
      setProductModalOpen(false);
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      setProductFormError(err.message || 'Unable to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductStatus = async (product) => {
    try {
      await setAdminProductStatus(product.id, !product.is_active);
      if (showToast) {
        showToast(product.is_active ? 'Product deactivated.' : 'Product activated.', 'success');
      }
      loadProducts();
    } catch (err) {
      if (showToast) showToast(err.message || 'Failed to update status.', 'error');
    }
  };

  const handleAddImage = async () => {
    if (!editingProduct || !newImageUrl.trim()) return;
    setImageBusy(true);
    setProductFormError('');
    try {
      await addAdminProductImage(editingProduct.id, {
        image_url: newImageUrl.trim(),
        alt_text: newImageAlt.trim() || editingProduct.name,
        is_primary: newImagePrimary,
        sort_order: (editingProduct.images || []).length,
      });
      setNewImageUrl('');
      setNewImageAlt('');
      setNewImagePrimary(false);
      const updated = await listAdminProducts({ search: editingProduct.sku, limit: 5 });
      const refreshed = (updated.items || []).find((p) => p.id === editingProduct.id);
      if (refreshed) setEditingProduct(refreshed);
      loadProducts();
      if (showToast) showToast('Image metadata added.', 'success');
    } catch (err) {
      setProductFormError(err.message || 'Failed to add image.');
    } finally {
      setImageBusy(false);
    }
  };

  const handleSetPrimaryImage = async (imgId) => {
    if (!editingProduct) return;
    setImageBusy(true);
    try {
      await updateAdminProductImage(editingProduct.id, imgId, { is_primary: true });
      const updated = await listAdminProducts({ search: editingProduct.sku, limit: 5 });
      const refreshed = (updated.items || []).find((p) => p.id === editingProduct.id);
      if (refreshed) setEditingProduct(refreshed);
      loadProducts();
    } catch (err) {
      setProductFormError(err.message || 'Failed to update image.');
    } finally {
      setImageBusy(false);
    }
  };

  const handleDeleteImage = async (imgId) => {
    if (!editingProduct) return;
    setImageBusy(true);
    try {
      await deleteAdminProductImage(editingProduct.id, imgId);
      const updated = await listAdminProducts({ search: editingProduct.sku, limit: 5 });
      const refreshed = (updated.items || []).find((p) => p.id === editingProduct.id);
      if (refreshed) setEditingProduct(refreshed);
      loadProducts();
    } catch (err) {
      setProductFormError(err.message || 'Failed to delete image.');
    } finally {
      setImageBusy(false);
    }
  };

  // Category modal handlers
  const openAddCategory = () => {
    setEditingCategory(null);
    setCategoryForm(EMPTY_CATEGORY_FORM);
    setCategoryFormError('');
    setCategoryModalOpen(true);
  };

  const openEditCategory = (cat) => {
    setEditingCategory(cat);
    setCategoryForm({
      name: cat.name || '',
      slug: cat.slug || '',
      description: cat.description || '',
      parent_id: cat.parent_id ? String(cat.parent_id) : '',
      is_active: Boolean(cat.is_active),
    });
    setCategoryFormError('');
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setCategoryFormError('');

    const name = categoryForm.name.trim();
    const slug = (categoryForm.slug.trim() || slugify(name)).toLowerCase();
    if (!name || !slug) {
      setCategoryFormError('Category name and slug are required.');
      return;
    }

    const payload = {
      name,
      slug,
      description: categoryForm.description.trim() || null,
      parent_id: categoryForm.parent_id ? Number(categoryForm.parent_id) : null,
      is_active: Boolean(categoryForm.is_active),
    };

    setSavingCategory(true);
    try {
      if (editingCategory) {
        await updateAdminCategory(editingCategory.id, payload);
        if (showToast) showToast('Category updated.', 'success');
      } else {
        await createAdminCategory(payload);
        if (showToast) showToast('Category created.', 'success');
      }
      setCategoryModalOpen(false);
      await loadCategories();
    } catch (err) {
      setCategoryFormError(err.message || 'Unable to save category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleToggleCategoryStatus = async (cat) => {
    try {
      await setAdminCategoryStatus(cat.id, !cat.is_active);
      if (showToast) {
        showToast(cat.is_active ? 'Category deactivated.' : 'Category activated.', 'success');
      }
      loadCategories();
    } catch (err) {
      if (showToast) showToast(err.message || 'Failed to update category status.', 'error');
    }
  };

  // Safe delete confirmation handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      if (deleteTarget.type === 'product') {
        await deleteAdminProduct(deleteTarget.id);
        if (showToast) showToast('Product deleted.', 'success');
        await Promise.all([loadProducts(), loadCategories()]);
      } else {
        await deleteAdminCategory(deleteTarget.id);
        if (showToast) showToast('Category deleted.', 'success');
        await loadCategories();
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err.message || 'Deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  // Access gate states
  if (authLoading || profileLoading) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] pt-40 pb-16 px-6 text-center">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#777777]" />
        <p className="text-xs uppercase tracking-widest text-[#777777] mt-4">
          Verifying administrator access...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] pt-40 pb-16 px-6">
        <div className="max-w-lg mx-auto bg-[#EFEDE8]/50 border border-[#D8D6D1] p-12 text-center space-y-5">
          <Lock className="w-8 h-8 mx-auto text-[#000000]" />
          <h1 className="font-serif-editorial text-4xl font-light text-[#000000]">
            Administrator Sign-In Required
          </h1>
          <p className="text-xs text-[#777777]">
            Sign in with an administrator account to manage products and categories.
          </p>
          <button
            onClick={() => onOpenAuth && onOpenAuth('login')}
            className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333]"
          >
            SIGN IN
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] pt-40 pb-16 px-6">
        <div className="max-w-lg mx-auto bg-[#EFEDE8]/50 border border-[#D8D6D1] p-12 text-center space-y-5">
          <ShieldAlert className="w-8 h-8 mx-auto text-rose-700" />
          <h1 className="font-serif-editorial text-4xl font-light text-[#000000]">
            Access Denied (403)
          </h1>
          <p className="text-xs text-[#777777] leading-relaxed">
            Your account does not have administrator privileges. Admin access is granted strictly
            server-side in PostgreSQL.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-[#181818] text-[#EFEDE8] p-8 border border-[#333333] flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">
              ADMIN CATALOG CONSOLE
            </span>
            <h1 className="font-serif-editorial text-4xl md:text-5xl font-light mt-1">
              Product & Category Management
            </h1>
            <p className="text-xs text-[#A3A3A3] mt-1">
              Manage active catalog records stored in PostgreSQL.
            </p>
          </div>

          {(activeTab === 'products' || activeTab === 'categories') && (
            <button
              onClick={activeTab === 'products' ? openAddProduct : openAddCategory}
              className="bg-[#EFEDE8] text-[#000000] px-7 py-3.5 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#ffffff] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{activeTab === 'products' ? 'ADD PRODUCT' : 'ADD CATEGORY'}</span>
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap border-b border-[#D8D6D1] text-xs uppercase tracking-widest font-semibold gap-x-6 gap-y-2">
          <button
            onClick={() => setActiveTab('products')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'products' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>PRODUCTS ({totalProducts})</span>
          </button>
          <button
            onClick={() => setActiveTab('categories')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'categories' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <FolderTree className="w-4 h-4" />
            <span>CATEGORIES ({categories.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('collections')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'collections' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>COLLECTIONS</span>
          </button>
          <button
            onClick={() => setActiveTab('brands')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'brands' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Tag className="w-4 h-4" />
            <span>BRANDS</span>
          </button>
          <button
            onClick={() => setActiveTab('variants')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'variants' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>VARIANTS</span>
          </button>
          <button
            onClick={() => setActiveTab('homepage')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'homepage' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>HOMEPAGE</span>
          </button>
          <button
            onClick={() => setActiveTab('import')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'import' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>BULK IMPORT</span>
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`pb-4 flex items-center gap-2 ${
              activeTab === 'orders' ? 'border-b-2 border-[#000000] text-[#000000]' : 'text-[#777777]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>ORDERS</span>
          </button>
        </div>

        {/* PRODUCTS TAB */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-[#EFEDE8]/40 p-5 border border-[#D8D6D1]">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by name, brand, or SKU..."
                  className="w-full pl-9 pr-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setOffset(0);
                  }}
                  className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setOffset(0);
                  }}
                  className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  onClick={loadProducts}
                  className="w-full border border-[#D8D6D1] bg-[#F7F7F5] px-4 py-2.5 text-xs uppercase tracking-widest font-semibold hover:border-[#000000] inline-flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${prodLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {prodError && (
              <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{prodError}</span>
              </div>
            )}

            {prodLoading ? (
              <div className="p-12 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 text-xs uppercase tracking-widest text-[#777777]">
                Loading products...
              </div>
            ) : products.length === 0 ? (
              <div className="p-16 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-3">
                <p className="font-serif-editorial text-2xl text-[#777777]">No products found</p>
                <button
                  onClick={openAddProduct}
                  className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold"
                >
                  ADD FIRST PRODUCT
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
                    <tr>
                      <th className="p-4">Product</th>
                      <th className="p-4">SKU</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Price</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8D6D1]">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-[#EFEDE8]/40">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-12 bg-[#D8D6D1] overflow-hidden shrink-0 flex items-center justify-center">
                              {p.images?.[0]?.image_url ? (
                                <img
                                  src={(p.images.find((i) => i.is_primary) || p.images[0]).image_url}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-[#777777]" />
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-[#000000]">{p.name}</div>
                              <div className="text-[10px] uppercase text-[#777777]">{p.brand}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 font-mono text-[11px]">{p.sku}</td>
                        <td className="p-4">{p.category?.name || '—'}</td>
                        <td className="p-4 font-semibold">
                          ₹{Number(p.price).toLocaleString('en-IN')}
                        </td>
                        <td className="p-4">
                          <button
                            onClick={() => handleToggleProductStatus(p)}
                            className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                              p.is_active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-[#EFEDE8] text-[#777777] border-[#D8D6D1]'
                            }`}
                          >
                            {p.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="p-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEditProduct(p)}
                              className="p-2 border border-[#D8D6D1] hover:border-[#000000]"
                              aria-label="Edit product"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setDeleteError('');
                                setDeleteTarget({ type: 'product', id: p.id, label: p.name });
                              }}
                              className="p-2 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                              aria-label="Delete product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {totalProducts > LIMIT && (
              <div className="flex justify-between items-center text-xs text-[#777777]">
                <span>
                  Showing {offset + 1}–{Math.min(offset + products.length, totalProducts)} of{' '}
                  {totalProducts}
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={offset === 0}
                    onClick={() => setOffset((prev) => Math.max(0, prev - LIMIT))}
                    className="px-4 py-2 border border-[#D8D6D1] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    disabled={offset + LIMIT >= totalProducts}
                    onClick={() => setOffset((prev) => prev + LIMIT)}
                    className="px-4 py-2 border border-[#D8D6D1] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CATEGORIES TAB */}
        {activeTab === 'categories' && (
          <div className="space-y-6">
            {catError && (
              <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{catError}</span>
              </div>
            )}

            {catLoading ? (
              <div className="p-12 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 text-xs uppercase tracking-widest text-[#777777]">
                Loading categories...
              </div>
            ) : categories.length === 0 ? (
              <div className="p-16 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-3">
                <p className="font-serif-editorial text-2xl text-[#777777]">No categories yet</p>
                <button
                  onClick={openAddCategory}
                  className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold"
                >
                  ADD FIRST CATEGORY
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
                    <tr>
                      <th className="p-4">Name</th>
                      <th className="p-4">Slug</th>
                      <th className="p-4">Products</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8D6D1]">
                    {categories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-[#EFEDE8]/40">
                        <td className="p-4 font-semibold text-[#000000]">{cat.name}</td>
                        <td className="p-4 font-mono text-[11px]">{cat.slug}</td>
                        <td className="p-4">{cat.product_count ?? 0}</td>
                        <td className="p-4">
                          <button
                            onClick={() => handleToggleCategoryStatus(cat)}
                            className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                              cat.is_active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-[#EFEDE8] text-[#777777] border-[#D8D6D1]'
                            }`}
                          >
                            {cat.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="p-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEditCategory(cat)}
                              className="p-2 border border-[#D8D6D1] hover:border-[#000000]"
                              aria-label="Edit category"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setDeleteError('');
                                setDeleteTarget({ type: 'category', id: cat.id, label: cat.name });
                              }}
                              className="p-2 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                              aria-label="Delete category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'collections' && <CollectionsTab showToast={showToast} />}
        {activeTab === 'brands' && (
          <BrandsTab showToast={showToast} onBrandsChanged={setBrands} />
        )}
        {activeTab === 'variants' && <VariantsTab showToast={showToast} />}
        {activeTab === 'homepage' && <HomepageTab showToast={showToast} />}
        {activeTab === 'import' && (
          <BulkImportTab
            showToast={showToast}
            onImportComplete={() => {
              loadProducts();
              loadCategories();
            }}
          />
        )}
        {activeTab === 'orders' && <OrdersTab showToast={showToast} />}
      </div>

      {/* PRODUCT CREATE/EDIT MODAL */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setProductModalOpen(false)}
        >
          <div
            className="bg-[#F7F7F5] max-w-3xl w-full border border-[#D8D6D1] p-8 relative max-h-[90vh] overflow-y-auto space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setProductModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
              {editingProduct ? 'Edit Product' : 'Add Product'}
            </h2>

            {productFormError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {productFormError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="SKU *"
                  value={productForm.sku}
                  onChange={(e) => setProductForm((p) => ({ ...p, sku: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  required
                />
                <input
                  type="text"
                  placeholder="Brand *"
                  value={productForm.brand}
                  onChange={(e) => setProductForm((p) => ({ ...p, brand: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  required
                />
                <input
                  type="text"
                  placeholder="Product Name *"
                  value={productForm.name}
                  onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs sm:col-span-2"
                  required
                />
                <select
                  value={productForm.category_id}
                  onChange={(e) => setProductForm((p) => ({ ...p, category_id: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  required
                >
                  <option value="">Select Category *</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <select
                  value={productForm.gender}
                  onChange={(e) => setProductForm((p) => ({ ...p, gender: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                >
                  <option value="Unisex">Unisex</option>
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Price (INR) *"
                  value={productForm.price}
                  onChange={(e) => setProductForm((p) => ({ ...p, price: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  required
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="Discount %"
                  value={productForm.discount_percentage}
                  onChange={(e) =>
                    setProductForm((p) => ({ ...p, discount_percentage: e.target.value }))
                  }
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="text"
                  placeholder="Color (e.g. Black)"
                  value={productForm.color}
                  onChange={(e) => setProductForm((p) => ({ ...p, color: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="text"
                  placeholder="Style (e.g. Smart Casual)"
                  value={productForm.style}
                  onChange={(e) => setProductForm((p) => ({ ...p, style: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="text"
                  placeholder="Occasions (comma-separated)"
                  value={productForm.occasions}
                  onChange={(e) => setProductForm((p) => ({ ...p, occasions: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="text"
                  placeholder="Sizes (comma-separated)"
                  value={productForm.sizes}
                  onChange={(e) => setProductForm((p) => ({ ...p, sizes: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="number"
                  min="0"
                  max="5"
                  step="0.1"
                  placeholder="Rating (0–5)"
                  value={productForm.rating}
                  onChange={(e) => setProductForm((p) => ({ ...p, rating: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="url"
                  placeholder="Affiliate URL (https://...)"
                  value={productForm.affiliate_url}
                  onChange={(e) => setProductForm((p) => ({ ...p, affiliate_url: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                {!editingProduct && (
                  <input
                    type="url"
                    placeholder="Primary Image URL (https://...)"
                    value={productForm.primary_image_url}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, primary_image_url: e.target.value }))
                    }
                    className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs sm:col-span-2"
                  />
                )}
                <textarea
                  rows={2}
                  placeholder="Description"
                  value={productForm.description}
                  onChange={(e) => setProductForm((p) => ({ ...p, description: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs sm:col-span-2"
                />
                <select
                  value={productForm.brand_id}
                  onChange={(e) => setProductForm((p) => ({ ...p, brand_id: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                >
                  <option value="">Linked Brand Record (optional)</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  placeholder="Popularity Score"
                  value={productForm.popularity_score}
                  onChange={(e) =>
                    setProductForm((p) => ({ ...p, popularity_score: e.target.value }))
                  }
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <textarea
                  rows={2}
                  placeholder='Specifications JSON (optional, e.g. {"Fabric":"100% Cotton","Fit":"Relaxed"})'
                  value={productForm.specifications}
                  onChange={(e) =>
                    setProductForm((p) => ({ ...p, specifications: e.target.value }))
                  }
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs font-mono sm:col-span-2"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 text-xs text-[#333333]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={productForm.is_active}
                    onChange={(e) => setProductForm((p) => ({ ...p, is_active: e.target.checked }))}
                  />
                  <span>Active</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={productForm.is_featured}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, is_featured: e.target.checked }))
                    }
                  />
                  <span>Featured</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={productForm.is_trending}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, is_trending: e.target.checked }))
                    }
                  />
                  <span>Trending</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={productForm.is_best_seller}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, is_best_seller: e.target.checked }))
                    }
                  />
                  <span>Best Seller</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={productForm.is_demo}
                    onChange={(e) => setProductForm((p) => ({ ...p, is_demo: e.target.checked }))}
                  />
                  <span>Demo Data</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-6 py-3 border border-[#D8D6D1] text-xs uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-8 py-3 bg-[#000000] text-[#EFEDE8] text-xs uppercase tracking-widest font-bold disabled:opacity-50"
                >
                  {savingProduct ? 'SAVING...' : editingProduct ? 'SAVE CHANGES' : 'CREATE PRODUCT'}
                </button>
              </div>
            </form>

            {/* Image URL Metadata Manager (Edit Mode) */}
            {editingProduct && (
              <div className="pt-6 border-t border-[#D8D6D1] space-y-4">
                <div>
                  <h3 className="text-xs uppercase tracking-widest font-bold text-[#000000]">
                    Product Image Metadata (URLs)
                  </h3>
                  <p className="text-[10px] text-[#777777] mt-0.5">
                    Cloud file uploads are not configured; manage hosted https:// image URLs below.
                  </p>
                </div>

                <div className="space-y-2">
                  {(editingProduct.images || []).map((img) => (
                    <div
                      key={img.id}
                      className="flex items-center justify-between gap-3 p-2.5 bg-[#EFEDE8]/50 border border-[#D8D6D1] text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={img.image_url}
                          alt={img.alt_text || editingProduct.name}
                          className="w-9 h-11 object-cover bg-[#D8D6D1] shrink-0"
                        />
                        <span className="truncate font-mono text-[10px]">{img.image_url}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={imageBusy || img.is_primary}
                          onClick={() => handleSetPrimaryImage(img.id)}
                          className={`px-2 py-1 text-[10px] border inline-flex items-center gap-1 ${
                            img.is_primary
                              ? 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                              : 'border-[#D8D6D1] hover:border-[#000000]'
                          }`}
                        >
                          <Star className="w-3 h-3" />
                          <span>{img.is_primary ? 'Primary' : 'Set Primary'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={imageBusy}
                          onClick={() => handleDeleteImage(img.id)}
                          className="p-1.5 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                          aria-label="Delete image"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="url"
                    placeholder="https://example.com/image.jpg"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    className="sm:col-span-6 px-3 py-2 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Alt text"
                    value={newImageAlt}
                    onChange={(e) => setNewImageAlt(e.target.value)}
                    className="sm:col-span-3 px-3 py-2 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  />
                  <label className="sm:col-span-1 flex items-center gap-1 text-[10px]">
                    <input
                      type="checkbox"
                      checked={newImagePrimary}
                      onChange={(e) => setNewImagePrimary(e.target.checked)}
                    />
                    <span>1°</span>
                  </label>
                  <button
                    type="button"
                    disabled={imageBusy || !newImageUrl.trim()}
                    onClick={handleAddImage}
                    className="sm:col-span-2 bg-[#181818] text-[#EFEDE8] px-3 py-2 text-[10px] uppercase tracking-widest font-bold disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CATEGORY CREATE/EDIT MODAL */}
      {categoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setCategoryModalOpen(false)}
        >
          <div
            className="bg-[#F7F7F5] max-w-md w-full border border-[#D8D6D1] p-8 relative space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setCategoryModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
              {editingCategory ? 'Edit Category' : 'Add Category'}
            </h2>

            {categoryFormError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {categoryFormError}
              </div>
            )}

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <input
                type="text"
                placeholder="Category Name *"
                value={categoryForm.name}
                onChange={(e) =>
                  setCategoryForm((c) => ({
                    ...c,
                    name: e.target.value,
                    slug: editingCategory ? c.slug : slugify(e.target.value),
                  }))
                }
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                required
              />
              <input
                type="text"
                placeholder="Slug (e.g. smart-shirts) *"
                value={categoryForm.slug}
                onChange={(e) => setCategoryForm((c) => ({ ...c, slug: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs font-mono"
                required
              />
              <select
                value={categoryForm.parent_id}
                onChange={(e) => setCategoryForm((c) => ({ ...c, parent_id: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              >
                <option value="">No Parent Category</option>
                {categories
                  .filter((c) => !editingCategory || c.id !== editingCategory.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
              <textarea
                rows={2}
                placeholder="Description"
                value={categoryForm.description}
                onChange={(e) => setCategoryForm((c) => ({ ...c, description: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <label className="flex items-center gap-2 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={categoryForm.is_active}
                  onChange={(e) => setCategoryForm((c) => ({ ...c, is_active: e.target.checked }))}
                />
                <span>Active</span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-5 py-2.5 border border-[#D8D6D1] text-xs uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="px-7 py-2.5 bg-[#000000] text-[#EFEDE8] text-xs uppercase tracking-widest font-bold disabled:opacity-50"
                >
                  {savingCategory ? 'SAVING...' : editingCategory ? 'SAVE' : 'CREATE'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-[#F7F7F5] max-w-md w-full border border-[#D8D6D1] p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif-editorial text-2xl font-light text-[#000000]">
              Confirm Deletion
            </h2>
            <p className="text-xs text-[#333333] leading-relaxed">
              Permanently delete {deleteTarget.type} <strong>{deleteTarget.label}</strong>? Related
              orders or products will block unsafe deletion automatically.
            </p>
            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {deleteError}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-5 py-2.5 border border-[#D8D6D1] text-xs uppercase tracking-widest"
              >
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-6 py-2.5 bg-rose-700 text-white text-xs uppercase tracking-widest font-bold hover:bg-rose-800 disabled:opacity-50"
              >
                {deleting ? 'DELETING...' : 'DELETE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
