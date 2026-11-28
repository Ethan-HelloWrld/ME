import { useState } from 'react';
import {
  ArrowRight,
  Barcode,
  CheckCircle2,
  Package,
  Truck,
  Warehouse,
} from 'lucide-react';
import { Courier, Shipment } from '../types/logistics';
import { ParcelStatusLabel } from './StatusIndicator';

interface WarehouseViewProps {
  shipments: Shipment[];
  couriers: Courier[];
  onScanParcel: (shipmentId: string, stage: 'At warehouse' | 'Sorted') => void;
  onAssignToRoute: (shipmentId: string, courierId: string) => void;
  onSelectShipment: (shipmentId: string) => void;
  highlightId?: string | null;
}

export function WarehouseView({
  shipments,
  couriers,
  onScanParcel,
  onAssignToRoute,
  onSelectShipment,
  highlightId,
}: WarehouseViewProps) {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [selectedCouriers, setSelectedCouriers] = useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = useState<
    | { type: 'scan'; shipment: Shipment; stage: 'At warehouse' | 'Sorted' }
    | { type: 'assign'; shipment: Shipment; courierId: string; courierName: string }
    | null
  >(null);

  const incoming = shipments.filter((s) => s.status === 'Created');
  const waitingSort = shipments.filter((s) => s.status === 'At warehouse');
  const sortedReady = shipments.filter((s) => s.status === 'Sorted');
  const assignedOnRoad = shipments.filter(
    (s) => s.status === 'Out for delivery' || s.status === 'Rescheduled'
  );

  const defaultCourierId =
    couriers.find((c) => c.status === 'At hub')?.id || couriers[0]?.id || '';

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    const match = shipments.find(
      (s) => s.trackingNumber.toLowerCase() === code.toLowerCase()
    );
    if (!match) {
      setScanFeedback(`No parcel found matching "${code}".`);
      return;
    }
    if (match.status === 'Created') {
      setPendingAction({ type: 'scan', shipment: match, stage: 'At warehouse' });
      setBarcodeInput('');
      return;
    }
    if (match.status === 'At warehouse') {
      setPendingAction({ type: 'scan', shipment: match, stage: 'Sorted' });
      setBarcodeInput('');
      return;
    }
    setScanFeedback(`${match.trackingNumber} is already at stage "${match.status}".`);
  };

  const handleConfirmPending = () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'scan') {
      onScanParcel(pendingAction.shipment.id, pendingAction.stage);
      setScanFeedback(
        pendingAction.stage === 'At warehouse'
          ? `Confirmed intake scan for ${pendingAction.shipment.trackingNumber} into Dock 1.`
          : `Confirmed sorting ${pendingAction.shipment.trackingNumber} into staging bay.`
      );
    } else {
      onAssignToRoute(pendingAction.shipment.id, pendingAction.courierId);
      setScanFeedback(
        `Confirmed dispatch of ${pendingAction.shipment.trackingNumber} to ${pendingAction.courierName}.`
      );
    }
    setPendingAction(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Scanner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Warehouse & Branch Staging
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Check in branch shipments, sort by district bay, and assign to courier routes (QR scan transfers custody)
          </p>
        </div>

        <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2">
          <div className="relative">
            <Barcode
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan tracking # (e.g. SD-2026-1049)"
              aria-label="Barcode scanner input"
              className="w-64 pl-9 pr-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-2 focus:outline-slate-900"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            Process Scan
          </button>
        </form>
      </div>

      {pendingAction && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-900">
            {pendingAction.type === 'scan' ? (
              <>
                Confirm updating <strong className="font-mono">{pendingAction.shipment.trackingNumber}</strong> to{' '}
                <strong>{pendingAction.stage}</strong>?
              </>
            ) : (
              <>
                Confirm dispatching <strong className="font-mono">{pendingAction.shipment.trackingNumber}</strong> onto{' '}
                <strong>{pendingAction.courierName}</strong>’s active route?
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmPending}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
            >
              Confirm Action
            </button>
          </div>
        </div>
      )}

      {scanFeedback && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg flex items-center justify-between gap-4">
          <span>{scanFeedback}</span>
          <button
            type="button"
            onClick={() => setScanFeedback(null)}
            className="text-slate-300 hover:text-white underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Stage Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Incoming (Created)</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {incoming.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Waiting to sort</div>
          <div className="text-2xl font-bold font-mono text-sky-700 tabular-nums mt-1">
            {waitingSort.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Sorted & staged</div>
          <div className="text-2xl font-bold font-mono text-indigo-700 tabular-nums mt-1">
            {sortedReady.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Assigned to routes</div>
          <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
            {assignedOnRoad.length}
          </div>
        </div>
      </div>

      {/* 3-Stage Warehouse Processing Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Stage 1: Incoming Parcels */}
        <section
          data-guide-target="warehouse-incoming-section"
          className={`bg-white border border-slate-200 rounded-xl p-5 space-y-4 ${
            highlightId === 'warehouse-incoming-section' ? 'guide-highlight-ring' : ''
          }`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                1. Incoming Parcels
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {incoming.length}
            </span>
          </div>

          {incoming.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              All manifested parcels have been checked into the hub.
            </p>
          ) : (
            <ul className="space-y-3">
              {incoming.map((item, idx) => (
                <li
                  key={item.id}
                  className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectShipment(item.id)}
                      className="font-mono text-xs font-semibold text-slate-900 underline decoration-slate-300 hover:decoration-slate-900"
                    >
                      {item.trackingNumber}
                    </button>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {item.weightKg.toFixed(1)} kg
                    </span>
                  </div>
                  <div className="text-xs">
                    <div className="font-medium text-slate-900">{item.parcelDescription}</div>
                    <div className="text-slate-500 mt-0.5">
                      From {item.branchName} → {item.recipientName} · {item.deliveryAddress}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-guide-target={idx === 0 ? 'warehouse-scan-btn' : undefined}
                    onClick={() =>
                      setPendingAction({
                        type: 'scan',
                        shipment: item,
                        stage: 'At warehouse',
                      })
                    }
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors ${
                      idx === 0 && highlightId === 'warehouse-scan-btn'
                        ? 'guide-highlight-ring'
                        : ''
                    }`}
                  >
                    <Barcode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scan into Warehouse</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Stage 2: Waiting to Sort */}
        <section
          data-guide-target="warehouse-sort-section"
          className={`bg-white border border-slate-200 rounded-xl p-5 space-y-4 ${
            highlightId === 'warehouse-sort-section' ? 'guide-highlight-ring' : ''
          }`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                2. Waiting to Sort
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {waitingSort.length}
            </span>
          </div>

          {waitingSort.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No parcels waiting at intake docks.
            </p>
          ) : (
            <ul className="space-y-3">
              {waitingSort.map((item) => (
                <li
                  key={item.id}
                  className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectShipment(item.id)}
                      className="font-mono text-xs font-semibold text-slate-900 underline decoration-slate-300 hover:decoration-slate-900"
                    >
                      {item.trackingNumber}
                    </button>
                    <span className="text-[11px] font-mono text-sky-700">
                      {item.warehouseZone || 'Intake'}
                    </span>
                  </div>
                  <div className="text-xs">
                    <div className="font-medium text-slate-900">{item.parcelDescription}</div>
                    <div className="text-slate-500 mt-0.5">
                      {item.deliveryAddress} · Window {item.deliveryWindow}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAction({
                        type: 'scan',
                        shipment: item,
                        stage: 'Sorted',
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                    <span>Sort & Stage in Bay</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Stage 3: Sorted & Assign to Route */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                3. Sorted & Route Assignment
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {sortedReady.length}
            </span>
          </div>

          {sortedReady.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              All sorted parcels have been dispatched to courier routes.
            </p>
          ) : (
            <ul className="space-y-3">
              {sortedReady.map((item) => {
                const chosenCourier = selectedCouriers[item.id] || defaultCourierId;
                return (
                  <li
                    key={item.id}
                    className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectShipment(item.id)}
                        className="font-mono text-xs font-semibold text-slate-900 underline decoration-slate-300 hover:decoration-slate-900"
                      >
                        {item.trackingNumber}
                      </button>
                      <span className="text-[11px] font-mono text-indigo-700">
                        {item.warehouseZone || 'Staged'}
                      </span>
                    </div>
                    <div className="text-xs">
                      <div className="font-medium text-slate-900">{item.parcelDescription}</div>
                      <div className="text-slate-500 mt-0.5">
                        {item.recipientName} · {item.deliveryAddress}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Assign courier for ${item.trackingNumber}`}
                        value={chosenCourier}
                        onChange={(e) =>
                          setSelectedCouriers({
                            ...selectedCouriers,
                            [item.id]: e.target.value,
                          })
                        }
                        className="flex-1 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-2 focus:outline-slate-900"
                      >
                        {couriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.status})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const targetCourier = couriers.find((c) => c.id === chosenCourier);
                          setPendingAction({
                            type: 'assign',
                            shipment: item,
                            courierId: chosenCourier,
                            courierName: targetCourier?.name || 'Courier',
                          });
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 rounded-md hover:bg-amber-700 whitespace-nowrap"
                      >
                        <span>Dispatch</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Compact overview of parcels currently assigned to routes */}
          <div className="pt-3 border-t border-slate-100">
            <div className="text-[11px] font-semibold text-slate-500 mb-2">
              Recently assigned to active routes ({assignedOnRoad.length})
            </div>
            <ul className="space-y-1.5 max-h-40 overflow-y-auto">
              {assignedOnRoad.slice(0, 6).map((sh) => (
                <li
                  key={sh.id}
                  className="flex items-center justify-between text-xs py-1"
                >
                  <button
                    type="button"
                    onClick={() => onSelectShipment(sh.id)}
                    className="font-mono text-slate-700 hover:text-slate-900 underline decoration-slate-200"
                  >
                    {sh.trackingNumber}
                  </button>
                  <ParcelStatusLabel status={sh.status} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
