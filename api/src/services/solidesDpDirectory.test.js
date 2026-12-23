import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesReader } from './solides.service.js';

const actor={id:'admin-1',role:'ADMIN',effectiveRole:'ADMIN',unitId:'unit-1'};
const env={SOLIDES_UNIT_ID:'unit-1',SOLIDES_DP_TOKEN:'demo-token-only',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true'};
const row=(id,companyId,extra={})=>({id,company:{id:companyId},name:'Demo '+id,fired:false,jobRoleDTO:{id:4,description:'Cargo demo'},currentWorkplaceDTO:{id:5,name:'Local demo'},cpf:'PRIVATE',email:'PRIVATE',pin:'PRIVATE',...extra});
const company=[{id:10,cnpj:'12.345.678/0001-95',name:'Empresa demo'}];
const page=content=>({content,last:true,number:0,numberOfElements:content.length,size:100,totalPages:1,totalElements:content.length});
const json=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
function stub({companies=company,employees=page([row(1,10),row(2,11),row(3,10,{fired:true})]),options=env}={}){
 const calls=[];
 const reader=createSolidesReader({env:options,fetchImpl:async(url,request)=>{
  calls.push({path:url.pathname,query:url.search,method:request.method,auth:request.headers.Authorization});
  if(url.pathname==='/companies/cnpj')return json(companies);
  if(url.pathname==='/employee/find-all')return json(employees);
  if(url.pathname==='/work-schedule')return json({content:[{id:9,name:'Demo',standard:true,company:{id:10}},{id:10,name:'Other',company:{id:11}}],last:true});
  assert.fail('Unexpected upstream endpoint');
 }});
 return {reader,calls};
}
test('DP directory is disabled by default, bound to the unit and only grants managers access',async()=>{
 for(const [options,user] of [[{...env,SOLIDES_DP_READ_ENABLED:'false'},actor],[env,{...actor,unitId:'outside'}],[env,{...actor,role:'NONE',effectiveRole:'NONE'}],[env,{...actor,effectiveRole:'SYSTEM'}]]){
  const {reader,calls}=stub({options});
  await assert.rejects(()=>reader.dpDirectory(user,{}));
  assert.equal(calls.length,0);
 }
});
test('DP directory resolves exact company and filters employees without revealing private provider fields',async()=>{
 const {reader,calls}=stub();
 const result=await reader.dpDirectory(actor,{page:'1',pageSize:'1'});
 assert.equal(result.source,'dp');assert.equal(result.items.length,1);
 assert.equal(result.items[0].externalId,'1');assert.equal(result.items[0].position,'Cargo demo');
 assert.equal(result.hasMore,true);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|cpf|pin|email/i);
 assert.deepEqual(calls.map(c=>c.path),['/companies/cnpj','/employee/find-all']);
 assert.ok(calls.every(c=>c.method==='GET'&&c.auth==='Basic demo-token-only'));
});
test('DP directory rejects ambiguous company, wrong company, inconsistent pagination and duplicate employees',async()=>{
 for(const data of [{companies:[...company,...company]},{companies:[{id:11,cnpj:'11111111000111'}]},{employees:{...page([row(1,10)]),number:2}},{employees:page([row(1,10),row(1,11)])},{employees:page([row(1,10,{fired:null})])}]){
  const {reader}=stub(data);
  await assert.rejects(()=>reader.dpDirectory(actor,{}),{code:'INVALID_PROVIDER_RESPONSE'});
 }
});
test('DP catalog must prove company scope before returning records',async()=>{
 const {reader,calls}=stub();
 const result=await reader.dpCatalog(actor,'work-schedules',{});
 assert.equal(result.items.length,1);assert.equal(result.items[0].externalId,'9');
 assert.deepEqual(calls.map(c=>c.path),['/companies/cnpj','/work-schedule']);
});


