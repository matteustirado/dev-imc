import test from 'node:test';
import assert from 'node:assert/strict';
import { matchOfficialIdentities, projectLinkCandidates } from './solidesDpIdentity.js';
const dp=[{id:1,cpf:'52998224725',name:'Pessoa A'},{id:2,cpf:'11144477735',name:'Pessoa B'}];
const rh=[{id:101,cpf:'529.982.247-25',name:'Pessoa A'},{id:102,cpf:'11144477735',name:'Pessoa B'}];
test('only checksum-valid unique CPF matches; never expose CPF or infer by name',()=>{
 const r=matchOfficialIdentities([...dp,{id:3,cpf:'00000000000',name:'Pessoa C'}],[...rh,{id:103,cpf:'bad',name:'Pessoa C'}]);
 assert.deepEqual(r.pairs.map(x=>[x.dpExternalId,x.gestaoExternalId]),[['1','101'],['2','102']]);
 assert.doesNotMatch(JSON.stringify(r),/52998224725|11144477735|cpf":/i);
});
test('a duplicate identity on either side is excluded and not selected by name',()=>{
 const r=matchOfficialIdentities([...dp,{id:4,cpf:dp[0].cpf,name:'Pessoa A'}],rh);
 assert.equal(r.summary.ambiguous,1);assert.deepEqual(r.pairs.map(x=>x.dpExternalId),['2']);
});
test('only active verified RH accounts are candidates; conflicts remain separate and no role changes',()=>{
 const result=projectLinkCandidates({pairs:matchOfficialIdentities(dp,rh).pairs,gestaoBinding:'rh-binding',dpBinding:'dp-binding',
  rhLinks:[{userId:'u1',gestaoExternalId:'101',providerBinding:'rh-binding',user:{id:'u1',unitId:'unit',name:'A',role:'RECEPTION',isActive:true}},
    {userId:'u2',gestaoExternalId:'102',providerBinding:'rh-binding',user:{id:'u2',unitId:'unit',name:'B',role:'DEVELOPER',isActive:true}}],
  existing:[],unitId:'unit'});
 assert.deepEqual(result.candidates.map(x=>[x.userId,x.dpExternalId]),[['u1','1']]);
 assert.equal(result.summary.ineligible,1);
});
test('existing links are retained, identical match is idempotent and conflicting match is never replaced',()=>{
 const rhLinks=dp.map((_,i)=>({userId:'u'+i,gestaoExternalId:String(101+i),providerBinding:'rh-binding',user:{id:'u'+i,unitId:'unit',role:'RECEPTION',isActive:true}}));
 const result=projectLinkCandidates({pairs:matchOfficialIdentities(dp,rh).pairs,gestaoBinding:'rh-binding',dpBinding:'dp-binding',rhLinks,
  existing:[{userId:'u0',dpExternalId:'1',providerBinding:'dp-binding'},{userId:'other',dpExternalId:'2',providerBinding:'dp-binding'}],unitId:'unit'});
 assert.equal(result.summary.alreadyLinked,1);assert.equal(result.summary.conflicts,1);assert.equal(result.candidates.length,0);
});
