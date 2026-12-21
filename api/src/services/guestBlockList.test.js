import test from 'node:test';
import assert from 'node:assert/strict';
import { guestBlockWhere, guestBlockView } from './guestBlockList.service.js';

test('lista somente bloqueios aprovados e ativos de avulsos da unidade', () => {
  const now = new Date('2026-12-21T07:00:00Z');
  const scope = guestBlockWhere('unit-a', '  Matheus   Silva', now);
  assert.equal(scope.unitId, 'unit-a');
  assert.equal(scope.reviewStatus, 'APPROVED');
  assert.equal(scope.isBlock, true);
  assert.equal(scope.subjectClientAccountId, null);
  assert.deepEqual(scope.player, { isBlocked: true, OR: [{ blockExpiresAt: null }, { blockExpiresAt: { gt: now } }] });
  assert.deepEqual(scope.OR, [{ blockExpiresAt: null }, { blockExpiresAt: { gt: now } }]);
  assert.deepEqual(scope.AND[0].OR, [{ subjectName: { startsWith: 'Matheus' } }, { subjectName: { contains: ' Matheus' } }]);
  assert.equal(scope.AND.length, 2);
  assert.equal(guestBlockWhere('unit-a', '___'), null);
  assert.equal(guestBlockWhere('unit-a', 'Ma', now), null);
  assert.equal(guestBlockWhere('unit-a', 'M', now, 2), null);
  assert.deepEqual(guestBlockWhere('unit-a', 'Ma', now, 2).AND[0].OR[0], { subjectName: { startsWith: 'Ma' } });
  assert.equal(guestBlockWhere(null, 'Matheus'), null);
});

test('recepção recebe dados de conferência, sem relato, foto ou motivo interno', () => {
  const incident = { id: 'sample', subjectName: 'Matheus Exemplo', reviewedAt: '2026-12-20',
    occurredAt: '2026-12-19', blockReason: 'Motivo interno', report: 'Relato', attachment: 'Foto',
    checkIn: { comandaCode: 'TST001' } };
  assert.deepEqual(guestBlockView(incident), {
    id: 'sample', name: 'Matheus Exemplo', blockedAt: '2026-12-20', occurredAt: '2026-12-19', comandaCode: 'TST001', blockExpiresAt: null
  });
  assert.equal(guestBlockView(incident, true).reason, 'Motivo interno');
});
