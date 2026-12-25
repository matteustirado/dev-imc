import test from 'node:test';
import assert from 'node:assert/strict';
const {Prisma}=await import(process.env.REPORT_TEST_PRISMA_CLIENT||'@prisma/client');
import { EXTENDED_REPORT_IDS, runExtendedReport, cashResult, contribution } from './managementReports.service.js';
import { resolveReportRange, dayKey, SNAPSHOT_REPORTS } from './reportRange.service.js';
import fs from 'node:fs';
const now=new Date('2026-12-25T14:00:00Z');
const range=resolveReportRange({reportId:'fin_ticket',period:'7d',now,timeZone:'America/Sao_Paulo'});
const models=new Map(Prisma.dmmf.datamodel.models.map(m=>[m.name[0].toLowerCase()+m.name.slice(1),m]));
const modelByName=new Map([...models.values()].map(m=>[m.name,m]));
const relationOps=new Set(['some','every','none','is','isNot']);
function validate(model,obj,mode){
 if(!obj||typeof obj!=='object'||obj instanceof Date)return;
 for(const [key,v] of Object.entries(obj)){
  if(['OR','AND','NOT'].includes(key)){for(const item of Array.isArray(v)?v:[v])validate(model,item,mode);continue}
  if(relationOps.has(key)){validate(model,v,mode);continue}
  const field=model.fields.find(f=>f.name===key);assert.ok(field,model.name+'.'+key+' does not exist');
  if(field.kind==='object'&&typeof v==='object'&&v!==null){
   const next=modelByName.get(field.type);
   if(mode==='where')validate(next,v,'where');
   else {if(v.where)validate(next,v.where,'where');if(v.select)validate(next,v.select,'select');if(v.include)validate(next,v.include,'select')}
  }
 }
}
function mock(data={},calls=[]){return new Proxy({}, {get(_t,model){const m=models.get(model);assert.ok(m,'unknown model '+model);return {async findMany(args){calls.push({model,args});validate(m,args.where,'where');if(args.select)validate(m,args.select,'select');assert.ok(args.take<=12001);return data[model]??[]},async count(args){calls.push({model,args});validate(m,args.where,'where');return data[model]?.length??0}}}})}
const actor={id:'admin',unitId:'unit-a',role:'ADMIN',effectiveRole:'ADMIN'};
const dp=async()=>({rows:[],nextPage:null,snapshot:'test'});
const cmv=async()=>({period:{valuationPolicy:'Fixture'},productSales:[],inventoryCmv:{measuredCmvBrl:0},theoreticalCmv:{theoreticalCmvBrl:0,mappedRevenuePct:0,unmappedSalesRevenueBrl:0}});
const ctx={unitId:'unit-a',range,actor,journey:dp,cmv,now};
for(const id of [...EXTENDED_REPORT_IDS,'ven_abc'])test(id+' returns valid structured report using known Prisma fields',async()=>{
 const calls=[]; const output=await runExtendedReport({...ctx,db:mock({},calls),reportId:id});
 assert.ok(output.source);assert.ok(Array.isArray(output.rows));assert.ok(output.columns.length>0);assert.ok(['available','partial','unavailable'].includes(output.status));
 for(const c of calls)assert.ok(JSON.stringify(c.args.where).includes('unit-a'),c.model+' must be limited to unit');
});
test('45 unique report IDs including metrics',()=>{
 const catalog=fs.readFileSync(new URL('../../../web/src/components/relatorios/reportCatalog.js',import.meta.url),'utf8');
 const ids=[...catalog.matchAll(/id: '([^']+)'/g)].map(x=>x[1]);
 assert.equal(ids.length,45);assert.equal(new Set(ids).size,45);
 for(const id of EXTENDED_REPORT_IDS)assert.ok(ids.includes(id));
 assert.equal(ids.filter(x=>SNAPSHOT_REPORTS.has(x)).length,7);
});
test('incorrect input dates, excessive and reversed periods rejected',()=>{
 for(const [start,end] of [['2026-02-31','2026-03-01'],['2026-12-25','2026-12-24'],['2024-01-01','2026-12-25'],['2026-12-25','']])assert.throws(()=>resolveReportRange({reportId:'fin_ticket',period:'custom',start,end,now}),/INVALID_REPORT_PERIOD/);
 assert.throws(()=>resolveReportRange({reportId:'fin_ticket',period:'all_time',now}));
});
test('unit timezone defines inclusive civil date and exclusive next midnight',()=>{
 const z=resolveReportRange({reportId:'fin_ticket',period:'custom',start:'2026-12-24',end:'2026-12-24',timeZone:'America/Sao_Paulo',now});
 assert.equal(z.start.toISOString(),'2026-12-24T03:00:00.000Z');assert.equal(z.end.toISOString(),'2026-12-25T02:59:59.999Z');assert.equal(dayKey(new Date('2026-12-25T02:59Z'),z.timeZone),'2026-12-24');
});
test('sangria is transfer, not expense or profit impact',()=>assert.deepEqual(cashResult(200,2,10,80),{contributionBeforeCmv:188,selectedCashOutflowBalance:108}));
test('missing cost is not zero and only creates partial margin',()=>assert.deepEqual(contribution([{totalPrice:100,totalCostSnapshot:20},{totalPrice:50,totalCostSnapshot:null}]),{total:150,covered:100,cost:20,margin:80,coverage:'66,7%',knownLines:1,unknownLines:1}));
test('open amounts before settlement never classified as revenue',async()=>{
 const result=await runExtendedReport({...ctx,reportId:'fin_open',db:mock({checkIn:[{comandaCode:'QA',createdAt:now,entryPrice:50,entryDiscount:5,orders:[{totalAmount:10}]}]})});
 assert.match(result.summary[1].value,/55,00/);assert.match(result.notes[0],/Não é receita/);
});
test('checkout ticket includes no test or mixed checkout and settlement period filter',async()=>{
 const calls=[];const result=await runExtendedReport({...ctx,reportId:'fin_ticket',db:mock({checkout:[{createdAt:now,total:100},{createdAt:now,total:200}]},calls)});
 assert.match(result.summary[2].value,/150,00/);assert.ok(calls[0].args.where.checkoutAccountRecords.none);assert.ok(calls[0].args.where.checkoutAccountRecords.some);
});
test('missing collection for traffic or availability is explicit, never zero',async()=>{
 for(const id of ['mkt_traffic','sys_availability','dj_refusals']){const r=await runExtendedReport({...ctx,reportId:id,db:mock()});assert.equal(r.status,'unavailable');assert.equal(r.summary.length,0)}
});
test('DP preserves null values and returns an official paged snapshot',async()=>{
 const calls=[];const j=async(_a,q)=>{calls.push(q);return q.page==='1'?{rows:[{name:'A',balanceStatus:'empty',workedMinutes:null}],nextPage:2,total:2,snapshot:'S'}:{rows:[{name:'B',balanceStatus:'available',totalMinutes:0,workedMinutes:0}],nextPage:null,total:2,snapshot:'S'}};
 const r=await runExtendedReport({...ctx,journey:j,reportId:'rh_journey',db:mock()});
 assert.equal(r.status,'partial');assert.equal(r.rows[0].c2,'Sem informação');assert.equal(r.pagination.nextPage,2);
 const p=await runExtendedReport({...ctx,journey:j,reportId:'rh_journey',db:mock(),journeyPage:2,journeySnapshot:'S'});
 assert.equal(p.rows[0].c2,'0');assert.equal(calls[1].snapshot,'S');
});
import {createReportGenerator} from './reportGenerator.service.js';
const catalogue=fs.readFileSync(new URL('../../../web/src/components/relatorios/reportCatalog.js',import.meta.url),'utf8');
const catalogueIds=[...catalogue.matchAll(/id: '([^']+)'/g)].map(x=>x[1]);
function reportDb(data={},calls=[]){
 const base=mock(data,calls);
 return new Proxy({}, {get(_,model){
  if(model==='unit')return {findUnique:async args=>{assert.equal(args.where.id,'unit-a');return {name:'Fixture',timezone:'America/Sao_Paulo'}}};
  if(model==='unitSettings')return {findUnique:async args=>{assert.equal(args.where.unitId,'unit-a');return null}};
  const original=base[model];
  return {...original,findMany:async args=>{const m=models.get(model);validate(m,args.where,'where');if(args.include)validate(m,args.include,'select');return original.findMany(args)}};
 }});
}
async function generate(id,data={},body={}){
 const calls=[];const db=reportDb(data,calls);const generate=createReportGenerator({db,journey:dp,cmv,clock:()=>now});let code=200,payload;
 await generate({user:actor,body:{reportId:id,period:SNAPSHOT_REPORTS.has(id)?'all_time':'7d',...body}},{status(c){code=c;return this},json(d){payload=d;return d}});
 return {code,payload,calls};
}
for(const id of catalogueIds)test('API generator '+id+' responds with full report contract',async()=>{
 const {code,payload,calls}=await generate(id);
 assert.equal(code,200,JSON.stringify(payload));assert.equal(payload.reportId,id);assert.equal(payload.timeZone,'America/Sao_Paulo');assert.ok(payload.rows&&payload.columns&&payload.summary);
 for(const c of calls)assert.ok(JSON.stringify(c.args.where).includes('unit-a'),c.model+' query missing unit');
});
test('real generator financial fixture excludes tests and preserves cash withdrawal separately',async()=>{
 const checkin={isTest:false,player:{isTest:false}};
 const checkout={total:200,change:0,createdAt:now,checkoutPaymentRecords:[{method:'CREDIT_CARD',amount:100,cardFeeAmount:2},{method:'CASH',amount:100}],checkoutAccountRecords:[{checkIn:checkin}]};
 const testCheckout={...checkout,total:999,checkoutAccountRecords:[{checkIn:{isTest:true,player:{isTest:true}}}]};
 const {code,payload}=await generate('fin_dre',{checkout:[checkout,testCheckout],cashMovement:[{kind:'WITHDRAWAL',amount:80,occurredAt:now},{kind:'FISCAL_EXPENSE',amount:10,occurredAt:now}]});
 assert.equal(code,200);assert.equal(payload.rows[0].revenue,'200,00');assert.equal(payload.rows[0].withdrawals,'80,00');assert.equal(payload.rows[0].expenses,'10,00');assert.equal(payload.rows[0].net,'188,00');
});
test('API rejects invalid dates and reports',async()=>{assert.equal((await generate('fin_ticket',{}, {period:'custom',start:'2026-02-30',end:'2026-03-01'})).code,400);assert.equal((await generate('NO_SUCH_REPORT')).code,400)});
test('new metrics show observed data and do not claim unique people or external uptime',async()=>{
 const rows=[{bucketAt:new Date('2026-12-25T12:00:00Z'),dimension:'home',count:100},{bucketAt:new Date('2026-12-25T12:10:00Z'),dimension:'home',count:20}];
 const view=await runExtendedReport({...ctx,reportId:'mkt_traffic',db:mock({reportMetricBucket:rows,siteContactMessage:[{createdAt:new Date('2026-12-25T12:20Z')}]})});
 assert.equal(view.status,'partial');assert.equal(view.summary[0].value,'120');assert.match(view.notes[0],/Não correlaciona/);
 const health=await runExtendedReport({...ctx,reportId:'sys_availability',db:mock({reportMetricBucket:rows})});assert.equal(health.status,'partial');assert.match(health.notes[0],/lacuna significa desconhecido/);
});