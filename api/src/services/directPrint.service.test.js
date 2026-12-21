import assert from 'node:assert/strict';
import test from 'node:test';
import { choosePrinter, claimOne, printState, CLAIM_MS } from './directPrint.service.js';

const now = new Date('2026-01-01T12:00:00Z');
const p = (id, browserId, overrides = {}) => ({
  id, browserId, ready: true, enabled: true, lastSeenAt: now, ...overrides
});
const main = p('main', 'other');
const local = p('local', 'this');

test('roteia para a impressora local antes da principal', () => {
  assert.deepEqual(choosePrinter([main, local], 'this', 'main', now), { mode: 'local', printer: local });
});
test('celular sem pareamento usa apenas a principal', () => {
  assert.deepEqual(choosePrinter([local, main], null, 'main', now), { mode: 'main', printer: main });
  assert.equal(choosePrinter([local], null, 'main', now).mode, 'offline');
});
test('ignora impressora desligada, com sessão vencida ou invalidada', () => {
  for (const disconnected of [{ready:false}, {enabled:false}, {lastSeenAt:new Date(0)}]) {
    assert.equal(choosePrinter([p('local', 'this', disconnected), main], 'this', 'main', now).printer, main);
  }
});
test('não considera recebido um pedido expirado ou sem retorno do Windows', () => {
  assert.equal(printState({ status:'QUEUED', expiresAt:now }, now), 'EXPIRED');
  assert.equal(printState({ status:'CLAIMED', claimedAt:new Date(+now - CLAIM_MS) }, now), 'UNKNOWN');
  assert.equal(printState({ status:'SPOOLED' }, now), 'SPOOLED');
});
test('dois polls concorrentes não recebem o mesmo comprovante', async () => {
  const row = { id:'job', stationId:'main', status:'QUEUED', payload:Buffer.from('test') };
  const db = { directPrintJob: {
    async findFirst() { return row.status === 'QUEUED' ? { ...row } : null; },
    async updateMany({ where, data }) {
      assert.equal(where.stationId, 'main');
      if (row.status !== 'QUEUED') return {count:0};
      Object.assign(row, data);
      return {count:1};
    }
  } };
  const replies = await Promise.all([claimOne(db, 'main', now), claimOne(db, 'main', now)]);
  assert.equal(replies.filter(Boolean).length, 1);
  assert.equal(row.payload, null);
});
