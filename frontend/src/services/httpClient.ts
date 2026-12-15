import { retireLegacyOfflineState } from './offlineCleanup';
import { REQUEST_BASE_URL } from '../config/env';
import type { AuthSession } from '../types/auth';
import { isSession, sessionStore, type SessionStore } from './session';

export type ApiErrorKind = 'bad-request' | 'unauthorized' | 'forbidden' | 'not-found' | 'conflict' | 'server' | 'unreachable' | 'timeout' | 'invalid-response' | 'http';
export class ApiError extends Error {
  constructor(message: string, public readonly status: number | null = null, public readonly kind: ApiErrorKind = 'http') {
    super(message); this.name = 'ApiError';
  }
}
export function responseError(status: number, data: unknown): ApiError {
  const body = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const details = [...new Set([body.message, body.error].filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => v.trim()))].join(' — ');
  const known: Record<number, [ApiErrorKind, string]> = {
    400: ['bad-request', 'Check the request fields.'],
    401: ['unauthorized', 'Your session is invalid or has expired. Please sign in again.'],
    403: ['forbidden', 'You do not have permission for this resource.'],
    404: ['not-found', 'The requested resource was not found.'],
    409: ['conflict', 'The request conflicts with the current server state.'],
  };
  const [kind, fallback] = known[status] ?? (status >= 500 ? ['server', 'The gateway or service could not complete the request.'] : ['http', `Request failed (HTTP ${status}).`]);
  return new ApiError(`${fallback}${details ? ` ${details}` : ''}`, status, kind as ApiErrorKind);
}
interface RequestOptions { method?: 'GET' | 'POST'; body?: unknown; authenticated?: boolean; signal?: AbortSignal }

/** Injectable transport and store also allow isolated tests without live services. */
export function createHttpClient({ baseUrl = REQUEST_BASE_URL, fetcher = globalThis.fetch.bind(globalThis), store = sessionStore, timeoutMs = 15000 }: {
  baseUrl?: string; fetcher?: typeof fetch; store?: SessionStore; timeoutMs?: number;
} = {}) {
  let refreshing: Promise<AuthSession> | null = null;
  async function send<T>(path: string, options: RequestOptions, token?: string): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await fetcher(`${baseUrl}${path}`, {
        method: options.method ?? 'GET', cache: 'no-store', credentials: 'omit',
        headers: { Accept: 'application/json', ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: options.body === undefined ? undefined : JSON.stringify(options.body), signal: controller.signal,
      });
      if (response.status === 204) return undefined as T;
      const text = await response.text();
      let data: unknown;
      try { data = text ? JSON.parse(text) : undefined; } catch {
        if (!response.ok) throw responseError(response.status, undefined);
        throw new ApiError('The server returned invalid JSON.', response.status, 'invalid-response');
      }
      if (!response.ok) throw responseError(response.status, data);
      return data as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (options.signal?.aborted) throw error;
      throw new ApiError(controller.signal.aborted ? 'The gateway request timed out. Please retry.' : 'Cannot reach the API Gateway. Check the server and your connection.', null, controller.signal.aborted ? 'timeout' : 'unreachable');
    } finally {
      clearTimeout(timer); options.signal?.removeEventListener('abort', abort);
    }
  }
  async function refresh(previous = store.get()): Promise<AuthSession> {
    if (!previous) throw responseError(401, undefined);
    const current = store.get();
    if (!current) throw responseError(401, undefined);
    if (current.accessToken !== previous.accessToken) return current;
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const next = await send<unknown>('/api/auth/refresh', { method: 'POST', body: { refreshToken: previous.refreshToken } });
        if (!isSession(next)) throw new ApiError('The server returned an incomplete session.', 200, 'invalid-response');
        // Logout or a newer login must win over an in-flight refresh.
        if (store.get()?.refreshToken !== previous.refreshToken) throw responseError(401, undefined);
        store.set(next); return next;
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403 || error.kind === 'invalid-response') && store.get()?.refreshToken === previous.refreshToken) store.clear();
        throw error;
      } finally { refreshing = null; }
    })();
    return refreshing;
  }
  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    if (options.authenticated === false) return send<T>(path, options);
    const previous = store.get();
    if (!previous) throw responseError(401, undefined);
    try { return await send<T>(path, options, previous.accessToken); } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || options.signal?.aborted) throw error;
      const next = await refresh(previous);
      if (options.signal?.aborted) throw new DOMException('Request cancelled', 'AbortError');
      try { return await send<T>(path, options, next.accessToken); } catch (retryError) {
        if (retryError instanceof ApiError && retryError.status === 401 && store.get()?.accessToken === next.accessToken) store.clear();
        throw retryError;
      }
    }
  }
  async function logout(): Promise<void> {
    const previous = store.get();
    store.clear(); // Always clear locally, including when the gateway cannot be reached.
    void retireLegacyOfflineState();
    if (previous) await send<void>('/api/auth/logout', { method: 'POST', body: { refreshToken: previous.refreshToken } }, previous.accessToken);
  }
  return { request, refresh, logout };
}
export const httpClient = createHttpClient();
