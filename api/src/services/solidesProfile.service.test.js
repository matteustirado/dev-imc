import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesReader } from './solides.service.js';
import { createSolidesProfileService } from './solidesProfile.service.js';
import { getSolidesGestaoBinding } from './solidesLink.service.js';

const actor = { id: 'manager', unitId: 'unit-1', role: 'ADMIN', effectiveRole: 'ADMIN' };
const env = {
  SOLIDES_UNIT_ID: 'unit-1', SOLIDES_GESTAO_UNIT_NAME: 'Unidade A',
  SOLIDES_GESTAO_TOKEN: 'test-token-only', JWT_SECRET: 'mock-secret-long-enough-for-signing-32',
  SOLIDES_GESTAO_LINKS_ENABLED: 'true',
  SOLIDES_GESTAO_PROFILE_WRITE_ENABLED: 'true',
  SOLIDES_GESTAO_PROFILE_WRITE_CONTRACT_CONFIRMED: 'true'
};
const oldRecord = {
  id: 123, name: 'Pessoa Teste', email: 'placeholder@example.invalid', active: true, dateDismissal: null,
  unity: { name: 'Unidade A' }, departament: { id: 7, name: 'Setor Teste' },
  position: { id: 8, name: 'Cargo Teste' }, documents: { idNumber: '00000000000', secret: 'never-output' },
  salary: 'sensitive-field'
};
const response = (data, etag = '"v1"') => new Response(JSON.stringify(data), {
  headers: { 'content-type': 'application/json', ...(etag ? { etag } : {}) }
});

function setup(options = {}) {
  const config = options.config || env;
  const calls = [];
  const audit = [];
  let record = structuredClone(options.record ?? oldRecord);
  let etag = Object.hasOwn(options, 'etag') ? options.etag : '"v1"';
  const fetchImpl = async (url, request) => {
    calls.push({ url: String(url), ...request });
    if (String(url).endsWith('/cargos')) return response([{ id: 20, name: 'Novo Cargo' }]);
    if (String(url).endsWith('/departamentos')) return response([{ id: 21, name: 'Novo Setor' }]);
    if (request.method === 'PUT') {
      if (options.conflict) return new Response('', { status: 412 });
      if (options.reject) return new Response('', { status: 422 });
      const payload = JSON.parse(request.body);
      if (!options.noApply) {
        record.name = payload.name;
        if (payload.positionId) record.position = { id: payload.positionId, name: 'Novo Cargo' };
        if (payload.departamentId) record.departament = { id: payload.departamentId, name: 'Novo Setor' };
        if (options.sideEffect) record.salary = 'changed';
        etag = '"v2"';
      }
      if (options.timeout) throw new Error('mock failure after PUT');
      return new Response('', { status: 201 });
    }
    if (options.readbackFail && calls.some(call => call.method === 'PUT')) return new Response('', { status: 503 });
    return response(record, etag);
  };
  const reader = createSolidesReader({ env: config, fetchImpl });
  const prisma = {
    solidesGestaoLink: {
      findFirst: async ({ where }) => where.id === 'link' && where.unitId === actor.unitId && !options.missing
        ? { id: 'link', userId: 'employee', gestaoExternalId: '123', providerBinding: getSolidesGestaoBinding(actor, config) } : null
    },
    user: { findFirst: async () => options.notAdmin ? null : { id: actor.id } },
    auditEvent: { create: async ({ data }) => { audit.push(data); return {}; } }
  };
  const service = createSolidesProfileService({ prisma, reader, env: config });
  return { calls, audit, service, reader, mutate: next => { record = next; etag = '"v2"'; } };
}

const approval = (version, changes = { name: 'Nome Novo', positionId: '20', departmentId: '21' }) =>
  ({ version, changes, confirmed: true, reason: 'Alteração conferida pelo RH.' });

test('review exposes only linked profile metadata and opaque version, blocked until flags and ETag', async () => {
  for (const options of [{ config: { ...env, SOLIDES_GESTAO_PROFILE_WRITE_CONTRACT_CONFIRMED: 'false' } }, { etag: null }, { etag: 'W/"weak"' }]) {
    const { service, calls } = setup(options);
    const review = await service.get(actor, 'link');
    assert.equal(review.writeAvailable, false);
    assert.equal(JSON.stringify(review).includes('never-output'), false);
    assert.equal(JSON.stringify(review).includes('placeholder@'), false);
    await assert.rejects(() => service.approve(actor, 'link', approval(review.version)), { code: 'PROFILE_WRITE_DISABLED' });
    assert.equal(calls.some(call => call.method === 'PUT'), false);
  }
});

test('only ADMIN and explicit whitelist approval for active persisted link', async () => {
  const { service, calls } = setup();
  await assert.rejects(() => service.get({ ...actor, role: 'DEVELOPER' }, 'link'), { status: 403 });
  assert.equal(calls.length, 0);
  const review = await service.get(actor, 'link');
  for (const bad of [{ ...approval(review.version), confirmed: false }, approval(review.version, { role: 'DEVELOPER' }),
    approval(review.version, { password: 'SECRET' }), approval(review.version, { cpf: '123' }),
    approval(review.version, { email: 'x@example.invalid' }), approval(review.version, { unitId: 'other' }),
    approval(review.version, { positionId: '9007199254740999' }), { ...approval(review.version), reason: '' }]) {
    await assert.rejects(() => service.approve(actor, 'link', bad), { status: 400 });
  }
  assert.equal(calls.some(call => call.method === 'PUT'), false);
  const noLink = setup({ missing: true });
  await assert.rejects(() => noLink.service.get(actor, 'link'), { status: 404 });
  assert.equal(noLink.calls.length, 0);
});

