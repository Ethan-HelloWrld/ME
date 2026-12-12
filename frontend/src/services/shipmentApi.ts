import type { ShipmentDto } from '../types/shipmentApi';
import { ApiError, httpClient } from './httpClient';
export function parseShipmentDto(value: unknown): ShipmentDto {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError('The server returned an invalid shipment.', 200, 'invalid-response');
  const dto = value as Record<string, unknown>;
  const strings = ['trackingNo', 'status', 'pickup', 'holdReason', 'senderName', 'senderPhone', 'senderAddress', 'recipientName', 'recipientPhone', 'recipientAddress', 'notes', 'externalOrderNo', 'promisedStart', 'promisedEnd', 'currentEta', 'labelUrl', 'createdAt', 'deliveredAt'];
  const numbers = ['organizationId', 'branchId', 'customerUserId', 'weightKg'];
  if (!Number.isSafeInteger(dto.id) || Number(dto.id) <= 0 || typeof dto.trackingNo !== 'string' || !dto.trackingNo.trim()
    || strings.some((key) => dto[key] != null && typeof dto[key] !== 'string')
    || numbers.some((key) => dto[key] != null && (typeof dto[key] !== 'number' || !Number.isFinite(dto[key])))) {
    throw new ApiError('The server returned an invalid shipment.', 200, 'invalid-response');
  }
  return value as ShipmentDto;
}
export function createShipmentApi(client: Pick<typeof httpClient, 'request'> = httpClient) { return {
  async list(branchId: number, signal?: AbortSignal): Promise<ShipmentDto[]> {
    if (!Number.isSafeInteger(branchId) || branchId <= 0) throw new ApiError('A real branch assignment is required to load shipments.', 400, 'bad-request');
    const rows = await client.request<unknown>(`/api/shipments?${new URLSearchParams({ branchId: String(branchId) })}`, { signal });
    if (!Array.isArray(rows)) throw new ApiError('The server returned an invalid shipment list.', 200, 'invalid-response');
    return rows.map(parseShipmentDto);
  },
  async get(trackingNo: string, signal?: AbortSignal): Promise<ShipmentDto> {
    return parseShipmentDto(await client.request<unknown>(`/api/shipments/${encodeURIComponent(trackingNo)}`, { signal }));
  },
};
}
export const shipmentApi = createShipmentApi();
