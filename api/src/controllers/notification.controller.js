import prisma from '../config/db.js';
import { syncCashLimitAlert } from '../services/cashLimitAlert.service.js';
import { readMoney, resolveCheckoutVoidTarget } from '../services/financialIntegrity.service.js';
import { RETURN_BLOCK_APPROVAL, applyReturnBlockTx, persistReturnBlockOutcomeTx, requireReturnBlockReviewer } from '../services/returnBlockReview.service.js';
import { CLIENT_BLOCK_APPROVAL, CLIENT_BLOCK_RESULT } from '../services/clientBlockReview.service.js';
import {
  dispatchNotification,
  dispatchApprovalRequest,
  formatNotificationRecord
} from '../services/notification.service.js';

function formatCurrencyBrl(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function formatCompanyInfo(settings, unitName) {
  return {
    name: settings?.companyName || unitName || 'Vórtice Club',
    cnpj: settings?.cnpj || '',
    address: settings?.address || '',
    phone: settings?.contactPhone || ''
  };
}

function formatMovement(mov) {
  return {
    id: mov.id,
    kind: mov.kind,
    amount: parseFloat(mov.amount),
    reason: mov.reason || '',
    fiscalNumber: mov.fiscalNumber || '',
    supplier: mov.supplier || '',
    occurredAt: mov.occurredAt,
    actorName: mov.actor?.name || ''
  };
}

function formatApprovalSummary(notif) {
  const meta = notif.metadata && typeof notif.metadata === 'object' ? notif.metadata : {};
  return {
    id: notif.id,
    approvalType: meta.approvalType || null,
    approvalStatus: meta.approvalStatus || (notif.confirmedAt ? 'APPROVED' : 'PENDING'),
    title: notif.title,
    body: notif.body,
    payload: meta.payload || {},
    createdAt: notif.createdAt.toISOString(),
    decidedAt: notif.confirmedAt ? notif.confirmedAt.toISOString() : null,
    decidedByName: notif.confirmedBy?.name || meta.decidedByName || null,
    decisionNote: meta.decisionNote || null,
    consumedByCheckoutId: meta.consumedByCheckoutId || null,
    createdMovementId: meta.createdMovementId || null
  };
}

export const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = Math.min(100, Math.max(10, parseInt(req.query.limit, 10) || 40));

    const [rows, totalUnread, pendingConfirmations] = await Promise.all([
      prisma.notificationRecipient.findMany({
        where: { userId },
        include: {
          notification: {
            include: {
              createdBy: { select: { name: true } },
              confirmedBy: { select: { name: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: limit
      }),
      prisma.notificationRecipient.count({
        where: { userId, readAt: null }
      }),
      prisma.notificationRecipient.count({
        where: {
          userId,
          notification: {
            requiresConfirmation: true,
            confirmedAt: null
          }
        }
      })
    ]);

    const feedbackIds = rows.flatMap(({ notification }) => notification.metadata?.type === CLIENT_BLOCK_RESULT && notification.metadata.incidentId ? [notification.metadata.incidentId] : []);
    const feedback = feedbackIds.length ? await prisma.incident.findMany({
      where: { id: { in: feedbackIds }, userId, unitId: req.user.unitId, feedbackRequestedAt: { not: null } }, select: { id: true }
    }) : [];
    const feedbackSent = new Set(feedback.map(({ id }) => id));
    const notices = rows.map((row) => {
      const record = formatNotificationRecord(row);
      return record.metadata?.type === CLIENT_BLOCK_RESULT
        ? { ...record, metadata: { ...record.metadata, feedbackSent: feedbackSent.has(record.metadata.incidentId) } }
        : record;
    });
    return res.json({
      notifications: notices,
      totalUnread,
      pendingConfirmations
    });
  } catch (error) {
    console.error('Erro ao buscar notificações:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar notificações.' });
  }
};

export const markNotificationRead = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id: notificationId } = req.params;

    const existing = await prisma.notificationRecipient.findUnique({
      where: {
        notificationId_userId: {
          notificationId,
          userId
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Notificação não encontrada.' });
    }

    if (!existing.readAt) {
      await prisma.notificationRecipient.update({
        where: { id: existing.id },
        data: { readAt: new Date() }
      });
    }

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao marcar notificação como lida:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar notificação.' });
  }
};

export const markAllNotificationsRead = async (req, res) => {
  try {
    const userId = req.user.id;

    await prisma.notificationRecipient.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() }
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao marcar todas as notificações como lidas:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar notificações.' });
  }
};

export const confirmNotification = async (req, res) => {
  try {
    const actor = req.user;
    const { id: notificationId } = req.params;

    const recipient = await prisma.notificationRecipient.findUnique({
      where: {
        notificationId_userId: {
          notificationId,
          userId: actor.id
        }
      },
      include: {
        notification: {
          include: {
            recipients: { select: { userId: true } }
          }
        }
      }
    });

    if (!recipient) {
      return res.status(404).json({ error: 'Notificação não encontrada.' });
    }

    const notif = recipient.notification;
    if (!notif.requiresConfirmation) {
      return res.status(400).json({ error: 'Esta notificação não requer confirmação.' });
    }

    if (notif.metadata?.isApprovalRequest) {
      if (notif.metadata.approvalType === RETURN_BLOCK_APPROVAL) {
        return res.status(400).json({ error: 'Use Aprovar ou Recusar para registrar a decisão da Gerência.' });
      }
      req.body = { ...(req.body || {}), decision: 'APPROVED' };
      return decideApprovalRequest(req, res);
    }

    if (notif.confirmedAt) {
      return res.status(409).json({ error: 'Este comprovante já foi confirmado anteriormente.' });
    }

    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const n = await tx.notification.update({
        where: { id: notif.id },
        data: {
          confirmedById: actor.id,
          confirmedAt: now
        },
        include: {
          createdBy: { select: { name: true } },
          confirmedBy: { select: { name: true } }
        }
      });

      await tx.notificationRecipient.update({
        where: { id: recipient.id },
        data: { readAt: now }
      });

      await tx.auditEvent.create({
        data: {
          unitId: notif.unitId || actor.unitId,
          actorId: actor.id,
          action: 'NOTIFICATION_CONFIRMED',
          entityType: 'Notification',
          entityId: notif.id,
          details: {
            category: notif.category,
            title: notif.title,
            metadata: notif.metadata
          }
        }
      });

      return n;
    });

    const io = req.app.get('io');
    if (io?.toUser) {
      for (const rec of notif.recipients) {
        io.toUser(rec.userId, 'notification_updated', {
          notificationId: notif.id,
          confirmedAt: now.toISOString(),
          confirmedByName: actor.name
        });
      }
    }

    return res.json({
      success: true,
      confirmedAt: now.toISOString(),
      confirmedByName: updated.confirmedBy?.name || actor.name
    });
  } catch (error) {
    console.error('Erro ao confirmar comprovante:', error);
    return res.status(500).json({ error: 'Erro interno ao confirmar comprovante.' });
  }
};

