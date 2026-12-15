import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowRight, ChevronRight, LayoutDashboard, LogOut, Package, PackagePlus, Warehouse, Route, AlertTriangle, ShieldCheck } from 'lucide-react';
import { AuthScreen } from './AuthScreen';
import { RealShipmentsView } from './RealShipmentsView';
import { BookingView, WarehouseReadView, FleetReadView, RecoveryView } from './ApiOperations';
import { authApi } from '../services/authApi';
import { shipmentApi } from '../services/shipmentApi';
import { sessionStore } from '../services/session';
import { parseScoped, canBook } from '../services/operationsApi';
import { adaptShipment, type ShipmentPresentation } from '../services/shipmentAdapter';
import type { AuthSession } from '../types/auth';
import { Brand, FailurePanel, LoadingPanel, calmError } from './WorkspaceUI';
import { ShipmentSummary } from './ShipmentPresentation';

type Page='overview'|'shipments'|'booking'|'warehouse'|'fleet'|'recovery';
const pages:{id:Page;label:string;icon:typeof Package}[]=[
  {id:'overview',label:'Dashboard',icon:LayoutDashboard},{id:'shipments',label:'Shipments',icon:Package},
  {id:'booking',label:'Book shipment',icon:PackagePlus},{id:'warehouse',label:'Warehouse',icon:Warehouse},
  {id:'fleet',label:'Fleet & Routes',icon:Route},{id:'recovery',label:'Problems & Recovery',icon:AlertTriangle},
];
function Dashboard({session,navigate}:{session:AuthSession;navigate:(page:Page)=>void}) {
  const [rows,setRows]=useState<ShipmentPresentation[]>([]);const [busy,setBusy]=useState(true);const [error,setError]=useState('');const [version,setVersion]=useState(0);
  useEffect(()=>{const controller=new AbortController();setBusy(true);setError('');setRows([]);
    shipmentApi.list(session.branchId!,controller.signal).then(data=>{if(!controller.signal.aborted)setRows(data.map(row=>adaptShipment(parseScoped<typeof row>(row,session))));}).catch(e=>{if(!controller.signal.aborted)setError(calmError(e));}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();},[session.branchId,version]);
  return <><div className="page-heading"><div><p className="context-label">Branch {session.branchId}</p><h1>Operations Dashboard</h1><p>Review your branch manifest and choose the next operational step.</p></div><button className="btn-secondary" disabled={busy} onClick={()=>setVersion(n=>n+1)}>Refresh overview</button></div>
    {busy?<LoadingPanel/>:error?<FailurePanel title="Branch overview unavailable" message={error} retry={()=>setVersion(n=>n+1)}/>:<><ShipmentSummary rows={rows}/>{!rows.length&&<p className="workspace-panel">Your branch has no shipments yet.</p>}</>}
    <section aria-label="Quick actions" className="api-cards api-next">{pages.filter(p=>p.id!=='overview'&&(p.id!=='booking'||canBook(session.role))&&(p.id!=='warehouse'||session.role!=='COURIER')).map(p=><button type="button" key={p.id} className="workspace-panel api-action-card" onClick={()=>navigate(p.id)}><p.icon size={22}/><strong>{p.label}</strong><span>Open {p.label.toLowerCase()}<ArrowRight size={16}/></span></button>)}</section>
    <section className="workspace-panel api-next"><h2>Your workspace</h2><p>{session.role} · Organisation #{session.organizationId} · Branch #{session.branchId}</p><p>Summary counts describe the loaded manifest. No estimate or notification is substituted for missing server data.</p></section></>;
}
export function RealApp() {
  const session=useSyncExternalStore(sessionStore.subscribe,sessionStore.get,()=>null);
  const [page,setPage]=useState<Page>('overview');const [tracking,setTracking]=useState<string|undefined>();const [notice,setNotice]=useState('');const [loggingOut,setLoggingOut]=useState(false);
  function navigate(next:Page){setTracking(undefined);setPage(next);window.scrollTo({top:0});}
  async function logout(){setLoggingOut(true);setPage('overview');setTracking(undefined);setNotice('You have signed out of this tab.');try{await authApi.logout();}catch(e){setNotice(`Signed out locally. Server sign-out could not be confirmed. ${calmError(e)}`);}finally{setLoggingOut(false);}}
  if(!session)return <>{notice&&<div role="status" className="workspace-panel">{notice}</div>}<AuthScreen onBackendAuthenticated={response=>{sessionStore.set(response);setPage('overview');setTracking(undefined);setNotice('');}}/></>;
  const supported=['MANAGER','STAFF','COURIER'].includes(session.role);const scoped=session.organizationId!=null&&session.branchId!=null;
  const available=pages.filter(p=>supported&&scoped&&(p.id!=='booking'||canBook(session.role))&&(p.id!=='warehouse'||session.role!=='COURIER'));
  const active=available.some(p=>p.id===page)?page:'overview';const scope=`${session.userId}:${session.organizationId}:${session.branchId}:${session.role}`;
  return <div className="real-shell"><a href="#workspace-content" className="skip-link">Skip to content</a>
    <aside aria-label="Workspace navigation" className="workspace-sidebar"><Brand inverse/><div className="sidebar-mode"><span className="connection-dot"/>Branch operations</div>
      <nav aria-label="Workspace sections" className="api-navigation">{['Overview','Operations'].map((group,i)=><div key={group}><p className="nav-group-label">{group}</p>{available.filter(p=>i===0?p.id==='overview':p.id!=='overview').map(({id,label,icon:Icon})=><button key={id} type="button" onClick={()=>navigate(id)} aria-current={active===id?'page':undefined} className={`workspace-nav-item ${active===id?'is-active':''}`}><Icon size={18}/><span>{label}</span>{active===id&&<ChevronRight size={15}/>}</button>)}</div>)}</nav>
      <div className="sidebar-note"><ShieldCheck/><strong>Your assigned branch</strong><p>Access is verified by the server. Sign out when you finish.</p></div><div className="sidebar-footer">DEE-Go</div></aside>
    <div className="workspace-body"><header className="workspace-topbar"><nav aria-label="Workspace breadcrumb"><button type="button" onClick={()=>navigate('overview')}>Dashboard</button>{active!=='overview'&&<><ChevronRight size={14}/><span aria-current="page">{pages.find(p=>p.id===active)?.label}</span></>}</nav><div className="workspace-account"><span className="account-avatar" aria-hidden="true">{session.email.charAt(0).toUpperCase()}</span><div><span className="account-email">{session.email}</span><span className="account-role">{session.role}</span></div><button className="logout-button" disabled={loggingOut} onClick={logout}><LogOut size={16}/><span>{loggingOut?'Signing out…':'Log out'}</span></button></div></header>
      <main id="workspace-content" className="workspace-content" tabIndex={-1}><div key={scope}>
        {!supported?<section className="workspace-panel"><h1>Organisation account</h1><p>This account does not have an operations workspace. Ask your organisation owner about the supported customer access flow.</p></section>:!scoped?<section role="alert" className="workspace-panel"><h1>Branch assignment required</h1><p>Ask your organisation owner to assign a branch, then sign in again.</p></section>:<>
          {active==='overview'&&<Dashboard session={session} navigate={navigate}/>}
          {active==='shipments'&&<RealShipmentsView session={session} initialTrackingNo={tracking} onWarehouse={session.role==='COURIER'?undefined:()=>navigate('warehouse')}/>}
          {active==='booking'&&<BookingView session={session} onCreated={value=>{setTracking(value);setPage('shipments');}}/>}
          {active==='warehouse'&&<WarehouseReadView session={session} onShipments={()=>navigate('shipments')} onRoutes={()=>navigate('fleet')}/>}
          {active==='fleet'&&<FleetReadView session={session} onProblems={()=>navigate('recovery')}/>}
          {active==='recovery'&&<RecoveryView session={session}/>}
        </>}
      </div></main></div></div>;
}
