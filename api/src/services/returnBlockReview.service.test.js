import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyReturnBlockTx, createReturnBlockRequestTx, persistReturnBlockOutcomeTx, readReturnBlockRequest, requireReturnBlockReviewer } from './returnBlockReview.service.js';

const actor = { id: 'sup', unitId: 'unit', role: 'SUPERVISOR' };
const reviewer = { id: 'manager', unitId: 'unit', role: 'ADMIN' };
const checkoutAt = new Date('2026-12-01T02:00:00Z');
const returnUntil = new Date('2099-12-01T02:00:00Z');
const visit = { id: 'visit', status: 'CLOSED', comandaCode: 'TST123', checkoutAt, returnUntil, player: { nickname: 'Teste' } };
const notice = {
  id: 'notice', createdById: 'sup', unitId: 'unit', recipients: [{ userId: 'manager' }],
  metadata: { payload: { checkInId: 'visit', comandaCode: 'TST123', checkoutAt: checkoutAt.toISOString(), returnUntil: returnUntil.toISOString() } }
};
const request = { actor, checkInId: 'visit', reason: 'Teste com justificativa' };
const failure = (status) => (error) => error.status === status;

function fakeTx(overrides = {}) {
  const writes = [];
  return {
    writes,
    $queryRaw: async (_, ...args) => { assert.deepEqual(args, ['visit', 'unit']); return overrides.foreign ? [] : [{ id: visit.id }]; },
    checkIn: {
      findUnique: async () => overrides.visit ?? visit,
      findFirst: async ({ where }) => { assert.equal(where.shift.unitId, 'unit'); return overrides.visit ?? visit; },
      updateMany: async (args) => { writes.push(['checkIn', args]); return { count: overrides.claimed ?? 1 }; }
    },
    unitSettings: { findUnique: async () => ({ returnsEnabled: overrides.enabled ?? true }) },
    notification: {
      findFirst: async () => overrides.pending || null,
      create: async (args) => { writes.push(['notification', args]); return { id: 'notice' }; }
    },
    user: { findMany: async ({ where }) => {
      assert.deepEqual(where, { unitId: 'unit', isActive: true, role: 'ADMIN', id: { not: 'sup' } });
      return overrides.noManagers ? [] : [{ id: 'manager' }];
    } },
    auditEvent: { create: async (args) => writes.push(['audit', args]) }
  };
}

test('requires a single return and nonblank reason', () => {
  for (const body of [{}, { checkInId: 'visit' }, { checkInId: 'visit', reason: '  ' }, { checkInId: 'visit', reason: 'x'.repeat(241) }]) {
    assert.throws(() => readReturnBlockRequest(body), failure(400));
  }
  assert.deepEqual(readReturnBlockRequest({ checkInId: ' visit ', reason: ' Motivo válido ' }), { checkInId: 'visit', reason: 'Motivo válido' });
});

test('request persists notification for management without altering the return', async () => {
  const tx = fakeTx();
  await createReturnBlockRequestTx(tx, request);
  assert.deepEqual(tx.writes.map(([name]) => name), ['notification', 'audit']);
  const data = tx.writes[0][1].data;
  assert.deepEqual(data.recipients.create, [{ userId: 'manager' }]);
  assert.equal(data.metadata.payload.checkoutAt, checkoutAt.toISOString());
  assert.equal(data.metadata.payload.reason, request.reason);
});

test('rejects stale, duplicated, cross-unit or unreviewable requests', async () => {
  for (const [overrides, status] of [[{ foreign: true }, 404], [{ enabled: false }, 409], [{ noManagers: true }, 409], [{ pending: true }, 409], [{ visit: { ...visit, returnUntil: new Date('2000-01-01') } }, 409]]) {
    const tx = fakeTx(overrides);
    await assert.rejects(createReturnBlockRequestTx(tx, request), failure(status));
    assert.deepEqual(tx.writes, []);
  }
});

test('only a different same-unit receiving manager may decide', () => {
  assert.doesNotThrow(() => requireReturnBlockReviewer(reviewer, notice));
  for (const other of [actor, { ...reviewer, role: 'DEVELOPER' }, { ...reviewer, role: 'SUPERVISOR' }, { ...reviewer, id: 'sup' }, { ...reviewer, id: 'other' }, { ...reviewer, unitId: 'other' }]) {
    assert.throws(() => requireReturnBlockReviewer(other, notice), failure(403));
  }
});

test('approval clears only the exact return deadline and audits it', async () => {
  const tx = fakeTx();
  await applyReturnBlockTx(tx, { actor: reviewer, notification: notice, now: new Date() });
  const [{ where, data }, audit] = tx.writes.map(([, args]) => args);
  assert.deepEqual(data, { returnUntil: null });
  assert.equal(where.checkoutAt, checkoutAt);
  assert.equal(where.returnUntil.equals, returnUntil);
  assert.equal(audit.data.action, 'RETURN_BLOCKED_SINGLE');
});

test('approval cannot clear a re-checkout or win after a re-opening', async () => {
  for (const overrides of [{ visit: { ...visit, checkoutAt: new Date() } }, { visit: { ...visit, status: 'OPEN' } }, { claimed: 0 }]) {
    const tx = fakeTx(overrides);
    await assert.rejects(applyReturnBlockTx(tx, { actor: reviewer, notification: notice, now: new Date() }), failure(409));
    assert.ok(!tx.writes.some(([name]) => name === 'audit'));
  }
});

test('persisted rejection reaches the requester and never writes to the visit', async () => {
  const tx = fakeTx();
  await persistReturnBlockOutcomeTx(tx, { actor: reviewer, notification: notice, decision: 'REJECTED' });
  assert.deepEqual(tx.writes.map(([name]) => name), ['notification']);
  assert.deepEqual(tx.writes[0][1].data.recipients.create, { userId: 'sup' });
});
