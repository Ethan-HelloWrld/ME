import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Play,
  RefreshCw,
  Truck,
  WifiOff,
} from 'lucide-react';
import { LogisticsState, NavSection } from '../types/logistics';
import { CityRouteMap } from './CityRouteMap';
import { OperationsCharts } from './OperationsCharts';

interface OperationsDashboardProps {
  state: LogisticsState;
  onRunDemo: () => void;
  isDemoRunning: boolean;
  onNavigate: (section: NavSection) => void;
  onSelectShipment: (shipmentId: string) => void;
}

export function OperationsDashboard({
  state,
  onRunDemo,
  isDemoRunning,
  onNavigate,
  onSelectShipment,
}: OperationsDashboardProps) {
  const [feedFilter, setFeedFilter] = useState<'all' | 'route' | 'warehouse' | 'delay'>('all');
  const [viewMode, setViewMode] = useState<'live' | 'loading' | 'error'>('live');

  const openProblems = state.problems.filter((p) => p.status === 'Open');

  const inProgressCount = state.shipments.filter(
    (s) =>
      s.status === 'Created' ||
      s.status === 'At warehouse' ||
      s.status === 'Sorted' ||
      s.status === 'Out for delivery' ||
      s.status === 'Rescheduled'
  ).length;

  const deliveredTodayCount = state.shipments.filter((s) => s.status === 'Delivered').length;
  const delayedOrFailedCount = state.shipments.filter(
    (s) => s.status === 'Delayed' || s.status === 'Failed'
  ).length;
  const activeCouriersCount = state.couriers.filter(
    (c) => c.status === 'En route' || c.status === 'Delayed'
  ).length;

  const filteredFeed =
    feedFilter === 'all'
      ? state.activityFeed
      : state.activityFeed.filter((item) => item.category === feedFilter);

  const handleRefreshPreview = () => {
    setViewMode('loading');
    window.setTimeout(() => {
      setViewMode('live');
    }, 450);
  };

  if (viewMode === 'error') {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-8 text-center max-w-xl mx-auto my-8">
        <WifiOff className="w-8 h-8 text-red-600 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900 mt-3">
          Unable to reach Sunport dispatch gateway
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          This is a simulated error state demonstrating graceful recovery when the dispatch API is unreachable.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRefreshPreview}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
          >
            Retry Connection
          </button>
          <button
            type="button"
            onClick={() => setViewMode('live')}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Return to Operations
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Operational Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Operations Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sahara Deliveries · {state.branches.length} branches · Simulated clock{' '}
            <span className="font-mono text-slate-700">{state.simulatedClock}</span> ·{' '}
            {state.shipments.length} parcels tracked today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefreshPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            title="Preview loading skeleton state"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('error')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            title="Preview error recovery state"
          >
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Simulate Error</span>
          </button>
          <button
            type="button"
            disabled={isDemoRunning}
            onClick={onRunDemo}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>{isDemoRunning ? 'Demo Running...' : 'Run Demo'}</span>
          </button>
        </div>
      </div>

      {/* Pending Problems Alert Banner if any Open */}
      {openProblems.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {openProblems.length} Open Problem(s): {openProblems[0].title}
              </div>
              <p className="text-xs text-slate-700 mt-0.5">
                AI Suggestion: {openProblems[0].aiSuggestedSummary}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('problems')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0"
          >
            Review in Problems & Incidents
          </button>
        </div>
      )}

      {/* 4 Summary KPI Blocks */}
      {viewMode === 'loading' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-xl p-4 h-[98px] animate-pulse flex flex-col justify-between"
            >
              <div className="h-3 w-28 bg-slate-200 rounded-xs" />
              <div className="h-7 w-14 bg-slate-200 rounded-xs" />
              <div className="h-3 w-36 bg-slate-100 rounded-xs" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Parcels in progress</span>
              <Package className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
              {inProgressCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Warehouse queue · Out for delivery
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Delivered today</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-bold font-mono text-emerald-700 tabular-nums">
              {deliveredTodayCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Completed drops · Verified sign-off
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Delayed & failed</span>
              <AlertTriangle
                className={`w-4 h-4 ${
                  delayedOrFailedCount > 0 ? 'text-red-600' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
            </div>
            <div
              className={`mt-2 text-3xl font-bold font-mono tabular-nums ${
                delayedOrFailedCount > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {delayedOrFailedCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {delayedOrFailedCount > 0 ? 'Requires recovery review' : 'All active routes nominal'}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Active couriers</span>
              <Truck className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
              {activeCouriersCount}
              <span className="text-base font-normal text-slate-400">
                /{state.couriers.length}
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {state.couriers.filter((c) => c.status === 'At hub').length} standby at Central Hub
            </div>
          </div>
        </div>
      )}

      {/* Map + Activity Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8">
          <CityRouteMap
            branches={state.branches}
            couriers={state.couriers}
            routes={state.routes}
            shipments={state.shipments}
            onSelectShipment={onSelectShipment}
            onNavigateRoutes={() => onNavigate('routes')}
          />
        </div>

        {/* Parcel Activity Feed */}
        <section
          aria-label="Parcel Activity Feed"
          className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col max-h-[520px]"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Parcel Activity Feed
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Branch pickups, QR custody scans, and schedule alerts
              </p>
            </div>
          </div>

          {/* Filter segmented buttons */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg my-3">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'route', label: 'Routes' },
                { id: 'warehouse', label: 'Hub' },
                { id: 'delay', label: 'Alerts' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFeedFilter(tab.id)}
                className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  feedFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {viewMode === 'loading' ? (
            <div className="space-y-3 py-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse space-y-1.5 pb-3 border-b border-slate-100">
                  <div className="h-3.5 w-3/4 bg-slate-200 rounded-xs" />
                  <div className="h-3 w-full bg-slate-100 rounded-xs" />
                </div>
              ))}
            </div>
          ) : filteredFeed.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No activity events in this category
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Switch filters or run a simulation pulse to generate events.
              </p>
              <button
                type="button"
                onClick={() => setFeedFilter('all')}
                className="mt-3 text-xs font-medium text-slate-900 underline underline-offset-4"
              >
                Show all events
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-y-auto pr-1">
              {filteredFeed.slice(0, 14).map((entry) => (
                <li key={entry.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {entry.title}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {entry.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {entry.detail}
                  </p>
                  {entry.shipmentId && (
                    <button
                      type="button"
                      onClick={() => onSelectShipment(entry.shipmentId!)}
                      className="mt-1 font-mono text-[11px] font-medium text-amber-700 hover:text-amber-800 underline underline-offset-2"
                    >
                      Inspect {entry.shipmentId}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Analytics Charts */}
      <OperationsCharts shipments={state.shipments} onNavigate={onNavigate} />
    </div>
  );
}
