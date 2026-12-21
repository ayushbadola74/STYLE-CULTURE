import { apiRequest } from './apiClient';

// Admin Products
export function listAdminProducts(params = {}, { signal } = {}) {
  const query = {
    limit: params.limit ?? 20,
    offset: params.offset ?? 0,
    sort: params.sort || 'newest',
  };
  if (params.search && params.search.trim()) query.search = params.search.trim();
  if (params.category_id) query.category_id = params.category_id;
  if (params.is_active === true || params.is_active === false) {
    query.is_active = String(params.is_active);
  }
  return apiRequest('/api/admin/products', { method: 'GET', query, auth: true, signal });
}

export function getAdminProduct(productId) {
  return apiRequest(`/api/admin/products/${productId}`, { method: 'GET', auth: true });
}

export function createAdminProduct(payload) {
  return apiRequest('/api/admin/products', { method: 'POST', body: payload, auth: true });
}

export function updateAdminProduct(productId, payload) {
  return apiRequest(`/api/admin/products/${productId}`, {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export function setAdminProductStatus(productId, isActive) {
  return apiRequest(`/api/admin/products/${productId}/status`, {
    method: 'PATCH',
    body: { is_active: Boolean(isActive) },
    auth: true,
  });
}

export function deleteAdminProduct(productId) {
  return apiRequest(`/api/admin/products/${productId}`, { method: 'DELETE', auth: true });
}

// Admin Product Images (URL metadata)
export function addAdminProductImage(productId, payload) {
  return apiRequest(`/api/admin/products/${productId}/images`, {
    method: 'POST',
    body: payload,
    auth: true,
  });
}

export function updateAdminProductImage(productId, imageId, payload) {
  return apiRequest(`/api/admin/products/${productId}/images/${imageId}`, {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export function deleteAdminProductImage(productId, imageId) {
  return apiRequest(`/api/admin/products/${productId}/images/${imageId}`, {
    method: 'DELETE',
    auth: true,
  });
}

// Admin Categories
export function listAdminCategories({ signal } = {}) {
  return apiRequest('/api/admin/categories', { method: 'GET', auth: true, signal });
}

export function createAdminCategory(payload) {
  return apiRequest('/api/admin/categories', { method: 'POST', body: payload, auth: true });
}

export function updateAdminCategory(categoryId, payload) {
  return apiRequest(`/api/admin/categories/${categoryId}`, {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export function setAdminCategoryStatus(categoryId, isActive) {
  return apiRequest(`/api/admin/categories/${categoryId}/status`, {
    method: 'PATCH',
    body: { is_active: Boolean(isActive) },
    auth: true,
  });
}

export function deleteAdminCategory(categoryId) {
  return apiRequest(`/api/admin/categories/${categoryId}`, { method: 'DELETE', auth: true });
}
