import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Package, RefreshCw } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { ApiError } from '../services/httpClient';

/** Presentation copy only. Keep transport/session decisions in the existing client. */
export function calmError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.kind === 'unauthorized') return 'Your sign-in could not be verified. Check your details, or sign in again if your session expired.';
  if (error.kind === 'forbidden') return 'Your account does not have permission to view this information. Contact your team owner.';
  if (error.kind === 'unreachable' || error.kind === 'server' || error.kind === 'timeout') return 'The server is unavailable right now. Check your connection and try again.';
  if (error.kind === 'not-found') return 'This shipment could not be found. Return to the list and choose another shipment.';
  if (error.kind === 'conflict') return 'This email may already be registered. Try logging in instead.';
  if (error.kind === 'bad-request') return 'Check the required fields and try again.';
  return 'We could not load a valid response. Please try again.';
}

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return <div className={`deego-brand ${inverse ? 'deego-brand-inverse' : ''}`}><span className="brand-symbol" aria-hidden="true"><Package size={21} strokeWidth={1.7} /></span><span>DEE-Go<small>Delivery operations</small></span></div>;
}

/** Original vector artwork: conceptual parcel movement, never a live operational map. */
export function LogisticsVisual() {
  return <svg viewBox="0 0 440 270" className="logistics-visual" role="img" aria-label="Illustration of a parcel moving from a warehouse to its destination">
    <defs><pattern id="dispatch-grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M 28 0 L 0 0 0 28" fill="none" stroke="#24425f" strokeWidth=".6" /></pattern></defs>
    <rect width="440" height="270" rx="16" fill="url(#dispatch-grid)" />
    <path d="M64 174H156Q176 174 176 154V102Q176 82 196 82H288Q310 82 310 104V174H378" fill="none" stroke="#9fb0c2" strokeWidth="3" strokeDasharray="6 8" />
    <path d="M64 174H156Q176 174 176 154V102Q176 82 196 82H226" fill="none" stroke="#f2a900" strokeWidth="4" />
    <g stroke="#9fb0c2" strokeWidth="2" fill="#17304a"><path d="M30 174V130L64 108L98 130V174Z"/><path d="M49 174V144H78V174M30 133H98"/></g>
    <g transform="translate(213 51)"><rect width="70" height="62" rx="9" fill="#f2a900"/><path d="M12 20L35 8L58 20V45L35 57L12 45Z M12 20L35 32L58 20M35 32V57M24 14L47 26" fill="none" stroke="#0f2236" strokeWidth="2" /></g>
    <circle cx="378" cy="174" r="19" fill="#17304a" stroke="#9fb0c2" strokeWidth="2"/><path d="M370 174L376 180L387 168" fill="none" stroke="#f2a900" strokeWidth="3"/>
    <g fill="#9fb0c2" fontSize="12" fontFamily="system-ui, sans-serif"><text x="28" y="208">Origin</text><text x="218" y="143">In motion</text><text x="344" y="208">Destination</text></g>
  </svg>;
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return <div className="password-field"><input {...props} type={visible ? 'text' : 'password'} className="field-input" /><button type="button" className="password-toggle" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} disabled={props.disabled}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}<span>{visible ? 'Hide' : 'Show'}</span></button></div>;
}

export function LoadingPanel({ detail = false }: { detail?: boolean }) {
  return <section className="workspace-panel loading-panel" role="status" aria-busy="true"><span className="sr-only">{detail ? 'Loading shipment detail' : 'Loading shipments'}</span><div className="skeleton skeleton-title" />{[0,1,2,3].map(i => <div className="skeleton-row" key={i}><div className="skeleton"/><div className="skeleton"/><div className="skeleton"/></div>)}</section>;
}

export function EmptyPanel({ title, children, action, label }: { title: string; children: ReactNode; action: () => void; label: string }) {
  return <section className="workspace-panel empty-panel"><span className="empty-icon"><Package size={28} strokeWidth={1.5}/></span><h2>{title}</h2><p>{children}</p><button type="button" onClick={action} className="btn-secondary">{label}</button></section>;
}

export function FailurePanel({ title, message, retry }: { title: string; message: string; retry: () => void }) {
  return <section role="alert" className="workspace-panel failure-panel"><AlertCircle size={24}/><div><h2>{title}</h2><p>{message}</p><button type="button" className="btn-primary" onClick={retry}><RefreshCw size={16}/>Retry</button></div></section>;
}