export const createApprovalRequest = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const body = req.body || {};
    const approvalType = String(body.approvalType || '').trim().toUpperCase();
    const io = req.app.get('io');
    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);

    if (approvalType === 'CHECKOUT_VOID_ITEM') {
      const checkInId = String(body.checkInId || '').trim();
      const targetKey = String(body.targetKey || '').trim().slice(0, 120);

      const cleanReason = String(body.reason || '').trim().slice(0, 240);

      if (!checkInId || !targetKey) {
        return res.status(400).json({ error: 'Dados do item para estorno inválidos.' });
      }

      const checkIn = await prisma.checkIn.findFirst({
        where: { id: checkInId, status: 'OPEN', shift: { unitId } },
        include: {
          player: { select: { nickname: true } },
          locker: { include: { tier: true } },
          checkInEventRecords: {
            where: { kind: 'REOPENED' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true }
          },
          orders: {
            where: { status: 'UNPAID' },
            include: { items: { where: { voidedAt: null } } }
          }
        }
      });

      if (!checkIn) {
        return res.status(404).json({ error: 'Comanda aberta não encontrada.' });
      }

      const settings = await prisma.unitSettings.findUnique({ where: { unitId } });
      const { amount: parsedAmount, label: itemLabel } = resolveCheckoutVoidTarget(checkIn, targetKey, settings);

      const recentRequests = await prisma.notification.findMany({
        where: {
          unitId,
          createdById: actor.id,
          requiresConfirmation: true,
          createdAt: { gte: twelveHoursAgo }
        },
        include: { confirmedBy: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40
      });

      const matching = recentRequests.find((n) => {
        const meta = n.metadata || {};
        return (
          meta.isApprovalRequest &&
          meta.approvalType === 'CHECKOUT_VOID_ITEM' &&
          meta.payload?.checkInId === checkInId &&
          meta.payload?.targetKey === targetKey &&
          Math.round(Number(meta.payload?.amount) * 100) === Math.round(parsedAmount * 100) &&
          !meta.consumedByCheckoutId &&
          meta.approvalStatus !== 'REJECTED'
        );
      });

      if (matching) {
        const summary = formatApprovalSummary(matching);
        return res.status(200).json({
          success: true,
          alreadyApproved: summary.approvalStatus === 'APPROVED',
          alreadyPending: summary.approvalStatus === 'PENDING',
          approval: summary
        });
      }

      const guestName = checkIn.player?.nickname || 'Cliente';
      const approval = await dispatchApprovalRequest({
        io,
        unitId,
        category: 'SECURITY',
        approvalType: 'CHECKOUT_VOID_ITEM',
        title: `Aprovar Estorno · ${formatCurrencyBrl(parsedAmount)}`,
        body: `${actor.name} solicitou riscar "${itemLabel}" (${formatCurrencyBrl(parsedAmount)}) da comanda ${checkIn.comandaCode} (${guestName}).${cleanReason ? ` Motivo: ${cleanReason}` : ''}`,
        payload: {
          checkInId,
          comandaCode: checkIn.comandaCode,
          guestName,
          targetKey,
          itemLabel,
          amount: parsedAmount,
          reason: cleanReason || null
        },
        actor
      });

      return res.status(202).json({
        success: true,
        pendingApproval: true,
        approval
      });
    }

    if (approvalType === 'CHECKOUT_MIXED_DISCOUNT') {
      const rawIds = Array.isArray(body.checkInIds) ? body.checkInIds : [];
      const checkInIds = [...new Set(rawIds.map((id) => String(id || '').trim()).filter(Boolean))].sort();
      const parsedAmount = readMoney(body.amount, { positive: true });
      const cleanReason = String(body.reason || '').trim().slice(0, 240);

      if (checkInIds.length === 0 || checkInIds.length > 4) {
        return res.status(400).json({ error: 'Vincule ao menos uma comanda válida para solicitar desconto.' });
      }

      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1000000) {
        return res.status(400).json({ error: 'Informe um valor de desconto válido maior que zero.' });
      }

      const dbCheckIns = await prisma.checkIn.findMany({
        where: { id: { in: checkInIds }, status: 'OPEN', shift: { unitId } },
        include: { player: { select: { nickname: true } } }
      });

      if (dbCheckIns.length !== checkInIds.length) {
        return res.status(404).json({ error: 'Uma ou mais comandas vinculadas não estão mais abertas.' });
      }

      const comandaCodes = dbCheckIns.map((ci) => ci.comandaCode);
      const guestNames = dbCheckIns.map((ci) => ci.player?.nickname || 'Cliente');

      const approval = await dispatchApprovalRequest({
        io,
        unitId,
        category: 'PRICING',
        approvalType: 'CHECKOUT_MIXED_DISCOUNT',
        title: `Aprovar Desconto · ${formatCurrencyBrl(parsedAmount)}`,
        body: `${actor.name} solicitou desconto de ${formatCurrencyBrl(parsedAmount)} no pagamento misto da(s) comanda(s) ${comandaCodes.join(', ')} (${guestNames.join(', ')}).${cleanReason ? ` Motivo: ${cleanReason}` : ''}`,
        payload: {
          checkInIds,
          comandaCodes,
          guestNames,
          amount: parsedAmount,
          reason: cleanReason || null
        },
        actor
      });

      return res.status(202).json({
        success: true,
        pendingApproval: true,
        approval
      });
    }

    return res.status(400).json({ error: 'Tipo de solicitação de aprovação inválido.' });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao criar solicitação de aprovação:', error);
    return res.status(500).json({ error: 'Erro interno ao enviar solicitação de aprovação.' });
  }
};

