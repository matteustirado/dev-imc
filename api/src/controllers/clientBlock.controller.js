import sharp from 'sharp';
import { blockFields, hasActiveBlock } from '../services/clientBlockValidity.service.js';
import { guestBlockWhere, guestBlockView } from '../services/guestBlockList.service.js';
import prisma from '../config/db.js';
import { listClientBlockHistory } from '../services/clientBlockHistory.service.js';
import { formatNotificationRecord } from '../services/notification.service.js';
import {
  CLIENT_BLOCK_APPROVAL, CLIENT_BLOCK_RESULT, CLIENT_BLOCK_FEEDBACK, CLIENT_BLOCK_ROLES,
  clientBlockManagersWhere, canReviewClientBlock, canRequestClientBlockFeedback, parseClientBlockReport, reviewClientBlockTx
} from '../services/clientBlockReview.service.js';

const accountSelect = { id: true, fullName: true, username: true, ...blockFields };
const visitSelect = {
  id: true, comandaCode: true, clientAccount: { select: { ...accountSelect, unitId: true } },
  player: { select: { id: true, nickname: true, ...blockFields } }
};
const incidentSelect = {
  id: true, unitId: true, userId: true, subjectName: true, subjectUsername: true, subjectClientAccountId: true,
  incidentKind: true, blockReason: true, occurredAt: true, location: true, report: true, actionTaken: true,
  blockDurationDays: true, blockExpiresAt: true,
  reviewStatus: true, reviewedAt: true, reviewedById: true, reviewNote: true, feedbackRequestedAt: true,
  approvalNotificationId: true, checkInId: true, playerId: true
};
const notificationInclude = { createdBy: { select: { name: true } }, recipients: true };

function accountTarget(client, visit = null) {
  return { id: client.id, targetType: 'ACCOUNT', name: client.fullName, username: client.username,
    checkInId: visit?.id ?? null, comandaCode: visit?.comandaCode ?? null, alreadyBlocked: hasActiveBlock(client) };
}

function visitTarget(visit, unitId) {
  if (visit.clientAccount?.unitId === unitId) return accountTarget(visit.clientAccount, visit);
  if (visit.clientAccount) return null;
  return { id: visit.id, targetType: 'VISIT', name: visit.player.nickname || 'Cliente avulso',
    comandaCode: visit.comandaCode, checkInId: visit.id, playerId: visit.player.id, alreadyBlocked: hasActiveBlock(visit.player) };
}

function pushNotification(req, notice) {
  const io = req.app.get('io');
  if (!io?.toUser) return;
  for (const recipient of notice.recipients) {
    io.toUser(recipient.userId, 'notification_new', {
      notification: formatNotificationRecord({ ...recipient, notification: notice })
    });
  }
}

function replyError(res, error) {
  if (error.status) return res.status(error.status).json({ error: error.message });
  if (error.code === 'P2002' || error.code === 'P2034') {
    return res.status(409).json({ error: 'Já há uma solicitação em análise ou a ocorrência mudou. Atualize e confira.' });
  }
  console.error('Falha no fluxo de bloqueio:', error.code || error.name);
  return res.status(500).json({ error: 'Não foi possível concluir a operação de bloqueio.' });
}

async function encodePhoto(value) {
  if (!value) return null;
  const match = typeof value === 'string' && value.match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match || match[1].length > 470_000) throw { status: 400, message: 'Envie uma foto JPEG, PNG ou WebP de até 350 KB após compressão.' };
  try {
    const bytes = Buffer.from(match[1], 'base64');
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!jpeg && !png && !webp) throw new Error('Formato de imagem inválido.');
    return await sharp(bytes, { limitInputPixels: 8_000_000 })
      .rotate().resize(960, 960, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
  } catch {
    throw { status: 400, message: 'Não foi possível abrir a foto anexada.' };
  }
}

const guestCardSelect = { id: true, subjectName: true };
const guestDetailSelect = { ...guestCardSelect, occurredAt: true, reviewedAt: true, blockExpiresAt: true, checkIn: { select: { comandaCode: true } } };

