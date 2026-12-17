import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../services/api';
import { socket } from '../../../store/connectionStore';

export const DJ_WEEKDAYS = [
  { value: 0, short: 'Dom', label: 'Domingo' },
  { value: 1, short: 'Seg', label: 'Segunda' },
  { value: 2, short: 'Ter', label: 'Terça' },
  { value: 3, short: 'Qua', label: 'Quarta' },
  { value: 4, short: 'Qui', label: 'Quinta' },
  { value: 5, short: 'Sex', label: 'Sexta' },
  { value: 6, short: 'Sáb', label: 'Sábado' }
];

export function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function useDjTracks(enabled = true) {
  const queryClient = useQueryClient();

  const tracksQuery = useQuery({
    queryKey: ['dj-tracks'],
    queryFn: async () => {
      const response = await api.get('/dj/tracks');
      return response.data;
    },
    enabled
  });

  useEffect(() => {
    if (!enabled) return;
    const handleTracksUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
    };
    socket.on('dj_tracks_updated', handleTracksUpdated);
    return () => {
      socket.off('dj_tracks_updated', handleTracksUpdated);
    };
  }, [enabled, queryClient]);

  const inspectMutation = useMutation({
    mutationFn: async (url) => {
      const response = await api.post('/dj/tracks/inspect', { url });
      return response.data;
    }
  });

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/dj/tracks', payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const response = await api.patch(`/dj/tracks/${id}`, payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/dj/tracks/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
    }
  });

  return {
    tracks: tracksQuery.data?.tracks || [],
    counts: tracksQuery.data?.counts || {
      total: 0,
      active: 0,
      unavailable: 0,
      archived: 0,
      jukeboxAllowed: 0
    },
    isLoading: tracksQuery.isLoading,
    isFetching: tracksQuery.isFetching,
    refetch: tracksQuery.refetch,
    inspectMutation,
    createMutation,
    updateMutation,
    deleteMutation
  };
}
