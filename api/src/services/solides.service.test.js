import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidesReader, getSolidesStatus, getMySolidesStatus, parseSolidesPagination } from './solides.service.js';

const actor = { id: 'user-1', role: 'ADMIN', unitId: 'unit-1' };
const env = {
  SOLIDES_UNIT_ID: 'unit-1',
  SOLIDES_GESTAO_UNIT_NAME: 'Unidade São Paulo',
  SOLIDES_GESTAO_TOKEN: 'test-gestao-token',
  SOLIDES_DP_TOKEN: 'test-dp-token', SOLIDES_DP_COMPANY_CNPJ: '12345678000195', SOLIDES_DP_READ_ENABLED: 'true'
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const collaborator = {
  id: 123, name: 'Pessoa Demo', active: true, registration: '0001', idNumber: 'DO_NOT_EXPOSE',
  email: 'DO_NOT_EXPOSE', pin: 'DO_NOT_EXPOSE', position: { id: 1, name: 'Recepção', minimumWage: 2000 },
  departament: { name: 'Atendimento' }, senior: { name: 'Gerente Demo' }, unity: { name: 'Unidade São Paulo' }
};
const stub = response => {
  const calls = [];
  const reader = createSolidesReader({ env, fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options });
    return response();
  } });
  return { reader, calls };
};

test('configuration is unit-bound, never exposes tokens and cannot mark live point', () => {
  const status = getSolidesStatus(actor, env);
  assert.deepEqual(status, {
    gestao: { status: 'configured', configured: true, linksEnabled: false, writeAvailable: false },
    dp: { status: 'configured', configured: true, readEnabled: true }, readOnly: true, livePunchSupported: false
  });
  assert.deepEqual(getMySolidesStatus(actor, env), { status: 'link_required', livePunchSupported: false });
  assert.equal(getMySolidesStatus({ ...actor, unitId: 'other' }, env).status, 'unconfigured');
  assert.equal(getSolidesStatus({ ...actor, unitId: 'other' }, env).gestao.configured, false);
  assert.equal(getSolidesStatus(actor, { ...env, SOLIDES_GESTAO_UNIT_NAME: '' }).gestao.configured, false);
  assert.equal(getSolidesStatus(actor, { ...env, SOLIDES_DP_TOKEN: 'bad\nheader' }).dp.configured, false);
  assert.equal(JSON.stringify(status).includes('test-gestao-token'), false);
  assert.equal(getSolidesStatus(actor, { ...env, SOLIDES_DP_COMPANY_CNPJ: '' }).dp.readEnabled, false);
});

test('Gestão collaborator read uses documented pagination and exact mapped unit; allowlist redacts private fields', async () => {
  const { reader, calls } = stub(() => json([collaborator, {
    ...collaborator, id: 124, unity: { name: 'Outra unidade' }
  }]));
  const result = await reader.collaborators(actor, { page: '2', pageSize: '2' });
  assert.deepEqual(result, {
    items: [{ externalId: '123', name: 'Pessoa Demo', active: true, registration: '0001',
      department: 'Atendimento', departmentId: null, position: 'Recepção', positionId: '1', unit: 'Unidade São Paulo', manager: 'Gerente Demo' }],
    page: 2, pageSize: 2, hasMore: true
  });
  assert.equal(calls[0].url, 'https://app.solides.com/pt-BR/api/v1/colaboradores?page=2&page_size=2&status=todos');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.redirect, 'error');
  assert.equal(calls[0].options.headers.Authorization, 'Token token=test-gestao-token');
  assert.equal(JSON.stringify(result).includes('DO_NOT_EXPOSE'), false);
});

