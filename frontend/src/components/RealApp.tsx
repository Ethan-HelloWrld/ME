import { useState, useSyncExternalStore } from 'react';
import { AuthScreen } from './AuthScreen';
import { RealShipmentsView } from './RealShipmentsView';
import { authApi } from '../services/authApi';
import { sessionStore } from '../services/session';
import { ArrowRight, ChevronRight, LayoutDashboard, LogOut, Package, ShieldCheck } from 'lucide-react';
import { Brand, LogisticsVisual, calmError } from './WorkspaceUI';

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
      setNotice(`You are signed out of this tab. Server sign-out could not be confirmed. ${calmError(failure)}`);
    } finally { setLoggingOut(false); }
  }
  if (!session) return <>
    {notice && <div role="status" className="bg-signal-100 text-ink-900 p-4 text-sm">{notice}</div>}
    <AuthScreen demoAccounts={[]} onBackendAuthenticated={(response) => { sessionStore.set(response); setPage('overview'); setNotice(''); return null; }} />
  </>;
  const scope = `${session.userId}:${session.organizationId}:${session.branchId}`;
  return <div className="real-shell">
    <a href="#workspace-content" className="skip-link">Skip to content</a>
    <aside aria-label="Real workspace navigation" className="workspace-sidebar">
      <Brand inverse />
      <div className="sidebar-mode"><span className="connection-dot"/>Real Mode<span>Read-only</span></div>
      <nav aria-label="Gateway workspace"><p className="nav-group-label">Workspace</p>{[{id:'overview',label:'Overview',icon:LayoutDashboard},{id:'shipments',label:'Shipments',icon:Package}].map(({id,label,icon:Icon}) => <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id as 'overview' | 'shipments')} className={`workspace-nav-item ${page === id ? 'is-active' : ''}`}><Icon size={19}/><span>{label}</span>{page === id && <ChevronRight size={16}/>}</button>)}</nav>
      <div className="sidebar-note"><ShieldCheck size={20}/><strong>Explore with confidence</strong><p>View your branch’s shipments. Operational changes are unavailable in this workspace.</p></div>
      <div className="sidebar-footer">DEE-Go <span>Phase 1</span></div>
    </aside>
    <div className="workspace-body">
      <header className="workspace-topbar">
        <nav aria-label="Workspace breadcrumb"><button type="button" onClick={() => navigate('overview')}>Workspace</button><ChevronRight size={14}/><span aria-current="page">{page === 'overview' ? 'Overview' : 'Shipments'}</span></nav>
        <div className="workspace-account"><span className="account-avatar" aria-hidden="true">{session.email.charAt(0).toUpperCase()}</span><div><span className="account-email">{session.email}</span><span className="account-role">{session.role.toLowerCase()}</span></div><button type="button" onClick={logout} disabled={loggingOut} className="logout-button"><LogOut size={16}/><span>{loggingOut ? 'Signing out…' : 'Log out'}</span></button></div>
      </header>
      <main id="workspace-content" className="workspace-content" tabIndex={-1}>
        {page === 'overview' ? <div className="overview-page">
          <div className="page-heading"><div><p className="context-label">Your branch workspace</p><h1>Ready for a clearer view.</h1><p>Find a parcel, check its status and see what comes next.</p></div><span className="mode-label"><span className="connection-dot"/>Real Mode</span></div>
          <section className="overview-feature"><div><span className="feature-icon"><Package size={25}/></span><h2>Every shipment.<br/>One place to look.</h2><p>Open your branch manifest to search real shipments and inspect delivery details.</p><button type="button" onClick={() => navigate('shipments')} className="btn-amber">Open Shipments<ArrowRight size={17}/></button></div><div className="overview-art"><LogisticsVisual/><span>From origin to destination, with clarity.</span></div></section>
          <section aria-label="Authenticated session" className="workspace-panel scope-panel"><div className="section-heading"><h2>Your workspace</h2><span className="badge-neutral">Authenticated account</span></div><dl className="scope-grid">{[['Role',session.role],['Organization ID',session.organizationId ?? 'Not provided'],['Branch ID',session.branchId ?? 'Not provided'],['Team ID',session.teamId ?? 'Not provided'],['Plan',session.plan ?? 'Not provided'],['Email verified',session.emailVerified == null ? 'Not provided' : session.emailVerified ? 'Yes' : 'No']].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
          <p className="workspace-footnote"><ShieldCheck size={16}/>Read-only access. Your branch assignment determines which shipments you can see.</p>
        </div> : <RealShipmentsView key={scope} session={session} />}
      </main>
    </div>
  </div>;
}
