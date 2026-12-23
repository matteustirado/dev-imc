import test from 'node:test';
import assert from 'node:assert/strict';
import {cpf,selectCompany,projectDp,projectRh,compare,diagnostic} from './audit-solides-sources.mjs';

const dp=[{id:1,company:{id:7},cpf:'529.982.247-25',name:'A',fired:false,jobRoleDTO:{description:'Bar'},currentWorkplaceDTO:{name:'Bar'},currentWorkSchedule:{id:3},lastManager:{employee:{id:2}},recordsPunch:true},{id:2,company:{id:7},cpf:'11144477735',name:'B',fired:false},{id:3,company:{id:8},cpf:'52998224725',name:'Outside',fired:false},{id:4,company:{id:7},name:'Inactive',fired:true},{id:5,name:'Unassigned',fired:false}];
const rh=[{id:20,unity:{name:'IMC'},idNumber:'52998224725',name:'a',position:{name:'BAR'},active:true},{id:21,unity:{name:'IMC'},idNumber:'11144477735',name:'B',active:true},{id:22,unity:{name:'Other'},idNumber:'52998224725',name:'Outside',active:true}];
test('company must be unique and CPF checksum valid',()=>{
 assert.equal(cpf('529.982.247-25'),'52998224725');
 assert.equal(cpf('11111111111'),null);
 assert.equal(selectCompany([{id:7,cnpj:'12.345.678/0001-90'}],'12345678000190'),'7');
 assert.throws(()=>selectCompany([{id:7,cnpj:'12345678000190'},{id:8,cnpj:'12345678000190'}],'12345678000190'),/COMPANY_NOT_UNIQUE/);
});
test('compare only exact unique CPF and company, return counts only',()=>{
 const x=compare(projectDp(dp,'7'),projectRh(rh,'IMC'));
 assert.equal(x.dpActive,2);assert.equal(x.rhActive,2);assert.equal(x.matchedUniqueCpf,2);
 assert.equal(x.dpOutsideCompany,1);assert.equal(x.dpMissingCompany,1);assert.equal(x.rhOutsideUnit,1);
 assert.equal(x.dpWithInternalManager,1);assert.equal(x.rhWithInternalManager,0);
 assert.equal(x.nameDifferences,1);assert.equal(x.jobDifferences,0);
 assert.doesNotMatch(JSON.stringify(x),/52998224725|"Outside"|"Unassigned"/); assert.ok(Object.values(x).every(Number.isInteger));
});
test('ambiguous CPF never matches and duplicate provider identifier fails closed',()=>{
 const x=compare(projectDp([...dp,{id:6,company:{id:7},cpf:'52998224725',name:'Duplicate',fired:false}],'7'),projectRh(rh,'IMC'));
 assert.equal(x.matchedUniqueCpf,1);assert.equal(x.ambiguousCpf,1);
 assert.throws(()=>projectDp([...dp,dp[0]],'7'),/INVALID_DP_EMPLOYEE_ID/);
});
test('diagnostic uses GET only, origin-specific authentication, and produces aggregate',async()=>{
 const calls=[];
 const fetch=async(url,options)=>{
  calls.push([url.hostname,url.pathname,options.method,options.headers.Authorization]);
  const data=url.pathname==='/test'?'Hello, Test':url.pathname==='/companies/cnpj'?[{id:7,cnpj:'12345678000190'}]:url.pathname==='/employee/find-all'?{number:0,numberOfElements:dp.length,last:true,content:dp}:rh;
  return new Response(typeof data==='string'?data:JSON.stringify(data),{status:200});
 };
 const result=await diagnostic({SOLIDES_DP_TOKEN:'mock-dp-token',SOLIDES_GESTAO_TOKEN:'mock-rh-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000190',SOLIDES_GESTAO_UNIT_NAME:'IMC'},fetch);
 assert.equal(result.comparison.matchedUniqueCpf,2);
 assert.equal(calls.length,4);assert.ok(calls.every(c=>c[2]==='GET'));
 assert.ok(calls.filter(c=>c[0]==='employer.tangerino.com.br').every(c=>c[3]==='Basic mock-dp-token'));
 assert.ok(calls.filter(c=>c[0]==='app.solides.com').every(c=>c[3]==='Token token=mock-rh-token'));
 assert.doesNotMatch(JSON.stringify(result),/mock-|52998224725/);
});