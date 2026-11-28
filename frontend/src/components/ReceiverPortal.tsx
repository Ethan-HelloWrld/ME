import { useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Camera,
  CheckCircle2,
  LogOut,
  MailCheck,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { GuideStep, LogisticsState, Shipment } from '../types/logistics';
import { ParcelStatusLabel } from './StatusIndicator';
import { GuideSpotlightBanner, TopBarAssistant } from './TopBarAssistant';

interface ReceiverPortalProps {
  state: LogisticsState;
  initialTrackingCode?: string;
  onRescheduleShipment: (shipmentId: string, newDate: string, newWindow: string) => void;
  onExitReceiver: () => void;
}

export function ReceiverPortal({
  state,
  initialTrackingCode = '',
  onRescheduleShipment,
  onExitReceiver,
}: ReceiverPortalProps) {
  const [trackingInput, setTrackingInput] = useState(initialTrackingCode);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);

  // Simulated Email Verification State
  const [emailInput, setEmailInput] = useState('');
  const [simulatedCodeSent, setSimulatedCodeSent] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedShipmentId, setVerifiedShipmentId] = useState<string | null>(null);

  // Reschedule Confirmation State
  const [showRescheduleConfirm, setShowRescheduleConfirm] = useState<{
    date: string;
    window: string;
  } | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('2026-11-27');
  const [rescheduleWindow, setRescheduleWindow] = useState('12:00–15:00');
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);

  const [guideSteps, setGuideSteps] = useState<GuideStep[]>([]);
  const [guideIndex, setGuideIndex] = useState(0);
  const activeHighlight = guideSteps[guideIndex]?.highlightId || null;

  const handleTrackingLookup = (codeToSearch: string) => {
    const clean = codeToSearch.trim().toUpperCase();
    if (!clean) return;
    const match = state.shipments.find((s) => s.trackingNumber.toUpperCase() === clean);
    if (!match) {
      setLookupError(`No shipment found with tracking code "${clean}".`);
      setCandidateId(null);
      return;
    }
    setLookupError(null);
    setCandidateId(match.id);
    setVerifiedShipmentId(null);
    setSimulatedCodeSent(null);
    setCodeInput('');
    setVerifyError(null);
    setEmailInput(match.recipientEmail || '');
  };

  useEffect(() => {
    if (initialTrackingCode) {
      setTrackingInput(initialTrackingCode);
      handleTrackingLookup(initialTrackingCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrackingCode]);

  const candidateShipment: Shipment | null = candidateId
    ? state.shipments.find((s) => s.id === candidateId) || null
    : null;

  const verifiedShipment: Shipment | null = verifiedShipmentId
    ? state.shipments.find((s) => s.id === verifiedShipmentId) || null
    : null;

  const handleSendSimulatedCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !emailInput.includes('@')) {
      setVerifyError('Enter a valid email address for the simulated verification check.');
      return;
    }
    setVerifyError(null);
    setSimulatedCodeSent('739204');
  };

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (codeInput.trim() !== simulatedCodeSent) {
      setVerifyError('Code does not match the simulated code (739204).');
      return;
    }
    setVerifyError(null);
    setVerifiedShipmentId(candidateId);
  };

  const notificationsForParcel = verifiedShipment
    ? state.notificationsLog.filter((n) => n.shipmentId === verifiedShipment.id)
    : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Receiver Header with Shared Scoped Top-Bar AI Assistant */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-display text-base font-bold text-slate-900 leading-none">
              DEE-Go · Receiver Tracking
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Limited tracking access · Operated by Sahara Deliveries
            </div>
          </div>

          <TopBarAssistant
            role="receiver"
            state={state}
            verifiedShipment={verifiedShipment}
            onStartGuide={(steps) => {
              setGuideSteps(steps);
              setGuideIndex(0);
            }}
            onRescheduleShipment={(tracking, date, win) => {
              if (verifiedShipment && verifiedShipment.trackingNumber === tracking) {
                onRescheduleShipment(verifiedShipment.id, date, win);
              }
            }}
          />

          <button
            type="button"
            onClick={onExitReceiver}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl w-full mx-auto p-4 sm:p-6 space-y-6 flex-1">
        {guideSteps.length > 0 && (
          <GuideSpotlightBanner
            steps={guideSteps}
            currentIndex={guideIndex}
            onNext={() =>
              guideIndex + 1 < guideSteps.length
                ? setGuideIndex(guideIndex + 1)
                : setGuideSteps([])
            }
            onClose={() => setGuideSteps([])}
          />
        )}

        {/* Step 1: Enter Tracking Code */}
        <section
          data-guide-target="receiver-tracking-input"
          className={`bg-white border border-slate-200 rounded-xl p-5 space-y-4 ${
            activeHighlight === 'receiver-tracking-input' ? 'guide-highlight-ring' : ''
          }`}
        >
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Track Your Sahara Deliveries Parcel
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your tracking code or open a tracking link (`?track=SD-2026-1041`) and complete the simulated email check.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleTrackingLookup(trackingInput);
            }}
            className="flex flex-wrap gap-2"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                placeholder="Enter tracking number (e.g. SD-2026-1039)"
                aria-label="Tracking number"
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-2 focus:outline-slate-900"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              Find Shipment
            </button>
          </form>

          {lookupError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {lookupError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>Demo tracking codes:</span>
            {['SD-2026-1039', 'SD-2026-1041', 'SD-2026-1043', 'SD-2026-1035'].map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setTrackingInput(code);
                  handleTrackingLookup(code);
                }}
                className="px-2 py-1 font-mono bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
              >
                {code}
              </button>
            ))}
          </div>
        </section>

        {/* Step 2: Simulated Email Verification Gate */}
        {candidateShipment && !verifiedShipment && (
          <section
            data-guide-target="receiver-verify-section"
            className={`bg-white border border-amber-300 rounded-xl p-5 space-y-4 ${
              activeHighlight === 'receiver-verify-section' ? 'guide-highlight-ring' : ''
            }`}
          >
            <div className="flex items-start gap-3">
              <MailCheck className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Simulated Email Verification · {candidateShipment.trackingNumber}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Demo-only check: no real email is sent. Enter an email and confirm the simulated code below.
                </p>
              </div>
            </div>

            <form onSubmit={handleSendSimulatedCode} className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Enter recipient email (e.g. receiver@sunport.demo)"
                aria-label="Recipient email for simulated verification"
                className="flex-1 min-w-[220px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-slate-900 bg-amber-400 rounded-lg hover:bg-amber-300 whitespace-nowrap"
              >
                Send Simulated Code
              </button>
            </form>

            {simulatedCodeSent && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="bg-slate-900 text-white rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Simulated Verification Code (Demo Only):</strong>{' '}
                    <span className="font-mono text-amber-300 text-sm tracking-widest">
                      {simulatedCodeSent}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCodeInput(simulatedCodeSent)}
                    className="text-amber-300 underline text-xs"
                  >
                    Auto-fill code
                  </button>
                </div>

                <form onSubmit={handleVerifyCode} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="Enter 6-digit code"
                    aria-label="Verification code"
                    className="w-48 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verify & View Parcel</span>
                  </button>
                </form>
              </div>
            )}

            {verifyError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {verifyError}
              </div>
            )}
          </section>
        )}

        {/* Step 3: Scoped Verified Receiver View */}
        {verifiedShipment && (
          <div className="space-y-5">
            <section
              data-guide-target="receiver-status-card"
              className={`bg-white border border-slate-200 rounded-xl p-5 space-y-4 ${
                activeHighlight === 'receiver-status-card' ? 'guide-highlight-ring' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verified Receiver Session (Simulated)</span>
                  </div>
                  <h2 className="text-xl font-bold font-mono text-slate-900">
                    {verifiedShipment.trackingNumber}
                  </h2>
                  <div className="mt-1.5">
                    <ParcelStatusLabel status={verifiedShipment.status} />
                  </div>
                </div>

                {verifiedShipment.status !== 'Delivered' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleDate(verifiedShipment.deliveryDate);
                      setRescheduleWindow(verifiedShipment.deliveryWindow);
                      setShowRescheduleForm((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded-lg hover:bg-amber-200"
                  >
                    <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Request Reschedule</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs items-start">
                <div>
                  <div className="text-slate-400">Parcel</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {verifiedShipment.parcelDescription}
                  </div>
                  <div className="text-slate-500">Origin: {verifiedShipment.branchName}</div>
                </div>
                <div>
                  <div className="text-slate-400">Delivery Address</div>
                  <div className="font-semibold text-slate-900 mt-0.5 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{verifiedShipment.deliveryAddress}</span>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-slate-400">Estimated Timing</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {verifiedShipment.eta}
                    </div>
                    <div className="font-mono text-slate-500">
                      Window: {verifiedShipment.deliveryWindow}
                    </div>
                  </div>
                  <div className="bg-slate-50 p-1.5 rounded-md border border-slate-200 shrink-0">
                    <QRCodeSVG value={verifiedShipment.trackingNumber} size={48} />
                  </div>
                </div>
              </div>

              {/* Drop-off Proof Photo for Delivered Parcels */}
              {verifiedShipment.proofPhotoUrl && (
                <div className="border border-emerald-200 bg-emerald-50/50 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                    <span className="inline-flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      Drop-off Photo Proof
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700">
                      {verifiedShipment.proofPhotoCapturedAt || verifiedShipment.actualDeliveryTime}
                    </span>
                  </div>
                  <img
                    src={verifiedShipment.proofPhotoUrl}
                    alt={`Drop-off proof for ${verifiedShipment.trackingNumber}`}
                    className="w-full h-44 object-cover rounded-md border border-emerald-200 bg-white"
                  />
                </div>
              )}

              {showRescheduleForm && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="text-xs font-semibold text-slate-900">
                    Choose a preferred delivery date & window
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                    <select
                      value={rescheduleWindow}
                      onChange={(e) => setRescheduleWindow(e.target.value)}
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="09:00–12:00">09:00–12:00</option>
                      <option value="12:00–15:00">12:00–15:00</option>
                      <option value="15:00–18:00">15:00–18:00</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRescheduleForm(false)}
                      className="px-3 py-1.5 text-xs text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setShowRescheduleConfirm({
                          date: rescheduleDate,
                          window: rescheduleWindow,
                        })
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg"
                    >
                      Review Change
                    </button>
                  </div>
                </div>
              )}

              {showRescheduleConfirm && (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-300 space-y-2 text-xs">
                  <div className="font-semibold text-slate-900">
                    Confirm Reschedule for {verifiedShipment.trackingNumber}
                  </div>
                  <p className="text-slate-700">
                    Update delivery window to{' '}
                    <strong className="font-mono">{showRescheduleConfirm.date}</strong> (
                    {showRescheduleConfirm.window})?
                  </p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRescheduleConfirm(null)}
                      className="px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRescheduleShipment(
                          verifiedShipment.id,
                          showRescheduleConfirm.date,
                          showRescheduleConfirm.window
                        );
                        setShowRescheduleConfirm(null);
                        setShowRescheduleForm(false);
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md"
                    >
                      Confirm & Update
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Timeline & Notifications */}
            <section
              data-guide-target="receiver-timeline-card"
              className={`bg-white border border-slate-200 rounded-xl p-5 space-y-5 ${
                activeHighlight === 'receiver-timeline-card' ? 'guide-highlight-ring' : ''
              }`}
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Tracking Updates
                </h3>
                <ol className="space-y-3 border-l border-slate-200 ml-2 pl-4">
                  {[...verifiedShipment.events].reverse().map((ev, idx) => (
                    <li key={ev.id} className="relative text-xs">
                      <span
                        className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white ${
                          idx === 0 ? 'bg-slate-900' : 'bg-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-slate-900">{ev.status}</span>
                        <span className="font-mono text-slate-400">{ev.timestamp}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5">{ev.description}</div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 mb-2">
                  <Bell className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Delivery Notifications (Simulated)</span>
                </h3>
                {notificationsForParcel.length === 0 ? (
                  <p className="text-xs text-slate-400">No simulated updates logged yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {notificationsForParcel.map((n) => (
                      <li
                        key={n.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span>{n.channel} Notice</span>
                          <span className="font-mono">{n.sentAt}</span>
                        </div>
                        <div className="text-slate-700 mt-0.5">{n.message}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
