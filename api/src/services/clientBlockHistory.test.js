import assert from 'node:assert/strict';
import test from 'node:test';
import { canListClientBlockHistory, parseHistoryListInput, listClientBlockHistory } from './clientBlockHistory.service.js';

const actor = { id: 'manager-a', unitId: 'unit-a', role: 'ADMIN', effectiveRole: 'ADMIN' };

test('history is restricted to actual same-unit managers, never role aliases or terminals', async () => {
  assert.equal(canListClientBlockHistory(actor), true);
  for (const denied of [null, { ...actor, unitId: null }, { ...actor, role: 'SUPERVISOR' },
    { ...actor, role: 'RECEPTION' }, { ...actor, role: 'DEVELOPER' }, { ...actor, effectiveRole: 'SYSTEM' }]) {
    assert.equal(canListClientBlockHistory(denied), false);
    await assert.rejects(() => listClientBlockHistory({ $queryRaw: () => assert.fail('Query ran without permission') }, denied, {}), { status: 403 });
  }
});

test('validates filters, page and size before querying; recognizes username prefix', async () => {
  assert.deepEqual(parseHistoryListInput({ query: ' @Fulano ', status: 'APPROVED', page: 5 }), { query: 'fulano', status: 'APPROVED', page: 5 });
  for (const body of [{ query: ['a'] }, { query: 'x'.repeat(101) }, { page: -1 }, { page: '1' }, { page: 1001 },
    { status: 'INVALID' }, { status: { not: null } }]) {
    await assert.rejects(() => listClientBlockHistory({ $queryRaw: () => assert.fail('Query ran with invalid input') }, actor, body), { status: 400 });
  }
});

test('history query binds all filters, unit and reviewer identity; never concatenates input', async () => {
  const query = "%' OR 1=1 --";
  const db = { $queryRaw: async (strings, ...values) => {
    const sql = strings.join('?');
    assert.match(sql, /nr\.notificationId = n\.id AND nr\.userId = \?/);
    assert.match(sql, /n\.unitId = i\.unitId/);
    assert.match(sql, /i\.unitId = \? AND i\.category = \?/);
    assert.match(sql, /i\.userId <> \?/);
    assert.match(sql, /i\.reviewStatus IN \('PENDING', 'APPROVED', 'REJECTED'\)/);
    assert.match(sql, /ORDER BY i\.createdAt DESC, i\.id DESC/);
    assert.doesNotMatch(sql, /OR 1=1/);
    assert.deepEqual(values, [actor.id, actor.unitId, 'CLIENT_BLOCK_INCIDENT', actor.id, 'PENDING', 'PENDING',
      query.toLowerCase(), query.toLowerCase(), query.toLowerCase(), query.toLowerCase(), 21, 40]);
    return [];
  } };
  assert.deepEqual(await listClientBlockHistory(db, actor, { query, status: 'PENDING', page: 2 }), { items: [], hasNext: false });
});

test('history returns minimal data, stable pagination and no private report or attachment', async () => {
  const sample = { id: 'inc', name: 'Demo', username: null, account: 0, kind: 'SAFETY', reason: 'Demo reason',
    occurredAt: null, createdAt: new Date(), status: 'APPROVED', reviewedAt: new Date(), blockDurationDays: 15,
    blockExpiresAt: null, report: 'private', attachment: Buffer.from('private'), approvalNotificationId: 'notice', userId: 'employee' };
  const db = { $queryRaw: async () => Array.from({ length: 21 }, (_, i) => ({ ...sample, id: 'inc-' + i, account: i % 2 })) };
  const result = await listClientBlockHistory(db, actor, {});
  assert.equal(result.items.length, 20);
  assert.equal(result.hasNext, true);
  assert.equal(result.items[0].account, false);
  assert.equal(result.items[1].account, true);
  assert.equal('report' in result.items[0], false);
  assert.equal('attachment' in result.items[0], false);
  assert.equal('approvalNotificationId' in result.items[0], false);
  assert.equal('userId' in result.items[0], false);
  assert.equal((await listClientBlockHistory(db, actor, { page: 1000 })).hasNext, false);
});
