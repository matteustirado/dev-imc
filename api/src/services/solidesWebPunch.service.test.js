import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolidesWebPunch,parseWebPunch} from './solidesWebPunch.service.js';
import {getSolidesDpBinding} from './solidesDpLinks.service.js';
const actor={id:'u',unitId:'unit',role:'RECEPTION',effectiveRole:'RECEPTION'};
const env={SOLIDES_UNIT_ID:'unit',SOLIDES_DP_TOKEN:'not-a-live-token',SOLIDES_DP_COMPANY_CNPJ:'12345678000195',SOLIDES_DP_READ_ENABLED:'true',JWT_SECRET:'s'.repeat(40),SOLIDES_DP_WEB_PUNCH_ENABLED:'true',SOLIDES_DP_WEB_PUNCH_CONTRACT_CONFIRMED:'true',SOLIDES_DP_PUNCH_KEY:'ab'.repeat(32),SOLIDES_DP_PUNCH_PILOT_IDS:'u',SOLIDES_DP_PUNCH_EMPLOYER_CODE:'123'};
const link={id:'l',dpExternalId:'15',companyExternalId:'9',providerBinding:getSolidesDpBinding(actor,env)};
const photo=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(120,23),Buffer.from([255,217])]).toString('base64');
const input={requestId:'11111111-1111-4111-8111-111111111111',confirmed:true,photoContent:photo,employerCode:'123',pin:'0123',remember:true};
const stamp=new Date('2026-12-25T14:00:00Z');
function make({config=env,sendResult={status:'APPROVED',punchId:'71',date:stamp.toISOString(),nsr:'3'},sendError=false,verificationError=false,existing=false}={}){
 let saved=null,attempt=null,calls=0;
 const prisma={solidesDpLink:{findFirst:async({where})=>where.userId==='u'&&where.unitId==='unit'&&where.providerBinding===link.providerBinding?link:null},solidesDpPunchCredential:{findUnique:async()=>saved,upsert:async({create})=>{saved=create},deleteMany:async()=>{saved=null}},solidesDpPunchAttempt:{findFirst:async()=>existing||attempt?{id:'a'}:null,create:async({data})=>(attempt={...data,id:'a'}),update:async({data})=>Object.assign(attempt,data)},$queryRaw:async()=>[{id:'l'}],$transaction:async fn=>fn(prisma)};
 const reader={verifyMyWebPunchCredentials:async(a,id,c,credentials)=>{assert.equal(id,'15');assert.equal(c,'9');assert.equal(credentials.pin,'0123');if(verificationError)throw Error('bad PIN')},registerMyWebPunch:async()=>{calls++;if(sendError)throw Error('timeout');return sendResult}};
 const service=createSolidesWebPunch({prisma,reader,env:config,now:()=>stamp});
 return {service,stats:()=>({saved,attempt,calls}),prisma};
}
test('defaults and nonpilot fail closed without provider writes',async()=>{
 for(const config of [{...env,SOLIDES_DP_WEB_PUNCH_ENABLED:'false'},{...env,SOLIDES_DP_WEB_PUNCH_CONTRACT_CONFIRMED:'false'},{...env,SOLIDES_DP_PUNCH_PILOT_IDS:''},{...env,SOLIDES_DP_PUNCH_KEY:''}]){
  const {service,stats}=make({config}); assert.equal((await service.state(actor)).available,false);await assert.rejects(service.submit(actor,input),{code:'DP_PUNCH_DISABLED'});assert.equal(stats().calls,0);
 }
 const {service,stats}=make();await assert.rejects(service.submit({...actor,role:'DEVELOPER',effectiveRole:'DEVELOPER'},input),{code:'DP_PUNCH_DISABLED'});assert.equal(stats().calls,0);
});
test('rejects altered employee id, timestamp, fake validation and incomplete photo',()=>{
 for(const extra of [{employeeId:5},{date:stamp.toISOString()},{validFingerprint:true},{photoContent:'not-image'},{latitude:91,longitude:1}]){
  assert.throws(()=>parseWebPunch({...input,...extra}));
 }
 assert.equal(parseWebPunch(input).credentials.pin,'0123');
});
test('successful own mark only stores encrypted credential after opt-in',async()=>{
 const {service,stats}=make();const result=await service.submit(actor,input);assert.equal(result.status,'APPROVED');assert.equal(result.credentialsSaved,true);assert.equal(stats().calls,1);assert.ok(!JSON.stringify(stats().saved).includes('0123'));assert.equal((await service.state(actor)).hasCredentials,true);await service.forget(actor);assert.equal((await service.state(actor)).hasCredentials,false);
});
test('optional retention, pending response and duplicate control',async()=>{
 const a=make({sendResult:{status:'PENDING',punchId:'71',date:stamp.toISOString(),nsr:null}});assert.equal((await a.service.submit(actor,input)).credentialsSaved,false);assert.equal(a.stats().saved,null);
 const b=make();await b.service.submit(actor,{...input,remember:false});assert.equal(b.stats().saved,null);await assert.rejects(b.service.submit(actor,input),{code:'DP_PUNCH_DUPLICATE'});assert.equal(b.stats().calls,1);
});
test('verification failure has no write, uncertain call blocks reattempt',async()=>{
 const a=make({verificationError:true});await assert.rejects(a.service.submit(actor,input));assert.equal(a.stats().calls,0);assert.equal(a.stats().attempt,null);
 const b=make({sendError:true});await assert.rejects(b.service.submit(actor,input),{code:'DP_PUNCH_UNCERTAIN'});assert.equal(b.stats().attempt.status,'UNKNOWN');assert.equal((await b.service.state(actor)).blocked,true);await assert.rejects(b.service.submit(actor,input),{code:'DP_PUNCH_DUPLICATE'});assert.equal(b.stats().calls,1);
});

