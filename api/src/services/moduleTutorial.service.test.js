import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedTutorialModes, createTutorialService, TUTORIAL_MODULE_KEYS } from './moduleTutorial.service.js';
import { limitedStaffRouteAllowed } from './staffPortalPolicy.js';
import { getAllowedViewsForUser, resolveEffectiveRole as frontendRole } from '../../../web/src/utils/rbac.js';
import { TUTORIALS, getTutorialContent } from '../../../web/src/components/tutorials/catalog.js';

function actor(id, role, position = null, extra = {}) {
  return { id, role, position, isActive: true, ...extra };
}
function fakeDb() {
  const rows = new Map();
  const key = ({userId, moduleKey}) => userId + ':' + moduleKey;
  return {
    rows,
    userModuleTutorial: {
      async create({data}) {
        await Promise.resolve();
        const record = { ...data, startedAt: new Date(), finishedAt: null, disposition: null };
        if (rows.has(key(data))) throw Object.assign(new Error('Unique constraint'), {code:'P2002'});
        rows.set(key(data), record);
        return {...record};
      },
      async findUnique({where}) {
        const record = rows.get(key(where.userId_moduleKey));
        return record ? {...record} : null;
      },
      async updateMany({where, data}) {
        const record = rows.get(key(where));
        if (!record || record.finishedAt !== null) return {count:0};
        Object.assign(record, data);
        return {count:1};
      },
      async findMany({where}) {
        return [...rows.values()].filter(r=>r.userId===where.userId && where.moduleKey.in.includes(r.moduleKey)).map(r=>({...r}));
      }
    }
  };
}
const manager = actor('manager','ADMIN');
const dev = actor('dev','DEVELOPER');
test('all actual modes have content and server roles match real workspace RBAC',()=>{
  const actors = [
    manager, dev, actor('sup','SUPERVISOR'), actor('reception','RECEPTION'),
    actor('marketing','MARKETING'), actor('buyer','MARKETING','Compras e Estoque'),
    actor('dj','MARKETING','DJ'), actor('soft','ATTENDANT'), actor('prep','BARMAN'),
    actor('prep2','CONSUMPTION','Barman'), actor('soft2','CONSUMPTION','Atendente'),
    actor('chief','CONSUMPTION','Chefe de Bar'), actor('none','NONE',null,{limitedPortalAccess:true})
  ];
  for (const a of actors) {
    const views = getAllowedViewsForUser(a).filter(v=>TUTORIAL_MODULE_KEYS.includes(v));
    assert.deepEqual(new Set(allowedTutorialModes(a)), new Set([...views,'staff_home']), a.role + ' ' + a.position);
    for (const key of allowedTutorialModes(a)) {
      const steps = getTutorialContent(key,frontendRole(a)).steps;
      assert.ok(steps.length>=4);
      for (const s of steps) assert.ok(s.text && s.zone && s.location && s.title);
    }
  }
  assert.deepEqual(new Set(Object.keys(TUTORIALS)),new Set(TUTORIAL_MODULE_KEYS));
  assert.equal(getTutorialContent('admin','SUPERVISOR').steps.length,6);
  assert.equal(getTutorialContent('admin','ADMIN').steps.length,7);
  assert.deepEqual(getTutorialContent('admin','DEVELOPER'),getTutorialContent('admin','ADMIN'));
});
test('public terminal and legacy NONE have no tutorial grants',()=>{
  for (const a of [actor('terminal','DEVELOPER','Sistema'),actor('legacy','NONE'),actor('client','CLIENT'),actor('inactive','ADMIN',null,{isActive:false})]) assert.deepEqual(allowedTutorialModes(a),[]);
  assert.ok(!allowedTutorialModes(dev).some(m=>['pdv','autoatendimento','jukebox','telao_clipes'].includes(m)));
  assert.equal(limitedStaffRouteAllowed('GET','/api/profile/tutorials'),true);
  for(const action of ['start','finish','replay']) {
    assert.equal(limitedStaffRouteAllowed('POST','/api/profile/tutorials/staff_home/'+action),true);
    assert.equal(limitedStaffRouteAllowed('POST','/api/profile/tutorials/admin/'+action),false);
  }
  assert.equal(limitedStaffRouteAllowed('DELETE','/api/profile/tutorials/staff_home'),false);
});
test('only one concurrent claim for same profile and module; cross-device skip persists', async()=>{
  const db=fakeDb(),service=createTutorialService(db);
  const claims=await Promise.all(Array.from({length:20},()=>service.claim(manager,'admin')));
  assert.equal(claims.filter(x=>x.claimed).length,1);
  assert.equal(db.rows.size,1);
  await service.finish(manager,'admin','SKIPPED');
  assert.equal((await createTutorialService(db).claim(manager,'admin')).claimed,false);
  const replay=await service.replay(manager,'admin');
  assert.equal(replay.replay,true);assert.equal(replay.claimed,false);assert.equal(replay.record.disposition,'SKIPPED');
  assert.equal((await service.finish(manager,'admin','COMPLETED')).record.disposition,'SKIPPED');
});
test('manager moving to people gets new tutorial; accounts and modes are independent',async()=>{
  const service=createTutorialService(fakeDb());
  await service.claim(manager,'admin');await service.finish(manager,'admin','COMPLETED');
  assert.equal((await service.claim(manager,'pessoas')).claimed,true);
  assert.equal((await service.claim(dev,'admin')).claimed,true);
  assert.equal((await service.list(manager)).records.length,2);
  assert.equal((await service.list(dev)).records.length,1);
  assert.equal((await service.list(actor('unrelated','ADMIN'))).records.length,0);
});
test('explicit replay of unseen mode claims once; no silent resets',async()=>{
  const service=createTutorialService(fakeDb());
  const first=await service.replay(dev,'bar_prep');
  assert.equal(first.claimed,true);
  await service.finish(dev,'bar_prep','COMPLETED');
  assert.equal((await service.replay(dev,'bar_prep')).record.disposition,'COMPLETED');
  assert.equal((await service.claim(dev,'bar_prep')).claimed,false);
});
test('unapproved or arbitrary modes and invalid outcomes rejected; no implicit claim',async()=>{
  const db=fakeDb(),service=createTutorialService(db);
  const portal=actor('portal','NONE',null,{limitedPortalAccess:true});
  await assert.rejects(()=>service.claim(portal,'admin'),{status:403});
  await assert.rejects(()=>service.replay(actor('terminal','DEVELOPER','Sistema'),'staff_home'),{status:403});
  await assert.rejects(()=>service.claim(manager,'pdv'),{status:404});
  await assert.rejects(()=>service.finish(manager,'admin','WRONG'),{status:400});
  await assert.rejects(()=>service.finish(manager,'admin','COMPLETED'),{status:409});
  assert.equal(db.rows.size,0);
});
