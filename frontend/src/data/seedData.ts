import { DemoAccount, LogisticsState } from '../types/logistics';

export const CITY_DISTRICTS = [
  { id: 'north', name: 'Northridge', x: 38, y: 18 },
  { id: 'central', name: 'Central Hub', x: 20, y: 50 },
  { id: 'downtown', name: 'Downtown', x: 56, y: 42 },
  { id: 'harbor', name: 'Harborfront', x: 82, y: 40 },
  { id: 'eastside', name: 'Eastside', x: 70, y: 66 },
  { id: 'south', name: 'South Industrial', x: 48, y: 82 },
];

export const DEMO_ACCOUNTS: DemoAccount[] = [];

export function createSampleProofPhotoSvg(
  trackingNumber: string,
  address: string,
  deliveredTime: string
): string {
  const safeTrack = trackingNumber.replace(/[<>&"]/g, '');
  const safeAddr = address.replace(/[<>&"]/g, '');
  const safeTime = deliveredTime.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300">
    <rect width="480" height="300" fill="#e2e8f0"/>
    <rect x="0" y="190" width="480" height="110" fill="#cbd5e1"/>
    <rect x="64" y="42" width="160" height="148" rx="4" fill="#94a3b8"/>
    <rect x="82" y="60" width="52" height="130" fill="#475569"/>
    <rect x="255" y="132" width="136" height="84" rx="4" fill="#d97706" stroke="#92400e" stroke-width="3"/>
    <rect x="255" y="132" width="136" height="22" rx="2" fill="#f59e0b"/>
    <rect x="275" y="164" width="66" height="30" rx="2" fill="#ffffff"/>
    <line x1="282" y1="174" x2="334" y2="174" stroke="#0f172a" stroke-width="3"/>
    <line x1="282" y1="183" x2="320" y2="183" stroke="#475569" stroke-width="2"/>
    <rect x="14" y="236" width="452" height="48" rx="6" fill="#0f172a" fill-opacity="0.86"/>
    <text x="28" y="258" fill="#fbbf24" font-family="monospace" font-size="13" font-weight="bold">DROP-OFF PROOF · ${safeTrack}</text>
    <text x="28" y="275" fill="#f8fafc" font-family="sans-serif" font-size="11">${safeAddr} · Verified ${safeTime}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createSeedState(): LogisticsState {
  return {
    simulatedClock: '09:00',
    branches: [],
    shipments: [],
    couriers: [],
    vehicles: [],
    routes: [],
    activityFeed: [],
    problems: [],
    notificationsLog: [],
  };
}
