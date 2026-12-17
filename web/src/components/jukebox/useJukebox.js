import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { socket } from '../../store/connectionStore';
import { useNfcReader } from '../../hooks/useNfcReader';

const INACTIVITY_TIMEOUT_MS = 45000;
const SUCCESS_RESET_MS = 6000;
const PAGE_BATCH_SIZE = 24;

export function useJukebox(unitId) {
  const queryClient = useQueryClient();

  const [isAwake, setIsAwake] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [authError, setAuthError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH_SIZE);
  const [selectedTrack, setSelectedTrack] = useState(null);
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [isSearchKeyboardOpen, setIsSearchKeyboardOpen] = useState(false);

  const [requestError, setRequestError] = useState('');
  const [requestConfirmation, setRequestConfirmation] = useState(null);
  const [suggestionConfirmation, setSuggestionConfirmation] = useState(null);

  const bootstrapQuery = useQuery({
    queryKey: ['jukebox-bootstrap', unitId],
    queryFn: async () => {
      const response = await api.get('/dj/jukebox/bootstrap');
      return response.data;
    },
    refetchInterval: 60000
  });

  useEffect(() => {
    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ['jukebox-bootstrap', unitId] });
    };

    socket.on('dj_playback_state_changed', invalidate);
    socket.on('dj_queue_updated', invalidate);
    socket.on('dj_tracks_updated', invalidate);
    socket.on('dj_settings_updated', invalidate);

    return () => {
      socket.off('dj_playback_state_changed', invalidate);
      socket.off('dj_queue_updated', invalidate);
      socket.off('dj_tracks_updated', invalidate);
      socket.off('dj_settings_updated', invalidate);
    };
  }, [unitId, queryClient]);

  const data = bootstrapQuery.data || null;
  const isWindowOpen = Boolean(data?.isWindowOpen);
  const nfcEnabled = data?.nfcEnabled ?? true;
  const tracks = useMemo(() => data?.tracks || [], [data?.tracks]);
  const queue = data?.queue || [];
  const nowPlaying = data?.nowPlaying || null;
  const settings = data?.settings || null;

  const lookupCustomer = useCallback(async (rawIdentifier) => {
    const clean = String(rawIdentifier || '').trim();
    if (!clean) return;

    setIsLookingUp(true);
    setAuthError('');

    try {
      const response = await api.get(`/dj/jukebox/customer/${encodeURIComponent(clean)}`);
      setCustomer(response.data);
      setRequestError('');
      setVisibleLimit(PAGE_BATCH_SIZE);
    } catch (err) {
      setAuthError(err.response?.data?.error || 'Comanda ou pulseira não encontrada.');
    } finally {
      setIsLookingUp(false);
    }
  }, []);

  const nfcReader = useNfcReader({
    enabled: isAwake && isWindowOpen && !customer && nfcEnabled,
    onRead: lookupCustomer
  });
  const nfcReaderRef = useRef(nfcReader);
  nfcReaderRef.current = nfcReader;

  useEffect(() => {
    if (isAwake && isWindowOpen && !customer && nfcEnabled) {
      nfcReaderRef.current.startScanning();
    } else {
      nfcReaderRef.current.stopScanning();
    }
  }, [isAwake, isWindowOpen, customer, nfcEnabled]);

  const handleFinish = useCallback(() => {
    nfcReaderRef.current.stopScanning();
    setCustomer(null);
    setAuthError('');
    setSearchQuery('');
    setOnlyAvailable(false);
    setVisibleLimit(PAGE_BATCH_SIZE);
    setSelectedTrack(null);
    setIsQueueModalOpen(false);
    setIsSearchKeyboardOpen(false);
    setRequestError('');
    setRequestConfirmation(null);
    setSuggestionConfirmation(null);
    setIsAwake(false);
  }, []);

  useEffect(() => {
    if (!isAwake) return;

    let timeoutId;
    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        handleFinish();
      }, INACTIVITY_TIMEOUT_MS);
    };

    resetTimer();
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach((evt) => document.addEventListener(evt, resetTimer, true));

    return () => {
      clearTimeout(timeoutId);
      events.forEach((evt) => document.removeEventListener(evt, resetTimer, true));
    };
  }, [isAwake, handleFinish]);

  useEffect(() => {
    if (!requestConfirmation && !suggestionConfirmation) return;
    const timer = setTimeout(() => {
      handleFinish();
    }, SUCCESS_RESET_MS);
    return () => clearTimeout(timer);
  }, [requestConfirmation, suggestionConfirmation, handleFinish]);

  useEffect(() => {
    setVisibleLimit(PAGE_BATCH_SIZE);
  }, [searchQuery, onlyAvailable]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((track) => {
      if (onlyAvailable && track.blockReason) return false;
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        track.artist.toLowerCase().includes(q)
      );
    });
  }, [tracks, searchQuery, onlyAvailable]);

  const visibleTracks = useMemo(
    () => filteredTracks.slice(0, visibleLimit),
    [filteredTracks, visibleLimit]
  );

  const hasMoreTracks = visibleTracks.length < filteredTracks.length;

  const requestMutation = useMutation({
    mutationFn: async (trackId) => {
      if (!customer?.checkInId) throw new Error('Cliente não identificado.');
      const response = await api.post('/dj/jukebox/request', {
        checkInId: customer.checkInId,
        trackId
      });
      return response.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['jukebox-bootstrap', unitId] });
      setSelectedTrack(null);
      setRequestError('');
      setRequestConfirmation(result);
    },
    onError: (err) => {
      setRequestError(err.response?.data?.error || err.message || 'Não foi possível enviar seu pedido.');
    }
  });

  const suggestionMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/dj/jukebox/suggestions', payload);
      return response.data;
    },
    onSuccess: (result) => {
      setSuggestionConfirmation(result.suggestion);
    }
  });

  const handleLoadMore = () => {
    setVisibleLimit((prev) => prev + PAGE_BATCH_SIZE);
  };

  return {
    state: {
      isAwake,
      isLoading: bootstrapQuery.isLoading,
      isWindowOpen,
      nfcEnabled,
      nfcReader,
      settings,
      nowPlaying,
      queue,
      tracks,
      filteredTracks,
      visibleTracks,
      hasMoreTracks,
      customer,
      isLookingUp,
      authError,
      searchQuery,
      onlyAvailable,
      selectedTrack,
      isQueueModalOpen,
      isSearchKeyboardOpen,
      requestError,
      requestConfirmation,
      suggestionConfirmation
    },
    actions: {
      setIsAwake,
      lookupCustomer,
      handleFinish,
      setSearchQuery,
      setOnlyAvailable,
      setSelectedTrack,
      setIsQueueModalOpen,
      setIsSearchKeyboardOpen,
      setRequestError,
      handleLoadMore
    },
    mutations: {
      requestMutation,
      suggestionMutation
    }
  };
}
