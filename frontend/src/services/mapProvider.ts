import {
  Coordinates,
  LatLng,
  RouteOptionLeg,
  RouteOptionPreview,
  Shipment,
} from '../types/logistics';

export interface MapProviderConfig {
  provider: 'mapbox' | 'simulated';
  accessTokenConfigured: boolean;
  styleUrl: string;
  routingApiUrl: string;
  defaultBufferMinutes: number;
  modeLabel: string;
}

const BASE_LAT = 33.4484;
const BASE_LNG = -112.074;

export function getMapConfigStatus(): MapProviderConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const rawProvider = (env.VITE_MAP_PROVIDER || 'simulated').toLowerCase();
  const token = (env.VITE_MAPBOX_ACCESS_TOKEN || '').trim();
  const styleUrl =
    (env.VITE_MAP_STYLE_URL || '').trim() ||
    'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
  const routingApiUrl = (env.VITE_ROUTING_API_URL || '').trim();
  const parsedBuffer = Number(env.VITE_DEFAULT_BUFFER_MINUTES || 12);
  const defaultBufferMinutes =
    Number.isFinite(parsedBuffer) && parsedBuffer >= 0 ? parsedBuffer : 12;

  const isMapboxLive = rawProvider === 'mapbox' && token.length > 0;
  return {
    provider: isMapboxLive ? 'mapbox' : 'simulated',
    accessTokenConfigured: token.length > 0,
    styleUrl,
    routingApiUrl,
    defaultBufferMinutes,
    modeLabel: isMapboxLive
      ? 'Mapbox Configured (Env Key Active)'
      : 'Simulated Map Fallback (No Map API Key Configured)',
  };
}

export function gridToLatLng(coords: Coordinates): LatLng {
  // Maps 0..100 Sunport city grid into ~18 km metro bounding box
  const lat = Number((BASE_LAT + ((50 - coords.y) / 100) * 0.14).toFixed(5));
  const lng = Number((BASE_LNG + ((coords.x - 50) / 100) * 0.18).toFixed(5));
  return { lat, lng };
}

export function estimateCoordinatesForAddress(address: string): Coordinates {
  const lower = address.toLowerCase();
  if (lower.includes('harbor') || lower.includes('sandstone')) return { x: 76, y: 42 };
  if (lower.includes('palm') || lower.includes('willow') || lower.includes('east'))
    return { x: 69, y: 60 };
  if (lower.includes('copper') || lower.includes('acacia') || lower.includes('cedar'))
    return { x: 43, y: 26 };
  if (lower.includes('mesa') || lower.includes('foundry') || lower.includes('kiln'))
    return { x: 54, y: 78 };
  if (lower.includes('river') || lower.includes('canyon')) return { x: 58, y: 64 };
  if (lower.includes('market') || lower.includes('civic') || lower.includes('plaza'))
    return { x: 53, y: 46 };
  let hash = 0;
  for (let i = 0; i < address.length; i += 1) {
    hash = (hash * 31 + address.charCodeAt(i)) % 1000;
  }
  return {
    x: 24 + (hash % 58),
    y: 20 + ((hash * 7) % 62),
  };
}

export function inferDistrictFromCoordinates(coords: Coordinates): string {
  if (coords.y < 32) return 'Northridge';
  if (coords.x > 70 && coords.y < 52) return 'Harborfront';
  if (coords.x > 60 && coords.y >= 52 && coords.y < 72) return 'Eastside';
  if (coords.y >= 70) return 'South Industrial';
  if (coords.x < 36) return 'Central Hub';
  return 'Downtown';
}

export function estimatePointToPoint(
  from: Coordinates,
  to: Coordinates,
  bufferMinutes?: number
): { distanceKm: number; travelMinutes: number; bufferMinutes: number; totalMinutes: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // Each 10 grid units ~= 1.9 km in Sunport Metro
  const rawKm = Math.hypot(dx, dy) * 0.19;
  const distanceKm = Number(Math.max(0.8, rawKm).toFixed(1));
  // Urban average speed ~28 km/h + ~4 min intersection/curb factor
  const travelMinutes = Math.max(5, Math.round((distanceKm / 28) * 60 + 4));
  const resolvedBuffer =
    typeof bufferMinutes === 'number' && bufferMinutes >= 0
      ? bufferMinutes
      : getMapConfigStatus().defaultBufferMinutes;
  return {
    distanceKm,
    travelMinutes,
    bufferMinutes: resolvedBuffer,
    totalMinutes: travelMinutes + resolvedBuffer,
  };
}

export function clockToMinutes(clock: string): number {
  const clean = clock.trim().slice(0, 5);
  const [h, m] = clean.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60 + 30;
  return h * 60 + m;
}

