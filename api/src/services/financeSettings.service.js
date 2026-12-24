const cents = value => Math.round(Number(value || 0) * 100);
const money = value => value / 100;
const invalidRate = () => Object.assign(new Error('Informe uma taxa de cartão entre 0 e 100%, com até duas casas decimais.'),{status:400});

export function parseCardFeeRate(raw) {
  if (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) return null;
  if (typeof raw !== 'number' && typeof raw !== 'string') throw invalidRate();
  const text = String(raw).trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) throw invalidRate();
  const value = Number(text.replace(',', '.'));
  if (!Number.isFinite(value) || value < 0 || value > 100) throw invalidRate();
  return value;
}

export function snapshotCardFee(payment, settings) {
  const method = payment.method;
  if (method !== 'CREDIT_CARD' && method !== 'DEBIT_CARD') return {};
  const configured = method === 'CREDIT_CARD' ? settings?.creditCardFeeRate : settings?.debitCardFeeRate;
  if (configured === null || configured === undefined) return {cardFeeRate:null,cardFeeAmount:null};
  const rate = parseCardFeeRate(String(configured));
  const feeCents = Number((BigInt(cents(payment.amount)) * BigInt(cents(rate)) + 5000n) / 10000n);
  return {cardFeeRate:rate,cardFeeAmount:money(feeCents)};
}

export function summarizeCardFees(payments) {
  return (payments || []).reduce((sum, p) => {
    if (p.method !== 'CREDIT_CARD' && p.method !== 'DEBIT_CARD') return sum;
    if (p.cardFeeAmount === null || p.cardFeeAmount === undefined) {
      sum.unknownCardGrossCents += cents(p.amount);
      sum.unknownCount += 1;
    } else sum.knownFeeCents += cents(p.cardFeeAmount);
    return sum;
  }, {knownFeeCents:0,unknownCardGrossCents:0,unknownCount:0});
}

export function resolveCashDrawerBalance(shift, {qaShift = false} = {}) {
  let balance = cents(shift.initialBalance);
  let cashGross = 0;
  let changes = 0;
  for (const checkout of shift.checkoutRecords || []) {
    const accounts = checkout.checkoutAccountRecords || [];
    const testOnly = accounts.length > 0 && accounts.every(account=>Boolean(account.checkIn?.isTest));
    if (testOnly !== qaShift) continue;
    changes += cents(checkout.change);
    for (const payment of checkout.checkoutPaymentRecords || []) {
      if (payment.method === 'CASH') cashGross += cents(payment.amount);
    }
  }
  balance += Math.max(0,cashGross-changes);
  for (const movement of shift.cashMovementRecords || []) {
    if (['FLOAT','ADJUSTMENT'].includes(movement.kind)) balance += cents(movement.amount);
    else if (['WITHDRAWAL','FISCAL_EXPENSE'].includes(movement.kind)) balance -= cents(movement.amount);
  }
  return money(balance);
}

export function cashLimitState(settings, balance, wasActive) {
  const limit = Number(settings?.cashDrawerLimitValue);
  const active = settings?.cashDrawerLimitActive === true && Number.isFinite(limit) && limit > 0 && cents(balance) >= cents(limit);
  return {active,notify:active && !wasActive};
}
