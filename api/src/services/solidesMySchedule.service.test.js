import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesReader} from './solides.service.js';
import {createSolidesMySchedule} from './solidesMySchedule.service.js';
import {getSolidesDpBinding} from './solidesDpLinks.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';

const actor={id:'own',unitId:'u',role:'NONE',effectiveRole:'NONE'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_DP_TOKEN:'fictional-test-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'x'.repeat(40)};
const json=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
function setup({detail={id:7,company:{id:10},fired:false,currentWorkSchedule:{id:8}},v2={cyclic:false,days:[{dayOfWeek:'SEGUNDA',shifts:[{start:'09:00',end:'17:00'}]}]},schedule={id:8,name:'Escala exemplo',workScheduleTimetableList:[{day:2,startShift1:32400000,endShift1:61200000}]},link=true,revoked=false}={}){
 const calls=[];
 const reader=createSolidesReader({env,fetchImpl:async(url,req)=>{
  calls.push([url.pathname,url.search,req.method]);
  if(url.pathname==='/companies/cnpj')return json([{id:10,cnpj:'12345678000195'}]);
  if(url.pathname==='/employee/find')return json(detail);
  if(url.pathname==='/v2/employee-work-schedule/7')return json(v2);
  if(url.pathname==='/employee-work-schedule/7')return json(schedule);
  assert.fail('Unexpected path');
 }});
 const providerBinding=getSolidesDpBinding(actor,env);
 let checks=0;
 const prisma={solidesDpLink:{findFirst:async({where})=>{
  assert.equal(where.unitId,'u');assert.equal(where.userId,'own');assert.equal(where.providerBinding,providerBinding);
  assert.ok(where.user.role.in.every(role=>!['PROCUREMENT','DJ'].includes(role)));
  checks++;
  return link&&!(revoked&&checks>1)?{id:'binding',dpExternalId:'7',companyExternalId:'10',providerBinding}:null;
 }}};
 return {service:createSolidesMySchedule({prisma,reader,env}),calls};
}
test('reads only the linked individual fixed weekly schedule and projects minimal fields',async()=>{
 const {service,calls}=setup();const result=await service.read(actor,{});
 assert.equal(result.kind,'weekly');assert.deepEqual(result.days,[{day:2,shifts:[{start:'09:00',end:'17:00',overnight:false}]}]);
 assert.equal(calls.length,4);assert.ok(calls.every(c=>c[2]==='GET'));assert.doesNotMatch(JSON.stringify(result),/company|externalId|credential|TOKEN/);
});
test('rejects unlinked, non-staff, wrong query, stale authorization and wrong provider identity',async()=>{
 for(const [opts,user,query] of [[{link:false},actor,{}],[{}, {...actor,role:'DEVELOPER',effectiveRole:'DEVELOPER'},{}],[{},actor,{employeeId:'999'}]]){
  const {service,calls}=setup(opts);await assert.rejects(()=>service.read(user,query));assert.equal(calls.length,0);
 }
 const wrong=setup({detail:{id:9,company:{id:10},fired:false,currentWorkSchedule:{id:8}}});await assert.rejects(()=>wrong.service.read(actor,{}));assert.equal(wrong.calls.length,2);
 const revoked=setup({revoked:true});await assert.rejects(()=>revoked.service.read(actor,{}));
});
test('cyclic or inconsistent schedule is not presented as a concrete weekly roster',async()=>{
 const cyc=setup({v2:{cyclic:true,days:[]}});assert.equal((await cyc.service.read(actor,{})).kind,'complex');
 const bad=setup({schedule:{id:99,name:'Other',workScheduleTimetableList:[]}});await assert.rejects(()=>bad.service.read(actor,{}));
});
test('limited employee portal may only read own schedule',()=>{
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/schedule'),true);
 assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/schedule'),false);
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/schedule/99'),false);
});

test('management schedule uses a confirmed active same-unit link and rejects injected query or ordinary role',async()=>{
 const dev={id:'dev',unitId:'u',role:'DEVELOPER',effectiveRole:'DEVELOPER'};
 const binding=getSolidesDpBinding(dev,env);
 const row={id:'linked',dpExternalId:'7',companyExternalId:'10',providerBinding:binding};
 const calls=[],checks=[];
 const prisma={solidesDpLink:{findFirst:async({where})=>{checks.push(where);return where.id===row.id?row:null;}}};
 const reader={myWeeklySchedule:async(...args)=>{calls.push(args);return {kind:'weekly',days:[]};}};
 const service=createSolidesMySchedule({prisma,reader,env});
 assert.equal((await service.readManaged(dev,'linked',{})).kind,'weekly');
 assert.deepEqual(calls[0].slice(1),['7','10',true]);
 assert.ok(checks.every(w=>w.unitId==='u'&&w.providerBinding===binding&&w.user.isActive===true));
 await assert.rejects(()=>service.readManaged(actor,'linked',{}),{status:403});
 await assert.rejects(()=>service.readManaged(dev,'linked',{employeeId:'8'}),{status:400});
 await assert.rejects(()=>service.readManaged(dev,'other',{}),{status:404});
 assert.equal(calls.length,1);
});
