import test from 'node:test';
import assert from 'node:assert/strict';

import { updatePublicPricingVisibility, projectPricingVisibility } from './publicPricingVisibility.service.js';

const groups = price => ({ holidays: ['2026-12-25'], groups: ['mon_wed','thu_sun','holidays'].map(id => ({ id, slots: ['day','night'].map(id => ({ id, price })) })) });
test('unpublished public data retains periods and holidays without any numeric tariff', () => {
  const payload = projectPricingVisibility(groups(50), { publicPricingVisible: false }, { publicView: true });
  assert.equal(payload.visible, false);
  assert.deepEqual(payload.holidays, ['2026-12-25']);
  assert.deepEqual(payload.groups.map(g => g.id), ['mon_wed','thu_sun','holidays']);
  assert.equal(payload.groups.flatMap(g => g.slots).length, 6);
  assert.ok(payload.groups.flatMap(g => g.slots).every(s => s.price === null));
});
test('missing visibility is fail-closed for public readers, internal pricing unchanged', () => {
  assert.equal(projectPricingVisibility(groups(50), {}, { publicView: true }).groups[0].slots[0].price, null);
  assert.equal(projectPricingVisibility(groups(50), { publicPricingVisible: false }).groups[0].slots[0].price, 50);
});
test('published pricing returns unchanged numeric tariffs', () => {
  const result = projectPricingVisibility(groups(75), { publicPricingVisible: true }, { publicView: true });
  assert.equal(result.visible, true);
  assert.ok(result.groups.flatMap(g => g.slots).every(s => s.price === 75));
});
function fixture(current = false, count = 1) {
  const calls = [], tx = {
    unitSettings: {
      findUnique: async args => { calls.push(['find', args]); return { id: 'settings-demo', publicPricingVisible: current }; },
      updateMany: async args => { calls.push(['update', args]); return { count }; }
    },
    auditEvent: { create: async args => { calls.push(['audit', args]); } }
  };
  return { tx, calls };
}
test('visibility changes only its own boolean, unit-scoped with an audit event', async () => {
  const {tx, calls} = fixture();
  assert.equal(await updatePublicPricingVisibility(tx,{unitId:'unit-a',actorId:'actor-a',visible:true}),true);
  assert.deepEqual(calls[1][1], { where: { unitId:'unit-a', publicPricingVisible:false }, data:{ publicPricingVisible:true } });
  assert.equal(calls[2][1].data.entityId,'settings-demo');
  assert.deepEqual(calls[2][1].data.details,{previous:false,visible:true});
});
test('rejects string booleans, no writes; no-op does not create an event', async () => {
  const {tx,calls}=fixture();
  await assert.rejects(updatePublicPricingVisibility(tx,{unitId:'unit-a',actorId:'actor-a',visible:'false'}), {status:400});
  assert.equal(calls.length,0);
  await updatePublicPricingVisibility(tx,{unitId:'unit-a',actorId:'actor-a',visible:false});
  assert.equal(calls.length,1);
});
test('rejects an overlapping update rather than overwriting', async () => {
  const {tx,calls}=fixture(false,0);
  await assert.rejects(updatePublicPricingVisibility(tx,{unitId:'unit-a',actorId:'actor-a',visible:true}),{status:409});
  assert.equal(calls.length,2);
});

test('single price overrides weekly and holiday groups without changing the saved schedule', () => {
  const source = groups(75);
  const settings = {singlePriceEnabled:true,basePrice:42,publicPricingVisible:true};
  const result = projectPricingVisibility(source, settings, {publicView:true});
  assert.equal(result.mode,'single');
  assert.deepEqual(result.groups,[{id:'single',slots:[{id:'all',price:42}]}]);
  assert.deepEqual(result.holidays,[]);
  assert.equal(source.groups.length,3);
  assert.equal(projectPricingVisibility(source,{...settings,publicPricingVisible:false},{publicView:true}).groups[0].slots[0].price,null);
  assert.equal(projectPricingVisibility(source,{...settings,singlePriceEnabled:false},{publicView:true}).groups.length,3);
});
