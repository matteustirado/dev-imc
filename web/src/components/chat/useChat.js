import { useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { staffDirectoryDisplay } from '../../utils/staffDirectoryDisplay';
import { useChatStore } from '../../store/chatStore';

export const CHAT_ROLE_LABELS = {
  ATTENDANT: 'Atendente Soft',
  BARMAN: 'Barman',
  RECEPTION: 'Recepção',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Gerência',
  DEVELOPER: 'DEV'
};

export function formatChatTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const sameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (sameDay) {
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function getInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function useChatSummary(enabled = true) {
  const setOnlineUserIds = useChatStore((s) => s.setOnlineUserIds);
  const setTotalUnread = useChatStore((s) => s.setTotalUnread);

  const query = useQuery({
    queryKey: ['chat-conversations'],
    queryFn: async () => {
      const response = await api.get('/chat/conversations');
      return response.data;
    },
    enabled,
    staleTime: 10000
  });

  useEffect(() => {
    if (!query.data) return;
    setTotalUnread(query.data.totalUnread || 0);
    if (Array.isArray(query.data.onlineUserIds)) {
      setOnlineUserIds(query.data.onlineUserIds);
    }
  }, [query.data, setTotalUnread, setOnlineUserIds]);

  return query;
}

export function useChat(enabled = true) {
  const queryClient = useQueryClient();
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const setActiveConversationId = useChatStore((s) => s.setActiveConversationId);
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const setOnlineUserIds = useChatStore((s) => s.setOnlineUserIds);

  const conversationsQuery = useChatSummary(enabled);

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: async () => {
      const response = await api.get('/chat/contacts');
      return response.data;
    },
    enabled,
    staleTime: 15000
  });

  useEffect(() => {
    if (Array.isArray(contactsQuery.data?.onlineUserIds)) {
      setOnlineUserIds(contactsQuery.data.onlineUserIds);
    }
  }, [contactsQuery.data, setOnlineUserIds]);

  const messagesQuery = useQuery({
    queryKey: ['chat-messages', activeConversationId],
    queryFn: async () => {
      const response = await api.get(`/chat/conversations/${activeConversationId}/messages`);
      return response.data;
    },
    enabled: Boolean(enabled && activeConversationId)
  });

  const onlineSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);

  const contacts = useMemo(() => {
    const raw = contactsQuery.data?.contacts || [];
    return raw
      .map((c) => ({ ...staffDirectoryDisplay(c), isOnline: onlineSet.has(c.id) }))
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
  }, [contactsQuery.data, onlineSet]);

  const onlineContacts = useMemo(() => contacts.filter((c) => c.isOnline), [contacts]);

  const conversations = useMemo(() => {
    const raw = conversationsQuery.data?.conversations || [];
    return raw.map((conv) => ({
      ...conv,
      peer: conv.peer ? { ...staffDirectoryDisplay(conv.peer), isOnline: onlineSet.has(conv.peer.id) } : null
    }));
  }, [conversationsQuery.data, onlineSet]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const openDirectMutation = useMutation({
    mutationFn: async (recipientId) => {
      const response = await api.post('/chat/conversations/direct', { recipientId });
      return response.data.conversation;
    },
    onSuccess: (conversation) => {
      setActiveConversationId(conversation.id);
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat-messages', conversation.id] });
    }
  });

  const sendMessageMutation = useMutation({
    mutationFn: async ({ conversationId, body }) => {
      const response = await api.post(`/chat/conversations/${conversationId}/messages`, { body });
      return response.data.message;
    },
    onSuccess: (newMsg, variables) => {
      queryClient.setQueryData(['chat-messages', variables.conversationId], (old) => {
        if (!old) return { conversationId: variables.conversationId, messages: [newMsg] };
        const exists = (old.messages || []).some((m) => m.id === newMsg.id);
        if (exists) return old;
        return { ...old, messages: [...(old.messages || []), newMsg] };
      });
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    }
  });

  const markReadMutation = useMutation({
    mutationFn: async (conversationId) => {
      await api.patch(`/chat/conversations/${conversationId}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    }
  });

  return {
    state: {
      contacts,
      onlineContacts,
      conversations,
      activeConversationId,
      activeConversation,
      messages: messagesQuery.data?.messages || [],
      isLoadingContacts: contactsQuery.isLoading,
      isLoadingConversations: conversationsQuery.isLoading,
      isLoadingMessages: messagesQuery.isLoading
    },
    actions: {
      setActiveConversationId,
      openDirectChat: (recipientId) => openDirectMutation.mutate(recipientId),
      sendMessage: (body) => {
        if (!activeConversationId || !body.trim()) return;
        sendMessageMutation.mutate({ conversationId: activeConversationId, body: body.trim() });
      },
      markRead: (conversationId) => markReadMutation.mutate(conversationId)
    },
    mutations: {
      openDirectMutation,
      sendMessageMutation
    }
  };
}