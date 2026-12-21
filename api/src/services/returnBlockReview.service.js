import { claimCheckInReturn } from './admissionClaims.service.js';
import { clientBlockManagersWhere } from './clientBlockReview.service.js';
import { hasActiveBlock } from './clientBlockValidity.service.js';

export const RETURN_BLOCK_APPROVAL = 'RETURN_BLOCK_APPROVAL';

export const returnNoticeInclude = {
  createdBy: { select: { name: true } },
  confirmedBy: { select: { name: true } },
  recipients: true
};

function sameDate(value, expected) {
  return (value ? new Date(value).toISOString() : null) === expected;
}

export function readReturnBlockRequest(body) {
  const checkInId = typeof body?.checkInId === 'string' ? body.checkInId.trim() : '';
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!checkInId || checkInId.length > 64 || reason.length < 5 || reason.length > 240) {
    throw { status: 400, message: 'Selecione um retorno e informe uma justificativa de 5 a 240 caracteres.' };
  }
  return { checkInId, reason };
}

export async function createReturnBlockRequestTx(tx, { actor, checkInId, reason }) {
  const { id: actorId, unitId } = actor;
  const rows = await tx.$queryRaw`
    SELECT c.id FROM CheckIn c
    WHERE c.id = ${checkInId}
      AND EXISTS (SELECT 1 FROM Shift s WHERE s.id = c.shiftId AND s.unitId = ${unitId})
    FOR UPDATE
  `;
  if (!rows.length) throw { status: 404, message: 'Retorno não encontrado nesta unidade.' };

  const [visit, settings] = await Promise.all([
    tx.checkIn.findUnique({ where: { id: checkInId }, include: { player: true, clientAccount: true } }),
    tx.unitSettings.findUnique({ where: { unitId }, select: { returnsEnabled: true } })
  ]);
  const now = new Date();
  if (settings?.returnsEnabled === false || visit?.status !== 'CLOSED' || !visit.returnUntil ||
    visit.returnUntil <= now || hasActiveBlock(visit.player, now) || hasActiveBlock(visit.clientAccount, now)) {
    throw { status: 409, message: 'Este retorno não está mais disponível.' };
  }

  const checkoutAt = visit.checkoutAt?.toISOString() ?? null;
  const returnUntil = visit.returnUntil.toISOString();
  const pending = await tx.notification.findFirst({
    where: {
      unitId, requiresConfirmation: true, confirmedAt: null,
      AND: [
        { metadata: { path: '$.approvalType', equals: RETURN_BLOCK_APPROVAL } },
        { metadata: { path: '$.payload.checkInId', equals: checkInId } },
        { metadata: { path: '$.payload.returnUntil', equals: returnUntil } },
        ...(checkoutAt ? [{ metadata: { path: '$.payload.checkoutAt', equals: checkoutAt } }] : [])
      ]
    },
    select: { id: true }
  });
  if (pending) throw { status: 409, message: 'Este retorno já aguarda uma decisão da Gerência.' };

  const approvers = await tx.user.findMany({
    where: clientBlockManagersWhere(actor),
    select: { id: true }
  });
  if (!approvers.length) throw { status: 409, message: 'Não há outra conta de Gerência ativa nesta unidade para revisar o pedido.' };

  const notice = await tx.notification.create({
    data: {
      unitId, createdById: actorId, category: 'SECURITY', severity: 'ACTION_REQUIRED',
      title: 'Remoção de retorno',
      body: 'Um retorno aguarda revisão. Confira a justificativa antes de decidir.',
      requiresConfirmation: true,
      metadata: {
        isApprovalRequest: true, approvalStatus: 'PENDING', approvalType: RETURN_BLOCK_APPROVAL,
        payload: { checkInId, comandaCode: visit.comandaCode, guestName: visit.player?.nickname || 'Cliente', checkoutAt, returnUntil, reason }
      },
      recipients: { create: approvers.map(({ id: userId }) => ({ userId })) }
    },
    include: returnNoticeInclude
  });

  await tx.auditEvent.create({
    data: {
      unitId, actorId, action: 'RETURN_BLOCK_REQUESTED', entityType: 'CheckIn', entityId: checkInId,
      details: { notificationId: notice.id, reason, checkoutAt, returnUntil }
    }
  });
  return notice;
}

export function requireReturnBlockReviewer(actor, notification) {
  if (actor.role !== 'ADMIN' || actor.effectiveRole === 'SYSTEM' || !actor.unitId || actor.unitId !== notification.unitId ||
    actor.id === notification.createdById || !notification.recipients.some(({ userId }) => userId === actor.id)) {
    throw { status: 403, message: 'Somente a Gerência destinatária pode decidir esta solicitação.' };
  }
}

export async function applyReturnBlockTx(tx, { actor, notification, now }) {
  const { checkInId, checkoutAt, returnUntil } = notification.metadata.payload;
  const visit = await tx.checkIn.findFirst({ where: { id: checkInId, shift: { unitId: notification.unitId } } });
  if (!visit || visit.status !== 'CLOSED' || !sameDate(visit.checkoutAt, checkoutAt) ||
    !sameDate(visit.returnUntil, returnUntil) || !visit.returnUntil || visit.returnUntil <= now) {
    throw { status: 409, message: 'O retorno original não está mais disponível. Recuse a solicitação para encerrá-la.' };
  }

  await claimCheckInReturn(tx, { checkIn: visit, now, data: { returnUntil: null } });
  await tx.auditEvent.create({
    data: {
      unitId: notification.unitId, actorId: actor.id, action: 'RETURN_BLOCKED_SINGLE',
      entityType: 'CheckIn', entityId: visit.id,
      details: { comandaCode: visit.comandaCode, notificationId: notification.id, requestedById: notification.createdById }
    }
  });
}

export async function persistReturnBlockOutcomeTx(tx, { actor, notification, decision }) {
  return tx.notification.create({
    data: {
      unitId: notification.unitId, createdById: actor.id, category: 'SECURITY', severity: 'INFO',
      title: decision === 'APPROVED' ? 'Remoção de retorno aprovada' : 'Remoção de retorno recusada',
      body: `A Gerência ${decision === 'APPROVED' ? 'aprovou' : 'recusou'} a remoção do retorno da comanda ${notification.metadata.payload.comandaCode}.`,
      recipients: { create: { userId: notification.createdById } }
    },
    include: returnNoticeInclude
  });
}
