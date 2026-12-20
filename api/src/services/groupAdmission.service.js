const DURATION_MS = 5 * 60 * 1000;
const MAX_PEOPLE = 8;

const fail = (status, message) => Object.assign(new Error(message), { status });
const percentage = (value) => Math.min(100, Math.max(0, Number(value) || 0));

export function groupSize(value = 2) {
  const size = Number(value ?? 2);
  if (!Number.isInteger(size) || size < 2 || size > MAX_PEOPLE) {
    throw fail(400, 'Informe de 2 a 8 pessoas para a entrada em grupo.');
  }
  return size;
}

export function isGroupStep(coupon) {
  return coupon?.rules?.admissionGroup?.version === 1;
}

export async function lockCouponForCheckIn(tx, { unitId, id, code }) {
  if (id) await tx.$queryRaw`SELECT id FROM Coupon WHERE id = ${id} AND unitId = ${unitId} FOR UPDATE`;
  else await tx.$queryRaw`SELECT id FROM Coupon WHERE code = ${code} AND unitId = ${unitId} FOR UPDATE`;
}

function checkOwner(coupon, { unitId, actorId, shiftId }) {
  const step = coupon?.rules?.admissionGroup;
  if (!isGroupStep(coupon) || coupon.unitId !== unitId || step.actorId !== actorId || step.shiftId !== shiftId) {
    throw fail(404, 'Etapa do grupo não encontrada neste caixa.');
  }
  return step;
}

export async function claimGroupStep(tx, coupon, context) {
  const step = checkOwner(coupon, context);
  const { unitId, shiftId, now, clientAccountId } = context;

  const admitted = await tx.$queryRaw`
    SELECT id FROM CheckIn
    WHERE id = ${coupon.linkedCheckInId} AND shiftId = ${shiftId} AND status = 'OPEN'
    FOR UPDATE
  `;
  if (!admitted.length) throw fail(409, 'A primeira comanda não está mais aberta. A sequência do grupo foi encerrada.');

  if (clientAccountId && step.registeredPeople?.includes(clientAccountId)) {
    throw fail(409, 'Esta pessoa já fez check-in neste grupo.');
  }

  const claimed = await tx.coupon.updateMany({
    where: { id: coupon.id, unitId, isActive: true, isUsed: false, validUntil: { gt: now } },
    data: { isUsed: true }
  });
  if (claimed.count !== 1) throw fail(409, 'Esta etapa já foi usada, encerrada ou expirou.');
}

export async function createNextGroupStep(tx, { voucher, checkInId, unitId, actorId, shiftId, now, clientAccountId }) {
  if (voucher.benefitType !== 'companion_entry' && !isGroupStep(voucher)) return null;
  const previous = voucher.rules?.admissionGroup;
  const total = previous?.total ?? groupSize(voucher.rules?.groupSize);
  const stage = (previous?.stage ?? 1) + 1;
  if (stage > total) return null;

  const percent = previous?.percent ?? percentage(voucher.rules?.companionDiscountPercent ?? 100);
  const validUntil = previous ? voucher.validUntil : new Date(now.getTime() + DURATION_MS);
  const progress = {
    version: 1, actorId, shiftId, stage, total, percent,
    registeredPeople: [...(previous?.registeredPeople ?? []), ...(clientAccountId ? [clientAccountId] : [])]
  };
  const next = await tx.coupon.create({
    data: {
      unitId,
      code: null,
      name: voucher.name || 'Entrada em grupo',
      triggerMode: 'CODE',
      appliesTo: 'ENTRY',
      validityType: 'individual',
      benefitType: percent >= 100 ? 'vip' : 'percent',
      value: percent,
      usageLimit: 1,
      parentCouponId: previous ? voucher.parentCouponId : voucher.id,
      linkedCheckInId: previous ? voucher.linkedCheckInId : checkInId,
      validUntil,
      rules: { admissionGroup: progress }
    }
  });

  return { id: next.id, stage, total, percent, validUntil };
}

export async function cancelGroupStep(db, { id, unitId, actorId, shiftId }) {
  const coupon = await db.coupon.findFirst({ where: { id, unitId } });
  checkOwner(coupon, { unitId, actorId, shiftId });
  await db.coupon.updateMany({ where: { id, unitId, isUsed: false }, data: { isActive: false } });
}

export async function runGroupBatch(tx, { unitId }, body, register) {
  const { members, shiftId } = body;
  const id = String(body.voucherId || '').trim();
  const code = String(body.voucherCode || '').trim().toUpperCase();
  if ((!id && !code) || typeof shiftId !== 'string' || !shiftId || members.length < 2 || members.length > MAX_PEOPLE) {
    throw fail(400, 'Informe o cupom, o caixa e todas as pessoas do grupo.');
  }

  for (const member of members) {
    if (!member || typeof member.guestName !== 'string' || !member.guestName.trim() ||
        typeof member.lockerId !== 'string' || !member.lockerId || typeof member.lockerDraftId !== 'string' || !member.lockerDraftId) {
      throw fail(400, 'Preencha cada pessoa e reserve um armário para ela antes de confirmar o grupo.');
    }
  }
  for (const field of ['lockerId', 'lockerDraftId', 'nfcHash', 'clientAccountId']) {
    const used = members.map((member) => String(member[field] || '').trim().toUpperCase()).filter(Boolean);
    if (new Set(used).size !== used.length) {
      throw fail(409, 'Cada pessoa precisa ter seu próprio armário, pulseira e cadastro, quando usados.');
    }
  }

  await lockCouponForCheckIn(tx, { unitId, id, code });
  const campaign = await tx.coupon.findFirst({
    where: id ? { id, unitId } : { code, unitId },
    select: { id: true, benefitType: true, rules: true }
  });
  if (!campaign || campaign.benefitType !== 'companion_entry' || groupSize(campaign.rules?.groupSize) !== members.length) {
    throw fail(400, 'A quantidade preenchida não corresponde à regra do cupom de grupo.');
  }

  const results = [];
  for (const [index, person] of members.entries()) {
    const continuationId = index ? results[index - 1].groupContinuation?.id : '';
    if (index && !continuationId) throw fail(409, 'A sequência do grupo não pôde ser concluída.');
    try {
      results.push(await register({
        guestName: person.guestName,
        locale: person.locale,
        clientAccountId: person.clientAccountId,
        lockerId: person.lockerId,
        lockerTierId: person.lockerTierId,
        lockerDraftId: person.lockerDraftId,
        nfcHash: person.nfcHash,
        items: person.items,
        shiftId,
        ...(index === 0 ? { voucherId: campaign.id } : {})
      }, continuationId));
    } catch (error) {
      if (error.status) error.message = 'Pessoa ' + (index + 1) + ': ' + error.message;
      throw error;
    }
  }
  if (results.at(-1)?.groupContinuation) throw fail(409, 'Ainda há pessoas pendentes neste grupo.');
  return results;
}
