import sharp from 'sharp';
import { chatStaffCredentialFilter } from '../services/staffPortalPolicy.js';
import {
  canChangeGroupMember, ChatGroupError, groupInviteTargets, groupMemberLimit, groupMessageLimit, groupText
} from '../services/chatGroupPolicy.js';

const actorFilter = (unitId) => ({ unitId, isActive: true, AND: [chatStaffCredentialFilter], NOT: { role: 'DEVELOPER', staffProfile: { is: { position: 'Sistema' } } } });
const groupWhere = (groupId, unitId) => ({ id: groupId, unitId, archivedAt: null });
const memberKey = (groupId, userId) => ({ groupId_userId: { groupId, userId } });
const memberProjection = { userId: true, role: true, user: { select: { name: true } } };
const groupProjection = {
  id: true, name: true, photo: true, description: true, activityAt: true,
  members: { select: memberProjection, orderBy: { joinedAt: 'asc' } },
  invites: { select: { userId: true } }
};
const messageInclude = { sender: { select: { name: true } } };
const notifyInclude = { createdBy: { select: { name: true } }, recipients: true };
const groupInviteKind = 'CHAT_GROUP_INVITE';

const serializeGroup = (group) => ({
  id: group.id, name: group.name, photo: group.photo, description: group.description, activityAt: group.activityAt,
  ownerId: group.members.find(({ role }) => role === 'OWNER')?.userId || null,
  members: group.members.map(({ userId, role, user }) => ({ id: userId, role: role.toLowerCase(), name: user.name })),
  invites: group.invites.map(({ userId }) => userId)
});
const serializeMessage = ({ id, senderId, sender, body, createdAt }) => ({
  id, authorId: senderId, author: sender?.name || 'Colaborador removido', body, createdAt
});

