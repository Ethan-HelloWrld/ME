import { createSeedState } from '../data/seedData';
import {
  AgentStep,
  Branch,
  Coordinates,
  CourierScheduleSummary,
  CreateShipmentInput,
  CustomerNotificationDraft,
  LogisticsState,
  NotificationRecord,
  ParcelStatus,
  ProblemIncident,
  RankedAffectedParcel,
  RouteStop,
  Shipment,
  UpdateShipmentInput,
} from '../types/logistics';
import {
  addMinutesToClockString,
  clockToMinutes,
  estimateCoordinatesForAddress,
  estimatePointToPoint,
  getMapConfigStatus,
  gridToLatLng,
  inferDistrictFromCoordinates,
} from './mapProvider';

const STORAGE_KEY = 'deego_sahara_state_v3';

export function addMinutesToClock(clock: string, minutesToAdd: number): string {
  return addMinutesToClockString(clock, minutesToAdd);
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function extractTrackingFromQrOrCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { trackingNumber?: string };
      if (parsed.trackingNumber) return parsed.trackingNumber.trim().toUpperCase();
    } catch {
      // Fallback to raw text
    }
  }
  const match = trimmed.match(/SD-2026-\d+/i);
  return (match ? match[0] : trimmed).toUpperCase();
}

function buildQrPayload(trackingNumber: string, branchId: string, deliveryAddress: string): string {
  return JSON.stringify({
    platform: 'DEE-Go',
    carrier: 'Sahara Deliveries',
    trackingNumber,
    branchId,
    deliveryAddress,
  });
}

/**
 * Computes factual schedule status for a courier's remaining stops using
 * simulated clock + point-to-point travel + configurable buffer.
 */
export function getCourierScheduleSummary(
  state: LogisticsState,
  courierId: string
): CourierScheduleSummary {
  const courier = state.couriers.find((c) => c.id === courierId);
  const route = state.routes.find((r) => r.id === courier?.routeId);
  if (!courier || !route) {
    return {
      onTimeCount: 0,
      atRiskCount: 0,
      headline: 'No active stops scheduled.',
    };
  }

  const remaining = route.stops.filter((st) => st.status !== 'Completed');
  if (remaining.length === 0) {
    return {
      onTimeCount: 0,
      atRiskCount: 0,
      headline: 'All route stops completed for this shift.',
    };
  }

  let cursor = courier.position;
  let elapsed = 0;
  let onTimeCount = 0;
  let atRiskCount = 0;
  let nextAtRiskTracking: string | undefined;
  let nextAtRiskEta: string | undefined;

  for (const stop of remaining) {
    const firstShip = state.shipments.find((s) => stop.shipmentIds.includes(s.id));
    const est = estimatePointToPoint(
      cursor,
      stop.coordinates,
      firstShip?.bufferMinutes ?? getMapConfigStatus().defaultBufferMinutes
    );
    elapsed += est.travelMinutes + Math.round(est.bufferMinutes / Math.max(1, remaining.length));
    const projectedClock = addMinutesToClockString(state.simulatedClock, elapsed);
    const effectiveClock =
      stop.revisedEta && clockToMinutes(stop.revisedEta) > clockToMinutes(projectedClock)
        ? stop.revisedEta
        : projectedClock;
    elapsed += 4; // Stop handoff time
    cursor = stop.coordinates;

    const deadline = firstShip?.slaDeadline || '18:00';
    const isAtRisk =
      stop.status === 'Delayed' || clockToMinutes(effectiveClock) > clockToMinutes(deadline);

    if (isAtRisk) {
      atRiskCount += 1;
      if (!nextAtRiskTracking) {
        nextAtRiskTracking = firstShip?.trackingNumber || `Stop #${stop.sequence}`;
        nextAtRiskEta = effectiveClock;
      }
    } else {
      onTimeCount += 1;
    }
  }

  if (atRiskCount === 0) {
    return {
      onTimeCount,
      atRiskCount: 0,
      headline:
        onTimeCount === 1
          ? 'Estimated on time for your next delivery.'
          : `Estimated on time for the next ${onTimeCount} deliveries.`,
    };
  }

  return {
    onTimeCount,
    atRiskCount,
    nextAtRiskTracking,
    nextAtRiskEta,
    headline: `${nextAtRiskTracking} is at risk of arriving after its window (projected ${nextAtRiskEta}).`,
  };
}

/**
 * Evaluates active routes against simulated clock + point-to-point travel + buffer.
 * Automatically updates stop schedule flags and creates an Open Schedule Risk record
 * if a stop is projected past its window without an existing Open incident covering it.
 */
