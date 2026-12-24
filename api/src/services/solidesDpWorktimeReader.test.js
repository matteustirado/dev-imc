import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesReader} from './solides.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';

const actor={id:'own',unitId:'u',role:'NONE',effectiveRole:'NONE'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_DP_TOKEN:'fictional-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',SOLIDES_DP_BALANCE_READ_ENABLED:'true'};
const period={from:'2026-12-01',to:'2026-12-22',startMs:Date.parse('2026-12-01T00:00:00-03:00'),endMs:Date.parse('2026-12-22T23:59:59.999-03:00')};
const page=(rows=[])=>({content:rows,number:0,numberOfElements:rows.length,totalElements:rows.length,last:true,first:true,totalPages:rows.length?1:0,size:100});
const row={id:1,employeeId:7,date:'2026-12-06T00:00:00-03:00',dateInFull:'2026-12-06T22:00:00-03:00',dateOutFull:'2026-12-07T02:00:00-03:00',status:'APPROVED',employeePin:'private',photoIn:{id:3}};
const summary={success:true,status:200,item:{periodBalance:{balanceMinutes:-120,plannedMinutes:480,workedMinutes:360,startDate:'01/12/2026',endDate:'22/12/2026'},totalBalance:{balanceMinutes:50,endDate:'22/12/2026'},dailyAverage:{averageMinutesPerDay:360,workedDays:1}}};
function setup(payload,detail={id:7,company:{id:10},fired:false}){
 const calls=[];
 const reader=createSolidesReader({env,fetchImpl:async(url,req)=>{
  calls.push({path:url.pathname,host:url.hostname,params:Object.fromEntries(url.searchParams),method:req.method,body:req.body});
  let value;
  if(url.pathname==='/companies/cnpj')value=[{id:10,cnpj:'12345678000195'}];
  else if(url.pathname==='/employee/find')value=detail;
  else if(['/punch/','/v2/balance/summary'].includes(url.pathname))value=payload;
  else assert.fail('Unexpected provider request');
  return new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});
 }});
 return {reader,calls};
}
test('history returns authoritative empty page with partial validation and documented millisecond bounds',async()=>{
 const {reader,calls}=setup(page());
 assert.deepEqual(await reader.myWorktime(actor,'history','7','10',period),{items:[],validation:'partial'});
 assert.equal(calls[2].host,'apis.tangerino.com.br');
 assert.equal(calls[2].params.employeeId,'7');
 assert.equal(calls[2].params.startDateInMillis,String(period.startMs));
 assert.equal(calls[2].params.showSecurityCode,'false');
});
test('history projects only timestamps/status of the same worker, preserving overnight shifts',async()=>{
 const {reader}=setup(page([row]));
 const result=await reader.myWorktime(actor,'history','7','10',period);
 assert.deepEqual(result.items,[{id:'1',date:'2026-12-06',entry:'2026-12-07T01:00:00.000Z',exit:'2026-12-07T05:00:00.000Z',status:'APPROVED',excluded:null}]);
 assert.doesNotMatch(JSON.stringify(result),/private|photo|employeeId/);
});
test('history rejects wrong identity, malformed timestamps and inconsistent page metadata',async()=>{
 for(const payload of [page([{...row,employeeId:8}]),page([{...row,employeeId:undefined}]),page([{...row,dateInFull:'bad'}]),page([{...row,date:'2026-11-01T00:00:00-03:00'}]),{...page(),totalElements:1},page([row,row])]){
  await assert.rejects(()=>setup(payload).reader.myWorktime(actor,'history','7','10',period),{code:'INVALID_PROVIDER_RESPONSE'});
 }
});
test('balance uses verified millisecond date format and returns only official values',async()=>{
 const {reader,calls}=setup(summary);
 const value=await reader.myWorktime(actor,'balance','7','10',period);
 assert.deepEqual(value,{balance:{periodMinutes:-120,totalMinutes:50,plannedMinutes:480,workedMinutes:360,averageMinutes:360,workedDays:1},validation:'partial'});
 assert.equal(calls[2].method,'POST');
 assert.deepEqual(JSON.parse(calls[2].body),{employeeId:7,startDate:period.startMs,endDate:period.endMs});
});
test('balance never turns missing or malformed official values into zero',async()=>{
 const empty=setup({success:true,status:200,item:null});
 assert.deepEqual(await empty.reader.myWorktime(actor,'balance','7','10',period),{balance:null,validation:'partial'});
 for(const payload of [{success:false,item:null},{success:true,item:{periodBalance:{balanceMinutes:0}}},{...summary,item:{...summary.item,periodBalance:{...summary.item.periodBalance,employeeId:8}}}]){
  await assert.rejects(()=>setup(payload).reader.myWorktime(actor,'balance','7','10',period),{code:'INVALID_PROVIDER_RESPONSE'});
 }
});
test('only own read routes allowed to limited portal staff',()=>{
 for(const kind of ['history','balance']){
  assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/'+kind),true);
  assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/'+kind),false);
  assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/'+kind+'/7'),false);
 }
});

