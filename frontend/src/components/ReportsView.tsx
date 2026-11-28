import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Truck,
  Warehouse,
} from 'lucide-react';
import { LogisticsState } from '../types/logistics';
import { ParcelStatusLabel } from './StatusIndicator';

interface ReportsViewProps {
  state: LogisticsState;
  onSelectShipment: (shipmentId: string) => void;
}

export function ReportsView({ state, onSelectShipment }: ReportsViewProps) {
  const shipments = state.shipments;
  const total = shipments.length || 1;
  const delivered = shipments.filter((s) => s.status === 'Delivered');
  const slaMisses = shipments.filter(
    (s) => s.status === 'Delayed' || s.status === 'Failed'
  );
  const rescheduled = shipments.filter((s) => s.status === 'Rescheduled');

  const onTimeEligible = shipments.filter(
    (s) =>
      s.status === 'Delivered' ||
      s.status === 'Delayed' ||
      s.status === 'Failed' ||
      s.status === 'Out for delivery' ||
      s.status === 'Rescheduled'
  );

  const onTimeDeliveredOrTrack = onTimeEligible.filter((s) => {
    if (s.status === 'Delayed' || s.status === 'Failed') return false;
    if (s.actualDeliveryTime && s.slaDeadline) {
      return s.actualDeliveryTime <= s.slaDeadline;
    }
    return true;
  });

  const onTimeRate = onTimeEligible.length
    ? Math.round((onTimeDeliveredOrTrack.length / onTimeEligible.length) * 100)
    : 100;

  const statusCounts: { label: string; count: number; color: string }[] = [
    {
      label: 'Delivered',
      count: delivered.length,
      color: 'bg-emerald-600',
    },
    {
      label: 'Out for delivery',
      count: shipments.filter((s) => s.status === 'Out for delivery').length,
      color: 'bg-amber-600',
    },
    {
      label: 'Rescheduled',
      count: rescheduled.length,
      color: 'bg-sky-600',
    },
    {
      label: 'Warehouse (Created / At hub / Sorted)',
      count: shipments.filter(
        (s) =>
          s.status === 'Created' || s.status === 'At warehouse' || s.status === 'Sorted'
      ).length,
      color: 'bg-indigo-600',
    },
    {
      label: 'Delayed / Failed',
      count: slaMisses.length,
      color: 'bg-red-600',
    },
  ];

  // Delay reasons breakdown from Problems & Incidents
  const breakdownCount = state.problems.filter(
    (p) => p.category === 'Vehicle Breakdown'
  ).length;
  const trafficCount = state.problems.filter(
    (p) => p.category === 'Traffic Delay'
  ).length;
  const scheduleRiskCount = state.problems.filter(
    (p) => p.category === 'Schedule Risk (Auto-Detected)'
  ).length;
  const deliveryExceptionCount = state.problems.filter(
    (p) => p.category === 'Delivery Exception'
  ).length;

  const totalStops = state.routes.reduce((acc, r) => acc + r.stops.length, 0);
  const completedStops = state.routes.reduce(
    (acc, r) => acc + r.stops.filter((st) => st.status === 'Completed').length,
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Operations & Performance Reports
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Metrics computed from Sahara Deliveries state · Updates automatically as shipments, QR scans, and recovery actions execute
        </p>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>On-time SLA rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
            {onTimeRate}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {slaMisses.length} current SLA miss / exception(s) · {rescheduled.length} rescheduled
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stop completion</span>
            <Truck className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
            {completedStops}
            <span className="text-base font-normal text-slate-400">/{totalStops}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across {state.routes.length} active Sunport Metro routes
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Problems & schedule risks</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
          </div>
          <div className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
            {state.problems.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {state.problems.filter((p) => p.status === 'Approved').length} approved · {scheduleRiskCount} auto-detected
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Simulated notices</span>
            <Bell className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
            {state.notificationsLog.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Simulated customer SMS / Email updates
          </div>
        </div>
      </div>

      {/* Branch Pickup Activity & Parcel Flow */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Branch Pickup Activity & Parcel Flow
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Origin volumes, custody-lock status (after courier QR scan), and completed deliveries per Sahara Deliveries branch
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {state.branches.length} branches active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {state.branches.map((branch) => {
            const list = shipments.filter((s) => s.branchId === branch.id);
            const editable = list.filter((s) => !s.custodyLocked).length;
            const locked = list.filter((s) => s.custodyLocked && s.status !== 'Delivered').length;
            const done = list.filter((s) => s.status === 'Delivered').length;
            return (
              <div
                key={branch.id}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] text-slate-500">{branch.code}</div>
                    <div className="text-sm font-bold text-slate-900">{branch.name}</div>
                  </div>
                  <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {list.length}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">{branch.address}</div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-xs">
                  <div>
                    <div className="text-slate-400">Pre-scan</div>
                    <div className="font-mono font-semibold text-slate-800">{editable}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">QR locked</div>
                    <div className="font-mono font-semibold text-amber-700">{locked}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Delivered</div>
                    <div className="font-mono font-semibold text-emerald-700">{done}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Lifecycle Breakdown & Delay Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Shipment Lifecycle & Status Distribution
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Current stage breakdown across {shipments.length} tracked shipments
            </p>
          </div>
          <div className="space-y-3">
            {statusCounts.map((row) => {
              const pct = Math.round((row.count / total) * 100);
              return (
                <div key={row.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-xs overflow-hidden">
                    <div
                      className={`h-full ${row.color} rounded-xs transition-all`}
                      style={{ width: `${row.count === 0 ? 0 : Math.max(pct, 6)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Delay Reasons & Courier Activity
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Auto-detected schedule risks, test incidents, and active courier progress
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Schedule Risk</div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                {scheduleRiskCount}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Breakdowns</div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                {breakdownCount}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Traffic Delays</div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                {trafficCount}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Exceptions</div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                {deliveryExceptionCount}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Courier Stop Progress & Vehicle Condition
            </div>
            {state.couriers.map((c) => {
              const route = state.routes.find((r) => r.id === c.routeId);
              const vehicle = state.vehicles.find((v) => v.id === c.vehicleId);
              return (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{c.name}</span>
                    <span className="text-slate-500 ml-2">
                      {route?.name} · {vehicle?.code} ({vehicle?.condition})
                    </span>
                  </div>
                  <div className="font-mono text-slate-700 tabular-nums">
                    {c.completedStops}/{route?.stops.length || 0} stops · {c.status}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Estimated vs Actual Delivery Times Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Estimated vs. Actual Delivery Times
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Origin branch, planned ETA, actual courier completion time, and photo proof / custody status
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Warehouse className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Staging backlog:{' '}
              {
                shipments.filter(
                  (s) => s.status === 'Created' || s.status === 'At warehouse' || s.status === 'Sorted'
                ).length
              }{' '}
              parcels
            </span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Tracking #</th>
                <th className="py-2.5 px-3">Branch & Recipient</th>
                <th className="py-2.5 px-3">Window / SLA</th>
                <th className="py-2.5 px-3">Planned ETA</th>
                <th className="py-2.5 px-3">Current / Actual Time</th>
                <th className="py-2.5 px-3">Custody / Proof</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shipments.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => onSelectShipment(s.id)}
                      className="font-mono font-semibold text-slate-900 underline decoration-slate-300"
                    >
                      {s.trackingNumber}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">
                    <div className="font-medium text-slate-900">{s.recipientName}</div>
                    <div className="text-[11px] text-slate-500">
                      {s.branchName} · {s.parcelDescription}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums">
                    {s.deliveryWindow} (SLA {s.slaDeadline})
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 tabular-nums">
                    {s.plannedEta}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-900 tabular-nums">
                    {s.actualDeliveryTime ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {s.actualDeliveryTime} (Actual)
                      </span>
                    ) : (
                      <span>{s.eta}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[11px]">
                    {s.proofPhotoUrl ? (
                      <span className="font-medium text-emerald-700">Photo attached</span>
                    ) : s.custodyLocked ? (
                      <span className="text-slate-700">QR locked</span>
                    ) : (
                      <span className="text-slate-400">Editable</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4">
                    <ParcelStatusLabel status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Simulated Customer Notifications Log */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Simulated Customer Notification Log
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulated SMS/Email updates generated by shipment creation, dispatch, reschedules, and approved recovery plans (no real external messages sent)
          </p>
        </div>

        {state.notificationsLog.length === 0 ? (
          <p className="text-xs text-slate-400">No simulated notifications logged yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {state.notificationsLog.slice(0, 12).map((n) => (
              <li key={n.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900">
                    {n.channel} → {n.recipientName}{' '}
                    <span className="font-mono text-slate-500 font-normal">
                      ({n.trackingNumber})
                    </span>
                  </div>
                  <p className="text-slate-600">{n.message}</p>
                </div>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  {n.sentAt} · Simulated
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
