import { API_BASE_URL, REQUEST_BASE_URL } from '../config/env';
import type { AuthResponse, LoginRequest, RegisterRequest } from '../types/auth';

/** Error with a message safe to show directly to the user. */
export class AuthApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 15000;

function messageForStatus(
  status: number,
  endpoint: 'login' | 'register',
  serverMessage: string | undefined
): string {
  switch (status) {
    case 400:
      return 'Some fields are invalid. Check the email format and use a password of 6–72 characters.';
    case 401:
      return 'Incorrect email or password.';
    case 403:
      return 'This account is not allowed to sign in.';
    case 409:
      return 'That email is already registered. Try signing in instead.';
    case 429:
      return 'Too many attempts. Please wait a moment and try again.';
    case 502:
    case 503:
    case 504:
      // Vite dev proxy answers 502 when user-service is not running.
      return `Cannot reach the DEE-Go server at ${API_BASE_URL}. Make sure user-service is running, or set VITE_USE_MOCK_API=true for demo mode.`;
    default:
      if (status >= 500) {
        return endpoint === 'login'
          ? 'The server had a problem signing you in. Please try again shortly.'
          : 'The server had a problem creating your account. Please try again shortly.';
      }
      return serverMessage || `Request failed (HTTP ${status}).`;
  }
}

async function post<TReq, TRes>(
  path: '/auth/login' | '/auth/register',
  body: TReq
): Promise<TRes> {
  const endpoint = path === '/auth/login' ? 'login' : 'register';
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${REQUEST_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AuthApiError('The server took too long to respond. Please try again.');
    }
    throw new AuthApiError(
      `Cannot reach the DEE-Go server at ${API_BASE_URL}. Make sure user-service is running, or set VITE_USE_MOCK_API=true for demo mode.`
    );
  } finally {
    window.clearTimeout(timer);
  }

  if (!response.ok) {
    let serverMessage: string | undefined;
    try {
      const data = (await response.json()) as { message?: unknown; error?: unknown };
      if (typeof data.message === 'string' && data.message.trim()) {
        serverMessage = data.message;
      }
    } catch {
      // Non-JSON error body; fall back to the status-based message.
    }
    throw new AuthApiError(
      messageForStatus(response.status, endpoint, serverMessage),
      response.status
    );
  }

  try {
    return (await response.json()) as TRes;
  } catch {
    throw new AuthApiError('The server returned an unexpected response.', response.status);
  }
}

/** POST /auth/login */
export function login(request: LoginRequest): Promise<AuthResponse> {
  return post<LoginRequest, AuthResponse>('/auth/login', request);
}

/** POST /auth/register */
export function register(request: RegisterRequest): Promise<AuthResponse> {
  return post<RegisterRequest, AuthResponse>('/auth/register', request);
}

export const authApi = { login, register };
