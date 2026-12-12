import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Search,
  ShieldAlert,
  Truck,
  UserPlus,
} from 'lucide-react';
import { USE_MOCK_API } from '../config/env';
import { DEMO_ACCOUNTS } from '../data/seedData';
import { AuthApiError, authApi } from '../services/authApi';
import {
  AuthResponse,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../types/auth';
import { DemoAccount, UserRole } from '../types/logistics';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  demoAccounts: DemoAccount[];
  onSelectAccount?: (account: DemoAccount) => void;
  onEnterReceiverTracking?: () => void;
  onSignUpAccount?: (
    name: string,
    email: string,
    organization: string,
    role: 'manager' | 'courier'
  ) => void;
  /** Called after a successful real user-service login/register (mock mode off). */
  onBackendAuthenticated?: (
    response: AuthResponse,
    hints: { fullName?: string; organization?: string }
  ) => string | null;
}

export function AuthScreen({
  demoAccounts,
  onSelectAccount,
  onEnterReceiverTracking,
  onSignUpAccount,
  onBackendAuthenticated,
}: AuthScreenProps) {
  const mock = USE_MOCK_API;
  const [authTab, setAuthTab] = useState<'quick' | 'login' | 'signup'>(
    mock ? 'quick' : 'login'
  );
  const [loginEmail, setLoginEmail] = useState(mock ? 'ops@saharadeliveries.demo' : '');
  const [loginPassword, setLoginPassword] = useState(mock ? 'demo1234' : '');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpOrg, setSignUpOrg] = useState(mock ? 'Sahara Deliveries' : '');
  const [signUpRole, setSignUpRole] = useState<'manager' | 'courier'>('manager');
  const [signUpError, setSignUpError] = useState<string | null>(null);

  const errorText = (err: unknown) =>
    err instanceof AuthApiError
      ? err.message
      : 'Something went wrong. Please try again.';

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!mock) {
      setLoginError(null);
      setSubmitting(true);
      try {
        const res = await authApi.login({
          email: loginEmail.trim(),
          password: loginPassword,
        });
        const rejected = onBackendAuthenticated?.(res, {});
        if (rejected) setLoginError(rejected);
      } catch (err) {
        setLoginError(errorText(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const match = demoAccounts.find(
      (a) => a.email.toLowerCase() === loginEmail.trim().toLowerCase()
    );
    if (!match) {
      setLoginError(
        'No demo account found for that email. Pick a sample account or use Demo Sign Up.'
      );
      return;
    }
    setLoginError(null);
    onSelectAccount?.(match);
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!signUpName.trim() || !signUpEmail.trim() || !signUpOrg.trim()) {
      setSignUpError('Please complete name, email, and business/team name.');
      return;
    }
    if (!mock) {
      if (
        signUpPassword.length < PASSWORD_MIN_LENGTH ||
        signUpPassword.length > PASSWORD_MAX_LENGTH
      ) {
        setSignUpError(
          `Password must be ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters.`
        );
        return;
      }
      setSignUpError(null);
      setSubmitting(true);
      try {
        const res = await authApi.register({
          email: signUpEmail.trim(),
          password: signUpPassword,
          fullName: signUpName.trim(),
          role: signUpRole === 'manager' ? 'MANAGER' : 'COURIER',
          organizationName: signUpOrg.trim(),
        });
        const rejected = onBackendAuthenticated?.(res, {
          fullName: signUpName.trim(),
          organization: signUpOrg.trim(),
        });
        if (rejected) setSignUpError(rejected);
      } catch (err) {
        setSignUpError(errorText(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }
    setSignUpError(null);
    onSignUpAccount?.(
      signUpName.trim(),
      signUpEmail.trim(),
      signUpOrg.trim(),
      signUpRole
    );
  };

  const roleBadge: Record<
    Exclude<UserRole, 'receiver'>,
    { label: string; Icon: typeof Building2 }
  > = {
    manager: { label: 'Manager workspace', Icon: ShieldAlert },
    courier: { label: 'Courier app', Icon: Truck },
  };

  return (
    <div className="min-h-screen bg-canvas text-ink-900 flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-display text-2xl font-bold tracking-tight text-ink-900 border-l-4 border-signal-500 pl-3">
            DEE-Go
          </div>
          <div className="text-xs text-slate-500">
            Delivery workspace ·{' '}
            <strong className="text-slate-800">{mock ? 'Sahara Deliveries' : 'API Gateway'}</strong>
          </div>
        </div>
        {mock && <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton label="Install Courier PWA" />
          <button
            type="button"
            onClick={onEnterReceiverTracking}
            className="btn-secondary btn-sm"
          >
            <Search className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>Track a parcel</span>
          </button>
        </div>}
      </header>

      <main className="max-w-6xl w-full mx-auto my-8 sm:my-12 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
        {/* Dispatch identity and workspace overview */}
        <section className="order-2 lg:order-1 lg:col-span-5 rounded-2xl bg-ink-950 text-white p-6 sm:p-8 lg:py-10 space-y-8">
          <div className="flex items-center gap-3 text-ink-300 text-sm">
            <Truck className="h-5 w-5 text-signal-500" aria-hidden="true" />
            {mock ? 'Sahara Deliveries' : 'Read-only shipment workspace'}
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              Every parcel. Every stop. One clear view.
            </h1>
            <p className="text-sm text-ink-300 mt-4 leading-relaxed">
              {mock ? 'Keep your branches, couriers, and deliveries moving together across Sunport Metro.' : 'Sign in through the gateway to view your branch’s shipment manifest.'}
            </p>
          </div>
          <div className="hidden lg:block divide-y divide-ink-800">
            {(mock ? [
              { Icon: Building2, title: 'Manage the dispatch floor', detail: 'Register shipments, assign routes, and review delivery risks.' },
              { Icon: Truck, title: 'Take the route with you', detail: 'Scan parcels, follow stops, and capture proof of delivery.' },
              { Icon: Search, title: 'Keep receivers informed', detail: 'Track a parcel, view delivery updates, or request a new time.' },
            ] : [
              { Icon: Building2, title: 'Your branch manifest', detail: 'Load real records using your authenticated branch assignment.' },
              { Icon: Search, title: 'Inspect shipment details', detail: 'Search tracking numbers and check delivery and pickup states.' },
              { Icon: ShieldAlert, title: 'Read-only access', detail: 'No operational write actions are connected in this phase.' },
            ]).map(({ Icon, title, detail }) => (
              <div key={title} className="flex gap-4 py-4">
                <Icon className="h-5 w-5 shrink-0 text-signal-500 mt-0.5" aria-hidden="true" />
                <div><h2 className="text-sm font-semibold">{title}</h2><p className="text-xs leading-relaxed text-ink-300 mt-1">{detail}</p></div>
              </div>
            ))}
          </div>
          {mock ? (
            <div className="text-xs leading-relaxed text-ink-900 bg-signal-100 rounded-lg p-4">
              <strong>Demo Notice:</strong> Explore with sample accounts. Sign-in is simulated; delivery data stays in this browser. GPS, email, and notifications are simulated.
            </div>
          ) : (
            <div className="text-xs text-ink-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <strong>Live sign-in:</strong> Authentication uses the API Gateway. This phase connects read-only Shipments; no sample operational data is loaded.
            </div>
          )}
        </section>

        {/* Right: Auth Card */}
        <section className="order-1 lg:order-2 lg:col-span-7 card p-5 sm:p-8 space-y-6">
          <div>
            <span className="badge-signal">{mock ? 'Demo workspace' : 'Team workspace'}</span>
            <h2 className="text-2xl font-bold tracking-tight mt-3">{authTab === 'signup' ? 'Create your account' : authTab === 'login' ? 'Log in to DEE-Go' : 'Choose your workspace'}</h2>
            <p className="text-sm text-ink-700 mt-2">{authTab === 'signup' ? 'Choose your role and enter your team details to open your workspace.' : authTab === 'login' ? (mock ? 'Sign in with your team email. Managers start on the dispatch dashboard.' : 'Sign in with your work email to view real shipments.') : 'Choose a sample account to explore dispatch operations or courier deliveries.'}</p>
          </div>
          <div
            role="group"
            aria-label="Authentication options"
            className={`grid ${mock ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 bg-canvas rounded-lg`}
          >
            {mock && (
              <button
                type="button"
                role="button"
                aria-pressed={authTab === 'quick'}
                onClick={() => setAuthTab('quick')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  authTab === 'quick'
                    ? 'bg-white text-ink-900 shadow-xs'
                    : 'text-ink-700 hover:text-ink-900'
                }`}
              >
                Demo accounts
              </button>
            )}
            <button
              type="button"
              role="button"
              aria-pressed={authTab === 'login'}
              onClick={() => setAuthTab('login')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                authTab === 'login'
                  ? 'bg-white text-ink-900 shadow-xs'
                  : 'text-ink-700 hover:text-ink-900'
              }`}
            >
              {mock ? 'Demo login' : 'Log in'}
            </button>
            <button
              type="button"
              role="button"
              aria-pressed={authTab === 'signup'}
              onClick={() => setAuthTab('signup')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                authTab === 'signup'
                  ? 'bg-white text-ink-900 shadow-xs'
                  : 'text-ink-700 hover:text-ink-900'
              }`}
            >
              {mock ? 'Demo register' : 'Register'}
            </button>
          </div>

          {mock && authTab === 'quick' && (
            <div className="space-y-4">
              <p className="text-xs text-ink-700"><strong>For the full dispatch demo:</strong> choose a manager account, then use Run Demo on the dashboard.</p>
              <div className="space-y-2.5">
                {demoAccounts.map((acc) => {
                  const meta = roleBadge[acc.role];
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onSelectAccount?.(acc)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-3 ${acc.role === 'manager' ? 'border-ink-900 bg-canvas hover:bg-signal-100' : 'border-line hover:border-ink-700 hover:bg-canvas'}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-canvas flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-slate-800" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink-900 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-ink-700 mt-1 leading-relaxed break-words">
                            {meta.label} · {acc.organization}{' '}
                            <span className="block text-[11px] text-slate-500 break-all">{acc.email}</span>
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onEnterReceiverTracking}
                  className="w-full p-3.5 rounded-xl border border-amber-300 bg-amber-50/60 hover:bg-amber-50 transition-colors flex items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                      <Search className="w-4 h-4 text-amber-800" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-ink-900">
                        Receiver Tracking Experience
                      </div>
                      <div className="text-xs text-ink-700">
                        Limited parcel view · Track by code or link + simulated email verification
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {authTab === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {loginError && (
                <div role="alert" className="alert-error">
                  {loginError}
                </div>
              )}
              <div>
                <label htmlFor="login-email" className="field-label">
                  {mock ? 'Demo account email' : 'Work email'}
                </label>
                <input
                   id="login-email"
                   type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  disabled={submitting}
                  autoComplete="email"
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="field-label">
                  {mock ? 'Demo passphrase (any value)' : 'Password'}
                </label>
                <input
                   id="login-password"
                   type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  disabled={submitting}
                  autoComplete={mock ? 'off' : 'current-password'}
                  className="field-input"
                />
              </div>
              {mock && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="text-slate-500 py-1">Fill sample email:</span>
                {DEMO_ACCOUNTS.slice(0, 4).map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setLoginEmail(acc.email)}
                    className="px-2 py-1 bg-canvas hover:bg-slate-200 rounded-md font-mono text-ink-700 max-w-full break-all text-left"
                  >
                    {acc.role}: {acc.email}
                  </button>
                ))}
              </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="btn-primary w-full whitespace-normal min-h-11"
              >
                {submitting
                  ? 'Signing in…'
                  : mock
                    ? 'Sign In to Demo Account'
                    : 'Sign In'}
              </button>
            </form>
          )}

          {authTab === 'signup' && (
            <form onSubmit={handleSignUpSubmit} className="space-y-4">
              <p className="text-xs text-ink-700">All fields are required. Choose Manager for the dispatch workspace or Courier for delivery tasks.</p>
              {signUpError && (
                <div role="alert" className="alert-error">
                  {signUpError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="register-name" className="field-label">
                    Full Name
                  </label>
                  <input
                     id="register-name"
                     type="text"
                    required
                    value={signUpName}
                    onChange={(e) => setSignUpName(e.target.value)}
                    disabled={submitting}
                    placeholder="e.g. Jordan Lee"
                    className="field-input"
                  />
                </div>
                <div>
                  <label htmlFor="register-role" className="field-label">
                    Account Role
                  </label>
                  <select
                     id="register-role"
                     value={signUpRole}
                    disabled={submitting}
                    onChange={(e) =>
                      setSignUpRole(e.target.value as 'manager' | 'courier')
                    }
                    className="field-input"
                  >
                    <option value="manager">Team Member / Manager</option>
                    <option value="courier">Courier Driver</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="register-company" className="field-label">
                  Delivery Company / Team Name
                </label>
                <input
                   id="register-company"
                   type="text"
                  required
                  value={signUpOrg}
                  onChange={(e) => setSignUpOrg(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g. Sahara Deliveries"
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="register-email" className="field-label">
                  Email Address
                </label>
                <input
                   id="register-email"
                   type="email"
                  required
                  value={signUpEmail}
                  onChange={(e) => setSignUpEmail(e.target.value)}
                  disabled={submitting}
                  autoComplete="email"
                  placeholder="jordan@saharadeliveries.demo"
                  className="field-input"
                />
              </div>
              {!mock && (
                <div>
                  <label htmlFor="register-password" className="field-label">
                    Password ({PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} characters)
                  </label>
                  <input
                     id="register-password"
                     type="password"
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={PASSWORD_MAX_LENGTH}
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    disabled={submitting}
                    autoComplete="new-password"
                    className="field-input"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="btn-primary w-full whitespace-normal min-h-11"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Creating account…'
                    : mock
                      ? 'Create demo account'
                      : 'Create account'}
                </span>
              </button>
            </form>
          )}
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-line">
        <span>DEE-Go Delivery Platform · {mock ? 'Sahara Deliveries Demo' : 'Gateway workspace'}</span>
        <span>Branches, routes, and deliveries in one workspace</span>
      </footer>
    </div>
  );
}