test('DP catalog with missing company identity fails closed',async()=>{
 const reader=createSolidesReader({env,fetchImpl:async url=>url.pathname==='/companies/cnpj'
   ?json(company):json({content:[{id:7,name:'Unknown scope'}],last:true})});
 await assert.rejects(()=>reader.dpCatalog(actor,'work-schedules',{}),{code:'INVALID_PROVIDER_RESPONSE'});
});
test('DP directory does not leak management relationships outside the same active company',async()=>{
 const {reader}=stub({employees:page([
   row(1,10,{lastManager:{employee:{id:2}}}),
   row(2,11),row(3,10,{lastManager:{employee:{id:1}}}),
   row(4,10,{lastManager:{employee:{id:4}}}),
   row(5,10,{lastManager:{employee:{id:6}}}),row(6,10,{fired:true})
 ])});
 const result=await reader.dpDirectory(actor,{});
 assert.deepEqual(result.items.map(item=>[item.externalId,item.managerId]),[['1',null],['3','1'],['4',null],['5',null],['6',null]]);
});
test('DP directory rejects incomplete, contradictory and unstable paginated responses',async()=>{
 for(const employees of [{...page([row(1,10)]),totalElements:2},{...page([]),last:false,totalElements:2},{...page([row(1,10)]),last:false}]){
  const {reader}=stub({employees});
  await assert.rejects(()=>reader.dpDirectory(actor,{}),{code:'INVALID_PROVIDER_RESPONSE'});
 }
});
test('DP directory fetches a complete multipage snapshot before exposing a local page',async()=>{
 const reader=createSolidesReader({env,fetchImpl:async url=>{
  if(url.pathname==='/companies/cnpj')return json(company);
  const number=Number(url.searchParams.get('page'));
  const content=number===0?[row(1,11)]:[row(2,10)];
  return json({...page(content),number,totalElements:2,last:number===1,totalPages:2});
 }});
 const data=await reader.dpDirectory(actor,{pageSize:'1'});
 assert.deepEqual(data.items.map(x=>x.externalId),['2']);assert.equal(data.hasMore,false);
});

test('real list shape resolves only referenced role IDs and strips salary details',async()=>{
 const reader=createSolidesReader({env,fetchImpl:async url=>{
   if(url.pathname==='/companies/cnpj')return json(company);
   if(url.pathname==='/employee/find-all')return json(page([
     row(1,10,{jobRoleDTO:{id:4}}),row(2,11,{jobRoleDTO:{id:9}})
   ]));
   if(url.pathname==='/job-role/find-all')return json({content:[{id:4,description:'Cargo real',salary:{amount:999}},{id:9,description:'Outra pessoa'}],last:true});
   assert.fail('Unexpected provider call');
 }});
 const result=await reader.dpDirectory(actor,{});
 assert.equal(result.items.length,1);assert.equal(result.items[0].position,'Cargo real');
 assert.doesNotMatch(JSON.stringify(result),/999|Outra pessoa|salary/);
});
test('employer-level catalog without row company is allowed only when token lists exactly the configured company',async()=>{
 for(const [companies,allowed] of [[company,true],[[...company,{id:11,cnpj:'11111111000111'}],false]]){
  const reader=createSolidesReader({env,fetchImpl:async url=>{
   if(url.pathname==='/companies/cnpj')return json(company);
   if(url.pathname==='/companies')return json(companies);
   return json({content:[{id:7,name:'Escala demo'}],last:true});
  }});
  if(allowed)assert.equal((await reader.dpCatalog(actor,'work-schedules',{})).items[0].name,'Escala demo');
  else await assert.rejects(()=>reader.dpCatalog(actor,'work-schedules',{}),{code:'INVALID_PROVIDER_RESPONSE'});
 }
});

test('official cross-provider reconciliation excludes other units and does not return raw identifiers',async()=>{
 const options={...env,SOLIDES_GESTAO_TOKEN:'rh-demo-token',SOLIDES_GESTAO_UNIT_NAME:'Demo'};
 const reader=createSolidesReader({env:options,fetchImpl:async url=>{
  if(url.pathname==='/companies/cnpj')return json(company);
  if(url.pathname==='/employee/find-all')return json(page([row(1,10,{cpf:'52998224725',name:'Pessoa A'}),row(2,11,{cpf:'11144477735',name:'Pessoa B'})]));
  if(url.pathname.endsWith('/colaboradores'))return json([
    {id:101,name:'Pessoa A',active:true,idNumber:'52998224725',unity:{name:'Demo'}},
    {id:102,name:'Pessoa B',active:true,idNumber:'11144477735',unity:{name:'Outra unidade'}}
  ]);
  assert.fail('Unexpected endpoint');
 }});
 const result=await reader.dpIdentityPairs(actor);
 assert.deepEqual(result.pairs,[{dpExternalId:'1',gestaoExternalId:'101',name:'Pessoa A'}]);
 assert.doesNotMatch(JSON.stringify(result),/52998224725|11144477735/);
});
