import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import express from 'express';
import sharp from 'sharp';
import { issueClosePrintGrant, readClosePrintGrant } from './closePrintGrant.service.js';

const LOCAL='19e32507-0f37-45ee-87e5-3377f33ef585';
const MAIN='fae62a49-b327-4c1a-9837-5046dc26b780';
const OTHER='4ad5dbe7-d42f-4b18-ae27-3b8d9191f80a';
const BROWSER='60c31be1-871a-4966-83b6-e65d7ceda015';
const JOB='0ba21929-2d0d-4d3d-a062-777049436339';
const bearer='c'.repeat(64);
const hash=createHash('sha256').update(bearer).digest('hex');
const stations=[
  { id:LOCAL, unitId:'A', browserId:BROWSER, label:'Caixa local', paperWidth:80, ready:true, enabled:true, lastSeenAt:new Date() },
  { id:MAIN, unitId:'A', label:'Caixa principal', paperWidth:80, ready:true, enabled:true, lastSeenAt:new Date(), tokenHash:hash, unit:{isActive:true} },
  { id:OTHER, unitId:'B', label:'Outra unidade', paperWidth:80, ready:true, enabled:true, lastSeenAt:new Date() }
];
let job, creates=0;
globalThis.__directPrintDbTest = {
  directPrintConfig: { async findUnique({where}) { return {mainStationId:where.unitId==='A'?MAIN:OTHER}; } },
  directPrintStation: {
    async findMany({where}) { return stations.filter(p=>p.unitId===where.unitId && p.enabled); },
    async findUnique({where}) { return stations.find(p=>p.tokenHash===where.tokenHash); },
    async updateMany({where,data}) {const row=stations.find(p=>p.id===where.id&&p.tokenHash===where.tokenHash&&p.enabled===where.enabled);if(row)Object.assign(row,data);return{count:row?1:0};}
  },
  directPrintJob:{
    async findUnique({where}) {const key=where.unitId_requestKey;return job?.unitId===key.unitId&&job?.requestKey===key.requestKey?job:null;},
    async upsert({create}) {if(!job){job={id:JOB,status:'QUEUED',createdAt:new Date(),...create};creates++;}return job;},
    async findFirst({where}) {
      if(!job) return null;
      if(where.stationId && where.stationId!==job.stationId) return null;
      if(where.unitId && (where.unitId!==job.unitId || where.actorId!==job.actorId)) return null;
      if(where.status && where.status!==job.status) return null;
      if(where.id && where.id!==job.id) return null;
      if(where.requestKey && !where.requestKey.in.includes(job.requestKey)) return null;
      return {...job};
    },
    async updateMany({where,data}) {
      if(!job || (where.id && job.id!==where.id) || where.stationId!==job.stationId || where.status!==job.status) return {count:0};
      if(where.expiresAt?.lte && job.expiresAt>where.expiresAt.lte) return {count:0};
      Object.assign(job,data);return {count:1};
    }
  }
};

test('rotas reais entregam uma única vez à estação principal, com banco isolado em memória', async (t) => {
  const prev=process.env.STAFF_DIRECT_PRINT_ENABLED;
  process.env.STAFF_DIRECT_PRINT_ENABLED='true';
  const hook=registerHooks({
    load(url,context,nextLoad) {
      if(url.endsWith('/config/db.js')) return {shortCircuit:true,format:'module',source:'export default globalThis.__directPrintDbTest;'};
      if(url.endsWith('/middlewares/authMiddleware.js')) return {shortCircuit:true,format:'module',source:`
        export const requireAuth=(q,s,n)=>{const unit=q.get('x-test-unit');if(!unit)return s.sendStatus(401);
          q.user={id:'actor-'+unit,unitId:unit,role:q.get('x-test-role')||'RECEPTION'};n();};
        export const requireRoles=(...roles)=>(q,s,n)=>roles.includes(q.user.role)?n():s.sendStatus(403);
      `};
      return nextLoad(url,context);
    }
  });
  let router;
  try { router=(await import('../routes/directPrint.routes.js')).default; } finally { hook.deregister(); }
  const app=express();
  app.use(express.json({limit:'512kb'}));app.use(router);
  const server=app.listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  t.after(()=>{server.close();if(prev===undefined)delete process.env.STAFF_DIRECT_PRINT_ENABLED;else process.env.STAFF_DIRECT_PRINT_ENABLED=prev;});
  const base='http://127.0.0.1:'+server.address().port;
  const req=(url, body, headers={'x-test-unit':'A'})=>fetch(base+url,body===undefined?{headers}:{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const image=(await sharp({create:{width:544,height:64,channels:3,background:'#fff'}}).png().toBuffer()).toString('base64');
  assert.equal((await (await req('/destination?browserId='+BROWSER)).json()).printer.id,LOCAL);
  assert.equal((await (await req('/destination')).json()).printer.id,MAIN);
  assert.equal((await req('/stations')).status,403);
  assert.equal((await req('/jobs',{requestKey:'checkout:foreign',targetId:MAIN,image},{'x-test-unit':'B'})).status,409);
  assert.equal((await req('/jobs',{requestKey:'checkout:demo',targetId:MAIN,image})).status,202);
  assert.equal((await req('/jobs',{requestKey:'checkout:demo',targetId:MAIN,image})).status,202);
  assert.equal(creates,1);
  assert.equal((await req('/next',{ready:true},{Authorization:'Bearer '+'a'.repeat(64)})).status,401);
  const picked=await req('/next',{ready:true},{Authorization:'Bearer '+bearer});
  assert.equal(picked.status,200);
  assert.equal(picked.headers.get('x-print-job'),JOB);
  assert.equal((await sharp(Buffer.from(await picked.arrayBuffer())).metadata()).width,544);
  assert.equal(job.payload,null);
  assert.equal((await req('/next',{ready:true},{Authorization:'Bearer '+bearer})).status,204);
  assert.equal((await req('/jobs/'+JOB+'/result',{result:'SPOOLED'},{Authorization:'Bearer '+bearer})).status,204);
  assert.equal((await (await req('/jobs/'+JOB)).json()).status,'SPOOLED');
  assert.equal((await req('/jobs/'+JOB,undefined,{'x-test-unit':'B'})).status,404);
});

test('autorização de fechamento fica restrita ao escopo e à unidade', () => {
  const key=process.env.JWT_SECRET;
  process.env.JWT_SECRET='segredo-efemero-apenas-do-teste';
  try {
    const grant=issueClosePrintGrant({actorId:'cashier',unitId:'unit-a',shiftId:'shift-1'});
    const p=readClosePrintGrant(grant);
    assert.equal(p.scope,'VORTICE_CLOSE_PRINT');
    assert.equal(p.shiftId,'shift-1');
    assert.equal(p.unitId,'unit-a');
    assert.ok(p.exp-p.iat<=45);
    assert.equal(readClosePrintGrant('nao-e-um-token'),null);
  } finally {
    if(key===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=key;
  }
});
