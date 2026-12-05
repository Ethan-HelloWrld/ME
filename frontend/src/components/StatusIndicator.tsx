import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
  Truck,
  Warehouse,
  XCircle,
} from 'lucide-react';
import { Courier, ParcelStatus } from '../types/logistics';

interface ParcelStatusBadgeProps {
  status: ParcelStatus;
  pill?: boolean;
}

const PARCEL_STATUS_STYLE: Record<
  ParcelStatus,
  { color: string; Icon: typeof Package }
> = {
  Created: { color: 'text-slate-600', Icon: Package },
  'At warehouse': { color: 'text-sky-700', Icon: Warehouse },
  Sorted: { color: 'text-indigo-700', Icon: CheckCircle2 },
  'Out for delivery': { color: 'text-amber-700', Icon: Truck },
  Delivered: { color: 'text-emerald-700', Icon: CheckCircle2 },
  Failed: { color: 'text-red-700', Icon: XCircle },
  Delayed: { color: 'text-red-700', Icon: AlertTriangle },
  Rescheduled: { color: 'text-amber-700', Icon: RefreshCw },
};

export function ParcelStatusLabel({ status, pill = false }: ParcelStatusBadgeProps) {
  const config = PARCEL_STATUS_STYLE[status] || PARCEL_STATUS_STYLE.Created;
  const Icon = config.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${pill ? `rounded-full border px-2 py-1 ${config.color.includes('red') ? 'bg-red-50 border-red-200' : config.color.includes('emerald') ? 'bg-emerald-50 border-emerald-200' : config.color.includes('amber') ? 'bg-signal-100 border-signal-500/30' : 'bg-canvas border-line'}` : ''} ${config.color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

const COURIER_STATUS_STYLE: Record<
  Courier['status'],
  { color: string; Icon: typeof Truck }
> = {
  'En route': { color: 'text-emerald-700', Icon: Truck },
  'At hub': { color: 'text-sky-700', Icon: Warehouse },
  Delayed: { color: 'text-red-700', Icon: AlertTriangle },
  Completed: { color: 'text-slate-600', Icon: CheckCircle2 },
};

export function CourierStatusLabel({ status, pill = false }: { status: Courier['status']; pill?: boolean }) {
  const config = COURIER_STATUS_STYLE[status];
  const Icon = config.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${pill ? `rounded-full border px-2 py-1 ${config.color.includes('red') ? 'bg-red-50 border-red-200' : config.color.includes('emerald') ? 'bg-emerald-50 border-emerald-200' : config.color.includes('amber') ? 'bg-signal-100 border-signal-500/30' : 'bg-canvas border-line'}` : ''} ${config.color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function UrgencyLabel({ urgency }: { urgency: 'Critical' | 'High' | 'Standard' }) {
  if (urgency === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Critical
      </span>
    );
  }
  if (urgency === 'High') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        High
      </span>
    );
  }
  return <span className="text-xs font-medium text-slate-600 whitespace-nowrap">Standard</span>;
}
