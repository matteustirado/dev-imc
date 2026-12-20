import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteQaClosing, inspectQaClosing, isQaShift, QA_SHIFT, QA_UNIT, resolveQaClientCode } from './qaShift.service.js';

function fixture({ unit = 'qa', markedUnit = true, markedShift = true, status = 'CLOSED', stale = false, linked = false } = {}) {
  const openedAt = new Date('2026-12-20T12:00:00Z');
  const closedAt = new Date('2026-12-20T13:00:00Z');
  const ma = { id: 'shift-audit', details: { openedAt: stale ? '2026-12-19T12:00:00.000Z' : openedAt.toISOString() }, createdAt: openedAt };
  const shift = { id: 'T54321', unitId: unit, status, openedAt, closedAt, _count: {
    checkIns: linked ? 1 : 0, checkoutRecords: 0, orders: 0, checkInEventRecords: 0, cashMovementRecords: 2, shiftReconciliationRecords: 4
  } };
  const writes = [];
  let locked = false;
  const data = {
    auditEvent: {
      findFirst: async ({ where }) => {
        if (where.unitId !== unit) return null;
        if (where.action === QA_UNIT) return markedUnit && { id: 'qa-unit' };
        if (where.entityId !== shift.id) return null;
        if (where.action === QA_SHIFT) return markedShift ? ma : null;
        return where.action === 'SHIFT_CLOSED' ? { id: 'closed', createdAt: closedAt } : null;
      },
      create: async ({ data }) => writes.push(['audit', data])
    },
    shift: {
      findFirst: async ({ where }) => where.id === shift.id && where.unitId === unit && (!where.status || where.status === status) ? shift : null,
      deleteMany: async ({ where }) => { assert.equal(locked, true); writes.push(['shift', where]); return { count: 1 }; }
    },
    cashMovement: { deleteMany: async ({ where }) => { writes.push(['cash', where]); return { count: 2 }; } },
    shiftReconciliation: { deleteMany: async ({ where }) => { writes.push(['reconciliation', where]); return { count: 4 }; } },
    notification: {
      findMany: async () => [{ id: 'qa-notice', metadata: { shiftId: shift.id, grandTotalReported: 150 } }, { id: 'other', metadata: { shiftId: 'T98765', grandTotalReported: 10 } }],
      deleteMany: async ({ where }) => { writes.push(['notification', where]); return { count: 1 }; }
    },
    $queryRaw: async () => { locked = true; },
    $transaction: async (callback) => callback(data)
  };
  return { data, writes, shift };
}
const request = { unitId: 'qa', actorId: 'dev', id: 'T54321', confirmCode: 'T54321', reason: 'Fim do piloto QA' };

test('unidade oficial e os turnos sem marca não podem ser excluídos', async () => {
  for (const opts of [{ markedUnit: false }, { markedShift: false }, { unit: 'other' }, { stale: true }]) {
    const { data, writes } = fixture(opts);
    await assert.rejects(deleteQaClosing(data, request), { status: 404 });
    assert.deepEqual(writes, []);
  }
});

test('turno aberto e código inválido são bloqueados antes de apagar', async () => {
  const { data, writes } = fixture({ status: 'OPEN' });
  await assert.rejects(deleteQaClosing(data, request), { status: 409 });
  await assert.rejects(deleteQaClosing(data, { ...request, confirmCode: 'T00000' }), { status: 400 });
  await assert.rejects(deleteQaClosing(data, { ...request, reason: 'x' }), { status: 400 });
  assert.deepEqual(writes, []);
});

test('a existência de dependências impede excluir e não altera nenhum registro', async () => {
  const { data, writes } = fixture({ linked: true });
  assert.equal((await inspectQaClosing(data, 'qa', 'T54321')).canDelete, false);
  await assert.rejects(deleteQaClosing(data, request), { status: 409 });
  assert.deepEqual(writes, []);
});

test('fechamento aprovado remove apenas seus dados e deixa uma auditoria', async () => {
  const { data, writes } = fixture();
  assert.ok(await isQaShift(data, 'qa', 'T54321'));
  assert.equal((await inspectQaClosing(data, 'qa', 'T54321')).canDelete, true);
  assert.deepEqual(await deleteQaClosing(data, request), { id: 'T54321', movements: 2, reconciliations: 4 });
  assert.deepEqual(writes.slice(0, 4), [
    ['cash', { shiftId: 'T54321' }],
    ['reconciliation', { shiftId: 'T54321' }],
    ['notification', { id: { in: ['qa-notice'] }, unitId: 'qa', category: 'CASH_MOVEMENT' }],
    ['shift', { id: 'T54321', unitId: 'qa', status: 'CLOSED' }]
  ]);
  assert.equal(writes[4][1].action, 'DEV_QA_CLOSING_DELETED_V1');
  assert.equal(writes[4][1].actorId, 'dev');
});

test('código QA é gerado fora da sequência oficial', async () => {
  const db = { checkIn: { findUnique: async ({ where }) => { assert.equal(where.comandaCode.length, 8); return null; } }, player: { findUnique: async () => null } };
  const item = await resolveQaClientCode(db);
  assert.match(item.code, /^TST[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(item.monthSequence, null);
});