async function listGuestBlockRecords(req, res, management) {
  const input = req.body?.query ?? '';
  const where = guestBlockWhere(req.user.unitId, input, new Date(), management ? 3 : 2);
  if (!where || (!management && !input.trim())) return res.json({ items: [], hasNext: false });
  const page = req.body?.page ?? 0;
  if (!Number.isInteger(page) || page < 0 || page > 1000 || (!management && page !== 0)) {
    return res.status(400).json({ error: 'Página inválida.' });
  }
  const limit = management ? 20 : 8;
  try {
    const rows = await prisma.incident.findMany({
      where, orderBy: [{ reviewedAt: 'desc' }, { id: 'desc' }], skip: page * limit, take: limit + 1,
      select: guestCardSelect
    });
    return res.json({
      items: rows.slice(0, limit).map(({ id, subjectName: name }) => ({ id, name })),
      hasNext: rows.length > limit && page < 1000
    });
  } catch (error) {
    return replyError(res, error);
  }
}

export const matchGuestBlocks = (req, res) => listGuestBlockRecords(req, res, false);
export const listGuestBlocks = (req, res) => listGuestBlockRecords(req, res, true);

export async function getGuestBlock(req, res) {
  const where = guestBlockWhere(req.user.unitId);
  const id = req.params.id;
  if (!where || typeof id !== 'string' || !id || id.length > 64) return res.status(404).json({ error: 'Bloqueio não encontrado.' });
  const showReason = CLIENT_BLOCK_ROLES.includes(req.user.effectiveRole ?? req.user.role);
  try {
    const row = await prisma.incident.findFirst({
      where: { ...where, id }, select: { ...guestDetailSelect, ...(showReason ? { blockReason: true } : {}) }
    });
    if (!row) return res.status(404).json({ error: 'Bloqueio não encontrado.' });
    return res.json(guestBlockView(row, showReason));
  } catch (error) {
    return replyError(res, error);
  }
}

export async function listClientBlockIncidents(req, res) {
  try {
    return res.json(await listClientBlockHistory(prisma, req.user, req.body));
  } catch (error) {
    return replyError(res, error);
  }
}
export async function lookupBlockSubject(req, res) {
  const { unitId } = req.user;
  const lookup = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const isNfc = req.body?.method === 'nfc';
  if (lookup.length < 3 || lookup.length > 80) return res.status(400).json({ error: 'Informe nome, @usuário, comanda ou leia a pulseira.' });
  try {
    if (isNfc) {
      const settings = await prisma.unitSettings.findUnique({ where: { unitId }, select: { nfcEnabled: true } });
      if (!settings?.nfcEnabled) return res.status(409).json({ error: 'NFC desativado na unidade.' });
      const uid = lookup.replace(/:/g, '').toUpperCase();
      const visit = await prisma.checkIn.findFirst({
        where: { status: 'OPEN', shift: { unitId }, wristband: { unitId, status: 'IN_USE', OR: [{ nfcUid: uid }, { number: uid }] } },
        select: visitSelect
      });
      const target = visit ? visitTarget(visit, unitId) : null;
      return res.json({ matches: target ? [target] : [] });
    }

    const exactUsername = lookup.replace(/^@+/, '').toLowerCase();
    const isUsername = lookup.startsWith('@');
    const [accounts, visits] = await Promise.all([
      prisma.clientAccount.findMany({
        where: { unitId, ...(isUsername ? { username: exactUsername } : {
          OR: [{ username: exactUsername }, { fullName: { contains: lookup } }]
        }) },
        select: accountSelect, take: 10, orderBy: { fullName: 'asc' }
      }),
      isUsername ? [] : prisma.checkIn.findMany({
        where: { shift: { unitId }, OR: [
          { comandaCode: lookup.toUpperCase() },
          { status: 'OPEN', player: { nickname: { contains: lookup } } }
        ] },
        select: visitSelect, take: 10, orderBy: { createdAt: 'desc' }
      })
    ]);
    const results = new Map(accounts.map((account) => ['ACCOUNT:' + account.id, accountTarget(account)]));
    for (const visit of visits) {
      const target = visitTarget(visit, unitId);
      if (target) results.set(target.targetType + ':' + target.id, target);
    }
    return res.json({ matches: Array.from(results.values()).slice(0, 12) });
  } catch (error) {
    return replyError(res, error);
  }
}

