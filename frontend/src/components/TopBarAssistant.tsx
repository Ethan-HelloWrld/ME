import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  evaluateTopBarAssistant,
  getMissingShipmentFields,
} from '../services/assistantEngine';
import {
  AssistantDraftReschedule,
  AssistantDraftShipment,
  AssistantMessage,
  CreateShipmentInput,
  GuideStep,
  LogisticsState,
  Shipment,
  UserRole,
} from '../types/logistics';

interface TopBarAssistantProps {
  role: Extract<UserRole, 'manager' | 'receiver'>;
  state: LogisticsState;
  teamActorName?: string;
  defaultBranchId?: string;
  verifiedShipment?: Shipment | null;
  onStartGuide: (steps: GuideStep[]) => void;
  onCreateShipment?: (input: CreateShipmentInput) => Shipment;
  onRescheduleShipment?: (trackingNumber: string, newDate: string, newWindow: string) => void;
}

/**
 * Shared top-bar AI search/chat interface for Team Member/Manager and Receiver experiences.
 * Conversations are strictly ephemeral in React memory and NEVER persisted to localStorage.
 */
export function TopBarAssistant({
  role,
  state,
  teamActorName,
  defaultBranchId,
  verifiedShipment,
  onStartGuide,
  onCreateShipment,
  onRescheduleShipment,
}: TopBarAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [queryInput, setQueryInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draftShipment, setDraftShipment] = useState<AssistantDraftShipment>({});
  const [draftReschedule, setDraftReschedule] = useState<AssistantDraftReschedule | null>(null);

  const clearTaskContext = () => {
    setMessages([]);
    setDraftShipment({});
    setDraftReschedule(null);
    setQueryInput('');
  };

  const handleClose = () => {
    setIsOpen(false);
    clearTaskContext();
  };

  const submitQuery = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setIsOpen(true);
    const clock = new Date().toTimeString().slice(0, 5);

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: clock,
    };

    const result = evaluateTopBarAssistant({
      prompt: trimmed,
      role,
      state,
      teamActorName,
      defaultBranchId,
      verifiedShipment,
      currentDraft: draftShipment,
    });

    if (result.draftShipment) {
      setDraftShipment(result.draftShipment);
    }
    if (result.draftReschedule) {
      setDraftReschedule(result.draftReschedule);
    }

    const assistantMsg: AssistantMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      content: result.replyText,
      timestamp: clock,
      guideSteps: result.guideSteps,
      draftShipment: result.draftShipment,
      draftReschedule: result.draftReschedule,
      missingFields: result.missingFields,
      readyToConfirm: result.readyToConfirm,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setQueryInput('');

    if (result.guideSteps && result.guideSteps.length > 0) {
      onStartGuide(result.guideSteps);
    }
  };

  const missingFields = getMissingShipmentFields(draftShipment);
  const hasDraftShipment = Object.values(draftShipment).some(
    (v) => v !== undefined && String(v).trim().length > 0
  );

  const selectedDraftBranch =
    state.branches.find((b) => b.id === (draftShipment.branchId || defaultBranchId)) ||
    state.branches[0];

  const handleConfirmShipment = () => {
    if (!onCreateShipment || missingFields.length > 0 || !selectedDraftBranch) return;
    const created = onCreateShipment({
      branchId: selectedDraftBranch.id,
      senderName: draftShipment.senderName || teamActorName || 'Sahara Deliveries Team',
      recipientName: draftShipment.recipientName || '',
      deliveryAddress: draftShipment.deliveryAddress || '',
      parcelDescription: draftShipment.parcelDescription || '',
      weightKg: Number(draftShipment.weightKg) || 1.5,
      deliveryDate: draftShipment.deliveryDate || '2026-11-27',
      deliveryWindow: draftShipment.deliveryWindow || '12:00–15:00',
      deliveryNotes: draftShipment.deliveryNotes,
      urgency: 'Standard',
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `conf-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toTimeString().slice(0, 5),
        content: `Confirmed! Created ${created.trackingNumber} from ${created.branchName} for ${created.recipientName}. Task context cleared.`,
        submittedTrackingNumber: created.trackingNumber,
      },
    ]);
    setDraftShipment({});
  };

  const handleConfirmReschedule = () => {
    if (!onRescheduleShipment || !draftReschedule) return;
    onRescheduleShipment(
      draftReschedule.trackingNumber,
      draftReschedule.deliveryDate,
      draftReschedule.deliveryWindow
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toTimeString().slice(0, 5),
        content: `Confirmed! ${draftReschedule.trackingNumber} has been rescheduled to ${draftReschedule.deliveryDate} (${draftReschedule.deliveryWindow}).`,
      },
    ]);
    setDraftReschedule(null);
  };

  const suggestions =
    role === 'manager'
      ? [
          'Summary of shipments and open schedule risks',
          'List branch activity',
          'Register a box of candles being sent to Sally',
          'Guide me through creating a shipment',
        ]
      : verifiedShipment
        ? [
            'What is my current ETA?',
            'Guide me around my tracking updates',
            'Reschedule my delivery to tomorrow afternoon',
          ]
        : ['How do I track my parcel?', 'What is my delivery status?'];

  return (
    <div className="relative flex-1 max-w-xl">
      {/* Shared Top-Bar Search/Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (queryInput.trim()) {
            submitQuery(queryInput);
          } else {
            setIsOpen((o) => !o);
          }
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={queryInput}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={
              role === 'manager'
                ? 'Search or ask AI: shipments, branches, schedule risks, or "Register a parcel..."'
                : 'Ask AI about your parcel ETA, updates, or reschedule...'
            }
            aria-label="DEE-Go AI search and assistant"
            className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-2 focus:outline-slate-900"
          />
          {isOpen && (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close assistant popover"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>
      </form>

      {/* Ephemeral Popover Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="DEE-Go Assistant Popover"
          className="absolute left-0 right-0 top-full mt-2 z-50 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[75vh]"
        >
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="text-xs">
              <span className="font-semibold text-slate-900">DEE-Go Assistant</span>
              <span className="text-slate-500 ml-1.5">
                · Ephemeral session (not saved)
              </span>
            </div>
            <div className="flex items-center gap-2">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={clearTaskContext}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Clear task</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close assistant"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 overflow-y-auto space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Ask about active shipments, branches, routes, or schedule risks, request guided navigation, or draft a confirmed action. Session history is cleared when closed.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((tip) => (
                    <button
                      key={tip}
                      type="button"
                      onClick={() => submitQuery(tip)}
                      className="text-left px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                    >
                      {tip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-800 border border-slate-200'
                    }`}
                  >
                    {msg.content}

                    {msg.guideSteps && msg.guideSteps.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] text-slate-600 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                        <span>Highlighted relevant controls on screen.</span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {/* Confirmation Card: Prepare Shipment (Team Member/Manager) */}
            {role === 'manager' && hasDraftShipment && (
              <div className="border border-amber-300 bg-amber-50/60 rounded-lg p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    {missingFields.length === 0
                      ? 'Review & Confirm Draft Shipment'
                      : `Draft Shipment (${missingFields.length} missing)`}
                  </span>
                  {missingFields.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        submitQuery(
                          'Deliver to 450 River Rd, 2.5 kg, tomorrow 12:00-15:00, notes: Handle gently'
                        )
                      }
                      className="text-[11px] font-semibold text-amber-800 underline"
                    >
                      Fill sample remaining details
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700">
                  <div>
                    <span className="text-slate-500">Origin branch:</span>{' '}
                    <strong>{selectedDraftBranch?.name || 'Missing'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Parcel:</span>{' '}
                    <strong>{draftShipment.parcelDescription || 'Missing'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Recipient:</span>{' '}
                    <strong>{draftShipment.recipientName || 'Missing'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Delivery:</span>{' '}
                    <strong>{draftShipment.deliveryAddress || 'Missing'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Weight:</span>{' '}
                    <strong>{draftShipment.weightKg ? `${draftShipment.weightKg} kg` : 'Missing'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Window:</span>{' '}
                    <strong>
                      {draftShipment.deliveryDate || '?'} {draftShipment.deliveryWindow || ''}
                    </strong>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDraftShipment({})}
                    className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={missingFields.length > 0}
                    onClick={handleConfirmShipment}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:bg-slate-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Confirm & Register</span>
                  </button>
                </div>
              </div>
            )}

            {/* Confirmation Card: Prepare Reschedule */}
            {draftReschedule && (
              <div className="border border-amber-300 bg-amber-50/60 rounded-lg p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">
                  Review & Confirm Reschedule · {draftReschedule.trackingNumber}
                </div>
                <div className="text-xs text-slate-700">
                  New date: <strong className="font-mono">{draftReschedule.deliveryDate}</strong> ·
                  Window: <strong className="font-mono">{draftReschedule.deliveryWindow}</strong>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftReschedule(null)}
                    className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReschedule}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Confirm Reschedule</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuery(queryInput);
            }}
            className="p-2.5 border-t border-slate-100 bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Continue this task or ask another question..."
              className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-2 focus:outline-slate-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
            >
              <span>Send</span>
              <Send className="w-3 h-3" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function GuideSpotlightBanner({
  steps,
  currentIndex,
  onNext,
  onClose,
}: {
  steps: GuideStep[];
  currentIndex: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const step = steps[currentIndex];
  if (!step) return null;
  const isLast = currentIndex >= steps.length - 1;

  return (
    <div
      role="region"
      aria-label="Interactive Guide Step"
      className="bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md"
    >
      <div className="flex items-start gap-2.5">
        <Compass className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <div className="text-[11px] font-mono text-amber-300">
            Guide Step {currentIndex + 1} of {steps.length} · {step.title}
          </div>
          <div className="text-xs font-medium mt-0.5">{step.instruction}</div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1 text-xs text-slate-300 hover:text-white"
        >
          End Guide
        </button>
        <button
          type="button"
          onClick={isLast ? onClose : onNext}
          className="px-3 py-1 text-xs font-semibold text-slate-900 bg-amber-400 rounded-md hover:bg-amber-300"
        >
          {isLast ? 'Done' : 'Next Step'}
        </button>
      </div>
    </div>
  );
}
