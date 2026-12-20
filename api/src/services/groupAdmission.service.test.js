import test from 'node:test';
import assert from 'node:assert/strict';
import { cancelGroupStep, claimGroupStep, createNextGroupStep, groupSize, runGroupBatch } from './groupAdmission.service.js';

const start = new Date('2026-12-20T21:30:00Z');
const ctx = { unitId: 'qa', shiftId: 'T00001', actorId: 'operador', now: start };
const primary = {
  id: 'campanha', name: 'Entrada em grupo QA', benefitType: 'companion_entry',
  rules: { groupSize: 3, companionDiscountPercent: 50 }
};

function db() {
  const coupons = new Map();
  let rootOpen = true;
  const tx = {
    coupons,
    closeRoot: () => { rootOpen = false; },
    $queryRaw: async () => rootOpen ? [{ id: 'primeira' }] : [],
    coupon: {
      create: async ({ data }) => {
        const row = { id: 'etapa-' + (coupons.size + 1), isActive: true, isUsed: false, ...data };
        coupons.set(row.id, row);
        return row;
      },
      findFirst: async ({ where }) => {
        const row = coupons.get(where.id);
        return row?.unitId === where.unitId ? row : null;
      },
      updateMany: async ({ where, data }) => {
        const row = coupons.get(where.id);
        if (row?.unitId !== where.unitId || (where.isUsed !== undefined && row.isUsed !== where.isUsed)
          || (where.isActive !== undefined && row.isActive !== where.isActive)
          || (where.validUntil && !(row.validUntil > where.validUntil.gt))) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }
    }
  };
  return tx;
}

const initial = (tx, extra = {}) => createNextGroupStep(tx, { ...ctx, voucher: primary, checkInId: 'primeira', ...extra });

test('lança três entradas em sequência sem emitir código e sem renovar o prazo', async () => {
  const tx = db();
  const second = await initial(tx, { clientAccountId: 'cliente-a' });
  assert.deepEqual({ stage: second.stage, total: second.total, percent: second.percent }, { stage: 2, total: 3, percent: 50 });
  const row = tx.coupons.get(second.id);
  assert.equal(row.code, null);
  assert.equal(row.linkedCheckInId, 'primeira');
  assert.equal(row.validUntil - start, 300_000);
  await claimGroupStep(tx, row, { ...ctx, clientAccountId: 'cliente-b' });
  const third = await createNextGroupStep(tx, { ...ctx, voucher: row, checkInId: 'segunda', now: new Date(start.getTime() + 240_000), clientAccountId: 'cliente-b' });
  const next = tx.coupons.get(third.id);
  assert.equal(third.stage, 3);
  assert.equal(next.linkedCheckInId, 'primeira');
  assert.equal(next.validUntil.getTime(), row.validUntil.getTime());
  assert.deepEqual(next.rules.admissionGroup.registeredPeople, ['cliente-a','cliente-b']);
  await claimGroupStep(tx, next, { ...ctx, clientAccountId: 'cliente-c' });
  assert.equal(await createNextGroupStep(tx, { ...ctx, voucher: next, checkInId: 'terceira' }), null);
});

test('só o mesmo operador e caixa continuam; o mesmo cliente cadastrado não entra duas vezes', async () => {
  const tx = db();
  const second = await initial(tx, { clientAccountId: 'cliente-a' });
  const row = tx.coupons.get(second.id);
  await assert.rejects(claimGroupStep(tx, row, { ...ctx, actorId: 'outro' }), { status: 404 });
  await assert.rejects(claimGroupStep(tx, row, { ...ctx, unitId: 'outra' }), { status: 404 });
  await assert.rejects(claimGroupStep(tx, row, { ...ctx, shiftId: 'outro' }), { status: 404 });
  await assert.rejects(claimGroupStep(tx, row, { ...ctx, clientAccountId: 'cliente-a' }), { status: 409 });
  assert.equal(row.isUsed, false);
});

test('a etapa é consumida uma vez e não se aproveita após expiração, encerramento ou saída da primeira pessoa', async () => {
  const tx = db(), second = await initial(tx);
  const row = tx.coupons.get(second.id);
  const attempts = await Promise.allSettled([claimGroupStep(tx,row,ctx),claimGroupStep(tx,row,ctx)]);
  assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(attempts.find(x=>x.status==='rejected').reason.status,409);

  const expired = tx.coupons.get((await initial(tx)).id);
  await assert.rejects(claimGroupStep(tx, expired, { ...ctx, now:expired.validUntil }), { status:409 });

  const stopped = tx.coupons.get((await initial(tx)).id);
  await cancelGroupStep(tx, { ...ctx, id:stopped.id });
  await assert.rejects(claimGroupStep(tx, stopped, ctx), { status:409 });

  const closed = tx.coupons.get((await initial(tx)).id);
  tx.closeRoot();
  await assert.rejects(claimGroupStep(tx, closed, ctx), { status:409 });
  assert.equal(closed.isUsed,false);
  assert.equal(groupSize(),2);
  assert.throws(()=>groupSize(9), {status:400});
});

test('um grupo incompleto ou com armários repetidos não inicia nenhum check-in', async () => {
  const db = { $queryRaw: async () => [], coupon: { findFirst: async () => primary } };
  const members = [1,2,3].map((n) => ({ guestName: 'Pessoa ' + n, lockerId: 'l'+n, lockerDraftId: 'r'+n }));
  let writes = 0;
  const register = async () => { writes++; };
  await assert.rejects(runGroupBatch(db, ctx, { shiftId: ctx.shiftId, voucherId: primary.id, members: members.slice(0,2) }, register), { status: 400 });
  await assert.rejects(runGroupBatch(db, ctx, { shiftId: ctx.shiftId, voucherId: primary.id,
    members: [members[0], { ...members[1], lockerId: members[0].lockerId }, members[2]] }, register), { status: 409 });
  assert.equal(writes, 0);
});

test('registra na ordem, de dentro da mesma unidade de trabalho, e propaga a falha em qualquer pessoa', async () => {
  const db = { $queryRaw: async () => [], coupon: { findFirst: async () => primary } };
  const members = [1,2,3].map((n) => ({ guestName: 'Pessoa '+n, lockerId: 'l'+n, lockerDraftId: 'r'+n, voucherCode: 'IGNORADO' }));
  const body = { shiftId: ctx.shiftId, voucherCode: 'GRUPO', members };
  const received = [];
  const entries = await runGroupBatch(db, ctx, body, async (payload, continuation) => {
    received.push([payload.guestName, payload.voucherId, payload.voucherCode, continuation]);
    return { groupContinuation: received.length<3 ? {id:'etapa-'+received.length} : null };
  });
  assert.equal(entries.length,3);
  assert.deepEqual(received,[['Pessoa 1','campanha',undefined,''],['Pessoa 2',undefined,undefined,'etapa-1'],['Pessoa 3',undefined,undefined,'etapa-2']]);
  const pending = [];
  await assert.rejects(runGroupBatch(db, ctx, body, async (data) => {
    pending.push(data.guestName);
    if (pending.length===2) throw Object.assign(new Error('Armário indisponível.'), {status:409});
    return {groupContinuation:{id:'etapa-1'}};
  }), { status:409,message:'Pessoa 2: Armário indisponível.' });
  assert.deepEqual(pending,['Pessoa 1','Pessoa 2']);
});
