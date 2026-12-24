import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesMyWorktime, parseWorktimePeriod } from './solidesMyWorktime.service.js';
import { getSolidesDpBinding } from './solidesDpLinks.service.js';

const actor={id:'own',unitId:'u',role:'NONE',effectiveRole:'NONE'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_DP_TOKEN:'fictional-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'s'.repeat(40)};
const now=()=>new Date('2026-12-23T02:00:00Z');
const query={from:'2026-12-01',to:'2026-12-22'};

function setup({linked=true,revoked=false}={}){
 const requests=[],checks=[];
 const providerBinding=getSolidesDpBinding(actor,env);
 const link={id:'verified',dpExternalId:'7',companyExternalId:'10',providerBinding};
 const prisma={solidesDpLink:{findFirst:async({where})=>{checks.push(where);return linked&&!(revoked&&checks.length>1)?link:null;}}};
 const reader={myWorktime:async(...args)=>{requests.push(args);return {items:[]};}};
 return {service:createSolidesMyWorktime({prisma,reader,env,now}),requests,checks};
}

test('period follows Sao Paulo calendar, includes both dates, bounds history to 31 days',()=>{
 const p=parseWorktimePeriod(query,now());
 assert.equal(p.startMs,Date.parse('2026-12-01T00:00:00-03:00'));
 assert.equal(p.endMs,Date.parse('2026-12-22T23:59:59.999-03:00'));
 for(const q of [{...query,employeeId:'15'},{from:'2026-12-31',to:'2026-12-31'},{from:'2026-02-30',to:'2026-02-30'},{from:'2026-11-01',to:'2026-12-22'},{from:'2026-12-16',to:'2026-12-01'},{from:['2026-12-01'],to:'2026-12-22'},{}]){
  assert.throws(()=>parseWorktimePeriod(q,now()),{status:400});
 }
});

test('uses only a verified own active unit link and rechecks it after provider response',async()=>{
 const {service,requests,checks}=setup();
 const result=await service.read(actor,'history',query);
 assert.equal(requests.length,1);assert.equal(requests[0][2],'7');assert.equal(requests[0][3],'10');
 assert.equal(checks.length,2);
 assert.ok(checks.every(x=>x.userId===actor.id&&x.unitId===actor.unitId&&x.user.isActive===true&&x.user.role.in.every(role=>!['PROCUREMENT','DJ'].includes(role))));
 assert.equal(checks[1].id,'verified');
 assert.deepEqual(result.items,[]);
 assert.deepEqual([result.from,result.to],[query.from,query.to]);
});

test('rejects wrong role, injected identity, unsupported kind, unlinked and revoked access',async()=>{
 for(const [opts,user,kind,q] of [[{}, {...actor,role:'DEVELOPER',effectiveRole:'DEVELOPER'},'history',query],[{},actor,'history',{...query,employeeId:'8'}],[{},actor,'unsupported',query],[{linked:false}, actor,'balance',query]]){
  const {service,requests}=setup(opts);
  await assert.rejects(()=>service.read(user,kind,q));
  assert.equal(requests.length,0);
 }
 const {service,requests}=setup({revoked:true});
 await assert.rejects(()=>service.read(actor,'history',query),{status:404});
 assert.equal(requests.length,1);
});

test('management reads only approved same-unit links and never accepts an arbitrary provider identifier',async()=>{
 const dev={id:'dev',unitId:'u',role:'DEVELOPER',effectiveRole:'DEVELOPER'};
 const binding=getSolidesDpBinding(dev,env);
 const row={id:'linked',dpExternalId:'7',companyExternalId:'10',providerBinding:binding,user:{id:'worker',name:'Colaborador',unitId:'u',role:'NONE',isActive:true}};
 const calls=[];
 const prisma={solidesDpLink:{
  findMany:async({where})=>{assert.equal(where.unitId,'u');assert.equal(where.providerBinding,binding);assert.ok(where.user.role.in.every(role=>!['PROCUREMENT','DJ'].includes(role)));return [row];},
  findFirst:async({where})=>{assert.equal(where.unitId,'u');assert.equal(where.providerBinding,binding);return where.id===row.id?row:null;}
 }};
 const reader={managedDpAdjustments:async(...args)=>{calls.push(args);return {items:[]};}};
 const service=createSolidesMyWorktime({prisma,reader,env,now});
 assert.deepEqual(await service.managedTargets(dev),[{id:'linked',name:'Colaborador'}]);
 assert.deepEqual((await service.readManaged(dev,'linked',query)).items,[]);
 assert.equal(calls[0][1],'7');assert.equal(calls[0][2],'10');
 await assert.rejects(()=>service.readManaged(dev,'other-unit',query),{status:404});
 await assert.rejects(()=>service.readManaged(actor,'linked',query),{status:403});
 await assert.rejects(()=>service.readManaged({...dev,effectiveRole:'ADMIN'},'linked',query),{status:403});
 assert.equal(calls.length,1);
});

test('manager reads only approved links for history and balance and does not allow future ranges',async()=>{
 const user={id:'manager',unitId:'u',role:'ADMIN',effectiveRole:'ADMIN'};
 const binding=getSolidesDpBinding(user,env);
 const row={id:'linked',dpExternalId:'7',companyExternalId:'10',providerBinding:binding};
 const calls=[],checks=[];
 const prisma={solidesDpLink:{findFirst:async({where})=>{checks.push(where);return where.id==='linked'?row:null;}}};
 const reader={managedDpWorktime:async(...args)=>{calls.push(args);return {items:[]};}};
 const service=createSolidesMyWorktime({prisma,reader,env,now});
 await service.readManaged(user,'linked',query,'history');
 await service.readManaged(user,'linked',query,'balance');
 assert.deepEqual(calls.map(x=>x.slice(1,4)),[['history','7','10'],['balance','7','10']]);
 assert.ok(checks.every(x=>x.unitId==='u'&&x.providerBinding===binding&&x.user.isActive===true));
 await assert.rejects(()=>service.readManaged(user,'linked',{from:'2027-01-01',to:'2027-01-02'},'history'),{status:400});
 await assert.rejects(()=>service.readManaged(actor,'linked',query,'balance'),{status:403});
 await assert.rejects(()=>service.readManaged(user,'other',query,'history'),{status:404});
 assert.equal(calls.length,2);
});
