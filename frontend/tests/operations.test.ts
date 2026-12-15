import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationsApi,parseScoped,parsePlan} from '../src/services/operationsApi';
import {createHttpClient} from '../src/services/httpClient';
import {createSessionStore} from '../src/services/session';
import {isLegacyAppWorker,clearAppCaches} from '../src/services/offlineCleanup';
import type {AuthSession} from '../src/types/auth';
const session:AuthSession={accessToken:'fixture',refreshToken:'fixture-refresh',tokenType:'Bearer',userId:1,email:'fixture@example.test',role:'MANAGER',organizationId:2,branchId:3,teamId:4,plan:'SMALL',emailVerified:true};
const plan={id:8,incidentId:9,status:'PENDING',rankedParcels:[],suggestions:[]};
function api(reply:(path:string,options:any)=>unknown){const calls:{path:string;options:any}[]=[];return {calls,client:createOperationsApi({request:async<T>(path:string,options:any)=>{calls.push({path,options});return await reply(path,options) as T;}})};}
test('scoped reads pass session branch and reject cross-tenant or malformed records',async()=>{
 const {client,calls}=api(()=>[{id:4,organizationId:2,branchId:3,name:'Main'}]);
 assert.equal((await client.warehouses(session))[0].id,4);assert.equal(calls[0].path,'/api/warehouse?branchId=3');
 assert.throws(()=>parseScoped({id:4,organizationId:20,branchId:3},session));
 assert.throws(()=>parseScoped({id:4,organizationId:2,branchId:3,name:{}},session));
 assert.throws(()=>parsePlan({...plan,draftMessages:[{body:{}}]}));
});
test('booking validates warehouse and overwrites caller scope with the authenticated session',async()=>{
 const {client,calls}=api(path=>path.startsWith('/api/warehouse')?[{id:4,organizationId:2,branchId:3}]:{id:5,trackingNo:'DG20261215-1234',status:'CREATED',organizationId:2,branchId:3});
 const input={senderName:'Sender',senderAddress:'Origin',recipientName:'Recipient',recipientPhone:'000',recipientAddress:'Destination',warehouseId:4,pickup:'READY' as const,organizationId:99,branchId:99};
 await client.book(input,session);assert.equal(calls[1].options.body.organizationId,2);assert.equal(calls[1].options.body.branchId,3);
 await assert.rejects(()=>client.book({...input,warehouseId:40},session));
 const before=calls.length;await assert.rejects(()=>client.book(input,{...session,role:'COURIER'}));assert.equal(calls.length,before);
});
test('couriers may report only their own active branch courier',async()=>{
 const {client,calls}=api(()=>[{id:5,userId:88,active:true,organizationId:2,branchId:3}]);
 await assert.rejects(()=>client.reportDelay(5,'TRAFFIC','Queue',{...session,role:'COURIER'}));assert.equal(calls.length,1);
});
test('approve and reject issue distinct decisions and never call apply',async()=>{
 const {client,calls}=api(()=>({...plan,status:'APPROVED'}));
 await client.decide(8,'approve',session,0);await client.decide(8,'reject',session);
 assert.deepEqual(calls.map(c=>[c.path,c.options.body]),[['/api/ai/plans/8/approve',{suggestionIndex:0}],['/api/ai/plans/8/reject',{anotherSuggestion:false}]]);
 assert.ok(calls.every(c=>!c.path.endsWith('/apply')));
 await assert.rejects(()=>client.decide(8,'approve',{...session,role:'STAFF'}));
});
test('failed mutations propagate instead of returning a successful plan',async()=>{
 const {client}=api(()=>{throw new Error('Service unavailable');});await assert.rejects(()=>client.decide(8,'approve',session),/Service unavailable/);
});
test('authenticated requests bypass caches and send no cookies or fabricated scope headers',async()=>{
 const store=createSessionStore();store.set(session);
 const client=createHttpClient({store,fetcher:async(_url,options)=>{assert.equal(options?.cache,'no-store');assert.equal(options?.credentials,'omit');assert.deepEqual(options?.headers,{Accept:'application/json',Authorization:'Bearer fixture'});return new Response('[]');}});
 await client.request('/api/shipments');
});
test('retirement targets the app worker and app caches, preserving unrelated caches',async()=>{
 assert.equal(isLegacyAppWorker('http://localhost:3000/sw.js','http://localhost:3000/','http://localhost:3000'),true);
 assert.equal(isLegacyAppWorker('http://localhost:3000/other/sw.js','http://localhost:3000/other/','http://localhost:3000'),false);
 const deleted:string[]=[];
 const storage={keys:async()=>['deego-private','workbox-app','workbox-other','unrelated'],delete:async(name:string)=>{deleted.push(name);return true;},open:async(name:string)=>({keys:async()=>[new Request('http://localhost:3000/'+(name==='workbox-app'?'assets/index-old.js':'other/file.js'))]})} as unknown as CacheStorage;
 await clearAppCaches(storage,'http://localhost:3000');assert.deepEqual(deleted,['deego-private','workbox-app']);
});

test('application import graph excludes demo engines, seeded data and runtime mode switches',async()=>{
 const {readFileSync,existsSync}=await import('node:fs');const {resolve,dirname}=await import('node:path');
 const seen=new Set<string>();
 function visit(path:string){if(seen.has(path))return;seen.add(path);const text=readFileSync(path,'utf8');
 assert.doesNotMatch(text,/VITE_USE_MOCK_API|USE_MOCK_API|seedData|logisticsApi|demoEngine|Run Demo|Reset Demo Data/);
 for(const match of text.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)){
  const base=resolve(dirname(path),match[1]);const target=['.ts','.tsx'].map(ext=>base+ext).find(existsSync);if(target)visit(target);
 }}
 visit(resolve('src/main.tsx'));assert.ok(seen.size>12);
});
