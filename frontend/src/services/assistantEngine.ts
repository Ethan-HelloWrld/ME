import {
  AssistantDraftReschedule,
  AssistantDraftShipment,
  GuideStep,
  LogisticsState,
  Shipment,
  UserRole,
} from '../types/logistics';

export interface AssistantResponse {
  replyText: string;
  guideSteps?: GuideStep[];
  draftShipment?: AssistantDraftShipment;
  draftReschedule?: AssistantDraftReschedule;
  missingFields?: string[];
  readyToConfirm?: boolean;
}

const REQUIRED_SHIPMENT_FIELDS: { key: keyof AssistantDraftShipment; label: string }[] = [
  { key: 'branchId', label: 'Origin branch' },
  { key: 'recipientName', label: 'Recipient name' },
  { key: 'deliveryAddress', label: 'Delivery address' },
  { key: 'parcelDescription', label: 'Parcel description' },
  { key: 'weightKg', label: 'Weight (kg)' },
  { key: 'deliveryDate', label: 'Delivery date' },
  { key: 'deliveryWindow', label: 'Delivery window' },
];

export function getMissingShipmentFields(draft: AssistantDraftShipment): string[] {
  return REQUIRED_SHIPMENT_FIELDS.filter(({ key }) => {
    const val = draft[key];
    if (key === 'weightKg') return !val || Number(val) <= 0;
    return !val || String(val).trim().length === 0;
  }).map((f) => f.label);
}

export function extractShipmentSlots(
  text: string,
  existing: AssistantDraftShipment,
  state: LogisticsState
): AssistantDraftShipment {
  const next: AssistantDraftShipment = { ...existing };
  const clean = text.trim();

  // Match branch if named in prompt
  const matchedBranch = state.branches.find(
    (b) =>
      clean.toLowerCase().includes(b.name.toLowerCase()) ||
      clean.toLowerCase().includes(b.code.toLowerCase())
  );
  if (matchedBranch) {
    next.branchId = matchedBranch.id;
    next.pickupAddress = matchedBranch.address;
  }

  const itemMatch = clean.match(
    /(?:register|ship|send|deliver|create|prepare)\s+(?:a\s+|an\s+)?(.+?)\s+(?:being\s+sent\s+to|addressed\s+to|for|to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|[a-z]+)/i
  );
  if (itemMatch) {
    const desc = itemMatch[1].trim();
    const rec = itemMatch[2].trim();
    if (desc && !next.parcelDescription) {
      next.parcelDescription = desc.charAt(0).toUpperCase() + desc.slice(1);
    }
    if (rec && !rec.match(/^\d/) && !next.recipientName) {
      next.recipientName = rec.charAt(0).toUpperCase() + rec.slice(1);
    }
  }

  const recipientExplicit = clean.match(/recipient(?:\s+is|\s*:)\s*([^,;\n]+)/i);
  if (recipientExplicit) next.recipientName = recipientExplicit[1].trim();

  const deliveryExplicit = clean.match(/delivery(?:\s+address)?(?:\s+is|\s*:)\s*([^,;\n]+)/i);
  if (deliveryExplicit) {
    next.deliveryAddress = deliveryExplicit[1].trim();
  } else {
    const streetToMatch = clean.match(
      /\bto\s+(\d{1,5}\s+[A-Za-z0-9.\s]+?(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Way|Ln|Lane|Ct|Dr|Drive|Pkwy|Terrace))\b/i
    );
    if (streetToMatch) next.deliveryAddress = streetToMatch[1].trim();
  }

  const weightMatch = clean.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilos?|kilograms?)\b/i);
  if (weightMatch) next.weightKg = Number(weightMatch[1]);

  const isoDateMatch = clean.match(/\b(202\d-\d{2}-\d{2})\b/);
  if (isoDateMatch) {
    next.deliveryDate = isoDateMatch[1];
  } else if (/\btomorrow\b/i.test(clean)) {
    next.deliveryDate = '2026-11-27';
  } else if (/\btoday\b/i.test(clean)) {
    next.deliveryDate = '2026-11-26';
  }

  const windowMatch = clean.match(/(\d{1,2}:\d{2})\s*[-–to]+\s*(\d{1,2}:\d{2})/i);
  if (windowMatch) {
    next.deliveryWindow = `${windowMatch[1].padStart(5, '0')}–${windowMatch[2].padStart(5, '0')}`;
  } else if (/\bmorning\b/i.test(clean)) {
    next.deliveryWindow = '09:00–12:00';
  } else if (/\bafternoon\b/i.test(clean)) {
    next.deliveryWindow = '12:00–15:00';
  } else if (/\bevening\b/i.test(clean)) {
    next.deliveryWindow = '15:00–18:00';
  }

  const notesMatch = clean.match(/notes?(?:\s+are|\s*:)\s*([^;\n]+)/i);
  if (notesMatch) next.deliveryNotes = notesMatch[1].trim();

  return next;
}