test('profile changes require exact current version and valid official catalog values', async () => {
  const { service, calls, mutate } = setup();
  const review = await service.get(actor, 'link');
  mutate({ ...oldRecord, name: 'Nome Atualizado' });
  await assert.rejects(() => service.approve(actor, 'link', approval(review.version)), { code: 'PROFILE_CONFLICT' });
  assert.equal(calls.some(call => call.method === 'PUT'), false);
  const next = await service.get(actor, 'link');
  await assert.rejects(() => service.approve(actor, 'link', approval(next.version, { positionId: '999' })), { code: 'CATALOG_MEMBER_NOT_FOUND' });
  assert.equal(calls.some(call => call.method === 'PUT'), false);
});

test('approved changes use exact official URL and strong If-Match, preserve required fields server-side, and verify readback', async () => {
  const { service, calls, audit } = setup();
  const review = await service.get(actor, 'link');
  assert.equal(review.writeAvailable, true);
  const result = await service.approve(actor, 'link', approval(review.version));
  assert.equal(result.status, 'applied');
  assert.equal(result.profile.name, 'Nome Novo');
  const writes = calls.filter(call => call.method === 'PUT');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].url, 'https://app.solides.com/pt-BR/api/v1/colaboradores/123');
  assert.equal(writes[0].headers['If-Match'], '"v1"');
  assert.equal(writes[0].redirect, 'error');
  assert.deepEqual(JSON.parse(writes[0].body), {
    name: 'Nome Novo', email: 'placeholder@example.invalid', cpf: '00000000000', positionId: 20, departamentId: 21
  });
  assert.deepEqual(audit.map(event => event.action), ['SOLIDES_GESTAO_PROFILE_WRITE_ATTEMPT','SOLIDES_GESTAO_PROFILE_WRITE_VERIFIED']);
  assert.equal(JSON.stringify(audit).includes('00000000000'), false);
  assert.equal(JSON.stringify(result).includes('placeholder@'), false);
  await assert.rejects(() => service.approve(actor, 'link', approval(review.version)), { code: 'PROFILE_CONFLICT' });
  assert.equal(calls.filter(call => call.method === 'PUT').length, 1);
});

test('provider conflict is not retried; uncertain result or protected side effect requires review, not silent success', async () => {
  for (const options of [{ conflict: true }, { noApply: true, timeout: true }, { sideEffect: true }, { readbackFail: true }]) {
    const { service, calls } = setup(options);
    const review = await service.get(actor, 'link');
    if (options.conflict) await assert.rejects(() => service.approve(actor, 'link', approval(review.version)), { code: 'PROFILE_CONFLICT' });
    else assert.equal((await service.approve(actor, 'link', approval(review.version))).status, 'verification_required');
    assert.equal(calls.filter(call => call.method === 'PUT').length, 1);
  }
  const uncertain = setup({ timeout: true });
  const review = await uncertain.service.get(actor, 'link');
  assert.equal((await uncertain.service.approve(actor, 'link', approval(review.version))).status, 'applied');
  assert.equal(uncertain.calls.filter(call => call.method === 'PUT').length, 1);
});

test('provider snapshot strictness rejects incomplete source and projects only directory fields', async () => {
  for (const row of [{ ...oldRecord, unity: { name: 7 } }, { ...oldRecord, id: 'not-an-id' },
    { ...oldRecord, active: undefined }, { ...oldRecord, dateDismissal: '12/12/2026' }]) {
    const reader = createSolidesReader({ env, fetchImpl: async () => response([row]) });
    await assert.rejects(() => reader.snapshotPage(actor, {}), { code: 'INVALID_PROVIDER_RESPONSE' });
  }
  const reader = createSolidesReader({ env, fetchImpl: async () => response([oldRecord, { ...oldRecord, id: 124, unity: { name: 'Outra' } }]) });
  const result = await reader.snapshotPage(actor, { pageSize: '2' });
  assert.equal(result.rawLength, 2);
  assert.equal(result.hasMore, true);
  assert.equal(result.items.length, 1);
  assert.equal(JSON.stringify(result).includes('sensitive-field'), false);
});

test('direct transport rejects write if flags or validator missing and rejects unapproved fields', async () => {
  const unsafe = setup({ config: { ...env, SOLIDES_GESTAO_PROFILE_WRITE_ENABLED: 'false' } });
  await assert.rejects(() => unsafe.reader.updateGestaoProfile(actor, '123', '"v1"', {}), { code: 'PROFILE_WRITE_DISABLED' });
  const { reader, calls } = setup();
  await assert.rejects(() => reader.updateGestaoProfile(actor, '123', 'W/"weak"', {}));
  await assert.rejects(() => reader.updateGestaoProfile(actor, '123', '"v1"', { name: 'A', email: 'x@example.invalid', cpf:'00000000000', salary: 1000 }), { code: 'INVALID_PROFILE_WRITE' });
  assert.equal(calls.length, 0);
});
