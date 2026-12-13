import { ArrowRight, Check, Circle, MapPin, Package, ShieldCheck } from 'lucide-react';
import type { ShipmentPresentation as Shipment } from '../services/shipmentAdapter';

export function ShipmentStatus({ shipment }: { shipment: Shipment }) {
  return <span className={`${shipment.status.className} delivery-badge`}><span className="status-dot" aria-hidden="true"/>{shipment.status.label}</span>;
}

export function PickupBadge({ value }: { value: string }) {
  return <span className={`pickup-badge ${value === 'HELD' ? 'pickup-held' : ''}`}>{value}</span>;
}

function Fields({ values }: { values: [string, string | number][] }) {
  return <dl className="detail-fields">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

/** A position in the lifecycle, not evidence of earlier scans or tracking history. */
function CurrentProgress({ shipment }: { shipment: Shipment }) {
  const stages = ['Created','At warehouse','Sorted','Out for delivery','Delivered'];
  const positions: Record<string, number> = { CREATED:0, AT_WAREHOUSE:1, SORTED:2, OUT_FOR_DELIVERY:3, DELIVERED:4 };
  const next: Record<string, string> = {
    CREATED:'Next expected step: receipt at the warehouse.', AT_WAREHOUSE:'Next expected step: sorting for dispatch.',
    SORTED:'Next expected step: assignment for delivery.', OUT_FOR_DELIVERY:'Next expected step: delivery confirmation.',
    DELIVERED:'Delivery is complete.', FAILED:'Delivery needs review before another attempt.',
    DELAYED:'The delivery schedule needs review.', RESCHEDULED:'A new delivery attempt is expected; check the schedule below.',
    CANCELLED:'This shipment has been cancelled.',
  };
  const position = positions[shipment.status.code];
  return <section className="progress-section" aria-label="Current shipment progress"><div className="section-heading"><h2>Current shipment progress</h2><span>Current status only</span></div>
    {position !== undefined ? <ol className="shipment-progress">{stages.map((stage, index) => <li key={stage} className={index === position ? 'current' : ''} aria-current={index === position ? 'step' : undefined}><span className="progress-marker">{index === position ? <Package size={17}/> : <Circle size={10}/>}</span><span>{stage}</span>{index === position && <small>Current</small>}</li>)}</ol> : <div className="exception-progress"><ShipmentStatus shipment={shipment}/><span>This status does not identify a position in the standard delivery sequence.</span></div>}
    <p className="next-step"><ArrowRight size={16}/>{next[shipment.status.code] ?? 'Check with your team for the next step.'}</p><p className="progress-disclaimer">The sequence explains the lifecycle. It does not confirm past scans or show event history.</p>
  </section>;
}

export function ShipmentDetail({ shipment }: { shipment: Shipment }) {
  const parcel: [string,string | number][] = [['Shipment ID',shipment.id],['Weight',shipment.weight],['External order',shipment.externalOrderNo],['Notes',shipment.notes]];
  const timing: [string,string][] = [['Promised start',shipment.promisedStart],['Promised end',shipment.promisedEnd],['Estimated arrival',shipment.currentEta],['Created',shipment.createdAt],['Delivered',shipment.deliveredAt]];
  const people = [{title:'Recipient',name:shipment.recipientName,address:shipment.recipientAddress,phone:shipment.recipientPhone},{title:'Sender',name:shipment.senderName,address:shipment.senderAddress,phone:shipment.senderPhone}];
  return <article className="workspace-panel shipment-detail">
    <header className="detail-summary"><div><span className="context-label">Delivery overview</span><h2 className="tracking-title">{shipment.trackingNo}</h2><ShipmentStatus shipment={shipment}/></div><div className="detail-promised"><span>Promised delivery</span><strong>{shipment.promisedEnd}</strong><span>Pickup state <PickupBadge value={shipment.pickup}/></span></div></header>
    {shipment.pickup === 'HELD' && <p className="hold-notice">Pickup is on hold. <strong>{shipment.holdReason}</strong></p>}
    <CurrentProgress shipment={shipment}/>
    <div className="detail-people">{people.filter(person => [person.name,person.address,person.phone].some(v => v !== 'Not provided')).map(person => <section key={person.title}><div className="section-heading"><h2>{person.title}</h2><MapPin size={18}/></div><Fields values={[["Name",person.name],["Address",person.address],["Phone",person.phone]]}/></section>)}</div>
    {timing.some(([,value]) => value !== 'Not provided') && <section className="detail-section"><div className="section-heading"><h2>Schedule</h2></div><Fields values={timing}/><p className="field-note">Times are shown as supplied by the server, without timezone conversion.</p></section>}
    <section className="detail-section"><h2>Parcel information</h2><Fields values={parcel}/></section>
    <footer className="detail-footer"><ShieldCheck size={16}/>Read-only shipment record<span>Branch {shipment.branchId ?? 'Not provided'}</span></footer>
  </article>;
}

export function ShipmentSummary({ rows }: { rows: Shipment[] }) {
  const count = (...statuses: string[]) => rows.filter(row => statuses.includes(row.status.code)).length;
  const values = [['Total',rows.length],['Created',count('CREATED')],['In progress',count('AT_WAREHOUSE','SORTED','OUT_FOR_DELIVERY','RESCHEDULED')],['Delayed',count('DELAYED')],['Delivered',count('DELIVERED')],['Failed / Cancelled',count('FAILED','CANCELLED')]] as const;
  return <section className="shipment-summary" aria-label="Loaded shipment summary">{values.map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong>{label === 'Delivered' && <Check className="summary-check" size={16}/>}</div>)}</section>;
}
