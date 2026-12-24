import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesReader} from './solides.service.js';
import {createSolidesMySchedule} from './solidesMySchedule.service.js';
import {getSolidesDpBinding} from './solidesDpLinks.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';
const actor={id:'own',unitId:'u',role:'NONE',effectiveRole:'NONE'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_DP_TOKEN:'fictional-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'s'.repeat(40)};
const [year,month]=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(new Date()).split('-').map(Number);
const query={year:String(year),month:String(month)};
const employee={id:7,company:{id:10},fired:false,cpf:'private',pin:'private'};
const row={year,month,dayOfmonth:2,workSchedule:{id:8,name:'Troca',replacementWorkSchedule:true}};
const result={code:200,item:{employee,workSchedulesOfTheMonth:[row,{...row,dayOfmonth:3,workSchedule:{...row.workSchedule,replacementWorkSchedule:false}}]}};
function setup(data=result,{revoked=false}={}){
 const calls=[],binding=getSolidesDpBinding(actor,env);let n=0;
 const reader=createSolidesReader({env,fetchImpl:async(url,req)=>{calls.push([url.pathname,Object.fromEntries(url.searchParams),req.method]);const value=url.pathname==='/companies/cnpj'?[{id:10,cnpj:'12345678000195'}]:url.pathname==='/employee/find'?employee:url.pathname==='/employee-work-schedule/free-work-schedule/find-by-filter'?data:null;if(!value)assert.fail('Unexpected route');return new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}})}});
 const prisma={solidesDpLink:{findFirst:async({where})=>{assert.equal(where.userId,'own');assert.equal(where.providerBinding,binding);n++;return revoked&&n>1?null:{id:'link',dpExternalId:'7',companyExternalId:'10',providerBinding:binding}}}};
 return {service:createSolidesMySchedule({prisma,reader,env}),calls};
}
test('only explicitly marked replacements for the own linked worker are shown, no personal data leaks',async()=>{
 const x=setup();const r=await x.service.readChanges(actor,query);assert.deepEqual(r.items,[{date:`${year}-${String(month).padStart(2,'0')}-02`,name:'Troca'}]);assert.deepEqual(x.calls[2][1],{employeeId:'7',month:String(month),year:String(year)});assert.ok(x.calls.every(c=>c[2]==='GET'));assert.doesNotMatch(JSON.stringify(r),/private|cpf|pin/);
});
test('only verified empty arrays count as empty; wrong identity, invalid period and ambiguous rows reject',async()=>{
 const empty=await setup({...result,item:{...result.item,workSchedulesOfTheMonth:[]}}).service.readChanges(actor,query);assert.deepEqual(empty.items,[]);
 for(const data of [{code:200,item:null},{...result,item:{...result.item,employee:{...employee,id:8}}},{...result,item:{...result.item,workSchedulesOfTheMonth:[row,row]}},{...result,item:{...result.item,workSchedulesOfTheMonth:[{...row,dayOfmonth:32}]}}])await assert.rejects(()=>setup(data).service.readChanges(actor,query));
 for(const q of [{...query,employeeId:'999'},{...query,month:'13'},{year:'1900',month:'1'}]){const x=setup();await assert.rejects(()=>x.service.readChanges(actor,q));assert.equal(x.calls.length,0);}
 await assert.rejects(()=>setup(result,{revoked:true}).service.readChanges(actor,query),{status:404});
 assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/schedule-changes'),true);assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/schedule-changes'),false);assert.equal(limitedStaffRouteAllowed('GET','/api/solides/me/schedule-changes/7'),false);
});