test('real provider sends epoch milliseconds in full entry/exit fields and date-only business day',async()=>{
 const recorded={...row,date:'2026-12-06',dateIn:79200000,dateInFull:Date.parse('2026-12-06T22:00:00-03:00'),dateOut:null,dateOutFull:null,excluded:false};
 const r=await setup(page([recorded])).reader.myWorktime(actor,'history','7','10',period);
 assert.deepEqual(r.items,[{id:'1',date:'2026-12-06',entry:'2026-12-07T01:00:00.000Z',exit:null,status:'APPROVED',excluded:false}]);
 for(const invalid of [79200000,1700000000,-1,1.5,Date.parse('2026-11-01T00:00:00Z')]){
  await assert.rejects(()=>setup(page([{...recorded,dateInFull:invalid}])).reader.myWorktime(actor,'history','7','10',period),{code:'INVALID_PROVIDER_RESPONSE'});
 }
});

test('balance supports numeric summary dates and missing optional period labels without inventing values',async()=>{
 const numeric={...summary,item:{periodBalance:{balanceMinutes:0,startDate:period.startMs,endDate:period.endMs},totalBalance:{balanceMinutes:-30,endDate:period.endMs}}};
 const result=await setup(numeric).reader.myWorktime(actor,'balance','7','10',period);
 assert.deepEqual(result.balance,{periodMinutes:0,totalMinutes:-30,plannedMinutes:null,workedMinutes:null,averageMinutes:null,workedDays:null});
 const missing={success:true,item:{periodBalance:{balanceMinutes:0},totalBalance:{balanceMinutes:0}}};
 assert.equal((await setup(missing).reader.myWorktime(actor,'balance','7','10',period)).balance.totalMinutes,0);
 const mismatch={...numeric,item:{...numeric.item,periodBalance:{...numeric.item.periodBalance,startDate:Date.parse('2026-11-01T00:00:00Z')}}};
 await assert.rejects(()=>setup(mismatch).reader.myWorktime(actor,'balance','7','10',period),{code:'INVALID_PROVIDER_RESPONSE'});
});
test('management reader applies company and collaborator checks for official history and balance',async()=>{
 for(const kind of ['history','balance']){
  const role='DEVELOPER',manager={...actor,role,effectiveRole:role};
  const {reader,calls}=setup(kind==='history'?page():summary);
  const result=await reader.managedDpWorktime(manager,kind,'7','10',period);
  assert.ok(kind==='history'?Array.isArray(result.items):Number.isSafeInteger(result.balance.totalMinutes));
  assert.equal(calls.length,3);
  const denied=setup(page());
  await assert.rejects(()=>denied.reader.managedDpWorktime(actor,kind,'7','10',period),{status:403});
  assert.equal(denied.calls.length,0);
  const wrong=setup(page(),{id:7,company:{id:11},fired:false});
  await assert.rejects(()=>wrong.reader.managedDpWorktime(manager,kind,'7','10',period),{status:404});
  assert.equal(wrong.calls.length,2);
  assert.equal(limitedStaffRouteAllowed('GET','/api/solides/dp/'+kind+'/link'),false);
 }
});
