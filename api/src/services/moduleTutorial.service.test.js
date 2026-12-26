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
  assert.equal(cardKeyForTarget('pdv'),null);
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

import { CARD_TUTORIAL_MODES, allowedCardTutorials } from './cardTutorialPolicy.js';
import { CARD_TUTORIALS, cardKeyForTarget } from '../../../web/src/components/tutorials/cardCatalog.js';

test('all card tutorial keys have valid stable identifiers and content',()=>{
  assert.equal(Object.keys(CARD_TUTORIALS).length,61);
  assert.deepEqual(Object.keys(CARD_TUTORIALS).sort(),Object.keys(CARD_TUTORIAL_MODES).sort());
  const targets=new Set();
  for(const [key,card] of Object.entries(CARD_TUTORIALS)){
    assert.match(key,/^card_[a-z_]+$/);assert.ok(key.length<=48);
    assert.equal(card.mode,CARD_TUTORIAL_MODES[key]);assert.ok(card.steps.length>=2);
    assert.ok(!targets.has(card.target));targets.add(card.target);
    assert.equal(cardKeyForTarget(card.target),key);
    for(const step of card.steps) assert.ok(step.title&&step.text&&step.selector&&step.location);
  }
});
test('card permissions are role-specific and limited staff routes cannot escape',async()=>{
  const service=createTutorialService(fakeDb());
  const sup=actor('sup','SUPERVISOR'), reception=actor('r','RECEPTION');
  const portal=actor('p','NONE',null,{limitedPortalAccess:true});
  const cards=(await service.list(sup)).cards;
  assert.ok(cards.includes('card_op_checkin'));assert.ok(cards.includes('card_admin_block'));
  assert.ok(!cards.includes('card_admin_system'));assert.ok(!cards.includes('card_admin_reports'));
  assert.ok((await service.list(manager)).cards.includes('card_admin_system'));
  assert.ok((await service.list(reception)).cards.includes('card_op_checkout'));
  assert.deepEqual((await service.list(portal)).cards.sort(),Object.keys(CARD_TUTORIAL_MODES).filter(k=>CARD_TUTORIAL_MODES[k]==='staff_home'||CARD_TUTORIAL_MODES[k]==='common').sort());
  assert.deepEqual((await service.list(actor('terminal','DEVELOPER','Sistema'))).cards,[]);
  await assert.rejects(()=>service.claim(portal,'card_op_checkin'),{status:403});
  await assert.rejects(()=>service.claim(sup,'card_admin_reports'),{status:403});
  await assert.rejects(()=>service.claim(manager,'card_unknown'),{status:404});
  assert.equal(limitedStaffRouteAllowed('POST','/api/profile/tutorials/card_me_point/start'),true);
  assert.equal(limitedStaffRouteAllowed('POST','/api/profile/tutorials/card_common_chat/finish'),true);
  assert.equal(limitedStaffRouteAllowed('POST','/api/profile/tutorials/card_admin_system/start'),false);
});
test('mode progress and card progress are independent, and card keys share progress across modes and devices',async()=>{
  const db=fakeDb(),service=createTutorialService(db);
  await service.claim(manager,'operacional');await service.finish(manager,'operacional','COMPLETED');
  const results=await Promise.all(Array.from({length:12},()=>service.claim(manager,'card_op_checkin')));
  assert.equal(results.filter(r=>r.claimed).length,1);
  await service.finish(manager,'card_op_checkin','SKIPPED');
  assert.equal((await service.claim(manager,'card_op_checkin')).claimed,false);
  assert.equal((await service.claim(manager,'card_op_checkout')).claimed,true);
  assert.equal((await service.claim(manager,'admin')).claimed,true);
  assert.equal((await service.claim(dev,'card_op_checkin')).claimed,true);
  assert.equal((await service.list(manager)).records.find(r=>r.moduleKey==='card_op_checkin').disposition,'SKIPPED');
});
test('read-only card reviews never create or overwrite progress',async()=>{
  const db=fakeDb(),service=createTutorialService(db);
  assert.deepEqual(await service.replay(dev,'card_hr_team'),{replay:true,claimed:false,record:null});
  assert.equal(db.rows.size,0);
  await service.claim(dev,'card_hr_team');await service.finish(dev,'card_hr_team','SKIPPED');
  assert.equal((await service.replay(dev,'card_hr_team')).record.disposition,'SKIPPED');
  assert.equal(db.rows.size,1);
});
