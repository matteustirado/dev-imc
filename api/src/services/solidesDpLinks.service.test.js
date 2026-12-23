import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesDpLinks,getSolidesDpBinding } from './solidesDpLinks.service.js';
import { getSolidesGestaoBinding } from './solidesLink.service.js';
const env={SOLIDES_UNIT_ID:'unit',SOLIDES_GESTAO_UNIT_NAME:'Demo',SOLIDES_GESTAO_TOKEN:'demo-gestao-token',SOLIDES_GESTAO_LINKS_ENABLED:'true',SOLIDES_DP_TOKEN:'demo-dp-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'s'.repeat(40)};
const actor={id:'admin',unitId:'unit',role:'ADMIN',effectiveRole:'ADMIN'};
const developer={id:'dev',unitId:'unit',role:'DEVELOPER',effectiveRole:'DEVELOPER'};
const target={id:'worker',name:'Pessoa',unitId:'unit',role:'RECEPTION',isActive:true};
function mock(){
 const records=[],audit=[],rh={unitId:'unit',userId:'worker',gestaoExternalId:'101',providerBinding:getSolidesGestaoBinding(actor,env),user:target};
 let persistedActors=[{...actor,isActive:true},{...developer,isActive:true}];
 let pairs=[{name:'Pessoa',dpExternalId:'1',gestaoExternalId:'101'}];
 const db={solidesGestaoLink:{findMany:async()=>[rh],findFirst:async({where})=>where.providerBinding===rh.providerBinding?rh:null},solidesDpLink:{findMany:async()=>records.map(r=>({...r,user:target})),findFirst:async({where})=>records.find(r=>r.unitId===where.unitId&&(where.OR?.some(c=>c.userId===r.userId||c.dpExternalId===r.dpExternalId)||(where.userId===r.userId&&where.providerBinding===r.providerBinding)))||null,create:async({data})=>{const r={...data,id:'link-1'};records.push(r);return r;},deleteMany:async({where})=>{const i=records.findIndex(r=>r.id===where.id&&r.unitId===where.unitId);if(i<0)return {count:0};records.splice(i,1);return {count:1};}},user:{findFirst:async({where})=>persistedActors.find(a=>a.id===where.id&&a.unitId===where.unitId&&a.role===where.role&&a.isActive===where.isActive)||null},auditEvent:{create:async({data})=>audit.push(data)}};
 db.$transaction=async callback=>callback(db);
 const reader={dpIdentityPairs:async()=>({companyId:'10',pairs,summary:{dpActive:1,rhActive:1,matched:1}})};
 return {service:createSolidesDpLinks({prisma:db,reader,env}),records,audit,change:()=>{pairs=[];},disableDev:()=>{persistedActors=persistedActors.filter(a=>a.id!==developer.id);}};
}
test('preview and approve use exact stable candidates, preserve access and audit new link',async()=>{
 const {service,records,audit}=mock();
 const preview=await service.preview(actor);
 assert.equal(preview.summary.ready,1);assert.equal(records.length,0);
 assert.equal((await service.approve(actor,{confirmed:true,version:preview.reviewVersion})).linked,1);
 assert.equal(records[0].userId,'worker');assert.equal(records[0].companyExternalId,'10');assert.equal(records[0].providerBinding,getSolidesDpBinding(actor,env));
 assert.equal(audit[0].action,'SOLIDES_DP_LINK_APPROVED');assert.equal((await service.preview(actor)).summary.alreadyLinked,1);
 assert.equal(await service.myLinked({...target,effectiveRole:target.role}),true);
 await assert.rejects(()=>service.approve(actor,{confirmed:true,version:preview.reviewVersion}),{status:409});
});
test('developer can confirm official matches and revoke with justification, with audit',async()=>{
 const {service,records,audit}=mock();
 const preview=await service.preview(developer);assert.equal(preview.canApprove,true);
 assert.equal((await service.approve(developer,{confirmed:true,version:preview.reviewVersion})).linked,1);
 assert.equal(records[0].approvedById,developer.id);
 assert.equal(audit[0].actorId,developer.id);
 assert.equal((await service.revoke(developer,'link-1',{confirmed:true,reason:'Revisao necessaria'})).revoked,true);
 assert.equal(audit[1].actorId,developer.id);
});
test('ordinary role, mismatched effective role and stale review cannot approve',async()=>{
 const {service,records,change}=mock();
 const preview=await service.preview(actor);
 for(const denied of [{...actor,role:'RECEPTION',effectiveRole:'RECEPTION'},{...developer,effectiveRole:'ADMIN'},{...actor,unitId:''}]){
  await assert.rejects(()=>service.preview(denied),{status:403});
  await assert.rejects(()=>service.approve(denied,{confirmed:true,version:preview.reviewVersion}),{status:403});
 }
 change();await assert.rejects(()=>service.approve(actor,{confirmed:true,version:preview.reviewVersion}),{status:409});
 assert.equal(records.length,0);
});
test('developer whose persisted active role is no longer valid cannot approve',async()=>{
 const {service,records,disableDev}=mock();
 const preview=await service.preview(developer);disableDev();
 await assert.rejects(()=>service.approve(developer,{confirmed:true,version:preview.reviewVersion}),{status:403});
 assert.equal(records.length,0);
});
test('explicit scoped revoke preserves source and user, logs audit',async()=>{
 const {service,records,audit}=mock();const preview=await service.preview(actor);
 await service.approve(actor,{confirmed:true,version:preview.reviewVersion});
 await assert.rejects(()=>service.revoke(actor,'link-1',{confirmed:false,reason:'Revisão necessária'}),{status:400});
 assert.equal((await service.revoke(actor,'link-1',{confirmed:true,reason:'Revisão necessária'})).revoked,true);
 assert.equal(records.length,0);assert.equal(audit[1].action,'SOLIDES_DP_LINK_REVOKED');
});
