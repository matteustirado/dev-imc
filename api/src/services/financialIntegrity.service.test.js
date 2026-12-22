import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readMoney,
  settleCheckoutPayments,
  distributeCheckoutDiscount,
  resolvePurchasePaymentStatus,
  resolveAdmissionItems,
  resolveVoucherClient,
  resolveCheckoutVoidTarget,
  lockOpenCheckIns
} from './financialIntegrity.service.js';

test('validates monetary syntax without accepting partial numbers or fractions of a cent', () => {
  assert.equal(readMoney('10,25'), 10.25);
  assert.equal(readMoney(0.01), 0.01);
  for (const value of ['10abc', '2.001', '1e2', -1, Infinity, true, null]) {
    assert.throws(() => readMoney(value), /inválido/);
  }
  assert.throws(() => readMoney(0, { positive: true }), /inválido/);
});

test('requires exact payment and never issues change beyond the cash received', () => {
  assert.throws(() => settleCheckoutPayments(10, [{ method: 'PIX', amount: 9.99 }]), /inferior/);
  assert.throws(() => settleCheckoutPayments(10, [{ method: 'VIP', amount: 10 }]), /VIP/);
  assert.throws(() => settleCheckoutPayments(10, [{ method: 'CASH', amount: 1 }, { method: 'PIX', amount: 20 }]), /troco/);
  assert.deepEqual(settleCheckoutPayments(10, [{ method: 'CASH', amount: 20 }, { method: 'PIX', amount: 1 }]), { totalPaid: 21, change: 11 });
  assert.deepEqual(settleCheckoutPayments(0, []), { totalPaid: 0, change: 0 });
  assert.deepEqual(settleCheckoutPayments(0.3, [{ method: 'PIX', amount: 0.1 }, { method: 'CASH', amount: 0.2 }]), { totalPaid: 0.3, change: 0 });
});

test('allocates proportional discount in exact cents without negative account totals', () => {
  const split = distributeCheckoutDiscount([0.01, 0.01, 0.01, 0.01], 0.02);
  assert.equal(Math.round(split.reduce((sum, item) => sum + item, 0) * 100), 2);
  assert.ok(split.every((value) => value >= 0 && value <= 0.01));
  assert.deepEqual(distributeCheckoutDiscount([12, 60, 28], 15), [1.8, 9, 4.2]);
  assert.throws(() => distributeCheckoutDiscount([1], 1.01), /excede/);
});

test('purchase payment status is derived from money, not from client flags', () => {
  assert.equal(resolvePurchasePaymentStatus(0, 10), 'PENDING');
  assert.equal(resolvePurchasePaymentStatus(9.99, 10), 'PARTIAL');
  assert.equal(resolvePurchasePaymentStatus(10, 10), 'PAID');
  assert.equal(resolvePurchasePaymentStatus(10.01, 10), 'PAID');
});

test('additional orders have bounded integer quantities', () => {
  assert.deepEqual(resolveAdmissionItems([{ productId: 'p', quantity: '2' }]), [{ productId: 'p', quantity: 2 }]);
  for (const quantity of [0, -1, 51, 1.5, '2abc']) {
    assert.throws(() => resolveAdmissionItems([{ productId: 'p', quantity }]), /inválida/);
  }
  assert.throws(() => resolveAdmissionItems(Array(5).fill({ productId: 'p', quantity: 50 })), /Limite/);
});

test('restricts private vouchers to the intended identified single account', () => {
  const claim = { issuedClientClaim: { status: 'ACTIVE', clientId: 'a' } };
  assert.equal(resolveVoucherClient(claim, [{ id: 'a' }]).id, 'a');
  assert.throws(() => resolveVoucherClient(claim, [{ id: 'b' }]), /nominal/);
  assert.throws(() => resolveVoucherClient(claim, [{ id: 'a' }, { id: 'b' }]), /única/);
  assert.throws(() => resolveVoucherClient({ rules: { clientCriteriaType: 'AGE_RANGE' } }, [null]), /identificado/);
  assert.throws(() => resolveVoucherClient({ parentCouponId: 'group' }, [{ id: 'a' }]), /grupo/);
  assert.equal(resolveVoucherClient({}, [null, null]), null);
});

test('derives approved void value and label from database snapshots', () => {
  const data = { entryPrice: 100, entryDiscount: 20, createdAt: '2026-12-20T00:00:00Z', orders: [{ items: [{ id: 'i', totalPrice: 50, labelSnapshot: 'Coca' }] }] };
  assert.deepEqual(resolveCheckoutVoidTarget(data, 'base-entry'), { amount: 80, label: 'Entrada' });
  assert.deepEqual(resolveCheckoutVoidTarget(data, 'i'), { amount: 50, label: 'Coca' });
  assert.equal(resolveCheckoutVoidTarget(data, 'base-entry-extra', { basePrice: 10 }, new Date('2026-12-22T00:00:00Z')).amount, 20);
  assert.throws(() => resolveCheckoutVoidTarget(data, 'another'), /não encontrado/);
});

test('locks distinct open check-ins in predictable order and fails safely on a stale check-in', async () => {
  const calls = [];
  const tx = { $queryRaw: async (template, id, unitId) => { calls.push({ id, unitId, sql: template.join('?') }); return id === 'gone' ? [] : [{ id }]; } };
  await lockOpenCheckIns(tx, 'unit', ['b', 'a', 'b']);
  assert.deepEqual(calls.map((c) => [c.id, c.unitId]), [['a', 'unit'], ['b', 'unit']]);
  assert.ok(calls.every((c) => /FOR UPDATE/.test(c.sql) && /status = 'OPEN'/.test(c.sql)));
  await assert.rejects(() => lockOpenCheckIns(tx, 'unit', ['gone']), /alterada/);
});
