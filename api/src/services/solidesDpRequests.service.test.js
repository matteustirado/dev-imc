import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesDpRequests} from './solidesDpRequests.service.js';
import {createSolidesReader} from './solides.service.js';
import {getSolidesDpBinding} from './solidesDpLinks.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';
const actor={id:'own',unitId:'u',role:'NONE',effectiveRole:'NONE'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_DP_TOKEN:'fictional-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'s'.repeat(40),SOLIDES_DP_REQUEST_WRITE_ENABLED:'true',SOLIDES_DP_REQUEST_CONTRACT_CONFIRMED:'true'};
const body={from:'2026-12-24',to:'2026-12-24',reasonId:'9',confirmed:true};
const eligible={id:9,description:'Folga',active:true,enabledForEmployees:true,fullDay:true,limitRecord:false,requireHourMeter:false,requireKM:false,requireLicensePlate:false,requireOthers:false,requireRoute:false};
const json=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
function setup({settings=env,respond,missing=false,changed=false,partial=false}={}){
 let stored=null,reads=0,posts=0; const binding=getSolidesDpBinding(actor,settings), calls=[];
 const reader=createSolidesReader({env:settings,fetchImpl:async(url,req)=>{
  calls.push([url.pathname,req.method]);
  if(url.pathname==='/companies/cnpj'||url.pathname==='/companies')return json([{id:10,cnpj:'12345678000195'}]);
  if(url.pathname==='/employee/find')return json({id:7,company:{id:10},fired:false});
  if(url.pathname==='/v2/adjustments/reasons')return json([{...eligible,fullDay:!partial},{...eligible,id:10,enabledForEmployees:false},{...eligible,id:11,description:'Atestado médico'},{...eligible,id:12,requireKM:true}]);
  if(url.pathname==='/adjustment/67')return json({id:67,employeeDTO:{id:7},adjustmentReasonDTO:{id:9},status:'PENDENTE',startDate:Date.parse(partial?'2026-12-24T22:00:00-03:00':'2026-12-24T00:00:00-03:00'),endDate:Date.parse(partial?'2026-12-25T02:00:00-03:00':'2026-12-24T23:59:59.999-03:00'),fullDay:!partial});
  if(url.pathname==='/adjustment/register/1.1'){
   posts++;const p=JSON.parse(req.body);assert.deepEqual(p,{employeeId:7,adjustmentReasonId:9,startDate:Date.parse(partial?'2026-12-24T22:00:00-03:00':'2026-12-24T00:00:00-03:00'),endDate:Date.parse(partial?'2026-12-25T02:00:00-03:00':'2026-12-24T23:59:59.999-03:00'),fullDay:!partial,status:'PENDENTE'});
   return respond?respond():json({registered:true,entity:{id:67,employeeDTO:{id:7},adjustmentReasonDTO:{id:9},status:'PENDENTE',startDate:p.startDate,endDate:p.endDate,fullDay:!partial}});
  }
  assert.fail('Unexpected provider request '+url.pathname);
 }});
 const prisma={solidesDpLink:{findFirst:async({where})=>{assert.equal(where.userId,'own');assert.equal(where.unitId,'u');reads++;return missing?null:{id:changed&&reads>1?'changed':'link',dpExternalId:'7',companyExternalId:'10',providerBinding:binding};}},solidesDpRequest:{create:async({data})=>{if(stored)throw Object.assign(new Error(),{code:'P2002'});stored={...data,id:'ledger'};return {id:'ledger'};},update:async({data})=>{stored={...stored,...data};return stored;}}};
 return {svc:createSolidesDpRequests({prisma,reader,env:settings,now:()=>new Date('2026-12-23T13:00:00Z')}),calls,get posts(){return posts},get stored(){return stored}};
}
test('employee reasons only return compatible official types; disabled flag cannot post',async()=>{
 const x=setup({settings:{...env,SOLIDES_DP_REQUEST_WRITE_ENABLED:'false'}});assert.deepEqual(await x.svc.reasons(actor),{items:[{id:'9',name:'Folga',fullDay:true}],writeAvailable:false});await assert.rejects(()=>x.svc.submit(actor,body),{code:'DP_REQUEST_WRITE_DISABLED'});assert.equal(x.posts,0);
});
test('pending request uses own linked identity, exact reason, dates and durable duplicate protection',async()=>{
 const x=setup();assert.deepEqual(await x.svc.submit(actor,body),{id:'67',status:'PENDENTE'});assert.equal(x.stored.status,'SENT');assert.equal(x.stored.providerId,'67');await assert.rejects(()=>x.svc.submit(actor,body),{code:'DP_REQUEST_DUPLICATE'});assert.equal(x.posts,1);
});
test('timeout or unexpected approval is uncertain, never silently considered successful, never retried',async()=>{
 for(const respond of [()=>{throw new Error('timeout')},()=>json({registered:true,entity:{id:67,status:'APROVADO'}})]){const x=setup({respond});await assert.rejects(()=>x.svc.submit(actor,body),{code:'DP_REQUEST_UNCERTAIN'});assert.equal(x.stored.status,'UNKNOWN');await assert.rejects(()=>x.svc.submit(actor,body),{code:'DP_REQUEST_DUPLICATE'});assert.equal(x.posts,1);}
});
test('rejects spoofed identity, client, invalid range, manager-only reason and changed link',async()=>{
 for(const p of [{...body,employeeId:8},{...body,confirmed:false},{...body,to:'2026-13-01'},{...body,reasonId:'10'},{...body,reasonId:'11'}]){const x=setup();await assert.rejects(()=>x.svc.submit(actor,p));assert.equal(x.posts,0)}
 for(const x of [setup({missing:true}),setup({changed:true})]){await assert.rejects(()=>x.svc.submit(actor,body));assert.equal(x.posts,0)}
 const x=setup();await assert.rejects(()=>x.svc.submit({...actor,role:'SYSTEM',effectiveRole:'SYSTEM'},body),{status:403});assert.equal(x.posts,0);
});
test('limited portal can only call own exact submission and reason routes',()=>{
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/request-reasons'),true);
 assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/requests'),true);
 assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/requests/7'),false);
 assert.equal(limitedStaffRouteAllowed('PUT','/api/solides/me/requests'),false);
});
test('hourly employee reasons accept exact overnight ranges and reject missing, inverted or incompatible times',async()=>{
 const x=setup({partial:true});assert.deepEqual((await x.svc.reasons(actor)).items,[{id:'9',name:'Folga',fullDay:false}]);
 const q={...body,to:'2026-12-25',startTime:'22:00',endTime:'02:00'};
 assert.deepEqual(await x.svc.submit(actor,q),{id:'67',status:'PENDENTE'});assert.equal(x.posts,1);
 for(const p of [body,{...q,to:body.from},{...q,startTime:'25:00'},{...q,to:'2026-12-26'},{...q,startTime:'22:00:01'}]){const y=setup({partial:true});await assert.rejects(()=>y.svc.submit(actor,p),{code:'INVALID_DP_TIME'});assert.equal(y.posts,0);}
 const full=setup();await assert.rejects(()=>full.svc.submit(actor,q),{code:'INVALID_DP_TIME'});assert.equal(full.posts,0);
});