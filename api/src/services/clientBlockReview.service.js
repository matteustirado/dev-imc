import { blockExpiration, noActiveBlockWhere, parseBlockDuration } from './clientBlockValidity.service.js';

export const CLIENT_BLOCK_APPROVAL = 'CLIENT_BLOCK_INCIDENT';
export const CLIENT_BLOCK_RESULT = 'CLIENT_BLOCK_RESULT';
export const CLIENT_BLOCK_FEEDBACK = 'CLIENT_BLOCK_FEEDBACK';
export const CLIENT_BLOCK_ROLES = ['SUPERVISOR', 'ADMIN'];
const CLIENT_BLOCK_REQUESTERS = new Set([...CLIENT_BLOCK_ROLES, 'DEVELOPER']);
export const CLIENT_BLOCK_MANAGER = 'ADMIN';

export function canSubmitClientBlock(actor) {
  return Boolean(actor?.unitId && actor.effectiveRole !== 'SYSTEM' && CLIENT_BLOCK_REQUESTERS.has(actor.role));
}

export function clientBlockManagersWhere({ unitId, id }) {
  return { unitId, isActive: true, role: CLIENT_BLOCK_MANAGER, id: { not: id } };
}

export const INCIDENT_KINDS = ['SAFETY', 'CONDUCT', 'RULES', 'OTHER'];
const PUBLIC_BLOCK_REASON = 'Bloqueio aprovado pela gerência.';

export function canReviewClientBlock(actor, incident, recipientIds) {
  return Boolean(actor?.unitId && actor.unitId === incident?.unitId &&
    actor.role === CLIENT_BLOCK_MANAGER &&
    actor.id !== incident.userId && recipientIds.includes(actor.id));
}

export function canRequestClientBlockFeedback(actor, incident) {
  return Boolean(actor?.unitId && actor.unitId === incident?.unitId &&
    actor.id === incident.userId && ['APPROVED', 'REJECTED'].includes(incident.reviewStatus));
}

export function parseClientBlockReport(body, now = new Date()) {
  const clean = (field) => typeof body[field] === 'string' ? body[field].trim() : '';
  const reason = clean('reason');
  const blockDurationDays = parseBlockDuration(body.blockDurationDays);
  const location = clean('location');
  const report = clean('report');
  const actionTaken = clean('actionTaken');
  const incidentKind = clean('incidentKind');
  const occurredAt = new Date(clean('occurredAt'));
  if (!reason || reason.length > 160 || !location || location.length > 120 ||
    report.length < 10 || report.length > 1800 || actionTaken.length > 180 ||
    !INCIDENT_KINDS.includes(incidentKind) || !Number.isFinite(occurredAt.getTime()) ||
    occurredAt.getTime() > now.getTime() + 5 * 60_000) {
    throw { status: 400, message: 'Confira motivo, tipo, local, data e relato da ocorrência.' };
  }
  return { blockReason: reason, location, report, actionTaken: actionTaken || null, incidentKind, occurredAt, blockDurationDays };
}

export async function reviewClientBlockTx(tx, { actor, incident, notification, decision, note, now }) {
  if (!canReviewClientBlock(actor, incident, notification.recipients.map(({ userId }) => userId))) {
    throw { status: 404, message: 'Solicitação não encontrada.' };
  }
  const blockExpiresAt = decision === 'APPROVED' ? blockExpiration(incident.blockDurationDays, now) : null;
  const claimed = await tx.incident.updateMany({
    where: { id: incident.id, unitId: actor.unitId, reviewStatus: 'PENDING' },
    data: {
      reviewStatus: decision,
      reviewNote: note || null,
      reviewedAt: now,
      reviewedById: actor.id,
      pendingKey: null,
      isBlock: decision === 'APPROVED',
      blockExpiresAt
    }
  });
  if (claimed.count !== 1) throw { status: 409, message: 'Esta solicitação já foi respondida.' };

  if (decision === 'APPROVED' && incident.subjectClientAccountId) {
    const result = await tx.clientAccount.updateMany({
      where: { id: incident.subjectClientAccountId, unitId: actor.unitId, ...noActiveBlockWhere(now) },
      data: { isBlocked: true, blockReason: PUBLIC_BLOCK_REASON, blockedAt: now, blockedById: actor.id, blockExpiresAt }
    });
    if (result.count !== 1) throw { status: 409, message: 'A conta foi alterada ou já está bloqueada. Confira o cadastro.' };
  } else if (decision === 'APPROVED') {
    const visit = await tx.checkIn.findFirst({
      where: { id: incident.checkInId, playerId: incident.playerId, clientAccountId: null, shift: { unitId: actor.unitId } },
      select: { id: true, shiftId: true, status: true, playerId: true, consumptionBlocked: true }
    });
    if (!visit) throw { status: 409, message: 'A comanda identificada não está mais disponível.' };
    const blocked = await tx.player.updateMany({
      where: { id: visit.playerId, ...noActiveBlockWhere(now) },
      data: { isBlocked: true, blockReason: PUBLIC_BLOCK_REASON, blockExpiresAt }
    });
    if (blocked.count !== 1) throw { status: 409, message: 'Esse visitante já está bloqueado nesta visita.' };
    if (visit.status === 'OPEN' && !visit.consumptionBlocked) await tx.checkInEvent.create({
      data: { checkInId: visit.id, shiftId: visit.shiftId, actorId: actor.id, kind: 'CONSUMPTION_BLOCKED', note: PUBLIC_BLOCK_REASON }
    });
  }

  const n = await tx.notification.update({
    where: { id: notification.id },
    data: {
      confirmedAt: now, confirmedById: actor.id,
      metadata: { ...notification.metadata, approvalStatus: decision }
    }
  });
  await tx.notificationRecipient.updateMany({
    where: { notificationId: n.id, userId: actor.id, readAt: null },
    data: { readAt: now }
  });
  await tx.auditEvent.create({
    data: {
      unitId: actor.unitId, actorId: actor.id,
      action: decision === 'APPROVED' ? 'CLIENT_BLOCK_APPROVED' : 'CLIENT_BLOCK_REJECTED',
      entityType: 'Incident', entityId: incident.id,
      details: {
        subjectClientAccountId: incident.subjectClientAccountId, checkInId: incident.checkInId,
        blockDurationDays: incident.blockDurationDays ?? null, blockExpiresAt: blockExpiresAt?.toISOString() ?? null
      }
    }
  });
  return tx.notification.create({
    data: {
      unitId: actor.unitId, category: 'SECURITY', severity: 'INFO',
      title: 'Resposta à solicitação de bloqueio',
      body: decision === 'APPROVED' ? 'Sua solicitação de bloqueio foi aprovada.' : 'Sua solicitação de bloqueio foi recusada.',
      createdById: actor.id,
      metadata: { type: CLIENT_BLOCK_RESULT, incidentId: incident.id, decision },
      recipients: { create: { userId: incident.userId } }
    },
    include: { recipients: true, createdBy: { select: { name: true } } }
  });
}
