import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesReader } from './solides.service.js';
import { createSolidesLinkService } from './solidesLink.service.js';

const admin = { id: 'manager', unitId: 'unit-1', role: 'ADMIN', effectiveRole: 'ADMIN' };
const member = { id: 'employee', unitId: 'unit-1', role: 'NONE', effectiveRole: 'NONE' };
const env = {
  SOLIDES_UNIT_ID: 'unit-1', SOLIDES_GESTAO_UNIT_NAME: 'Unidade A',
  SOLIDES_GESTAO_TOKEN: 'mock-only-token', SOLIDES_DP_TOKEN: 'mock-dp-token',
  SOLIDES_GESTAO_LINKS_ENABLED: 'true', JWT_SECRET: 'test-signing-key-only-never-in-production-32'
};
const payload = { userId: member.id, gestaoExternalId: '123', confirmed: true, reason: 'Identidade conferida pelo RH.' };

function fixture({ config = env, target = member, existing = false, verifyFailure = false, approverActive = true, duplicateAtCreate = false } = {}) {
  const calls = [];
  let stored = null;
  const db = {
    user: {
      findFirst: async ({ where }) => {
        calls.push(['local-user', where]);
        if (where.id === admin.id) return approverActive ? admin : null;
        if (where.id === target.id && where.unitId === target.unitId && !('isActive' in target && !target.isActive) &&
            target.role !== 'DEVELOPER') return target;
        return null;
      }
    },
    solidesGestaoLink: {
      findFirst: async ({ where }) => {
        calls.push(['find', where]);
        if (existing && where.OR) return { id: 'existing-link' };
        if (!stored || stored.unitId !== where.unitId || (where.id && stored.id !== where.id) ||
            (where.userId && stored.userId !== where.userId) ||
            (where.providerBinding && stored.providerBinding !== where.providerBinding)) return null;
        return stored;
      },
      findMany: async ({ where }) => {
        calls.push(['list', where]);
        return stored?.unitId === where.unitId ? [{ ...stored, user: { unitId: target.unitId, role: target.role, isActive: target.isActive ?? true } }] : [];
      },
      create: async ({ data, select }) => {
        calls.push(['create', data]);
        if (duplicateAtCreate) throw Object.assign(new Error('unique'), { code: 'P2002' });
        stored = { ...data, id: 'new-link' };
        return Object.fromEntries(Object.keys(select).map(key => [key, stored[key]]));
      },
      deleteMany: async ({ where }) => {
        calls.push(['revoke', where]);
        if (stored?.id !== where.id || stored.unitId !== where.unitId) return { count: 0 };
        stored = null;
        return { count: 1 };
      }
    },
    auditEvent: {
      create: async ({ data }) => { calls.push(['audit', data]); return {}; }
    },
    $transaction: async callback => { calls.push(['transaction']); return callback(db); }
  };
  const reader = {
    verifyGestaoCollaborator: async (actor, externalId) => {
      calls.push(['verify', actor.unitId, externalId]);
      if (verifyFailure) throw Object.assign(new Error('not in provider unit'), { code: 'EXTERNAL_MEMBER_NOT_FOUND' });
      return { verified: true };
    }
  };
  return { calls, db, reader, service: createSolidesLinkService({ prisma: db, reader, env: config }), stored: () => stored };
}

test('disabled flag does not consult pending migration or external provider', async () => {
  const { service, calls } = fixture({ config: { ...env, SOLIDES_GESTAO_LINKS_ENABLED: 'false' } });
  assert.equal((await service.list(admin)).enabled, false);
  assert.equal(await service.myLinked(member), false);
  await assert.rejects(() => service.approve(admin, payload), { code: 'SOLIDES_LINKS_DISABLED' });
  assert.deepEqual(calls, []);
});

test('only explicit ADMIN approval with valid body, same unit and eligible active target can link', async () => {
  for (const actor of [{ ...admin, role: 'DEVELOPER' }, { ...admin, role: 'SUPERVISOR' }, { ...admin, effectiveRole: 'SYSTEM' }]) {
    const { service, calls } = fixture();
    await assert.rejects(() => service.approve(actor, payload), { code: 'LINK_ACCESS_DENIED' });
    assert.deepEqual(calls, []);
  }
  for (const p of [{ ...payload, confirmed: false }, { ...payload, reason: '' }, { ...payload, unitId: 'other' },
    { ...payload, gestaoExternalId: '../x' }, { ...payload, dpEmployeeId: '1' }]) {
    const { service, calls } = fixture();
    await assert.rejects(() => service.approve(admin, p), { code: 'INVALID_LINK' });
    assert.deepEqual(calls, []);
  }
  for (const target of [{ ...member, unitId: 'other' }, { ...member, role: 'DEVELOPER' }, { ...member, isActive: false }]) {
    const { service, calls } = fixture({ target });
    await assert.rejects(() => service.approve(admin, payload), { code: 'LINK_NOT_FOUND' });
    assert.equal(calls.some(call => ['verify','create','audit'].includes(call[0])), false);
  }
});

