import { useState, useSyncExternalStore } from 'react';
import { AuthScreen } from './AuthScreen';
import { RealShipmentsView } from './RealShipmentsView';
import { authApi } from '../services/authApi';
import { sessionStore } from '../services/session';
import { API_BASE_URL } from '../config/env';

/** Real mode deliberately never mounts the demo workspace or its local data engine. */
export function RealApp() {
  const session = useSyncExternalStore(sessionStore.subscribe, sessionStore.get, () => null);
  const [page, setPage] = useState<'overview' | 'shipments'>('overview');
  const [notice, setNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = (next: 'overview' | 'shipments') => { setPage(next); window.scrollTo({ top: 0 }); };
  async function logout() {
    setLoggingOut(true); setNotice('You have signed out of this tab.'); setPage('overview');
    try { await authApi.logout(); } catch (failure) {
      setNotice(`The local session was cleared. Server logout could not be confirmed. ${failure instanceof Error ? failure.message : ''}`);
    } finally { setLoggingOut(false); }
  }
  if (!session) return <>
    {notice && <div role="status" className="bg-signal-100 text-ink-900 p-4 text-sm">{notice}</div>}
    <AuthScreen demoAccounts={[]} onBackendAuthenticated={(response) => { sessionStore.set(response); setPage('overview'); setNotice(''); return null; }} />
  </>;
  const scope = `${session.userId}:${session.organizationId}:${session.branchId}`;
  return <div className="min-h-screen bg-canvas text-ink-900 lg:flex">
    <aside aria-label="Real workspace navigation" className="bg-ink-950 text-white lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh p-5 space-y-5">
      <div className="font-display font-bold text-xl border-l-4 border-signal-500 pl-3">DEE-Go</div>
      <span className="badge-signal">Real mode · Phase 1</span>
      <nav aria-label="Gateway workspace" className="flex gap-2 lg:flex-col">{[{id:'overview',label:'Overview'},{id:'shipments',label:'Shipments'}].map(({id,label}) => <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id as 'overview' | 'shipments')} className={`rounded-lg px-3 py-2.5 text-sm text-left ${page === id ? 'bg-signal-500 text-ink-950 font-semibold' : 'text-ink-300 hover:bg-ink-800'}`}>{label}</button>)}</nav>
      <p className="hidden lg:block text-xs leading-relaxed text-ink-300">Only shipment reads are connected. Other operational modules remain available in Mock Mode.</p>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="bg-white border-b border-line p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Workspace breadcrumb" className="text-sm">{page === 'overview' ? <span aria-current="page">Overview</span> : <><button type="button" onClick={() => navigate('overview')} className="underline underline-offset-4">Overview</button><span aria-hidden="true"> / </span><span aria-current="page">Shipments</span></>}</nav>
        <div className="flex flex-wrap items-center gap-3 min-w-0"><span className="text-xs break-all">{session.email}</span><button type="button" onClick={logout} disabled={loggingOut} className="btn-secondary btn-sm">{loggingOut ? 'Signing out…' : 'Log out'}</button></div>
      </header>
      <main className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8">
        {page === 'overview' ? <div className="space-y-5">
          <div><h1 className="text-2xl font-bold">Gateway workspace</h1><p className="mt-2 text-sm text-ink-700">Your session is restored for this tab. Open Shipments to request real data from the gateway.</p></div>
          <section aria-label="Authenticated session" className="card p-5"><h2 className="font-semibold">Account and scope</h2><dl className="grid gap-4 mt-4 sm:grid-cols-3 text-sm">{[['Role',session.role],['Organization ID',session.organizationId ?? 'Not provided'],['Branch ID',session.branchId ?? 'Not provided'],['Team ID',session.teamId ?? 'Not provided'],['Plan',session.plan ?? 'Not provided'],['Email verified',session.emailVerified == null ? 'Not provided' : session.emailVerified ? 'Yes' : 'No']].map(([label,value]) => <div key={label}><dt className="text-xs text-ink-700">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}</dl></section>
          <button type="button" onClick={() => navigate('shipments')} className="card w-full text-left p-6 border-l-4 border-l-signal-500 hover:border-ink-700"><h2 className="text-lg font-semibold">Open Shipments</h2><p className="mt-2 text-sm text-ink-700">Search the branch manifest and inspect a parcel’s current details.</p><span className="block mt-3 text-sm font-semibold underline underline-offset-4">View real shipment list</span></button>
          <p className="text-xs text-ink-700 break-all">Gateway: {API_BASE_URL}. Real-mode records are never replaced with sample data. Session tokens use per-tab sessionStorage for this class demo.</p>
        </div> : <RealShipmentsView key={scope} session={session} />}
      </main>
    </div>
  </div>;
}
