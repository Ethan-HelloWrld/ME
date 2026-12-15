import { parseScoped } from '../services/operationsApi';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, LockKeyhole, Package, RefreshCw, Search, X } from 'lucide-react';
import { calmError, EmptyPanel, FailurePanel, LoadingPanel } from './WorkspaceUI';
import { PickupBadge, ShipmentDetail, ShipmentStatus, ShipmentSummary } from './ShipmentPresentation';
import type { AuthSession } from '../types/auth';
import { shipmentApi } from '../services/shipmentApi';
import { adaptShipment, STATUS_LABELS, type ShipmentPresentation } from '../services/shipmentAdapter';

export function RealShipmentsView({ session, initialTrackingNo, onWarehouse }: { session: AuthSession; initialTrackingNo?: string; onWarehouse?: () => void }) {
  const [rows, setRows] = useState<ShipmentPresentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [pickup, setPickup] = useState('');
  const [trackingNo, setTrackingNo] = useState<string | null>(initialTrackingNo ?? null);
  const [detail, setDetail] = useState<ShipmentPresentation | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const hasScope = session.branchId != null && session.organizationId != null;

  useEffect(() => {
    if (!hasScope) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(null);
    shipmentApi.list(session.branchId!, controller.signal).then((data) => {
      if (!controller.signal.aborted) setRows(data.map(row=>adaptShipment(parseScoped<typeof row>(row,session))));
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(calmError(failure));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [hasScope, session.branchId, attempt]);

  useEffect(() => {
    if (!trackingNo) return;
    const controller = new AbortController();
    setDetail(null); setDetailError(null); setDetailLoading(true);
    shipmentApi.get(trackingNo, controller.signal).then((data) => {
      if (!controller.signal.aborted) setDetail(adaptShipment(parseScoped<typeof data>(data,session)));
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setDetailError(calmError(failure));
    }).finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [trackingNo, detailAttempt]);

  const filtered = rows.filter((row) => (!status || row.status.code === status) && (!pickup || row.pickup === pickup)
    && [row.trackingNo, String(row.id), row.recipientName, row.recipientAddress, row.senderName, row.externalOrderNo].some((value) => value.toLowerCase().includes(search.trim().toLowerCase())));
  function openDetail(value: string) { setDetail(null); setDetailLoading(true); setDetailError(null); setTrackingNo(value); window.scrollTo({ top: 0 }); }
  function back() { setTrackingNo(null); setDetail(null); setDetailError(null); }
  const clearFilters = () => { setSearch(''); setStatus(''); setPickup(''); };
  const hasFilters = !!(search || status || pickup);
  return <div className="shipments-page">
    {trackingNo && <button type="button" onClick={back} className="back-button"><ArrowLeft size={17}/>Back to Shipments</button>}
    <div className="page-heading"><div><p className="context-label">Branch {session.branchId ?? 'Not provided'} manifest</p><h1>{trackingNo ? 'Shipment detail' : 'Shipments'}</h1><p>{trackingNo ? 'The current status and delivery details for this parcel.' : 'A clear view of your parcels, from first booking to final delivery.'}</p></div>{!trackingNo && hasScope && <button type="button" onClick={() => setAttempt(n => n + 1)} disabled={loading} className="btn-secondary"><RefreshCw size={16} className={loading ? 'loading-spin' : ''}/>Refresh list</button>}</div>
    <div className="read-only-note"><LockKeyhole size={15}/><span>{trackingNo ? 'Current server record. No unsupported edit, QR or dispatch actions are available.' : 'Open a shipment to inspect its status and delivery details.'}</span></div>
    {!hasScope ? <section role="alert" className="workspace-panel empty-panel"><Package size={28}/><h2>Branch assignment required</h2><p>Ask your team owner to assign an organization and branch, then sign in again.</p></section>
    : trackingNo ? <>
      {detailLoading && <LoadingPanel detail/>}
      {detailError && <FailurePanel title="Shipment detail unavailable" message={detailError} retry={() => { setDetailLoading(true); setDetailAttempt(n => n + 1); }}/>}
      {!detailLoading && !detailError && detail && <><ShipmentDetail shipment={detail}/>{onWarehouse && <div className="api-next"><button className="btn-secondary" onClick={onWarehouse}>Continue to Warehouse</button></div>}</>}
    </> : <>
      {!loading && !error && <ShipmentSummary rows={rows}/>}
      <section aria-label="Shipment filters" className="workspace-panel filter-panel">
        <div className="filter-fields"><label className="search-field"><span className="field-label">Search shipments</span><span className="search-input"><Search size={18}/><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tracking number, name or address" className="field-input"/></span></label><label><span className="field-label">Delivery status</span><select value={status} onChange={event => setStatus(event.target.value)} className="field-input"><option value="">All delivery statuses</option>{Object.entries(STATUS_LABELS).map(([code,label]) => <option key={code} value={code}>{label}</option>)}</select></label><label><span className="field-label">Pickup state</span><select value={pickup} onChange={event => setPickup(event.target.value)} className="field-input"><option value="">All pickup states</option><option value="READY">READY</option><option value="HELD">HELD</option></select></label></div>
        <div className="filter-footer"><p role="status">{loading ? 'Loading your branch manifestâ€¦' : error ? 'The manifest could not be loaded.' : <><strong>{filtered.length}</strong> of {rows.length} shipments</>}</p><button type="button" onClick={clearFilters} disabled={!hasFilters} className="text-button"><X size={14}/>Clear filters</button></div>
      </section>
      {loading ? <LoadingPanel/> : error ? <FailurePanel title="Shipment list unavailable" message={error} retry={() => { setLoading(true); setAttempt(n => n + 1); }}/>
      : rows.length === 0 ? <EmptyPanel title="Your branch has no shipments yet" action={() => setAttempt(n => n + 1)} label="Reload shipments">When shipments are available for this branch, they will appear here.</EmptyPanel>
      : filtered.length === 0 ? <EmptyPanel title="No matching shipments" action={clearFilters} label="Clear filters">Try a different tracking number, recipient or delivery status.</EmptyPanel>
      : <>
        <div className="workspace-panel shipment-table-wrap"><table className="shipment-table"><caption className="sr-only">Branch shipments. Select a tracking number to open shipment detail.</caption><thead><tr><th scope="col">Tracking number</th><th scope="col">Recipient</th><th scope="col">Delivery status</th><th scope="col">Pickup</th><th scope="col">Promised delivery</th><th scope="col"><span className="sr-only">Open detail</span></th></tr></thead><tbody>{filtered.map(row => <tr key={row.id}><td><button type="button" onClick={() => openDetail(row.trackingNo)} className="tracking-link">{row.trackingNo}</button><span className="table-subtext">Shipment #{row.id}</span></td><td><strong className="recipient-name">{row.recipientName}</strong><span className="table-subtext recipient-address">{row.recipientAddress}</span></td><td><ShipmentStatus shipment={row}/></td><td><PickupBadge value={row.pickup}/></td><td className="date-cell">{row.promisedEnd}</td><td><ArrowRight size={16} aria-hidden="true"/></td></tr>)}</tbody></table></div>
        <div className="shipment-mobile-list">{filtered.map(row => <button type="button" key={row.id} className="shipment-mobile-card" onClick={() => openDetail(row.trackingNo)}><span className="mobile-tracking"><strong>{row.trackingNo}</strong><ArrowRight size={17}/></span><span className="mobile-statuses"><ShipmentStatus shipment={row}/><span>Pickup <PickupBadge value={row.pickup}/></span></span><span className="mobile-recipient">{row.recipientName}</span><span className="table-subtext">{row.recipientAddress}</span><span className="mobile-promised">Promised delivery <strong>{row.promisedEnd}</strong></span></button>)}</div>
      </>}
    </>}
  </div>;
}