export const getMyApprovalRequests = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const approvalType = String(req.query.type || '').trim().toUpperCase();
    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);

    const rows = await prisma.notification.findMany({
      where: {
        unitId,
        createdById: actorId,
        requiresConfirmation: true,
        createdAt: { gte: twelveHoursAgo }
      },
      include: {
        confirmedBy: { select: { name: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 60
    });

    const approvals = rows
      .filter((n) => n.metadata?.isApprovalRequest)
      .filter((n) => !approvalType || n.metadata?.approvalType === approvalType)
      .map(formatApprovalSummary);

    return res.json({ approvals });
  } catch (error) {
    console.error('Erro ao listar solicitações de aprovação:', error);
    return res.status(500).json({ error: 'Erro interno ao listar solicitações.' });
  }
};

export const decideApprovalRequest = async (req, res) => {
  try {
    const actor = req.user;
    const { id: notificationId } = req.params;
    const decision = String(req.body?.decision || '').trim().toUpperCase();
    const cleanNote = String(req.body?.note || '').trim().slice(0, 240);

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return res.status(400).json({ error: 'Decisão inválida. Informe APPROVED ou REJECTED.' });
    }

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const notif = await tx.notification.findUnique({
        where: { id: notificationId },
        include: {
          createdBy: { select: { id: true, name: true } },
          recipients: { select: { userId: true } }
        }
      });

      if (!notif || !notif.metadata?.isApprovalRequest) {
        throw { status: 404, message: 'Solicitação de aprovação não encontrada.' };
      }

      if (notif.metadata.approvalType === CLIENT_BLOCK_APPROVAL) {
        throw { status: 400, message: 'Abra os detalhes da ocorrência para decidir.' };
      }

      if (actor.role !== 'DEVELOPER' && notif.unitId !== actor.unitId) {
        throw { status: 403, message: 'Permissão negada para responder solicitações de outra unidade.' };
      }

      if (notif.confirmedAt) {
        throw { status: 409, message: 'Esta solicitação já foi respondida anteriormente.' };
      }

      if (notif.createdById === actor.id && actor.role !== 'DEVELOPER') {
        throw { status: 403, message: 'Você não pode aprovar a própria solicitação.' };
      }

      const currentMeta = notif.metadata && typeof notif.metadata === 'object' ? notif.metadata : {};
      const payload = currentMeta.payload || {};
      const targetUnitId = notif.unitId || actor.unitId;
      const isReturnBlock = currentMeta.approvalType === RETURN_BLOCK_APPROVAL;
      if (isReturnBlock) requireReturnBlockReviewer(actor, notif);

      let createdMovement = null;
      let shiftShortCode = null;
      let company = null;

      if (decision === 'APPROVED' && currentMeta.approvalType === 'CASH_MOVEMENT_APPROVAL') {
        const shiftId = String(payload.shiftId || '').trim();
        const kind = String(payload.kind || '').trim();
        const amount = Number(parseFloat(payload.amount).toFixed(2));
        const requesterId = notif.createdById || actor.id;

        const lockedShifts = await tx.$queryRaw`
          SELECT \`id\`, \`status\`
          FROM \`Shift\`
          WHERE \`id\` = ${shiftId}
            AND \`unitId\` = ${targetUnitId}
            AND \`status\` = 'OPEN'
          LIMIT 1
          FOR UPDATE
        `;

        const lockedShift = lockedShifts[0];
        if (!lockedShift || lockedShift.status !== 'OPEN') {
          throw { status: 409, message: 'O caixa desta solicitação já foi encerrado.' };
        }

        const [settings, unit] = await Promise.all([
          tx.unitSettings.findUnique({ where: { unitId: targetUnitId } }),
          tx.unit.findUnique({ where: { id: targetUnitId }, select: { name: true } })
        ]);

        createdMovement = await tx.cashMovement.create({
          data: {
            shiftId: lockedShift.id,
            actorId: requesterId,
            kind,
            amount,
            reason: payload.reason || null,
            fiscalNumber: payload.fiscalNumber || null,
            supplier: payload.supplier || null
          },
          include: {
            actor: { select: { id: true, name: true } }
          }
        });

        await tx.auditEvent.create({
          data: {
            unitId: targetUnitId,
            actorId: requesterId,
            action: 'CASH_MOVEMENT_CREATED',
            entityType: 'CashMovement',
            entityId: createdMovement.id,
            details: {
              shiftId: lockedShift.id,
              kind,
              amount,
              reason: payload.reason || null,
              approvedById: actor.id,
              approvalNotificationId: notif.id
            }
          }
        });

        shiftShortCode = lockedShift.id.slice(0, 8).toUpperCase();
        company = formatCompanyInfo(settings, unit?.name);
      }

      const nextMeta = {
        ...currentMeta,
        approvalStatus: decision,
        decidedById: actor.id,
        decidedByName: actor.name,
        decidedAt: now.toISOString(),
        decisionNote: cleanNote || null,
        ...(createdMovement ? { createdMovementId: createdMovement.id } : {})
      };

      const claimed = await tx.notification.updateMany({
        where: { id: notif.id, confirmedAt: null },
        data: {
          confirmedById: actor.id,
          confirmedAt: now,
          metadata: nextMeta
        }
      });

      if (claimed.count !== 1) {
        throw { status: 409, message: 'Esta solicitação já foi respondida por outro gestor.' };
      }

      if (isReturnBlock && decision === 'APPROVED') {
        await applyReturnBlockTx(tx, { actor, notification: notif, now: new Date() });
      }
      const returnBlockOutcome = isReturnBlock
        ? await persistReturnBlockOutcomeTx(tx, { actor, notification: notif, decision }) : null;

      await tx.notificationRecipient.updateMany({
        where: { notificationId: notif.id, userId: actor.id, readAt: null },
        data: { readAt: now }
      });

      await tx.auditEvent.create({
        data: {
          unitId: targetUnitId,
          actorId: actor.id,
          action: decision === 'APPROVED' ? 'APPROVAL_APPROVED' : 'APPROVAL_REJECTED',
          entityType: 'Notification',
          entityId: notif.id,
          details: {
            approvalType: currentMeta.approvalType,
            requestedById: notif.createdById,
            decision,
            decisionNote: cleanNote || null,
            payload
          }
        }
      });

      return {
        notif,
        targetUnitId,
        approvalType: currentMeta.approvalType,
        returnBlockOutcome,
        payload,
        createdMovement: createdMovement ? formatMovement(createdMovement) : null,
        shiftId: payload.shiftId || null,
        shiftShortCode,
        company
      };
    });

    const io = req.app.get('io');
    if (io?.toUser) {
      for (const rec of result.notif.recipients) {
        io.toUser(rec.userId, 'notification_updated', {
          notificationId: result.notif.id,
          confirmedAt: now.toISOString(),
          confirmedByName: actor.name,
          approvalStatus: decision
        });
      }

      if (result.notif.createdById) {
        io.toUser(result.notif.createdById, 'approval_resolved', {
          approvalId: result.notif.id,
          approvalType: result.approvalType,
          decision,
          title: result.notif.title,
          decidedByName: actor.name,
          decidedAt: now.toISOString(),
          decisionNote: cleanNote || null,
          payload: result.payload,
          movement: result.createdMovement,
          shiftShortCode: result.shiftShortCode,
          company: result.company
        });
      }
    }

    if (io?.toUser && result.returnBlockOutcome) {
      for (const recipient of result.returnBlockOutcome.recipients) {
        io.toUser(recipient.userId, 'notification_new', {
          notification: formatNotificationRecord({ ...recipient, notification: result.returnBlockOutcome })
        });
      }
    }

    if (io && result.returnBlockOutcome && decision === 'APPROVED') {
      if (io.toUnit) io.toUnit(result.targetUnitId, 'returns_updated', { unitId: result.targetUnitId });
      else io.emit('returns_updated', { unitId: result.targetUnitId });
    }

    if (result.createdMovement) await syncCashLimitAlert({io,unitId:result.targetUnitId,shiftId:result.shiftId});
    if (io && result.createdMovement) {
      io.emit('cash_movements_updated', {
        unitId: result.targetUnitId,
        shiftId: result.shiftId
      });
    }

    return res.json({
      success: true,
      decision,
      confirmedAt: now.toISOString(),
      confirmedByName: actor.name,
      movement: result.createdMovement
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao responder solicitação de aprovação:', error);
    return res.status(500).json({ error: 'Erro interno ao processar aprovação.' });
  }
};

