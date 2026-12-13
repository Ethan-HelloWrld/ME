import {
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { NavSection } from '../types/logistics';

export type DemoPhase = 'idle' | 'running' | 'paused_confirm' | 'completed';

export const DEMO_STEPS: { step: number; title: string; detail: string }[] = [
  {
    step: 1,
    title: 'Shipment created from branch',
    detail: 'Registered a priority parcel from Northridge Annex to Sally Morales (450 River Rd) with QR label.',
  },
  {
    step: 2,
    title: 'Checked in at branch / hub',
    detail: 'Parcel scanned into branch staging intake (editable until courier QR pickup).',
  },
  {
    step: 3,
    title: 'Sorted & staged',
    detail: 'Parcel sorted into district staging bay for multi-stop route dispatch.',
  },
  {
    step: 4,
    title: 'Assigned to courier route',
    detail: 'Planned and dispatched onto Mateo Cruz’s Downtown & Harbor route.',
  },
  {
    step: 5,
    title: 'Courier QR custody & photo delivery',
    detail: 'Courier Nadia Chen scans QR custody and confirms a stop with drop-off photo proof.',
  },
  {
    step: 6,
    title: 'Route delay / schedule risk triggered',
    detail: 'Mateo Cruz’s route encounters a breakdown (+75 min) exceeding target delivery windows.',
  },
  {
    step: 7,
    title: 'Problem logged & recovery plan proposed',
    detail: 'Incident ranked by urgency in Problems & Incidents with relief courier and customer drafts.',
  },
  {
    step: 8,
    title: 'Awaiting Manager confirmation',
    detail: 'Demo paused: review the recovery plan and click Approve & Dispatch Proposal (or Reject) to finish.',
  },
  {
    step: 9,
    title: 'Downstream updates complete',
    detail: 'Updated routes, parcel statuses, simulated notifications, and branch/SLA reports.',
  },
];

interface DemoWalkthroughBarProps {
  phase: DemoPhase;
  currentStep: number;
  onAdvanceStepNow: () => void;
  onStopDemo: () => void;
  onResetDemo: () => void;
  onNavigate: (section: NavSection) => void;
}

export function DemoWalkthroughBar({
  phase,
  currentStep,
  onAdvanceStepNow,
  onStopDemo,
  onResetDemo,
  onNavigate,
}: DemoWalkthroughBarProps) {
  if (phase === 'idle') return null;

  const meta = DEMO_STEPS.find((s) => s.step === currentStep) || DEMO_STEPS[0];
  const progressPct = Math.round((currentStep / 9) * 100);

  return (
    <div
      role="region"
      aria-label="Automated Demo Walkthrough"
      className="px-4 sm:px-6 pt-4"
    >
      <div
        className={`rounded-xl border px-4 py-3.5 space-y-2.5 ${
          phase === 'completed'
            ? 'bg-emerald-50 border-emerald-200 text-slate-900'
            : phase === 'paused_confirm'
              ? 'bg-amber-50 border-amber-300 text-slate-900'
              : 'bg-slate-900 border-slate-900 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {phase === 'completed' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
            ) : phase === 'paused_confirm' ? (
              <Pause className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <div className="text-xs">
              <div className="font-semibold">
                Demo Walkthrough · Step {currentStep} of 9: {meta.title}
              </div>
              <div
                className={
                  phase === 'running' ? 'text-slate-300 mt-0.5' : 'text-slate-600 mt-0.5'
                }
              >
                {meta.detail}
              </div>
            </div>
          </div>

          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            {phase === 'running' && (
              <>
                <button
                  type="button"
                  onClick={onAdvanceStepNow}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-amber-300 rounded-md hover:bg-amber-200"
                >
                  <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next Step Now</span>
                </button>
                <button
                  type="button"
                  onClick={onStopDemo}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 rounded-md hover:bg-slate-700"
                >
                  Stop
                </button>
              </>
            )}

            {phase === 'paused_confirm' && (
              <button
                type="button"
                onClick={() => onNavigate('problems')}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800"
              >
                Go to Confirmation
              </button>
            )}

            {phase === 'completed' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('operations')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  View Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('routes')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  View Updated Routes
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onResetDemo}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
                phase === 'running'
                  ? 'text-slate-200 bg-slate-800 hover:bg-slate-700'
                  : 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </button>
          </div>
        </div>

        {/* 9-step visual progress bar */}
        <div
          className={`w-full h-1.5 rounded-xs overflow-hidden ${
            phase === 'running' ? 'bg-slate-700' : 'bg-slate-200'
          }`}
        >
          <div
            className={`h-full transition-all duration-300 ${
              phase === 'completed'
                ? 'bg-emerald-600'
                : phase === 'paused_confirm'
                  ? 'bg-amber-600'
                  : 'bg-amber-400'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
