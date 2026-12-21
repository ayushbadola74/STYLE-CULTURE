import { supabase, isSupabaseConfigured } from '../lib/supabase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
const DEFAULT_TIMEOUT_MS = 10000;

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, isNetworkError = false, isTimeout = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

export function buildApiUrl(path, query = null) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = `${API_BASE}${normalizedPath}`;
  if (!query) return base;

  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.set(key, String(value).trim());
    }
  });

  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

async function resolveBearerToken() {
  if (!isSupabaseConfigured || !supabase) {
    throw new ApiError(
      'Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      { status: 503, code: 'AUTH_UNCONFIGURED' }
    );
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) {
    throw new ApiError('Your session has expired. Please sign in again.', {
      status: 401,
      code: 'AUTH_SESSION_MISSING',
    });
  }
  return data.session.access_token;
}

function extractErrorMessage(data, status) {
  if (Array.isArray(data?.detail)) {
    return data.detail.map((item) => item?.msg || 'Invalid input').join(', ');
  }
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }
  return `Request failed (${status}).`;
}

export async function apiRequest(
  path,
  {
    method = 'GET',
    query = null,
    body = undefined,
    headers = {},
    auth = false,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal = undefined,
  } = {}
) {
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = await resolveBearerToken();
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError('Request cancelled.', { isNetworkError: false, code: 'ABORTED' });
    }
    signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const response = await fetch(buildApiUrl(path, query), {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData || typeof body === 'string'
          ? body
          : JSON.stringify(body),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else if (response.status !== 204) {
      const text = await response.text().catch(() => '');
      data = text ? { detail: text } : null;
    }

    if (!response.ok) {
      throw new ApiError(extractErrorMessage(data, response.status), {
        status: response.status,
        code: data?.error_code || null,
      });
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.name === 'AbortError') {
      if (timedOut) {
        throw new ApiError('The server took too long to respond. Please try again.', {
          isTimeout: true,
          code: 'TIMEOUT',
        });
      }
      throw new ApiError('Request cancelled.', { code: 'ABORTED' });
    }
    throw new ApiError(
      'Unable to reach the STYLE CULTURE API. Verify the backend server is running and try again.',
      { isNetworkError: true, code: 'NETWORK_ERROR' }
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', forwardAbort);
    }
  }
}
