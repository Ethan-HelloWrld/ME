/** ShipmentResponse.java wire contract. Optional nullable properties tolerate older rows. */
export type BackendShipmentStatus = 'CREATED' | 'AT_WAREHOUSE' | 'SORTED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'DELAYED' | 'RESCHEDULED' | 'CANCELLED';
export interface ShipmentDto {
  id: number;
  trackingNo: string;
  organizationId?: number | null;
  branchId?: number | null;
  customerUserId?: number | null;
  externalOrderNo?: string | null;
  status?: string | null;
  pickup?: string | null;
  holdReason?: string | null;
  senderName?: string | null;
  senderPhone?: string | null;
  senderAddress?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  recipientAddress?: string | null;
  weightKg?: number | null;
  notes?: string | null;
  promisedStart?: string | null;
  promisedEnd?: string | null;
  currentEta?: string | null;
  labelUrl?: string | null;
  createdAt?: string | null;
  deliveredAt?: string | null;
}