test('unconfigured or cross-unit credentials never trigger provider calls', async () => {
  const { reader, calls } = stub(() => json([collaborator]));
  await assert.rejects(() => reader.collaborators({ ...actor, unitId: 'other' }, {}), { code: 'SOLIDES_UNCONFIGURED' });
  await assert.rejects(() => reader.dpCatalog({ ...actor, unitId: null }, 'workplaces', {}), { code: 'SOLIDES_UNCONFIGURED' });
  const empty = createSolidesReader({ env: {}, fetchImpl: () => assert.fail('unexpected request') });
  await assert.rejects(() => empty.connection(actor, 'dp'), { code: 'SOLIDES_UNCONFIGURED' });
  assert.equal(calls.length, 0);
});

test('strict pagination and path allowlist reject arbitrary filters, URLs and unexpected catalog', async () => {
  const { reader, calls } = stub(() => json([]));
  for (const query of [{ page: '-1' }, { page: ['1'] }, { pageSize: '101' }, { page: '1.0' },
    { pageSize: '1e3' }, { employeeId: '123' }, { page: '10001' }, { status: 'todos' }]) {
    assert.throws(() => parseSolidesPagination(query), { status: 400 });
  }
  await assert.rejects(() => reader.dpCatalog(actor, 'https://evil.invalid', {}), { status: 404 });
  await assert.rejects(() => reader.dpCatalog(actor, '__proto__', {}), { status: 404 });
  assert.equal(calls.length, 0);
});

test('DP read catalogs use documented endpoints, Basic auth and zero-based provider page', async () => {
  const calls = [];
  const reader = createSolidesReader({env, fetchImpl: async (url, options) => {
    calls.push({url:String(url), options});
    if(url.pathname === '/companies/cnpj') return json([{id:10,cnpj:'12345678000195'}]);
    if(url.pathname === '/work-schedule') return json({
      content: [{ id: 7, name: 'Escala Demo', standard: true, pin: 'DO_NOT_EXPOSE', company:{id:10} }], last: false
    });
    return json({content:[{id:7,description:'Férias',allowance:true,fullDay:true,countAsMissing:false,company:{id:10}}],last:true});
  }});
  const result = await reader.dpCatalog(actor, 'work-schedules', {page:'2',pageSize:'25'});
  assert.deepEqual(result,{items:[{externalId:'7',name:'Escala Demo',standard:true}],page:2,pageSize:25,hasMore:true});
  assert.equal(calls[1].url,'https://employer.tangerino.com.br/work-schedule?page=1&size=25');
  assert.equal(calls[1].options.headers.Authorization,'Basic test-dp-token');
  assert.equal(calls[1].options.redirect,'error');
  assert.deepEqual((await reader.dpCatalog(actor,'adjustment-reasons',{})).items[0],{
    externalId:'7',name:'Férias',allowance:true,fullDay:true,countAsMissing:false
  });
});
test('connections report success only after actual upstream validated read', async () => {
  const {reader: gestao} = stub(() => json([]));
  assert.equal((await gestao.connection(actor, 'gestao')).status, 'connected');
  const {reader: dp, calls} = stub(() => new Response('Hello, company', { headers: { 'content-type': 'text/plain' } }));
  const result = await dp.connection(actor, 'dp');
  assert.equal(result.status, 'connected');
  assert.equal(result.company, undefined);
  assert.equal(calls[0].url, 'https://employer.tangerino.com.br/test');
  const {reader: loginPage} = stub(() => new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } }));
  await assert.rejects(() => loginPage.connection(actor, 'dp'), { code: 'INVALID_PROVIDER_RESPONSE' });
  const {reader: dpError} = stub(() => json({ error: 'not authorized' }));
  await assert.rejects(() => dpError.connection(actor, 'dp'), { code: 'INVALID_PROVIDER_RESPONSE' });
  const {reader: wrongShape} = stub(() => json({ message: 'ok' }));
  await assert.rejects(() => wrongShape.connection(actor, 'gestao'), { code: 'INVALID_PROVIDER_RESPONSE' });
});

