import type { NavSection } from '../types/logistics';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  Edit3,
  Lock,
  MapPin,
  PackagePlus,
  Printer,
  QrCode,
  Search,
  User,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  estimateCoordinatesForAddress,
  estimatePointToPoint,
  getMapConfigStatus,
} from '../services/mapProvider';
import {
  Branch,
  Coordinates,
  Courier,
  CreateShipmentInput,
  NotificationRecord,
  Shipment,
  UpdateShipmentInput,
} from '../types/logistics';
import { DestinationPickerMap } from './CityRouteMap';
import { ParcelStatusLabel, UrgencyLabel } from './StatusIndicator';

interface ShipmentsViewProps {
  onNavigate: (section: NavSection) => void;
  initialStatusFilter?: StatusFilter;
  shipments: Shipment[];
  branches: Branch[];
  couriers: Courier[];
  notificationsLog?: NotificationRecord[];
  defaultBranchId?: string;
  teamActorName?: string;
  selectedShipmentId: string | null;
  onSelectShipment: (id: string | null) => void;
  onCreateShipment: (input: CreateShipmentInput) => Shipment;
  onEditShipment: (
    shipmentId: string,
    updates: UpdateShipmentInput
  ) => { updated: boolean; reason?: string };
  openCreateModalTrigger: number;
  highlightId?: string | null;
}

export type StatusFilter = 'all' | 'in-transit' | 'warehouse' | 'delivered' | 'exceptions';

