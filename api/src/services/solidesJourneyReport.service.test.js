import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesJourneyReport} from './solidesJourneyReport.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';
const actor={id:'admin',unitId:'u',role:'ADMIN',effectiveRole:'ADMIN'};
const q={from:'2026-12-01',to:'2026-12-22',page:'1'};
const targets=Array.from({length:6},(_,i)=>({id:'link'+i,name:'Colaborador '+i}));
function setup({changed=false}={}){
 let checks=0;const calls=[];
 const worktime={managedTargets:async()=>{checks++;return changed&&checks>1?targets.slice(1):targets},readManaged:async(a,id,range,kind)=>{assert.equal(a,actor);assert.equal(kind,'balance');assert.deepEqual(range,{from:q.from,to:q.to});calls.push(id);if(id==='link1')throw new Error('private error');if(id==='link2')return {balance:null};return {balance:{plannedMinutes:0,workedMinutes:120,periodMinutes:120,totalMinutes:-60,workedDays:1}};}};
 const schedule={readManaged:async(a,id)=>{assert.equal(a,actor);return id==='link1'?{kind:'complex'}:{kind:'weekly',name:'Escala atual',days:[]}}};
 return {service:createSolidesJourneyReport({worktime,schedule,now:()=>new Date('2026-12-23T15:00:00Z')}),calls};
}
test('report paginates scoped links, preserves zero and negative values, distinguishes missing information',async()=>{
 const {service,calls}=setup();const a=await service.read(actor,q);assert.equal(a.total,6);assert.equal(a.rows.length,4);assert.equal(a.nextPage,2);assert.equal(a.rows[0].plannedMinutes,0);assert.equal(a.rows[0].totalMinutes,-60);assert.equal(a.rows[1].balanceStatus,'unavailable');assert.equal(a.rows[1].workedMinutes,null);assert.equal(a.rows[2].balanceStatus,'empty');assert.equal(a.rows[2].periodMinutes,null);assert.equal(a.rows[1].scheduleStatus,'complex');assert.doesNotMatch(JSON.stringify(a),/private error/);const b=await service.read(actor,{...q,page:'2',snapshot:a.snapshot});assert.equal(b.rows.length,2);assert.equal(b.nextPage,null);assert.deepEqual(calls,targets.map(t=>t.id));
});
test('rejects nonmanagement, delegated roles, arbitrary IDs, invalid range and inconsistent snapshot',async()=>{
 const {service,calls}=setup();await assert.rejects(()=>service.read({...actor,role:'NONE',effectiveRole:'NONE'},q),{status:403});await assert.rejects(()=>service.read({...actor,effectiveRole:'DEVELOPER'},q),{status:403});for(const query of [{...q,employeeId:'external'},{...q,page:'0'},{...q,page:'2'},{...q,to:'2026-12-30'}])await assert.rejects(()=>service.read(actor,query));assert.equal(calls.length,0);await assert.rejects(()=>setup({changed:true}).service.read(actor,q),{code:'JOURNEY_REPORT_CHANGED'});assert.equal(limitedStaffRouteAllowed('GET','/api/solides/dp/journey-report'),false);
});