test('provider errors are sanitized and do not expose tokens or private upstream payloads', async () => {
  for (const [code, expected] of [[403, 'PROVIDER_AUTH_FAILED'], [429, 'PROVIDER_RATE_LIMITED'], [500, 'PROVIDER_UNAVAILABLE']]) {
    const { reader } = stub(() => json({ internal: 'DO_NOT_EXPOSE' }, code));
    await assert.rejects(() => reader.collaborators(actor, {}), error => {
      assert.equal(error.code, expected);
      assert.equal(error.message.includes('DO_NOT_EXPOSE'), false);
      return true;
    });
  }
  const reader = createSolidesReader({ env, fetchImpl: async () => { throw new Error('token=DO_NOT_EXPOSE'); } });
  await assert.rejects(() => reader.connection(actor, 'dp'), error => {
    assert.equal(error.code, 'PROVIDER_UNAVAILABLE');
    assert.equal(error.message.includes('DO_NOT_EXPOSE'), false);
    return true;
  });
});

test('unexpected oversized and malformed responses fail closed', async () => {
  const { reader } = stub(() => new Response('x', { headers: { 'content-type': 'application/json', 'content-length': String(4 * 1024 * 1024 + 1) } }));
  await assert.rejects(() => reader.collaborators(actor, {}), { code: 'INVALID_PROVIDER_RESPONSE' });
  const { reader: badJSON } = stub(() => new Response('not-json', { headers: { 'content-type': 'application/json' } }));
  await assert.rejects(() => badJSON.collaborators(actor, {}), { code: 'INVALID_PROVIDER_RESPONSE' });
  const { reader: oversizedPage } = stub(() => json([collaborator, collaborator]));
  await assert.rejects(() => oversizedPage.collaborators(actor, { pageSize: '1' }), { code: 'INVALID_PROVIDER_RESPONSE' });
});

test('timed out requests return safe, explicit timeout', async () => {
  const reader = createSolidesReader({ env, timeoutMs: 2, fetchImpl: async (_, { signal }) => {
    await new Promise(resolve => setTimeout(resolve, 10));
    signal.throwIfAborted();
    return json([]);
  } });
  await assert.rejects(() => reader.collaborators(actor, {}), { status: 504, code: 'PROVIDER_TIMEOUT' });
});

test('snapshot excludes unassigned and different-unit collaborators without granting access', async () => {
  const { reader } = stub(() => json([collaborator, { ...collaborator, id: 124, unity: null },
    { ...collaborator, id: 125, unity: {} }, { ...collaborator, id: 126, unity: { name: '  ' } },
    { ...collaborator, id: 127, unity: { name: 'Outra unidade' } }]));
  const result = await reader.snapshotPage(actor, {page:'1',pageSize:'10'});
  assert.equal(result.rawLength, 5);
  assert.equal(result.hasMore, false);
  assert.deepEqual(result.items.map(r => r.externalId), ['123']);
});

test('snapshot still rejects malformed unit data and duplicate IDs among excluded rows', async () => {
  const malformed = stub(() => json([{ ...collaborator, unity: {name: 3} }]));
  await assert.rejects(() => malformed.reader.snapshotPage(actor, {}), {code:'INVALID_PROVIDER_RESPONSE'});
  const duplicate = stub(() => json([{ ...collaborator, unity: null }, collaborator]));
  await assert.rejects(() => duplicate.reader.snapshotPage(actor, {}), {code:'INVALID_PROVIDER_RESPONSE'});
});
test('own profiler matches active official identity and returns only profile code/date',async()=>{
 const calls=[];
 const reader=createSolidesReader({env,fetchImpl:async(url)=>{
  calls.push(url.pathname);
  return url.pathname.includes('/colaboradores/')?json(collaborator):json({id:123,perfil:'EC',testDate:'01/12/2026',salary:'private',email:'private'});
 }});
 const r=await reader.myProfiler(actor,'123');
 assert.equal(r.profile,'EC');assert.equal(r.date,'01/12/2026');assert.doesNotMatch(JSON.stringify(r),/private|DO_NOT_EXPOSE/);
 assert.equal(calls.length,2);await assert.rejects(()=>reader.myProfiler({...actor,role:'DEVELOPER'},'123'),{status:403});
});