import { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  MapPin,
  Plus,
  X,
} from 'lucide-react';
import { inferDistrictFromCoordinates } from '../services/mapProvider';
import { Branch, Coordinates, Shipment } from '../types/logistics';
import { DestinationPickerMap } from './CityRouteMap';

interface BranchesViewProps {
  branches: Branch[];
  shipments: Shipment[];
  onSaveBranch: (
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
  ) => Branch;
}

export function BranchesView({
  branches,
  shipments,
  onSaveBranch,
}: BranchesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [step, setStep] = useState<'form' | 'confirm'>('form');

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [defaultBufferMinutes, setDefaultBufferMinutes] = useState(12);
  const [coordinates, setCoordinates] = useState<Coordinates>({ x: 45, y: 45 });
  const [formError, setFormError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const openCreate = () => {
    setEditingBranch(null);
    setName('');
    setCode(`SAH-BR${branches.length + 1}`);
    setAddress('');
    setDefaultBufferMinutes(12);
    setCoordinates({ x: 52, y: 48 });
    setFormError(null);
    setStep('form');
    setModalOpen(true);
  };

  const openEdit = (branch: Branch) => {
    setEditingBranch(branch);
    setName(branch.name);
    setCode(branch.code);
    setAddress(branch.address);
    setDefaultBufferMinutes(branch.defaultBufferMinutes);
    setCoordinates(branch.coordinates);
    setFormError(null);
    setStep('form');
    setModalOpen(true);
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim() || !address.trim()) {
      setFormError('Branch name, code, and saved pickup address are required.');
      return;
    }
    setFormError(null);
    setStep('confirm');
  };

  const handleConfirmSave = () => {
    const saved = onSaveBranch(
      {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: address.trim(),
        district: inferDistrictFromCoordinates(coordinates),
        defaultBufferMinutes,
        coordinates,
        isActive: true,
      },
      editingBranch?.id
    );
    setModalOpen(false);
    setBannerNotice(
      editingBranch
        ? `Updated branch "${saved.name}" (${saved.address}).`
        : `Added new Sahara Deliveries branch "${saved.name}" (${saved.code}).`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Branches & Pickup Locations
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage Sahara Deliveries branches, saved pickup addresses, and default route travel buffers
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Branch</span>
        </button>
      </div>

      {bannerNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            {bannerNotice}
          </span>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            className="text-emerald-800 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {branches.map((branch) => {
          const branchShipments = shipments.filter((s) => s.branchId === branch.id);
          const pendingPickup = branchShipments.filter(
            (s) => s.status === 'Created' || s.status === 'At warehouse' || s.status === 'Sorted'
          ).length;

          return (
            <article
              key={branch.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-mono text-[11px] font-semibold text-slate-500">
                        {branch.code} · {branch.district}
                      </div>
                      <h2 className="text-base font-bold text-slate-900">
                        {branch.name}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(branch)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    <Edit3 className="w-3 h-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>

                <div className="text-xs text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{branch.address}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-400">Shipments</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {branchShipments.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Ready pickup</div>
                    <div className="font-mono font-bold text-amber-700 mt-0.5">
                      {pendingPickup}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Default buffer</div>
                    <div className="font-mono font-semibold text-slate-800 mt-0.5 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      {branch.defaultBufferMinutes}m
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-[11px] font-mono text-slate-400 pt-2 border-t border-slate-100">
                Coords: {branch.latLng.lat}, {branch.latLng.lng}
              </div>
            </article>
          );
        })}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="branch-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 id="branch-modal-title" className="text-lg font-bold text-slate-900">
                  {step === 'confirm'
                    ? 'Confirm Branch Changes'
                    : editingBranch
                      ? `Edit Branch · ${editingBranch.name}`
                      : 'Add New Business Branch'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {step === 'confirm'
                    ? 'Review saved pickup address and buffer settings before saving'
                    : 'Saved branch addresses serve as the pickup origin for new shipments'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {step === 'confirm' ? (
              <div className="mt-5 space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                  <div>
                    <span className="text-slate-500">Branch:</span>{' '}
                    <strong className="text-slate-900">
                      {name} ({code.toUpperCase()})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Saved pickup address:</span>{' '}
                    <strong className="text-slate-900">{address}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">District & default buffer:</span>{' '}
                    <strong className="font-mono text-slate-900">
                      {inferDistrictFromCoordinates(coordinates)} · {defaultBufferMinutes} min
                    </strong>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setStep('form')}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSave}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Confirm & Save Branch</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReview} className="mt-5 space-y-4">
                {formError && (
                  <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Branch Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Eastside Fulfillment Point"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Branch Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="SAH-EST4"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Saved Pickup Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. 540 Willow Terrace, Sunport"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Default Buffer (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={defaultBufferMinutes}
                      onChange={(e) => setDefaultBufferMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <DestinationPickerMap
                  selectedCoords={coordinates}
                  onPickCoords={(c, suggested) => {
                    setCoordinates(c);
                    if (suggested && !address.trim()) {
                      setAddress(suggested);
                    }
                  }}
                />

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    Review Branch Details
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
