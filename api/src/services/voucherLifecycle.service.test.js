import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

const moduleUrl = new URL('./voucherEngine.service.js', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === moduleUrl && specifier === '../config/db.js') {
      return { url: 'data:text/javascript,export default {};', shortCircuit: true };
    }
    return next(specifier, context);
  }
});
const { calculateVoucherEffect, checkVoucherEligibility, createCompanionChildVoucher, voucherDateDeadline } = await import(moduleUrl);

test('o cupom de dupla desconta a entrada inicial e emite um código de acompanhante de uso único', async () => {
  const parent = { id: 'campanha', name: 'Dupla QA', code: 'DUPLAQA', appliesTo: 'ENTRY', benefitType: 'companion_entry',
    rules: { primaryDiscountPercent: 25, companionDiscountPercent: 50, childValidityMinutes: 15 } };
  const effect = calculateVoucherEffect(parent, { entryPrice:120, lockerPrice:20, consumptionSubtotal:60 });
  assert.equal(effect.admissionGroupSize, 2);
  assert.equal(effect.discountAmount, 30);

  const before = Date.now();
  const tx = {
    coupon: { findUnique: async () => null, create: async ({ data }) => data },
    checkIn: { findUnique: async () => ({ status: 'OPEN' }) }
  };
  const partner = await createCompanionChildVoucher(tx, { parentVoucher: parent, checkInId:'entrada-1', companionName:'Cliente QA', unitId:'qa' });
  assert.equal(partner.parentCouponId, parent.id);
  assert.equal(partner.linkedCheckInId, 'entrada-1');
  assert.equal(partner.reservedForName, 'Cliente QA');
  assert.equal(partner.usageLimit, 1);
  assert.equal(partner.benefitType, 'percent');
  assert.match(partner.code, /^DUPLAQA-\d{4}$/);
  assert.ok(partner.validUntil.getTime() - before >= 15 * 60000);
  assert.equal(partner.appliesTo, 'ENTRY');
  assert.equal(calculateVoucherEffect(partner, { entryPrice:120, lockerPrice:20 }).discountAmount, 60);
  assert.equal((await checkVoucherEligibility(partner, new Date(before), tx)).valid, true);
  assert.equal((await checkVoucherEligibility({ ...partner, isUsed:true }, new Date(before), tx)).valid, false);
  assert.equal((await checkVoucherEligibility(partner, new Date(partner.validUntil.getTime()+1), tx)).valid, false);
  tx.checkIn.findUnique = async () => ({ status: 'CANCELLED' });
  assert.equal((await checkVoucherEligibility(partner, new Date(before), tx)).valid, false);
});

test('um cupom de grupo só é elegível na entrada e a etapa interna não aceita resgate manual', async () => {
  const first = { benefitType: 'companion_entry', isActive: true, rules: { groupSize: 3 }, appliesTo: 'ENTRY' };
  const db = {};
  const now = new Date('2026-12-20T21:28:00Z');
  assert.equal((await checkVoucherEligibility(first, now, db)).valid, false);
  assert.equal((await checkVoucherEligibility(first, now, db, { allowGroup: true })).valid, true);
  const second = { benefitType: 'percent', isActive: true, rules: { admissionGroup: { version: 1 } } };
  assert.equal((await checkVoucherEligibility(second, now, db, { allowGroup: true })).valid, false);
});

test('a campanha vale até o último minuto da data local, sem encurtar três horas', async () => {
  const day = new Date('2026-12-20T00:00:00.000Z');
  const deadline = voucherDateDeadline(day);
  assert.equal(deadline.toISOString(), '2026-12-21T02:59:59.999Z');
  const campaign = { isActive:true, validityType:'pontual', startsOn:day, validUntil:deadline };
  assert.equal((await checkVoucherEligibility(campaign, new Date('2026-12-21T02:35:00Z'))).valid, true);
  assert.equal((await checkVoucherEligibility(campaign, new Date('2026-12-21T03:00:00Z'))).valid, false);
});
