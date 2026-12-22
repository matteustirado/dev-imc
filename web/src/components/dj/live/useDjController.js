import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../services/api';
import { socket, useConnectionStore } from '../../../store/connectionStore';

export const SOURCE_META = {
  DJ_OVERRIDE: {
    label: 'Override DJ',
    cls: 'bg-violet-500/20 border-violet-500/40 text-violet-300'
  },
  JUKEBOX: {
    label: 'Pedido Jukebox',
    cls: 'bg-amber-500/20 border-amber-500/40 text-amber-300'
  },
  PLAYLIST: {
    label: 'Playlist Ativa',
    cls: 'bg-sky-500/20 border-sky-500/40 text-sky-300'
  }
};

export function useDjController(enabled = true) {
  const queryClient = useQueryClient();
  const isConnected = useConnectionStore((s) => s.isConnected);
  const clockOffsetRef = useRef(0);
  const [liveElapsedSec, setLiveElapsedSec] = useState(0);

  const stateQuery = useQuery({
    queryKey: ['dj-conductor-state'],
    queryFn: async () => {
      const response = await api.get('/dj/conductor/state');
      const nextState = response.data.state;
      if (nextState?.serverNowMs) {
        clockOffsetRef.current = nextState.serverNowMs - Date.now();
      }
      return nextState;
    },
    enabled,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
    refetchInterval: 5000
  });

  const conductorState = stateQuery.data || null;

  useEffect(() => {
    if (!enabled) return;

    const handleStateChanged = (payload) => {
      if (payload?.state) {
        if (payload.state.serverNowMs) {
          clockOffsetRef.current = payload.state.serverNowMs - Date.now();
        }
        queryClient.setQueryData(['dj-conductor-state'], payload.state);
      } else {
        queryClient.invalidateQueries({ queryKey: ['dj-conductor-state'] });
      }
    };

    const handleQueueUpdated = (payload) => {
      if (Array.isArray(payload?.queue)) {
        queryClient.setQueryData(['dj-conductor-state'], (old) =>
          old ? { ...old, queue: payload.queue } : old
        );
      } else {
        queryClient.invalidateQueries({ queryKey: ['dj-conductor-state'] });
      }
    };

    const handleDisplayPresence = (payload) => {
      queryClient.setQueryData(['dj-conductor-state'], (old) =>
        old
          ? {
              ...old,
              displayCount: payload?.displayCount ?? old.displayCount,
              displayOnline: Boolean(payload?.displayOnline)
            }
          : old
      );
    };

    const handleTrackGainUpdated = (payload) => {
      if (!payload?.trackId) return;
      queryClient.setQueryData(['dj-conductor-state'], (old) => {
        if (!old) return old;
        const patchTrack = (t) =>
          t && t.id === payload.trackId
            ? {
                ...t,
                ...(payload.manualGainDb !== undefined ? { manualGainDb: Number(payload.manualGainDb) } : {}),
                ...(payload.loudnessDb !== undefined ? { loudnessDb: payload.loudnessDb } : {})
              }
            : t;

        return {
          ...old,
          currentTrack: patchTrack(old.currentTrack),
          nextTrack: patchTrack(old.nextTrack)
        };
      });
    };

    const handleSettingsUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['dj-conductor-state'] });
    };

    socket.on('dj_playback_state_changed', handleStateChanged);
    socket.on('dj_queue_updated', handleQueueUpdated);
    socket.on('dj_display_presence_changed', handleDisplayPresence);
    socket.on('dj_track_loudness_updated', handleTrackGainUpdated);
    socket.on('dj_track_gain_updated', handleTrackGainUpdated);
    socket.on('dj_settings_updated', handleSettingsUpdated);

    return () => {
      socket.off('dj_playback_state_changed', handleStateChanged);
      socket.off('dj_queue_updated', handleQueueUpdated);
      socket.off('dj_display_presence_changed', handleDisplayPresence);
      socket.off('dj_track_loudness_updated', handleTrackGainUpdated);
      socket.off('dj_track_gain_updated', handleTrackGainUpdated);
      socket.off('dj_settings_updated', handleSettingsUpdated);
    };
  }, [enabled, queryClient]);

  useEffect(() => {
    const durationSec = conductorState?.currentTrack?.durationSec || 0;

    if (!conductorState?.isPlaying || !conductorState?.startedAt || durationSec <= 0) {
      setLiveElapsedSec(conductorState?.elapsedSec || 0);
      return;
    }

    const clockAnchorMs = conductorState.serverNowMs || Date.now() + clockOffsetRef.current;
    const elapsedAtAnchor = conductorState.elapsedSec || 0;

    const syncElapsed = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const elapsed = Math.min(durationSec, Math.max(0, Math.floor(elapsedAtAnchor + (conductorState.playbackPaused ? 0 : Math.max(0, (serverNow - clockAnchorMs) / 1000)))));
      setLiveElapsedSec(elapsed);
    };

    syncElapsed();
    const interval = setInterval(syncElapsed, 1000);
    return () => clearInterval(interval);
  }, [
    conductorState?.isPlaying,
    conductorState?.startedAt,
    conductorState?.currentTrack?.id,
    conductorState?.currentTrack?.durationSec,
    conductorState?.elapsedSec,
    conductorState?.serverNowMs,
    conductorState?.playbackPaused
  ]);

  const applyReturnedState = (data) => {
    if (data?.state) {
      if (data.state.serverNowMs) {
        clockOffsetRef.current = data.state.serverNowMs - Date.now();
      }
      queryClient.setQueryData(['dj-conductor-state'], data.state);
    } else {
      queryClient.invalidateQueries({ queryKey: ['dj-conductor-state'] });
    }
  };

  const playMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/dj/conductor/play');
      return response.data;
    },
    onSuccess: applyReturnedState
  });

  const pauseMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/dj/conductor/pause');
      return response.data;
    },
    onSuccess: applyReturnedState
  });

  const skipMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/dj/conductor/skip');
      return response.data;
    },
    onSuccess: applyReturnedState
  });

  const overrideMutation = useMutation({
    mutationFn: async ({ trackId, playNow = false, note = null }) => {
      const response = await api.post('/dj/conductor/override', { trackId, playNow, note });
      return response.data;
    },
    onSuccess: applyReturnedState
  });

  const vetoMutation = useMutation({
    mutationFn: async ({ queueItemId, reason = null }) => {
      const response = await api.delete(`/dj/conductor/queue/${queueItemId}`, {
        data: { reason }
      });
      return response.data;
    },
    onSuccess: applyReturnedState
  });

  const activatePlaylistMutation = useMutation({
    mutationFn: async ({ playlistId, playImmediately = false }) => {
      const response = await api.post(`/dj/conductor/playlist/${playlistId}/activate`, {
        playImmediately
      });
      return response.data;
    },
    onSuccess: (data) => {
      applyReturnedState(data);
      queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
    }
  });

  const adjustGainMutation = useMutation({
    mutationFn: async ({ trackId, manualGainDb }) => {
      const response = await api.patch(`/dj/tracks/${trackId}`, { manualGainDb });
      return response.data;
    },
    onSuccess: (data) => {
      const updated = data?.track;
      if (updated) {
        queryClient.setQueryData(['dj-conductor-state'], (old) => {
          if (!old) return old;
          const patchTrack = (t) =>
            t && t.id === updated.id ? { ...t, manualGainDb: updated.manualGainDb } : t;
          return {
            ...old,
            currentTrack: patchTrack(old.currentTrack),
            nextTrack: patchTrack(old.nextTrack)
          };
        });
      }
      queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
    }
  });

  const muteMutation = useMutation({ mutationFn: async muted => (await api.post('/dj/conductor/mute', {muted})).data, onSuccess: applyReturnedState });
  const guestMutation = useMutation({ mutationFn: async ({name,hours}) => (await api.post('/dj/conductor/guest', {name,hours})).data, onSuccess: applyReturnedState });
  const isMutating = muteMutation.isPending || guestMutation.isPending ||
    playMutation.isPending ||
    pauseMutation.isPending ||
    skipMutation.isPending ||
    overrideMutation.isPending ||
    vetoMutation.isPending ||
    activatePlaylistMutation.isPending;

  return {
    state: conductorState,
    liveElapsedSec,
    isConnected,
    isLoading: stateQuery.isLoading,
    isFetching: stateQuery.isFetching,
    isMutating,
    refetch: stateQuery.refetch,
    playMutation,
    pauseMutation,
    skipMutation,
    overrideMutation,
    vetoMutation,
    activatePlaylistMutation,
    adjustGainMutation, muteMutation, guestMutation
  };
}
