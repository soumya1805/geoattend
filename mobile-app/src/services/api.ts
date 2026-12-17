import { DEFAULT_API_URL, STORAGE_KEYS } from '../constants/config';
import { secureStorage } from './storage';

export async function getApiBaseUrl(): Promise<string> {
  const custom = await secureStorage.getItem(STORAGE_KEYS.API_URL_OVERRIDE);
  const resolved = (custom || DEFAULT_API_URL || 'http://localhost:8008').trim();
  return resolved.replace(/\/+$/, '');
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
  _retried?: boolean;
}

async function tryRefreshAccessToken(baseUrl: string): Promise<string | null> {
  const refreshToken = await secureStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.access_token) {
      await secureStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, data.access_token);
      if (data.refresh_token) {
        await secureStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, data.refresh_token);
      }
      return data.access_token;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const baseUrl = await getApiBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.requiresAuth !== false) {
    const token = await secureStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401 && options.requiresAuth !== false && !options._retried) {
      const freshToken = await tryRefreshAccessToken(baseUrl);
      if (freshToken) {
        return apiRequest<T>(endpoint, { ...options, _retried: true });
      }
    }

    if (!response.ok) {
      let errorMessage = `HTTP Error ${response.status}`;
      try {
        const errorJson = await response.json();
        if (errorJson.detail) {
          errorMessage = typeof errorJson.detail === 'string'
            ? errorJson.detail
            : JSON.stringify(errorJson.detail);
        }
      } catch {
        if (response.statusText) errorMessage = response.statusText;
      }
      throw new Error(errorMessage);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return (await response.json()) as T;
  } catch (error: any) {
    if (error.message === 'Network request failed') {
      throw new Error(
        `Unable to connect to GeoAttend server at ${baseUrl}. Ensure backend is running and network is accessible.`
      );
    }
    throw error;
  }
}
