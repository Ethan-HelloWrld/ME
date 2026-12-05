import { useState } from 'react';
import { Building2, MapPin, Navigation, Truck } from 'lucide-react';
import { CITY_DISTRICTS } from '../data/seedData';
import { getMapConfigStatus, gridToLatLng } from '../services/mapProvider';
import {
  Branch,
  Coordinates,
  Courier,
  DeliveryRoute,
  RouteStop,
  Shipment,
} from '../types/logistics';
import { CourierStatusLabel } from './StatusIndicator';

interface CityRouteMapProps {
  branches?: Branch[];
  couriers: Courier[];
  routes: DeliveryRoute[];
  shipments: Shipment[];
  onSelectShipment?: (shipmentId: string) => void;
  onNavigateRoutes?: () => void;
}

const ROUTE_COLORS: Record<string, string> = {
  'r-1': '#0284c7',
  'r-2': '#d97706',
  'r-3': '#0f766e',
  'r-4': '#475569',
};

export function CityRouteMap({
  branches = [],
  couriers,
  routes,
  shipments,
  onSelectShipment,
  onNavigateRoutes,
}: CityRouteMapProps) {
  const [selectedRouteId, setSelectedRouteId] = useState<string>('all');
  const [focusedStop, setFocusedStop] = useState<{
    stop: RouteStop;
    route: DeliveryRoute;
    courier?: Courier;
  } | null>(null);

  const mapConfig = getMapConfigStatus();

  const visibleRoutes =
    selectedRouteId === 'all'
      ? routes
      : routes.filter((r) => r.id === selectedRouteId);

  const visibleCouriers =
    selectedRouteId === 'all'
      ? couriers
      : couriers.filter((c) => c.routeId === selectedRouteId);

  return (
    <section
      aria-label="Sunport Metro Planned Route & Dispatch Map"
      className="card p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-ink-900">
              Sunport Metro Route & Branch Map
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 text-ink-700 rounded-md border border-line">
              {mapConfig.modeLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Planned route stops & estimated progress (no live GPS or live traffic feeds) · Click any stop to inspect
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter map by route"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            aria-pressed={selectedRouteId === 'all'}
            onClick={() => {
              setSelectedRouteId('all');
              setFocusedStop(null);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-500 ${
              selectedRouteId === 'all'
                ? 'bg-white text-ink-900 shadow-xs'
                : 'text-slate-600 hover:text-ink-900'
            }`}
          >
            All Routes
          </button>
          {routes.map((route) => {
            const courier = couriers.find((c) => c.id === route.courierId);
            return (
              <button
                key={route.id}
                type="button"
                    aria-pressed={selectedRouteId === route.id}
                onClick={() => {
                  setSelectedRouteId(route.id);
                  setFocusedStop(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-500 ${
                  selectedRouteId === route.id
                    ? 'bg-white text-ink-900 shadow-xs'
                    : 'text-slate-600 hover:text-ink-900'
                }`}
              >
                {courier ? courier.name.split(' ')[0] : route.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Vector City Map Canvas */}
      <div className="relative w-full aspect-[16/9] min-h-[300px] bg-canvas border border-line rounded-lg overflow-hidden">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          role="img"
          aria-label="Simulated Sunport Metro map showing Sahara branches, planned stops, and estimated courier positions"
        >
          <defs>
            <pattern id="cityGrid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.35"
              />
            </pattern>
          </defs>

          <rect width="100" height="100" fill="#f8fafc" />
          <rect width="100" height="100" fill="url(#cityGrid)" />

          {/* Harbor coastline & river */}
          <path
            d="M 78 0 C 86 22, 92 44, 88 72 C 86 85, 83 94, 82 100 L 100 100 L 100 0 Z"
            fill="#e0f2fe"
            opacity="0.7"
          />
          <path
            d="M 0 64 Q 35 60 60 66 T 89 62"
            fill="none"
            stroke="#bae6fd"
            strokeWidth="1.6"
          />

          {/* Major City Arterials */}
          <line x1="0" y1="36" x2="88" y2="36" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="0" y1="54" x2="90" y2="54" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="28" y1="0" x2="28" y2="100" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="56" y1="0" x2="56" y2="100" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="12" y1="14" x2="84" y2="86" stroke="#e2e8f0" strokeWidth="0.8" />

          {/* District labels */}
          {CITY_DISTRICTS.map((d) => (
            <text
              key={d.id}
              x={d.x}
              y={d.y}
              fill="#94a3b8"
              fontSize="2.6"
              fontWeight="600"
              letterSpacing="0.06em"
              textAnchor="middle"
              style={{ userSelect: 'none' }}
            >
              {d.name.toUpperCase()}
            </text>
          ))}

          {/* Route Polylines */}
          {visibleRoutes.map((route) => {
            const courier = couriers.find((c) => c.id === route.courierId);
            const originBranch =
              branches.find((b) => b.id === route.branchId) || branches[0];
            const originCoords = originBranch?.coordinates || { x: 28, y: 56 };
            const isDelayed = courier?.status === 'Delayed';
            const color = isDelayed ? '#dc2626' : ROUTE_COLORS[route.id] || '#0f172a';
            const pts = [
              `${originCoords.x},${originCoords.y}`,
              ...route.stops.map((st) => `${st.coordinates.x},${st.coordinates.y}`),
            ].join(' ');

            return (
              <polyline
                key={route.id}
                points={pts}
                fill="none"
                stroke={color}
                strokeWidth={selectedRouteId === route.id ? '1.1' : '0.75'}
                strokeDasharray={isDelayed ? '2 1.2' : route.id === 'r-3' ? '1.4 1.2' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={0.85}
              />
            );
          })}

          {/* Route Stops */}
          {visibleRoutes.map((route) => {
            const courier = couriers.find((c) => c.id === route.courierId);
            const baseColor = ROUTE_COLORS[route.id] || '#0f172a';
            return route.stops.map((stop) => {
              const isSelected = focusedStop?.stop.id === stop.id;
              const fill =
                stop.status === 'Completed'
                  ? '#16a34a'
                  : stop.status === 'Delayed' || stop.scheduleStatus === 'At risk'
                    ? '#dc2626'
                    : stop.status === 'In progress'
                      ? '#d97706'
                      : baseColor;

              return (
                <g
                  key={stop.id}
                  transform={`translate(${stop.coordinates.x}, ${stop.coordinates.y})`}
                  onClick={() => setFocusedStop({ stop, route, courier })}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Stop ${stop.sequence}: ${stop.address} (${stop.status})`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setFocusedStop({ stop, route, courier });
                    }
                  }}
                >
                  {isSelected && (
                    <circle r="4.2" fill="none" stroke="#0f172a" strokeWidth="0.6" />
                  )}
                  <circle
                    r="2.4"
                    fill={fill}
                    stroke="#ffffff"
                    strokeWidth="0.65"
                  />
                  <text
                    y="0.85"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="2.2"
                    fontWeight="700"
                  >
                    {stop.sequence}
                  </text>
                </g>
              );
            });
          })}

          {/* Saved Business Branches */}
          {branches.map((branch) => (
            <g
              key={branch.id}
              transform={`translate(${branch.coordinates.x}, ${branch.coordinates.y})`}
            >
              <rect
                x="-2.8"
                y="-2.8"
                width="5.6"
                height="5.6"
                rx="1"
                fill="#0f172a"
                stroke="#ffffff"
                strokeWidth="0.65"
              />
              <text
                y="0.85"
                textAnchor="middle"
                fill="#fbbf24"
                fontSize="2.3"
                fontWeight="700"
              >
                B
              </text>
              <text
                y="5.8"
                textAnchor="middle"
                fill="#0f172a"
                fontSize="2.1"
                fontWeight="700"
              >
                {branch.name}
              </text>
            </g>
          ))}

          {/* Estimated Courier Positions (non-live) */}
          {visibleCouriers.map((courier) => {
            const isDelayed = courier.status === 'Delayed';
            const routeColor = isDelayed
              ? '#dc2626'
              : ROUTE_COLORS[courier.routeId] || '#0f172a';
            const firstName = courier.name.split(' ')[0];
            return (
              <g
                key={courier.id}
                transform={`translate(${courier.position.x}, ${courier.position.y})`}
                onClick={() => setSelectedRouteId(courier.routeId)}
                className="cursor-pointer"
              >
                <rect
                  x="-3.2"
                  y="-2.4"
                  width="6.4"
                  height="4.8"
                  rx="1"
                  fill="#ffffff"
                  stroke={routeColor}
                  strokeWidth="0.8"
                />
                <circle r="1.1" fill={routeColor} />
                <text
                  y="-3.8"
                  textAnchor="middle"
                  fill="#0f172a"
                  fontSize="2.3"
                  fontWeight="700"
                >
                  {firstName}
                </text>
              </g>
            );
          })}
        </svg>

      </div>

        {/* Legend Strip */}
        <div aria-label="Map symbol legend" className="bg-canvas border border-line rounded-lg p-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-ink-700">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
            <Building2 className="w-3 h-3 text-ink-900" aria-hidden="true" />
            Branch ({branches.length})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" aria-hidden="true" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" aria-hidden="true" />
            In progress
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" aria-hidden="true" />
            At risk / Delayed
          </span>
          <span className="inline-flex items-center gap-1">
            <Navigation className="w-3 h-3 text-ink-700" aria-hidden="true" />
            Est. courier point
          </span>
        </div>

      <div aria-label="Route line legend" className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-ink-700">
        {visibleRoutes.map((route) => {
          const delayed = couriers.find((c) => c.id === route.courierId)?.status === 'Delayed';
          return <span key={route.id} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block w-5 border-t-2" style={{ borderColor: delayed ? '#dc2626' : ROUTE_COLORS[route.id] || '#0f172a', borderStyle: delayed || route.id === 'r-3' ? 'dashed' : 'solid' }} />{route.name}{delayed ? ' (delayed)' : ''}</span>;
        })}
        <p className="w-full text-slate-500">Numbered circles show the delivery sequence. Pending stops use their route color; courier points are estimated.</p>
      </div>

      {/* Selected Stop Inspector or Courier Summary Strip */}
      {focusedStop ? (
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-semibold text-ink-900">
                Stop #{focusedStop.stop.sequence} · {focusedStop.stop.address} ({focusedStop.stop.district})
              </div>
              <div className="text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                <span>Route: {focusedStop.route.name}</span>
                <span aria-hidden="true">·</span>
                <span>Courier: {focusedStop.courier?.name || 'Unassigned'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  Est. ETA: {focusedStop.stop.revisedEta || focusedStop.stop.plannedEta}
                </span>
                <span aria-hidden="true">·</span>
                <span>Status: {focusedStop.stop.status}</span>
              </div>
              {focusedStop.stop.shipmentIds.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {focusedStop.stop.shipmentIds.map((id) => {
                    const ship = shipments.find((s) => s.id === id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectShipment?.(id)}
                        className="font-mono text-xs text-ink-900 underline decoration-slate-300 hover:decoration-slate-900 focus-visible:outline-2 focus-visible:outline-signal-500 rounded-xs"
                      >
                        {id} {ship ? `(${ship.recipientName})` : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFocusedStop(null)}
            className="text-xs font-medium text-slate-600 hover:text-ink-900 whitespace-nowrap"
          >
            Clear selection
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {couriers.map((courier) => {
            const route = routes.find((r) => r.id === courier.routeId);
            const totalStops = route?.stops.length || 0;
            return (
              <button
                key={courier.id}
                type="button"
                onClick={() => {
                  setSelectedRouteId(courier.routeId);
                }}
                className={`text-left p-2.5 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-signal-500 ${
                  selectedRouteId === courier.routeId
                    ? 'border-slate-900 bg-canvas'
                    : 'border-line hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-900 truncate">
                    {courier.name}
                  </span>
                  <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <CourierStatusLabel status={courier.status} />
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {courier.completedStops}/{totalStops} stops
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {onNavigateRoutes && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onNavigateRoutes}
            className="text-xs font-medium text-ink-700 hover:text-ink-900 underline underline-offset-4"
          >
            Open Routes & Dispatch Planner
          </button>
        </div>
      )}
    </section>
  );
}

/**
 * Interactive simulated map pin picker used when creating/editing a branch or shipment destination.
 */
export function DestinationPickerMap({
  originCoords,
  originLabel,
  selectedCoords,
  onPickCoords,
}: {
  originCoords?: Coordinates;
  originLabel?: string;
  selectedCoords: Coordinates;
  onPickCoords: (coords: Coordinates, suggestedDistrictAddress?: string) => void;
}) {
  const latLng = gridToLatLng(selectedCoords);
  const mapCfg = getMapConfigStatus();

  return (
    <div className="border border-line rounded-lg p-3 bg-canvas space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-800">
          Interactive Location Picker ({mapCfg.modeLabel})
        </span>
        <span className="font-mono text-slate-500">
          {latLng.lat}, {latLng.lng}
        </span>
      </div>

      <div className="relative w-full h-40 bg-white border border-line rounded-md overflow-hidden">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.max(
              6,
              Math.min(94, Math.round(((e.clientX - rect.left) / rect.width) * 100))
            );
            const y = Math.max(
              8,
              Math.min(92, Math.round(((e.clientY - rect.top) / rect.height) * 100))
            );
            onPickCoords({ x, y });
          }}
          className="w-full h-full cursor-crosshair block"
          role="img"
          aria-label="Click anywhere on Sunport grid to set pin coordinates"
        >
          <rect width="100" height="100" fill="#f8fafc" />
          <line x1="0" y1="36" x2="88" y2="36" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="0" y1="54" x2="90" y2="54" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="28" y1="0" x2="28" y2="100" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="56" y1="0" x2="56" y2="100" stroke="#cbd5e1" strokeWidth="0.9" />
          <path
            d="M 78 0 C 86 22, 92 44, 88 72 L 100 100 L 100 0 Z"
            fill="#e0f2fe"
            opacity="0.7"
          />

          {CITY_DISTRICTS.map((d) => (
            <text
              key={d.id}
              x={d.x}
              y={d.y}
              fill="#94a3b8"
              fontSize="3.1"
              fontWeight="600"
              textAnchor="middle"
              style={{ pointerEvents: 'none' }}
            >
              {d.name.toUpperCase()}
            </text>
          ))}

          {originCoords && (
            <>
              <line
                x1={originCoords.x}
                y1={originCoords.y}
                x2={selectedCoords.x}
                y2={selectedCoords.y}
                stroke="#d97706"
                strokeWidth="1.1"
                strokeDasharray="2 1.5"
              />
              <g transform={`translate(${originCoords.x}, ${originCoords.y})`}>
                <rect
                  x="-3"
                  y="-3"
                  width="6"
                  height="6"
                  rx="1"
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth="0.7"
                />
                <text
                  y="1"
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize="2.7"
                  fontWeight="700"
                >
                  B
                </text>
              </g>
            </>
          )}

          <g transform={`translate(${selectedCoords.x}, ${selectedCoords.y})`}>
            <circle r="4.5" fill="#d97706" fillOpacity="0.22" />
            <circle r="2.6" fill="#d97706" stroke="#ffffff" strokeWidth="0.8" />
          </g>
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          Click anywhere on the grid to position the pin{originLabel ? ` relative to ${originLabel}` : ''}.
        </span>
        <div className="flex flex-wrap gap-1">
          {CITY_DISTRICTS.slice(0, 4).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onPickCoords({ x: d.x, y: d.y }, `${120 + d.x} ${d.name} Way`)}
              className="px-2 py-0.5 bg-white border border-line rounded-sm hover:bg-slate-100 text-ink-700"
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
