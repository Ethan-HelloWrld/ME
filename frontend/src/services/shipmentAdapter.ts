import type { BackendShipmentStatus, ShipmentDto } from '../types/shipmentApi';

export const STATUS_LABELS: Record<BackendShipmentStatus, string> = {
  CREATED: 'Created', AT_WAREHOUSE: 'At warehouse', SORTED: 'Sorted', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', FAILED: 'Failed', DELAYED: 'Delayed', RESCHEDULED: 'Rescheduled', CANCELLED: 'Cancelled',
};
export function presentStatus(code: string | null | undefined) {
  const known = code && Object.hasOwn(STATUS_LABELS, code);
  return {
    code: code ?? '', label: known ? STATUS_LABELS[code as BackendShipmentStatus] : code ? `Unknown (${code})` : 'Not provided',
    className: code === 'DELIVERED' ? 'badge-success' : code === 'FAILED' || code === 'DELAYED' ? 'badge-danger' : code === 'OUT_FOR_DELIVERY' || code === 'RESCHEDULED' ? 'badge-signal' : 'badge-neutral',
  };
}
export function provided(value: string | null | undefined): string { return value?.trim() || 'Not provided'; }
/** Backend LocalDateTime has no offset. Display it as supplied, never reinterpret as UTC/browser time. */
export function formatLocalDateTime(value: string | null | undefined): string {
  if (!value) return 'Not provided';
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?$/.exec(value);
  if (!match) return 'Not provided';
  const [, year, month, day, hour, minute, second = '0'] = match;
  const days = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  if (+month < 1 || +month > 12 || +day < 1 || +day > days || +hour > 23 || +minute > 59 || +second > 59) return 'Not provided';
  return value.slice(0, 19).replace('T', ' ');
}
/** Only supported wire fields enter this model; no dependency on seed data or mock Shipment. */
export interface ShipmentPresentation {
  id: number; trackingNo: string; status: ReturnType<typeof presentStatus>;
  pickup: string; holdReason: string;
  recipientName: string; recipientPhone: string; recipientAddress: string;
  senderName: string; senderPhone: string; senderAddress: string;
  organizationId: number | null; branchId: number | null;
  weight: string; notes: string; externalOrderNo: string;
  promisedStart: string; promisedEnd: string; currentEta: string; createdAt: string; deliveredAt: string;
}
export function adaptShipment(dto: ShipmentDto): ShipmentPresentation {
  return {
    id: dto.id, trackingNo: dto.trackingNo, status: presentStatus(dto.status), pickup: provided(dto.pickup), holdReason: provided(dto.holdReason),
    recipientName: provided(dto.recipientName), recipientPhone: provided(dto.recipientPhone), recipientAddress: provided(dto.recipientAddress),
    senderName: provided(dto.senderName), senderPhone: provided(dto.senderPhone), senderAddress: provided(dto.senderAddress),
    organizationId: dto.organizationId ?? null, branchId: dto.branchId ?? null,
    weight: typeof dto.weightKg === 'number' && Number.isFinite(dto.weightKg) ? `${dto.weightKg} kg` : 'Not provided',
    notes: provided(dto.notes), externalOrderNo: provided(dto.externalOrderNo),
    promisedStart: formatLocalDateTime(dto.promisedStart), promisedEnd: formatLocalDateTime(dto.promisedEnd), currentEta: formatLocalDateTime(dto.currentEta),
    createdAt: formatLocalDateTime(dto.createdAt), deliveredAt: formatLocalDateTime(dto.deliveredAt),
  };
}