export async function createClientBlock(req, res) {
  const actor = req.user;
  const body = req.body || {};
  const { unitId } = actor;
  try {
    const report = parseClientBlockReport(body);
    const id = typeof body.targetId === 'string' ? body.targetId.trim() : '';
    if (!id || id.length > 64 || !['ACCOUNT', 'VISIT'].includes(body.targetType)) {
      throw { status: 400, message: 'Selecione uma conta ou comanda para identificar o cliente.' };
    }
    const photo = await encodePhoto(body.photo);
    const outcome = await prisma.$transaction(async (tx) => {
      let target = null;
      if (body.targetType === 'ACCOUNT') {
        const account = await tx.clientAccount.findFirst({ where: { id, unitId }, select: accountSelect });
        if (account) {
          const visit = typeof body.checkInId === 'string' && body.checkInId.length <= 64
            ? await tx.checkIn.findFirst({ where: { id: body.checkInId, clientAccountId: account.id, shift: { unitId } }, select: { id: true, comandaCode: true } })
            : null;
          target = accountTarget(account, visit);
        }
      } else {
        const visit = await tx.checkIn.findFirst({ where: { id, shift: { unitId } }, select: visitSelect });
        if (visit) target = visitTarget(visit, unitId);
      }
      if (!target) throw { status: 404, message: 'Cliente ou comanda não encontrado nesta unidade.' };
      if (target.alreadyBlocked) throw { status: 409, message: 'O cliente selecionado já está bloqueado.' };

      const approvers = await tx.user.findMany({
        where: clientBlockManagersWhere(actor),
        select: { id: true }
      });
      if (!approvers.length) throw { status: 409, message: 'Não há gerente ativo nesta unidade para revisar o pedido.' };

      const request = await tx.incident.create({
        data: {
          unitId, userId: actor.id, category: CLIENT_BLOCK_APPROVAL, reviewStatus: 'PENDING',
          checkInId: target.checkInId ?? null, playerId: target.playerId ?? null,
          subjectClientAccountId: target.targetType === 'ACCOUNT' ? target.id : null,
          subjectName: target.name, subjectUsername: target.username || null,
          pendingKey: unitId + ':' + target.targetType + ':' + target.id, attachment: photo, ...report
        },
        select: { id: true }
      });
      const notice = await tx.notification.create({
        data: {
          unitId, createdById: actor.id, category: 'SECURITY', severity: 'ACTION_REQUIRED',
          title: 'Solicitação de bloqueio de cliente',
          body: 'Uma ocorrência aguarda revisão. Abra os detalhes antes de decidir.',
          requiresConfirmation: true,
          metadata: { isApprovalRequest: true, approvalType: CLIENT_BLOCK_APPROVAL, approvalStatus: 'PENDING', incidentId: request.id },
          recipients: { create: approvers.map(({ id: userId }) => ({ userId })) }
        },
        include: notificationInclude
      });
      await tx.incident.update({ where: { id: request.id }, data: { approvalNotificationId: notice.id }, select: { id: true } });
      await tx.auditEvent.create({
        data: { actorId: actor.id, unitId, action: 'CLIENT_BLOCK_REQUESTED', entityType: 'Incident', entityId: request.id }
      });
      return { id: request.id, notice };
    });
    pushNotification(req, outcome.notice);
    return res.status(201).json({ id: outcome.id, status: 'PENDING' });
  } catch (error) {
    return replyError(res, error);
  }
}

async function loadReview(db, actor, id) {
  const incident = await db.incident.findFirst({
    where: { id, unitId: actor.unitId, category: CLIENT_BLOCK_APPROVAL }, select: incidentSelect
  });
  if (!incident?.approvalNotificationId) throw { status: 404, message: 'Solicitação não encontrada.' };
  const notification = await db.notification.findUnique({
    where: { id: incident.approvalNotificationId }, include: { recipients: { select: { userId: true } } }
  });
  if (!notification || !canReviewClientBlock(actor, incident, notification.recipients.map(({ userId }) => userId))) {
    throw { status: 404, message: 'Solicitação não encontrada.' };
  }
  return { incident, notification };
}

export async function getClientBlockDetail(req, res) {
  try {
    const { incident } = await loadReview(prisma, req.user, req.params.id);
    const hasPhoto = await prisma.incident.count({ where: { id: incident.id, unitId: req.user.unitId, attachment: { not: null } } });
    return res.json({
      name: incident.subjectName, username: incident.subjectUsername, account: Boolean(incident.subjectClientAccountId),
      kind: incident.incidentKind, reason: incident.blockReason, location: incident.location,
      occurredAt: incident.occurredAt, report: incident.report, measures: incident.actionTaken,
      status: incident.reviewStatus, note: incident.reviewNote, hasPhoto: Boolean(hasPhoto),
      blockDurationDays: incident.blockDurationDays, blockExpiresAt: incident.blockExpiresAt
    });
  } catch (error) {
    return replyError(res, error);
  }
}

