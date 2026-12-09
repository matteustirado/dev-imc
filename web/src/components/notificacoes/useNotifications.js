import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useNotificationStore } from '../../store/notificationStore';

export function useNotifications(enabled = true) {
  const queryClient = useQueryClient();
  const setCounts = useNotificationStore((s) => s.setCounts);

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const response = await api.get('/notifications');
      return response.data;
    },
    enabled,
    staleTime: 10000
  });

  useEffect(() => {
    if (!query.data) return;
    setCounts({
      totalUnread: query.data.totalUnread || 0,
      pendingConfirmations: query.data.pendingConfirmations || 0
    });
  }, [query.data, setCounts]);

  const markReadMutation = useMutation({
    mutationFn: async (notificationId) => {
      await api.patch(`/notifications/${notificationId}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await api.patch('/notifications/read-all');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });

  const confirmMutation = useMutation({
    mutationFn: async (notificationId) => {
      const response = await api.patch(`/notifications/${notificationId}/confirm`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });

  return {
    notifications: query.data?.notifications || [],
    totalUnread: query.data?.totalUnread || 0,
    pendingConfirmations: query.data?.pendingConfirmations || 0,
    isLoading: query.isLoading,
    markRead: (id) => markReadMutation.mutate(id),
    markAllRead: () => markAllReadMutation.mutate(),
    confirmNotification: (id) => confirmMutation.mutate(id),
    isConfirmingId: confirmMutation.isPending ? confirmMutation.variables : null,
    isMarkingAll: markAllReadMutation.isPending
  };
}

export function useDevReleaseNotes(enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['dev-release-notes'],
    queryFn: async () => {
      const response = await api.get('/notifications/dev/releases');
      return response.data;
    },
    enabled
  });

  const publishMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/notifications/dev/releases', payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dev-release-notes'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });

  return {
    notes: query.data || [],
    isLoading: query.isLoading,
    publishNote: publishMutation.mutateAsync,
    isPublishing: publishMutation.isPending,
    publishError: publishMutation.error?.response?.data?.error || ''
  };
}