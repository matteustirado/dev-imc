import assert from 'node:assert/strict';
import test from 'node:test';
import { claimAvailableLocker, claimCheckInReturn } from './admissionClaims.service.js';
import { cashAuditWhere } from './cashAuditPeriod.service.js';

test('only one operator can claim the same available locker', async () => {
  const candidate = { id: 'locker-a', number: '07' };
  let locker = { id: 'locker-a', unitId: 'a', status: 'AVAILABLE', holdUntil: null };
  const tx = { locker: { updateMany: async ({ where, data }) => {
    await Promise.resolve();
    if (!Object.entries(where).every(([key, value]) => key === 'OR' ? locker.holdUntil === null : locker[key] === value)) return { count: 0 };
    locker = { ...locker, ...data };
    return { count: 1 };
  } } };
  const claim = () => claimAvailableLocker(tx, { unitId: 'a', candidates: [candidate] });
  const results = await Promise.allSettled([claim(), claim()]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.find((result) => result.status === 'rejected').reason.status, 409);
  assert.equal(locker.status, 'IN_USE');
});

test('automatic allocation tries the next locker but cannot cross unit boundaries', async () => {
  const calls = [];
  const tx = { locker: { updateMany: async ({ where }) => {
    calls.push(where);
    return { count: Number(where.id === 'next' && where.unitId === 'a' && where.status === 'AVAILABLE') };
  } } };
  const next = { id: 'next', number: '08' };
  const result = await claimAvailableLocker(tx, { unitId: 'a', candidates: [{ id: 'taken', number: '07' }, next] });
  assert.equal(result, next);
  assert.deepEqual(calls.map(({ id, unitId, status }) => [id, unitId, status]), [
    ['taken', 'a', 'AVAILABLE'],
    ['next', 'a', 'AVAILABLE']
  ]);
});

test('return rejects a concurrent claim and cannot reopen a different checkout cycle', async () => {
  const now = new Date('2026-12-20T18:30:00Z');
  const checkIn = {
    id: 'tab-a',
    checkoutAt: new Date('2026-12-20T18:20:00Z'),
    returnUntil: new Date('2026-12-20T18:45:00Z')
  };
  let record = { ...checkIn, status: 'CLOSED' };
  const tx = { checkIn: { updateMany: async ({ where, data }) => {
    await Promise.resolve();
    const matches = where.id === record.id && where.status === record.status
      && where.checkoutAt?.getTime() === record.checkoutAt?.getTime()
      && where.returnUntil.equals?.getTime() === record.returnUntil?.getTime()
      && record.returnUntil > where.returnUntil.gt;
    if (!matches) return { count: 0 };
    record = { ...record, ...data };
    return { count: 1 };
  } } };
  const claim = () => claimCheckInReturn(tx, { checkIn, now, data: { status: 'OPEN', returnUntil: null } });
  const results = await Promise.allSettled([claim(), claim()]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.find((result) => result.status === 'rejected').reason.status, 409);
  record = { ...checkIn, status: 'CLOSED', checkoutAt: now };
  await assert.rejects(claim(), { status: 409 });
  record = { ...checkIn, status: 'CLOSED' };
  await assert.rejects(
    claimCheckInReturn(tx, { checkIn, now: checkIn.returnUntil, data: { status: 'OPEN' } }),
    { status: 409 }
  );
});

test('cash audit includes closures after midnight once and ignores closures on another day or unit', () => {
  const start = new Date('2026-12-20T00:00:00-03:00');
  const end = new Date('2026-12-20T23:59:59.999-03:00');
  const query = cashAuditWhere('a', start, end);
  assert.deepEqual(query, {
    unitId: 'a',
    OR: [
      { status: 'CLOSED', closedAt: { gte: start, lte: end } },
      { status: 'OPEN', openedAt: { gte: start, lte: end } }
    ]
  });
  const rows = [
    { id: 1, unitId: 'a', status: 'CLOSED', openedAt: new Date(start - 1), closedAt: start },
    { id: 2, unitId: 'a', status: 'CLOSED', openedAt: start, closedAt: new Date(Number(end) + 1) },
    { id: 3, unitId: 'a', status: 'OPEN', openedAt: end, closedAt: null },
    { id: 4, unitId: 'b', status: 'CLOSED', openedAt: start, closedAt: end }
  ];
  const result = rows.filter((row) => row.unitId === query.unitId && query.OR.some((rule) =>
    row.status === rule.status && ['closedAt', 'openedAt'].some((key) =>
      rule[key] && row[key] >= rule[key].gte && row[key] <= rule[key].lte
    )
  ));
  assert.deepEqual(result.map(({ id }) => id), [1, 3]);
});