export function ShipmentsView({
  onNavigate,
  initialStatusFilter = 'all',
  shipments,
  branches,
  couriers,
  notificationsLog = [],
  defaultBranchId,
  teamActorName = 'Sahara Deliveries Team',
  selectedShipmentId,
  onSelectShipment,
  onCreateShipment,
  onEditShipment,
  openCreateModalTrigger,
  highlightId,
}: ShipmentsViewProps) {
  const detailsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!selectedShipmentId) return;
    const frame = window.requestAnimationFrame(() => {
      detailsRef.current?.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 1279px)').matches) {
        detailsRef.current?.scrollIntoView({ block: 'start' });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedShipmentId]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatusFilter);
  useEffect(() => { setStatusFilter(initialStatusFilter); }, [initialStatusFilter]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShipmentId, setEditingShipmentId] = useState<string | null>(null);
  const [modalStep, setModalStep] = useState<'edit' | 'review' | 'done'>('edit');
  const [createdReceipt, setCreatedReceipt] = useState<Shipment | null>(null);
  const [editErrorNotice, setEditErrorNotice] = useState<string | null>(null);

  const initialBranch =
    branches.find((b) => b.id === defaultBranchId) || branches[0];

  const [formState, setFormState] = useState<CreateShipmentInput>({
    branchId: initialBranch?.id || 'br-central',
    senderName: teamActorName,
    recipientName: '',
    recipientEmail: '',
    deliveryAddress: '',
    parcelDescription: '',
    weightKg: 2.0,
    deliveryDate: '2026-11-26',
    deliveryWindow: '12:00–15:00',
    deliveryNotes: '',
    urgency: 'Standard',
    bufferMinutes: initialBranch?.defaultBufferMinutes ?? getMapConfigStatus().defaultBufferMinutes,
    coordinates: { x: 58, y: 44 },
  });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateModalTrigger > 0) {
      const b = branches.find((br) => br.id === defaultBranchId) || branches[0];
      setEditingShipmentId(null);
      setFormState({
        branchId: b?.id || 'br-central',
        senderName: teamActorName,
        recipientName: '',
        recipientEmail: '',
        deliveryAddress: '',
        parcelDescription: '',
        weightKg: 2.0,
        deliveryDate: '2026-11-26',
        deliveryWindow: '12:00–15:00',
        deliveryNotes: '',
        urgency: 'Standard',
        bufferMinutes: b?.defaultBufferMinutes ?? 12,
        coordinates: { x: 58, y: 44 },
      });
      setIsModalOpen(true);
      setModalStep('edit');
      setCreatedReceipt(null);
      setFormError(null);
    }
  }, [openCreateModalTrigger, branches, defaultBranchId, teamActorName]);

  const selectedFormBranch =
    branches.find((b) => b.id === formState.branchId) || branches[0];
  const destCoords: Coordinates =
    formState.coordinates ||
    estimateCoordinatesForAddress(formState.deliveryAddress || 'Sunport');
  const routeEstimate = selectedFormBranch
    ? estimatePointToPoint(
        selectedFormBranch.coordinates,
        destCoords,
        formState.bufferMinutes
      )
    : { distanceKm: 4.0, travelMinutes: 14, bufferMinutes: 12, totalMinutes: 26 };

  const openCreateForm = () => {
    const b = branches.find((br) => br.id === defaultBranchId) || branches[0];
    setEditingShipmentId(null);
    setFormState({
      branchId: b?.id || 'br-central',
      senderName: teamActorName,
      recipientName: '',
      recipientEmail: '',
      deliveryAddress: '',
      parcelDescription: '',
      weightKg: 2.0,
      deliveryDate: '2026-11-26',
      deliveryWindow: '12:00–15:00',
      deliveryNotes: '',
      urgency: 'Standard',
      bufferMinutes: b?.defaultBufferMinutes ?? 12,
      coordinates: { x: 58, y: 44 },
    });
    setIsModalOpen(true);
    setModalStep('edit');
    setCreatedReceipt(null);
    setFormError(null);
  };

  const openEditForm = (shipment: Shipment) => {
    if (shipment.custodyLocked) {
      setEditErrorNotice(
        `Cannot edit ${shipment.trackingNumber}: courier QR pickup scan already locked shipment details.`
      );
      return;
    }
    setEditErrorNotice(null);
    setEditingShipmentId(shipment.id);
    setFormState({
      branchId: shipment.branchId,
      senderName: shipment.senderName,
      recipientName: shipment.recipientName,
      recipientEmail: shipment.recipientEmail || '',
      deliveryAddress: shipment.deliveryAddress,
      parcelDescription: shipment.parcelDescription,
      weightKg: shipment.weightKg,
      deliveryDate: shipment.deliveryDate,
      deliveryWindow: shipment.deliveryWindow,
      deliveryNotes: shipment.deliveryNotes || '',
      urgency: shipment.urgency,
      bufferMinutes: shipment.bufferMinutes,
      coordinates: shipment.coordinates,
    });
    setIsModalOpen(true);
    setModalStep('edit');
    setCreatedReceipt(null);
    setFormError(null);
  };

  const filteredShipments = shipments.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.trackingNumber.toLowerCase().includes(q) ||
      s.branchName.toLowerCase().includes(q) ||
      s.recipientName.toLowerCase().includes(q) ||
      s.deliveryAddress.toLowerCase().includes(q) ||
      s.parcelDescription.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (statusFilter === 'in-transit') {
      return s.status === 'Out for delivery' || s.status === 'Rescheduled';
    }
    if (statusFilter === 'warehouse') {
      return (
        s.status === 'Created' || s.status === 'At warehouse' || s.status === 'Sorted'
      );
    }
    if (statusFilter === 'delivered') {
      return s.status === 'Delivered';
    }
    if (statusFilter === 'exceptions') {
      return s.status === 'Delayed' || s.status === 'Failed';
    }
    return true;
  });

  const selectedShipment = shipments.find((s) => s.id === selectedShipmentId) || null;
  const assignedCourier = selectedShipment?.assignedCourierId
    ? couriers.find((c) => c.id === selectedShipment.assignedCourierId)
    : null;
  const selectedNotifications = selectedShipment
    ? notificationsLog.filter((n) => n.shipmentId === selectedShipment.id)
    : [];

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !formState.branchId ||
      !formState.recipientName.trim() ||
      !formState.deliveryAddress.trim() ||
      !formState.parcelDescription.trim() ||
      !formState.weightKg ||
      formState.weightKg <= 0
    ) {
      setFormError('Please select a branch and fill in all required destination and parcel fields.');
      return;
    }
    setFormError(null);
    setModalStep('review');
  };

  const handleConfirmAction = () => {
    if (editingShipmentId) {
      const res = onEditShipment(editingShipmentId, {
        branchId: formState.branchId,
        recipientName: formState.recipientName,
        recipientEmail: formState.recipientEmail,
        deliveryAddress: formState.deliveryAddress,
        parcelDescription: formState.parcelDescription,
        weightKg: formState.weightKg,
        deliveryDate: formState.deliveryDate,
        deliveryWindow: formState.deliveryWindow,
        deliveryNotes: formState.deliveryNotes,
        urgency: formState.urgency,
        bufferMinutes: formState.bufferMinutes,
        coordinates: formState.coordinates,
      });
      if (!res.updated) {
        setFormError(res.reason || 'Unable to edit shipment.');
        setModalStep('edit');
        return;
      }
      setIsModalOpen(false);
      setEditingShipmentId(null);
      return;
    }

    const created = onCreateShipment(formState);
    setCreatedReceipt(created);
    setModalStep('done');
    onSelectShipment(created.id);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900 tracking-tight">Shipments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Register parcels, check delivery progress, and inspect custody or proof of delivery.
          </p>
        </div>

        <button
          type="button"
          data-guide-target="btn-new-shipment"
          onClick={openCreateForm}
          className={`btn-primary shrink-0 ${
            highlightId === 'btn-new-shipment' ? 'guide-highlight-ring' : ''
          }`}
        >
          <PackagePlus className="w-4 h-4" aria-hidden="true" />
          <span>New Shipment</span>
        </button>
      </div>

      {editErrorNotice && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800 flex items-center justify-between gap-3">
          <span>{editErrorNotice}</span>
          <button
            type="button"
            onClick={() => setEditErrorNotice(null)}
            className="underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="rounded-lg border-l-4 border-signal-500 bg-signal-100 px-4 py-3 text-sm text-ink-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><strong>Ready for intake?</strong><p className="mt-1 text-xs text-ink-700">New parcels go to Warehouse for receiving and sorting.</p></div>
          <button type="button" onClick={() => onNavigate('warehouse')} className="btn-secondary btn-sm">Open Warehouse</button>
        </div>
      </div>

      {/* Search + Segmented Filters */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[240px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tracking number, branch, recipient, address, or contents"
            aria-label="Search shipments"
            className="w-full pl-9 pr-3 py-2 text-sm text-ink-900 bg-canvas border border-line rounded-lg focus:bg-white focus:outline-2 focus:outline-signal-500"
          />
        </div>

        <div
          role="group"
          aria-label="Filter shipments by status"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {(
            [
              { id: 'all', label: `All (${shipments.length})` },
              {
                id: 'in-transit',
                label: `On the road (${
                  shipments.filter(
                    (s) => s.status === 'Out for delivery' || s.status === 'Rescheduled'
                  ).length
                })`,
              },
              {
                id: 'warehouse',
                label: `Before dispatch (${
                  shipments.filter(
                    (s) =>
                      s.status === 'Created' ||
                      s.status === 'At warehouse' ||
                      s.status === 'Sorted'
                  ).length
                })`,
              },
              {
                id: 'delivered',
                label: `Delivered (${
                  shipments.filter((s) => s.status === 'Delivered').length
                })`,
              },
              {
                id: 'exceptions',
                label: `Needs attention (${
                  shipments.filter(
                    (s) => s.status === 'Delayed' || s.status === 'Failed'
                  ).length
                })`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-ink-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-ink-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-700" role="status">
        <span>Showing <strong>{filteredShipments.length}</strong> of {shipments.length} shipments</span>
        {(searchQuery || statusFilter !== 'all') && (
          <button type="button" onClick={() => { setSearchQuery(''); setStatusFilter('all'); }} className="font-semibold underline underline-offset-4">Clear all filters</button>
        )}
      </div>

      {/* Main Split: Shipments Table + Detail Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            selectedShipment ? 'xl:col-span-7' : 'xl:col-span-12'
          } card overflow-hidden`}
        >
          {filteredShipments.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-ink-900">
                No shipments match your filter
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing the search query or switching back to All shipments.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium text-ink-900 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Shipment results; scroll horizontally for all columns">
              <table className="w-full min-w-[760px] text-left border-collapse">
                <caption className="text-left px-4 py-3 text-sm font-semibold text-ink-900 border-b border-line">Shipments <span className="font-normal text-xs text-slate-500">— select a row for details</span></caption>
                <thead>
                  <tr className="border-b border-line bg-canvas text-[11px] font-semibold text-slate-500">
                    <th scope="col" className="py-2.5 px-4">Tracking #</th>
                    <th scope="col" className="py-2.5 px-4">Status</th>
                    <th scope="col" className="py-2.5 px-3">Recipient & Address</th>
                    <th scope="col" className="py-2.5 px-3">Origin Branch</th>
                    <th scope="col" className="py-2.5 px-3" title="ETA means estimated time of arrival.">Delivery window / ETA</th>
                    <th scope="col" className="py-2.5 px-3" title="A courier pickup scan locks shipment details.">Edit access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredShipments.map((s) => {
                    const isSelected = selectedShipment?.id === s.id;
                    return (
                      <tr
                        key={s.id}
                        onClick={() => onSelectShipment(s.id)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectShipment(s.id);
                          }
                        }}
                        className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-signal-500 ${
                          isSelected ? 'bg-amber-50/70' : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono font-semibold text-ink-900 whitespace-nowrap">
                          {s.trackingNumber}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap"><ParcelStatusLabel pill status={s.status} /></td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-ink-900">{s.recipientName}</div>
                          <div className="text-slate-500 truncate max-w-[190px]">
                            {s.deliveryAddress}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-ink-700">
                          <div className="truncate max-w-[140px]">{s.branchName}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                            {s.parcelDescription}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-ink-700 whitespace-nowrap tabular-nums">
                          <div>{s.deliveryWindow}</div>
                          <div className="text-[11px] text-slate-500">ETA {s.eta}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {s.custodyLocked ? (
                            <span className="badge-neutral">
                              <Lock className="w-3 h-3 text-amber-600" aria-hidden="true" />
                              Courier custody
                            </span>
                          ) : (
                            <span className="badge-success">
                              Editable
                            </span>
                          )}
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Shipment Details & Timeline Panel */}
        {selectedShipment && (
          <aside
            ref={detailsRef}
            tabIndex={-1}
            aria-label="Shipment Details"
            className="xl:col-span-5 min-w-0 card p-5 space-y-5 scroll-mt-32"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-bold font-mono text-ink-900">
                    {selectedShipment.trackingNumber}
                  </h2>
                  <UrgencyLabel urgency={selectedShipment.urgency} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                  <ParcelStatusLabel pill status={selectedShipment.status} />
                  {selectedShipment.custodyLocked ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                      <Lock className="w-3 h-3 text-amber-600" aria-hidden="true" />
                      Custody locked (courier scanned)
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditForm(selectedShipment)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md"
                    >
                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                      <span>Edit Shipment</span>
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectShipment(null)}
                aria-label="Close shipment details"
                className="inline-flex items-center gap-1.5 shrink-0 p-1.5 text-xs text-ink-700 rounded-md hover:bg-canvas"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" /><span>Back to list</span>
              </button>
            </div>

            <div className="rounded-lg bg-canvas p-3 text-xs leading-relaxed text-ink-700">
              <strong>Next step: </strong>
              {selectedShipment.status === 'Created' ? 'Receive this parcel in Warehouse.' : selectedShipment.status === 'At warehouse' ? 'Sort and stage this parcel in Warehouse.' : selectedShipment.status === 'Sorted' ? 'Choose a courier in Warehouse or plan a route in Fleet & Routes.' : selectedShipment.status === 'Delayed' || selectedShipment.status === 'Failed' ? 'Review the exception in Problems & Incidents.' : selectedShipment.status === 'Delivered' ? 'Review the delivery timeline and proof below.' : 'Monitor the delivery timeline; the courier records delivery from the mobile app.'}
            </div>

            <div className="flex flex-wrap gap-2">
              {['Created', 'At warehouse'].includes(selectedShipment.status) ? <button type="button" onClick={() => onNavigate('warehouse')} className="btn-primary btn-sm">Process in Warehouse</button> : ['Delayed', 'Failed'].includes(selectedShipment.status) ? <button type="button" onClick={() => onNavigate('problems')} className="btn-primary btn-sm">Review delivery problems</button> : <button type="button" onClick={() => onNavigate('routes')} className="btn-secondary btn-sm">View Fleet & Routes</button>}
            </div>

            {/* Origin Branch & Destination */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-400 font-medium">Origin Branch</div>
                <div className="text-ink-900 font-semibold mt-0.5 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>{selectedShipment.branchName}</span>
                </div>
                <div className="text-slate-600 mt-0.5">{selectedShipment.pickupAddress}</div>
              </div>
              <div>
                <div className="text-slate-400 font-medium">Recipient</div>
                <div className="text-ink-900 font-semibold mt-0.5">
                  {selectedShipment.recipientName}
                </div>
                <div className="text-slate-600 mt-0.5 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{selectedShipment.deliveryAddress}</span>
                </div>
              </div>
            </div>

            {/* Scannable QR Code Card */}
            <div className="p-3.5 rounded-lg bg-canvas border border-line flex items-center gap-4">
              <div className="bg-white p-2 rounded-md border border-line shrink-0">
                <QRCodeSVG
                  value={selectedShipment.qrPayload || selectedShipment.trackingNumber}
                  size={74}
                  level="M"
                />
              </div>
              <div className="text-xs space-y-1 min-w-0">
                <div className="font-semibold text-ink-900 inline-flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>Custody & Dispatch QR Code</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Couriers scan this QR code at branch pickup to accept custody and lock shipment details.
                </p>
                <div className="font-mono text-[11px] text-slate-500 truncate">
                  Receiver link: ?track={selectedShipment.trackingNumber}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100 text-xs">
              <div>
                <div className="text-slate-400">Window</div>
                <div className="font-mono font-medium text-ink-900 mt-0.5 tabular-nums">
                  {selectedShipment.deliveryWindow}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Est. Timing</div>
                <div className="font-mono font-medium text-ink-900 mt-0.5 tabular-nums">
                  {selectedShipment.eta}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Travel + Buffer</div>
                <div className="font-mono font-medium text-ink-900 mt-0.5 tabular-nums">
                  {selectedShipment.estimatedTravelMinutes}m + {selectedShipment.bufferMinutes}m
                </div>
              </div>
            </div>

            <div className="text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Contents & Weight</span>
                <span className="font-medium text-ink-900">
                  {selectedShipment.parcelDescription} ({selectedShipment.weightKg.toFixed(1)} kg)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Assigned courier</span>
                <span className="inline-flex items-center gap-1 font-medium text-ink-900">
                  <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {assignedCourier ? assignedCourier.name : 'Unassigned (Branch)'}
                </span>
              </div>
              {selectedShipment.deliveryNotes && (
                <div className="bg-canvas border border-line rounded-lg p-2.5 text-ink-700">
                  <span className="font-semibold text-ink-900">Delivery note: </span>
                  {selectedShipment.deliveryNotes}
                </div>
              )}
            </div>

            {/* Drop-off Photo Proof when delivered */}
            {selectedShipment.proofPhotoUrl && (
              <div className="border border-emerald-200 bg-emerald-50/50 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    Drop-off Photo Proof
                  </span>
                  <span className="font-mono text-[11px] text-emerald-700">
                    {selectedShipment.proofPhotoCapturedAt || selectedShipment.actualDeliveryTime}
                  </span>
                </div>
                <img
                  src={selectedShipment.proofPhotoUrl}
                  alt={`Drop-off proof for ${selectedShipment.trackingNumber}`}
                  className="w-full h-36 object-cover rounded-md border border-emerald-200 bg-white"
                />
              </div>
            )}

            {/* Tracking Event Timeline */}
            <div>
              <h3 className="text-xs font-semibold text-ink-900 mb-3">
                Tracking Event Timeline
              </h3>
              <ol className="space-y-3 border-l border-line ml-2 pl-4">
                {[...selectedShipment.events].reverse().map((ev, idx) => (
                  <li key={ev.id} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white ${
                        idx === 0 ? 'bg-ink-900' : 'bg-slate-300'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink-900">{ev.status}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {ev.timestamp}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">{ev.description}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {ev.location} · {ev.actor}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Simulated Notifications */}
            <div className="pt-3 border-t border-slate-100">
              <h3 className="text-xs font-semibold text-ink-900 flex items-center gap-1.5 mb-2">
                <Bell className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Customer Notifications (Simulated)</span>
              </h3>
              {selectedNotifications.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No simulated alerts logged for this parcel yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {selectedNotifications.map((n) => (
                    <li
                      key={n.id}
                      className="p-2.5 rounded-lg bg-canvas border border-line text-xs"
                    >
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>{n.channel} Notice</span>
                        <span className="font-mono">{n.sentAt}</span>
                      </div>
                      <div className="text-ink-700 mt-0.5">{n.message}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Create / Edit Shipment Modal & Printable QR Label */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-[1px] flex items-start p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-shipment-title"
        >
          <div className="card w-full max-w-2xl p-4 sm:p-6 shadow-xl my-4 mx-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 id="create-shipment-title" className="text-lg font-bold text-ink-900">
                  {modalStep === 'done' && 'Shipment Registered & QR Label Ready'}
                  {modalStep === 'review' &&
                    (editingShipmentId
                      ? `Review & Confirm Edits · ${editingShipmentId}`
                      : 'Review & Confirm New Shipment')}
                  {modalStep === 'edit' &&
                    (editingShipmentId
                      ? `Edit Shipment · ${editingShipmentId}`
                      : 'Create New Shipment from Branch')}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalStep === 'done' &&
                    'Next: print the label, then open Warehouse to receive and sort this parcel.'}
                  {modalStep === 'review' &&
                    'Verify origin branch, destination, and estimated travel + buffer before saving'}
                  {modalStep === 'edit' &&
                    'Select the origin branch and destination address to calculate estimated timing'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-ink-700 rounded-md hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalStep === 'done' && createdReceipt ? (
              <div className="mt-5 space-y-5">
                <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>
                    Shipment{' '}
                    <strong className="font-mono">{createdReceipt.trackingNumber}</strong>{' '}
                    registered at <strong>{createdReceipt.branchName}</strong>.
                  </span>
                </div>

                {/* Printable Shipping Label with Real Scannable QR */}
                <div
                  id="printable-shipping-label"
                  className="border-2 border-slate-900 rounded-lg p-5 bg-white text-ink-900 space-y-4"
                >
                  <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
                    <div>
                      <div className="text-sm font-bold tracking-tight">
                        DEE-GO · SAHARA DELIVERIES
                      </div>
                      <div className="text-[11px] text-slate-600">
                        ORIGIN: {createdReceipt.branchName.toUpperCase()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-semibold">
                        {createdReceipt.urgency.toUpperCase()} DISPATCH
                      </div>
                      <div className="font-mono text-xs tabular-nums">
                        {createdReceipt.weightKg.toFixed(1)} KG · {createdReceipt.deliveryDate}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center text-xs border-b border-slate-300 pb-3">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">
                        FROM (BRANCH PICKUP)
                      </div>
                      <div className="font-semibold mt-0.5">{createdReceipt.branchName}</div>
                      <div className="text-ink-700">{createdReceipt.pickupAddress}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">TO (DELIVER)</div>
                      <div className="font-bold text-sm mt-0.5">
                        {createdReceipt.recipientName}
                      </div>
                      <div className="font-medium text-ink-900">
                        {createdReceipt.deliveryAddress}
                      </div>
                    </div>
                    <div className="flex flex-col items-center">
                      <QRCodeSVG
                        value={createdReceipt.qrPayload}
                        size={86}
                        level="M"
                      />
                      <span className="font-mono text-[10px] text-slate-600 mt-1">
                        SCAN FOR CUSTODY
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="text-slate-500">Contents: </span>
                      <span className="font-medium">{createdReceipt.parcelDescription}</span>
                    </div>
                    <div className="font-mono font-semibold">
                      {createdReceipt.trackingNumber} · {createdReceipt.deliveryWindow}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-ink-700 bg-white border border-line rounded-lg hover:bg-canvas"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print Label</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-ink-900 rounded-lg hover:bg-ink-800"
                  >
                    View shipment
                  </button>
                </div>
              </div>
            ) : modalStep === 'review' ? (
              <div className="mt-5 space-y-4">
                <div className="bg-canvas border border-line rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Origin Branch (Saved Address)</span>
                    <strong className="text-ink-900">{selectedFormBranch?.name}</strong>
                    <div className="text-slate-600">{selectedFormBranch?.address}</div>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Recipient & Drop-off</span>
                    <strong className="text-ink-900">{formState.recipientName}</strong>
                    <div className="text-slate-600">{formState.deliveryAddress}</div>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Parcel & Weight</span>
                    <strong className="text-ink-900">
                      {formState.parcelDescription} ({formState.weightKg} kg)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Estimated Route & Window</span>
                    <strong className="font-mono text-ink-900">
                      {formState.deliveryDate} · {formState.deliveryWindow}
                    </strong>
                    <div className="text-slate-600 font-mono">
                      Est. {routeEstimate.distanceKm} km · {routeEstimate.travelMinutes}m +{' '}
                      {routeEstimate.bufferMinutes}m buffer
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalStep('edit')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink-700 bg-white border border-line rounded-lg hover:bg-canvas"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmAction}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {editingShipmentId
                        ? 'Confirm & Save Updates'
                        : 'Confirm & Create Shipment'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="mt-5 space-y-4">
                <p className="text-xs text-ink-700">Fields marked * are required. Complete the details, then review before confirming.</p>
                {formError && (
                  <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {formError}
                  </div>
                )}

                {/* Branch Selector (Saved Pickup Address) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="shipment-field-1" className="field-label">
                      Origin Branch (Saved Pickup Address) *
                    </label>
                    <select
                      id="shipment-field-1"
                      value={formState.branchId}
                      onChange={(e) => {
                        const b = branches.find((br) => br.id === e.target.value);
                        setFormState({
                          ...formState,
                          branchId: e.target.value,
                          bufferMinutes: b?.defaultBufferMinutes ?? formState.bufferMinutes,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                    </select>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Pickup: {selectedFormBranch?.address}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="shipment-field-2" className="field-label">
                      Recipient Name *
                    </label>
                    <input
                      id="shipment-field-2"
                      type="text"
                      required
                      value={formState.recipientName}
                      onChange={(e) =>
                        setFormState({ ...formState, recipientName: e.target.value })
                      }
                      placeholder="e.g. Sally Morales"
                      className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    />
                  </div>
                </div>

                {/* Destination Address + Email + Interactive Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="shipment-field-3" className="field-label">
                      Delivery Destination Address *
                    </label>
                    <input
                      id="shipment-field-3"
                      type="text"
                      required
                      value={formState.deliveryAddress}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          deliveryAddress: e.target.value,
                          coordinates: estimateCoordinatesForAddress(e.target.value),
                        })
                      }
                      placeholder="e.g. 450 River Rd"
                      className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="shipment-field-4" className="field-label">
                      Receiver Email (Simulated Notice)
                    </label>
                    <input
                      id="shipment-field-4"
                      type="email"
                      value={formState.recipientEmail || ''}
                      onChange={(e) =>
                        setFormState({ ...formState, recipientEmail: e.target.value })
                      }
                      placeholder="receiver@sunport.demo"
                      className="w-full px-3 py-2 text-sm font-mono border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    />
                  </div>
                </div>

                <DestinationPickerMap
                  originCoords={selectedFormBranch?.coordinates}
                  originLabel={selectedFormBranch?.name}
                  selectedCoords={destCoords}
                  onPickCoords={(coords, suggested) =>
                    setFormState({
                      ...formState,
                      coordinates: coords,
                      deliveryAddress:
                        suggested && !formState.deliveryAddress.trim()
                          ? suggested
                          : formState.deliveryAddress,
                    })
                  }
                />

                {/* Route Estimate Preview Banner */}
                <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-800">
                    <strong>Estimated Travel & Timing:</strong>{' '}
                    <span className="font-mono">
                      {routeEstimate.distanceKm} km · ~{routeEstimate.travelMinutes} min travel +{' '}
                      {routeEstimate.bufferMinutes} min buffer
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Estimate only (no live traffic)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="shipment-field-5" className="field-label">
                      Parcel Description *
                    </label>
                    <input
                      id="shipment-field-5"
                      type="text"
                      required
                      value={formState.parcelDescription}
                      onChange={(e) =>
                        setFormState({ ...formState, parcelDescription: e.target.value })
                      }
                      placeholder="e.g. Box of scented soy candles"
                      className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="shipment-field-6" className="field-label">
                      Weight (kg) *
                    </label>
                    <input
                      id="shipment-field-6"
                      type="number"
                      step="0.1"
                      min="0.1"
                      required
                      value={formState.weightKg}
                      onChange={(e) =>
                        setFormState({ ...formState, weightKg: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="shipment-field-7" className="field-label">
                      Planned Dispatch Date *
                    </label>
                    <input
                      id="shipment-field-7"
                      type="date"
                      required
                      value={formState.deliveryDate}
                      onChange={(e) =>
                        setFormState({ ...formState, deliveryDate: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="shipment-field-8" className="field-label">
                      Delivery Window *
                    </label>
                    <select
                      id="shipment-field-8"
                      value={formState.deliveryWindow}
                      onChange={(e) =>
                        setFormState({ ...formState, deliveryWindow: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                    >
                      <option value="09:00–12:00">09:00–12:00</option>
                      <option value="12:00–15:00">12:00–15:00</option>
                      <option value="15:00–18:00">15:00–18:00</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="shipment-field-9" className="field-label">
                      Buffer (min) & Priority
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={formState.bufferMinutes ?? 12}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            bufferMinutes: Number(e.target.value),
                          })
                        }
                        aria-label="Route buffer minutes"
                        className="w-16 px-2 py-2 text-sm font-mono border border-line rounded-lg"
                      />
                      <select
                        value={formState.urgency}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            urgency: e.target.value as CreateShipmentInput['urgency'],
                          })
                        }
                        className="flex-1 px-2 py-2 text-xs bg-white border border-line rounded-lg"
                      >
                        <option value="Standard">Standard</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="field-label">
                    Optional Delivery Notes
                  </label>
                  <input
                    id="shipment-field-9"
                    type="text"
                    value={formState.deliveryNotes || ''}
                    onChange={(e) =>
                      setFormState({ ...formState, deliveryNotes: e.target.value })
                    }
                    placeholder="Gate code, fragile handling, or loading bay instructions"
                    className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-2 focus:outline-signal-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-ink-700 bg-white border border-line rounded-lg hover:bg-canvas"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-ink-900 rounded-lg hover:bg-ink-800"
                  >
                    Review Shipment Details
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
