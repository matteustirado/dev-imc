import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTeamGestaoLink, attachTeamGestaoLink } from './teamGestaoLink.js';
const actor={id:'manager',unitId:'u',role:'ADMIN',effectiveRole:'ADMIN'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_GESTAO_UNIT_NAME:'Unit',SOLIDES_GESTAO_TOKEN:'test-token',JWT_SECRET:'x'.repeat(40),SOLIDES_GESTAO_LINKS_ENABLED:'true'};
const data={name:'Pessoa Demo',gestaoExternalId:'123',gestaoLinkConfirmed:true};
const reader={getGestaoDetail:async()=>({profile:{name:'Pessoa Demo'}})};
const member={id:'staff',unitId:'u',role:'NONE',isActive:true};
async function prepare(overrides={}){return prepareTeamGestaoLink({actor,data,role:'NONE',reader,env,...overrides});}
const fake=(existing=[])=>{const events=[];const created=[];return {events,created,tx:{user:{findFirst:async()=>({id:'manager'})},solidesGestaoLink:{findMany:async()=>existing,create:async({data})=>{created.push(data);return{id:'link'};}},auditEvent:{create:async({data})=>events.push(data)}}};};
test('standalone account remains independent; link requires manager, confirmed selection and configured unit',async()=>{
 assert.equal(await prepare({data:{name:'Avulsa'}}),null);
 await assert.rejects(()=>prepare({actor:{...actor,role:'DEVELOPER',effectiveRole:'DEVELOPER'}}),{code:'LINK_ACCESS_DENIED'});
 await assert.rejects(()=>prepare({role:'DEVELOPER'}),{code:'LINK_ACCESS_DENIED'});
 await assert.rejects(()=>prepare({data:{...data,gestaoLinkConfirmed:false}}),{code:'INVALID_LINK'});
 await assert.rejects(()=>prepare({actor:{...actor,unitId:'other'}}),{code:'SOLIDES_LINKS_DISABLED'});
 await assert.rejects(()=>prepare({data:{...data,name:'Outro'}}),{code:'IDENTITY_MISMATCH'});
});
test('link participates in caller transaction and audits actual approver without touching member role',async()=>{
 const link=await prepare();const {tx,events,created}=fake();
 await attachTeamGestaoLink(tx,{actor,member,link,env});
 assert.equal(created[0].userId,'staff');assert.equal(created[0].approvedById,'manager');assert.equal(events[0].action,'SOLIDES_GESTAO_LINK_APPROVED');assert.equal(member.role,'NONE');
 await assert.rejects(()=>attachTeamGestaoLink(tx,{actor,member:{...member,unitId:'other'},link,env}),{code:'LINK_ACCESS_DENIED'});
});
test('mismatched existing association cannot be replaced and same verified association is idempotent',async()=>{
 const link=await prepare();const wrong=fake([{id:'old',userId:'other',gestaoExternalId:'123',providerBinding:link.providerBinding}]);
 await assert.rejects(()=>attachTeamGestaoLink(wrong.tx,{actor,member,link,env}),{code:'LINK_ALREADY_EXISTS'});assert.equal(wrong.created.length,0);
 const same=fake([{id:'old',userId:'staff',gestaoExternalId:'123',providerBinding:link.providerBinding}]);
 assert.equal((await attachTeamGestaoLink(same.tx,{actor,member,link,env})).id,'old');assert.equal(same.created.length,0);
});