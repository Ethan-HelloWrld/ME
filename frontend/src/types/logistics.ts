export type ParcelStatus =
  | 'Created'
  | 'At warehouse'
  | 'Sorted'
  | 'Out for delivery'
  | 'Delivered'
  | 'Failed'
  | 'Delayed'
  | 'Rescheduled';

export type UserRole = 'manager' | 'receiver' | 'courier';

export type NavSection =
  | 'operations'
  | 'shipments'
  | 'branches'
  | 'routes'
  | 'warehouse'
  | 'problems'
  | 'reports';

export interface DemoAccount {
  id: string;
  role: Exclude<UserRole, 'receiver'>;
  name: string;
  email: string;
  organization: string;
  branchId?: string;
  courierId?: string;
}

export interface Coordinates {
  x: number;
  y: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  district: string;
  coordinates: Coordinates;
  latLng: LatLng;
  defaultBufferMinutes: number;
  isActive: boolean;
}

export interface TrackingEvent {
  id: string;
  timestamp: string;
  status: ParcelStatus;
  location: string;
  description: string;
  actor: string;
  proofPhotoUrl?: string;
}

export interface Shipment {
  id: string;
  trackingNumber: string;
  branchId: string;
  branchName: string;
  senderName: string;
  senderEmail?: string;
  recipientName: string;
  recipientEmail?: string;
  pickupAddress: string;
  deliveryAddress: string;
  parcelDescription: string;
  weightKg: number;
  deliveryDate: string;
  deliveryWindow: string;
  deliveryNotes?: string;
  status: ParcelStatus;
  urgency: 'Critical' | 'High' | 'Standard';
  slaDeadline: string;
  plannedEta: string;
  eta: string;
  actualDeliveryTime?: string;
  assignedCourierId: string | null;
  routeId: string | null;
  warehouseZone?: string;
  scannedByCourier?: boolean;
  custodyLocked: boolean;
  estimatedTravelMinutes: number;
  bufferMinutes: number;
  qrPayload: string;
  proofPhotoUrl?: string;
  proofPhotoCapturedAt?: string;
  coordinates: Coordinates;
  latLng?: LatLng;
  events: TrackingEvent[];
}

export interface Vehicle {
  id: string;
  code: string;
  type: 'Sprinter Electric Van' | 'Medium Diesel Van' | 'Heavy Electric Cargo Bike';
  plate: string;
  condition: 'Operational' | 'Breakdown' | 'Maintenance';
}

export interface RouteStop {
  id: string;
  sequence: number;
  address: string;
  district: string;
  shipmentIds: string[];
  plannedEta: string;
  revisedEta?: string;
  travelMinutesFromPrev?: number;
  distanceKmFromPrev?: number;
  serviceMinutes?: number;
  scheduleStatus?: 'On time' | 'At risk';
  status: 'Completed' | 'In progress' | 'Pending' | 'Delayed';
  coordinates: Coordinates;
  latLng?: LatLng;
}

export interface DeliveryRoute {
  id: string;
  name: string;
  zone: string;
  branchId?: string;
  courierId: string;
  stops: RouteStop[];
}

export interface Courier {
  id: string;
  name: string;
  email: string;
  phone: string;
  shift: string;
  status: 'En route' | 'At hub' | 'Delayed' | 'Completed';
  vehicleId: string;
  routeId: string;
  position: Coordinates;
  completedStops: number;
}

export interface RouteOptionLeg {
  shipmentId: string;
  trackingNumber: string;
  recipientName: string;
  address: string;
  distanceKm: number;
  travelMinutes: number;
  bufferMinutes: number;
  estimatedArrival: string;
  slaDeadline: string;
  atRisk: boolean;
}

export interface RouteOptionPreview {
  id: string;
  label: string;
  strategyDescription: string;
  totalDistanceKm: number;
  totalTravelMinutes: number;
  totalBufferMinutes: number;
  totalDurationMinutes: number;
  atRiskCount: number;
  legs: RouteOptionLeg[];
}

export interface CourierScheduleSummary {
  onTimeCount: number;
  atRiskCount: number;
  headline: string;
  nextAtRiskTracking?: string;
  nextAtRiskEta?: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  category: 'shipment' | 'warehouse' | 'route' | 'delay' | 'notification';
  title: string;
  detail: string;
  shipmentId?: string;
}