export function evaluateScheduleRisks(state: LogisticsState): LogisticsState {
  const defaultBuffer = getMapConfigStatus().defaultBufferMinutes;
  const newlyDetectedStops: {
    courierId: string;
    courierName: string;
    routeName: string;
    shipment: Shipment;
    projectedEta: string;
    minutesLate: number;
  }[] = [];

  const nextRoutes = state.routes.map((route) => {
    const courier = state.couriers.find((c) => c.id === route.courierId);
    if (!courier) return route;

    let cursor = courier.position;
    let elapsed = 0;

    const updatedStops: RouteStop[] = route.stops.map((stop) => {
      if (stop.status === 'Completed') {
        return { ...stop, scheduleStatus: 'On time' as const };
      }

      const primaryShipment = state.shipments.find((s) => stop.shipmentIds.includes(s.id));
      const buf = primaryShipment?.bufferMinutes ?? defaultBuffer;
      const est = estimatePointToPoint(cursor, stop.coordinates, buf);
      elapsed += est.travelMinutes + Math.round(buf / Math.max(1, route.stops.length));
      const projected = addMinutesToClockString(state.simulatedClock, elapsed);
      const effectiveEta =
        stop.revisedEta && clockToMinutes(stop.revisedEta) > clockToMinutes(projected)
          ? stop.revisedEta
          : projected;
      elapsed += 4;
      cursor = stop.coordinates;

      if (!primaryShipment) {
        return {
          ...stop,
          travelMinutesFromPrev: est.travelMinutes,
          distanceKmFromPrev: est.distanceKm,
          scheduleStatus: 'On time' as const,
        };
      }

      const lateMins =
        clockToMinutes(effectiveEta) - clockToMinutes(primaryShipment.slaDeadline);
      const atRisk = lateMins > 0 || stop.status === 'Delayed';

      if (lateMins > 0) {
        const alreadyCovered = state.problems.some(
          (p) =>
            p.status === 'Open' &&
            p.rankedParcels.some((rp) => rp.shipmentId === primaryShipment.id)
        );
        if (!alreadyCovered) {
          newlyDetectedStops.push({
            courierId: courier.id,
            courierName: courier.name,
            routeName: route.name,
            shipment: primaryShipment,
            projectedEta: effectiveEta,
            minutesLate: lateMins,
          });
        }
      }

      return {
        ...stop,
        travelMinutesFromPrev: est.travelMinutes,
        distanceKmFromPrev: est.distanceKm,
        scheduleStatus: atRisk ? ('At risk' as const) : ('On time' as const),
      };
    });

    return { ...route, stops: updatedStops };
  });

  if (newlyDetectedStops.length === 0) {
    return { ...state, routes: nextRoutes };
  }

  // Group newly detected schedule risks by courier
  const first = newlyDetectedStops[0];
  const sameCourierRisks = newlyDetectedStops.filter((r) => r.courierId === first.courierId);
  const reliefCourier =
    state.couriers.find((c) => c.id === 'c-3' && c.id !== first.courierId) ||
    state.couriers.find((c) => c.id !== first.courierId) ||
    state.couriers[0];

  const rankedParcels: RankedAffectedParcel[] = sameCourierRisks.map((item, idx) => {
    const reliefEta = addMinutesToClockString(state.simulatedClock, 16 + idx * 12);
    const canAvoid = clockToMinutes(reliefEta) <= clockToMinutes(item.shipment.slaDeadline);
    return {
      shipmentId: item.shipment.id,
      trackingNumber: item.shipment.trackingNumber,
      recipientName: item.shipment.recipientName,
      parcelDescription: item.shipment.parcelDescription,
      urgency: item.shipment.urgency,
      urgencyScore: item.shipment.urgency === 'Critical' ? 96 : item.shipment.urgency === 'High' ? 78 : 55,
      slaDeadline: item.shipment.slaDeadline,
      originalEta: item.shipment.plannedEta,
      revisedEtaWithOriginalCourier: item.projectedEta,
      proposedEtaWithRelief: reliefEta,
      slaRisk: canAvoid ? 'Breach avoided' : 'At risk',
      recommendedAction: 'Reassign to relief courier',
      targetCourierId: reliefCourier.id,
      targetCourierName: reliefCourier.name,
    };
  });

  const notifications: CustomerNotificationDraft[] = rankedParcels.map((rp) => ({
    id: makeId('notif'),
    shipmentId: rp.shipmentId,
    trackingNumber: rp.trackingNumber,
    recipientName: rp.recipientName,
    channel: rp.urgency === 'Critical' ? 'SMS' : 'Email',
    message: `Sahara Deliveries (Simulated): Your delivery ${rp.trackingNumber} is projected to run behind window. Reassigning to ${rp.targetCourierName} targets ${rp.proposedEtaWithRelief}.`,
  }));

  const maxLate = Math.max(...sameCourierRisks.map((r) => r.minutesLate));
  const autoProblem: ProblemIncident = {
    id: makeId('prob'),
    scenarioType: 'schedule_risk',
    category: 'Schedule Risk (Auto-Detected)',
    title: `Auto-Detected Schedule Risk · ${first.routeName} (${sameCourierRisks.length} parcel${sameCourierRisks.length > 1 ? 's' : ''})`,
    reason: `Estimated travel + stop service + buffer projects arrival +${maxLate} min past delivery window for ${sameCourierRisks.map((r) => r.shipment.trackingNumber).join(', ')}.`,
    reportedBy: 'Automated Route Estimate & Buffer Check',
    aiSuggestedSummary: `Transfer ${rankedParcels.length} at-risk parcel(s) to standby courier ${reliefCourier.name} or confirm revised customer ETA notice.`,
    proposedRouteChange: `Move ${rankedParcels.map((p) => p.trackingNumber).join(', ')} from ${first.courierName} to ${reliefCourier.name} to recover committed delivery windows.`,
    affectedCourierId: first.courierId,
    affectedCourierName: first.courierName,
    reliefCourierId: reliefCourier.id,
    reliefCourierName: reliefCourier.name,
    delayMinutes: maxLate,
    createdAt: state.simulatedClock,
    status: 'Open',
    steps: [
      {
        id: makeId('st'),
        stepNumber: 1,
        title: 'Detect window overrun from estimates',
        detail: `Compared current clock (${state.simulatedClock}) + travel & buffer against delivery windows.`,
        durationLabel: 'Auto-check',
      },
      {
        id: makeId('st'),
        stepNumber: 2,
        title: 'Match standby courier relief',
        detail: `${reliefCourier.name} can reach stop(s) ahead of ${first.courierName}'s delayed sequence.`,
        durationLabel: 'Route match',
      },
    ],
    rankedParcels,
    notifications,
  };

  return {
    ...state,
    routes: nextRoutes,
    problems: [autoProblem, ...state.problems],
    activityFeed: [
      {
        id: makeId('act'),
        timestamp: state.simulatedClock,
        category: 'delay',
        title: `Schedule risk detected · ${sameCourierRisks[0].shipment.trackingNumber}`,
        detail: `Estimated arrival (${sameCourierRisks[0].projectedEta}) exceeds window (${sameCourierRisks[0].shipment.slaDeadline}). Flagged for manager review.`,
        shipmentId: sameCourierRisks[0].shipment.id,
      },
      ...state.activityFeed,
    ],
  };
}

/**
 * LogisticsService abstracts all client-side state and persistence.
 * Intended Spring Cloud Gateway REST mapping (Vultr deployment):
 *   GET/POST/PUT /api/v1/branches
 *   GET/POST/PATCH /api/v1/shipments
 *   POST /api/v1/shipments/{tracking}/custody-scan
 *   POST /api/v1/routes/assign
 *   POST /api/v1/deliveries/{shipmentId}/proof
 *   GET/POST /api/v1/problems/{id}/resolve
 */
