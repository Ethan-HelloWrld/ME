import { useEffect, useState } from 'react';
import type { AuthSession } from '../types/auth';
import { shipmentApi } from '../services/shipmentApi';
import { adaptShipment, STATUS_LABELS, type ShipmentPresentation } from '../services/shipmentAdapter';

function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="card border-red-200 p-6 space-y-3"><h2 className="font-semibold text-red-700">Unable to load shipments</h2><p className="text-sm text-ink-700">{message}</p><button type="button" onClick={retry} className="btn-primary btn-sm">Retry</button></div>;
}
export function RealShipmentsView({ session }: { session: AuthSession }) {
  const [rows, setRows] = useState<ShipmentPresentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [pickup, setPickup] = useState('');
  const [trackingNo, setTrackingNo] = useState<string | null>(null);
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
      if (!controller.signal.aborted) setRows(data.map(adaptShipment));
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'The request failed.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [hasScope, session.branchId, attempt]);

  useEffect(() => {
    if (!trackingNo) return;
    const controller = new AbortController();
    setDetail(null); setDetailError(null); setDetailLoading(true);
    shipmentApi.get(trackingNo, controller.signal).then((data) => {
      if (!controller.signal.aborted) setDetail(adaptShipment(data));
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setDetailError(failure instanceof Error ? failure.message : 'The request failed.');
    }).finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [trackingNo, detailAttempt]);

  const filtered = rows.filter((row) => (!status || row.status.code === status) && (!pickup || row.pickup === pickup)
    && [row.trackingNo, String(row.id), row.recipientName, row.recipientAddress, row.senderName, row.externalOrderNo].some((value) => value.toLowerCase().includes(search.trim().toLowerCase())));
  function openDetail(value: string) { setDetail(null); setDetailLoading(true); setDetailError(null); setTrackingNo(value); window.scrollTo({ top: 0 }); }
  function back() { setTrackingNo(null); setDetail(null); setDetailError(null); }
  const heading = trackingNo ? 'Shipment detail' : 'Shipments';
  return <div className="space-y-5">
    {trackingNo && <nav aria-label="Shipment breadcrumb" className="flex flex-wrap gap-2 text-sm"><button type="button" onClick={back} className="underline underline-offset-4">Back to Shipments</button><span aria-hidden="true">/</span><span aria-current="page" className="break-all">{trackingNo}</span></nav>}
    <div><h1 className="text-2xl font-bold text-ink-900">{heading}</h1><p className="mt-1 text-sm text-ink-700">{trackingNo ? 'Read the details returned by the gateway for this parcel.' : 'Search and inspect real shipments assigned to your branch.'}</p></div>
    <div className="rounded-lg border-l-4 border-signal-500 bg-signal-100 p-4 text-sm text-ink-900"><strong>Read-only integration.</strong> Creation, editing, scans, status changes, tracking history and labels are not connected in this phase.</div>
    {!hasScope ? <div role="alert" className="card p-6"><h2 className="font-semibold">Branch assignment required</h2><p className="text-sm mt-2 text-ink-700">Your session must include an organization and branch before shipments can be loaded. Ask your team owner to check your account, then sign in again.</p></div>
    : trackingNo ? <>
      {detailLoading && <p role="status" className="card p-6">Loading shipment detail…</p>}
      {detailError && <ErrorState message={detailError} retry={() => { setDetailLoading(true); setDetailAttempt((n) => n + 1); }} />}
      {!detailLoading && !detailError && detail && <>
        <section className="card p-5 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-mono font-bold break-all">{detail.trackingNo}</h2><span className={detail.status.className}>{detail.status.label}</span></div><div className="flex flex-wrap gap-3 text-sm"><span>Pickup: <strong>{detail.pickup}</strong></span><span>Shipment ID: {detail.id}</span><span>Branch ID: {detail.branchId ?? 'Not provided'}</span></div>{detail.pickup === 'HELD' && <p className="text-sm bg-signal-100 rounded-lg p-3">Hold reason: {detail.holdReason}</p>}</section>
        <div className="grid gap-4 md:grid-cols-2">{[{title:'Recipient',name:detail.recipientName,address:detail.recipientAddress,phone:detail.recipientPhone},{title:'Sender',name:detail.senderName,address:detail.senderAddress,phone:detail.senderPhone}].map((person) => <section key={person.title} className="card p-5"><h2 className="font-semibold">{person.title}</h2><dl className="mt-3 space-y-3 text-sm">{[['Name',person.name],['Address',person.address],['Phone',person.phone]].map(([label,value]) => <div key={label}><dt className="text-xs text-ink-700">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}</dl></section>)}</div>
        <section className="card p-5"><h2 className="font-semibold">Delivery timing and parcel details</h2><p className="text-xs text-ink-700 mt-1">Times are shown as supplied by the server, without a timezone conversion.</p><dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">{[['Promised start',detail.promisedStart],['Promised end',detail.promisedEnd],['Estimated arrival',detail.currentEta],['Created',detail.createdAt],['Delivered',detail.deliveredAt],['Weight',detail.weight],['External order',detail.externalOrderNo],['Organization ID',detail.organizationId ?? 'Not provided'],['Notes',detail.notes]].map(([label,value]) => <div key={label}><dt className="text-xs text-ink-700">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}</dl></section>
      </>}
    </> : <>
      <section aria-label="Shipment filters" className="card p-4 grid gap-3 sm:grid-cols-3"><label className="sm:col-span-3 lg:col-span-1"><span className="field-label">Search shipments</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tracking number, recipient or address" className="field-input" /></label><label><span className="field-label">Delivery status</span><select value={status} onChange={(event) => setStatus(event.target.value)} className="field-input"><option value="">All delivery statuses</option>{Object.entries(STATUS_LABELS).map(([code,label]) => <option key={code} value={code}>{label}</option>)}</select></label><label><span className="field-label">Pickup state</span><select value={pickup} onChange={(event) => setPickup(event.target.value)} className="field-input"><option value="">All pickup states</option><option value="READY">READY</option><option value="HELD">HELD</option></select></label></section>
      {loading ? <p role="status" className="card p-6">Loading shipments…</p> : error ? <ErrorState message={error} retry={() => { setLoading(true); setAttempt((n) => n + 1); }} /> : rows.length === 0 ? <section className="card p-8"><h2 className="font-semibold">No shipments in this branch</h2><p className="mt-2 text-sm text-ink-700">The gateway returned an empty list. No sample records have been added.</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-secondary btn-sm mt-4">Reload shipments</button></section> : <>
        <p role="status" className="text-xs text-ink-700">Showing {filtered.length} of {rows.length} shipments · Branch {session.branchId}</p>
        {filtered.length === 0 ? <section className="card p-6"><p>No shipments match these filters.</p><button type="button" onClick={() => { setSearch(''); setStatus(''); setPickup(''); }} className="btn-secondary btn-sm mt-3">Clear filters</button></section> : <div className="card overflow-hidden"><div role="region" aria-label="Real shipment results; scroll for more columns" tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><caption className="text-left p-4 border-b border-line text-xs text-ink-700">Select a tracking number to request its current detail.</caption><thead className="bg-canvas text-xs text-ink-700"><tr>{['Tracking number','Delivery status','Pickup','Recipient','Estimated arrival'].map((name) => <th key={name} scope="col" className="p-3">{name}</th>)}</tr></thead><tbody className="divide-y divide-line">{filtered.map((row) => <tr key={row.id} className="hover:bg-canvas"><td className="p-3"><button type="button" onClick={() => openDetail(row.trackingNo)} className="font-mono text-xs font-semibold underline underline-offset-4">{row.trackingNo}</button></td><td className="p-3"><span className={row.status.className}>{row.status.label}</span></td><td className="p-3"><span className={row.pickup === 'HELD' ? 'badge-signal' : 'badge-neutral'}>{row.pickup}</span></td><td className="p-3">{row.recipientName}<span className="block text-xs text-ink-700 max-w-64 break-words">{row.recipientAddress}</span></td><td className="p-3 whitespace-nowrap text-xs tabular-nums">{row.currentEta}</td></tr>)}</tbody></table></div></div>}
      </>}
    </>}
  </div>;
}