export interface AgentStep {
  id: string;
  stepNumber: number;
  title: string;
  detail: string;
  durationLabel: string;
}

export interface RankedAffectedParcel {
  shipmentId: string;
  trackingNumber: string;
  recipientName: string;
  parcelDescription: string;
  urgency: 'Critical' | 'High' | 'Standard';
  urgencyScore: number;
  slaDeadline: string;
  originalEta: string;
  revisedEtaWithOriginalCourier: string;
  proposedEtaWithRelief: string;
  slaRisk: 'Breach avoided' | 'At risk' | 'Within window';
  recommendedAction: 'Reassign to relief courier' | 'Reschedule delivery window' | 'Keep on delayed route';
  targetCourierId: string;
  targetCourierName: string;
}

export interface CustomerNotificationDraft {
  id: string;
  shipmentId: string;
  trackingNumber: string;
  recipientName: string;
  channel: 'SMS' | 'Email';
  message: string;
}

export interface NotificationRecord {
  id: string;
  shipmentId: string;
  trackingNumber: string;
  recipientName: string;
  channel: 'SMS' | 'Email';
  message: string;
  sentAt: string;
  simulated: true;
}

export interface ProblemIncident {
  id: string;
  scenarioType: 'breakdown' | 'traffic' | 'exception' | 'schedule_risk';
  category:
    | 'Vehicle Breakdown'
    | 'Traffic Delay'
    | 'Delivery Exception'
    | 'Schedule Risk (Auto-Detected)';
  title: string;
  reason: string;
  reportedBy: string;
  aiSuggestedSummary: string;
  proposedRouteChange: string;
  affectedCourierId: string;
  affectedCourierName: string;
  reliefCourierId: string;
  reliefCourierName: string;
  delayMinutes: number;
  createdAt: string;
  status: 'Open' | 'Approved' | 'Rejected';
  steps: AgentStep[];
  rankedParcels: RankedAffectedParcel[];
  notifications: CustomerNotificationDraft[];
}

export interface LogisticsState {
  simulatedClock: string;
  branches: Branch[];
  shipments: Shipment[];
  couriers: Courier[];
  vehicles: Vehicle[];
  routes: DeliveryRoute[];
  activityFeed: ActivityLogEntry[];
  problems: ProblemIncident[];
  notificationsLog: NotificationRecord[];
}

export interface CreateShipmentInput {
  branchId: string;
  senderName: string;
  senderEmail?: string;
  recipientName: string;
  recipientEmail?: string;
  deliveryAddress: string;
  parcelDescription: string;
  weightKg: number;
  deliveryDate: string;
  deliveryWindow: string;
  deliveryNotes?: string;
  urgency?: 'Critical' | 'High' | 'Standard';
  bufferMinutes?: number;
  coordinates?: Coordinates;
}

export interface UpdateShipmentInput {
  branchId?: string;
  recipientName?: string;
  recipientEmail?: string;
  deliveryAddress?: string;
  parcelDescription?: string;
  weightKg?: number;
  deliveryDate?: string;
  deliveryWindow?: string;
  deliveryNotes?: string;
  urgency?: 'Critical' | 'High' | 'Standard';
  bufferMinutes?: number;
  coordinates?: Coordinates;
}

export interface GuideStep {
  title: string;
  instruction: string;
  highlightId: string;
}

export interface AssistantDraftShipment {
  branchId?: string;
  senderName?: string;
  recipientName?: string;
  pickupAddress?: string;
  deliveryAddress?: string;
  parcelDescription?: string;
  weightKg?: number;
  deliveryDate?: string;
  deliveryWindow?: string;
  deliveryNotes?: string;
}

export interface AssistantDraftReschedule {
  trackingNumber: string;
  deliveryDate: string;
  deliveryWindow: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  guideSteps?: GuideStep[];
  draftShipment?: AssistantDraftShipment;
  draftReschedule?: AssistantDraftReschedule;
  missingFields?: string[];
  readyToConfirm?: boolean;
  submittedTrackingNumber?: string;
}
