import { apiRequest } from './apiClient';

export function fetchAuthMe() {
  return apiRequest('/api/auth/me', { method: 'GET', auth: true });
}

export function fetchMyProfile() {
  return apiRequest('/api/users/me', { method: 'GET', auth: true });
}

export function updateMyProfile(payload) {
  return apiRequest('/api/users/me', {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}
