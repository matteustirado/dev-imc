import test from 'node:test';
import assert from 'node:assert/strict';
import { getUnitBarPresence } from './barPresence.service.js';

test('bar staff receives only the open check-in count of the authenticated unit', async () => {
  const calls = [];
  const db = { checkIn: { count: async (query) => { calls.push(query); return 27; } } };
  for (const actor of [
    { role: 'ATTENDANT', unitId: 'unit-a' },
    { role: 'BARMAN', unitId: 'unit-b' },
    { role: 'CONSUMPTION', position: 'Barman (Preparo)', unitId: 'unit-c' },
    { role: 'DEVELOPER', unitId: 'unit-d' }
  ]) {
    assert.deepEqual(await getUnitBarPresence(db, actor), { count: 27 });
    assert.deepEqual(calls.at(-1), { where: { status: 'OPEN', shift: { unitId: actor.unitId } } });
  }
});

test('anonymous and unrelated profiles cannot access unit presence', async () => {
  const db = { checkIn: { count: async () => assert.fail('Permission must be checked before database access') } };
  await assert.rejects(() => getUnitBarPresence(db, null), { status: 401 });
  for (const actor of [
    { role: 'CLIENT', unitId: 'unit-a' },
    { role: 'NONE', unitId: 'unit-a' },
    { role: 'ATTENDANT', unitId: null },
    { role: 'DEVELOPER', position: 'Sistema', schedule: 'Modo de Autoatendimento', unitId: 'unit-a' }
  ]) {
    await assert.rejects(() => getUnitBarPresence(db, actor), { status: 403 });
  }
});
