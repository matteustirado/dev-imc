import prisma from '../config/db.js';
import { loadGestaoDirectoryDisplays } from '../services/solidesSync.service.js';
import { chatStaffCredentialFilter, isChatStaff, isConfiguredHrContact } from '../services/staffPortalPolicy.js';

const CHAT_MESSAGE_LIMIT = 220;

function buildDirectKey(userIdA, userIdB) {
  return [userIdA, userIdB].sort().join(':');
}

function formatPeer(user, onlineSet, directory = null) {
  if (!user) return null;
  const profile = user.staffProfile;
  return {
    id: user.id,
    name: user.name,
    directory,
    nickname: profile?.nickname || (directory?.name || user.name).split(' ')[0] || user.name,
    role: user.role,
    sector: profile?.sector || (user.role === 'DEVELOPER' ? 'DEV' : 'Geral'),
    position: profile?.position || '',
    chatBio: profile?.chatBio || '',
    chatInstagram: profile?.chatInstagram || '',
    chatX: profile?.chatX || '',
    avatarBase64: profile?.avatarBase64 || null,
    unitId: user.unitId,
    unitName: user.unit?.name || '',
    isOnline: onlineSet.has(user.id)
  };
}

function formatMessage(msg) {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    senderName: msg.sender?.name || 'Usuário',
    body: msg.body,
    createdAt: msg.createdAt.toISOString()
  };
}

export const getChatContacts = async (req, res) => {
  try {
    const { id: myId, unitId, role } = req.user;
    const isDev = role === 'DEVELOPER';
    const io = req.app.get('io');
    const onlineIds = io?.getOnlineUsers ? io.getOnlineUsers(isDev ? null : unitId) : [];
    const onlineSet = new Set(onlineIds);

    const where = isDev
      ? {
          id: { not: myId },
          isActive: true,
          AND: [chatStaffCredentialFilter]
        }
      : {
          id: { not: myId },
          isActive: true,
          AND: [chatStaffCredentialFilter],
          OR: [{ unitId }, { role: 'DEVELOPER' }]
        };

    const users = await prisma.user.findMany({
      where,
      include: {
        staffProfile: true,
        unit: { select: { id: true, name: true } }
      },
      orderBy: { name: 'asc' }
    });

    const eligibleUsers = users.filter(isChatStaff);
    const directory = await loadGestaoDirectoryDisplays({ prisma, actor: req.user, userIds: eligibleUsers.map(u => u.id) });
    const contacts = eligibleUsers
      .map((u) => ({ ...formatPeer(u, onlineSet, directory.get(u.id)), isHrContact: isConfiguredHrContact(u, unitId) }))
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      });

    return res.json({
      contacts,
      onlineUserIds: onlineIds
    });
  } catch (error) {
    console.error('Erro ao listar contatos do chat:', error);
    return res.status(500).json({ error: 'Erro interno ao listar colaboradores.' });
  }
};

export const getChatConversations = async (req, res) => {
  try {
    const { id: myId, unitId, role } = req.user;
    const isDev = role === 'DEVELOPER';
    const io = req.app.get('io');
    const onlineIds = io?.getOnlineUsers ? io.getOnlineUsers(isDev ? null : unitId) : [];
    const onlineSet = new Set(onlineIds);

    const rawConversations = await prisma.chatConversation.findMany({
      where: {
        participants: {
          some: { userId: myId }
        }
      },
      include: {
        participants: {
          include: {
            user: {
              include: {
                staffProfile: true,
                unit: { select: { id: true, name: true } }
              }
            }
          }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            sender: { select: { id: true, name: true } }
          }
        }
      },
      orderBy: { lastMessageAt: 'desc' }
    });

    const unreadCounts = await Promise.all(
      rawConversations.map((conv) => {
        const me = conv.participants.find((p) => p.userId === myId);
        if (!me) return 0;
        return prisma.chatMessage.count({
          where: {
            conversationId: conv.id,
            senderId: { not: myId },
            createdAt: { gt: me.lastReadAt }
          }
        });
      })
    );

    const peerIds = rawConversations.flatMap(conv => conv.participants.filter(p => p.userId !== myId && isChatStaff(p.user)).map(p => p.userId));
    const directory = await loadGestaoDirectoryDisplays({ prisma, actor: req.user, userIds: peerIds });
    let totalUnread = 0;

    const conversations = rawConversations
      .map((conv, index) => {
        const peerParticipant = conv.participants.find((p) => p.userId !== myId);
        if (!peerParticipant?.user) return null;

        const unreadCount = unreadCounts[index] || 0;
        totalUnread += unreadCount;
        const lastMsg = conv.messages[0] || null;

        return {
          id: conv.id,
          peer: formatPeer(peerParticipant.user, onlineSet, directory.get(peerParticipant.userId)),
          lastMessage: lastMsg ? formatMessage(lastMsg) : null,
          lastMessageAt: conv.lastMessageAt.toISOString(),
          unreadCount
        };
      })
      .filter(Boolean);

    return res.json({
      conversations,
      totalUnread,
      onlineUserIds: onlineIds
    });
  } catch (error) {
    console.error('Erro ao listar conversas do chat:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar conversas.' });
  }
};

