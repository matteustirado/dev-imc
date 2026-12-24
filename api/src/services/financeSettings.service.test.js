import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCardFeeRate, snapshotCardFee, summarizeCardFees, resolveCashDrawerBalance, cashLimitState } from './financeSettings.service.js';

test('card rates accept local decimal separator, explicit zero and blank, reject ambiguous or out-of-range values', () => {
  assert.equal(parseCardFeeRate('1,89'),1.89);
  assert.equal(parseCardFeeRate('0'),0);
  assert.equal(parseCardFeeRate(''),null);
  for(const invalid of ['-1','1.234','100.01','5abc',true,{},Infinity]) assert.throws(()=>parseCardFeeRate(invalid),{status:400});
});
test('fee snapshots are method-specific, cent-rounded, and never change the payment amount', () => {
  const settings={creditCardFeeRate:2.50,debitCardFeeRate:1.20};
  assert.deepEqual(snapshotCardFee({method:'CREDIT_CARD',amount:10.20},settings),{cardFeeRate:2.5,cardFeeAmount:0.26});
  assert.deepEqual(snapshotCardFee({method:'DEBIT_CARD',amount:100},settings),{cardFeeRate:1.2,cardFeeAmount:1.2});
  assert.deepEqual(snapshotCardFee({method:'PIX',amount:100},settings),{});
  assert.deepEqual(snapshotCardFee({method:'CREDIT_CARD',amount:100},{}),{cardFeeRate:null,cardFeeAmount:null});
});
test('reports distinguish recorded zero fees vs unknown historical fees and never recalculate', () => {
  assert.deepEqual(summarizeCardFees([
    {method:'DEBIT_CARD',amount:100,cardFeeAmount:1.2},
    {method:'CREDIT_CARD',amount:200,cardFeeAmount:null},
    {method:'CREDIT_CARD',amount:5,cardFeeAmount:0},
    {method:'PIX',amount:50}
  ]),{knownFeeCents:120,unknownCardGrossCents:20000,unknownCount:1});
});
test('cash drawer counts opening float, net cash payment, actual movements only, excludes QA checkout', () => {
  const shift={initialBalance:'100.00',checkoutRecords:[
    {change:10,checkoutPaymentRecords:[{method:'CASH',amount:100},{method:'PIX',amount:40}],checkoutAccountRecords:[{checkIn:{isTest:false}}]},
    {change:5,checkoutPaymentRecords:[{method:'CASH',amount:80}],checkoutAccountRecords:[{checkIn:{isTest:true}}]}
  ],cashMovementRecords:[{kind:'FLOAT',amount:20},{kind:'ADJUSTMENT',amount:3},{kind:'WITHDRAWAL',amount:50},{kind:'FISCAL_EXPENSE',amount:8}]};
  assert.equal(resolveCashDrawerBalance(shift),155);
  assert.equal(resolveCashDrawerBalance(shift,{qaShift:true}),140);
});
test('threshold notifies once until balance is below threshold and re-arms on disable', () => {
  const settings={cashDrawerLimitActive:true,cashDrawerLimitValue:100};
  assert.deepEqual(cashLimitState(settings,100,false),{active:true,notify:true});
  assert.deepEqual(cashLimitState(settings,150,true),{active:true,notify:false});
  assert.deepEqual(cashLimitState(settings,99.99,true),{active:false,notify:false});
  assert.deepEqual(cashLimitState({...settings,cashDrawerLimitActive:false},150,true),{active:false,notify:false});
  assert.deepEqual(cashLimitState({...settings,cashDrawerLimitValue:0},150,false),{active:false,notify:false});
});
