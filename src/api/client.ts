import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

// Base URL: Points to Django backend or falls back to relative /api/
const normalizeBaseUrl = (url: string): string => {
  const trimmed = url.trim();
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
};

const getViteEnv = (): Record<string, any> => {
  return (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};
};

const getBaseUrl = (): string => {
  if (typeof window !== 'undefined') {
    const env = getViteEnv();
    const envUrl = env.VITE_API_BASE_URL || env.VITE_API_URL;
    if (envUrl) {
      return normalizeBaseUrl(envUrl);
    }
    const customUrl = localStorage.getItem('skillhub_custom_api_url');
    if (customUrl) return normalizeBaseUrl(customUrl);
  }
  return '/api/';
};

export const setCustomApiUrl = (rawUrl: string): string | null => {
  if (typeof window === 'undefined') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    localStorage.removeItem('skillhub_custom_api_url');
    return null;
  }
  const withApi = trimmed.endsWith('/api') || trimmed.endsWith('/api/')
    ? trimmed
    : `${trimmed.replace(/\/+$/, '')}/api/`;
  const normalized = normalizeBaseUrl(withApi);
  localStorage.setItem('skillhub_custom_api_url', normalized);
  apiClient.defaults.baseURL = normalized;
  return normalized;
};

export const API_BASE_URL = getBaseUrl();
export const DJANGO_LOCAL_URL = 'http://127.0.0.1:8000/api/';

/**
 * Startup environment check:
 * - In DEV, logs resolved VITE_API_URL / VITE_API_BASE_URL so local vs remote target is explicit.
 * - In PROD on a non-localhost origin, fails loudly in console if no remote API URL is configured.
 */
export const validateFrontendEnv = (): void => {
  if (typeof window === 'undefined') return;
  const env = getViteEnv();
  const configuredUrl = env.VITE_API_URL || env.VITE_API_BASE_URL;
  const customUrl = localStorage.getItem('skillhub_custom_api_url');

  if (env.DEV) {
    console.info('[SkillHub Startup] VITE_API_URL:', env.VITE_API_URL ?? '(undefined)', '| Active API_BASE_URL:', API_BASE_URL);
    if (!configuredUrl && !customUrl) {
      console.warn('[SkillHub Startup] VITE_API_URL is undefined; using relative /api/ proxy.');
    }
  } else if (env.PROD && !configuredUrl && !customUrl) {
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (!isLocalHost) {
      console.error(
        '[SkillHub Startup Error] Neither VITE_API_URL nor VITE_API_BASE_URL is configured in production! API requests will hit /api/ on the frontend host instead of your Django backend.'
      );
    }
  }
};

// Helper to read CSRF token cookie from browser
export const getCsrfToken = (): string | null => {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
};

// Primary Axios Client with withCredentials enabled for HttpOnly cookies & CSRF
// Includes ngrok-skip-browser-warning header to bypass Ngrok free-tier warning page
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true', // Bypasses Ngrok free-tier browser warning interstitial
  },
  timeout: 10000,
  withCredentials: true, // Enables sending and receiving HttpOnly cookies across origins
});

// In-Memory Token Storage (Shielded from XSS localStorage attacks)
let inMemoryAccessToken: string | null = null;

export const setInMemoryToken = (token: string | null): void => {
  inMemoryAccessToken = token;
};

export const getInMemoryToken = (): string | null => {
  return inMemoryAccessToken;
};

// Storage Keys
export const ACCESS_TOKEN_KEY = 'access_token';
export const REFRESH_TOKEN_KEY = 'refresh_token';
export const USER_DATA_KEY = 'skillhub_user';
export const REMEMBER_ME_KEY = 'skillhub_remember_me';

/**
 * Retrieves the active access token, prioritizing in-memory storage,
 * followed by session-scoped sessionStorage, and persistent localStorage.
 */
export const getAccessToken = (): string | null => {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(ACCESS_TOKEN_KEY);
};

export const getRefreshToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(REFRESH_TOKEN_KEY) || localStorage.getItem(REFRESH_TOKEN_KEY);
};

/**
 * Sets access and refresh tokens according to "Remember Me" preference.
 * If rememberMe is false, tokens are stored in memory and sessionStorage only (destroyed on tab close).
 */
