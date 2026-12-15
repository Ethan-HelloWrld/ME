import { useState, type FormEvent } from 'react';
import { Truck } from 'lucide-react';
import { authApi } from '../services/authApi';
import type { AuthResponse, BackendRole } from '../types/auth';
import { Brand, LogisticsVisual, PasswordInput, calmError } from './WorkspaceUI';

export function AuthScreen({ onBackendAuthenticated }: {
  onBackendAuthenticated: (response: AuthResponse) => void;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email')).trim(); const password = String(data.get('password'));
    setBusy(true); setError('');
    try {
      const response = register ? await authApi.register({email,password,
        fullName:String(data.get('fullName')).trim(), role:String(data.get('role')) as BackendRole,
        organizationName:String(data.get('organizationName')).trim(),
      }) : await authApi.login({email,password});
      onBackendAuthenticated(response);
    } catch (failure) { setError(calmError(failure)); } finally { setBusy(false); }
  }
  return <div className="auth-shell"><header className="max-w-6xl w-full mx-auto"><Brand/></header>
    <main className="auth-layout"><section className="auth-story"><div className="flex gap-3 items-center text-ink-300"><Truck/>Delivery operations</div>
      <div><h2 className="text-4xl font-bold">A clearer journey.<br/>For every parcel.</h2><p className="mt-4 text-ink-300">Your shipments, branch operations and recovery decisions in one workspace.</p></div>
      <LogisticsVisual/><div className="auth-story-caption"><span>See the status.</span><span>Understand the next step.</span></div>
      <p className="text-ink-300 text-sm">Sign in with your organisation account. Access follows your assigned role and branch.</p></section>
      <section className="auth-form-panel"><h1 className="text-2xl font-bold">{register ? 'Create your account' : 'Log in to DEE-Go'}</h1>
        <p className="mode-explanation">{register ? 'Create an organisation account. Existing team members should use their assigned account.' : 'Enter your work email and password to continue.'}</p>
        <div role="group" aria-label="Authentication options" className="grid grid-cols-2 gap-2 my-5">
          <button type="button" disabled={busy} aria-pressed={!register} className="btn-secondary" onClick={()=>{setRegister(false);setError('');}}>Log in</button>
          <button type="button" disabled={busy} aria-pressed={register} className="btn-secondary" onClick={()=>{setRegister(true);setError('');}}>Register</button></div>
        <form key={String(register)} onSubmit={submit} className="auth-form space-y-4">
          {error && <div className="auth-error" role="alert"><strong>{register ? 'Account could not be created' : 'Unable to sign in'}</strong><p>{error}</p><p>Check the connection or your details and retry below.</p></div>}
          {register && <><label className="field-label">Full name<input name="fullName" required disabled={busy} maxLength={128} autoComplete="name" className="field-input"/></label>
            <label className="field-label">Organisation name<input name="organizationName" required disabled={busy} maxLength={128} className="field-input"/></label>
            <label className="field-label">Account role<select name="role" disabled={busy} className="field-input"><option value="MANAGER">Manager</option><option value="COURIER">Courier</option><option value="CUSTOMER">Customer</option></select></label></>}
          <label className="field-label">Work email<input name="email" type="email" required disabled={busy} autoComplete="email" className="field-input"/></label>
          <label className="field-label" htmlFor="account-password">Password</label><PasswordInput id="account-password" name="password" required minLength={register ? 6 : undefined} maxLength={register ? 72 : undefined} disabled={busy} autoComplete={register ? 'new-password' : 'current-password'}/>
          {register && <p className="text-sm text-ink-700">If your organisation requires additional registration verification, contact your administrator for its supported sign-up flow.</p>}
          <button className="btn-primary w-full" disabled={busy} aria-busy={busy}>{busy ? 'Please wait…' : error ? (register ? 'Retry registration' : 'Retry sign-in') : register ? 'Create account' : 'Sign in'}</button>
        </form>
      </section></main><footer className="max-w-6xl w-full mx-auto text-sm text-ink-700">DEE-Go · Delivery operations</footer></div>;
}
