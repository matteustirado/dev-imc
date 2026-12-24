import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
// Run with node --experimental-test-module-mocks --test to isolate the database import.
const supportsMock = typeof mock.module === 'function';
let resolveAdmissionPricing;
if (supportsMock) {
  mock.module('../config/db.js', { exports: { default: {} } });
  ({ resolveAdmissionPricing } = await import('./pricing.service.js'));
}
function fixture(singlePriceEnabled, immediateDiscountActive = false) {
  const settings = {basePrice:50,singlePriceEnabled,immediateDiscountActive,immediateDiscountValue:10,nfcEnabled:true,returnsEnabled:true};
  const rules = [
    {kind:'HOLIDAY_DATE',eventDate:new Date('2026-12-25T00:00:00Z'),name:'Natal',price:90},
    {kind:'HOLIDAY_WINDOW',startsAtMinute:0,endsAtMinute:1439,price:80},
    {kind:'WEEKDAY_TIME_WINDOW',weekdays:'QUI,SEX',startsAtMinute:0,endsAtMinute:1439,price:60},
    {kind:'TIME_WINDOW',startsAtMinute:0,endsAtMinute:1439,price:70}
  ];
  return {unit:{findUnique:async()=>({timezone:'America/Sao_Paulo'})},unitSettings:{findUnique:async()=>settings},admissionPriceRule:{findMany:async()=>rules}};
}
test('single tariff prevails over weekly, legacy window and holiday, preserving discount', { skip: !supportsMock }, async () => {
  for(const date of ['2026-12-24T13:00:00Z','2026-12-25T13:00:00Z','2026-12-26T05:00:00Z']){
    const actual=await resolveAdmissionPricing('test',new Date(date),fixture(true,true));
    assert.equal(actual.baseEntryPrice,50);assert.equal(actual.entryPrice,45);
    assert.match(actual.priceRuleLabel,/nico/);
  }
});
test('when disabled the original holiday and scheduled tariffs resume', { skip: !supportsMock }, async () => {
  assert.equal((await resolveAdmissionPricing('test',new Date('2026-12-24T13:00:00Z'),fixture(false))).entryPrice,60);
  assert.equal((await resolveAdmissionPricing('test',new Date('2026-12-25T13:00:00Z'),fixture(false))).entryPrice,80);
});
