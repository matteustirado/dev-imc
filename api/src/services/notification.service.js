import prisma from '../config/db.js';
import { isSystemTerminalPosition } from '../utils/rbac.js';

export function isScheduleActiveNow(schedule, now = new Date()) {
  const normalized = String(schedule || '').trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.includes('integral')) return true;

  const hour = now.getHours();

  if (normalized.startsWith('turno 1')) return hour >= 9 && hour < 19;
  if (normalized.startsWith('turno 2')) return hour >= 13 && hour < 23;
  if (normalized.startsWith('turno 3')) return hour >= 19 || hour < 5;
  if (normalized.startsWith('turno 4')) return hour >= 23 || hour < 9;

  if (normalized === 'diurno') return hour >= 6 && hour < 18;
  if (normalized === 'noite') return hour >= 18;
  if (normalized === 'madrugada') return hour < 6;

  return false;
}

export function formatNotificationRecord(recipientRow) {
  const n = recipientRow.notification;
  const meta = n.metadata && typeof n.metadata === 'object' ? n.metadata : null;
  return {
    id: n.id,
    recipientId: recipientRow.id,
    unitId: n.unitId,
    category: n.category,
    severity: n.severity,
    title: n.title,
    body: n.body,
    metadata: meta,
    requiresConfirmation: Boolean(n.requiresConfirmation),
    isApprovalRequest: Boolean(meta?.isApprovalRequest),
    approvalType: meta?.approvalType || null,
    approvalStatus: meta?.approvalStatus || null,
    confirmedAt: n.confirmedAt ? n.confirmedAt.toISOString() : null,
    confirmedByName: n.confirmedBy?.name || null,
    createdByName: n.createdBy?.name || 'Sistema',
    createdAt: n.createdAt.toISOString(),
    readAt: recipientRow.readAt ? recipientRow.readAt.toISOString() : null,
    isRead: Boolean(recipientRow.readAt)
  };
}

export async function resolveOnlineApprovers({
  io,
  unitId,
  roles = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'],
  excludeUserId = null
}) {
  if (!unitId) return [];

  const onlineIds = io?.getOnlineUsers ? io.getOnlineUsers(unitId) : [];
  if (!Array.isArray(onlineIds) || onlineIds.length === 0) return [];

  const candidates = await prisma.user.findMany({
    where: {
      id: { in: onlineIds },
      isActive: true,
      role: { in: roles },
      OR: [
        { unitId },
        { role: 'DEVELOPER' }
      ]
    },
    select: {
      id: true,
      role: true,
      staffProfile: { select: { position: true } }
    }
  });

  return candidates
    .filter((u) => !isSystemTerminalPosition(u.role, u.staffProfile?.position))
    .filter((u) => !excludeUserId || u.id !== excludeUserId)
    .map((u) => u.id);
}

async function resolveRecipientIds({
  io,
  unitId = null,
  targetRoles = [],
  targetUserIds = [],
  matchShiftSupervisor = false,
  globalScope = false,
  excludeUserId = null
}) {
  const recipientSet = new Set();

  if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
    targetUserIds.forEach((id) => {
      if (id) recipientSet.add(id);
    });
  }

  if (matchShiftSupervisor && unitId) {
    const now = new Date();
    const onlineIds = new Set(io?.getOnlineUsers ? io.getOnlineUsers(unitId) : []);

    const supervisors = await prisma.user.findMany({
      where: {
        unitId,
        isActive: true,
        role: 'SUPERVISOR'
      },
      include: {
        staffProfile: { select: { schedule: true } }
      }
    });

    const matched = supervisors.filter((sup) => {
      const sched = sup.staffProfile?.schedule || '';
      return onlineIds.has(sup.id) || isScheduleActiveNow(sched, now);
    });

    if (matched.length > 0) {
      matched.forEach((u) => recipientSet.add(u.id));
    } else if (supervisors.length > 0) {
      supervisors.forEach((u) => recipientSet.add(u.id));
    } else {
      const fallbackAdmins = await prisma.user.findMany({
        where: {
          unitId,
          isActive: true,
          role: { in: ['SUPERVISOR', 'ADMIN'] }
        },
        select: { id: true }
      });
      fallbackAdmins.forEach((u) => recipientSet.add(u.id));
    }
  }

  if (globalScope) {
    const validRoles = Array.isArray(targetRoles) && targetRoles.length > 0
      ? targetRoles.filter((r) => r !== 'NONE')
      : ['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'];

    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: validRoles }
      },
      select: {
        id: true,
        role: true,
        staffProfile: { select: { position: true } }
      }
    });
    users
      .filter((u) => !isSystemTerminalPosition(u.role, u.staffProfile?.position))
      .forEach((u) => recipientSet.add(u.id));
  } else if (Array.isArray(targetRoles) && targetRoles.length > 0 && unitId) {
    const users = await prisma.user.findMany({
      where: {
        unitId,
        isActive: true,
        role: { in: targetRoles.filter((r) => r !== 'NONE') }
      },
      select: {
        id: true,
        role: true,
        staffProfile: { select: { position: true } }
      }
    });
    users
      .filter((u) => !isSystemTerminalPosition(u.role, u.staffProfile?.position))
      .forEach((u) => recipientSet.add(u.id));
  }

  if (excludeUserId && recipientSet.size > 1) {
    recipientSet.delete(excludeUserId);
  }

  return Array.from(recipientSet);
}

