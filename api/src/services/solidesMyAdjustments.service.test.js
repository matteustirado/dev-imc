import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesReader} from './solides.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';
import {parseWorktimePeriod} from './solidesMyWorktime.service.js';

const actor={id:'own',unitId:'u',role:'NONE',effectiveRole:'NONE'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_DP_TOKEN:'fictional-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'s'.repeat(40)};
const p={from:'2026-12-01',to:'2026-12-31',startMs:Date.parse('2026-12-01T00:00:00-03:00'),endMs:Date.parse('2026-12-31T23:59:59.999-03:00')};
const json=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
function setup(rows,detail={id:7,company:{id:10},fired:false}){
 const calls=[];
 const reader=createSolidesReader({env,fetchImpl:async(url,req)=>{
  calls.push([url.pathname,url.search,req.method]);
  if(url.pathname==='/companies/cnpj')return json([{id:10,cnpj:'12345678000195'}]);
  if(url.pathname==='/employee/find')return json(detail);
  if(url.pathname==='/v2/adjustments/employees/7')return json(rows);
  assert.fail('Unexpected request');
 }});
 return {reader,calls};
}
const row={id:1,reason:'Férias',status:'APROVADO',startDate:'2026-12-05',endDate:'2026-12-12',allDay:true,observation:'Sensitive note',attachment:'secret'};
test('returns only scoped, minimal adjustment fields; does not transmit observations or attachments',async()=>{
 const {reader,calls}=setup([row]);
 const result=await reader.myWorktime(actor,'adjustments','7','10',p);
 assert.deepEqual(result.items,[{id:'1',reason:'Férias',status:'APROVADO',from:'2026-12-05',to:'2026-12-12',allDay:true}]);
 assert.equal(calls.length,3);assert.ok(calls.every(c=>c[2]==='GET'));assert.match(calls[2][1],/startDate=/);
 assert.doesNotMatch(JSON.stringify(result),/Sensitive|secret|employeeId|observation|attachment/);
});
test('empty is reported as returned empty, not a calculated balance, and malformed or out-of-scope data rejects',async()=>{
 const empty=setup([]);assert.deepEqual((await empty.reader.myWorktime(actor,'adjustments','7','10',p)).items,[]);
 for(const rows of [[{...row,status:'unknown'}],[{...row,endDate:'2026-11-29'}],[{...row,employeeId:8}],[{...row,startDate:'invalid'}],[row,row],{items:[row]}]){
  const {reader}=setup(rows);await assert.rejects(()=>reader.myWorktime(actor,'adjustments','7','10',p));
 }
 const wrong=setup([row],{id:8,company:{id:10},fired:false});
 await assert.rejects(()=>wrong.reader.myWorktime(actor,'adjustments','7','10',p));assert.equal(wrong.calls.length,2);
});
test('limited staff only reads own adjustment endpoint; future dates allowed for adjustments only',()=>{
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/adjustments'),true);
 assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/adjustments'),false);
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/adjustments/7'),false);
 const now=new Date('2026-12-23T15:00:00Z');
 assert.doesNotThrow(()=>parseWorktimePeriod({from:'2027-01-01',to:'2027-01-31'},now,true));
 assert.throws(()=>parseWorktimePeriod({from:'2027-01-01',to:'2027-01-31'},now));
});

test('management reader explicitly permits real DEV and ADMIN roles but not ordinary staff',async()=>{
 for(const role of ['ADMIN','DEVELOPER']){
  const {reader,calls}=setup([row]);const user={...actor,role,effectiveRole:role};
  assert.equal((await reader.managedDpAdjustments(user,'7','10',p)).items.length,1);
  assert.equal(calls.length,3);
 }
 const {reader,calls}=setup([row]);
 await assert.rejects(()=>reader.managedDpAdjustments(actor,'7','10',p),{status:403});
 assert.equal(calls.length,0);
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/dp/adjustment-targets'),false);
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/dp/adjustments/7'),false);
});
