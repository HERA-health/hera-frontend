import { beginExternalCalendarRequest, receiveExternalCalendarNotice, clearExternalCalendarNotice } from './externalCalendarNotice';
import { notifyLegalUpdate } from './legalEvents';
import { GeneralRateLimitError, PublicDiscoveryRateLimitError, getGeneralRateLimitRetryAt, getRateLimitSessionGeneration, isGeneralRead, isGeneralRateLimited, isDiscoveryRequest, recordGeneralRateLimit } from './generalRateLimit';
import axios, {
  AxiosError,
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from 'axios';
import { Platform } from 'react-native';
import { clearCalendarProof } from './googleCalendarIntent';
import getEnvVars from '../config/api';
import {
  clearPersistedRefreshToken,
  getPersistedRefreshToken,
  persistRefreshToken,
} from './secureSessionStorage';
import type { LegalAcceptanceStatus } from './legalService';
import type { BackendUserType } from './authService';

const { apiUrl } = getEnvVars();
const API_BASE_URL = apiUrl;
const API_DEBUG_LOGGING_ENABLED = __DEV__ && process.env.EXPO_PUBLIC_DEBUG_API === 'true';
const IS_WEB_PLATFORM = Platform.OS === 'web';
const logUrl = (url?: string) => url?.replace(/\/(clinical|clients)\/.*$/i, '/$1/[private]');

const logApiDebug = (message: string, meta?: Record<string, unknown>) => {
  if (!API_DEBUG_LOGGING_ENABLED) {
    return;
  }

  if (meta) {
    console.log(`[api] ${message}`, meta);
    return;
  }

  console.log(`[api] ${message}`);
};

const buildSessionExpiredError = (): Error & { code: string } => {
  const error = new Error(
    'Tu sesión ya no está activa. Vuelve a iniciar sesión para continuar.'
  ) as Error & { code: string };
  error.code = 'SESSION_EXPIRED';
  return error;
};

const buildNetworkError = (): Error & { code: string } => {
  const error = new Error(
    'No hemos podido conectar con HERA. Revisa tu conexión e inténtalo de nuevo.'
  ) as Error & { code: string };
  error.code = 'NETWORK_ERROR';
  return error;
};

const buildTimeoutError = (): Error & { code: string } => {
  const error = new Error(
    'La operación está tardando más de lo normal. Inténtalo de nuevo en unos segundos.'
  ) as Error & { code: string };
  error.code = 'REQUEST_TIMEOUT';
  return error;
};

let accessToken: string | null = null;
let sessionUserId: string | null = null;
let webRefreshToken: string | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export interface InitializedAuthSession {
  token: string;
  user: InitializedAuthUser | null;
  legalStatus: LegalAcceptanceStatus | null;
}

interface InitializedAuthUser {
  id: string;
  email: string;
  name: string;
  userType: BackendUserType;
  phone?: string | null;
  birthDate?: string | null;
  gender?: string | null;
  occupation?: string | null;
  avatar?: string | null;
  emailVerified?: boolean;
  isAdmin?: boolean;
  specialist?: {
    verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | null;
    verificationSubmittedAt?: string | null;
  };
}

let refreshPromise: Promise<InitializedAuthSession | null> | null = null;

export const publicApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: IS_WEB_PLATFORM,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: IS_WEB_PLATFORM,
  headers: {
    'Content-Type': 'application/json',
  },
});

const isAuthEndpoint = (url = ''): boolean =>
  url.includes('/auth/login') ||
  url.includes('/auth/register') ||
  url.includes('/auth/google') ||
  url.includes('/auth/refresh') ||
  url.includes('/auth/logout');

const setAuthorizationHeader = (
  config: InternalAxiosRequestConfig,
  token: string
): InternalAxiosRequestConfig => {
  if (!config.headers) {
    config.headers = new AxiosHeaders();
  }

  const headers =
    config.headers instanceof AxiosHeaders ? config.headers : new AxiosHeaders(config.headers);
  headers.set('Authorization', `Bearer ${token}`);
  config.headers = headers;

  return config;
};