export const setTokens = (access: string, refresh?: string, rememberMe = true): void => {
  inMemoryAccessToken = access;
  if (typeof window === 'undefined') return;

  if (rememberMe) {
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.setItem(REMEMBER_ME_KEY, 'true');
    if (refresh) localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  } else {
    sessionStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.removeItem(REMEMBER_ME_KEY);
    if (refresh) sessionStorage.setItem(REFRESH_TOKEN_KEY, refresh);
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
};

export const clearTokens = (): void => {
  inMemoryAccessToken = null;
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_DATA_KEY);
  localStorage.removeItem(REMEMBER_ME_KEY);
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  sessionStorage.removeItem(USER_DATA_KEY);
};

export const isUserLoggedIn = (): boolean => {
  return !!getAccessToken();
};

/**
 * Safely checks whether a JWT access token is expired or within bufferSeconds of expiry.
 */
export const isTokenExpired = (token?: string | null, bufferSeconds = 30): boolean => {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false; // Non-JWT opaque token
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp !== 'number') return false;
    return Date.now() >= (payload.exp - bufferSeconds) * 1000;
  } catch {
    return false;
  }
};

// Single-flight promise lock so concurrent HTTP 401s and WebSocket reconnects share one refresh call
let activeRefreshPromise: Promise<string | null> | null = null;

/**
 * Refreshes the JWT access token via HttpOnly cookie or stored refresh token.
 * Deduplicates concurrent refresh calls to prevent SimpleJWT rotation conflicts.
 */
export const refreshAccessToken = async (): Promise<string | null> => {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = getRefreshToken();
    try {
      const payload = refreshToken ? { refresh: refreshToken } : {};
      const res = await axios.post<{ access: string; refresh?: string }>(
        `${API_BASE_URL}token/refresh/`,
        payload,
        {
          headers: {
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true',
          },
          withCredentials: true,
        }
      );

      if (res.data?.access) {
        const isRemembered =
          typeof window !== 'undefined' && localStorage.getItem(REMEMBER_ME_KEY) === 'true';
        setTokens(res.data.access, res.data.refresh, isRemembered);
        return res.data.access;
      }
      return null;
    } catch {
      clearTokens();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:logout'));
      }
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
};

/**
 * Request Interceptor:
 * 1. Attaches JWT Bearer Token.
 * 2. Attaches X-CSRFToken header for non-GET requests.
 * 3. Removes manual Content-Type for FormData (multipart boundary preservation).
 */
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Always bypass Ngrok free tier browser warning interstitial
    if (config.headers) {
      config.headers['ngrok-skip-browser-warning'] = 'true';
    }

    // Attach CSRF token header if present in cookies for non-safe HTTP methods
    const method = config.method?.toLowerCase() || 'get';
    if (!['get', 'head', 'options'].includes(method)) {
      const csrf = getCsrfToken();
      if (csrf && config.headers) {
        config.headers['X-CSRFToken'] = csrf;
      }
    }

    // Remove manual Content-Type if payload is FormData
    if (config.data instanceof FormData && config.headers) {
      delete config.headers['Content-Type'];
    }

    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

const isHtmlPayload = (data: unknown, headers?: Record<string, any>): boolean => {
  const ct = String(headers?.['content-type'] || headers?.['Content-Type'] || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) {
    return true;
  }
  if (typeof data === 'string') {
    const sample = data.trim().slice(0, 200).toLowerCase();
    return sample.startsWith('<!doctype html') || sample.startsWith('<html') || sample.includes('<head>');
  }
  return false;
};

const buildHtmlFallbackMessage = (): string => {
  return `Backend API unreachable (received HTML instead of JSON from "${API_BASE_URL}"). Configure VITE_API_URL in your deployment environment variables or connect your live backend URL below.`;
};

/**
 * Response Interceptor:
 * 1. Rejects HTML SPA-fallback pages cleanly so callers never parse <!doctype html> as JSON.
 * 2. Silently refreshes expired access token via HttpOnly cookie or stored refresh token on 401.
 */