test('approval verifies source before transaction, persists identifiers and atomic audit only', async () => {
  const { service, calls, stored } = fixture();
  const result = await service.approve(admin, payload);
  const names = calls.map(call => call[0]);
  assert.ok(names.indexOf('verify') < names.indexOf('transaction'));
  assert.deepEqual(names.slice(-2), ['create','audit']);
  assert.equal(result.providerBinding, undefined);
  assert.equal(result.approvedById, admin.id);
  assert.equal(stored().unitId, admin.unitId);
  assert.equal(stored().providerBinding.includes(env.SOLIDES_GESTAO_TOKEN), false);
  assert.equal(calls.at(-1)[1].action, 'SOLIDES_GESTAO_LINK_APPROVED');
  assert.equal(await service.myLinked(member), true);
  assert.equal(await service.myLinked({ ...member, id: 'stranger' }), false);
  assert.equal(await service.myLinked({ ...member, role: 'DEVELOPER' }), false);
  assert.equal(await service.myLinked({ ...member, unitId: 'other' }), false);
});

test('provider failure, existing mapping and transaction race prevent overwrite or silent approval', async () => {
  for (const options of [{ existing: true }, { verifyFailure: true }, { approverActive: false }, { duplicateAtCreate: true }]) {
    const { service, calls, stored } = fixture(options);
    await assert.rejects(() => service.approve(admin, payload));
    assert.equal(stored(), null);
    assert.equal(calls.some(call => call[0] === 'audit'), false);
  }
});

test('link list redacts binding and creator rights; secret rotation requires reapproval', async () => {
  const { service, db, reader } = fixture();
  await service.approve(admin, payload);
  const list = await service.list(admin);
  assert.equal(list.items[0].status, 'linked');
  assert.equal(list.items[0].providerBinding, undefined);
  assert.equal(list.enabled, true);
  const devList = await service.list({ ...admin, role: 'DEVELOPER', effectiveRole: 'DEVELOPER' });
  assert.equal(devList.enabled, false);
  assert.equal(devList.canRevoke, false);
  const rotated = createSolidesLinkService({ prisma: db, reader, env: { ...env, SOLIDES_GESTAO_TOKEN: 'rotated-token' } });
  assert.equal((await rotated.list(admin)).items[0].status, 'revalidation_required');
  assert.equal(await rotated.myLinked(member), false);
});

test('revocation is explicit, ADMIN-only, scoped and audited while preserving other records', async () => {
  const { service, calls } = fixture();
  await service.approve(admin, payload);
  await assert.rejects(() => service.revoke({ ...admin, role: 'DEVELOPER' }, 'new-link', { confirmed: true, reason: payload.reason }), { code: 'LINK_ACCESS_DENIED' });
  await assert.rejects(() => service.revoke(admin, 'new-link', { confirmed: false, reason: payload.reason }), { code: 'INVALID_LINK' });
  await assert.rejects(() => service.revoke(admin, 'other-link', { confirmed: true, reason: payload.reason }), { code: 'LINK_NOT_FOUND' });
  const result = await service.revoke(admin, 'new-link', { confirmed: true, reason: payload.reason });
  assert.deepEqual(result, { revoked: true });
  assert.equal(calls.at(-1)[1].action, 'SOLIDES_GESTAO_LINK_REVOKED');
  assert.equal(await service.myLinked(member), false);
});

test('official Gestão detail verification refuses wrong unit, ID, inactive or ambiguous status', async () => {
  const fixture = { id: 123, unity: { name: env.SOLIDES_GESTAO_UNIT_NAME }, dateDismissal: null, documents: { cpf: 'PRIVATE' } };
  for (const data of [{ ...fixture, id: 456 }, { ...fixture, unity: { name: 'Outra' } }, { ...fixture, active: false },
      { ...fixture, dateDismissal: '12/12/2026' }, { ...fixture, dateDismissal: undefined }]) {
    const reader = createSolidesReader({ env, fetchImpl: async () => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } }) });
    await assert.rejects(() => reader.verifyGestaoCollaborator(admin, '123'));
  }
  const reader = createSolidesReader({ env, fetchImpl: async url => {
    assert.equal(String(url), 'https://app.solides.com/pt-BR/api/v1/colaboradores/123');
    return new Response(JSON.stringify(fixture), { headers: { 'content-type': 'application/json' } });
  } });
  assert.deepEqual(await reader.verifyGestaoCollaborator(admin, '123'), { verified: true });
});
