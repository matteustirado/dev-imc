const VOUCHER_CREATED = 'VOUCHER_CREATED';
const ENTITY_TYPE = 'Coupon';

export async function recordVoucherCreation(tx, unitId, voucherId, actor) {
  await tx.auditEvent.create({
    data: {
      unitId,
      actorId: actor.id,
      action: VOUCHER_CREATED,
      entityType: ENTITY_TYPE,
      entityId: voucherId,
      details: { actorName: actor.name }
    }
  });
}

export async function getVoucherCreatorNames(db, unitId, voucherIds) {
  const ids = [...new Set(voucherIds)];
  if (!ids.length) return new Map();

  const events = await db.auditEvent.findMany({
    where: {
      unitId,
      action: VOUCHER_CREATED,
      entityType: ENTITY_TYPE,
      entityId: { in: ids }
    },
    select: { entityId: true, details: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
  });

  const names = new Map();
  for (const { entityId, details } of events) {
    if (names.has(entityId)) continue;
    const name = details?.actorName;
    names.set(entityId, typeof name === 'string' && name.trim() ? name : null);
  }
  return names;
}
