import prisma from '../config/db.js';
import {
  dispatchNotification,
  formatNotificationRecord
} from '../services/notification.service.js';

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

    return res.json({
      notifications: rows.map(formatNotificationRecord),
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