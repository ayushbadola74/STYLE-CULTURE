import { apiRequest } from './apiClient';

// Shopping Cart
export const fetchCart = () => apiRequest('/api/cart', { auth: true });
export const addCartItemApi = (payload) =>
  apiRequest('/api/cart/items', { method: 'POST', body: payload, auth: true });
export const updateCartItemApi = (itemId, quantity) =>
  apiRequest(`/api/cart/items/${itemId}`, { method: 'PUT', body: { quantity }, auth: true });
export const removeCartItemApi = (itemId) =>
  apiRequest(`/api/cart/items/${itemId}`, { method: 'DELETE', auth: true });
export const clearCartApi = () => apiRequest('/api/cart', { method: 'DELETE', auth: true });
export const mergeGuestCartApi = (items) =>
  apiRequest('/api/cart/merge', { method: 'POST', body: { items }, auth: true });

// Wishlist
export const fetchWishlist = () => apiRequest('/api/wishlist', { auth: true });
export const addWishlistItemApi = (payload) =>
  apiRequest('/api/wishlist', { method: 'POST', body: payload, auth: true });
export const removeWishlistItemApi = (itemId) =>
  apiRequest(`/api/wishlist/${itemId}`, { method: 'DELETE', auth: true });
export const moveWishlistToCartApi = (itemId) =>
  apiRequest(`/api/wishlist/${itemId}/move-to-cart`, { method: 'POST', auth: true });

// Addresses
export const fetchAddresses = () => apiRequest('/api/addresses', { auth: true });
export const createAddressApi = (payload) =>
  apiRequest('/api/addresses', { method: 'POST', body: payload, auth: true });
export const updateAddressApi = (addressId, payload) =>
  apiRequest(`/api/addresses/${addressId}`, { method: 'PUT', body: payload, auth: true });
export const setDefaultAddressApi = (addressId) =>
  apiRequest(`/api/addresses/${addressId}/default`, { method: 'PATCH', auth: true });
export const deleteAddressApi = (addressId) =>
  apiRequest(`/api/addresses/${addressId}`, { method: 'DELETE', auth: true });

// Checkout, Payments & Orders
export const fetchPaymentConfig = () => apiRequest('/api/payments/config');
export const createCheckoutOrderApi = (payload) =>
  apiRequest('/api/checkout/orders', { method: 'POST', body: payload, auth: true, timeoutMs: 25000 });
export const verifyRazorpayPaymentApi = (payload) =>
  apiRequest('/api/payments/verify', { method: 'POST', body: payload, auth: true, timeoutMs: 20000 });
export const reportPaymentFailureApi = (payload) =>
  apiRequest('/api/payments/failure', { method: 'POST', body: payload, auth: true });

export const fetchMyOrders = () => apiRequest('/api/orders', { auth: true });
export const fetchMyOrderDetail = (orderId) => apiRequest(`/api/orders/${orderId}`, { auth: true });
export const cancelMyOrderApi = (orderId, reason) =>
  apiRequest(`/api/orders/${orderId}/cancel`, { method: 'POST', body: { reason }, auth: true });
export const requestOrderReturnApi = (orderId, reason) =>
  apiRequest(`/api/orders/${orderId}/return`, { method: 'POST', body: { reason }, auth: true });

// Notifications
export const fetchMyNotifications = () => apiRequest('/api/notifications', { auth: true });
export const markNotificationReadApi = (id) =>
  apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH', auth: true });