export interface EvaluateAssistantParams {
  prompt: string;
  role: Extract<UserRole, 'manager' | 'receiver'>;
  state: LogisticsState;
  teamActorName?: string;
  defaultBranchId?: string;
  verifiedShipment?: Shipment | null;
  currentDraft: AssistantDraftShipment;
}

export function evaluateTopBarAssistant({
  prompt,
  role,
  state,
  teamActorName,
  defaultBranchId,
  verifiedShipment,
  currentDraft,
}: EvaluateAssistantParams): AssistantResponse {
  const lower = prompt.toLowerCase().trim();

  // 1. RECEIVER ROLE SCOPED LOGIC (strictly limited to verified shipment)
  if (role === 'receiver') {
    if (!verifiedShipment) {
      return {
        replyText:
          'You have not verified a tracking code yet. Enter your tracking code (for example SD-2026-1041 or SD-2026-1039) and complete the simulated email verification check.',
        guideSteps: [
          {
            title: 'Enter Tracking Number',
            instruction: 'Type or choose a tracking number in the lookup box.',
            highlightId: 'receiver-tracking-input',
          },
          {
            title: 'Complete Simulated Email Check',
            instruction: 'Enter your email and confirm the simulated code shown on screen.',
            highlightId: 'receiver-verify-section',
          },
        ],
      };
    }

    const otherTracking = prompt.match(/SD-2026-\d+/i);
    if (
      otherTracking &&
      otherTracking[0].toUpperCase() !== verifiedShipment.trackingNumber.toUpperCase()
    ) {
      return {
        replyText: `For privacy, the Receiver portal only displays details for your verified shipment (${verifiedShipment.trackingNumber}). Verify ${otherTracking[0].toUpperCase()} first to view that parcel.`,
      };
    }

    if (
      lower.includes('how') ||
      lower.includes('guide') ||
      lower.includes('where') ||
      lower.includes('help')
    ) {
      return {
        replyText: `Here is how to check updates or reschedule ${verifiedShipment.trackingNumber}. I highlighted the key panels below.`,
        guideSteps: [
          {
            title: 'Check Status & Estimated Timing',
            instruction: 'Review the top card for status, delivery window, and QR reference.',
            highlightId: 'receiver-status-card',
          },
          {
            title: 'Inspect Timeline & Proof Photo',
            instruction: 'Scroll to the tracking events, drop-off photo proof (once delivered), and simulated notices.',
            highlightId: 'receiver-timeline-card',
          },
        ],
      };
    }

    if (lower.includes('reschedule') || lower.includes('change window') || lower.includes('move delivery')) {
      const dateMatch = prompt.match(/\b(202\d-\d{2}-\d{2})\b/);
      const targetDate = dateMatch
        ? dateMatch[1]
        : /\btomorrow\b/i.test(lower)
          ? '2026-11-27'
          : verifiedShipment.deliveryDate;
      const targetWindow = /\bmorning\b/i.test(lower)
        ? '09:00–12:00'
        : /\bevening\b/i.test(lower)
          ? '15:00–18:00'
          : '12:00–15:00';

      return {
        replyText: `I prepared a reschedule request for ${verifiedShipment.trackingNumber}. Review and confirm the proposed date and window below before saving.`,
        draftReschedule: {
          trackingNumber: verifiedShipment.trackingNumber,
          deliveryDate: targetDate,
          deliveryWindow: targetWindow,
        },
        readyToConfirm: true,
      };
    }

    if (
      lower.includes('status') ||
      lower.includes('eta') ||
      lower.includes('when') ||
      lower.includes('where') ||
      lower.includes('delay') ||
      lower.includes('update') ||
      lower.includes('photo') ||
      lower.includes('parcel') ||
      lower.includes('shipment')
    ) {
      const latestEvent = verifiedShipment.events[verifiedShipment.events.length - 1];
      const photoNote = verifiedShipment.proofPhotoUrl
        ? ' A drop-off proof photo is available on your tracking timeline.'
        : '';
      return {
        replyText: `${verifiedShipment.trackingNumber} (${verifiedShipment.parcelDescription}) is "${verifiedShipment.status}". Current ETA: ${verifiedShipment.eta} within your ${verifiedShipment.deliveryWindow} window.${photoNote}${
          latestEvent ? ` Latest update (${latestEvent.timestamp}): ${latestEvent.description}.` : ''
        }`,
      };
    }

    return {
      replyText:
        `I can answer questions about your verified parcel (${verifiedShipment.trackingNumber}), guide you around this page, or prepare a reschedule request. Try: "What is my ETA?" or "Reschedule my delivery to tomorrow afternoon".`,
    };
  }

  // 2. TEAM MEMBER / OPERATIONS MANAGER LOGIC
  if (lower.startsWith('guide') || lower.includes('how do i') || lower.includes('how to')) {
    if (lower.includes('branch')) {
      return {
        replyText:
          'To manage business pickup branches, open Branches from the sidebar to add or update saved branch addresses and default buffer minutes.',
        guideSteps: [
          {
            title: 'Open Branches View',
            instruction: 'Use the Branches section in the left sidebar to review or edit saved pickup locations.',
            highlightId: 'nav-branches',
          },
        ],
      };
    }
    if (lower.includes('route') || lower.includes('assign')) {
      return {
        replyText:
          'Open Routes & Dispatch to select sorted/branch parcels traveling together, compare stop order options, and assign them to a courier.',
        guideSteps: [
          {
            title: 'Open Routes & Dispatch',
            instruction: 'Select ready parcels, review point-to-point estimates, and confirm assignment to a courier.',
            highlightId: 'nav-routes',
          },
        ],
      };
    }
    return {
      replyText:
        'Click "New Shipment" in the top bar or Shipments view, pick a saved branch as origin, enter or pick the destination on the map, review estimated travel + buffer, and confirm to generate a QR label.',
      guideSteps: [
        {
          title: 'Create Shipment from Branch',
          instruction: 'Click "New Shipment" to select an origin branch, destination address, and delivery window.',
          highlightId: 'btn-new-shipment',
        },
      ],
    };
  }

  // Reschedule preparation for manager
  if (lower.includes('reschedule')) {
    const explicitId = prompt.match(/SD-2026-\d+/i)?.[0].toUpperCase();
    const candidate =
      (explicitId && state.shipments.find((s) => s.trackingNumber === explicitId)) ||
      state.shipments.find((s) => s.status === 'Failed' || s.status === 'Delayed') ||
      state.shipments[0];

    if (!candidate) {
      return { replyText: 'No shipments available to reschedule.' };
    }

    const targetDate = /\btomorrow\b/i.test(lower) ? '2026-11-27' : candidate.deliveryDate;
    const targetWindow = /\bmorning\b/i.test(lower)
      ? '09:00–12:00'
      : /\bevening\b/i.test(lower)
        ? '15:00–18:00'
        : '12:00–15:00';

    return {
      replyText: `I prepared a reschedule request for ${candidate.trackingNumber} (${candidate.recipientName}). Review and confirm below before updating.`,
      draftReschedule: {
        trackingNumber: candidate.trackingNumber,
        deliveryDate: targetDate,
        deliveryWindow: targetWindow,
      },
      readyToConfirm: true,
    };
  }

  // Questions about specific shipment, branches, problems, or reports
  const isDraftingOrContinuing =
    Object.keys(currentDraft).length > 0 ||
    /\b(register|create|prepare|send|ship)\b/i.test(lower);

  if (
    !isDraftingOrContinuing &&
    (lower.includes('status') ||
      lower.includes('branch') ||
      lower.includes('problem') ||
      lower.includes('risk') ||
      lower.includes('delay') ||
      lower.includes('report') ||
      lower.includes('how many') ||
      lower.includes('summary') ||
      lower.includes('route') ||
      /SD-2026-\d+/i.test(prompt))
  ) {
    const idMatch = prompt.match(/SD-2026-\d+/i);
    if (idMatch) {
      const code = idMatch[0].toUpperCase();
      const found = state.shipments.find((s) => s.trackingNumber === code);
      if (!found) {
        return { replyText: `No shipment found with tracking code ${code}.` };
      }
      const lockState = found.custodyLocked
        ? 'Custody locked (scanned by courier)'
        : 'Editable (awaiting courier QR custody scan)';
      return {
        replyText: `${found.trackingNumber} (${found.parcelDescription}) from ${found.branchName} to ${found.recipientName} (${found.deliveryAddress}) is "${found.status}". ETA: ${found.eta}. ${lockState}.`,
      };
    }

    if (lower.includes('branch')) {
      const branchSummary = state.branches
        .map((b) => {
          const count = state.shipments.filter((s) => s.branchId === b.id).length;
          return `${b.name} (${b.code}, ${b.address}, buffer ${b.defaultBufferMinutes}m): ${count} parcel(s)`;
        })
        .join('\n• ');
      return {
        replyText: `Active Sahara Deliveries branches:\n• ${branchSummary}`,
      };
    }

    if (lower.includes('problem') || lower.includes('risk') || lower.includes('delay')) {
      const open = state.problems.filter((p) => p.status === 'Open');
      if (open.length === 0) {
        return {
          replyText:
            'There are currently 0 open schedule risks or incidents. All active routes are within delivery windows.',
        };
      }
      return {
        replyText: `${open.length} open incident(s) require review:\n• ${open
          .map((p) => `${p.title} — ${p.aiSuggestedSummary}`)
          .join('\n• ')}`,
      };
    }

    const deliveredCount = state.shipments.filter((s) => s.status === 'Delivered').length;
    const delayedCount = state.shipments.filter(
      (s) => s.status === 'Delayed' || s.status === 'Failed'
    ).length;
    const lockedCount = state.shipments.filter((s) => s.custodyLocked).length;
    return {
      replyText: `Sahara Deliveries overview (${state.simulatedClock}): ${state.shipments.length} total shipments across ${state.branches.length} branches — ${deliveredCount} delivered, ${delayedCount} delayed/failed, ${lockedCount} custody-locked by couriers, and ${state.problems.filter((p) => p.status === 'Open').length} open problem(s).`,
    };
  }

  // Drafting a new shipment from a saved branch
  const fallbackBranch =
    state.branches.find((b) => b.id === (currentDraft.branchId || defaultBranchId)) ||
    state.branches[0];
  const seededDraft: AssistantDraftShipment = {
    branchId: fallbackBranch?.id,
    pickupAddress: fallbackBranch?.address,
    senderName: currentDraft.senderName || teamActorName || 'Sahara Deliveries Team',
    ...currentDraft,
  };
  const updatedDraft = extractShipmentSlots(prompt, seededDraft, state);
  const missing = getMissingShipmentFields(updatedDraft);

  const hasAnySignal =
    Object.values(updatedDraft).some((v) => v !== undefined && String(v).trim().length > 0) &&
    (isDraftingOrContinuing || Object.keys(currentDraft).length > 0);

  if (!hasAnySignal) {
    return {
      replyText:
        'Try asking about current operations, branches, or schedule risks, or ask me to prepare a shipment:\n• "Summary of shipments and open schedule risks"\n• "List branch activity"\n• "Register a box of candles being sent to Sally"',
    };
  }

  if (missing.length > 0) {
    const chosenBranch = state.branches.find((b) => b.id === updatedDraft.branchId);
    const knownParts: string[] = [];
    if (chosenBranch) knownParts.push(`Branch: ${chosenBranch.name}`);
    if (updatedDraft.parcelDescription) knownParts.push(`Parcel: ${updatedDraft.parcelDescription}`);
    if (updatedDraft.recipientName) knownParts.push(`Recipient: ${updatedDraft.recipientName}`);
    if (updatedDraft.deliveryAddress) knownParts.push(`Delivery: ${updatedDraft.deliveryAddress}`);
    if (updatedDraft.weightKg) knownParts.push(`Weight: ${updatedDraft.weightKg} kg`);
    if (updatedDraft.deliveryDate) knownParts.push(`Date: ${updatedDraft.deliveryDate}`);
    if (updatedDraft.deliveryWindow) knownParts.push(`Window: ${updatedDraft.deliveryWindow}`);

    return {
      replyText: `${knownParts.length ? `Captured so far: ${knownParts.join(' · ')}.\n\n` : ''}Please provide the remaining details so you can review and confirm:\n• ${missing.join('\n• ')}`,
      draftShipment: updatedDraft,
      missingFields: missing,
      readyToConfirm: false,
    };
  }

  return {
    replyText:
      'Your shipment draft is ready. Review every detail below (including origin branch) and click "Confirm & Register" to create the shipment and QR label.',
    draftShipment: updatedDraft,
    missingFields: [],
    readyToConfirm: true,
  };
}
