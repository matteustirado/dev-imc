export const TAG_NFC_EVENT = 'TAG NFC · Pulseira substituída';

export function normalizeScannedWristband(value) {
  if (typeof value !== 'string') return '';
  const uid = value.trim().replace(/:/g, '').toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{2,63}$/.test(uid) ? uid : '';
}

export async function claimWristbandTx(tx, wristband, { unitId, uid }) {
  const nfcUid = wristband.nfcUid || uid;
  const result = await tx.wristband.updateMany({
    where: {
      id: wristband.id,
      status: 'AVAILABLE',
      OR: [{ unitId }, { unitId: null }]
    },
    data: { status: 'IN_USE', unitId, nfcUid }
  });
  if (result.count !== 1) throw { status: 409, message: 'Esta pulseira não está disponível.' };
  return { ...wristband, status: 'IN_USE', unitId, nfcUid };
}

export async function replaceWristbandTx(tx, { unitId, actorId, checkInId, expectedWristbandId, uid }) {
  const settings = await tx.unitSettings.findUnique({ where: { unitId }, select: { nfcEnabled: true } });
  if (settings && !settings.nfcEnabled) throw { status: 409, message: 'O NFC está desativado nesta unidade.' };

  const checkIn = await tx.checkIn.findFirst({
    where: { id: checkInId, shift: { unitId }, status: 'OPEN' },
    select: { id: true, shiftId: true, wristbandId: true, consumptionBlocked: true, clientAccount: { select: { isBlocked: true } } }
  });
  if (!checkIn) throw { status: 404, message: 'Comanda ativa não encontrada.' };
  if (checkIn.consumptionBlocked || checkIn.clientAccount?.isBlocked) {
    throw { status: 403, message: 'Esta comanda está bloqueada.' };
  }
  const conflict = { status: 409, message: 'A comanda mudou. Busque-a novamente antes de trocar a pulseira.' };
  if (checkIn.wristbandId !== expectedWristbandId) throw conflict;

  const matches = await tx.wristband.findMany({
    where: { OR: [{ nfcUid: uid }, { number: uid }] },
    take: 2,
    include: { checkIns: { where: { status: 'OPEN' }, take: 1, select: { id: true } } }
  });
  if (matches.length > 1) throw { status: 409, message: 'Há mais de uma pulseira com este identificador.' };
  const existing = matches[0];
  if (existing && existing.id === checkIn.wristbandId) throw { status: 409, message: 'Aproxime uma pulseira diferente da atual.' };
  if (existing && (existing.checkIns.length || (existing.unitId && existing.unitId !== unitId))) {
    throw { status: 409, message: 'Esta pulseira não está disponível para esta unidade.' };
  }

  const newBand = existing
    ? await claimWristbandTx(tx, existing, { unitId, uid })
    : await tx.wristband.create({ data: { number: uid, nfcUid: uid, status: 'IN_USE', unitId } });

  const linked = await tx.checkIn.updateMany({
    where: { id: checkInId, status: 'OPEN', wristbandId: expectedWristbandId, shift: { unitId }, consumptionBlocked: false },
    data: { wristbandId: newBand.id }
  });
  if (linked.count !== 1) throw conflict;

  if (expectedWristbandId) {
    const released = await tx.wristband.updateMany({
      where: {
        id: expectedWristbandId, unitId, status: 'IN_USE',
        checkIns: { none: { status: 'OPEN' } }
      },
      data: { status: 'AVAILABLE' }
    });
    if (released.count !== 1) throw conflict;
  }

  const event = await tx.checkInEvent.create({
    data: { checkInId, shiftId: checkIn.shiftId, actorId, wristbandId: newBand.id, kind: 'WRISTBAND_LINKED', note: TAG_NFC_EVENT },
    select: { id: true, createdAt: true }
  });
  await tx.auditEvent.create({
    data: {
      unitId, actorId, action: 'CHECKIN_WRISTBAND_REPLACED', entityType: 'CheckIn', entityId: checkInId,
      details: { previousWristbandId: expectedWristbandId, wristbandId: newBand.id }
    }
  });
  return { wristbandId: newBand.id, replacementAt: event.createdAt };
}