import {createSolidesReader} from './solides.service.js';
function fakeReader({pin='0123',company='9',result={success:true,type:'APPROVED',employeeId:15,employerId:9,punchId:91,nsr:4,date:stamp.toISOString()}}={}){
 const calls=[];
 const fetchImpl=async(url,options)=>{
  const path=new URL(url).pathname;
  calls.push({path,method:options.method,body:options.body?JSON.parse(options.body):null});
  const data=path==='/companies/cnpj'||path==='/companies'?[{id:9,cnpj:env.SOLIDES_DP_COMPANY_CNPJ}]:path==='/employee/find'?{id:15,company:{id:company},fired:false,pin}:result;
  return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
 };
 return {reader:createSolidesReader({env,fetchImpl}),calls};
}
test('provider payload is bound to verified employee, server time and official API',async()=>{
 const {reader,calls}=fakeReader();
 const response=await reader.registerMyWebPunch(actor,'15','9',{employerCode:'123',pin:'0123'},photo,{},stamp);
 assert.deepEqual(response,{status:'APPROVED',punchId:'91',date:stamp.toISOString(),nsr:'4'});
 const post=calls.filter(x=>x.method==='POST');assert.equal(post.length,1);assert.equal(post[0].path,'/punch/register/web/1.1');
 assert.deepEqual(post[0].body,{employeeId:15,employerId:9,employerCode:'123',pin:'0123',date:'2026-12-25T11:00:00.000-03:00',timezoneId:'America/Sao_Paulo',photoContent:photo});
});
test('provider PIN, company or identity mismatch fails closed; success without NSR is not confirmed',async()=>{
 for(const data of [{pin:'9999'},{company:'10'}]){const {reader,calls}=fakeReader(data);await assert.rejects(reader.registerMyWebPunch(actor,'15','9',{employerCode:'123',pin:'0123'},photo,{},stamp));assert.equal(calls.filter(x=>x.method==='POST').length,0);}
 for(const extra of [{employeeId:16},{employerId:10},{nsr:null},{success:false},{date:'invalid'}]){const {reader}=fakeReader({result:{success:true,type:'APPROVED',employeeId:15,employerId:9,punchId:91,nsr:4,date:stamp.toISOString(),...extra}});await assert.rejects(reader.registerMyWebPunch(actor,'15','9',{employerCode:'123',pin:'0123'},photo,{},stamp));}
});
