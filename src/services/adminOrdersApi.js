import { apiRequest } from './apiClient';

export const listAdminOrders = ({ search, status, payment_status, limit = 20, offset = 0 } = {}) => {
  const query = { limit, offset };
  if (search && search.trim()) query.search = search.trim();
  if (status && status !== 'all') query.status = status;
  if (payment_status && payment_status !== 'all') query.payment_status = payment_status;
  return apiRequest('/api/admin/orders', { query, auth: true });
};

export const getAdminOrderDetail = (orderId) =>
  apiRequest(`/api/admin/orders/${orderId}`, { auth: true });

export const updateAdminOrderStatus = (orderId, { status, note }) =>
  apiRequest(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: { status, note: note || null },
    auth: true,
  });

export const cancelAdminOrder = (orderId, reason) =>
  apiRequest(`/api/admin/orders/${orderId}/cancel`, {
    method: 'POST',
    body: { reason: reason || null },
    auth: true,
  });