export function createChatGroupHandlers(prisma, formatNotificationRecord) {
  function handler(fn) {
    return async (req, res) => {
      try {
        if (!req.user?.isActive || !req.user.unitId || (req.user.role === 'NONE' && req.user.limitedPortalAccess !== true) || req.user.effectiveRole === 'SYSTEM') {
          throw new ChatGroupError(403, 'Grupos indisponíveis para este perfil.');
        }
        return await fn(req, res);
      } catch (error) {
        if (error instanceof ChatGroupError) return res.status(error.status).json({ error: error.message });
        if (['P2002', 'P2025', 'P2034'].includes(error.code)) {
          return res.status(409).json({ error: 'O grupo mudou. Atualize e tente novamente.' });
        }
        console.error('Falha no fluxo de grupos do chat:', error.code || error.name);
        return res.status(500).json({ error: 'Não foi possível concluir a operação do grupo.' });
      }
    };
  }

  async function groupTransaction(work) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await prisma.$transaction(work, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (error.code !== 'P2034' || attempt === 2) throw error;
      }
    }
  }

  async function findOwnedMembership(tx, groupId, actor) {
    const group = await tx.chatGroup.findFirst({
      where: { ...groupWhere(groupId, actor.unitId), members: { some: { userId: actor.id } } },
      select: { ...groupProjection, members: { select: memberProjection, where: { user: actorFilter(actor.unitId) } } }
    });
    if (!group || !group.members.some(({ userId }) => userId === actor.id)) {
      throw new ChatGroupError(404, 'Grupo não encontrado.');
    }
    return group;
  }

  function signalGroups(req, userIds, groupId) {
    const io = req.app.get('io');
    for (const userId of new Set(userIds)) io?.toUser?.(userId, 'chat_group_updated', { groupId });
  }

  function pushInvites(req, notices) {
    const io = req.app.get('io');
    for (const notice of notices) {
      for (const recipient of notice.recipients) {
        io?.toUser?.(recipient.userId, 'notification_new', {
          notification: formatNotificationRecord({ ...recipient, notification: notice })
        });
      }
    }
  }

  async function groupImage(input) {
    if (!input) return null;
    const match = typeof input === 'string' && input.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[2].length > 420_000) throw new ChatGroupError(400, 'Envie uma imagem PNG, JPEG ou WebP menor.');
    try {
      const image = sharp(Buffer.from(match[2], 'base64'), { limitInputPixels: 2_000_000 });
      const metadata = await image.metadata();
      if (metadata.format !== match[1] || (metadata.pages || 1) > 1) throw new Error('Formato inválido.');
      const thumbnail = await image.rotate().resize(160, 160, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
      return 'data:image/webp;base64,' + thumbnail.toString('base64');
    } catch {
      throw new ChatGroupError(400, 'A foto do grupo não é uma imagem válida.');
    }
  }

  async function addInvites(tx, group, actor, requested) {
    const groupMembers = new Set(group.members.map(({ userId }) => userId));
    const pending = new Set(group.invites.map(({ userId }) => userId));
    const ids = requested.filter((id) => id !== actor.id && !groupMembers.has(id) && !pending.has(id));
    if (!ids.length) return [];
    const eligible = await tx.user.count({ where: { ...actorFilter(actor.unitId), id: { in: ids } } });
    if (eligible !== ids.length) throw new ChatGroupError(400, 'Selecione apenas colaboradores ativos desta unidade.');
    if (groupMembers.size + pending.size + ids.length > groupMemberLimit) {
      throw new ChatGroupError(409, 'O grupo atingiu o limite de participantes e convites.');
    }
    const notices = [];
    for (const userId of ids) {
      const invite = await tx.chatGroupInvite.create({ data: { groupId: group.id, userId } });
      const notice = await tx.notification.create({
        data: {
          unitId: actor.unitId, createdById: actor.id, category: 'SYSTEM_UPDATE', severity: 'INFO',
          title: 'Convite para grupo', body: actor.name + ' convidou você para ' + group.name + '.',
          metadata: { type: groupInviteKind, inviteId: invite.id },
          recipients: { create: { userId } }
        },
        include: notifyInclude
      });
      await tx.chatGroupInvite.update({ where: { id: invite.id }, data: { notificationId: notice.id } });
      notices.push(notice);
    }
    return notices;
  }

  async function dismissInvite(tx, invite, status) {
    await tx.chatGroupInvite.delete({ where: { id: invite.id } });
    if (!invite.notificationId) return null;
    return tx.notification.update({
      where: { id: invite.notificationId },
      data: {
        metadata: { type: groupInviteKind, inviteId: invite.id, status },
        recipients: { updateMany: { where: { userId: invite.userId }, data: { readAt: new Date() } } }
      },
      include: notifyInclude
    });
  }

  function updateInvites(req, notices) {
    const io = req.app.get('io');
    for (const notice of notices.filter(Boolean)) {
      for (const recipient of notice.recipients) {
        io?.toUser?.(recipient.userId, 'notification_updated', {
          notification: formatNotificationRecord({ ...recipient, notification: notice })
        });
      }
    }
  }

  const listChatGroups = handler(async (req, res) => {
    const actor = req.user;
    const [groups, invites] = await Promise.all([
      prisma.chatGroup.findMany({
        where: { unitId: actor.unitId, archivedAt: null, members: { some: { userId: actor.id } } },
        select: { ...groupProjection, members: { select: memberProjection, where: { user: actorFilter(actor.unitId) } } },
        orderBy: [{ activityAt: 'desc' }, { id: 'desc' }]
      }),
      prisma.chatGroupInvite.findMany({
        where: { userId: actor.id, group: { unitId: actor.unitId, archivedAt: null } },
        select: { id: true, groupId: true, group: { select: { name: true, description: true, photo: true } } },
        orderBy: { createdAt: 'desc' }
      })
    ]);
    return res.json({ groups: groups.map(serializeGroup), invites: invites.map(({ id, groupId, group }) => ({ id, groupId, ...group })) });
  });

  const createChatGroup = handler(async (req, res) => {
    const actor = req.user;
    const name = groupText(req.body?.name, 80, 'Nome do grupo', true);
    const description = groupText(req.body?.description, 280, 'Descrição');
    const ids = groupInviteTargets(req.body?.invitees, false);
    const photo = await groupImage(req.body?.photo);
    const { id, notices } = await groupTransaction(async (tx) => {
      const group = await tx.chatGroup.create({
        data: { name, unitId: actor.unitId, description, photo, members: { create: { userId: actor.id, role: 'OWNER' } } },
        select: groupProjection
      });
      return { id: group.id, notices: await addInvites(tx, group, actor, ids) };
    });
    signalGroups(req, [actor.id, ...notices.flatMap((n) => n.recipients.map((r) => r.userId))], id);
    pushInvites(req, notices);
    return res.status(201).json({ id });
  });

  const inviteToChatGroup = handler(async (req, res) => {
    const actor = req.user;
    const groupId = req.params.groupId;
    const ids = groupInviteTargets(req.body?.userIds);
    const { notices, members } = await groupTransaction(async (tx) => {
      const group = await findOwnedMembership(tx, groupId, actor);
      return { notices: await addInvites(tx, group, actor, ids), members: group.members };
    });
    signalGroups(req, [...members.map((m) => m.userId), ...notices.flatMap((n) => n.recipients.map((r) => r.userId))], groupId);
    pushInvites(req, notices);
    return res.json({ invited: notices.length });
  });

  const decideChatGroupInvite = handler(async (req, res) => {
    const actor = req.user;
    const decision = req.body?.decision;
    if (!['accept', 'decline'].includes(decision)) throw new ChatGroupError(400, 'Escolha aceitar ou recusar o convite.');
    const { groupId, notice, ids } = await groupTransaction(async (tx) => {
      const invite = await tx.chatGroupInvite.findFirst({
        where: { id: req.params.inviteId, userId: actor.id, group: { unitId: actor.unitId, archivedAt: null } },
        include: { group: { select: { members: { select: { userId: true }, where: { user: actorFilter(actor.unitId) } } } } }
      });
      if (!invite) throw new ChatGroupError(404, 'Convite não encontrado ou já respondido.');
      if (decision === 'accept') {
        await tx.chatGroupMember.create({ data: { groupId: invite.groupId, userId: actor.id } });
      }
      const notice = await dismissInvite(tx, invite, decision === 'accept' ? 'ACCEPTED' : 'DECLINED');
      return { groupId: invite.groupId, notice, ids: invite.group.members.map((m) => m.userId) };
    });
    signalGroups(req, [actor.id, ...ids], groupId);
    updateInvites(req, [notice]);
    return res.json({ groupId });
  });

  const getChatGroupMessages = handler(async (req, res) => {
    const actor = req.user;
    const groupId = req.params.groupId;
    const beforeId = req.query.before;
    if (beforeId != null && (typeof beforeId !== 'string' || beforeId.length > 80)) {
      throw new ChatGroupError(400, 'Referência de mensagem inválida.');
    }
    const batch = await groupTransaction(async (tx) => {
      await findOwnedMembership(tx, groupId, actor);
      const before = beforeId ? await tx.chatGroupMessage.findFirst({
        where: { groupId, id: beforeId }, select: { id: true, createdAt: true }
      }) : null;
      if (beforeId && !before) throw new ChatGroupError(404, 'Mensagem não encontrada.');
      return tx.chatGroupMessage.findMany({
        where: { groupId, ...(before ? { OR: [{ createdAt: { lt: before.createdAt } },
          { createdAt: before.createdAt, id: { lt: before.id } }] } : {}) },
        include: messageInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 61
      });
    });
    const hasPrevious = batch.length > 60;
    const messages = batch.slice(0, 60).reverse().map(serializeMessage);
    return res.json({ messages, previous: hasPrevious ? messages[0].id : null });
  });

  const sendChatGroupMessage = handler(async (req, res) => {
    const actor = req.user;
    const groupId = req.params.groupId;
    const body = groupText(req.body?.body, groupMessageLimit, 'Mensagem', true);
    const { message, members } = await groupTransaction(async (tx) => {
      const group = await findOwnedMembership(tx, groupId, actor);
      const message = await tx.chatGroupMessage.create({ data: { groupId, senderId: actor.id, body }, include: messageInclude });
      await tx.chatGroup.update({ where: { id: groupId }, data: { activityAt: message.createdAt } });
      return { message, members: group.members };
    });
    signalGroups(req, members.map((member) => member.userId), groupId);
    return res.status(201).json({ message: serializeMessage(message) });
  });

  const changeChatGroupMember = handler(async (req, res) => {
    const actor = req.user;
    const { groupId, userId } = req.params;
    const action = req.body?.action;
    if (!['promote', 'transfer', 'remove'].includes(action)) throw new ChatGroupError(400, 'Ação de participante inválida.');
    const members = await groupTransaction(async (tx) => {
      const group = await findOwnedMembership(tx, groupId, actor);
      const actorRole = group.members.find((member) => member.userId === actor.id)?.role;
      const targetRole = group.members.find((member) => member.userId === userId)?.role;
      if (!canChangeGroupMember(action, actorRole, targetRole, userId === actor.id)) {
        throw new ChatGroupError(403, 'Você não tem permissão para esta ação.');
      }
      if (action === 'remove') await tx.chatGroupMember.delete({ where: memberKey(groupId, userId) });
      else await tx.chatGroupMember.update({
        where: memberKey(groupId, userId), data: { role: action === 'transfer' ? 'OWNER' : 'ADMIN' }
      });
      if (action === 'transfer') await tx.chatGroupMember.update({ where: memberKey(groupId, actor.id), data: { role: 'ADMIN' } });
      return group.members;
    });
    signalGroups(req, members.map((member) => member.userId), groupId);
    return res.json({ success: true });
  });

  const leaveChatGroup = handler(async (req, res) => {
    const actor = req.user;
    const groupId = req.params.groupId;
    const { members, notices } = await groupTransaction(async (tx) => {
      const group = await findOwnedMembership(tx, groupId, actor);
      const self = group.members.find((member) => member.userId === actor.id);
      if (self.role === 'OWNER' && group.members.length > 1) {
        throw new ChatGroupError(409, 'Transfira a gestão para um admin antes de sair.');
      }
      const notices = [];
      if (self.role === 'OWNER') {
        await tx.chatGroup.update({ where: { id: groupId }, data: { archivedAt: new Date() } });
        const invites = await tx.chatGroupInvite.findMany({ where: { groupId } });
        for (const invite of invites) notices.push(await dismissInvite(tx, invite, 'CANCELLED'));
      }
      await tx.chatGroupMember.delete({ where: memberKey(groupId, actor.id) });
      return { members: group.members, notices };
    });
    signalGroups(req, [...members.map((member) => member.userId), ...notices.filter(Boolean).flatMap((n) => n.recipients.map((r) => r.userId))], groupId);
    updateInvites(req, notices);
    return res.json({ success: true });
  });

  return {
    listChatGroups, createChatGroup, inviteToChatGroup, decideChatGroupInvite,
    getChatGroupMessages, sendChatGroupMessage, changeChatGroupMember, leaveChatGroup
  };
}