export async function getClientBlockPhoto(req, res) {
  try {
    const { incident } = await loadReview(prisma, req.user, req.params.id);
    const photo = await prisma.incident.findFirst({ where: { id: incident.id, unitId: req.user.unitId }, select: { attachment: true } });
    if (!photo?.attachment) return res.status(404).json({ error: 'Foto não anexada.' });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.type('image/webp').send(Buffer.from(photo.attachment));
  } catch (error) {
    return replyError(res, error);
  }
}

export async function decideClientBlock(req, res) {
  const actor = req.user;
  const { decision } = req.body || {};
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!['APPROVED', 'REJECTED'].includes(decision) || note.length > 180) {
    return res.status(400).json({ error: 'Informe uma decisão válida e uma observação de até 180 caracteres.' });
  }
  try {
    const now = new Date();
    const { notice, incident, notification } = await prisma.$transaction(async (tx) => {
      const { incident, notification } = await loadReview(tx, actor, req.params.id);
      const notice = await reviewClientBlockTx(tx, { actor, incident, notification, decision, note, now });
      return { incident, notification, notice };
    });
    pushNotification(req, notice);
    const io = req.app.get('io');
    if (io?.toUser) for (const { userId } of notification.recipients) {
      io.toUser(userId, 'notification_updated', {
        notificationId: notification.id, confirmedAt: now.toISOString(), confirmedByName: actor.name, approvalStatus: decision
      });
    }
    if (decision === 'APPROVED' && io) {
      io.emit('clients_updated', { unitId: actor.unitId, ...(incident.subjectClientAccountId ? { clientId: incident.subjectClientAccountId } : {}) });
      io.emit('consumption_updated', { unitId: actor.unitId, checkInId: incident.checkInId });
      io.emit('returns_updated', { unitId: actor.unitId });
    }
    return res.json({ status: decision });
  } catch (error) {
    return replyError(res, error);
  }
}

export async function requestClientBlockFeedback(req, res) {
  const actor = req.user;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const incident = await tx.incident.findFirst({
        where: { id: req.params.id, unitId: actor.unitId, category: CLIENT_BLOCK_APPROVAL }, select: incidentSelect
      });
      if (!canRequestClientBlockFeedback(actor, incident)) throw { status: 404, message: 'Resposta não encontrada.' };
      if (incident.feedbackRequestedAt) return null;

      const where = clientBlockManagersWhere(actor);
      const reviewer = (incident.reviewedById && await tx.user.findFirst({
        where: { ...where, id: incident.reviewedById }, select: { id: true }
      })) || await tx.user.findFirst({
        where: { ...where, id: { not: actor.id } }, select: { id: true }, orderBy: { id: 'asc' }
      });
      if (!reviewer || reviewer.id === actor.id) throw { status: 409, message: 'Nenhum gestor ativo está disponível para receber o pedido.' };
      const changed = await tx.incident.updateMany({
        where: { id: incident.id, unitId: actor.unitId, userId: actor.id, feedbackRequestedAt: null },
        data: { feedbackRequestedAt: new Date() }
      });
      if (changed.count !== 1) return null;
      const notice = await tx.notification.create({
        data: {
          unitId: actor.unitId, category: 'SUPPORT', severity: 'INFO', createdById: actor.id,
          title: 'Pedido de feedback reservado',
          body: 'Um membro da equipe pediu uma conversa privada após a resposta a uma ocorrência. Procure a pessoa assim que possível.',
          metadata: { type: CLIENT_BLOCK_FEEDBACK, incidentId: incident.id }, recipients: { create: { userId: reviewer.id } }
        },
        include: notificationInclude
      });
      await tx.auditEvent.create({
        data: { actorId: actor.id, unitId: actor.unitId, entityType: 'Incident', entityId: incident.id, action: 'CLIENT_BLOCK_FEEDBACK_REQUESTED' }
      });
      return notice;
    });
    if (result) pushNotification(req, result);
    return res.json({ success: true });
  } catch (error) {
    return replyError(res, error);
  }
}
