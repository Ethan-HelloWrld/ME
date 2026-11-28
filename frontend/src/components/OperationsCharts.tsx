import { NavSection, Shipment } from '../types/logistics';

interface OperationsChartsProps {
  shipments: Shipment[];
  onNavigate?: (section: NavSection) => void;
}

export function OperationsCharts({ shipments, onNavigate }: OperationsChartsProps) {
  const total = shipments.length || 1;
  const delivered = shipments.filter((s) => s.status === 'Delivered').length;
  const onTrack = shipments.filter(
    (s) => s.status === 'Out for delivery' || s.status === 'Rescheduled'
  ).length;
  const exceptions = shipments.filter(
    (s) => s.status === 'Delayed' || s.status === 'Failed'
  ).length;

  const completedOrAttempted = delivered + exceptions;
  const deliverySuccessRate = completedOrAttempted
    ? Math.round((delivered / completedOrAttempted) * 100)
    : 100;

  const slaEligible = shipments.filter(
    (s) => s.status === 'Delivered' || s.status === 'Out for delivery' || s.status === 'Rescheduled' || s.status === 'Delayed' || s.status === 'Failed'
  );
  const slaOnTarget = slaEligible.filter(
    (s) => s.status !== 'Delayed' && s.status !== 'Failed'
  ).length;
  const slaRate = slaEligible.length
    ? Math.round((slaOnTarget / slaEligible.length) * 100)
    : 100;

  const hourlyData = [
    { hour: '07:00', delivered: 0, planned: 1 },
    { hour: '08:00', delivered: 3, planned: 4 },
    { hour: '09:00', delivered: Math.max(2, delivered - 3), planned: 5 },
    { hour: '10:00', delivered: 0, planned: onTrack },
    { hour: '12:00', delivered: 0, planned: shipments.filter((s) => s.deliveryWindow.startsWith('12:00')).length },
  ];
  const maxBar = Math.max(...hourlyData.map((h) => Math.max(h.delivered, h.planned)), 1);

  const incomingCount = shipments.filter((s) => s.status === 'Created').length;
  const waitingSortCount = shipments.filter((s) => s.status === 'At warehouse').length;
  const sortedCount = shipments.filter((s) => s.status === 'Sorted').length;
  const dispatchedCount = shipments.filter(
    (s) => s.status === 'Out for delivery' || s.status === 'Rescheduled'
  ).length;

  const warehouseStages = [
    { label: 'Incoming manifest (Created)', count: incomingCount, barColor: 'bg-slate-500' },
    { label: 'Waiting to sort (At warehouse)', count: waitingSortCount, barColor: 'bg-sky-600' },
    { label: 'Staged for dispatch (Sorted)', count: sortedCount, barColor: 'bg-amber-600' },
    { label: 'Active on road (Out / Rescheduled)', count: dispatchedCount, barColor: 'bg-emerald-600' },
  ];
  const maxStage = Math.max(...warehouseStages.map((w) => w.count), 1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Chart 1: Delivery Success & SLA Performance */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Delivery Success & SLA Performance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Completed drop success rate vs. active window compliance
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {slaRate}%
            </div>
            <div className="text-[11px] text-slate-500">On-SLA compliance</div>
          </div>
        </div>

        {/* Summary Ratio Strip */}
        <div className="mt-4 grid grid-cols-3 gap-3 py-3 border-y border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Drop success</div>
            <div className="text-lg font-semibold font-mono text-emerald-700 tabular-nums mt-0.5">
              {deliverySuccessRate}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Delivered today</div>
            <div className="text-lg font-semibold font-mono text-slate-900 tabular-nums mt-0.5">
              {delivered} / {total}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Exceptions</div>
            <div className="text-lg font-semibold font-mono text-red-700 tabular-nums mt-0.5">
              {exceptions}
            </div>
          </div>
        </div>

        {/* Hourly Throughput Bar Chart */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
            <span>Hourly stop completion vs. scheduled load</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
                Delivered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" aria-hidden="true" />
                Scheduled
              </span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-3 items-end h-28 pt-2">
            {hourlyData.map((slot) => {
              const plannedPct = Math.round((slot.planned / maxBar) * 100);
              const deliveredPct = Math.round((slot.delivered / maxBar) * 100);
              return (
                <div key={slot.hour} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1 h-20">
                    <div
                      className="w-3.5 bg-slate-900 rounded-t-xs transition-all"
                      style={{ height: `${Math.max(deliveredPct, slot.delivered > 0 ? 12 : 4)}%` }}
                      title={`${slot.delivered} delivered`}
                    />
                    <div
                      className="w-3.5 bg-slate-200 rounded-t-xs transition-all"
                      style={{ height: `${Math.max(plannedPct, slot.planned > 0 ? 12 : 4)}%` }}
                      title={`${slot.planned} scheduled`}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {slot.hour}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Chart 2: Warehouse Backlog & Pipeline */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Warehouse Backlog & Dispatch Pipeline
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Current parcel distribution from intake to active courier load
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
                {incomingCount + waitingSortCount + sortedCount}
              </div>
              <div className="text-[11px] text-slate-500">In hub pipeline</div>
            </div>
          </div>

          <div className="mt-5 space-y-3.5">
            {warehouseStages.map((stage) => {
              const widthPct = Math.round((stage.count / maxStage) * 100);
              return (
                <div key={stage.label}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700">{stage.label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {stage.count} {stage.count === 1 ? 'parcel' : 'parcels'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-xs overflow-hidden">
                    <div
                      className={`h-full ${stage.barColor} rounded-xs transition-all`}
                      style={{ width: `${stage.count === 0 ? 0 : Math.max(widthPct, 8)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {onNavigate && (
          <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {waitingSortCount > 0
                ? `${waitingSortCount} parcel(s) awaiting hub sorting`
                : 'Intake sorting queue is clear'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('warehouse')}
              className="font-medium text-slate-900 underline underline-offset-4 hover:text-amber-700"
            >
              Manage Warehouse Queue
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
