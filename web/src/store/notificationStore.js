import { create } from 'zustand';

export const useNotificationStore = create((set) => ({
  totalUnread: 0,
  pendingConfirmations: 0,
  activeToast: null,
  setCounts: ({ totalUnread = 0, pendingConfirmations = 0 }) =>
    set({
      totalUnread: Math.max(0, Number(totalUnread) || 0),
      pendingConfirmations: Math.max(0, Number(pendingConfirmations) || 0)
    }),
  showToast: (notification) => set({ activeToast: notification }),
  clearToast: () => set({ activeToast: null }),
  resetNotificationStore: () => set({ totalUnread: 0, pendingConfirmations: 0, activeToast: null })
}));