export const openDirectConversation = async (req, res) => {
  try {
    const { id: myId, unitId, role } = req.user;
    const recipientId = String(req.body?.recipientId || '').trim();

    if (!recipientId || recipientId === myId) {
      return res.status(400).json({ error: 'Selecione um colaborador válido.' });
    }

    const recipient = await prisma.user.findUnique({
      where: { id: recipientId },
      include: {
        staffProfile: true,
        unit: { select: { id: true, name: true } }
      }
    });

    if (!isChatStaff(recipient)) {
      return res.status(404).json({ error: 'Colaborador não disponível para chat.' });
    }

    const allowedCrossUnit = role === 'DEVELOPER' || recipient.role === 'DEVELOPER';
    if (!allowedCrossUnit && recipient.unitId !== unitId) {
      return res.status(403).json({ error: 'Não é permitido iniciar conversa fora da sua unidade.' });
    }

    const directKey = buildDirectKey(myId, recipientId);

    let conversation = await prisma.chatConversation.findUnique({
      where: { directKey },
      include: {
        participants: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { sender: { select: { id: true, name: true } } }
        }
      }
    });

    if (!conversation) {
      conversation = await prisma.chatConversation.create({
        data: {
          unitId: recipient.unitId || unitId,
          directKey,
          participants: {
            create: [{ userId: myId }, { userId: recipientId }]
          }
        },
        include: {
          participants: true,
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: { select: { id: true, name: true } } }
          }
        }
      });
    }

    const io = req.app.get('io');
    const onlineIds = io?.getOnlineUsers ? io.getOnlineUsers(role === 'DEVELOPER' ? null : unitId) : [];
    const onlineSet = new Set(onlineIds);

    const lastMsg = conversation.messages[0] || null;
    const directory = await loadGestaoDirectoryDisplays({ prisma, actor: req.user, userIds: [recipientId] });

    return res.status(200).json({
      success: true,
      conversation: {
        id: conversation.id,
        peer: formatPeer(recipient, onlineSet, directory.get(recipientId)),
        lastMessage: lastMsg ? formatMessage(lastMsg) : null,
        lastMessageAt: conversation.lastMessageAt.toISOString(),
        unreadCount: 0
      }
    });
  } catch (error) {
    console.error('Erro ao abrir conversa direta:', error);
    return res.status(500).json({ error: 'Erro interno ao abrir conversa.' });
  }
};

export const getConversationMessages = async (req, res) => {
  try {
    const myId = req.user.id;
    const { id: conversationId } = req.params;

    const participant = await prisma.chatParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: myId
        }
      }
    });

    if (!participant) {
      return res.status(403).json({ error: 'Você não participa desta conversa.' });
    }

    const [messages] = await Promise.all([
      prisma.chatMessage.findMany({
        where: { conversationId },
        include: {
          sender: { select: { id: true, name: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.chatParticipant.update({
        where: { id: participant.id },
        data: { lastReadAt: new Date() }
      })
    ]);

    const io = req.app.get('io');
    if (io) {
      io.toUser(myId, 'chat_read', { conversationId });
    }

    return res.json({
      conversationId,
      messages: messages.reverse().map(formatMessage)
    });
  } catch (error) {
    console.error('Erro ao carregar mensagens:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar histórico da conversa.' });
  }
};

export const markConversationRead = async (req, res) => {
  try {
    const myId = req.user.id;
    const { id: conversationId } = req.params;

    const participant = await prisma.chatParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: myId
        }
      }
    });

    if (!participant) {
      return res.status(403).json({ error: 'Você não participa desta conversa.' });
    }

    await prisma.chatParticipant.update({
      where: { id: participant.id },
      data: { lastReadAt: new Date() }
    });

    const io = req.app.get('io');
    if (io) {
      io.toUser(myId, 'chat_read', { conversationId });
    }

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao marcar conversa como lida:', error);
    return res.status(500).json({ error: 'Erro interno ao marcar conversa como lida.' });
  }
};

export const sendConversationMessage = async (req, res) => {
  try {
    const myId = req.user.id;
    const { id: conversationId } = req.params;
    const cleanBody = String(req.body?.body || '').trim();

    if (!cleanBody) {
      return res.status(400).json({ error: 'Digite uma mensagem antes de enviar.' });
    }

    if (cleanBody.length > CHAT_MESSAGE_LIMIT) {
      return res.status(400).json({ error: `A mensagem excede o limite de ${CHAT_MESSAGE_LIMIT} caracteres.` });
    }

    const conversation = await prisma.chatConversation.findUnique({
      where: { id: conversationId },
      include: { participants: true }
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversa não encontrada.' });
    }

    const myParticipant = conversation.participants.find((p) => p.userId === myId);
    if (!myParticipant) {
      return res.status(403).json({ error: 'Você não participa desta conversa.' });
    }

    const now = new Date();

    const createdMessage = await prisma.$transaction(async (tx) => {
      const msg = await tx.chatMessage.create({
        data: {
          conversationId,
          senderId: myId,
          body: cleanBody,
          createdAt: now
        },
        include: {
          sender: { select: { id: true, name: true } }
        }
      });

      await tx.chatConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now }
      });

      await tx.chatParticipant.update({
        where: { id: myParticipant.id },
        data: { lastReadAt: now }
      });

      return msg;
    });

    const formatted = formatMessage(createdMessage);
    const io = req.app.get('io');
    if (io) {
      for (const participant of conversation.participants) {
        io.toUser(participant.userId, 'chat_message', {
          conversationId,
          message: formatted
        });
      }
    }

    return res.status(201).json({
      success: true,
      message: formatted
    });
  } catch (error) {
    console.error('Erro ao enviar mensagem no chat:', error);
    return res.status(500).json({ error: 'Erro interno ao enviar mensagem.' });
  }
};