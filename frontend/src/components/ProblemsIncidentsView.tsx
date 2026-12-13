import type { NavSection } from '../types/logistics';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  ShieldAlert,
  Truck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { CustomerNotificationDraft, ProblemIncident } from '../types/logistics';
import { UrgencyLabel } from './StatusIndicator';

interface ProblemsIncidentsViewProps {
  onNavigate: (section: NavSection) => void;
  problems: ProblemIncident[];
  onTriggerScenario: (type: 'breakdown' | 'traffic') => void;
  onRunScheduleCheck?: () => void;
  onResolveProblem: (
    problemId: string,
    decision: 'Approved' | 'Rejected',
    editedNotifications?: CustomerNotificationDraft[]
  ) => void;
  onSelectShipment: (shipmentId: string) => void;
  awaitingDemoConfirmation?: boolean;
}

export function ProblemsIncidentsView({
  onNavigate,
  problems,
  onTriggerScenario,
  onRunScheduleCheck,
  onResolveProblem,
  onSelectShipment,
  awaitingDemoConfirmation = false,
}: ProblemsIncidentsViewProps) {
  const firstOpen = problems.find((p) => p.status === 'Open') || problems[0] || null;
  const [expandedId, setExpandedId] = useState<string | null>(firstOpen?.id || null);
  const [draftsByProblem, setDraftsByProblem] = useState<
    Record<string, CustomerNotificationDraft[]>
  >({});
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null);
  const [pendingSimType, setPendingSimType] = useState<'breakdown' | 'traffic' | null>(null);

  useEffect(() => {
    const latestOpen = problems.find((p) => p.status === 'Open');
    if (latestOpen) {
      setExpandedId(latestOpen.id);
    }
  }, [problems]);

  const getNotifications = (problem: ProblemIncident) =>
    draftsByProblem[problem.id] || problem.notifications;

  const updateNotificationText = (problem: ProblemIncident, notifId: string, message: string) => {
    const current = getNotifications(problem);
    setDraftsByProblem((prev) => ({
      ...prev,
      [problem.id]: current.map((n) => (n.id === notifId ? { ...n, message } : n)),
    }));
  };

  const openCount = problems.filter((p) => p.status === 'Open').length;

  return (
    <div className="space-y-6">
      {/* Header + Schedule Risk Check & Simulated Incident Triggers */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-ink-900 tracking-tight">
              Problems & Incidents
            </h1>
            {openCount > 0 && (
              <span className="badge-danger">
                {openCount} Open
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Review delivery risks, compare recovery plans, and approve the next action for affected parcels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRunScheduleCheck && (
            <button
              type="button"
              onClick={() => {
                onRunScheduleCheck();
                setDecisionNotice('Evaluated all active routes against travel + buffer estimates.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-line rounded-lg hover:bg-canvas transition-colors whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              <span>Run Schedule Check</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPendingSimType('breakdown')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap"
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Simulate Breakdown</span>
          </button>
          <button
            type="button"
            onClick={() => setPendingSimType('traffic')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap"
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Simulate Traffic Delay</span>
          </button>
        </div>
      </div>

      <section aria-label="Incident summary" className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-sm font-semibold text-ink-900">{openCount} open {openCount === 1 ? 'problem' : 'problems'}</h2><p className="text-xs text-ink-700 mt-1">{openCount ? 'Open a problem, review the revised route and customer messages, then approve or reject the proposal.' : 'No proposals need a decision. Return to the fleet to monitor deliveries.'}</p></div>
        <button type="button" onClick={() => onNavigate('routes')} className="btn-secondary btn-sm">Back to Fleet & Routes</button>
      </section>

      {/* Confirmation Banner for Manual Test Trigger */}
      {pendingSimType && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-800">
            Confirm triggering a simulated{' '}
            <strong>
              {pendingSimType === 'breakdown'
                ? 'Vehicle Breakdown (+75 min)'
                : 'Arterial Traffic Delay (+45 min)'}
            </strong>{' '}
            incident? This will mark active stops as delayed and generate an AI recovery proposal.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingSimType(null)}
              className="px-3 py-1.5 text-xs text-ink-700 bg-white border border-line rounded-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onTriggerScenario(pendingSimType);
                setPendingSimType(null);
                setDecisionNotice(null);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800"
            >
              Confirm & Log Problem
            </button>
          </div>
        </div>
      )}

      {awaitingDemoConfirmation && (
        <div className="bg-ink-900 text-white rounded-xl px-5 py-3.5 flex items-center gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span>
            <strong>Demo Walkthrough Paused for Manager Confirmation:</strong> Review the AI suggested response below and click <strong>Approve & Dispatch Proposal</strong> (or <strong>Reject Proposal</strong>) to proceed to final verification.
          </span>
        </div>
      )}

      {decisionNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3.5 flex items-center gap-3 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{decisionNotice}</span>
        </div>
      )}

      {problems.length === 0 ? (
        <div className="bg-white border border-line rounded-xl p-10 text-center max-w-xl mx-auto">
          <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink-900 mt-3">
            No problems logged
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            All Sunport Metro routes are currently running within SLA. Use the simulation buttons above or Run Demo from Operations to inspect incident recovery.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {problems.map((problem) => {
            const isExpanded = expandedId === problem.id;
            const notifications = getNotifications(problem);
            const isOpen = problem.status === 'Open';

            return (
              <article
                key={problem.id}
                className={`bg-white rounded-xl border transition-colors ${
                  isOpen ? 'border-amber-300' : 'border-line'
                }`}
              >
                {/* Clickable Summary Header */}
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : problem.id)}
                  aria-expanded={isExpanded}
                  className="w-full text-left p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-canvas/70 rounded-xl transition-colors"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`badge ${
                          problem.status === 'Open'
                            ? 'bg-red-50 text-red-700'
                            : problem.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-slate-100 text-ink-700'
                        }`}
                      >
                        {problem.status}
                      </span>
                      <span className="font-medium text-slate-600">{problem.category}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {problem.createdAt}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500">
                        {problem.rankedParcels.length} shipment(s) affected (+{problem.delayMinutes} min)
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-ink-900">
                      {problem.title}
                    </h2>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      <strong>AI Suggestion:</strong> {problem.aiSuggestedSummary}
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 shrink-0">
                    <span>{isExpanded ? 'Hide Details' : 'Inspect Plan'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                </button>

                {/* Expanded Detail: AI Suggested Response FIRST */}
                {isExpanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                    {/* 1. AI Suggested Response First */}
                    <section
                      aria-label="AI Suggested Response"
                      className={`rounded-xl p-4 border space-y-3 ${
                        isOpen
                          ? 'bg-ink-900 text-white border-slate-900'
                          : 'bg-canvas text-ink-900 border-line'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 max-w-2xl">
                          <div
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              isOpen ? 'text-amber-300' : 'text-amber-700'
                            }`}
                          >
                            <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Suggested Recovery Plan (Estimated Schedule & Rule-Based)</span>
                          </div>
                          <p className="text-sm font-semibold leading-snug">
                            {problem.aiSuggestedSummary}
                          </p>
                          <p
                            className={`text-xs ${
                              isOpen ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            <strong>Proposed route change:</strong> {problem.proposedRouteChange}
                          </p>
                        </div>

                        {isOpen && (
                          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
                            <button
                              type="button"
                              onClick={() => {
                                onResolveProblem(problem.id, 'Rejected');
                                setDecisionNotice(
                                  `Proposal rejected for "${problem.title}". Shipments remain on original route.`
                                );
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Reject Proposal</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onResolveProblem(problem.id, 'Approved', notifications);
                                setDecisionNotice(
                                  `Proposal approved: ${problem.reliefCourierName} assigned recovery stops and ${notifications.length} simulated customer notification(s) recorded.`
                                );
                              }}
                              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 ${
                                awaitingDemoConfirmation ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-900' : ''
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Approve & Dispatch Proposal</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Planner Evaluation Steps */}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
                        {problem.steps.map((step) => (
                          <div
                            key={step.id}
                            className={`p-2.5 rounded-lg text-xs border ${
                              isOpen
                                ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                                : 'bg-white border-line text-ink-700'
                            }`}
                          >
                            <div className="font-semibold flex items-center justify-between gap-1">
                              <span>
                                {step.stepNumber}. {step.title}
                              </span>
                            </div>
                            <p
                              className={`text-[11px] mt-1 leading-relaxed ${
                                isOpen ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              {step.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* 2. Incident Reason & Context */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs bg-canvas border border-line rounded-lg p-3.5">
                      <div>
                        <span className="text-slate-400 block">Incident Reason</span>
                        <span className="font-medium text-ink-900 mt-0.5 block">
                          {problem.reason}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Affected Courier & Delay</span>
                        <span className="font-medium text-ink-900 mt-0.5 block">
                          {problem.affectedCourierName} (+{problem.delayMinutes} min)
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Reported By & Relief Match</span>
                        <span className="font-medium text-ink-900 mt-0.5 inline-flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                          {problem.reportedBy} → {problem.reliefCourierName}
                        </span>
                      </div>
                    </div>

                    {/* 3. Affected Shipments & Revised ETAs */}
                    <div className="border border-line rounded-lg overflow-hidden">
                      <div className="px-4 py-2.5 bg-canvas border-b border-line text-xs font-semibold text-ink-900">
                        Affected Shipments & Proposed Revised ETAs
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-line text-[11px] text-slate-500 bg-white">
                              <th className="py-2 px-3">Rank</th>
                              <th className="py-2 px-3">Shipment</th>
                              <th className="py-2 px-3">Urgency</th>
                              <th className="py-2 px-3">Original ETA</th>
                              <th className="py-2 px-3">Delayed ETA</th>
                              <th className="py-2 px-3">Proposed ETA</th>
                              <th className="py-2 px-3">Proposed Route Change</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {problem.rankedParcels.map((rp, idx) => (
                              <tr key={rp.shipmentId} className="hover:bg-canvas">
                                <td className="py-2.5 px-3 font-mono font-bold">#{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <button
                                    type="button"
                                    onClick={() => onSelectShipment(rp.shipmentId)}
                                    className="font-mono font-semibold text-ink-900 underline decoration-slate-300"
                                  >
                                    {rp.trackingNumber}
                                  </button>
                                  <div className="text-slate-500 text-[11px]">
                                    {rp.recipientName} · {rp.parcelDescription}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <UrgencyLabel urgency={rp.urgency} />
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                                  {rp.originalEta}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-red-700">
                                  {rp.revisedEtaWithOriginalCourier}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-semibold tabular-nums text-emerald-700">
                                  {rp.proposedEtaWithRelief}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-medium text-ink-900">
                                    {rp.recommendedAction}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {rp.targetCourierName} · {rp.slaRisk}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 4. Draft Customer Notifications (Editable while Open) */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-ink-900 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>
                          Customer Notification Drafts ({isOpen ? 'Simulated · Editable before approval' : 'Simulated Log'})
                        </span>
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {notifications.map((notif) => (
                          <div
                            key={notif.id}
                            className="p-3 rounded-lg border border-line bg-canvas space-y-1.5"
                          >
                            <div className="flex justify-between text-[11px]">
                              <span className="font-semibold text-ink-900">
                                {notif.recipientName}
                              </span>
                              <span className="font-mono text-slate-500">
                                {notif.channel} · {notif.trackingNumber}
                              </span>
                            </div>
                            {isOpen ? (
                              <textarea
                                rows={3}
                                value={notif.message}
                                onChange={(e) =>
                                  updateNotificationText(problem, notif.id, e.target.value)
                                }
                                aria-label={`Customer notification draft for ${notif.recipientName}`}
                                className="w-full p-2 text-xs bg-white border border-line rounded-md focus:outline-2 focus:outline-slate-900"
                              />
                            ) : (
                              <p className="text-xs text-ink-700 leading-relaxed">
                                {notif.message}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
