import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Search,
  ShieldAlert,
  Truck,
  UserPlus,
} from 'lucide-react';
import { DEMO_ACCOUNTS } from '../data/seedData';
import { DemoAccount, UserRole } from '../types/logistics';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  demoAccounts: DemoAccount[];
  onSelectAccount: (account: DemoAccount) => void;
  onEnterReceiverTracking: () => void;
  onSignUpAccount: (
    name: string,
    email: string,
    organization: string,
    role: 'manager' | 'courier'
  ) => void;
}

export function AuthScreen({
  demoAccounts,
  onSelectAccount,
  onEnterReceiverTracking,
  onSignUpAccount,
}: AuthScreenProps) {
  const [authTab, setAuthTab] = useState<'quick' | 'login' | 'signup'>('quick');
  const [loginEmail, setLoginEmail] = useState('ops@saharadeliveries.demo');
  const [loginPassword, setLoginPassword] = useState('demo1234');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpOrg, setSignUpOrg] = useState('Sahara Deliveries');
  const [signUpRole, setSignUpRole] = useState<'manager' | 'courier'>('manager');
  const [signUpError, setSignUpError] = useState<string | null>(null);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    onSelectAccount(match);
  };

  const handleSignUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!signUpName.trim() || !signUpEmail.trim() || !signUpOrg.trim()) {
      setSignUpError('Please complete name, email, and business/team name.');
      return;
    }
    setSignUpError(null);
    onSignUpAccount(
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
    manager: { label: 'Team Member / Operations Manager', Icon: ShieldAlert },
    courier: { label: 'Courier Mobile App (PWA)', Icon: Truck },
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-display text-xl font-bold tracking-tight text-slate-900">
            DEE-Go
          </div>
          <div className="text-xs text-slate-500">
            Multi-company delivery platform · Active business:{' '}
            <strong className="text-slate-800">Sahara Deliveries</strong>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <PWAInstallButton label="Install Courier PWA" />
          <button
            type="button"
            onClick={onEnterReceiverTracking}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
          >
            <Search className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>Receiver Tracking (No Account)</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Platform Model & Role Overview */}
        <section className="lg:col-span-5 space-y-5 pt-2">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Branch-to-doorstep delivery management on one platform.
            </h1>
            <p className="text-sm text-slate-600 mt-3 leading-relaxed">
              This interactive demo models <strong>Sahara Deliveries</strong> operating multiple Sunport Metro branches, couriers, and fleet routes on <strong>DEE-Go</strong>—designed for future Spring Cloud services on Vultr and Vercel hosting.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
            <div className="font-semibold text-slate-900">
              Three roles in DEE-Go
            </div>
            <ul className="space-y-2 text-slate-600">
              <li>
                <strong className="text-slate-900">1. Team Member / Manager:</strong>{' '}
                Create shipments from saved branch addresses, manage branches, plan & assign courier routes, review auto-detected schedule risks, and inspect reports.
              </li>
              <li>
                <strong className="text-slate-900">2. Courier (Installable PWA):</strong>{' '}
                Scan parcel QR codes to accept custody (locking shipment details), preview multi-parcel routes, follow stops, and confirm drop-offs with photo proof.
              </li>
              <li>
                <strong className="text-slate-900">3. Receiver:</strong>{' '}
                Open tracking links or enter a tracking number (`SD-2026-1041`), complete a simulated email check, inspect status/photo proof, or request a reschedule.
              </li>
            </ul>
          </div>

          <div className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <strong>Demo Notice:</strong> Login and sign-up below simulate role switching locally in browser storage. No real authentication, email sending, live GPS, or external notification dispatch is active.
          </div>
        </section>

        {/* Right: Auth Card */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div
            role="tablist"
            aria-label="Authentication options"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'quick'}
              onClick={() => setAuthTab('quick')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                authTab === 'quick'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Demo Role Switcher
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'login'}
              onClick={() => setAuthTab('login')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                authTab === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Demo Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signup'}
              onClick={() => setAuthTab('signup')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                authTab === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Demo Sign Up
            </button>
          </div>

          {authTab === 'quick' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {demoAccounts.map((acc) => {
                  const meta = roleBadge[acc.role];
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onSelectAccount(acc)}
                      className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-slate-800" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {meta.label} · {acc.organization} ·{' '}
                            <span className="font-mono">{acc.email}</span>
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
                      <div className="text-sm font-semibold text-slate-900">
                        Receiver Tracking Experience
                      </div>
                      <div className="text-xs text-slate-600">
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
                <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {loginError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Demo Account Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Demo Passphrase (Simulated)
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="text-slate-500 py-1">Fill sample email:</span>
                {DEMO_ACCOUNTS.slice(0, 4).map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setLoginEmail(acc.email)}
                    className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-md font-mono text-slate-700"
                  >
                    {acc.role}: {acc.email}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Sign In to Demo Account
              </button>
            </form>
          )}

          {authTab === 'signup' && (
            <form onSubmit={handleSignUpSubmit} className="space-y-4">
              {signUpError && (
                <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {signUpError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={signUpName}
                    onChange={(e) => setSignUpName(e.target.value)}
                    placeholder="e.g. Jordan Lee"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Account Role
                  </label>
                  <select
                    value={signUpRole}
                    onChange={(e) =>
                      setSignUpRole(e.target.value as 'manager' | 'courier')
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
                  >
                    <option value="manager">Team Member / Manager</option>
                    <option value="courier">Courier Driver</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Delivery Company / Team Name
                </label>
                <input
                  type="text"
                  required
                  value={signUpOrg}
                  onChange={(e) => setSignUpOrg(e.target.value)}
                  placeholder="e.g. Sahara Deliveries"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={signUpEmail}
                  onChange={(e) => setSignUpEmail(e.target.value)}
                  placeholder="jordan@saharadeliveries.demo"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Create Demo Account & Enter Workspace</span>
              </button>
            </form>
          )}
        </section>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200">
        <span>DEE-Go Delivery Platform · Sahara Deliveries Demo</span>
        <span>Frontend for Vercel · API-ready for Spring Cloud on Vultr</span>
      </footer>
    </div>
  );
}
