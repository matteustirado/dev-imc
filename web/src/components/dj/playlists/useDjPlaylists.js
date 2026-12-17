import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../services/api';
import { socket } from '../../../store/connectionStore';

export const PLAYLIST_COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#6366f1'
];

export function formatTotalDuration(totalSeconds) {
  const sec = Math.max(0, Number(totalSeconds || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  return `${m} min`;
}

export function useDjPlaylists(enabled = true) {
  const queryClient = useQueryClient();

  const playlistsQuery = useQuery({
    queryKey: ['dj-playlists'],
    queryFn: async () => {
      const response = await api.get('/dj/playlists');
      return response.data;
    },
    enabled
  });

  useEffect(() => {
    if (!enabled) return;

    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
    };

    socket.on('dj_playlists_updated', invalidate);
    socket.on('dj_tracks_updated', invalidate);

    return () => {
      socket.off('dj_playlists_updated', invalidate);
      socket.off('dj_tracks_updated', invalidate);
    };
  }, [enabled, queryClient]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
    queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
  };

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/dj/playlists', payload);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const response = await api.patch(`/dj/playlists/${id}`, payload);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/dj/playlists/${id}`);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const addItemsMutation = useMutation({
    mutationFn: async ({ playlistId, trackIds }) => {
      const response = await api.post(`/dj/playlists/${playlistId}/items`, { trackIds });
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const removeItemMutation = useMutation({
    mutationFn: async ({ playlistId, trackId }) => {
      const response = await api.delete(`/dj/playlists/${playlistId}/items/${trackId}`);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const reorderMutation = useMutation({
    mutationFn: async ({ playlistId, orderedTrackIds }) => {
      const response = await api.put(`/dj/playlists/${playlistId}/items/reorder`, { orderedTrackIds });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
    }
  });

  const activateMutation = useMutation({
    mutationFn: async (playlistId) => {
      const response = await api.post(`/dj/playlists/${playlistId}/activate`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
    }
  });

  return {
    playlists: playlistsQuery.data?.playlists || [],
    activePlaylistId: playlistsQuery.data?.activePlaylistId || null,
    isPlaying: Boolean(playlistsQuery.data?.isPlaying),
    isLoading: playlistsQuery.isLoading,
    isFetching: playlistsQuery.isFetching,
    refetch: playlistsQuery.refetch,
    createMutation,
    updateMutation,
    deleteMutation,
    addItemsMutation,
    removeItemMutation,
    reorderMutation,
    activateMutation
  };
}
