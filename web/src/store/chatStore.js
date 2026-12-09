import { create } from 'zustand';

export const useChatStore = create((set) => ({
  activeConversationId: null,
  onlineUserIds: [],
  totalUnread: 0,
  setActiveConversationId: (id) => set({ activeConversationId: id }),
  setOnlineUserIds: (ids) => set({ onlineUserIds: Array.isArray(ids) ? ids : [] }),
  setTotalUnread: (count) => set({ totalUnread: Math.max(0, Number(count) || 0) }),
  resetChatStore: () => set({ activeConversationId: null, onlineUserIds: [], totalUnread: 0 })
}));