import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeScannedWristband, replaceWristbandTx } from './wristbandReplacement.service.js';

const input = { unitId: 'unit', actorId: 'staff', checkInId: 'checkin', expectedWristbandId: 'old', uid: 'A1B2C3' };

function fixture({ old = 'old', candidate, nfcEnabled = true, linked = 1, blocked = false } = {}) {
  const calls = [];
  const tx = {
    unitSettings: { findUnique: async () => ({ nfcEnabled }) },
    checkIn: {
      findFirst: async ({ where }) => {
        assert.equal(where.shift.unitId, 'unit');
        assert.equal(where.status, 'OPEN');
        return { id: 'checkin', shiftId: 'shift', wristbandId: old, consumptionBlocked: blocked };
      },
      updateMany: async (args) => { calls.push(['link', args]); return { count: linked }; }
    },
    wristband: {
      findMany: async () => candidate ? [candidate] : [],
      create: async (args) => { calls.push(['create', args]); return { id: 'new' }; },
      updateMany: async (args) => { calls.push(['wristband', args]); return { count: 1 }; }
    },
    checkInEvent: { create: async (args) => { calls.push(['event', args]); return { createdAt: new Date(0) }; } },
    auditEvent: { create: async (args) => { calls.push(['audit', args]); } }
  };
  return { calls, tx };
}

test('aceita a leitura normalizada e rejeita entrada sem identificador válido', () => {
  assert.equal(normalizeScannedWristband(' a1:b2:c3 '), 'A1B2C3');
  assert.equal(normalizeScannedWristband('  '), '');
  assert.equal(normalizeScannedWristband('<abc>'), '');
});

test('reivindica a TAG disponível, troca o vínculo, libera a anterior e registra auditoria', async () => {
  const { calls, tx } = fixture({ candidate: { id: 'new', unitId: 'unit', checkIns: [] } });
  assert.deepEqual(await replaceWristbandTx(tx, input), { wristbandId: 'new', replacementAt: new Date(0) });
  assert.deepEqual(calls.map(([kind]) => kind), ['wristband', 'link', 'wristband', 'event', 'audit']);
  assert.equal(calls[0][1].where.status, 'AVAILABLE');
  assert.equal(calls[1][1].where.wristbandId, 'old');
  assert.deepEqual(calls[2][1].where.checkIns, { none: { status: 'OPEN' } });
  assert.equal(calls[2][1].data.status, 'AVAILABLE');
  assert.equal(calls[3][1].data.kind, 'WRISTBAND_LINKED');
  assert.equal(calls[4][1].data.actorId, 'staff');
  assert.equal(JSON.stringify(calls[4][1]).includes(input.uid), false);
});

test('cria TAG nova ao ler e nunca solta a antiga após conflito de gravação', async () => {
  const { calls, tx } = fixture({ linked: 0 });
  await assert.rejects(() => replaceWristbandTx(tx, input), { status: 409 });
  assert.deepEqual(calls.map(([kind]) => kind), ['create', 'link']);
});

test('não grava com seleção obsoleta, uso em outra unidade, TAG em uso ou com NFC desligado', async () => {
  for (const scenario of [
    { old: 'changed' },
    { candidate: { id: 'old', unitId: 'unit', checkIns: [] } },
    { candidate: { id: 'new', unitId: 'foreign', checkIns: [] } },
    { candidate: { id: 'new', unitId: 'unit', checkIns: [{ id: 'other' }] } },
    { nfcEnabled: false }
  ]) {
    const { calls, tx } = fixture(scenario);
    await assert.rejects(() => replaceWristbandTx(tx, input), { status: 409 });
    assert.deepEqual(calls, []);
  }
});