const clearAuthorizationHeader = (
  config: InternalAxiosRequestConfig
): InternalAxiosRequestConfig => {
  if (!config.headers) {
    return config;
  }

  const headers =
    config.headers instanceof AxiosHeaders ? config.headers : new AxiosHeaders(config.headers);
  headers.delete('Authorization');
  config.headers = headers;

  return config;
};

const normalizeMultipartHeaders = (
  config: InternalAxiosRequestConfig
): InternalAxiosRequestConfig => {
  if (typeof FormData === 'undefined' || !(config.data instanceof FormData)) {
    return config;
  }

  if (!config.headers) {
    config.headers = new AxiosHeaders();
  }

  const headers =
    config.headers instanceof AxiosHeaders ? config.headers : new AxiosHeaders(config.headers);

  // Let the runtime set the multipart boundary instead of inheriting the JSON default.
  headers.delete('Content-Type');
  config.headers = headers;

  return config;
};

const clearAccessToken = () => {
  accessToken = null;
};

const clearWebRefreshToken = () => {
  webRefreshToken = null;
};

export const setAuthSession = async (token: string, refreshToken: string, userId: string): Promise<void> => {
  accessToken = token;
  sessionUserId = userId;

  if (IS_WEB_PLATFORM) {
    webRefreshToken = refreshToken;
    await clearPersistedRefreshToken();
    return;
  }

  clearWebRefreshToken();
  await persistRefreshToken(refreshToken);
};

export const clearAuthSession = async (): Promise<void> => {
  clearExternalCalendarNotice();
  sessionUserId = null;
  clearAccessToken();
  clearWebRefreshToken();
  await Promise.all([clearPersistedRefreshToken(), clearCalendarProof()]);
};

const refreshAccessToken = async (): Promise<InitializedAuthSession | null> => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const refreshToken = IS_WEB_PLATFORM ? webRefreshToken : await getPersistedRefreshToken();

      if (!IS_WEB_PLATFORM && !refreshToken) {
        await clearAuthSession();
        return null;
      }

      const response = await publicApi.post<{
        success: boolean;
        data?: {
          token: string;
          refreshToken: string;
          user: InitializedAuthUser;
          legalStatus?: LegalAcceptanceStatus;
        };
      }>(
        '/auth/refresh',
        refreshToken ? { refreshToken } : {}
      );

      // Another tab can replace the web cookie. Never resume this user's
      // workspace (including a pending chat) with someone else's credentials.
      const renewed = response.data.data;
      if (!response.data.success || !renewed?.user?.id || (sessionUserId && sessionUserId !== renewed.user.id)) {
        await clearAuthSession();
        return null;
      }

      await setAuthSession(renewed.token, renewed.refreshToken, renewed.user.id);
      return {
        token: renewed.token,
        user: renewed.user,
        legalStatus: renewed.legalStatus ?? null,
      };
    } catch {
      await clearAuthSession();
      return null;
    }
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
};

export const initializeAuth = async (): Promise<InitializedAuthSession | null> => refreshAccessToken();

export const registerSessionExpiredHandler = (handler: (() => void) | null): void => {
  sessionExpiredHandler = handler;
};

export const logoutServerSession = async (): Promise<void> => {
  try {
    const refreshToken = IS_WEB_PLATFORM ? webRefreshToken : await getPersistedRefreshToken();

    if (refreshToken) {
      await publicApi.post('/auth/logout', { refreshToken });
    } else if (IS_WEB_PLATFORM) {
      await publicApi.post('/auth/logout', {});
    }
  } catch {
    // Ignore logout transport errors and clear local session regardless.
  } finally {
    await clearAuthSession();
  }
};

const requestSessions = new WeakMap<object, number>();

