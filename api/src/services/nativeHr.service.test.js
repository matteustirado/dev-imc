import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeHrService} from './nativeHr.service.js';
import {limitedStaffRouteAllowed} from './staffPortalPolicy.js';

const admin={id:'mgr',role:'ADMIN',effectiveRole:'ADMIN',unitId:'unit',isActive:true};
const staff={id:'staff',role:'NONE',effectiveRole:'NONE',limitedPortalAccess:true,unitId:'unit',isActive:true};
const credential='$2b$12$'+'x'.repeat(53);
const eligible={...staff,name:'Pessoa',username:'pessoa',password:'staffportal:v1:'+credential,staffProfile:{position:'Atendente'}};

function mock(overrides={}){
 const audit=[],updates=[],created=[],reads=[];
 const db={
  $transaction:async fn=>fn(db),
  user:{findMany:async o=>{reads.push(o);return [eligible]}},
  hrProgram:{count:async()=>0,create:async o=>{created.push(o);return {id:'p',...o.data}},findMany:async o=>{reads.push(o);return []},findFirst:async o=>{reads.push(o);return {id:'p',status:'OPEN'}},updateMany:async o=>{updates.push(o);return {count:1}}},
  hrAssignment:{count:async()=>0,findMany:async o=>{reads.push(o);return []},findFirst:async o=>{reads.push(o);return {id:'a',status:'PENDING',program:{kind:'training',items:['Etapa 1','Etapa 2'],status:'OPEN'}}},updateMany:async o=>{updates.push(o);return {count:1}}},
  hrSuggestion:{count:async()=>0,create:async o=>{created.push(o);return{id:'s',...o.data}},findMany:async o=>{reads.push(o);return []},findFirst:async o=>{reads.push(o);return {id:'s',status:'PENDING'}},updateMany:async o=>{updates.push(o);return {count:1}}},
  auditEvent:{create:async o=>audit.push(o.data)}
 };
 for(const [table,value] of Object.entries(overrides)){db[table]={...db[table],...value}}
 return {service:createNativeHrService(db),audit,updates,created,reads};
}
test('limited portal may use only native self-service routes plus official own profiler',()=>{
 for(const path of ['/api/hr/status','/api/hr/me/survey','/api/hr/me/pdi','/api/solides/me/profiler'])assert.equal(limitedStaffRouteAllowed('GET',path),true);
 assert.equal(limitedStaffRouteAllowed('POST','/api/hr/me/suggestion'),true);
 assert.equal(limitedStaffRouteAllowed('PATCH','/api/hr/me/assignments/id'),true);
 assert.equal(limitedStaffRouteAllowed('GET','/api/hr/admin/survey'),false);
 assert.equal(limitedStaffRouteAllowed('PATCH','/api/hr/admin/assignments/id/verify'),false);
 assert.equal(limitedStaffRouteAllowed('POST','/api/solides/me/profiler'),false);
});
test('system, DEV and unprovisioned account cannot administer private HR',async()=>{
 const {service,reads}=mock();
 for(const actor of [staff,{...admin,role:'DEVELOPER',effectiveRole:'DEVELOPER'},{...admin,role:'DEVELOPER',effectiveRole:'SYSTEM'}])await assert.rejects(()=>service.management(actor,'survey'),{status:403});
 await assert.rejects(()=>service.mine({...staff,limitedPortalAccess:false},'survey'),{status:403});
 assert.equal(reads.length,0);
});
test('readiness checks new tables and own lists are scoped to caller',async()=>{
 const {service,reads}=mock();
 assert.deepEqual(await service.readiness(staff),{available:true});
 await service.mine(staff,'survey');await service.mine(staff,'suggestion');
 assert.deepEqual(reads[0].where,{employeeId:'staff',program:{unitId:'unit',kind:'survey'}});
 assert.deepEqual(reads[1].where,{unitId:'unit',authorId:'staff'});
 const broken=mock({hrProgram:{count:async()=>{throw Error('table missing')}}});
 await assert.rejects(()=>broken.service.readiness(admin));
});
test('publish verifies roster and requires confirmation; no raw response recorded in audit',async()=>{
 const {service,audit,created}=mock();
 const body={title:'Pesquisa diária',description:'',items:['Como foi?'],employeeIds:['staff'],confirmed:true};
 await assert.rejects(()=>service.publish(admin,'survey',{...body,confirmed:false}),{status:400});
 await assert.rejects(()=>service.publish(admin,'survey',{...body,employeeIds:['staff','out']}),{status:400});
 const p=await service.publish(admin,'survey',body);assert.equal(p.id,'p');
 assert.equal(created[0].data.unitId,'unit');
 assert.deepEqual(created[0].data.assignments.create,[{employeeId:'staff'}]);
 assert.deepEqual(audit[0].details,{kind:'survey',participantCount:1});
});
test('PDI requires a valid future due date; invalid calendar day rejected',async()=>{
 const {service,created}=mock(),body={title:'Meta',description:'',items:['Ação'],employeeIds:['staff'],confirmed:true};
 await assert.rejects(()=>service.publish(admin,'pdi',body),{status:400});
 await assert.rejects(()=>service.publish(admin,'pdi',{...body,dueDate:'2099-02-30'}),{status:400});
 await service.publish(admin,'pdi',{...body,dueDate:'2099-12-01'});
 assert.equal(created[0].data.dueAt.toISOString(),'2099-12-01T12:00:00.000Z');
});
test('training saves progress, only completed actions can be submitted',async()=>{
 const {service,updates,audit}=mock();
 await assert.rejects(()=>service.submit(staff,'a',{answer:[true,false],submit:true}),{status:400});
 assert.deepEqual(await service.submit(staff,'a',{answer:[true,false],submit:false}),{status:'IN_PROGRESS'});
 assert.deepEqual(updates[0].where.employeeId,'staff');assert.equal(updates[0].where.program.unitId,'unit');
 assert.deepEqual(await service.submit(staff,'a',{answer:[true,true],submit:true}),{status:'SUBMITTED'});
 assert.deepEqual(audit.at(-1).details,{kind:'training'});
});
test('survey responds exactly once, cannot save incomplete or answer another record',async()=>{
 const {service,updates}=mock({hrAssignment:{findFirst:async o=>o.where.id==='foreign'?null:{status:'PENDING',program:{kind:'survey',items:['Pergunta'],status:'OPEN'}}}});
 await assert.rejects(()=>service.submit(staff,'foreign',{answer:['Texto'],submit:true}),{status:404});
 await assert.rejects(()=>service.submit(staff,'a',{answer:[''],submit:true}),{status:400});
 await service.submit(staff,'a',{answer:['Resposta'],submit:true});
 assert.deepEqual(updates[0].data.answer,['Resposta']);
 const duplicate=mock({hrAssignment:{findFirst:async()=>({status:'SUBMITTED',program:{kind:'survey',items:['Pergunta'],status:'OPEN'}})}});
 await assert.rejects(()=>duplicate.service.submit(staff,'a',{answer:['Outra'],submit:true}),{status:409});
});
test('only submitted assignments can be verified; close is scoped and preserves history',async()=>{
 const {service,updates}=mock({hrAssignment:{findFirst:async()=>({status:'SUBMITTED'})}});
 await service.verify(admin,'a',{confirmed:true});
 assert.equal(updates[0].where.program.unitId,'unit');assert.equal(updates[0].where.employee.unitId,'unit');
 assert.deepEqual(updates[0].where.program.kind.in,['onboarding','training','pdi']);
 await service.close(admin,'training','p',{confirmed:true});
 assert.deepEqual(updates[1].where,{id:'p',unitId:'unit',kind:'training',status:'OPEN'});
});
test('suggestions are explicit identified submissions with a controlled gerência response',async()=>{
 const {service,created,updates,audit}=mock();
 await service.suggest(staff,{title:'Ideia',content:'Melhorar espaço',confirmed:true});
 assert.equal(created[0].data.authorId,'staff'); assert.equal(created[0].data.unitId,'unit');
 assert.deepEqual(audit[0].details,{});
 await assert.rejects(()=>service.reviewSuggestion(staff,'s',{status:'ACCEPTED',reply:'Ok',confirmed:true}),{status:403});
 await service.reviewSuggestion(admin,'s',{status:'ACCEPTED',reply:'Vamos avaliar',confirmed:true});
 assert.equal(updates[0].where.unitId,'unit');assert.equal(updates[0].where.author.unitId,'unit');assert.equal(updates[0].data.reviewerId,'mgr');
});