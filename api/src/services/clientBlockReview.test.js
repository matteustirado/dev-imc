import assert from 'node:assert/strict';
import test from 'node:test';
import { canSubmitClientBlock, clientBlockManagersWhere, canReviewClientBlock, canRequestClientBlockFeedback, parseClientBlockReport, reviewClientBlockTx } from './clientBlockReview.service.js';

const actor = { id: 'manager', unitId: 'unit', role: 'ADMIN' };
const incident = { id: 'incident', unitId: 'unit', userId: 'employee', subjectClientAccountId: 'client',
  checkInId: 'checkin', playerId: 'visitor', reviewStatus: 'PENDING' };
const notification = { id: 'notice', metadata: { approvalStatus: 'PENDING' }, recipients: [{ userId: 'manager' }] };
const now = new Date('2026-12-21T03:05:00.000Z');
const input = { actor, incident, notification, note: '', now };
function db(claimed = 1) {
  const calls = [];
  const capture = (name, value = { count: 1 }) => async (args) => { calls.push({ name, ...args }); return value; };
  const tx = {
    incident: { updateMany: capture('claim', { count: claimed }) },
    clientAccount: { updateMany: capture('account') },
    player: { updateMany: capture('player') },
    checkIn: { findFirst: capture('visit', { id: 'checkin', status: 'OPEN', shiftId: 'shift', playerId: 'visitor' }), updateMany: capture('consumption') },
    checkInEvent: { create: capture('visit-event') },
    notification: { update: capture('notice', { id: 'notice' }), create: capture('result', { id: 'result' }) },
    notificationRecipient: { updateMany: capture('read') },
    auditEvent: { create: capture('audit') }
  };
  return { tx, calls };
}

test('occurrence needs timestamp, type, place, reason and objective report', () => {
  const reported = { occurredAt: '2026-12-21T03:00:00.000Z', incidentKind: 'SAFETY', location: 'Recepção',
    reason: 'Ocorrência de segurança', report: 'Relato objetivo de um teste fictício.' };
  assert.equal(parseClientBlockReport(reported, now).blockReason, reported.reason);
  assert.throws(() => parseClientBlockReport({ ...reported, reason: ' ' }, now), { status: 400 });
  assert.throws(() => parseClientBlockReport({ ...reported, occurredAt: '2027-12-20' }, now), { status: 400 });
});

test('only a named manager from the same unit can review, never the requester', () => {
  assert.equal(canReviewClientBlock(actor, incident, ['manager']), true);
  for (const denied of [{ ...actor, id: 'employee' }, { ...actor, id: 'other' },
    { ...actor, unitId: 'other' }, { ...actor, role: 'DEVELOPER' }, { ...actor, role: 'SUPERVISOR' }]) {
    assert.equal(canReviewClientBlock(denied, incident, ['manager', 'employee']), false);
  }
});

test('supervision, management and DEV can request; active managers receive the request even offline', () => {
  const requester = { id: 'employee', role: 'SUPERVISOR', unitId: 'unit' };
  for (const role of ['SUPERVISOR', 'ADMIN', 'DEVELOPER']) {
    assert.equal(canSubmitClientBlock({ ...requester, role, effectiveRole: role }), true);
  }
  for (const role of ['RECEPTION', 'MARKETING', 'CONSUMPTION']) {
    assert.equal(canSubmitClientBlock({ ...requester, role, effectiveRole: 'SUPERVISOR' }), false);
  }
  assert.equal(canSubmitClientBlock({ ...requester, role: 'DEVELOPER', effectiveRole: 'SYSTEM' }), false);
  assert.equal(canSubmitClientBlock({ ...requester, unitId: null }), false);
  assert.deepEqual(clientBlockManagersWhere(requester), {
    unitId: 'unit', isActive: true, role: 'ADMIN', id: { not: 'employee' }
  });
});

test('approval claims once, blocks only the linked account and sends a private decision', async () => {
  const { tx, calls } = db();
  await reviewClientBlockTx(tx, { ...input, decision: 'APPROVED' });
  assert.deepEqual(calls.map(({ name }) => name), ['claim', 'account', 'notice', 'read', 'audit', 'result']);
  assert.deepEqual(calls[1].where, { id: 'client', unitId: 'unit', OR: [{ isBlocked: false }, { blockExpiresAt: { lte: now } }] });
  assert.deepEqual(calls.at(-1).data.recipients, { create: { userId: 'employee' } });
  assert.equal(calls.at(-1).data.body.includes('client'), false);
});

test('rejection does not alter the customer and feedback is limited to the employee after decision', async () => {
  const { tx, calls } = db();
  await reviewClientBlockTx(tx, { ...input, decision: 'REJECTED' });
  assert.equal(calls.some(({ name }) => ['account', 'visit', 'player', 'consumption'].includes(name)), false);
  const employee = { id: 'employee', unitId: 'unit' };
  assert.equal(canRequestClientBlockFeedback(employee, incident), false);
  assert.equal(canRequestClientBlockFeedback(employee, { ...incident, reviewStatus: 'REJECTED' }), true);
  assert.equal(canRequestClientBlockFeedback(actor, { ...incident, reviewStatus: 'APPROVED' }), false);
});

test('anonymous visit affects only identified visitor and comanda, and a second decision loses', async () => {
  const { tx, calls } = db();
  await reviewClientBlockTx(tx, { ...input, incident: { ...incident, subjectClientAccountId: null, blockDurationDays: 15 }, decision: 'APPROVED' });
  assert.equal(calls.some(({ name }) => name === 'consumption'), false);
  assert.equal(calls.find(({ name }) => name === 'visit-event').data.checkInId, 'checkin');
  assert.equal(calls.find(({ name }) => name === 'player').data.blockExpiresAt.toISOString(), '2027-01-05T03:05:00.000Z');
  assert.equal(calls.find(({ name }) => name === 'claim').data.blockExpiresAt.toISOString(), '2027-01-05T03:05:00.000Z');
  assert.equal(calls.find(({ name }) => name === 'visit').where.clientAccountId, null);
  const duplicate = db(0);
  await assert.rejects(() => reviewClientBlockTx(duplicate.tx, { ...input, decision: 'APPROVED' }), { status: 409 });
  assert.deepEqual(duplicate.calls.map(({ name }) => name), ['claim']);
});
