import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {createHrRouter} from './hrRouter.js';
import {createNativeHrService} from '../services/nativeHr.service.js';

test('HTTP entrypoint routes authenticated staff only to own HR and protects admin paths',async()=>{
  const seen=[];
  const db={hrProgram:{count:async()=>0},hrAssignment:{count:async()=>0,findMany:async o=>{seen.push(o.where);return []}},hrSuggestion:{count:async()=>0}};
  const user={id:'u',unitId:'a',role:'NONE',effectiveRole:'NONE',limitedPortalAccess:true,isActive:true};
  const app=express();
  app.use('/api/hr',express.json(),createHrRouter({service:createNativeHrService(db),middleware:[(req,res,next)=>{if(req.get('x-test-auth')!=='yes')return res.sendStatus(401);req.user=user;next()}]}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/api/hr';
  const request=(path,opts={})=>fetch(url+path,{...opts,headers:{'x-test-auth':'yes',...(opts.headers||{})}});
  try{
    assert.equal((await request('/status',{headers:{'x-test-auth':'no'}})).status,401);
    const readiness=await request('/status');assert.equal(readiness.status,200);assert.deepEqual(await readiness.json(),{available:true});
    const mine=await request('/me/training');assert.equal(mine.status,200);assert.deepEqual(await mine.json(),{items:[],hasMore:false});
    assert.deepEqual(seen[0],{employeeId:'u',program:{unitId:'a',kind:'training'}});
    assert.equal((await request('/admin/training')).status,403);
    assert.equal((await request('/me/unknown')).status,400);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
});