import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../services/api';
import { socket } from '../../../store/connectionStore';

export function useDjSuggestions(enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['dj-suggestions'],
    queryFn: async () => {
      const response = await api.get('/dj/suggestions');
      return response.data;
    },
    enabled
  });

  useEffect(() => {
    if (!enabled) return;
    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ['dj-suggestions'] });
    };
    socket.on('dj_suggestions_updated', invalidate);
    return () => {
      socket.off('dj_suggestions_updated', invalidate);
    };
  }, [enabled, queryClient]);

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }) => {
      const response = await api.patch(`/dj/suggestions/${id}`, { status });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-suggestions'] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/dj/suggestions/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-suggestions'] });
    }
  });

  return {
    suggestions: query.data?.suggestions || [],
    counts: query.data?.counts || { total: 0, NEW: 0, ADDED: 0, DISMISSED: 0 },
    isLoading: query.isLoading,
    updateStatusMutation,
    deleteMutation
  };
}
