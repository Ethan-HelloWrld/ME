import type { AuthSession } from '../types/auth';
import type { ShipmentDto } from '../types/shipmentApi';
import { httpClient, ApiError } from './httpClient';
import { parseShipmentDto } from './shipmentApi';

export interface ScopedDto { id:number; organizationId?:number|null; branchId?:number|null }
export interface WarehouseDto extends ScopedDto { code?:string; name?:string; address?:string }
export interface CourierDto extends ScopedDto { userId:number; employeeNo?:string|null; phone?:string|null; active?:boolean|null }
export interface RouteDto extends ScopedDto { courierId:number; serviceDate?:string; status?:string; stopCount?:number }
export interface DelayDto extends ScopedDto { courierId?:number; vehicleId?:number; reason:string; detail?:string|null; startedAt?:string; clearedAt?:string|null }
export interface RankedParcelDto { trackingNo:string; rank:number }
export interface PlanDto { id:number; incidentId:number; status:string; rankedParcels:RankedParcelDto[]; suggestions?:RankedParcelDto[][]; proposedRouteId?:number|null; decidedByUserId?:number|null; draftMessages?:{trackingNo:string;channel:string;body:string}[] }
export interface BookingInput { senderName:string;senderAddress:string;recipientName:string;recipientPhone:string;recipientAddress:string;warehouseId:number;pickup:'READY'|'HELD';holdReason?:string;externalOrderNo?:string;notes?:string;promisedStart?:string;promisedEnd?:string }
export function requireScope(session:AuthSession) {
  if (!Number.isSafeInteger(session.organizationId) || Number(session.organizationId)<=0 || !Number.isSafeInteger(session.branchId) || Number(session.branchId)<=0)
    throw new ApiError('An organisation and branch assignment are required.',403,'forbidden');
  return {organizationId:session.organizationId!,branchId:session.branchId!};
}
export const canBook = (role:string) => role==='MANAGER' || role==='STAFF';
export const canDecide = (role:string) => role==='MANAGER';
function object(value:unknown):Record<string,unknown> {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new ApiError('Invalid service response.',200,'invalid-response');
  return value as Record<string,unknown>;
}
export function parseScoped<T extends ScopedDto>(value:unknown,session:AuthSession):T {
  const row=object(value); const scope=requireScope(session);
  if (!Number.isSafeInteger(row.id) || Number(row.id)<=0 || row.organizationId!==scope.organizationId || row.branchId!==scope.branchId)
    throw new ApiError('The service returned a resource outside your current branch.',403,'forbidden');
  for (const key of ['code','name','address','employeeNo','phone','serviceDate','status','reason','detail','startedAt','clearedAt']) {
    if (row[key]!=null && typeof row[key]!=='string') throw new ApiError('Invalid service field: '+key,200,'invalid-response');
  }
  for (const key of ['userId','courierId','vehicleId','stopCount']) {
    if (row[key]!=null && (!Number.isSafeInteger(row[key]) || Number(row[key])<0)) throw new ApiError('Invalid service field: '+key,200,'invalid-response');
  }
  if (row.active!=null && typeof row.active!=='boolean') throw new ApiError('Invalid courier activity.',200,'invalid-response');
  return row as unknown as T;
}
export function parsePlan(value:unknown):PlanDto {
  const row=object(value);
  const parcels=(value:unknown):boolean => Array.isArray(value) && value.every(p=>p && typeof p==='object' && typeof p.trackingNo==='string' && Number.isSafeInteger(p.rank));
  if (!Number.isSafeInteger(row.id) || Number(row.id)<=0 || !Number.isSafeInteger(row.incidentId) || Number(row.incidentId)<=0 || typeof row.status!=='string' || !parcels(row.rankedParcels)
    || (row.suggestions!=null && (!Array.isArray(row.suggestions) || !row.suggestions.every(parcels)))) throw new ApiError('Invalid recovery plan response.',200,'invalid-response');
  if (row.draftMessages!=null && (!Array.isArray(row.draftMessages) || !row.draftMessages.every(m=>m && typeof m==='object' && ['trackingNo','channel','body'].every(k=>typeof m[k]==='string')))) throw new ApiError('Invalid message drafts.',200,'invalid-response');
  for (const key of ['proposedRouteId','decidedByUserId']) if (row[key]!=null && !Number.isSafeInteger(row[key])) throw new ApiError('Invalid plan reference.',200,'invalid-response');
  return row as unknown as PlanDto;
}
export function createOperationsApi(client:Pick<typeof httpClient,'request'>=httpClient) {
  async function list<T extends ScopedDto>(path:string,session:AuthSession,signal?:AbortSignal):Promise<T[]> {
    const {branchId}=requireScope(session);
    const data=await client.request<unknown>(`${path}?${new URLSearchParams({branchId:String(branchId)})}`,{signal});
    if (!Array.isArray(data)) throw new ApiError('Invalid service list response.',200,'invalid-response');
    return data.map(row=>parseScoped<T>(row,session));
  }
  return {
    warehouses:(s:AuthSession,signal?:AbortSignal)=>list<WarehouseDto>('/api/warehouse',s,signal),
    couriers:(s:AuthSession,signal?:AbortSignal)=>list<CourierDto>('/api/fleet/couriers',s,signal),
    routes:(s:AuthSession,signal?:AbortSignal)=>list<RouteDto>('/api/routes',s,signal),
    delays:(s:AuthSession,signal?:AbortSignal)=>list<DelayDto>('/api/fleet/delays',s,signal),
    async book(input:BookingInput,session:AuthSession):Promise<ShipmentDto> {
      if (!canBook(session.role)) throw new ApiError('Booking requires a manager or staff account.',403,'forbidden');
      const scope=requireScope(session);
      if (!Number.isSafeInteger(input.warehouseId) || input.warehouseId<=0 || ['senderName','senderAddress','recipientName','recipientPhone','recipientAddress'].some(k=>!String(input[k as keyof BookingInput]??'').trim())) throw new ApiError('Complete the shipment and warehouse fields.',400,'bad-request');
      if (input.pickup==='HELD' && (!input.holdReason?.trim() || input.holdReason.length>64)) throw new ApiError('A held parcel needs a reason of at most 64 characters.',400,'bad-request');
      if (input.promisedStart && input.promisedEnd && input.promisedStart>input.promisedEnd) throw new ApiError('The delivery window end must follow its start.',400,'bad-request');
      const warehouses=await list<WarehouseDto>('/api/warehouse',session);
      if (!warehouses.some(w=>w.id===input.warehouseId)) throw new ApiError('Select a warehouse in your current branch.',403,'forbidden');
      const result=parseShipmentDto(await client.request<unknown>('/api/shipments',{method:'POST',body:{...input,...scope}}));
      parseScoped(result,session); return result;
    },
    async reportDelay(courierId:number,reason:DelayDto['reason'],detail:string,session:AuthSession):Promise<DelayDto> {
      const scope=requireScope(session);
      if (!['MANAGER','COURIER'].includes(session.role) || !['BREAKDOWN','TRAFFIC','OTHER'].includes(reason) || detail.length>512) throw new ApiError('Check the delay report and account permissions.',400,'bad-request');
      const couriers=await list<CourierDto>('/api/fleet/couriers',session);
      if (!couriers.some(c=>c.id===courierId && c.active===true && (session.role==='MANAGER' || c.userId===session.userId))) throw new ApiError('Select an active courier assigned to your account or branch.',403,'forbidden');
      return parseScoped<DelayDto>(await client.request('/api/fleet/delays',{method:'POST',body:{courierId,reason,detail,...scope}}),session);
    },
    async plan(id:number,signal?:AbortSignal):Promise<PlanDto> {
      if (!Number.isSafeInteger(id) || id<=0) throw new ApiError('Enter a valid plan ID.',400,'bad-request');
      return parsePlan(await client.request(`/api/ai/plans/${id}`,{signal}));
    },
    async draft(incident:DelayDto,trackingNos:string[],session:AuthSession):Promise<PlanDto> {
      if (!canDecide(session.role)) throw new ApiError('Plan preparation requires a manager account.',403,'forbidden');
      parseScoped(incident,session);
      if (incident.clearedAt || !trackingNos.length || new Set(trackingNos).size!==trackingNos.length) throw new ApiError('Choose affected shipments for an open incident.',400,'bad-request');
      return parsePlan(await client.request('/api/ai/plans',{method:'POST',body:{incidentId:incident.id,reason:incident.reason,trackingNos}}));
    },
    async decide(id:number,decision:'approve'|'reject',session:AuthSession,suggestionIndex?:number):Promise<PlanDto> {
      if (!canDecide(session.role)) throw new ApiError('Only managers can decide a recovery plan.',403,'forbidden');
      if (!Number.isSafeInteger(id) || id<=0) throw new ApiError('Invalid plan ID.',400,'bad-request');
      return parsePlan(await client.request(`/api/ai/plans/${id}/${decision}`,{method:'POST',body:decision==='reject' ? {anotherSuggestion:false} : suggestionIndex==null ? {} : {suggestionIndex}}));
    },
  };
}
export const operationsApi=createOperationsApi();
