import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  MapPin,
  Plus,
  QrCode,
  Route as RouteIcon,
  Truck,
  XCircle,
} from 'lucide-react';
import { createSampleProofPhotoSvg } from '../data/seedData';
import {
  extractTrackingFromQrOrCode,
  getCourierScheduleSummary,
} from '../services/logisticsApi';
import {
  buildSuggestedRouteOptions,
  getMapConfigStatus,
} from '../services/mapProvider';
import { DemoAccount, LogisticsState, Shipment } from '../types/logistics';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { CourierStatusLabel, ParcelStatusLabel } from './StatusIndicator';

interface CourierAppProps {
  account: DemoAccount;
  state: LogisticsState;
  onAcceptCustodyScan: (
    courierId: string,
    codeOrQr: string
  ) => { found: boolean; shipment?: Shipment; message: string };
  onConfirmPlannedRoute: (
    courierId: string,
    orderedShipmentIds: string[],
    optionLabel: string,
    bufferMinutes: number
  ) => void;
  onMarkDeliveryResult: (
    courierId: string,
    shipmentId: string,
    result: 'Delivered' | 'Failed',
    reasonNote?: string,
    proofPhotoUrl?: string
  ) => void;
  onSwitchCourier: (courierId: string) => void;
  onSwitchRole: () => void;
}

type CourierTab = 'stops' | 'pickup' | 'shift';

