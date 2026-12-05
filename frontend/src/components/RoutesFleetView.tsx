import type { NavSection } from '../types/logistics';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Plus,
  Route as RouteIcon,
  Truck,
} from 'lucide-react';
import {
  buildSuggestedRouteOptions,
  evaluateRouteSequence,
  getMapConfigStatus,
} from '../services/mapProvider';
import {
  Branch,
  Courier,
  DeliveryRoute,
  Shipment,
  Vehicle,
} from '../types/logistics';
import { CourierStatusLabel, ParcelStatusLabel } from './StatusIndicator';

interface RoutesFleetViewProps {
  onNavigate: (section: NavSection) => void;
  openPlannerTrigger?: number;
  branches: Branch[];
  couriers: Courier[];
  vehicles: Vehicle[];
  routes: DeliveryRoute[];
  shipments: Shipment[];
  simulatedClock: string;
  onAssignPlannedRoute: (
    courierId: string,
    orderedShipmentIds: string[],
    bufferMinutes: number
  ) => void;
  onSelectShipment: (shipmentId: string) => void;
}

export function RoutesFleetView({
  onNavigate,
  openPlannerTrigger = 0,
  branches,
  couriers,
  vehicles,
  routes,
  shipments,
  simulatedClock,
  onAssignPlannedRoute,
  onSelectShipment,
}: RoutesFleetViewProps) {
  const [selectedCourierId, setSelectedCourierId] = useState<string>(couriers[0]?.id || '');
  const [plannerOpen, setPlannerOpen] = useState(false);
  useEffect(() => { if (openPlannerTrigger > 0) setPlannerOpen(true); }, [openPlannerTrigger]);

  // Route Planning Builder State (Team Manager)
  const readyParcels = useMemo(
    () =>
      shipments.filter(
        (s) =>
          (s.status === 'Sorted' || s.status === 'At warehouse' || s.status === 'Created') &&
          !s.assignedCourierId
      ),
    [shipments]
  );

  const [selectedParcelIds, setSelectedParcelIds] = useState<string[]>([]);
  const [plannerCourierId, setPlannerCourierId] = useState<string>(
    couriers.find((c) => c.status === 'At hub')?.id || couriers[0]?.id || ''
  );
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>('opt-nearest');
  const [customOrderIds, setCustomOrderIds] = useState<string[]>([]);
  const [bufferMinutes, setBufferMinutes] = useState<number>(
    getMapConfigStatus().defaultBufferMinutes
  );
  const [confirmAssignOpen, setConfirmAssignOpen] = useState(false);

  const activeCourier =
    couriers.find((c) => c.id === selectedCourierId) || couriers[0];
  const activeRoute = routes.find((r) => r.id === activeCourier?.routeId);
  const activeVehicle = vehicles.find((v) => v.id === activeCourier?.vehicleId);

  const chosenParcels = useMemo(
    () =>
      selectedParcelIds
        .map((id) => readyParcels.find((p) => p.id === id))
        .filter((p): p is Shipment => Boolean(p)),
    [selectedParcelIds, readyParcels]
  );

  const originBranch =
    branches.find((b) => b.id === chosenParcels[0]?.branchId) || branches[0];

  const suggestedOptions = useMemo(() => {
    if (!originBranch || chosenParcels.length === 0) return [];
    const baseOptions = buildSuggestedRouteOptions(
      originBranch.coordinates,
      chosenParcels,
      simulatedClock,
      bufferMinutes
    );

    if (customOrderIds.length === chosenParcels.length) {
      const customOrdered = customOrderIds
        .map((id) => chosenParcels.find((p) => p.id === id))
        .filter((p): p is Shipment => Boolean(p));
      if (customOrdered.length === chosenParcels.length) {
        const customOpt = evaluateRouteSequence(
          'opt-custom',
          'Manual Stop Order',
          'Uses your custom arranged stop sequence.',
          originBranch.coordinates,
          customOrdered,
          simulatedClock,
          bufferMinutes
        );
        return [...baseOptions, customOpt];
      }
    }
    return baseOptions;
  }, [originBranch, chosenParcels, simulatedClock, bufferMinutes, customOrderIds]);

  const activePreview =
    suggestedOptions.find((o) => o.id === selectedStrategyId) || suggestedOptions[0] || null;

  const toggleParcelSelection = (id: string) => {
    setSelectedParcelIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      setCustomOrderIds(next);
      return next;
    });
    setConfirmAssignOpen(false);
  };

  const moveCustomStop = (id: string, dir: -1 | 1) => {
    setSelectedStrategyId('opt-custom');
    setCustomOrderIds((prev) => {
      const base = prev.length === selectedParcelIds.length ? [...prev] : [...selectedParcelIds];
      const idx = base.indexOf(id);
      if (idx === -1) return base;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= base.length) return base;
      const [item] = base.splice(idx, 1);
      base.splice(targetIdx, 0, item);
      return base;
    });
  };

  const handleConfirmAssign = () => {
    if (!activePreview || !plannerCourierId) return;
    const orderedIds = activePreview.legs.map((l) => l.shipmentId);
    onAssignPlannedRoute(plannerCourierId, orderedIds, bufferMinutes);
    setSelectedCourierId(plannerCourierId);
    setSelectedParcelIds([]);
    setCustomOrderIds([]);
    setConfirmAssignOpen(false);
    setPlannerOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900 tracking-tight">
            Fleet & Routes
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Plan delivery sequences, assign parcels to couriers, and monitor fleet progress and arrival estimates.
          </p>
        </div>

        <button
          type="button"
          aria-expanded={plannerOpen}
          aria-controls="manager-route-planner"
          onClick={() => {
            setPlannerOpen((v) => !v);
            setConfirmAssignOpen(false);
          }}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{plannerOpen ? 'Hide Route Planner' : 'Plan & Assign Route'}</span>
        </button>
      </div>

      <div className="rounded-lg border-l-4 border-signal-500 bg-signal-100 px-4 py-3 text-sm text-ink-900">
        <strong>Next step: </strong>{plannerOpen ? (chosenParcels.length ? 'Compare the route options, check arrival risks, then review and confirm assignment.' : 'Choose parcels and a courier to compare delivery sequences.') : readyParcels.length ? `${readyParcels.length} unassigned parcel(s) available. Open the route planner to build the next run.` : 'Select a courier below to inspect their stop schedule.'}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => onNavigate('warehouse')} className="text-xs font-semibold text-ink-700 underline underline-offset-4">Back to Warehouse</button>
        <button type="button" onClick={() => onNavigate('problems')} className="btn-secondary btn-sm">Review Problems & Incidents</button>
      </div>

      {/* Multi-Parcel Route Planner Drawer */}
      {plannerOpen && (
        <section
          id="manager-route-planner"
          aria-label="Manager Route Planner"
          className="bg-white border border-amber-300 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-ink-900 flex items-center gap-2">
                <RouteIcon className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Plan & Assign Multi-Parcel Route</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select branch/warehouse parcels to travel together, compare route order options & point-to-point estimates, and assign to a courier’s mobile app.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex flex-wrap items-center gap-1.5 text-ink-700 max-w-full">
                <span>Extra time per stop (min):</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(Number(e.target.value))}
                  className="w-16 px-2 py-1 font-mono border border-line rounded-md"
                />
              </label>
              <label className="flex flex-wrap items-center gap-1.5 text-ink-700 max-w-full">
                <span>Courier:</span>
                <select
                  value={plannerCourierId}
                  onChange={(e) => setPlannerCourierId(e.target.value)}
                  className="field-input w-full sm:w-auto max-w-full text-xs"
                >
                  {couriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.status})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {readyParcels.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              All branch and warehouse parcels are currently assigned or delivered. Create a new shipment to plan another route.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Parcel Selector */}
              <div className="lg:col-span-5 min-w-0 space-y-2.5">
                <div className="text-xs font-semibold text-ink-700">
                  1. Select Parcels Traveling Together ({selectedParcelIds.length} selected)
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {readyParcels.map((p) => {
                    const checked = selectedParcelIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer text-xs transition-colors ${
                          checked
                            ? 'border-slate-900 bg-canvas'
                            : 'border-line hover:bg-canvas'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParcelSelection(p.id)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-ink-900">
                              {p.trackingNumber}
                            </span>
                            <ParcelStatusLabel pill status={p.status} />
                          </div>
                          <div className="text-ink-700 mt-0.5 truncate">
                            {p.recipientName} · {p.deliveryAddress}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {p.branchName} · Window {p.deliveryWindow} · Est. {p.estimatedTravelMinutes}m
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Suggested Route Comparison & Stop Order */}
              <div className="lg:col-span-7 min-w-0 space-y-3">
                <div className="text-xs font-semibold text-ink-700">
                  2. Compare routes and arrival estimates
                </div>

                {suggestedOptions.length === 0 ? (
                  <div className="p-6 border border-dashed border-line rounded-lg text-center text-xs text-slate-400">
                    Select one or more parcels to compute route options and travel estimates.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {suggestedOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={activePreview?.id === opt.id}
                          onClick={() => setSelectedStrategyId(opt.id)}
                          className={`p-2.5 rounded-lg border text-left text-xs transition-colors flex-1 min-w-[160px] ${
                            activePreview?.id === opt.id
                              ? 'border-slate-900 bg-ink-900 text-white'
                              : 'border-line bg-white hover:bg-canvas text-ink-900'
                          }`}
                        >
                          <div className="font-semibold">{opt.label}</div>
                          <div
                            className={`font-mono text-[11px] mt-0.5 ${
                              activePreview?.id === opt.id ? 'text-amber-300' : 'text-slate-500'
                            }`}
                          >
                            {opt.totalDistanceKm} km · {opt.totalDurationMinutes} min total
                          </div>
                          {opt.atRiskCount > 0 && (
                            <div
                              className={`text-[11px] font-medium mt-0.5 ${
                                activePreview?.id === opt.id ? 'text-red-300' : 'text-red-700'
                              }`}
                            >
                              {opt.atRiskCount} stop(s) at risk
                            </div>
                          )}
                        </button>
                      ))}
                    </div>

                    {activePreview && (
                      <div className="border border-line rounded-lg divide-y divide-slate-100 text-xs">
                        {activePreview.legs.map((leg, idx) => (
                          <div
                            key={leg.shipmentId}
                            className="p-3 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-ink-900 text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-ink-900 truncate">
                                  {leg.trackingNumber} · {leg.address}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {leg.recipientName} · Leg {leg.distanceKm} km (~{leg.travelMinutes}m +{' '}
                                  {leg.bufferMinutes}m buf)
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-mono font-semibold ${
                                  leg.atRisk ? 'text-red-700' : 'text-emerald-700'
                                }`}
                              >
                                Arrival {leg.estimatedArrival}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveCustomStop(leg.shipmentId, -1)}
                                  aria-label="Move stop up"
                                  className="p-1 border border-line rounded-sm disabled:opacity-30 hover:bg-slate-100"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === activePreview.legs.length - 1}
                                  onClick={() => moveCustomStop(leg.shipmentId, 1)}
                                  aria-label="Move stop down"
                                  className="p-1 border border-line rounded-sm disabled:opacity-30 hover:bg-slate-100"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {!confirmAssignOpen ? (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setConfirmAssignOpen(true)}
                          className="btn-primary btn-sm"
                        >
                          Review & Assign Route to Courier
                        </button>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="text-ink-900">
                          Confirm assigning <strong>{activePreview?.legs.length}</strong> parcel(s) in this stop sequence to{' '}
                          <strong>
                            {couriers.find((c) => c.id === plannerCourierId)?.name}
                          </strong>
                          ?
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmAssignOpen(false)}
                            className="px-3 py-1.5 bg-white border border-line rounded-md"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleConfirmAssign}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Confirm Assignment</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Courier Fleet Roster & Active Stop Schedule */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Courier Fleet Roster"
          className="xl:col-span-5 min-w-0 space-y-3"
        >
          <div><h2 className="text-base font-semibold text-ink-900">Couriers and vehicles</h2><p className="text-xs text-slate-500 mt-1">Select a courier to inspect their assigned stops and delivery risks.</p></div>
          {couriers.length === 0 && <p className="card p-5 text-sm text-ink-700">No couriers available for assignment.</p>}
          {couriers.map((courier) => {
            const vehicle = vehicles.find((v) => v.id === courier.vehicleId);
            const route = routes.find((r) => r.id === courier.routeId);
            const totalStops = route?.stops.length || 0;
            const isSelected = activeCourier?.id === courier.id;

            return (
              <button
                key={courier.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCourierId(courier.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-signal-500 ${
                  isSelected
                    ? 'bg-white border-slate-900 shadow-xs'
                    : 'bg-white border-line hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-ink-900">
                      {courier.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{route?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{courier.shift}</span>
                    </div>
                  </div>
                  <CourierStatusLabel pill status={courier.status} />
                </div>

                {vehicle && (
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 gap-2">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {vehicle.code} ({vehicle.type})
                      </span>
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {courier.completedStops}/{totalStops} stops
                      </span>
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          vehicle.condition === 'Breakdown'
                            ? 'text-red-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {vehicle.condition}
                      </span>
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </section>

        {/* Right: Selected Route Detail View (Read-Only for Stops — Couriers confirm deliveries) */}
        {activeCourier && activeRoute && (
          <section
            aria-label="Route Stop Schedule"
            className="xl:col-span-7 min-w-0 card p-5 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {activeRoute.zone}
                </div>
                <h2 className="text-lg font-bold text-ink-900 mt-0.5">
                  {activeRoute.name} — {activeCourier.name}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <CourierStatusLabel pill status={activeCourier.status} />
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    {activeCourier.phone}
                  </span>
                  {activeVehicle && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activeVehicle.plate}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="text-right text-[11px] text-slate-500 bg-canvas border border-line rounded-lg px-3 py-2">
                Delivery confirmation & drop-off photos
                <div className="font-semibold text-ink-700">
                  Completed exclusively in Courier PWA
                </div>
              </div>
            </div>

            <div aria-label="Stop status legend" className="flex flex-wrap gap-2 text-xs">
              <span className="badge-neutral">Pending</span><span className="badge-signal">In progress</span><span className="badge-success">Completed</span><span className="badge-danger">Delayed / at risk</span>
              <p className="w-full text-slate-500">Stops are numbered in delivery order. Arrival times are estimates; red highlights need review.</p>
            </div>
            {activeRoute.stops.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No stops assigned to this route yet. Use Plan & Assign Route above.
              </div>
            ) : (
              <ol className="space-y-3">
                {activeRoute.stops.map((stop) => {
                  const stopShipments = shipments.filter((s) =>
                    stop.shipmentIds.includes(s.id)
                  );
                  return (
                    <li
                      key={stop.id}
                      className={`p-4 rounded-lg border ${
                        stop.status === 'In progress'
                          ? 'border-amber-300 bg-amber-50/40'
                          : stop.status === 'Delayed' || stop.scheduleStatus === 'At risk'
                            ? 'border-red-200 bg-red-50/40'
                            : 'border-line bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span
                            className={`w-6 h-6 rounded-full text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                              stop.status === 'Completed'
                                ? 'bg-emerald-600 text-white'
                                : stop.status === 'Delayed' || stop.scheduleStatus === 'At risk'
                                  ? 'bg-red-600 text-white'
                                  : stop.status === 'In progress'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-slate-200 text-ink-700'
                            }`}
                          >
                            {stop.sequence}
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-ink-900 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                              <span>{stop.address}</span>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                              <span>
                                {stop.district} · {stop.status}
                              </span>
                              {stop.distanceKmFromPrev && (
                                <span className="font-mono text-[11px]">
                                  · {stop.distanceKmFromPrev} km (~{stop.travelMinutesFromPrev}m leg)
                                </span>
                              )}
                              {stop.scheduleStatus === 'At risk' && stop.status !== 'Completed' && (
                                <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                  At risk
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right text-xs">
                          <div className="inline-flex items-center gap-1 font-mono font-semibold text-ink-900 tabular-nums">
                            {stop.status === 'Completed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            )}
                            <span>
                              Est. {stop.revisedEta || stop.plannedEta}
                            </span>
                          </div>
                          {stop.revisedEta && stop.revisedEta !== stop.plannedEta && (
                            <div className="text-[11px] font-mono text-red-700 line-through tabular-nums">
                              Planned {stop.plannedEta}
                            </div>
                          )}
                        </div>
                      </div>

                      {stopShipments.length > 0 ? (
                        <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                          {stopShipments.map((sh) => (
                            <div
                              key={sh.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onSelectShipment(sh.id)}
                                  className="font-mono font-semibold text-ink-900 underline decoration-slate-300 hover:decoration-slate-900"
                                >
                                  {sh.trackingNumber}
                                </button>
                                <span className="text-slate-600">
                                  {sh.recipientName} — {sh.parcelDescription}
                                </span>
                              </div>
                              <ParcelStatusLabel pill status={sh.status} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-400">
                          Standby reserve stop · Available for parcel route planning
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
