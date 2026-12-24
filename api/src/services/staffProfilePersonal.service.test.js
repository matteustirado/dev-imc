import test from 'node:test';
import assert from 'node:assert/strict';
import { personalProfileData, parsePersonalContactPatch, loadOwnSiteRegistration } from './staffProfilePersonal.service.js';
const actor={id:'u1',role:'NONE',effectiveRole:'NONE'};
test('ordinary and limited staff can edit only their local personal contact values',()=>{
 assert.deepEqual(parsePersonalContactPatch({id:'other',name:'New',cpf:'123',role:'ADMIN',personalEmail:' p@example.invalid ',contactAddress:' Rua teste 10 '},actor),{personalEmail:'p@example.invalid',contactAddress:'Rua teste 10'});
 assert.deepEqual(parsePersonalContactPatch({personalEmail:'',contactAddress:null},actor),{personalEmail:null,contactAddress:null});
 assert.deepEqual(parsePersonalContactPatch({},actor),{});
});
test('rejects malformed or oversized contact values',()=>{
 for(const value of ['bad','x @example.invalid',123,'a'.repeat(255),{email:'p@example.invalid'}]) assert.throws(()=>parsePersonalContactPatch({personalEmail:value},actor),{status:400});
 for(const value of ['a'.repeat(241),'Rua\nOutra',{}]) assert.throws(()=>parsePersonalContactPatch({contactAddress:value},actor),{status:400});
});
test('system terminals cannot update or discover personal profile data',()=>{
 const system={...actor,effectiveRole:'SYSTEM'};
 assert.throws(()=>parsePersonalContactPatch({personalEmail:'a@example.invalid'},system),{status:403});
 assert.equal(personalProfileData({cpf:'12345678901',personalEmail:'a@example.invalid'},system),null);
});
test('display data uses only masked identification; legal identity is not writable',()=>{
 assert.deepEqual(personalProfileData({cpf:'12345678901',birthDate:new Date('2000-01-01T00:00:00Z'),personalEmail:'a@example.invalid'},actor),{cpfMasked:'***.***.789-**',birthDate:'2000-01-01',personalEmail:'a@example.invalid',contactAddress:''});
 assert.deepEqual(parsePersonalContactPatch({cpf:'12345678901',birthDate:'2001-01-01'},actor),{});
});

test('site registration uses only the current staff mirror and does not leak credentials', async()=>{
 const staff={id:'u1',unitId:'unit1',role:'RECEPTION'};
 let calls=0;
 const db={clientAccount:{findFirst:async(args)=>{
  calls++;
  assert.deepEqual(args,{where:{mirrorStaffUserId:'u1',unitId:'unit1'},select:{username:true,fullName:true,email:true}});
  return {username:'colaborador',fullName:'Colaborador Exemplo',email:'site@exemplo.invalid',password:'hidden'};
 }}};
 assert.deepEqual(await loadOwnSiteRegistration(db,staff,staff),{linked:true,username:'colaborador',fullName:'Colaborador Exemplo',email:'site@exemplo.invalid'});
 assert.equal(await loadOwnSiteRegistration(db,staff,{id:'u2',unitId:'unit1'}),null);
 assert.equal(await loadOwnSiteRegistration(db,staff,{id:'u1',unitId:'unit2'}),null);
 assert.equal(await loadOwnSiteRegistration(db,{...staff,effectiveRole:'SYSTEM'},staff),null);
 assert.deepEqual(await loadOwnSiteRegistration(db,{...staff,role:'NONE'},staff),{linked:false});
 assert.equal(calls,1);
});
test('unlinked profiles never resolve by an overlapping username, and synthetic portal emails are hidden', async()=>{
 const staff={id:'u1',unitId:'unit1',role:'ADMIN',username:'overlap'};
 assert.deepEqual(await loadOwnSiteRegistration({clientAccount:{findFirst:async()=>null}},staff,staff),{linked:false});
 assert.deepEqual(await loadOwnSiteRegistration({clientAccount:{findFirst:async()=>({username:'overlap',fullName:'Exemplo',email:'overlap@staff.vortice.local'})}},staff,staff),{linked:true,username:'overlap',fullName:'Exemplo',email:''});
});