export function CourierApp({
  account,
  state,
  onAcceptCustodyScan,
  onConfirmPlannedRoute,
  onMarkDeliveryResult,
  onSwitchCourier,
  onSwitchRole,
}: CourierAppProps) {
  const [activeTab, setActiveTab] = useState<CourierTab>('stops');

  // QR Scan + Custody Review State
  const [scanInput, setScanInput] = useState('');
  const [pendingScanShipment, setPendingScanShipment] = useState<Shipment | null>(null);
  const [scanFeedback, setScanFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Multi-parcel route builder queue
  const [queuedIds, setQueuedIds] = useState<string[]>([]);
  const [selectedOptionId, setSelectedOptionId] = useState<string>('opt-nearest');
  const [bufferMinutes, setBufferMinutes] = useState<number>(
    getMapConfigStatus().defaultBufferMinutes
  );
  const [confirmRouteModal, setConfirmRouteModal] = useState(false);

  // Delivery confirmation with drop-off photo proof
  const [pendingResultConfirm, setPendingResultConfirm] = useState<{
    shipment: Shipment;
    result: 'Delivered' | 'Failed';
    note: string;
    photoUrl?: string;
    photoError?: string;
  } | null>(null);

  const courier =
    state.couriers.find((c) => c.id === account.courierId) || state.couriers[0];
  const route = state.routes.find((r) => r.id === courier.routeId);
  const vehicle = state.vehicles.find((v) => v.id === courier.vehicleId);
  const scheduleSummary = getCourierScheduleSummary(state, courier.id);

  const nextStop =
    route?.stops.find((st) => st.status === 'In progress') ||
    route?.stops.find((st) => st.status === 'Pending' || st.status === 'Delayed') ||
    null;
  const nextStopShipments = nextStop
    ? state.shipments.filter((s) => nextStop.shipmentIds.includes(s.id))
    : [];

  // Branch parcels awaiting courier QR pickup scan / route building
  const availableBranchParcels = state.shipments.filter(
    (s) =>
      s.status === 'Created' || s.status === 'At warehouse' || s.status === 'Sorted'
  );

  const queuedParcels = useMemo(
    () =>
      queuedIds
        .map((id) => state.shipments.find((s) => s.id === id))
        .filter((s): s is Shipment => Boolean(s)),
    [queuedIds, state.shipments]
  );

  const originBranch =
    state.branches.find((b) => b.id === (queuedParcels[0]?.branchId || 'br-central')) ||
    state.branches[0];

  const routeOptions = useMemo(() => {
    if (!originBranch || queuedParcels.length === 0) return [];
    return buildSuggestedRouteOptions(
      originBranch.coordinates,
      queuedParcels,
      state.simulatedClock,
      bufferMinutes
    );
  }, [originBranch, queuedParcels, state.simulatedClock, bufferMinutes]);

  const activeRouteOption =
    routeOptions.find((o) => o.id === selectedOptionId) || routeOptions[0] || null;

  const handleLookupForCustody = (raw: string) => {
    const code = extractTrackingFromQrOrCode(raw);
    if (!code) return;
    const match = state.shipments.find(
      (s) => s.trackingNumber.toUpperCase() === code
    );
    if (!match) {
      setScanFeedback({
        ok: false,
        msg: `QR code "${raw}" was not found in Sahara Deliveries manifest.`,
      });
      setPendingScanShipment(null);
      return;
    }
    setScanFeedback(null);
    setPendingScanShipment(match);
  };

  const handleConfirmCustodyAccept = () => {
    if (!pendingScanShipment) return;
    const res = onAcceptCustodyScan(courier.id, pendingScanShipment.trackingNumber);
    setScanFeedback({ ok: res.found, msg: res.message });
    if (res.found && res.shipment) {
      if (
        res.shipment.status !== 'Delivered' &&
        res.shipment.status !== 'Out for delivery' &&
        !queuedIds.includes(res.shipment.id)
      ) {
        setQueuedIds((prev) => [...prev, res.shipment!.id]);
      }
    }
    setPendingScanShipment(null);
    setScanInput('');
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pendingResultConfirm) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingResultConfirm((curr) =>
          curr ? { ...curr, photoUrl: reader.result as string, photoError: undefined } : null
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmDeliverySave = () => {
    if (!pendingResultConfirm) return;
    if (pendingResultConfirm.result === 'Delivered' && !pendingResultConfirm.photoUrl) {
      setPendingResultConfirm({
        ...pendingResultConfirm,
        photoError: 'Please upload or capture a drop-off photo proof before confirming delivery.',
      });
      return;
    }
    onMarkDeliveryResult(
      courier.id,
      pendingResultConfirm.shipment.id,
      pendingResultConfirm.result,
      pendingResultConfirm.note,
      pendingResultConfirm.photoUrl
    );
    setPendingResultConfirm(null);
  };

  const handleConfirmBuiltRoute = () => {
    if (!activeRouteOption) return;
    onConfirmPlannedRoute(
      courier.id,
      activeRouteOption.legs.map((l) => l.shipmentId),
      activeRouteOption.label,
      bufferMinutes
    );
    setQueuedIds([]);
    setConfirmRouteModal(false);
    setActiveTab('stops');
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col pb-20 sm:pb-6">
      <OfflineIndicator />

      {/* Mobile-First Sticky App Header */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-3 border-b border-slate-800">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight flex items-center gap-2">
              <span>DEE-Go Courier</span>
              <span className="text-[11px] font-normal text-amber-300">
                Sahara Deliveries
              </span>
            </div>
            <div className="text-xs text-slate-300 truncate mt-0.5">
              {courier.name} · {route?.name}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton label="Install App" />
            <button
              type="button"
              onClick={onSwitchRole}
              aria-label="Exit courier app"
              className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 rounded-lg hover:bg-slate-700 inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Switch Role</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop/Tablet Inline Tabs (NO Delay Report button / NO Chatbot) */}
      <div className="hidden sm:block bg-white border-b border-slate-200 px-4">
        <div className="max-w-4xl mx-auto flex items-center gap-2 py-2">
          {(
            [
              { id: 'stops', label: 'Route & Stops' },
              { id: 'pickup', label: 'QR Pickup & Route Builder' },
              { id: 'shift', label: 'Shift & Vehicle' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-4xl w-full mx-auto p-4 space-y-4 flex-1">
        {/* Status + Factual Schedule Estimate Banner */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500">Status & Simulated Clock</div>
              <div className="mt-1 flex items-center gap-3">
                <CourierStatusLabel status={courier.status} />
                <span className="font-mono text-xs text-slate-500">
                  {state.simulatedClock}
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Stops Completed</div>
              <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {courier.completedStops} / {route?.stops.length || 0}
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
              scheduleSummary.atRiskCount > 0
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {scheduleSummary.atRiskCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            )}
            <span>
              <strong>Schedule Estimate:</strong> {scheduleSummary.headline}
            </span>
          </div>
        </div>

        {/* TAB 1: ROUTE STOPS & DELIVERY PROOF */}
        {activeTab === 'stops' && (
          <div className="space-y-4">
            {nextStop ? (
              <section
                aria-label="Next Stop"
                className="bg-slate-900 text-white rounded-2xl p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-amber-300">
                      NEXT STOP #{nextStop.sequence} · {nextStop.district}
                    </div>
                    <h1 className="text-lg font-bold mt-1 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                      <span>{nextStop.address}</span>
                    </h1>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs text-slate-400">Est. ETA</div>
                    <div className="text-base font-bold text-amber-300 tabular-nums">
                      {nextStop.revisedEta || nextStop.plannedEta}
                    </div>
                  </div>
                </div>

                {nextStopShipments.map((sh) => (
                  <div key={sh.id} className="bg-slate-800 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-white">
                        {sh.trackingNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Lock className="w-3 h-3 text-amber-300" aria-hidden="true" />
                        {sh.custodyLocked ? 'Custody locked' : 'QR scan pending'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-200">
                      <div className="font-semibold">{sh.recipientName}</div>
                      <div className="text-slate-400 mt-0.5">
                        {sh.parcelDescription} · Window {sh.deliveryWindow}
                      </div>
                      {sh.deliveryNotes && (
                        <div className="mt-1.5 text-amber-200">
                          Note: {sh.deliveryNotes}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingResultConfirm({
                            shipment: sh,
                            result: 'Delivered',
                            note: `Delivered at ${sh.deliveryAddress} with drop-off photo`,
                          })
                        }
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-500"
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        <span>Deliver + Photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingResultConfirm({
                            shipment: sh,
                            result: 'Failed',
                            note: 'Recipient unavailable at delivery address',
                          })
                        }
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 rounded-xl hover:bg-red-500"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Mark Failed</span>
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" aria-hidden="true" />
                <div className="text-sm font-bold text-slate-900 mt-2">
                  All assigned stops completed
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Open QR Pickup & Route Builder to scan branch parcels or await team dispatch.
                </p>
              </div>
            )}

            {/* Ordered Delivery Stops */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                Ordered Route Stops ({route?.stops.length || 0})
              </h2>
              <ol className="space-y-2.5">
                {route?.stops.map((stop) => {
                  const stopParcels = state.shipments.filter((s) =>
                    stop.shipmentIds.includes(s.id)
                  );
                  return (
                    <li
                      key={stop.id}
                      className={`p-3.5 rounded-xl border ${
                        stop.status === 'In progress'
                          ? 'border-amber-300 bg-amber-50/50'
                          : stop.status === 'Delayed' || stop.scheduleStatus === 'At risk'
                            ? 'border-red-200 bg-red-50/40'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`w-6 h-6 rounded-full text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                              stop.status === 'Completed'
                                ? 'bg-emerald-600 text-white'
                                : stop.status === 'Delayed' || stop.scheduleStatus === 'At risk'
                                  ? 'bg-red-600 text-white'
                                  : stop.status === 'In progress'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {stop.sequence}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              {stop.address}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {stop.district} · {stop.status}
                              {stop.travelMinutesFromPrev
                                ? ` · ~${stop.travelMinutesFromPrev}m leg`
                                : ''}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {stop.revisedEta || stop.plannedEta}
                        </span>
                      </div>
                      {stopParcels.map((p) => (
                        <div
                          key={p.id}
                          className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs"
                        >
                          <span className="font-mono text-slate-700">
                            {p.trackingNumber} · {p.recipientName}
                          </span>
                          <ParcelStatusLabel status={p.status} />
                        </div>
                      ))}
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        )}

        {/* TAB 2: QR SCAN CUSTODY & MULTI-PARCEL ROUTE BUILDER */}
        {activeTab === 'pickup' && (
          <div className="space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>Scan Branch Parcel QR Code</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scanning & accepting custody locks shipment details so team members can no longer alter the order.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLookupForCustody(scanInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Enter tracking # or paste QR JSON (e.g. SD-2026-1049)"
                  className="flex-1 min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800"
                >
                  Inspect QR
                </button>
              </form>

              {pendingScanShipment && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3 text-xs">
                  <div className="font-bold text-slate-900">
                    Review & Accept Custody · {pendingScanShipment.trackingNumber}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                    <div>
                      <span className="text-slate-500">Origin branch:</span>{' '}
                      <strong>{pendingScanShipment.branchName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Destination:</span>{' '}
                      <strong>{pendingScanShipment.deliveryAddress}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Contents:</span>{' '}
                      <strong>
                        {pendingScanShipment.parcelDescription} ({pendingScanShipment.weightKg} kg)
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Window:</span>{' '}
                      <strong className="font-mono">{pendingScanShipment.deliveryWindow}</strong>
                    </div>
                  </div>
                  <div className="text-[11px] text-amber-900">
                    Accepting custody marks this parcel as scanned by {courier.name} and locks its shipment details.
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingScanShipment(null)}
                      className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCustodyAccept}
                      className="min-h-[40px] px-4 py-1.5 font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                    >
                      Accept Custody & Add to Route
                    </button>
                  </div>
                </div>
              )}

              {scanFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium border ${
                    scanFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {scanFeedback.msg}
                </div>
              )}

              {/* Ready Branch Parcels for quick simulated QR tap */}
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-slate-600">
                  Branch & Hub Parcels Ready for QR Pickup Scan ({availableBranchParcels.length})
                </div>
                {availableBranchParcels.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No unscanned branch parcels waiting.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {availableBranchParcels.map((sh) => {
                      const inQueue = queuedIds.includes(sh.id);
                      return (
                        <div
                          key={sh.id}
                          className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-bold text-slate-900">
                              {sh.trackingNumber}{' '}
                              <span className="font-sans font-normal text-slate-500">
                                · {sh.branchName}
                              </span>
                            </div>
                            <div className="text-slate-600 mt-0.5">
                              To: {sh.deliveryAddress} · {sh.parcelDescription} ({sh.deliveryWindow})
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleLookupForCustody(sh.qrPayload || sh.trackingNumber)}
                              className="min-h-[40px] px-3 py-1.5 font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1"
                            >
                              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{sh.custodyLocked ? 'Locked / Queue' : 'Scan QR'}</span>
                            </button>
                            {inQueue && (
                              <span className="text-emerald-700 font-semibold">Queued</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Multi-Parcel Route Impact & Suggested Options */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>Multi-Parcel Route Preview ({queuedParcels.length} scanned)</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Inspect point-to-point distance, travel + buffer duration, and suggested stop orders before confirming your route.
                  </p>
                </div>
                <label className="text-xs text-slate-600 flex items-center gap-1.5">
                  <span>Buffer (min):</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={bufferMinutes}
                    onChange={(e) => setBufferMinutes(Number(e.target.value))}
                    className="w-16 px-2 py-1 font-mono border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              {routeOptions.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Scan one or more parcels above to preview how they combine into a route.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {routeOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedOptionId(opt.id)}
                        className={`p-3 rounded-xl border text-left text-xs ${
                          activeRouteOption?.id === opt.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-900'
                        }`}
                      >
                        <div className="font-bold">{opt.label}</div>
                        <div
                          className={`font-mono mt-0.5 ${
                            activeRouteOption?.id === opt.id ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {opt.totalDistanceKm} km · {opt.totalDurationMinutes} min total (inc. buffer)
                        </div>
                      </button>
                    ))}
                  </div>

                  {activeRouteOption && (
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                      {activeRouteOption.legs.map((leg, idx) => (
                        <div
                          key={leg.shipmentId}
                          className="p-3 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              Stop {idx + 1}: {leg.address} ({leg.trackingNumber})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {leg.distanceKm} km · ~{leg.travelMinutes}m + {leg.bufferMinutes}m buf
                            </div>
                          </div>
                          <span
                            className={`font-mono font-semibold ${
                              leg.atRisk ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            Est. {leg.estimatedArrival}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setQueuedIds([])}
                      className="min-h-[44px] px-4 py-2 text-xs text-slate-600 border border-slate-200 rounded-xl"
                    >
                      Clear Queue
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRouteModal(true)}
                      className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-xl hover:bg-emerald-800"
                    >
                      Review & Confirm Route
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: SHIFT & VEHICLE (No capacity bars) */}
        {activeTab === 'shift' && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Shift & Assigned Vehicle
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-400">Courier</div>
                <div className="font-bold text-slate-900 mt-0.5">{courier.name}</div>
                <div className="font-mono text-slate-600 mt-0.5">{courier.shift}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-400">Assigned Vehicle</div>
                <div className="font-bold text-slate-900 mt-0.5 inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>{vehicle?.code}</span>
                </div>
                <div className="text-slate-600 mt-0.5">
                  {vehicle?.type} · Plate <span className="font-mono">{vehicle?.plate}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-600">
                Switch Sample Courier (Demo)
              </div>
              <div className="flex flex-wrap gap-2">
                {state.couriers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSwitchCourier(c.id)}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      c.id === courier.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (3 primary tabs) */}
      <nav
        aria-label="Courier Mobile Navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-3 h-16"
      >
        {(
          [
            { id: 'stops', label: 'Stops', Icon: RouteIcon },
            { id: 'pickup', label: 'QR Pickup', Icon: QrCode },
            { id: 'shift', label: 'Shift', Icon: Clock },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center min-h-[44px] ${
                active ? 'text-amber-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[10px] mt-0.5">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Confirmation Modal: Confirm Delivery with Drop-off Photo OR Failed Attempt */}
      {pendingResultConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Confirm {pendingResultConfirm.result} ·{' '}
              {pendingResultConfirm.shipment.trackingNumber}
            </h3>

            {pendingResultConfirm.result === 'Delivered' ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-600">
                  Upload or capture a drop-off proof photo at{' '}
                  <strong>{pendingResultConfirm.shipment.deliveryAddress}</strong>:
                </p>

                <div className="flex flex-wrap gap-2">
                  <label className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg font-medium text-slate-800 cursor-pointer inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload / Take Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoFileChange}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingResultConfirm((curr) =>
                        curr
                          ? {
                              ...curr,
                              photoUrl: createSampleProofPhotoSvg(
                                curr.shipment.trackingNumber,
                                curr.shipment.deliveryAddress,
                                state.simulatedClock
                              ),
                              photoError: undefined,
                            }
                          : null
                      )
                    }
                    className="min-h-[40px] px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold rounded-lg"
                  >
                    Capture Sample Drop-off Photo
                  </button>
                </div>

                {pendingResultConfirm.photoUrl && (
                  <div className="border border-emerald-200 rounded-xl overflow-hidden bg-slate-50">
                    <img
                      src={pendingResultConfirm.photoUrl}
                      alt="Drop-off photo preview"
                      className="w-full h-40 object-cover"
                    />
                  </div>
                )}

                {pendingResultConfirm.photoError && (
                  <div className="text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {pendingResultConfirm.photoError}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Enter the reason delivery could not be completed before saving:
              </p>
            )}

            <input
              type="text"
              value={pendingResultConfirm.note}
              onChange={(e) =>
                setPendingResultConfirm({ ...pendingResultConfirm, note: e.target.value })
              }
              aria-label="Delivery note or failure reason"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingResultConfirm(null)}
                className="min-h-[40px] px-3 py-1.5 text-xs text-slate-700 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeliverySave}
                className={`min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white rounded-lg ${
                  pendingResultConfirm.result === 'Delivered'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                Confirm {pendingResultConfirm.result}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Confirm Built Multi-Parcel Route */}
      {confirmRouteModal && activeRouteOption && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Confirm Courier Route ({activeRouteOption.legs.length} stops)
            </h3>
            <p className="text-xs text-slate-600">
              Launch <strong>{activeRouteOption.label}</strong> ({activeRouteOption.totalDistanceKm} km,{' '}
              {activeRouteOption.totalDurationMinutes} min total including {bufferMinutes}m buffer)?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRouteModal(false)}
                className="min-h-[40px] px-3 py-1.5 text-xs text-slate-700 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBuiltRoute}
                className="min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg"
              >
                Confirm & Start Route
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