apiClient.interceptors.response.use(
  (response) => {
    if (isHtmlPayload(response.data, response.headers as Record<string, any>)) {
      const htmlErr = new Error(buildHtmlFallbackMessage()) as Error & { isHtmlFallback?: boolean };
      htmlErr.isHtmlFallback = true;
      return Promise.reject(htmlErr);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Don't retry auth endpoints themselves
    if (
      originalRequest?.url?.includes('token/') || 
      originalRequest?.url?.includes('auth/register/') || 
      originalRequest?.url?.includes('auth/logout/')
    ) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      const newAccessToken = await refreshAccessToken();
      if (newAccessToken) {
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }
        return apiClient(originalRequest);
      }
    }

    // Comprehensive logging for debugging Django REST Framework & Ngrok interactions
    if (error.response) {
      console.error(
        `[DRF API Error] Status: ${error.response.status} (${error.response.statusText}) | Endpoint: ${error.config?.baseURL || ''}${error.config?.url}`,
        '\nPayload sent:', error.config?.data,
        '\nResponse received from Django:', error.response.data,
        '\nError Details (error.toJSON):', error.toJSON ? error.toJSON() : 'N/A'
      );
    } else if (error.request) {
      console.error(
        `[DRF Network Error] No response received from server at: ${error.config?.baseURL || ''}${error.config?.url}`,
        '\nError Message:', error.message,
        '\nError Code:', error.code,
        '\nError toJSON:', error.toJSON ? error.toJSON() : error,
        '\nCheck if Ngrok tunnel is running: ngrok http 8000 --url https://engrainedly-subinvolute-silvana.ngrok-free.dev',
        '\nCheck if Django CORS settings allow origin and ngrok-skip-browser-warning header.'
      );
    } else {
      console.error('[DRF Request Setup Error]:', error.message, error.toJSON ? error.toJSON() : error);
    }

    return Promise.reject(error);
  }
);

/**
 * Extracts and formats human-readable error messages from Django REST Framework responses.
 * Converts {"username": ["..."], "date_of_birth": ["..."]} into formatted strings.
 */
export const extractDjangoErrorMessage = (err: any): string => {
  if (!err) return 'An unexpected error occurred.';
  if (err.isHtmlFallback && typeof err.message === 'string') {
    return err.message;
  }

  const data = err.response?.data;

  // Log raw data so developer can inspect it in DevTools Console
  if (data && !isHtmlPayload(data)) {
    console.warn('[Django Error Data]:', data);
  }

  if (!data) {
    if (typeof err.message === 'string' && (err.message.toLowerCase().includes('<!doctype') || err.message.includes("in' operator"))) {
      return buildHtmlFallbackMessage();
    }
    if (err.message && err.message.includes('Network Error')) {
      return 'Network Error: Cannot connect to the backend server. Please verify your backend server or tunnel is running.';
    }
    return err.message || 'Server is unreachable. Please check your internet connection.';
  }

  // If DRF or static host returned a plain text string or HTML error page
  if (typeof data === 'string') {
    if (isHtmlPayload(data)) {
      return buildHtmlFallbackMessage();
    }
    return data.slice(0, 300);
  }

  if (Array.isArray(data)) {
    return data.join(' ');
  }

  if (typeof data === 'object') {
    // If standard detail message is present
    if (data.detail && typeof data.detail === 'string') {
      return data.detail;
    }

    const messages: string[] = [];

    // Check non_field_errors first
    if (data.non_field_errors) {
      const nfe = Array.isArray(data.non_field_errors) ? data.non_field_errors.join(' ') : String(data.non_field_errors);
      messages.push(nfe);
    }

    for (const [key, value] of Object.entries(data)) {
      if (key === 'non_field_errors' || key === 'detail') continue;

      const formattedKey = key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());

      let text = '';
      if (Array.isArray(value)) {
        text = value.join(' ');
      } else if (typeof value === 'object' && value !== null) {
        text = JSON.stringify(value);
      } else {
        text = String(value);
      }

      messages.push(`${formattedKey}: ${text}`);
    }

    if (messages.length > 0) {
      return messages.join(' | ');
    }
  }

  return 'Registration failed. Please review your details and try again.';
};

export const buildWebSocketUrl = (wsPath: string): string => {
  const normalizedPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  if (typeof window === 'undefined') return `ws://localhost:3000${normalizedPath}`;
  if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
    try {
      const parsed = new URL(API_BASE_URL);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}${normalizedPath}`;
    } catch {
      // Fallback to window location below
    }
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${normalizedPath}`;
};

export default apiClient;
