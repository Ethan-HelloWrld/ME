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
import { authApi } from '../services/authApi';
import {
  AuthResponse,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../types/auth';
import { DemoAccount, UserRole } from '../types/logistics';
import { PWAInstallButton } from './PWAInstallButton';
import { Brand, LogisticsVisual, PasswordInput, calmError } from './WorkspaceUI';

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

  const errorText = calmError;
  const [fieldIssues, setFieldIssues] = useState<Record<string, string>>({});
  const showFieldIssue = (event: React.InvalidEvent<HTMLFormElement>) => {
    const field = event.target as HTMLInputElement;
    setFieldIssues(previous => ({ ...previous, [field.id]: field.validity.typeMismatch ? 'Enter a valid email address.' : field.validity.tooShort || field.validity.tooLong ? 'Check the password length shown above.' : 'Please complete this field.' }));
  };
  const clearFieldIssue = (event: React.FormEvent<HTMLFormElement>) => {
    const field = event.target as HTMLInputElement;
    if (field.id) setFieldIssues(previous => ({ ...previous, [field.id]: '' }));
  };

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
    <div className="auth-shell">
      <header className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
        <Brand />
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

      <main className="auth-layout">
        {/* Dispatch identity and workspace overview */}
        <section className="auth-story">
          <div className="flex items-center gap-3 text-ink-300 text-sm">
            <Truck className="h-5 w-5 text-signal-500" aria-hidden="true" />
            {mock ? 'Sahara Deliveries' : 'Read-only shipment workspace'}
          </div>
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              A clearer journey.
              For every parcel.
            </h2>
            <p className="text-sm text-ink-300 mt-4 leading-relaxed">
              {mock ? 'Keep your branches, couriers, and deliveries moving together across Sunport Metro.' : 'Sign in through the gateway to view your branch’s shipment manifest.'}
            </p>
          </div>
          <LogisticsVisual />
          <div className="auth-story-caption"><span>See the status.</span><span>Understand the next step.</span></div>
          {mock ? (
            <div className="text-xs leading-relaxed text-ink-900 bg-signal-100 rounded-lg p-4">
              <strong>Demo Mode.</strong> Explore sample accounts and simulated delivery workflows in this browser.
            </div>
          ) : (
            <div className="text-xs text-ink-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <strong>Real Mode.</strong> Sign in to view your branch’s real shipments with read-only access.
            </div>
          )}
        </section>

        {/* Right: Auth Card */}
        <section className="auth-form-panel space-y-6">
          <div>
            <span className="mode-label">{mock ? 'Demo Mode' : 'Real Mode'}</span>            <p className="mode-explanation">{mock ? 'Sample accounts and simulated workflows, stored in this browser.' : 'Your real branch shipments, with read-only access.'}</p>
            <h1 className="text-2xl font-bold tracking-tight mt-3">{authTab === 'signup' ? 'Create your account' : authTab === 'login' ? 'Log in to DEE-Go' : 'Choose your workspace'}</h1>
            <p className="text-sm text-ink-700 mt-2">{authTab === 'signup' ? 'Set up your account and team workspace.' : authTab === 'login' ? (mock ? 'Sign in with your team email. Managers start on the dispatch dashboard.' : 'Sign in with your work email to view real shipments.') : 'Choose a sample account to explore dispatch operations or courier deliveries.'}</p>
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
            <form onSubmit={handleLoginSubmit} onInvalid={showFieldIssue} onInput={clearFieldIssue} className="space-y-4 auth-form">
              {loginError && (
                <div role="alert" className="auth-error"><strong>Unable to sign in</strong><p>{loginError}</p><button type="submit" disabled={submitting} className="text-button">Retry sign-in</button></div>
              )}
              <div>
                <label htmlFor="login-email" className="field-label">
                  {mock ? 'Demo account email' : 'Work email'}
                </label>
                <input
                   id="login-email" aria-invalid={!!fieldIssues['login-email']} aria-describedby={fieldIssues['login-email'] ? 'login-email-issue' : undefined}
                   type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  disabled={submitting}
                  autoComplete="email"
                  className="field-input"
                />
                {fieldIssues['login-email'] && <p id="login-email-issue" className="field-error" role="alert">{fieldIssues['login-email']}</p>}
              </div>
              <div>
                <label htmlFor="login-password" className="field-label">
                  {mock ? 'Demo passphrase (any value)' : 'Password'}
                </label>
                <PasswordInput
                   id="login-password" aria-invalid={!!fieldIssues['login-password']} aria-describedby={fieldIssues['login-password'] ? 'login-password-issue' : undefined}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  disabled={submitting}
                  autoComplete={mock ? 'off' : 'current-password'}
                  className="field-input"
                />
                {fieldIssues['login-password'] && <p id="login-password-issue" className="field-error" role="alert">{fieldIssues['login-password']}</p>}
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
              {!mock && <p className="auth-session-note">Session expired? Sign in again to continue securely.</p>}
            </form>
          )}

          {authTab === 'signup' && (
            <form onSubmit={handleSignUpSubmit} onInvalid={showFieldIssue} onInput={clearFieldIssue} className="space-y-4 auth-form">
              <p className="text-xs text-ink-700">All fields are required. Your role determines your account access.</p>
              {signUpError && (
                <div role="alert" className="auth-error"><strong>Account could not be created</strong><p>{signUpError}</p><button type="submit" disabled={submitting} className="text-button">Retry registration</button></div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="register-name" className="field-label">
                    Full Name
                  </label>
                  <input
                     id="register-name" aria-invalid={!!fieldIssues['register-name']} aria-describedby={fieldIssues['register-name'] ? 'register-name-issue' : undefined}
                     type="text"
                    required
                    value={signUpName}
                    onChange={(e) => setSignUpName(e.target.value)}
                    disabled={submitting}
                    placeholder="e.g. Jordan Lee"
                    className="field-input"
                  />
                {fieldIssues['register-name'] && <p id="register-name-issue" className="field-error" role="alert">{fieldIssues['register-name']}</p>}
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
                   id="register-company" aria-invalid={!!fieldIssues['register-company']} aria-describedby={fieldIssues['register-company'] ? 'register-company-issue' : undefined}
                   type="text"
                  required
                  value={signUpOrg}
                  onChange={(e) => setSignUpOrg(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g. Sahara Deliveries"
                  className="field-input"
                />
                {fieldIssues['register-company'] && <p id="register-company-issue" className="field-error" role="alert">{fieldIssues['register-company']}</p>}
              </div>
              <div>
                <label htmlFor="register-email" className="field-label">
                  Email Address
                </label>
                <input
                   id="register-email" aria-invalid={!!fieldIssues['register-email']} aria-describedby={fieldIssues['register-email'] ? 'register-email-issue' : undefined}
                   type="email"
                  required
                  value={signUpEmail}
                  onChange={(e) => setSignUpEmail(e.target.value)}
                  disabled={submitting}
                  autoComplete="email"
                  placeholder="you@company.com"
                  className="field-input"
                />
                {fieldIssues['register-email'] && <p id="register-email-issue" className="field-error" role="alert">{fieldIssues['register-email']}</p>}
              </div>
              {!mock && (
                <div>
                  <label htmlFor="register-password" className="field-label">
                    Password ({PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} characters)
                  </label>
                  <PasswordInput
                     id="register-password" aria-invalid={!!fieldIssues['register-password']} aria-describedby={fieldIssues['register-password'] ? 'register-password-issue' : undefined}
                    required
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={PASSWORD_MAX_LENGTH}
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    disabled={submitting}
                    autoComplete="new-password"
                    className="field-input"
                  />
                {fieldIssues['register-password'] && <p id="register-password-issue" className="field-error" role="alert">{fieldIssues['register-password']}</p>}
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