export const logisticsApi = {
  loadState(): LogisticsState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw) as LogisticsState;
      // Ensure backwards hydration if branches missing
      if (!parsed.branches || parsed.branches.length === 0) {
        const seed = createSeedState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      return parsed;
    } catch {
      return createSeedState();
    }
  },

  saveState(state: LogisticsState): LogisticsState {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
    return state;
  },

  resetDemoData(): LogisticsState {
    const fresh = createSeedState();
    return this.saveState(fresh);
  },

  saveBranch(
    state: LogisticsState,
    input: {
      name: string;
      code: string;
      address: string;
      district?: string;
      defaultBufferMinutes: number;
      coordinates?: Coordinates;
      isActive?: boolean;
    },
    existingBranchId?: string
  ): { state: LogisticsState; branch: Branch } {
    const clock = addMinutesToClock(state.simulatedClock, 1);
    const coords =
      input.coordinates || estimateCoordinatesForAddress(input.address);
    const district = input.district?.trim() || inferDistrictFromCoordinates(coords);

    if (existingBranchId) {
      let updatedBranch: Branch | null = null;
      const nextBranches = state.branches.map((b) => {
        if (b.id !== existingBranchId) return b;
        updatedBranch = {
          ...b,
          name: input.name.trim(),
          code: input.code.trim().toUpperCase(),
          address: input.address.trim(),
          district,
          coordinates: coords,
          latLng: gridToLatLng(coords),
          defaultBufferMinutes: Math.max(0, Number(input.defaultBufferMinutes) || 12),
          isActive: input.isActive ?? b.isActive,
        };
        return updatedBranch;
      });
      if (!updatedBranch) {
        return { state, branch: state.branches[0] };
      }
      const nextState = this.saveState({
        ...state,
        simulatedClock: clock,
        branches: nextBranches,
        activityFeed: [
          {
            id: makeId('act'),
            timestamp: clock,
            category: 'warehouse',
            title: `Updated branch · ${(updatedBranch as Branch).name}`,
            detail: `Saved pickup address: ${(updatedBranch as Branch).address} (buffer ${(updatedBranch as Branch).defaultBufferMinutes} min).`,
          },
          ...state.activityFeed,
        ],
      });
      return { state: nextState, branch: updatedBranch };
    }

    const createdBranch: Branch = {
      id: makeId('br'),
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      address: input.address.trim(),
      district,
      coordinates: coords,
      latLng: gridToLatLng(coords),
      defaultBufferMinutes: Math.max(0, Number(input.defaultBufferMinutes) || 12),
      isActive: input.isActive ?? true,
    };

    const nextState = this.saveState({
      ...state,
      simulatedClock: clock,
      branches: [...state.branches, createdBranch],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'warehouse',
          title: `Added branch · ${createdBranch.name}`,
          detail: `Pickup address saved at ${createdBranch.address} (${createdBranch.code}).`,
        },
        ...state.activityFeed,
      ],
    });
    return { state: nextState, branch: createdBranch };
  },

  createShipment(
    state: LogisticsState,
    input: CreateShipmentInput
  ): { state: LogisticsState; createdShipment: Shipment } {
    const existingNums = state.shipments
      .map((s) => Number(s.trackingNumber.split('-')[2] || 1000))
      .filter((n) => !Number.isNaN(n));
    const nextNum = (existingNums.length ? Math.max(...existingNums) : 1051) + 1;
    const trackingNumber = `SD-2026-${nextNum}`;
    const clock = addMinutesToClock(state.simulatedClock, 2);

    const branch =
      state.branches.find((b) => b.id === input.branchId) || state.branches[0];
    const destCoords =
      input.coordinates || estimateCoordinatesForAddress(input.deliveryAddress);
    const bufferMinutes =
      typeof input.bufferMinutes === 'number' && input.bufferMinutes >= 0
        ? input.bufferMinutes
        : branch.defaultBufferMinutes;
    const est = estimatePointToPoint(branch.coordinates, destCoords, bufferMinutes);

    const windowEnd =
      input.deliveryWindow.split('–')[1] || input.deliveryWindow.split('-')[1] || '17:00';
    const windowStart =
      input.deliveryWindow.split('–')[0] || input.deliveryWindow.split('-')[0] || '10:00';
    const plannedEta = addMinutesToClock(windowStart.trim(), Math.min(45, est.totalMinutes));

    const newShipment: Shipment = {
      id: trackingNumber,
      trackingNumber,
      branchId: branch.id,
      branchName: branch.name,
      senderName: input.senderName.trim() || 'Sahara Deliveries Team',
      senderEmail: input.senderEmail?.trim(),
      recipientName: input.recipientName.trim(),
      recipientEmail: input.recipientEmail?.trim(),
      pickupAddress: branch.address,
      deliveryAddress: input.deliveryAddress.trim(),
      parcelDescription: input.parcelDescription.trim(),
      weightKg: Number(input.weightKg) || 1.5,
      deliveryDate: input.deliveryDate,
      deliveryWindow: input.deliveryWindow,
      deliveryNotes: input.deliveryNotes?.trim() || undefined,
      status: 'Created',
      urgency: input.urgency || 'Standard',
      slaDeadline: windowEnd.trim(),
      plannedEta,
      eta: `${plannedEta} (est. ${est.travelMinutes}+${est.bufferMinutes}m buffer)`,
      assignedCourierId: null,
      routeId: null,
      custodyLocked: false,
      estimatedTravelMinutes: est.travelMinutes,
      bufferMinutes: est.bufferMinutes,
      qrPayload: buildQrPayload(trackingNumber, branch.id, input.deliveryAddress.trim()),
      coordinates: destCoords,
      latLng: gridToLatLng(destCoords),
      events: [
        {
          id: makeId('ev'),
          timestamp: clock,
          status: 'Created',
          location: branch.name,
          description: `Shipment registered from ${branch.name} (${branch.address}); est. ${est.travelMinutes} min travel + ${est.bufferMinutes} min buffer.`,
          actor: input.senderName.trim() || 'Sahara Team',
        },
      ],
    };

    const simNotif: NotificationRecord = {
      id: makeId('nlog'),
      shipmentId: trackingNumber,
      trackingNumber,
      recipientName: newShipment.recipientName,
      channel: 'Email',
      message: `Sahara Deliveries (Simulated Email): Shipment ${trackingNumber} (${newShipment.parcelDescription}) is scheduled from ${branch.name} for ${newShipment.deliveryDate} (${newShipment.deliveryWindow}). Track link: ?track=${trackingNumber}`,
      sentAt: clock,
      simulated: true,
    };

    const nextState: LogisticsState = {
      ...state,
      simulatedClock: clock,
      shipments: [newShipment, ...state.shipments],
      notificationsLog: [simNotif, ...state.notificationsLog],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'shipment',
          title: `Created ${trackingNumber} · ${branch.code}`,
          detail: `${newShipment.parcelDescription} for ${newShipment.recipientName} (${newShipment.deliveryAddress}).`,
          shipmentId: trackingNumber,
        },
        ...state.activityFeed,
      ],
    };

    return { state: this.saveState(nextState), createdShipment: newShipment };
  },

  editShipment(
    state: LogisticsState,
    shipmentId: string,
    updates: UpdateShipmentInput,
    actorName = 'Team Manager'
  ): { state: LogisticsState; updated: boolean; reason?: string } {
    const target = state.shipments.find((s) => s.id === shipmentId);
    if (!target) return { state, updated: false, reason: 'Shipment not found.' };
    if (target.custodyLocked) {
      return {
        state,
        updated: false,
        reason:
          'Shipment details are locked because a courier has already scanned the QR code and accepted custody.',
      };
    }

    const clock = addMinutesToClock(state.simulatedClock, 1);
    const branch =
      state.branches.find((b) => b.id === (updates.branchId || target.branchId)) ||
      state.branches[0];
    const nextAddress = (updates.deliveryAddress ?? target.deliveryAddress).trim();
    const nextCoords =
      updates.coordinates ||
      (updates.deliveryAddress ? estimateCoordinatesForAddress(nextAddress) : target.coordinates);
    const nextBuffer =
      typeof updates.bufferMinutes === 'number'
        ? updates.bufferMinutes
        : target.bufferMinutes;
    const est = estimatePointToPoint(branch.coordinates, nextCoords, nextBuffer);
    const nextWindow = updates.deliveryWindow || target.deliveryWindow;
    const windowEnd = nextWindow.split('–')[1] || nextWindow.split('-')[1] || target.slaDeadline;
    const windowStart = nextWindow.split('–')[0] || nextWindow.split('-')[0] || '10:00';
    const nextPlannedEta = addMinutesToClock(windowStart.trim(), Math.min(45, est.totalMinutes));

    const nextShipments = state.shipments.map((s) => {
      if (s.id !== shipmentId) return s;
      return {
        ...s,
        branchId: branch.id,
        branchName: branch.name,
        pickupAddress: branch.address,
        recipientName: (updates.recipientName ?? s.recipientName).trim(),
        recipientEmail: (updates.recipientEmail ?? s.recipientEmail)?.trim(),
        deliveryAddress: nextAddress,
        parcelDescription: (updates.parcelDescription ?? s.parcelDescription).trim(),
        weightKg: Number(updates.weightKg ?? s.weightKg),
        deliveryDate: updates.deliveryDate ?? s.deliveryDate,
        deliveryWindow: nextWindow,
        deliveryNotes: updates.deliveryNotes?.trim() || undefined,
        urgency: updates.urgency ?? s.urgency,
        slaDeadline: windowEnd.trim(),
        plannedEta: nextPlannedEta,
        eta: `${nextPlannedEta} (est. ${est.travelMinutes}+${est.bufferMinutes}m buffer)`,
        estimatedTravelMinutes: est.travelMinutes,
        bufferMinutes: est.bufferMinutes,
        qrPayload: buildQrPayload(s.trackingNumber, branch.id, nextAddress),
        coordinates: nextCoords,
        latLng: gridToLatLng(nextCoords),
        events: [
          ...s.events,
          {
            id: makeId('ev'),
            timestamp: clock,
            status: s.status,
            location: branch.name,
            description: `Shipment details updated prior to courier custody scan (${nextAddress}, ${nextWindow}).`,
            actor: actorName,
          },
        ],
      };
    });

    const nextState = this.saveState({
      ...state,
      simulatedClock: clock,
      shipments: nextShipments,
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'shipment',
          title: `Updated ${target.trackingNumber}`,
          detail: `Edited shipment details prior to pickup lock (${nextAddress} · ${nextWindow}).`,
          shipmentId: target.id,
        },
        ...state.activityFeed,
      ],
    });
    return { state: nextState, updated: true };
  },

  rescheduleShipment(
    state: LogisticsState,
    shipmentId: string,
    newDate: string,
    newWindow: string,
    actorLabel: string
  ): LogisticsState {
    const clock = addMinutesToClock(state.simulatedClock, 2);
    const target = state.shipments.find((s) => s.id === shipmentId);
    if (!target) return state;

    const windowEnd = newWindow.split('–')[1] || newWindow.split('-')[1] || '18:00';
    const windowStart = newWindow.split('–')[0] || newWindow.split('-')[0] || '12:00';
    const newPlannedEta = addMinutesToClock(windowStart.trim(), 20);

    const nextShipments = state.shipments.map((s) => {
      if (s.id !== shipmentId) return s;
      return {
        ...s,
        deliveryDate: newDate,
        deliveryWindow: newWindow,
        slaDeadline: windowEnd.trim(),
        plannedEta: newPlannedEta,
        eta: newPlannedEta,
        status: 'Rescheduled' as ParcelStatus,
        events: [
          ...s.events,
          {
            id: makeId('ev'),
            timestamp: clock,
            status: 'Rescheduled' as ParcelStatus,
            location: 'DEE-Go Portal',
            description: `Rescheduled to ${newDate} (${newWindow}) by ${actorLabel}`,
            actor: actorLabel,
          },
        ],
      };
    });

    const simNotif: NotificationRecord = {
      id: makeId('nlog'),
      shipmentId: target.id,
      trackingNumber: target.trackingNumber,
      recipientName: target.recipientName,
      channel: 'Email',
      message: `Sahara Deliveries (Simulated Email): Delivery for ${target.trackingNumber} has been rescheduled to ${newDate} (${newWindow}).`,
      sentAt: clock,
      simulated: true,
    };

    const next = evaluateScheduleRisks({
      ...state,
      simulatedClock: clock,
      shipments: nextShipments,
      notificationsLog: [simNotif, ...state.notificationsLog],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'shipment',
          title: `Rescheduled ${target.trackingNumber}`,
          detail: `Updated delivery window to ${newDate} · ${newWindow} (${actorLabel}).`,
          shipmentId: target.id,
        },
        ...state.activityFeed,
      ],
    });
    return this.saveState(next);
  },

  scanWarehouseItem(
    state: LogisticsState,
    shipmentId: string,
    targetStage: 'At warehouse' | 'Sorted'
  ): LogisticsState {
    const clock = addMinutesToClock(state.simulatedClock, 3);
    const zoneOptions = ['Bay A-03', 'Bay B-02', 'Bay C-01', 'Bay D-04'];
    const shipmentIndex = state.shipments.findIndex(
      (s) =>
        s.id === shipmentId ||
        s.trackingNumber.toLowerCase() === shipmentId.trim().toLowerCase()
    );
    if (shipmentIndex === -1) return state;

    const target = state.shipments[shipmentIndex];
    const assignedZone =
      targetStage === 'At warehouse'
        ? 'Intake Dock 1'
        : zoneOptions[shipmentIndex % zoneOptions.length];

    const updatedShipment: Shipment = {
      ...target,
      status: targetStage,
      warehouseZone: assignedZone,
      eta: targetStage === 'At warehouse' ? 'Pending sort' : 'Ready for route assignment',
      events: [
        ...target.events,
        {
          id: makeId('ev'),
          timestamp: clock,
          status: targetStage,
          location: `${target.branchName} · ${assignedZone}`,
          description:
            targetStage === 'At warehouse'
              ? `Checked into branch intake (${target.weightKg} kg verified)`
              : `Sorted and staged at ${assignedZone}`,
          actor: targetStage === 'At warehouse' ? 'Branch Intake' : 'Hub Sorter',
        },
      ],
    };

    const nextShipments = [...state.shipments];
    nextShipments[shipmentIndex] = updatedShipment;

    return this.saveState({
      ...state,
      simulatedClock: clock,
      shipments: nextShipments,
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'warehouse',
          title:
            targetStage === 'At warehouse'
              ? `Checked in at ${target.branchName} · ${updatedShipment.trackingNumber}`
              : `Sorted to ${assignedZone} · ${updatedShipment.trackingNumber}`,
          detail: `${updatedShipment.parcelDescription} (${updatedShipment.recipientName}) moved to ${targetStage}.`,
          shipmentId: updatedShipment.id,
        },
        ...state.activityFeed,
      ],
    });
  },

  assignWarehouseItemToRoute(
    state: LogisticsState,
    shipmentId: string,
    courierId: string
  ): LogisticsState {
    return this.assignManagerPlannedRoute(
      state,
      courierId,
      [shipmentId],
      undefined,
      'Dispatch Coordinator'
    );
  },

  /**
   * Manager plans and assigns one or more sorted/branch parcels traveling together
   * to a courier's active route in the chosen stop order.
   */
  assignManagerPlannedRoute(
    state: LogisticsState,
    courierId: string,
    orderedShipmentIds: string[],
    overrideBufferMinutes?: number,
    actorName = 'Team Manager'
  ): LogisticsState {
    const clock = addMinutesToClock(state.simulatedClock, 4);
    const courier = state.couriers.find((c) => c.id === courierId);
    if (!courier) return state;
    const route = state.routes.find((r) => r.id === courier.routeId);
    if (!route) return state;

    const targetShipments = orderedShipmentIds
      .map((id) => state.shipments.find((s) => s.id === id))
      .filter((s): s is Shipment => Boolean(s));
    if (targetShipments.length === 0) return state;

    const lastExistingStop = route.stops[route.stops.length - 1];
    let cursor = lastExistingStop ? lastExistingStop.coordinates : courier.position;
    let elapsed = 15;
    const baseSeq = route.stops.length;

    const newStops: RouteStop[] = [];
    const etaByShipmentId: Record<string, { eta: string; travel: number }> = {};

    targetShipments.forEach((sh, idx) => {
      const buf = overrideBufferMinutes ?? sh.bufferMinutes;
      const est = estimatePointToPoint(cursor, sh.coordinates, buf);
      elapsed += est.travelMinutes + Math.round(buf / targetShipments.length);
      const stopEta = addMinutesToClockString(clock, elapsed);
      elapsed += 4;
      cursor = sh.coordinates;

      etaByShipmentId[sh.id] = { eta: stopEta, travel: est.travelMinutes };

      newStops.push({
        id: makeId('stop'),
        sequence: baseSeq + idx + 1,
        address: sh.deliveryAddress,
        district: inferDistrictFromCoordinates(sh.coordinates),
        shipmentIds: [sh.id],
        plannedEta: stopEta,
        travelMinutesFromPrev: est.travelMinutes,
        distanceKmFromPrev: est.distanceKm,
        serviceMinutes: 4,
        scheduleStatus:
          clockToMinutes(stopEta) > clockToMinutes(sh.slaDeadline) ? 'At risk' : 'On time',
        status:
          !route.stops.some((st) => st.status === 'In progress') && idx === 0
            ? 'In progress'
            : 'Pending',
        coordinates: sh.coordinates,
        latLng: gridToLatLng(sh.coordinates),
      });
    });

    const nextRoutes = state.routes.map((r) =>
      r.id === route.id ? { ...r, stops: [...r.stops, ...newStops] } : r
    );

    const assignedSet = new Set(targetShipments.map((s) => s.id));
    const nextShipments = state.shipments.map((s) => {
      if (!assignedSet.has(s.id)) return s;
      const info = etaByShipmentId[s.id];
      const stopSeq = newStops.find((ns) => ns.shipmentIds.includes(s.id))?.sequence || 1;
      return {
        ...s,
        status: 'Out for delivery' as ParcelStatus,
        assignedCourierId: courier.id,
        routeId: route.id,
        plannedEta: info.eta,
        eta: info.eta,
        events: [
          ...s.events,
          {
            id: makeId('ev'),
            timestamp: clock,
            status: 'Out for delivery' as ParcelStatus,
            location: `${route.name} · ${courier.name}`,
            description: `Route assigned by ${actorName} to ${courier.name} (Stop #${stopSeq}, est. ${info.eta})`,
            actor: actorName,
          },
        ],
      };
    });

    const nextCouriers = state.couriers.map((c) =>
      c.id === courier.id && c.status === 'At hub'
        ? { ...c, status: 'En route' as const }
        : c
    );

    const newNotices: NotificationRecord[] = targetShipments.map((sh) => ({
      id: makeId('nlog'),
      shipmentId: sh.id,
      trackingNumber: sh.trackingNumber,
      recipientName: sh.recipientName,
      channel: 'Email',
      message: `Sahara Deliveries (Simulated Email): Parcel ${sh.trackingNumber} is scheduled on ${courier.name}'s route. Estimated arrival: ${etaByShipmentId[sh.id].eta}.`,
      sentAt: clock,
      simulated: true,
    }));

    const evaluated = evaluateScheduleRisks({
      ...state,
      simulatedClock: clock,
      routes: nextRoutes,
      shipments: nextShipments,
      couriers: nextCouriers,
      notificationsLog: [...newNotices, ...state.notificationsLog],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'route',
          title: `Assigned ${targetShipments.length} parcel(s) to ${courier.name}`,
          detail: `${targetShipments.map((s) => s.trackingNumber).join(', ')} scheduled on ${route.name}.`,
          shipmentId: targetShipments[0].id,
        },
        ...state.activityFeed,
      ],
    });

    return this.saveState(evaluated);
  },

  /**
   * Courier QR Scan & Custody Acceptance:
   * First courier QR scan transfers custody and LOCKS shipment details so team members
   * cannot alter destination/specs after pickup handoff.
   */
  courierAcceptCustodyScan(
    state: LogisticsState,
    courierId: string,
    rawCodeOrQr: string
  ): { state: LogisticsState; found: boolean; shipment?: Shipment; message: string } {
    const courier = state.couriers.find((c) => c.id === courierId);
    const trackingCode = extractTrackingFromQrOrCode(rawCodeOrQr);
    const shipment = state.shipments.find(
      (s) => s.trackingNumber.toUpperCase() === trackingCode
    );
    if (!courier || !shipment) {
      return {
        state,
        found: false,
        message: `QR / tracking code "${rawCodeOrQr}" not found in Sahara Deliveries manifest.`,
      };
    }

    const clock = addMinutesToClock(state.simulatedClock, 1);
    const wasLocked = shipment.custodyLocked;

    let updatedShipmentRef: Shipment | undefined;
    const nextShipments = state.shipments.map((s) => {
      if (s.id !== shipment.id) return s;
      const nextStatus: ParcelStatus =
        s.status === 'Created' || s.status === 'At warehouse' ? 'Sorted' : s.status;
      updatedShipmentRef = {
        ...s,
        status: nextStatus,
        scannedByCourier: true,
        custodyLocked: true,
        assignedCourierId: s.assignedCourierId || courier.id,
        events: [
          ...s.events,
          {
            id: makeId('ev'),
            timestamp: clock,
            status: nextStatus,
            location: `${shipment.branchName} · Courier QR Scanner`,
            description: wasLocked
              ? `QR re-verified by courier ${courier.name}`
              : `Custody accepted via QR scan by ${courier.name} — shipment details locked`,
            actor: courier.name,
          },
        ],
      };
      return updatedShipmentRef;
    });

    const next = this.saveState({
      ...state,
      simulatedClock: clock,
      shipments: nextShipments,
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'route',
          title: wasLocked
            ? `QR verified · ${shipment.trackingNumber}`
            : `Custody accepted & locked · ${shipment.trackingNumber}`,
          detail: `${courier.name} scanned QR for ${shipment.parcelDescription} (${shipment.deliveryAddress}).`,
          shipmentId: shipment.id,
        },
        ...state.activityFeed,
      ],
    });

    return {
      state: next,
      found: true,
      shipment: updatedShipmentRef,
      message: wasLocked
        ? `Verified ${shipment.trackingNumber} (${shipment.parcelDescription}) for ${shipment.recipientName}.`
        : `Custody accepted for ${shipment.trackingNumber}. Shipment details are now locked.`,
    };
  },

  /**
   * Courier builds and confirms a multi-parcel route from scanned branch parcels.
   */
  confirmCourierPlannedRoute(
    state: LogisticsState,
    courierId: string,
    orderedShipmentIds: string[],
    optionLabel: string,
    overrideBufferMinutes?: number
  ): LogisticsState {
    const next = this.assignManagerPlannedRoute(
      state,
      courierId,
      orderedShipmentIds,
      overrideBufferMinutes,
      `${state.couriers.find((c) => c.id === courierId)?.name || 'Courier'} (Self-Planned: ${optionLabel})`
    );
    // Ensure custodyLocked & scannedByCourier are true for all confirmed parcels
    const setIds = new Set(orderedShipmentIds);
    const lockedShipments = next.shipments.map((s) =>
      setIds.has(s.id) ? { ...s, custodyLocked: true, scannedByCourier: true } : s
    );
    return this.saveState({ ...next, shipments: lockedShipments });
  },

  /**
   * ONLY callable by Courier App.
   * Delivery completion requires proofPhotoUrl; advances stop and re-runs schedule-risk check.
   */
  courierMarkDeliveryResult(
    state: LogisticsState,
    courierId: string,
    shipmentId: string,
    result: 'Delivered' | 'Failed',
    reasonNote?: string,
    proofPhotoUrl?: string
  ): LogisticsState {
    const clock = addMinutesToClock(state.simulatedClock, 8);
    const courier = state.couriers.find((c) => c.id === courierId);
    const shipment = state.shipments.find((s) => s.id === shipmentId);
    if (!courier || !shipment) return state;

    const route = state.routes.find((r) => r.id === courier.routeId);

    const nextShipments = state.shipments.map((s) => {
      if (s.id !== shipment.id) return s;
      return {
        ...s,
        status: result as ParcelStatus,
        custodyLocked: true,
        eta: result === 'Delivered' ? `${clock} (Delivered)` : 'Delivery attempt failed',
        actualDeliveryTime: result === 'Delivered' ? clock : undefined,
        proofPhotoUrl: result === 'Delivered' ? proofPhotoUrl || s.proofPhotoUrl : s.proofPhotoUrl,
        proofPhotoCapturedAt: result === 'Delivered' ? clock : s.proofPhotoCapturedAt,
        events: [
          ...s.events,
          {
            id: makeId('ev'),
            timestamp: clock,
            status: result as ParcelStatus,
            location: s.deliveryAddress,
            description:
              result === 'Delivered'
                ? reasonNote || `Delivered with drop-off photo proof by ${courier.name}`
                : reasonNote || `Delivery attempt failed (${courier.name})`,
            actor: courier.name,
            proofPhotoUrl: result === 'Delivered' ? proofPhotoUrl : undefined,
          },
        ],
      };
    });

    let nextRoutes = state.routes;
    if (route) {
      const stopIdx = route.stops.findIndex((st) => st.shipmentIds.includes(shipment.id));
      if (stopIdx !== -1) {
        const nextPending = route.stops.findIndex(
          (st, idx) => idx > stopIdx && st.status === 'Pending'
        );
        nextRoutes = state.routes.map((r) => {
          if (r.id !== route.id) return r;
          return {
            ...r,
            stops: r.stops.map((st, idx) => {
              if (idx === stopIdx) {
                return {
                  ...st,
                  status: result === 'Delivered' ? ('Completed' as const) : ('Delayed' as const),
                };
              }
              if (result === 'Delivered' && idx === nextPending) {
                return { ...st, status: 'In progress' as const };
              }
              return st;
            }),
          };
        });
      }
    }

    const updatedRoute = nextRoutes.find((r) => r.id === courier.routeId);
    const completedCount =
      updatedRoute?.stops.filter((st) => st.status === 'Completed').length || courier.completedStops;
    const allDone = updatedRoute?.stops.every((st) => st.status === 'Completed');

    const nextCouriers = state.couriers.map((c) => {
      if (c.id !== courier.id) return c;
      const activeStop = updatedRoute?.stops.find((st) => st.status === 'In progress');
      return {
        ...c,
        completedStops: completedCount,
        position: activeStop ? activeStop.coordinates : c.position,
        status: allDone ? ('Completed' as const) : c.status,
      };
    });

    const simNotif: NotificationRecord = {
      id: makeId('nlog'),
      shipmentId: shipment.id,
      trackingNumber: shipment.trackingNumber,
      recipientName: shipment.recipientName,
      channel: 'Email',
      message:
        result === 'Delivered'
          ? `Sahara Deliveries (Simulated Email): Your parcel ${shipment.trackingNumber} was delivered at ${clock}. Drop-off proof photo is attached on your tracking page.`
          : `Sahara Deliveries (Simulated Email): Delivery attempt for ${shipment.trackingNumber} was unsuccessful (${reasonNote || 'Recipient unavailable'}). You can reschedule via your tracking link.`,
      sentAt: clock,
      simulated: true,
    };

    const evaluated = evaluateScheduleRisks({
      ...state,
      simulatedClock: clock,
      shipments: nextShipments,
      routes: nextRoutes,
      couriers: nextCouriers,
      notificationsLog: [simNotif, ...state.notificationsLog],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: result === 'Delivered' ? 'route' : 'delay',
          title:
            result === 'Delivered'
              ? `Delivered ${shipment.trackingNumber} · ${courier.name}`
              : `Failed attempt · ${shipment.trackingNumber}`,
          detail:
            result === 'Delivered'
              ? `Drop-off photo proof recorded at ${shipment.deliveryAddress}.`
              : reasonNote || `Delivery could not be completed at ${shipment.deliveryAddress}.`,
          shipmentId: shipment.id,
        },
        ...state.activityFeed,
      ],
    });

    return this.saveState(evaluated);
  },

  triggerProblemScenario(
    state: LogisticsState,
    scenarioType: 'breakdown' | 'traffic',
    courierId?: string,
    reportedByLabel = 'Estimated Route Schedule Monitor'
  ): LogisticsState {
    const clock = addMinutesToClock(state.simulatedClock, 5);
    const affectedCourier =
      (courierId && state.couriers.find((c) => c.id === courierId)) ||
      state.couriers.find((c) => c.id === 'c-2') ||
      state.couriers.find((c) => c.status === 'En route') ||
      state.couriers[0];

    const reliefCourier =
      state.couriers.find((c) => c.id === 'c-3' && c.id !== affectedCourier.id) ||
      state.couriers.find((c) => c.id !== affectedCourier.id) ||
      state.couriers[0];

    const affectedRoute = state.routes.find((r) => r.id === affectedCourier.routeId);
    const remainingStops = (affectedRoute?.stops || []).filter(
      (st) => st.status !== 'Completed'
    );

    const affectedShipmentIds = remainingStops.flatMap((st) => st.shipmentIds);
    const delayMinutes = scenarioType === 'breakdown' ? 75 : 45;

    const urgencyWeight: Record<'Critical' | 'High' | 'Standard', number> = {
      Critical: 95,
      High: 72,
      Standard: 35,
    };

    const affectedShipments = state.shipments
      .filter((s) => affectedShipmentIds.includes(s.id))
      .sort((a, b) => {
        const scoreDiff = urgencyWeight[b.urgency] - urgencyWeight[a.urgency];
        if (scoreDiff !== 0) return scoreDiff;
        return a.slaDeadline.localeCompare(b.slaDeadline);
      });

    const rankedParcels: RankedAffectedParcel[] = affectedShipments.map((s, idx) => {
      const baseEta = s.plannedEta || (s.eta.includes(':') ? s.eta.slice(0, 5) : '10:15');
      const delayedEta = addMinutesToClock(baseEta, delayMinutes);
      const reassign = idx < 2;
      const reliefEta = addMinutesToClock(clock, 18 + idx * 14);
      const score = Math.min(99, urgencyWeight[s.urgency] + (idx === 0 ? 4 : 0));
      return {
        shipmentId: s.id,
        trackingNumber: s.trackingNumber,
        recipientName: s.recipientName,
        parcelDescription: s.parcelDescription,
        urgency: s.urgency,
        urgencyScore: score,
        slaDeadline: s.slaDeadline,
        originalEta: baseEta,
        revisedEtaWithOriginalCourier: delayedEta,
        proposedEtaWithRelief: reassign ? reliefEta : delayedEta,
        slaRisk: reassign
          ? 'Breach avoided'
          : delayedEta > s.slaDeadline
            ? 'At risk'
            : 'Within window',
        recommendedAction: reassign ? 'Reassign to relief courier' : 'Keep on delayed route',
        targetCourierId: reassign ? reliefCourier.id : affectedCourier.id,
        targetCourierName: reassign ? reliefCourier.name : affectedCourier.name,
      };
    });

    const notifications: CustomerNotificationDraft[] = rankedParcels.map((rp) => ({
      id: makeId('notif'),
      shipmentId: rp.shipmentId,
      trackingNumber: rp.trackingNumber,
      recipientName: rp.recipientName,
      channel: rp.urgency === 'Critical' ? 'SMS' : 'Email',
      message:
        rp.recommendedAction === 'Reassign to relief courier'
          ? `Sahara Deliveries (Simulated): Order ${rp.trackingNumber} (${rp.parcelDescription}) has been transferred to courier ${rp.targetCourierName} to stay on schedule. Updated ETA: ${rp.proposedEtaWithRelief}.`
          : `Sahara Deliveries (Simulated): Due to a delay on ${affectedRoute?.name || 'your route'}, delivery ETA for ${rp.trackingNumber} shifted from ${rp.originalEta} to ${rp.revisedEtaWithOriginalCourier}.`,
    }));

    const steps: AgentStep[] = [
      {
        id: makeId('st'),
        stepNumber: 1,
        title: 'Assess affected route & remaining stops',
        detail: `${affectedCourier.name} (${affectedRoute?.name || 'Active Route'}) shows ${
          scenarioType === 'breakdown'
            ? 'a vehicle inverter fault (+75 min)'
            : 'Harbor corridor overrun (+45 min)'
        }. ${affectedShipments.length} parcel(s) impacted.`,
        durationLabel: 'Route audit',
      },
      {
        id: makeId('st'),
        stepNumber: 2,
        title: 'Rank parcels by SLA urgency & delivery window',
        detail: rankedParcels.length
          ? `Top priority: ${rankedParcels[0].trackingNumber} (${rankedParcels[0].urgency}, deadline ${rankedParcels[0].slaDeadline}).`
          : 'No pending parcels on route.',
        durationLabel: 'SLA scoring',
      },
      {
        id: makeId('st'),
        stepNumber: 3,
        title: 'Identify nearby standby relief courier',
        detail: `${reliefCourier.name} (${reliefCourier.status}) is available near Central Hub to absorb the top ${Math.min(
          2,
          rankedParcels.length
        )} priority stop(s).`,
        durationLabel: 'Courier match',
      },
      {
        id: makeId('st'),
        stepNumber: 4,
        title: 'Prepare simulated customer notifications',
        detail: `Drafted ${notifications.length} SMS/Email update(s) awaiting manager review before dispatch.`,
        durationLabel: 'Comms draft',
      },
    ];

    const reassignCount = rankedParcels.filter(
      (p) => p.recommendedAction === 'Reassign to relief courier'
    ).length;

    const problem: ProblemIncident = {
      id: makeId('prob'),
      scenarioType,
      category: scenarioType === 'breakdown' ? 'Vehicle Breakdown' : 'Traffic Delay',
      title:
        scenarioType === 'breakdown'
          ? `Vehicle Breakdown · ${affectedCourier.name} (${affectedRoute?.name || 'Route'})`
          : `Route Delay Detected · ${affectedRoute?.name || 'Downtown & Harbor'}`,
      reason:
        scenarioType === 'breakdown'
          ? `Auxiliary inverter warning halted ${affectedCourier.name}'s vehicle (+75 min estimated delay).`
          : `Corridor congestion + buffer overrun adding +45 min across ${affectedRoute?.zone || 'Harborfront'}.`,
      reportedBy: reportedByLabel,
      aiSuggestedSummary: `Reassign ${reassignCount} urgent parcel(s) to ${reliefCourier.name}, preserve committed SLA windows, and send revised ETA notifications to ${notifications.length} recipient(s).`,
      proposedRouteChange: `Transfer top ${reassignCount} stop(s) from ${affectedCourier.name} (${affectedRoute?.name}) to ${reliefCourier.name} (Eastside Express).`,
      affectedCourierId: affectedCourier.id,
      affectedCourierName: affectedCourier.name,
      reliefCourierId: reliefCourier.id,
      reliefCourierName: reliefCourier.name,
      delayMinutes,
      createdAt: clock,
      status: 'Open',
      steps,
      rankedParcels,
      notifications,
    };

    const nextCouriers = state.couriers.map((c) =>
      c.id === affectedCourier.id ? { ...c, status: 'Delayed' as const } : c
    );
    const nextVehicles = state.vehicles.map((v) =>
      v.id === affectedCourier.vehicleId
        ? {
            ...v,
            condition: scenarioType === 'breakdown' ? ('Breakdown' as const) : v.condition,
          }
        : v
    );
    const nextRoutes = state.routes.map((r) => {
      if (r.id !== affectedCourier.routeId) return r;
      return {
        ...r,
        stops: r.stops.map((st) =>
          st.status === 'In progress' || st.status === 'Pending'
            ? {
                ...st,
                status: 'Delayed' as const,
                scheduleStatus: 'At risk' as const,
                revisedEta: addMinutesToClock(st.plannedEta, delayMinutes),
              }
            : st
        ),
      };
    });
    const nextShipments = state.shipments.map((s) => {
      if (!affectedShipmentIds.includes(s.id)) return s;
      const match = rankedParcels.find((p) => p.shipmentId === s.id);
      return {
        ...s,
        status: 'Delayed' as ParcelStatus,
        eta: match ? `${match.revisedEtaWithOriginalCourier} (Delayed)` : s.eta,
        events: [
          ...s.events,
          {
            id: makeId('ev'),
            timestamp: clock,
            status: 'Delayed' as ParcelStatus,
            location: affectedRoute?.name || 'In transit',
            description:
              scenarioType === 'breakdown'
                ? 'Vehicle issue flagged; incident logged for manager review'
                : 'Schedule delay detected (+45 min)',
            actor: reportedByLabel,
          },
        ],
      };
    });

    return this.saveState({
      ...state,
      simulatedClock: clock,
      couriers: nextCouriers,
      vehicles: nextVehicles,
      routes: nextRoutes,
      shipments: nextShipments,
      problems: [problem, ...state.problems],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'delay',
          title:
            scenarioType === 'breakdown'
              ? `Problem logged: Breakdown · ${affectedCourier.name}`
              : `Problem logged: Schedule overrun · ${affectedRoute?.name}`,
          detail: `${affectedShipments.length} parcel(s) affected. Recovery response ready in Problems & Incidents.`,
        },
        ...state.activityFeed,
      ],
    });
  },

  resolveProblem(
    state: LogisticsState,
    problemId: string,
    decision: 'Approved' | 'Rejected',
    editedNotifications?: CustomerNotificationDraft[]
  ): LogisticsState {
    const problem = state.problems.find((p) => p.id === problemId);
    if (!problem || problem.status !== 'Open') return state;

    const clock = addMinutesToClock(state.simulatedClock, 3);

    if (decision === 'Rejected') {
      const nextProblems = state.problems.map((p) =>
        p.id === problemId ? { ...p, status: 'Rejected' as const } : p
      );
      return this.saveState({
        ...state,
        simulatedClock: clock,
        problems: nextProblems,
        activityFeed: [
          {
            id: makeId('act'),
            timestamp: clock,
            category: 'delay',
            title: `Proposal rejected · ${problem.title}`,
            detail: `Manager kept affected parcels on ${problem.affectedCourierName}'s route.`,
          },
          ...state.activityFeed,
        ],
      });
    }

    const reassignedIds = new Set(
      problem.rankedParcels
        .filter(
          (p) =>
            p.recommendedAction === 'Reassign to relief courier' ||
            p.recommendedAction === 'Reschedule delivery window'
        )
        .map((p) => p.shipmentId)
    );
    const keptIds = new Set(
      problem.rankedParcels
        .filter((p) => !reassignedIds.has(p.shipmentId))
        .map((p) => p.shipmentId)
    );

    const reassignedStopList: {
      shipmentId: string;
      address: string;
      eta: string;
      coordinates: { x: number; y: number };
    }[] = [];

    const reliefCourier = state.couriers.find((c) => c.id === problem.reliefCourierId);
    const reliefRouteId = reliefCourier?.routeId;
    const affectedRouteId = state.couriers.find(
      (c) => c.id === problem.affectedCourierId
    )?.routeId;

    const nextShipments = state.shipments.map((s) => {
      if (reassignedIds.has(s.id)) {
        const rp = problem.rankedParcels.find((p) => p.shipmentId === s.id)!;
        reassignedStopList.push({
          shipmentId: s.id,
          address: s.deliveryAddress,
          eta: rp.proposedEtaWithRelief,
          coordinates: s.coordinates,
        });
        return {
          ...s,
          status: 'Rescheduled' as ParcelStatus,
          assignedCourierId: problem.reliefCourierId,
          routeId: reliefRouteId || s.routeId,
          eta: rp.proposedEtaWithRelief,
          events: [
            ...s.events,
            {
              id: makeId('ev'),
              timestamp: clock,
              status: 'Rescheduled' as ParcelStatus,
              location: `Transferred to ${problem.reliefCourierName}`,
              description: `Manager approved recovery plan; new ETA ${rp.proposedEtaWithRelief}. Simulated customer notice queued.`,
              actor: 'Team Manager',
            },
          ],
        };
      }
      if (keptIds.has(s.id)) {
        const rp = problem.rankedParcels.find((p) => p.shipmentId === s.id)!;
        return {
          ...s,
          status: 'Delayed' as ParcelStatus,
          eta: rp.revisedEtaWithOriginalCourier,
          events: [
            ...s.events,
            {
              id: makeId('ev'),
              timestamp: clock,
              status: 'Delayed' as ParcelStatus,
              location: `Route update · ${problem.affectedCourierName}`,
              description: `Revised ETA ${rp.revisedEtaWithOriginalCourier} confirmed.`,
              actor: 'Team Manager',
            },
          ],
        };
      }
      return s;
    });

    const nextRoutes = state.routes.map((r) => {
      if (r.id === affectedRouteId) {
        return {
          ...r,
          stops: r.stops.filter(
            (st) =>
              st.status === 'Completed' ||
              !st.shipmentIds.some((id) => reassignedIds.has(id))
          ),
        };
      }
      if (r.id === reliefRouteId) {
        const existingMax = r.stops.length;
        const hasInProgress = r.stops.some((st) => st.status === 'In progress');
        const addedStops: RouteStop[] = reassignedStopList.map((item, idx) => ({
          id: makeId('stop'),
          sequence: existingMax + idx + 1,
          address: item.address,
          district: inferDistrictFromCoordinates(item.coordinates),
          shipmentIds: [item.shipmentId],
          plannedEta: item.eta,
          scheduleStatus: 'On time' as const,
          status: (!hasInProgress && idx === 0
            ? 'In progress'
            : 'Pending') as 'In progress' | 'Pending',
          coordinates: item.coordinates,
          latLng: gridToLatLng(item.coordinates),
        }));
        return {
          ...r,
          stops: [...r.stops, ...addedStops],
        };
      }
      return r;
    });

    const nextCouriers = state.couriers.map((c) => {
      if (c.id === problem.reliefCourierId) {
        return {
          ...c,
          status: 'En route' as const,
          position: { x: 46, y: 50 },
        };
      }
      return c;
    });

    const finalDrafts = editedNotifications || problem.notifications;
    const newNotifRecords: NotificationRecord[] = finalDrafts.map((d) => ({
      id: makeId('nlog'),
      shipmentId: d.shipmentId,
      trackingNumber: d.trackingNumber,
      recipientName: d.recipientName,
      channel: d.channel,
      message: d.message,
      sentAt: clock,
      simulated: true,
    }));

    const nextProblems = state.problems.map((p) =>
      p.id === problemId
        ? { ...p, status: 'Approved' as const, notifications: finalDrafts }
        : p
    );

    return this.saveState({
      ...state,
      simulatedClock: clock,
      shipments: nextShipments,
      routes: nextRoutes,
      couriers: nextCouriers,
      problems: nextProblems,
      notificationsLog: [...newNotifRecords, ...state.notificationsLog],
      activityFeed: [
        {
          id: makeId('act'),
          timestamp: clock,
          category: 'delay',
          title: `Problem resolved · ${reassignedIds.size} parcel(s) reassigned`,
          detail: `${problem.reliefCourierName} dispatched for recovery stops; ${newNotifRecords.length} simulated customer notification(s) recorded.`,
        },
        ...state.activityFeed,
      ],
    });
  },
};
