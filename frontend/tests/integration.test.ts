import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionStore, SESSION_KEY, isSession } from '../src/services/session';
import { ApiError, createHttpClient, responseError } from '../src/services/httpClient';
import { adaptShipment, formatLocalDateTime, STATUS_LABELS } from '../src/services/shipmentAdapter';
import { createShipmentApi, parseShipmentDto } from '../src/services/shipmentApi';
import type { AuthSession } from '../src/types/auth';

const account: AuthSession = { accessToken: 'test-access', refreshToken: 'test-refresh', tokenType: 'Bearer', userId: 11, email: 'test@example.test', role: 'MANAGER', organizationId: 7, branchId: 3, teamId: 4, plan: 'SMALL', emailVerified: false };
const renewed = { ...account, accessToken: 'renewed-access', refreshToken: 'renewed-refresh' };
function setup() {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const store = createSessionStore(storage); store.set(account);
  return { store, storage, values };
}
function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } }); }
const baseUrl = 'http://gateway.test';

test('every backend status has an explicit presentation, including CANCELLED', () => {
  const expected = ['Created','At warehouse','Sorted','Out for delivery','Delivered','Failed','Delayed','Rescheduled','Cancelled'];
  assert.deepEqual(Object.keys(STATUS_LABELS).map((status) => adaptShipment({id: 17, trackingNo: 'DG20261212-1234', status}).status.label), expected);
});
test('DTO adapter keeps numeric IDs and pickup separate, without sample-only fields', () => {
  const row = adaptShipment({ id: 17, trackingNo: 'DG20261212-1234', status: 'DELIVERED', pickup: 'HELD', holdReason: 'Customer request', recipientName: null, weightKg: 0 });
  assert.equal(row.id, 17); assert.equal(row.status.label, 'Delivered'); assert.equal(row.pickup, 'HELD'); assert.equal(row.holdReason, 'Customer request');
  assert.equal(row.recipientName, 'Not provided'); assert.equal(row.weight, '0 kg'); assert.equal(row.currentEta, 'Not provided');
  for (const key of ['urgency','custodyLocked','qrPayload','coordinates','assignedCourierId']) assert.equal(key in row, false);
});
test('missing and future status values are never mislabeled Created', () => {
  assert.equal(adaptShipment({id:1,trackingNo:'DG20261212-1234'}).status.label, 'Not provided');
  assert.equal(adaptShipment({id:1,trackingNo:'DG20261212-1234',status:'FUTURE_STATUS'}).status.label, 'Unknown (FUTURE_STATUS)');
});
test('ISO LocalDateTime keeps server wall-clock time and validates missing/invalid values', () => {
  assert.equal(formatLocalDateTime('2026-12-12T09:15:30.123456'), '2026-12-12 09:15:30');
  assert.equal(formatLocalDateTime('2026-12-12T09:15'), '2026-12-12 09:15');
  for (const value of [null,undefined,'garbage','2026-02-30T09:00:00','2026-12-12T24:00:00']) assert.equal(formatLocalDateTime(value), 'Not provided');
});
test('wire validation rejects invalid IDs, envelopes and incorrect property types', () => {
  for (const value of [{id:'1',trackingNo:'DG20261212-1234'},{data:[]},{id:1,trackingNo:''},{id:1,trackingNo:'DG20261212-1234',recipientName:7}]) assert.throws(() => parseShipmentDto(value), ApiError);
});
test('shipment service uses numeric branch query and encoded tracking resource path', async () => {
  const paths: string[] = [];
  const api = createShipmentApi({ request: async <T>(path: string) => { paths.push(path); return (path.includes('?') ? [{id:17,trackingNo:'DG20261212-1234'}] : {id:17,trackingNo:'DG20261212-1234'}) as T; } });
  assert.equal((await api.list(3))[0].id,17); await api.get('DG20261212-1234');
  assert.deepEqual(paths,['/api/shipments?branchId=3','/api/shipments/DG20261212-1234']);
  await assert.rejects(api.list(0), ApiError);
});
test('session survives a tab reload and complete logout removes every saved field', () => {
  const {store,storage,values} = setup(); assert.deepEqual(createSessionStore(storage).get(), account);
  store.clear(); assert.equal(store.get(),null); assert.equal(values.has(SESSION_KEY),false); assert.equal(createSessionStore(storage).get(),null);
});
test('corrupt or incomplete stored sessions are discarded', () => {
  const {storage,values}=setup(); for (const raw of ['broken',JSON.stringify({accessToken:'partial'}),'null']) {values.set(SESSION_KEY,raw); assert.equal(createSessionStore(storage).get(),null); assert.equal(values.has(SESSION_KEY),false);}
  assert.equal(isSession({...account,branchId:'3'}),false);
});
test('blocked sessionStorage falls back to memory without localStorage', () => {
  const blocked = {getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('blocked');},removeItem:()=>{throw Error('blocked');}};
  const store=createSessionStore(blocked);store.set(account);assert.deepEqual(store.get(),account);store.clear();assert.equal(store.get(),null);
});
test('object, array and 204 responses retain their real shape; Bearer only, no scope headers', async () => {
  const {store}=setup(); const outputs=[json({id:1}),json([{id:2}]),new Response(null,{status:204})];
  const client=createHttpClient({baseUrl,store,fetcher:async (_input,init)=>{const headers=new Headers(init?.headers);assert.equal(headers.get('Authorization'),'Bearer test-access');assert.equal([...headers.keys()].some(k=>k.startsWith('x-deego-')),false);return outputs.shift()!;}});
  assert.deepEqual(await client.request('/api/object'),{id:1});assert.deepEqual(await client.request('/api/list'),[{id:2}]);assert.equal(await client.request('/api/empty'),undefined);
});
test('error handling distinguishes statuses and reads error plus message', () => {
  for(const [status,kind] of [[400,'bad-request'],[401,'unauthorized'],[403,'forbidden'],[404,'not-found'],[409,'conflict'],[500,'server']] as const) {
    const error=responseError(status,{message:'Specific reason',error:'Server label'});assert.equal(error.kind,kind);assert.equal(error.status,status);assert.match(error.message,/Specific reason/);assert.match(error.message,/Server label/);
  }
});
test('an expired access token refreshes exactly once and retries with rotated tokens', async () => {
  const {store}=setup();const paths:string[]=[];
  const client=createHttpClient({baseUrl,store,fetcher:async (input,init)=>{const path=String(input);paths.push(path);if(path.endsWith('/api/auth/refresh')) {assert.deepEqual(JSON.parse(String(init?.body)),{refreshToken:'test-refresh'});assert.equal(new Headers(init?.headers).has('Authorization'),false);return json(renewed);}return new Headers(init?.headers).get('Authorization')==='Bearer renewed-access'?json([]):json({error:'Unauthorized'},401);}});
  assert.deepEqual(await client.request('/api/shipments'),[]);assert.equal(paths.length,3);assert.deepEqual(store.get(),renewed);
});
test('concurrent 401s share one refresh request', async () => {
  const {store}=setup();let refreshes=0;
  const client=createHttpClient({baseUrl,store,fetcher:async(input,init)=>{if(String(input).endsWith('/refresh')) {refreshes++;await new Promise(resolve=>setTimeout(resolve,10));return json(renewed);}return new Headers(init?.headers).get('Authorization')==='Bearer renewed-access'?json([]):json({},401);}});
  await Promise.all([client.request('/api/a'),client.request('/api/b')]);assert.equal(refreshes,1);
});
test('a rejected refresh clears the session and never loops', async () => {
  const {store,values}=setup();let calls=0;
  const client=createHttpClient({baseUrl,store,fetcher:async()=>{calls++;return json({error:'Unauthorized'},401);}});
  await assert.rejects(client.request('/api/shipments'),(error:ApiError)=>error.status===401);assert.equal(calls,2);assert.equal(store.get(),null);assert.equal(values.has(SESSION_KEY),false);
});
test('a second 401 after refresh clears the session without another refresh', async () => {
  const {store}=setup();let calls=0;const client=createHttpClient({baseUrl,store,fetcher:async(input)=>{calls++;return String(input).endsWith('/refresh')?json(renewed):json({},401);}});
  await assert.rejects(client.request('/api/shipments'),ApiError);assert.equal(calls,3);assert.equal(store.get(),null);
});
test('403 does not trigger refresh or destroy the session', async () => {
  const {store}=setup();let calls=0;const client=createHttpClient({baseUrl,store,fetcher:async()=>{calls++;return json({error:'Forbidden'},403);}});
  await assert.rejects(client.request('/api/shipments'),(error:ApiError)=>error.kind==='forbidden');assert.equal(calls,1);assert.deepEqual(store.get(),account);
});
test('public login errors never refresh an existing session', async () => {
  const {store}=setup();let calls=0;const client=createHttpClient({baseUrl,store,fetcher:async(_input,init)=>{calls++;assert.equal(new Headers(init?.headers).has('Authorization'),false);return json({},401);}});
  await assert.rejects(client.request('/api/auth/login',{method:'POST',body:{email:'test'},authenticated:false}),ApiError);assert.equal(calls,1);
});
test('unreachable gateway, invalid JSON and request timeouts have distinct errors', async () => {
  const {store}=setup();
  const offline=createHttpClient({store,fetcher:async()=>{throw new TypeError('network');}});
  await assert.rejects(offline.request('/api/a'),(error:ApiError)=>error.kind==='unreachable');
  const invalid=createHttpClient({store,fetcher:async()=>new Response('not json')});
  await assert.rejects(invalid.request('/api/a'),(error:ApiError)=>error.kind==='invalid-response');
  const timeout=createHttpClient({store,timeoutMs:5,fetcher:async(_input,init)=>new Promise((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError'))))});
  await assert.rejects(timeout.request('/api/a'),(error:ApiError)=>error.kind==='timeout');
});
test('logout clears immediately even when server revocation fails', async () => {
  const {store,values}=setup();const client=createHttpClient({store,fetcher:async(_input,init)=>{assert.equal(store.get(),null);assert.deepEqual(JSON.parse(String(init?.body)),{refreshToken:'test-refresh'});assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer test-access');throw new TypeError('offline');}});
  await assert.rejects(client.logout(),ApiError);assert.equal(store.get(),null);assert.equal(values.has(SESSION_KEY),false);
});
test('late refresh cannot restore a session after logout', async () => {
  const {store}=setup();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  const client=createHttpClient({store,fetcher:async()=>{await gate;return json(renewed);}});
  const pending=client.refresh();store.clear();release();await assert.rejects(pending,ApiError);assert.equal(store.get(),null);
});
