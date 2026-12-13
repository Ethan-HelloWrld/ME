import type { AuthSession } from '../types/auth';

export const SESSION_KEY = 'deego.gateway.session.v1';

/** Check restored/network session structure. JWT validity remains the server's decision. */
export function isSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return ['accessToken', 'refreshToken', 'email', 'role'].every((key) => typeof s[key] === 'string' && (s[key] as string).trim().length > 0)
    && s.tokenType === 'Bearer' && Number.isSafeInteger(s.userId) && Number(s.userId) > 0
    && ['organizationId', 'branchId', 'teamId'].every((key) => s[key] === null || (Number.isSafeInteger(s[key]) && Number(s[key]) > 0))
    && (s.plan === null || typeof s.plan === 'string')
    && (s.emailVerified === null || typeof s.emailVerified === 'boolean');
}

export function createSessionStore(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  let current: AuthSession | null = null;
  const listeners = new Set<() => void>();
  try {
    const raw = storage?.getItem(SESSION_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isSession(parsed)) current = parsed;
      else storage?.removeItem(SESSION_KEY);
    }
  } catch { try { storage?.removeItem(SESSION_KEY); } catch { /* Memory-only fallback. */ } }
  return {
    get: () => current,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    set(session: AuthSession) {
      if (!isSession(session)) throw new Error('The server returned an incomplete session.');
      current = { ...session };
      try { storage?.setItem(SESSION_KEY, JSON.stringify(current)); } catch { /* Still usable in memory. */ }
      listeners.forEach((listener) => listener());
    },
    clear() {
      current = null;
      try { storage?.removeItem(SESSION_KEY); } catch { /* Already cleared from memory. */ }
      listeners.forEach((listener) => listener());
    },
  };
}
let tabStorage: Storage | undefined;
try { if (typeof window !== 'undefined') tabStorage = window.sessionStorage; } catch { /* Storage can be blocked. */ }
export const sessionStore = createSessionStore(tabStorage);
export type SessionStore = ReturnType<typeof createSessionStore>;
