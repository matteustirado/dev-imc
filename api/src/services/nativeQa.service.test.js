import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindNativeHandler, ensureNativeQa, findNativeQa, nativeQaIds } from './nativeQa.service.js';

const owner = { id: 'dev1', unitId: 'official', role: 'DEVELOPER' };

test('apenas DEV recebe escopo; o ambiente não coincide com unidade ou usuário oficial', () => {
  const own = nativeQaIds(owner);
  assert.ok(own.unitId.startsWith('qa-dev-'));
  assert.notEqual(own.unitId, owner.unitId);
  assert.notEqual(own.userId, owner.id);
  assert.notDeepEqual(own, nativeQaIds({ ...owner, id: 'dev2' }));
  assert.notDeepEqual(own, nativeQaIds({ ...owner, unitId: 'other' }));
  assert.equal(nativeQaIds({ ...owner, role: 'ADMIN' }), null);
});

test('não aceita conta ativa nem unidade diferente no executor QA', () => {
  assert.throws(() => bindNativeHandler({ unitId: 'qa', user: { id: 'dev', unitId: 'qa', isActive: true } }));
  assert.throws(() => bindNativeHandler({ unitId: 'qa', user: { id: 'dev', unitId: 'official', isActive: false } }));
  const ctx = bindNativeHandler({ unitId: 'qa', user: { id: 'shadow', unitId: 'qa', isActive: false } });
  assert.equal(ctx.app.get('io'), undefined);
});

test('consultar o console não cria nada nem reconhece proveniência divergente', async () => {
  const empty = { unit: {findUnique: async () => null}, user: {findUnique: async () => null}, auditEvent: {findFirst: async () => null} };
  assert.equal(await findNativeQa(empty, owner), null);
  await assert.rejects(findNativeQa(empty, { ...owner, role: 'ADMIN' }), { status: 403 });
  await assert.rejects(findNativeQa({ ...empty, unit: {findUnique: async () => ({ id: 'qa', isActive: false })} }, owner), { status: 409 });
});

test('provisiona apenas recursos fictícios e não cria credencial utilizável', async () => {
  const ids = nativeQaIds(owner);
  const records = {};
  const written = [];
  const store = (label) => ({ create: async ({data}) => { written.push([label, data]); records[label] = {id: label + '1', ...data}; return records[label]; } });
  const db = {
    unit: {...store('unit'), findUnique: async () => records.unit || null},
    user: {...store('user'), findUnique: async () => records.user || null},
    auditEvent: {...store('audit'), findFirst: async () => records.audit || null},
    unitSettings: store('setting'), lockerTier: store('tier'),
    locker: {createMany: async ({data}) => written.push(['lockers', data])},
    category: store('category'), product: store('product'),
    $queryRaw: async () => [{id: owner.id}],
    $transaction: async (fn) => fn(db)
  };
  const created = await ensureNativeQa(db, owner);
  assert.equal(created.unitId, ids.unitId);
  assert.equal(created.user.isActive, false);
  assert.equal(records.unit.isActive, false);
  assert.equal(records.audit.actorId, owner.id);
  assert.equal(records.audit.details.sourceUnitId, owner.unitId);
  assert.equal(records.setting.nfcEnabled, false);
  assert.equal(records.setting.autoPrintEnabled, false);
  assert.equal(records.setting.unitId, ids.unitId);
  assert.equal(records.product.unitId, ids.unitId);
  const count = written.length;
  await ensureNativeQa(db, owner);
  assert.equal(written.length, count);
});