api.interceptors.request.use(
  (config) => {
    // A failed preference check can fall back to local help. Even that POST
    // needs this tab's session, never just a shared browser cookie.
    if (!accessToken && config.url === '/professional-assistant') {
      throw new axios.CanceledError('Sesión del asistente finalizada');
    }
    requestSessions.set(config, getRateLimitSessionGeneration());
    beginExternalCalendarRequest(config, config.url);
    if (isGeneralRead(config.url, config.method) && isGeneralRateLimited()) {
      throw new GeneralRateLimitError(getGeneralRateLimitRetryAt());
    }
    if (accessToken) {
      setAuthorizationHeader(config, accessToken);
    } else {
      clearAuthorizationHeader(config);
    }

    normalizeMultipartHeaders(config);

    logApiDebug('request', {
      method: config.method?.toUpperCase(),
      url: logUrl(config.url),
      hasBody: config.data !== undefined,
    });

    return config;
  },
  (error) => {
    if (API_DEBUG_LOGGING_ENABLED) {
      console.error('[api] request error');
    }

    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    if (requestSessions.get(response.config) === getRateLimitSessionGeneration()) receiveExternalCalendarNotice(response.config, response.data, response.config.method);
    logApiDebug('response', {
      status: response.status,
      url: logUrl(response.config.url),
    });

    return response;
  },
  async (error: AxiosError<unknown>) => {
    if (error instanceof GeneralRateLimitError) return Promise.reject(error);
    if (axios.isCancel(error)) return Promise.reject(error);
    const body = error.response?.data;
    // Public browsing uses a separate server quota. Even an older deployment's
    // general 429 here must not freeze the authenticated workspace locally.
    if (error.response?.status === 429 && error.config
      && isDiscoveryRequest(error.config.url, error.config.method)) {
      return Promise.reject(new PublicDiscoveryRateLimitError(
        body && typeof body === 'object' && 'retryAfter' in body ? body.retryAfter : undefined,
        error.response.headers['retry-after'],
      ));
    }
    if (body && typeof body === 'object' && 'code' in body && (body.code === 'LEGAL_ACCEPTANCE_REQUIRED' || body.code === 'LEGAL_DOCUMENT_VERSION_CHANGED')) notifyLegalUpdate();
    if (error.response?.status === 429 && typeof body === 'object' && body !== null
      && (('limiter' in body && body.limiter === 'general')
        || (!('limiter' in body) && 'message' in body
          && body.message === 'Demasiadas solicitudes. Por favor, espera un momento antes de intentar de nuevo.'))
      && error.config && requestSessions.get(error.config) === getRateLimitSessionGeneration()) {
      recordGeneralRateLimit('retryAfter' in body ? body.retryAfter : undefined, error.response.headers['retry-after']);
      return Promise.reject(new GeneralRateLimitError(getGeneralRateLimitRetryAt()));
    }

    if (API_DEBUG_LOGGING_ENABLED) {
      console.error('[api] response error', {
        status: error.response?.status,
        url: logUrl(error.config?.url),
      });
    }

    if (!error.response) {
      if (error.code === 'ECONNABORTED') {
        return Promise.reject(buildTimeoutError());
      }

      return Promise.reject(buildNetworkError());
    }

    const originalRequest = error.config as (InternalAxiosRequestConfig & {
      _retry?: boolean;
    }) | null;

    if (
      error.response.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint(originalRequest.url)
    ) {
      originalRequest._retry = true;
      const nextSession = await refreshAccessToken();

      if (nextSession) {
        // A refresh may have picked up another account in a shared browser.
        // Let the user retry sensitive operations in the current session.
        if (originalRequest.url?.endsWith('/ai/note-draft')
          || (originalRequest.method !== 'get' && /^\/professional-assistant(?:\/privacy)?$/.test(originalRequest.url ?? ''))) {
          return Promise.reject(error);
        }
        setAuthorizationHeader(originalRequest, nextSession.token);
        return api(originalRequest);
      }

      sessionExpiredHandler?.();
      return Promise.reject(buildSessionExpiredError());
    }

    if (
      error.response.status === 401 &&
      originalRequest &&
      originalRequest._retry &&
      !isAuthEndpoint(originalRequest.url)
    ) {
      await clearAuthSession();
      sessionExpiredHandler?.();
      return Promise.reject(buildSessionExpiredError());
    }

    return Promise.reject(error);
  }
);

export default api;