export async function dispatchNotification({
  io,
  unitId = null,
  category = 'SYSTEM_UPDATE',
  severity = 'INFO',
  title,
  body,
  metadata = null,
  requiresConfirmation = false,
  createdById = null,
  targetRoles = [],
  targetUserIds = [],
  matchShiftSupervisor = false,
  globalScope = false,
  excludeUserId = null
}) {
  try {
    const recipientIds = await resolveRecipientIds({
      io,
      unitId,
      targetRoles,
      targetUserIds,
      matchShiftSupervisor,
      globalScope,
      excludeUserId
    });

    if (recipientIds.length === 0) return null;

    const created = await prisma.notification.create({
      data: {
        unitId: globalScope ? null : unitId,
        category,
        severity,
        title,
        body,
        metadata,
        requiresConfirmation: Boolean(requiresConfirmation),
        createdById,
        recipients: {
          create: recipientIds.map((userId) => ({ userId }))
        }
      },
      include: {
        createdBy: { select: { name: true } },
        confirmedBy: { select: { name: true } },
        recipients: true
      }
    });

    if (io?.toUser) {
      for (const rec of created.recipients) {
        const formatted = formatNotificationRecord({
          ...rec,
          notification: created
        });
        io.toUser(rec.userId, 'notification_new', { notification: formatted });
      }
    }

    return created;
  } catch (error) {
    console.error('Erro ao despachar notificação:', error);
    return null;
  }
}

export async function dispatchApprovalRequest({
  io,
  unitId,
  category = 'SECURITY',
  title,
  body,
  approvalType,
  payload = {},
  actor,
  approverRoles = ['SUPERVISOR', 'ADMIN', 'DEVELOPER']
}) {
  const approverIds = await resolveOnlineApprovers({
    io,
    unitId,
    roles: approverRoles,
    excludeUserId: actor.id
  });

  if (approverIds.length === 0) {
    throw {
      status: 409,
      message: 'Nenhum Supervisor ou Gerente está online no momento para aprovar esta solicitação.'
    };
  }

  const metadata = {
    isApprovalRequest: true,
    approvalType,
    approvalStatus: 'PENDING',
    requestedById: actor.id,
    requestedByName: actor.name,
    payload
  };

  const created = await prisma.notification.create({
    data: {
      unitId,
      category,
      severity: 'ACTION_REQUIRED',
      title,
      body,
      metadata,
      requiresConfirmation: true,
      createdById: actor.id,
      recipients: {
        create: approverIds.map((userId) => ({ userId }))
      }
    },
    include: {
      createdBy: { select: { name: true } },
      confirmedBy: { select: { name: true } },
      recipients: true
    }
  });

  await prisma.auditEvent
    .create({
      data: {
        unitId,
        actorId: actor.id,
        action: 'APPROVAL_REQUESTED',
        entityType: 'Notification',
        entityId: created.id,
        details: {
          approvalType,
          title,
          approversCount: approverIds.length,
          payload
        }
      }
    })
    .catch(() => {});

  if (io?.toUser) {
    for (const rec of created.recipients) {
      const formatted = formatNotificationRecord({
        ...rec,
        notification: created
      });
      io.toUser(rec.userId, 'notification_new', { notification: formatted });
    }
  }

  return {
    id: created.id,
    approvalType,
    approvalStatus: 'PENDING',
    title: created.title,
    body: created.body,
    payload,
    approversCount: approverIds.length,
    createdAt: created.createdAt.toISOString(),
    decidedAt: null,
    decidedByName: null,
    decisionNote: null
  };
}
