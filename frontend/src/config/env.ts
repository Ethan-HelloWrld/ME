/**
 * Frontend runtime configuration read from Vite env variables.
 * See `.env.example` for the available settings.
 */

/** Mock mode is the default; only the exact string "false" switches to the real backend. */
export const USE_MOCK_API: boolean =
  String(import.meta.env.VITE_USE_MOCK_API ?? 'true').trim().toLowerCase() !== 'false';

const configuredBaseUrl = String(import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8081')
  .trim()
  .replace(/\/+$/, '');

/** The user-service URL as configured (shown in error messages). */
export const API_BASE_URL: string = configuredBaseUrl;

/**
 * Base URL actually used for requests.
 * In dev, requests stay same-origin and the Vite proxy forwards `/auth/*` to
 * API_BASE_URL (user-service has no CORS config). Production builds call it directly.
 */
export const REQUEST_BASE_URL: string = import.meta.env.DEV ? '' : configuredBaseUrl;
