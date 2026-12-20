import assert from 'node:assert/strict';
import test from 'node:test';
import { claimAvailableLocker } from './admissionClaims.service.js';
import { LOCKER_HOLD_MS, getActiveLockerHold, releaseLocker, reserveLocker } from './lockerHold.service.js';

const now = new Date('2026-12-20T20:20:00Z');
const a = { unitId: 'u1', actorId: 'a1', shiftId: 'shift-a', draftId: 'draft-a', lockerId: 'l8', now };
const b = { unitId: 'u1', actorId: 'b1', shiftId: 'shift-b', draftId: 'draft-b', lockerId: 'l8', now };
const shifts = [
  { id: 'shift-a', unitId: 'u1', openedById: 'a1', status: 'OPEN' },
  { id: 'shift-b', unitId: 'u1', openedById: 'b1', status: 'OPEN' }
];

function matches(value, where) {
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'OR') return expected.some((clause) => matches(value, clause));
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      if ('not' in expected) return value[key] !== expected.not;
      if ('lte' in expected) return value[key] !== null && value[key] <= expected.lte;
      if ('gt' in expected) return value[key] !== null && value[key] > expected.gt;
    }
    return value[key] === expected;
  });
}

function setup() {
  const available = (id, unitId) => ({
    id, unitId, status: 'AVAILABLE', number: id, holdActorId: null, holdDraftId: null, holdUntil: null
  });
  let lockers = [available('l8', 'u1'), available('l9', 'u1'), available('l10', 'u2')];
  const db = {
    locker: {
      async updateMany({ where, data }) {
        const found = lockers.filter((locker) => matches(locker, where));
        for (const locker of found) Object.assign(locker, data);
        return { count: found.length };
      }
    },
    shift: { async findFirst({ where }) { return shifts.find((shift) => matches(shift, where)); } },
    async transaction(fn) {
      const rollback = lockers.map((record) => ({ ...record }));
      try { return await fn(db); } catch (error) { lockers = rollback; throw error; }
    },
    get(id) { return lockers.find((locker) => locker.id === id); }
  };
  return db;
}

test('one selection wins; another operator cannot reserve or confirm that armário', async () => {
  const db = setup();
  const first = await db.transaction((tx) => reserveLocker(tx, a));
  assert.equal(first.expiresAt.getTime(), now.getTime() + LOCKER_HOLD_MS);
  assert.deepEqual(getActiveLockerHold(db.get('l8'), now), first.expiresAt);
  await assert.rejects(() => db.transaction((tx) => reserveLocker(tx, b)), { status: 409 });
  await assert.rejects(() => claimAvailableLocker(db, { unitId: 'u1', candidates: [db.get('l8')], now }), { status: 409 });
  await assert.rejects(() => claimAvailableLocker(db, { unitId: 'u1', actorId: 'b1', draftId: a.draftId, candidates: [db.get('l8')], now }), { status: 409 });
  await claimAvailableLocker(db, { unitId: 'u1', actorId: 'a1', draftId: a.draftId, candidates: [db.get('l8')], now });
  assert.equal(db.get('l8').status, 'IN_USE');
  assert.equal(db.get('l8').holdDraftId, null);
  await assert.rejects(() => db.transaction((tx) => reserveLocker(tx, b)), { status: 409 });
});

test('switching releases the old hold only when the new hold succeeds', async () => {
  const db = setup();
  await db.transaction((tx) => reserveLocker(tx, a));
  await db.transaction((tx) => reserveLocker(tx, { ...b, lockerId: 'l9' }));
  await assert.rejects(() => db.transaction((tx) => reserveLocker(tx, { ...a, lockerId: 'l9' })), { status: 409 });
  assert.equal(db.get('l8').holdDraftId, a.draftId);
  await releaseLocker(db, b);
  await db.transaction((tx) => reserveLocker(tx, { ...a, lockerId: 'l9' }));
  assert.equal(db.get('l8').holdUntil, null);
  assert.equal(db.get('l9').holdDraftId, a.draftId);
});

test('expiry allows reassignment and rejects old confirmation and foreign release', async () => {
  const db = setup();
  const first = await db.transaction((tx) => reserveLocker(tx, a));
  const wrongActor = await releaseLocker(db, { ...b, draftId: a.draftId });
  assert.equal(wrongActor.count, 0);
  const expired = first.expiresAt;
  assert.equal(getActiveLockerHold(db.get('l8'), expired), null);
  await assert.rejects(() => claimAvailableLocker(db, { unitId: 'u1', actorId: 'a1', draftId: a.draftId, candidates: [db.get('l8')], now: expired }), { status: 409 });
  await db.transaction((tx) => reserveLocker(tx, { ...b, now: expired }));
  await releaseLocker(db, a);
  assert.equal(db.get('l8').holdActorId, 'b1');
});

test('another unit or an operator without a matching open shift cannot reserve', async () => {
  const db = setup();
  await assert.rejects(() => db.transaction((tx) => reserveLocker(tx, { ...a, lockerId: 'l10' })), { status: 409 });
  await assert.rejects(() => db.transaction((tx) => reserveLocker(tx, { ...b, shiftId: a.shiftId })), { status: 409 });
  assert.equal(db.get('l10').holdUntil, null);
  assert.equal(db.get('l8').holdUntil, null);
});
