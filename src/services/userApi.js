import { supabase, isSupabaseConfigured } from '../lib/supabase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function getAccessToken() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return data.session.access_token;
}

async function authenticatedRequest(path, options = {}) {
  const token = await getAccessToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    let message = data?.detail || `Request failed (${response.status}).`;
    if (Array.isArray(data?.detail)) {
      message = data.detail.map((item) => item.msg || 'Invalid input').join(', ');
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

export function fetchAuthMe() {
  return authenticatedRequest('/api/auth/me', { method: 'GET' });
}

export function fetchMyProfile() {
  return authenticatedRequest('/api/users/me', { method: 'GET' });
}

export function updateMyProfile(payload) {
  return authenticatedRequest('/api/users/me', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
