const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const cents = (amount) => Math.round(Number(amount) * 100);
const amount = (value) => value / 100;

export function readMoney(raw, { positive = false, max = 1000000 } = {}) {
  if (typeof raw !== 'number' && typeof raw !== 'string') throw fail('Valor monetário inválido.');
  const value = String(raw).trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) throw fail('Valor monetário inválido.');
  const parsed = Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed > max || (positive && parsed <= 0)) {
    throw fail('Valor monetário inválido.');
  }
  return amount(cents(parsed));
}

export function settleCheckoutPayments(total, payments) {
  const due = cents(total);
  const paid = payments.reduce((sum, p) => {
    if (p.method === 'VIP' && p.amount !== 0) throw fail('VIP não é uma forma de pagamento.');
    if (!['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'VIP'].includes(p.method) || p.amount < 0) {
      throw fail('Forma de pagamento inválida.');
    }
    return sum + cents(p.amount);
  }, 0);
  if (paid < due) throw fail(`Valor recebido (R$ ${amount(paid).toFixed(2)}) é inferior ao total da conta (R$ ${amount(due).toFixed(2)}).`);
  const change = paid - due;
  const cash = payments.filter((p) => p.method === 'CASH').reduce((sum, p) => sum + cents(p.amount), 0);
  if (change > cash) throw fail('O troco não pode exceder o valor recebido em Dinheiro.');
  return { totalPaid: amount(paid), change: amount(change) };
}

export function distributeCheckoutDiscount(subtotals, discount) {
  const bases = subtotals.map(cents);
  const grandTotal = bases.reduce((sum, n) => sum + n, 0);
  const discountCents = cents(discount);
  if (discountCents < 0 || discountCents > grandTotal) throw fail('Desconto excede o total da conta.');
  if (grandTotal === 0) return bases.map(() => 0);

  let accumulatedBase = 0n;
  let allocated = 0n;
  const denominator = BigInt(grandTotal);
  const numerator = BigInt(discountCents);
  return bases.map((base) => {
    accumulatedBase += BigInt(base);
    const cumulative = (2n * accumulatedBase * numerator + denominator) / (2n * denominator);
    const current = cumulative - allocated;
    allocated = cumulative;
    return amount(Number(current));
  });
}

export function resolvePurchasePaymentStatus(paidAmount, contractTotal) {
  const paid = cents(paidAmount);
  return paid <= 0 ? 'PENDING' : paid >= cents(contractTotal) ? 'PAID' : 'PARTIAL';
}

export function resolveAdmissionItems(items) {
  if (!Array.isArray(items) || items.length > 50) throw fail('Lista de adicionais inválida.');
  const normalized = items.map((item) => {
    const productId = String(item?.productId || '').trim();
    const rawQuantity = item?.quantity;
    const quantity = Number(rawQuantity);
    if (!productId || !/^\d+$/.test(String(rawQuantity ?? '').trim()) || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw fail('Quantidade de adicional inválida. Informe um número inteiro entre 1 e 50.');
    }
    return { productId, quantity };
  });
  if (normalized.reduce((sum, item) => sum + item.quantity, 0) > 200) throw fail('Limite de adicionais excedido.');
  return normalized;
}

export function resolveVoucherClient(voucher, clients) {
  const claim = voucher.issuedClientClaim;
  const restricted = claim || (voucher.rules?.clientCriteriaType && voucher.rules.clientCriteriaType !== 'NONE');
  if (voucher.parentCouponId) throw fail('Este voucher deve ser utilizado no check-in em grupo.');
  if (!restricted) return null;
  if (clients.length !== 1 || !clients[0]?.id) {
    throw fail('Este voucher exige uma única comanda de cliente identificado.');
  }
  const client = clients[0];
  if (claim && (claim.status !== 'ACTIVE' || claim.clientId !== client.id)) {
    throw fail('Este cupom nominal não está disponível para este cliente.');
  }
  return client;
}

export function resolveCheckoutVoidTarget(checkIn, targetKey, settings, now = new Date()) {
  if (targetKey === 'base-entry') {
    const due = Math.max(0, cents(checkIn.entryPrice) - cents(checkIn.entryDiscount || 0));
    const label = checkIn.locker
      ? `Entrada & Armário #${checkIn.locker.number} (${checkIn.locker.tier?.name || '?'})`
      : 'Entrada';
    return { amount: amount(due), label };
  }
  if (targetKey === 'base-entry-extra') {
    const stayStart = new Date(checkIn.checkInEventRecords?.[0]?.createdAt || checkIn.createdAt);
    const days = Math.max(0, Math.floor((now.getTime() - stayStart.getTime()) / 86400000));
    return { amount: amount(days * cents(settings?.basePrice || 0)), label: '+24 horas' };
  }
  const item = (checkIn.orders || []).flatMap((order) => order.items || []).find((candidate) => candidate.id === targetKey);
  if (!item) throw fail('Item de estorno não encontrado nesta comanda.', 404);
  return { amount: amount(cents(item.totalPrice)), label: item.labelSnapshot || 'Item' };
}

export async function lockOpenCheckIns(tx, unitId, checkInIds) {
  for (const id of [...new Set(checkInIds)].sort()) {
    const rows = await tx.$queryRaw`
      SELECT c.id FROM CheckIn c
      WHERE c.id = ${id} AND c.status = 'OPEN'
        AND EXISTS (SELECT 1 FROM Shift s WHERE s.id = c.shiftId AND s.unitId = ${unitId})
      FOR UPDATE
    `;
    if (rows.length !== 1) throw fail('Uma comanda foi alterada ou não está aberta nesta unidade.', 409);
  }
}
