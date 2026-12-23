import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesSyncService, authorizeGestaoWebhook, getDirectoryBinding, loadGestaoDirectoryDisplays } from './solidesSync.service.js';
const actor={unitId:'u',role:'ADMIN',effectiveRole:'ADMIN'};
const env={SOLIDES_UNIT_ID:'u',SOLIDES_GESTAO_UNIT_NAME:'Unit',SOLIDES_GESTAO_TOKEN:'token12345678',JWT_SECRET:'x'.repeat(40),
  SOLIDES_GESTAO_SYNC_ENABLED:'true',SOLIDES_GESTAO_LINKS_ENABLED:'true',SOLIDES_GESTAO_WEBHOOK_ENABLED:'true',SOLIDES_GESTAO_WEBHOOK_SECRET:'secret'.repeat(8)};
const row={externalId:'123',name:'Pessoa',position:'Cargo',department:'Setor',manager:null,active:true};
const binding=getDirectoryBinding(actor,env);

function fakeDb(){
  const rows=new Map([['999',{unitId:'u',externalId:'999',providerBinding:binding,present:true,active:true,name:'Antigo'}]]);
  let state={unitId:'u',providerBinding:binding,count:1,lastAttemptAt:new Date(0)};
  let touched=0;
  const prisma={
    unit:{findFirst:async()=>({id:'u'})},
    solidesGestaoDirectory:{
      upsert:async({where,create,update})=>{let id=where.unitId_externalId.externalId;rows.set(id,rows.has(id)?{...rows.get(id),...update}:create);touched++;},
      updateMany:async({where,data})=>{for(const [id,r] of rows)if(r.unitId===where.unitId&&r.providerBinding===where.providerBinding&&!where.externalId.notIn.includes(id)){rows.set(id,{...r,...data});touched++;}},
      findMany:async()=>[...rows.values()].filter(r=>r.present&&r.active)
    },
    solidesGestaoSyncState:{findUnique:async()=>state,findFirst:async()=>state,
      upsert:async({create,update})=>{state={...(state||create),...update};}},
    solidesGestaoLink:{findMany:async()=>[{userId:'staff',gestaoExternalId:'123'}]},
    $transaction:async fn=>fn(prisma)
  };
  return {prisma,rows,state:()=>state,touched:()=>touched};
}
const page=items=>({items,rawLength:items.length,page:1,pageSize:100,hasMore:false});
test('complete stable snapshot updates only directory and marks missing',async()=>{
  const db=fakeDb();
  const service=createSolidesSyncService({prisma:db.prisma,env,reader:{snapshotPage:async()=>page([row])}});
  assert.equal((await service.manual(actor)).count,1);
  assert.equal(db.rows.get('999').present,false);
  assert.equal(db.rows.get('123').name,'Pessoa');
  assert.equal(db.state().lastError,null);
  const display=await loadGestaoDirectoryDisplays({prisma:db.prisma,actor,userIds:['staff'],env});
  assert.deepEqual(display.get('staff'),{name:'Pessoa',position:'Cargo',sector:'Setor',syncedAt:db.rows.get('123').updatedAt});
});
test('partial, unstable and unexpectedly empty snapshots never write directory',async()=>{
  for(const scenario of ['shape','changed','empty']){
    const db=fakeDb(); let calls=0;
    const service=createSolidesSyncService({prisma:db.prisma,env,reader:{snapshotPage:async()=>{
      calls++;
      if(scenario==='shape')return {...page([row]),rawLength:-1};
      if(scenario==='changed')return page([{...row,name:calls===1?'a':'b'}]);
      return page([]);
    }}});
    await assert.rejects(()=>service.manual(actor),{code:'INCOMPLETE_SNAPSHOT'});
    assert.equal(db.touched(),0);
    assert.equal(db.rows.get('999').present,true);
  }
});
test('default off, wrong unit and non-admin cannot reconcile',async()=>{
  const db=fakeDb();const service=createSolidesSyncService({prisma:db.prisma,reader:{},env});
  await assert.rejects(()=>service.manual({...actor,unitId:'elsewhere'}),{code:'SYNC_DISABLED'});
  await assert.rejects(()=>service.manual({...actor,role:'RECEPTION'}),{code:'SYNC_DENIED'});
  assert.equal((await createSolidesSyncService({prisma:db.prisma,reader:{},env:{...env,SOLIDES_GESTAO_SYNC_ENABLED:'false'}}).status(actor)).enabled,false);
});
test('webhook permits only configured secret and documented employee events',()=>{
  const headers={'x-vortice-solides-webhook':env.SOLIDES_GESTAO_WEBHOOK_SECRET};
  assert.doesNotThrow(()=>authorizeGestaoWebhook(headers,{acao:'edicao_colaborador',dados:{untrusted:'ignored'}},env));
  assert.throws(()=>authorizeGestaoWebhook({}, {acao:'edicao_colaborador'},env),{code:'SYNC_DENIED'});
  assert.throws(()=>authorizeGestaoWebhook(headers,{acao:'novo_curriculo'},env),{code:'UNSUPPORTED_EVENT'});
  assert.throws(()=>authorizeGestaoWebhook(headers,{acao:'edicao_colaborador'},{...env,SOLIDES_GESTAO_WEBHOOK_ENABLED:'false'}),{code:'SYNC_DENIED'});
});
test('periodic directory refresh runs every twelve hours and remains optional',()=>{
  const db=fakeDb(); let interval; let initial=0;
  const service=createSolidesSyncService({prisma:db.prisma,reader:{},env:{...env,SOLIDES_GESTAO_POLL_ENABLED:'true'},
    schedule:()=>{initial++;return {unref(){}};},repeat:(_fn,ms)=>{interval=ms;return {unref(){}};}});
  service.startPolling();
  assert.equal(initial,1);
  assert.equal(interval,12*60*60*1000);
});