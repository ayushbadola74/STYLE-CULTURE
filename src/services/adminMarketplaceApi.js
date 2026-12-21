import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { apiRequest, buildApiUrl } from './apiClient';

// Brands
export const listAdminBrands = () => apiRequest('/api/admin/brands', { auth: true });
export const createAdminBrand = (payload) =>
  apiRequest('/api/admin/brands', { method: 'POST', body: payload, auth: true });
export const updateAdminBrand = (id, payload) =>
  apiRequest(`/api/admin/brands/${id}`, { method: 'PUT', body: payload, auth: true });
export const toggleAdminBrandStatus = (id, isActive) =>
  apiRequest(`/api/admin/brands/${id}/status`, {
    method: 'PATCH',
    body: { is_active: Boolean(isActive) },
    auth: true,
  });
export const deleteAdminBrand = (id) =>
  apiRequest(`/api/admin/brands/${id}`, { method: 'DELETE', auth: true });

// Collections
export const listAdminCollections = () => apiRequest('/api/admin/collections', { auth: true });
export const createAdminCollection = (payload) =>
  apiRequest('/api/admin/collections', { method: 'POST', body: payload, auth: true });
export const updateAdminCollection = (id, payload) =>
  apiRequest(`/api/admin/collections/${id}`, { method: 'PUT', body: payload, auth: true });
export const toggleAdminCollectionStatus = (id, isActive) =>
  apiRequest(`/api/admin/collections/${id}/status`, {
    method: 'PATCH',
    body: { is_active: Boolean(isActive) },
    auth: true,
  });
export const deleteAdminCollection = (id) =>
  apiRequest(`/api/admin/collections/${id}`, { method: 'DELETE', auth: true });
export const assignProductsToCollection = (collectionId, productIds, displayOrder = 0) =>
  apiRequest(`/api/admin/collections/${collectionId}/products`, {
    method: 'POST',
    body: { product_ids: productIds, display_order: displayOrder },
    auth: true,
  });
export const removeProductFromCollection = (collectionId, productId) =>
  apiRequest(`/api/admin/collections/${collectionId}/products/${productId}`, {
    method: 'DELETE',
    auth: true,
  });

// Product Variants & Inventory
export const listAdminVariants = (productId) =>
  apiRequest(`/api/admin/products/${productId}/variants`, { auth: true });
export const createAdminVariant = (productId, payload) =>
  apiRequest(`/api/admin/products/${productId}/variants`, {
    method: 'POST',
    body: payload,
    auth: true,
  });
export const updateAdminVariant = (variantId, payload) =>
  apiRequest(`/api/admin/variants/${variantId}`, { method: 'PUT', body: payload, auth: true });
export const deleteAdminVariant = (variantId) =>
  apiRequest(`/api/admin/variants/${variantId}`, { method: 'DELETE', auth: true });
export const listAdminInventory = (productId) =>
  apiRequest(`/api/admin/inventory/${productId}`, { auth: true });
export const upsertAdminInventory = (productId, payload) =>
  apiRequest(`/api/admin/inventory/${productId}`, { method: 'PUT', body: payload, auth: true });

// Homepage Sections
export const listAdminHomepageSections = () =>
  apiRequest('/api/admin/homepage-sections', { auth: true });
export const createAdminHomepageSection = (payload) =>
  apiRequest('/api/admin/homepage-sections', { method: 'POST', body: payload, auth: true });
export const updateAdminHomepageSection = (id, payload) =>
  apiRequest(`/api/admin/homepage-sections/${id}`, { method: 'PUT', body: payload, auth: true });
export const toggleAdminHomepageSection = (id, isActive) =>
  apiRequest(`/api/admin/homepage-sections/${id}/status`, {
    method: 'PATCH',
    body: { is_active: Boolean(isActive) },
    auth: true,
  });
export const deleteAdminHomepageSection = (id) =>
  apiRequest(`/api/admin/homepage-sections/${id}`, { method: 'DELETE', auth: true });

// Bulk CSV Import
export async function downloadCsvTemplate() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Authentication is not configured.');
  }
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Please sign in again.');

  const res = await fetch(buildApiUrl('/api/admin/import/template'), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Failed to download template (${res.status}).`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'styleculture_products_template.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function importProductsCsv(file, { mode = 'create_only', dryRun = false } = {}) {
  const formData = new FormData();
  formData.append('file', file);
  return apiRequest('/api/admin/import/products', {
    method: 'POST',
    query: { mode, dry_run: String(dryRun) },
    body: formData,
    auth: true,
    timeoutMs: 120000,
  });
}
