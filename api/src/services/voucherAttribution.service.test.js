import assert from 'node:assert/strict';
import test from 'node:test';
import { getVoucherCreatorNames, recordVoucherCreation } from './voucherAttribution.service.js';

test('records the authenticated creator snapshot on the new voucher', async () => {
  let query;
  const tx = { auditEvent: { create: async (args) => { query = args; } } };
  await recordVoucherCreation(tx, 'u1', 'v1', { id: 'a1', name: 'Matteus' });
  assert.deepEqual(query.data, {
    unitId: 'u1',
    actorId: 'a1',
    action: 'VOUCHER_CREATED',
    entityType: 'Coupon',
    entityId: 'v1',
    details: { actorName: 'Matteus' }
  });
});

test('limits lookups to the unit and exact listed vouchers; the first attribution wins', async () => {
  let query;
  const db = { auditEvent: { findMany: async (args) => {
    query = args;
    return [
      { entityId: 'v1', details: { actorName: 'Matteus' } },
      { entityId: 'v1', details: { actorName: 'Outro' } },
      { entityId: 'v3', details: null }
    ];
  } } };
  const names = await getVoucherCreatorNames(db, 'u1', ['v1', 'v2', 'v1', 'v3']);
  assert.deepEqual(query.where, {
    unitId: 'u1',
    action: 'VOUCHER_CREATED',
    entityType: 'Coupon',
    entityId: { in: ['v1', 'v2', 'v3'] }
  });
  assert.equal(names.get('v1'), 'Matteus');
  assert.equal(names.get('v2') ?? null, null);
  assert.equal(names.get('v3') ?? null, null);
});

test('skips queries for empty voucher lists', async () => {
  assert.deepEqual(await getVoucherCreatorNames(null, 'u1', []), new Map());
});