export const LOCKER_HOLD_MS = 90000;
export const clearLockerHold = { holdDraftId: null, holdActorId: null, holdUntil: null };

const isFree = (now) => ({ OR: [{ holdUntil: null }, { holdUntil: { lte: now } }] });

export function getActiveLockerHold(locker, now = new Date()) {
  return locker.status === 'AVAILABLE' && locker.holdUntil > now ? locker.holdUntil : null;
}

export function lockerClaimWhere({ actorId, draftId, now }) {
  if (!draftId) return isFree(now);
  return { holdActorId: actorId, holdDraftId: draftId, holdUntil: { gt: now } };
}

export async function reserveLocker(tx, { unitId, actorId, shiftId, draftId, lockerId, now = new Date() }) {
  const shift = await tx.shift.findFirst({
    where: { id: shiftId, unitId, openedById: actorId, status: 'OPEN' },
    select: { id: true }
  });
  if (!shift) throw { status: 409, message: 'Você precisa de um caixa aberto para reservar um armário.' };

  const own = { unitId, holdActorId: actorId, holdDraftId: draftId };
  await tx.locker.updateMany({
    where: { ...own, id: { not: lockerId } },
    data: clearLockerHold
  });

  const expiresAt = new Date(now.getTime() + LOCKER_HOLD_MS);
  const result = await tx.locker.updateMany({
    where: {
      id: lockerId,
      unitId,
      status: 'AVAILABLE',
      OR: [...isFree(now).OR, { holdActorId: actorId, holdDraftId: draftId }]
    },
    data: { holdActorId: actorId, holdDraftId: draftId, holdUntil: expiresAt }
  });

  if (result.count !== 1) {
    throw { status: 409, message: 'Este armário foi reservado ou ocupado. Escolha outro.' };
  }

  return { lockerId, expiresAt };
}

export function releaseLocker(prisma, { unitId, actorId, draftId }) {
  return prisma.locker.updateMany({
    where: { unitId, holdActorId: actorId, holdDraftId: draftId },
    data: clearLockerHold
  });
}
