import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesCatalogEditor,catalogWriteEnabled} from './solidesCatalog.service.js';
const env={SOLIDES_UNIT_ID:'u',SOLIDES_GESTAO_UNIT_NAME:'IMC',SOLIDES_GESTAO_TOKEN:'secret-token',JWT_SECRET:'x'.repeat(40),SOLIDES_GESTAO_CATALOG_WRITE_ENABLED:'true'};
const actor={id:'a',unitId:'u',role:'ADMIN',effectiveRole:'ADMIN'};
const input={confirmed:true,name:'Novo cargo',reason:'Ajuste cadastral'};
function mock({sideEffects=false}={}){
 let rows=[{id:1,name:'Cargo antigo',minimumWage:1234}];const audits=[],calls=[],refs=new Map();
 const reader={gestaoCatalog:async()=>({items:rows.map(r=>({externalId:String(r.id),name:r.name}))})};
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
 const fetchImpl=async(url,opts)=>{
  calls.push({path:url.pathname,method:opts.method,body:opts.body&&JSON.parse(opts.body)});
  const p=url.pathname.split('/api/v1/')[1];const body=opts.body&&JSON.parse(opts.body);
  if(p.startsWith('externos/')){
   const key=p.split('/')[2];if(opts.method==='GET')return refs.has(key)?json(refs.get(key)):new Response(null,{status:404});
   const record={id:rows.length+1,name:body.nome??body.name};rows.push(record);refs.set(body.externo_id,{id:record.id,nome:record.name});return new Response(null,{status:201});
  }
  if(opts.method==='PUT'){rows[0]={...rows[0],name:body.name,...(sideEffects?{minimumWage:0}:{})};return new Response(null,{status:201})}
  return json(rows.find(r=>String(r.id)===p.split('/')[1]));
 };
 const prisma={user:{findFirst:async()=>({id:'a'})},auditEvent:{create:async({data})=>{audits.push(data);return data}}};
 return {editor:createSolidesCatalogEditor({prisma,reader,env,fetchImpl}),audits,calls};
}
test('write gate rejects outside unit or missing authorization',async()=>{
 assert.equal(catalogWriteEnabled({unitId:'outside'},env),false);assert.equal(catalogWriteEnabled({},env),false);
 const {editor,calls}=mock();await assert.rejects(()=>editor.save({...actor,role:'DEVELOPER'},'cargos',null,input),{status:403});assert.equal(calls.length,0);
});
test('rename passes only name; 201 accepted after verified read and audit',async()=>{
 const {editor,calls,audits}=mock();const reviewed=await editor.review(actor,'cargos','1');const result=await editor.save(actor,'cargos','1',{...input,version:reviewed.version});
 assert.equal(result.verified,true);assert.deepEqual(calls.find(x=>x.method==='PUT').body,{name:'Novo cargo'});assert.equal(audits.at(-1).action,'SOLIDES_CATALOG_VERIFIED');
});
test('unexpected side effects are never silently accepted',async()=>{
 const {editor,audits}=mock({sideEffects:true});const review=await editor.review(actor,'cargos','1');await assert.rejects(()=>editor.save(actor,'cargos','1',{...input,version:review.version}),{code:'CATALOG_UNVERIFIED'});assert.equal(audits.at(-1).details.sideEffects,true);
});
test('creation verifies external record and catalog, duplicate rejected before write',async()=>{
 const {editor,calls}=mock();const result=await editor.save(actor,'cargos',null,input);assert.equal(result.externalId,'2');
 await assert.rejects(()=>editor.save(actor,'cargos',null,input),{code:'CATALOG_DUPLICATE'});assert.equal(calls.filter(x=>x.method==='POST').length,1);
});