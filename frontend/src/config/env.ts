/** Mock mode remains the default. VITE_* settings are public build configuration. */
export const USE_MOCK_API = String(import.meta.env?.VITE_USE_MOCK_API ?? 'true').trim().toLowerCase() !== 'false';

/** Gateway origin; endpoint paths include /api. Never put secrets in VITE_* variables. */
export const API_BASE_URL = String(import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:8080').trim().replace(/\/+$/, '');
// Dev calls use the same-origin /api proxy; production calls the configured gateway.
export const REQUEST_BASE_URL = import.meta.env?.DEV ? '' : API_BASE_URL;