export function addMinutesToClockString(clock: string, minutesToAdd: number): string {
  const total = clockToMinutes(clock) + Math.round(minutesToAdd);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function evaluateRouteSequence(
  id: string,
  label: string,
  strategyDescription: string,
  originCoords: Coordinates,
  orderedShipments: Shipment[],
  departureClock: string,
  overrideBufferMinutes?: number
): RouteOptionPreview {
  let cursorCoords = originCoords;
  let elapsedMinutes = 0;
  let totalDistanceKm = 0;
  let totalTravelMinutes = 0;
  let totalBufferMinutes = 0;
  const SERVICE_MINUTES_PER_STOP = 4;

  const legs: RouteOptionLeg[] = orderedShipments.map((sh) => {
    const legEst = estimatePointToPoint(
      cursorCoords,
      sh.coordinates,
      overrideBufferMinutes ?? sh.bufferMinutes
    );
    const bufferPart = Math.round(legEst.bufferMinutes / Math.max(1, orderedShipments.length));
    elapsedMinutes += legEst.travelMinutes + bufferPart;
    const estimatedArrival = addMinutesToClockString(departureClock, elapsedMinutes);
    elapsedMinutes += SERVICE_MINUTES_PER_STOP;

    totalDistanceKm = Number((totalDistanceKm + legEst.distanceKm).toFixed(1));
    totalTravelMinutes += legEst.travelMinutes;
    totalBufferMinutes += bufferPart;
    cursorCoords = sh.coordinates;

    const atRisk = clockToMinutes(estimatedArrival) > clockToMinutes(sh.slaDeadline);
    return {
      shipmentId: sh.id,
      trackingNumber: sh.trackingNumber,
      recipientName: sh.recipientName,
      address: sh.deliveryAddress,
      distanceKm: legEst.distanceKm,
      travelMinutes: legEst.travelMinutes,
      bufferMinutes: bufferPart,
      estimatedArrival,
      slaDeadline: sh.slaDeadline,
      atRisk,
    };
  });

  return {
    id,
    label,
    strategyDescription,
    totalDistanceKm,
    totalTravelMinutes,
    totalBufferMinutes,
    totalDurationMinutes: elapsedMinutes,
    atRiskCount: legs.filter((l) => l.atRisk).length,
    legs,
  };
}

export function buildSuggestedRouteOptions(
  originCoords: Coordinates,
  shipments: Shipment[],
  departureClock: string,
  overrideBufferMinutes?: number
): RouteOptionPreview[] {
  if (shipments.length === 0) return [];

  // Option 1: Nearest-neighbor shortest path from origin
  const remaining = [...shipments];
  const nearestOrdered: Shipment[] = [];
  let currentPos = originCoords;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = Math.hypot(
        remaining[i].coordinates.x - currentPos.x,
        remaining[i].coordinates.y - currentPos.y
      );
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    nearestOrdered.push(picked);
    currentPos = picked.coordinates;
  }

  // Option 2: SLA & Urgency First
  const urgencyWeight: Record<Shipment['urgency'], number> = {
    Critical: 3,
    High: 2,
    Standard: 1,
  };
  const slaOrdered = [...shipments].sort((a, b) => {
    const uDiff = urgencyWeight[b.urgency] - urgencyWeight[a.urgency];
    if (uDiff !== 0) return uDiff;
    return clockToMinutes(a.slaDeadline) - clockToMinutes(b.slaDeadline);
  });

  // Option 3: Scan / Selection Order
  const scanOrdered = [...shipments];

  const options: RouteOptionPreview[] = [
    evaluateRouteSequence(
      'opt-nearest',
      'Shortest Distance Sequence',
      'Minimizes point-to-point travel across stops from the pickup branch.',
      originCoords,
      nearestOrdered,
      departureClock,
      overrideBufferMinutes
    ),
  ];

  const slaSig = slaOrdered.map((s) => s.id).join(',');
  const nearestSig = nearestOrdered.map((s) => s.id).join(',');
  if (slaSig !== nearestSig) {
    options.push(
      evaluateRouteSequence(
        'opt-sla',
        'Earliest Window & Priority First',
        'Prioritizes urgent deliveries and tightest delivery windows first.',
        originCoords,
        slaOrdered,
        departureClock,
        overrideBufferMinutes
      )
    );
  }

  const scanSig = scanOrdered.map((s) => s.id).join(',');
  if (scanSig !== nearestSig && scanSig !== slaSig) {
    options.push(
      evaluateRouteSequence(
        'opt-scan',
        'Scanned Load Sequence',
        'Preserves the exact sequence in which parcels were scanned.',
        originCoords,
        scanOrdered,
        departureClock,
        overrideBufferMinutes
      )
    );
  }

  return options;
}

/**
 * Optional Mapbox Directions call used ONLY when VITE_MAP_PROVIDER=mapbox
 * and VITE_MAPBOX_ACCESS_TOKEN is explicitly provided in environment config.
 */
export async function fetchConfiguredRouteEstimate(
  from: LatLng,
  to: LatLng
): Promise<{ distanceKm: number; durationMinutes: number } | null> {
  const cfg = getMapConfigStatus();
  if (cfg.provider !== 'mapbox' || !cfg.accessTokenConfigured) {
    return null;
  }
  const token = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_MAPBOX_ACCESS_TOKEN;
  if (!token) return null;
  try {
    const endpoint = cfg.routingApiUrl
      ? `${cfg.routingApiUrl}?from=${from.lng},${from.lat}&to=${to.lng},${to.lat}`
      : `https://api.mapbox.com/directions/v5/mapbox/driving/${from.lng},${from.lat};${to.lng},${to.lat}?access_token=${encodeURIComponent(token)}`;
    const res = await fetch(endpoint);
    if (!res.ok) return null;
    const data = await res.json();
    const firstRoute = data?.routes?.[0];
    if (!firstRoute) return null;
    return {
      distanceKm: Number((firstRoute.distance / 1000).toFixed(1)),
      durationMinutes: Math.max(1, Math.round(firstRoute.duration / 60)),
    };
  } catch {
    return null;
  }
}