export const getDevReleaseNotes = async (_req, res) => {
  try {
    const notes = await prisma.notification.findMany({
      where: { category: 'SYSTEM_UPDATE' },
      include: {
        createdBy: { select: { name: true } },
        unit: { select: { name: true } },
        _count: { select: { recipients: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 30
    });

    return res.json(
      notes.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        severity: n.severity,
        version: n.metadata?.version || '',
        scope: n.unitId ? 'unit' : 'all',
        unitName: n.unit?.name || 'Todas as Unidades',
        targetRoles: n.metadata?.targetRoles || [],
        recipientsCount: n._count?.recipients ?? 0,
        createdByName: n.createdBy?.name || 'DEV',
        createdAt: n.createdAt.toISOString()
      }))
    );
  } catch (error) {
    console.error('Erro ao listar notas de atualização:', error);
    return res.status(500).json({ error: 'Erro interno ao listar notas de atualização.' });
  }
};

export const publishDevReleaseNote = async (req, res) => {
  try {
    const actor = req.user;
    const {
      version = '',
      title,
      body,
      scope = 'all',
      severity = 'RELEASE',
      targetRoles = []
    } = req.body;

    const cleanTitle = String(title || '').trim();
    const cleanBody = String(body || '').trim();
    const cleanVersion = String(version || '').trim();

    if (!cleanTitle || !cleanBody) {
      return res.status(400).json({ error: 'Título e descrição da atualização são obrigatórios.' });
    }

    const allowedSeverities = ['INFO', 'WARNING', 'RELEASE'];
    const safeSeverity = allowedSeverities.includes(severity) ? severity : 'RELEASE';
    const isGlobal = scope === 'all';
    const rolesList = Array.isArray(targetRoles) && targetRoles.length > 0
      ? targetRoles
      : ['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'];

    const fullTitle = cleanVersion ? `${cleanVersion} · ${cleanTitle}` : cleanTitle;
    const io = req.app.get('io');

    const created = await dispatchNotification({
      io,
      unitId: isGlobal ? null : actor.unitId,
      category: 'SYSTEM_UPDATE',
      severity: safeSeverity,
      title: fullTitle,
      body: cleanBody,
      metadata: {
        version: cleanVersion,
        scope: isGlobal ? 'all' : 'unit',
        targetRoles: rolesList
      },
      createdById: actor.id,
      targetRoles: rolesList,
      globalScope: isGlobal
    });

    await prisma.auditEvent.create({
      data: {
        unitId: actor.unitId,
        actorId: actor.id,
        action: 'DEV_RELEASE_NOTE_PUBLISHED',
        entityType: 'Notification',
        entityId: created?.id || null,
        details: { version: cleanVersion, title: cleanTitle, scope }
      }
    });

    return res.status(201).json({
      success: true,
      notificationId: created?.id || null
    });
  } catch (error) {
    console.error('Erro ao publicar nota de atualização:', error);
    return res.status(500).json({ error: 'Erro interno ao publicar nota de atualização.' });
  }
};
