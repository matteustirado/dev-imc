import test from 'node:test';
import assert from 'node:assert/strict';
import { checkExistingPortalLink, linkStaffPortalAccountsTx } from './staffPortalLink.service.js';

const hash='$2b$12$'+'a'.repeat(53);
const staff = {id:'staff',username:'test',unitId:'unit',role:'ADMIN',isActive:true,password:hash,name:'Pessoa Exemplo',email:'staff@example.invalid',staffProfile:{cpf:'529.982.247-25',birthDate:new Date('1990-01-01'),position:'Gerente'}};
const client = {id:'client',username:'test',unitId:'unit',fullName:'Pessoa Exemplo',email:'site@example.invalid',cpf:'52998224725',birthDate:new Date('1990-01-01'),mirrorStaffUserId:null};
const base = {username:'test',staff,client,unitId:'unit'};

test('proof includes valid CPF, birth date, normalized name and exact username', () => {
  assert.equal(checkExistingPortalLink(base),'READY');
  assert.equal(checkExistingPortalLink({...base,client:{...client,cpf:'11111111111'}}),'IDENTITY_INCOMPLETE');
  assert.equal(checkExistingPortalLink({...base,client:{...client,birthDate:new Date('2000-01-01')}}),'IDENTITY_MISMATCH');
  assert.equal(checkExistingPortalLink({...base,client:{...client,username:'other'}}),'USERNAME_MISMATCH');
  assert.equal(checkExistingPortalLink({...base,client:{...client,fullName:'Outro nome'}}),'IDENTITY_MISMATCH');
});
test('rejects other unit, disabled staff, terminal, conflicting linked or e-mail account', () => {
  assert.equal(checkExistingPortalLink({...base,client:{...client,unitId:'other'}}),'INELIGIBLE_OR_UNIT_MISMATCH');
  assert.equal(checkExistingPortalLink({...base,staff:{...staff,isActive:false}}),'INELIGIBLE_OR_UNIT_MISMATCH');
  assert.equal(checkExistingPortalLink({...base,staff:{...staff,role:'DEVELOPER',staffProfile:{...staff.staffProfile,position:'Sistema'}}}),'INELIGIBLE_OR_UNIT_MISMATCH');
  assert.equal(checkExistingPortalLink({...base,client:{...client,mirrorStaffUserId:'other'}}),'LINK_CONFLICT');
  assert.equal(checkExistingPortalLink({...base,staffOtherMirror:{id:'other'}}),'LINK_CONFLICT');
  assert.equal(checkExistingPortalLink({...base,otherStaffEmail:{id:'other'}}),'EMAIL_CONFLICT');
  assert.equal(checkExistingPortalLink({...base,otherClientEmail:{id:'other'}}),'EMAIL_CONFLICT');
});

function fixture({row=client, actor=staff, otherStaffEmail=null,otherClientEmail=null}={}) {
 let current={...row}, changes=[], sessions=[], audit=[];
 const tx={
  user:{
   findUnique:async ({where})=>where.username===staff.username?actor:null,
   findFirst:async()=>otherStaffEmail
  },
  clientAccount:{
   findUnique:async({where})=>where.username===current.username||where.mirrorStaffUserId===current.mirrorStaffUserId&&where.mirrorStaffUserId?current:null,
   findFirst:async()=>otherClientEmail,
   updateMany:async({where,data})=>{changes.push({where,data});current={...current,...data};return {count:1};}
  },
  clientPortalSession:{deleteMany:async input=>sessions.push(input)},
  auditEvent:{create:async input=>audit.push(input)}
 };
 return {tx,changes,sessions,audit};
}
const params={actorUsername:'test',usernames:['test'],unitId:'unit'};
test('review is read-only; exact approved plan writes only mirror, revokes sessions and audits; rerun idempotent',async()=>{
 const db=fixture();
 const plan=await linkStaffPortalAccountsTx(db.tx,params);
 assert.equal(plan.ready,true);
 assert.equal(plan.entries[0].status,'READY');
 assert.equal(db.changes.length,0);
 assert.ok(plan.digest && !JSON.stringify(plan).includes(client.cpf));
 await assert.rejects(linkStaffPortalAccountsTx(db.tx,{...params,applyDigest:'0'.repeat(64)}),/REVIEW_PLAN_CHANGED/);
 assert.equal(db.changes.length,0);
 const result=await linkStaffPortalAccountsTx(db.tx,{...params,applyDigest:plan.digest});
 assert.equal(result.applied,1);
 assert.deepEqual(db.changes[0].data,{mirrorStaffUserId:staff.id});
 assert.deepEqual(db.sessions[0],{where:{clientId:client.id}});
 assert.equal(db.audit[0].data.actorId,staff.id);
 assert.equal((await linkStaffPortalAccountsTx(db.tx,{...params,applyDigest:plan.digest})).applied,0);
 assert.equal(db.changes.length,1);
});
test('blocked plan refuses all writes and non-admin cannot execute',async()=>{
 const db=fixture({row:{...client,cpf:null}});
 const plan=await linkStaffPortalAccountsTx(db.tx,params);
 assert.equal(plan.ready,false);
 assert.equal(db.changes.length,0);
 await assert.rejects(linkStaffPortalAccountsTx(db.tx,{...params,applyDigest:'0'.repeat(64)}),/IDENTITY_OR_CONFLICT_REVIEW_REQUIRED/);
 const denied=fixture({actor:{...staff,role:'RECEPTION'}});
 await assert.rejects(linkStaffPortalAccountsTx(denied.tx,params),/NOT_AUTHORIZED/);
});
