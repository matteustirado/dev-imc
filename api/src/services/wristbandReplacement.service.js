import { hasActiveBlock, blockFields } from './clientBlockValidity.service.js';
export const TAG_NFC_EVENT = 'TAG NFC · Pulseira substituída';

export const isNfcTagProduct = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toUpperCase() === 'TAG NFC';

export function validateTagReplacementOrder({ actorRole, requestedItems, productMap, tagReplacement }) {
  const tagLines = requestedItems.filter(({ productId }) => isNfcTagProduct(productMap.get(productId)?.name));
  if (!tagLines.length && !tagReplacement) return null;
  if (!['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(actorRole)) {
    throw { status: 403, message: 'A troca de TAG NFC só pode ser feita pela recepção.' };
  }
  if (tagLines.length !== 1 || requestedItems.length !== 1 || tagLines[0].quantity !== 1) {
    throw { status: 400, message: 'Confirme uma TAG NFC por troca.' };
  }
  const uid = normalizeScannedWristband(tagReplacement?.scannedTag);
  const expectedWristbandId = tagReplacement?.expectedWristbandId;
  if (!uid || (expectedWristbandId !== null && (typeof expectedWristbandId !== 'string' || !expectedWristbandId.trim() || expectedWristbandId.length > 64))) {
    throw { status: 400, message: 'Faça a leitura da nova TAG NFC para confirmar o lançamento.' };
  }

  const product = productMap.get(tagLines[0].productId);
  if (product.kind !== 'ADDITIONAL' || !product.isAvailable || product.isDraft || product.price === null) {
    throw { status: 409, message: 'A TAG NFC não está liberada no Cardápio.' };
  }
  const priceCents = Math.round(Number(product.price) * 100);
  if (!Number.isSafeInteger(priceCents) || priceCents < 0 || tagReplacement.expectedPriceCents !== priceCents) {
    throw { status: 409, message: 'O preço da TAG NFC mudou. Confira o Cardápio antes de confirmar novamente.' };
  }
  return { uid, expectedWristbandId, priceCents };
}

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
    select: { id: true, shiftId: true, wristbandId: true, consumptionBlocked: true, clientAccount: { select: blockFields }, player: { select: blockFields } }
  });
  if (!checkIn) throw { status: 404, message: 'Comanda ativa não encontrada.' };
  if (checkIn.consumptionBlocked || hasActiveBlock(checkIn.clientAccount) || hasActiveBlock(checkIn.player)) {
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
