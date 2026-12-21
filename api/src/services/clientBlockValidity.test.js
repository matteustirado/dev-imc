import test from 'node:test';
import assert from 'node:assert/strict';
import { activeBlockWhere, blockExpiration, hasActiveBlock, noActiveBlockWhere, parseBlockDuration } from './clientBlockValidity.service.js';

const reviewed = new Date('2026-12-21T07:00:00.000Z');

test('the approval timestamp starts the 15- or 30-day term', () => {
  assert.equal(blockExpiration(15, reviewed).toISOString(), '2027-01-05T07:00:00.000Z');
  assert.equal(blockExpiration(30, reviewed).toISOString(), '2027-01-20T07:00:00.000Z');
  assert.equal(blockExpiration(null, reviewed), null);
  assert.equal(parseBlockDuration(undefined), null);
  for (const value of [0, -1, 31, '15', false]) assert.throws(() => parseBlockDuration(value), { status: 400 });
});

test('blocks expire exactly at the deadline and manual indefinite blocks stay active', () => {
  const blockExpiresAt = blockExpiration(15, reviewed);
  assert.equal(hasActiveBlock({ isBlocked: true, blockExpiresAt }, new Date(+blockExpiresAt - 1)), true);
  assert.equal(hasActiveBlock({ isBlocked: true, blockExpiresAt }, blockExpiresAt), false);
  assert.equal(hasActiveBlock({ isBlocked: true, blockExpiresAt: null }, blockExpiresAt), true);
  assert.equal(hasActiveBlock({ isBlocked: false, blockExpiresAt }, reviewed), false);
  assert.equal(hasActiveBlock(null, reviewed), false);
  assert.deepEqual(activeBlockWhere(reviewed), { isBlocked: true, OR: [{ blockExpiresAt: null }, { blockExpiresAt: { gt: reviewed } }] });
  assert.deepEqual(noActiveBlockWhere(reviewed), { OR: [{ isBlocked: false }, { blockExpiresAt: { lte: reviewed } }] });
});
