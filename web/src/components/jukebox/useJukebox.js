import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { socket } from '../../store/connectionStore';
import { useNfcReader } from '../../hooks/useNfcReader';
import { normalizeJukeboxSearch } from './jukeboxSearchAction';

const INACTIVITY_TIMEOUT_MS = 10000;
const SUGGESTION_INACTIVITY_TIMEOUT_MS = 45000;
const SUCCESS_RESET_MS = 6000;
const PAGE_BATCH_SIZE = 24;

export function useJukebox(unitId) {
  const queryClient = useQueryClient();

  const [isAwake, setIsAwake] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [authError, setAuthError] = useState('');
  const sessionRef = useRef(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH_SIZE);
  const [selectedTrack, setSelectedTrack] = useState(null);
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [isSearchKeyboardOpen, setIsSearchKeyboardOpen] = useState(false);

  const [requestError, setRequestError] = useState('');
  const [requestConfirmation, setRequestConfirmation] = useState(null);
  const [confirmationRemainingMs, setConfirmationRemainingMs] = useState(SUCCESS_RESET_MS);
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

    const session = ++sessionRef.current;
    setIsLookingUp(true);
    setAuthError('');

    try {
      const response = await api.get(`/dj/jukebox/customer/${encodeURIComponent(clean)}`);
      if (session !== sessionRef.current) return;
      setCustomer(response.data);
      setRequestError('');
      setVisibleLimit(PAGE_BATCH_SIZE);
    } catch (err) {
      if (session !== sessionRef.current) return;
      setAuthError(err.response?.data?.error || 'Comanda ou pulseira não encontrada.');
    } finally {
      if (session === sessionRef.current) setIsLookingUp(false);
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
    sessionRef.current += 1;
    setIsLookingUp(false);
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

  const checkInId = customer?.checkInId;
  const isConfirmationVisible = Boolean(requestConfirmation || suggestionConfirmation);

  useEffect(() => {
    if (!isAwake || isConfirmationVisible) return;

    let timeoutId;
    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        handleFinish();
      }, isWindowOpen || checkInId ? INACTIVITY_TIMEOUT_MS : SUGGESTION_INACTIVITY_TIMEOUT_MS);
    };

    resetTimer();
    const tracksActivity = Boolean(checkInId || !nfcEnabled || !isWindowOpen);
    const events = tracksActivity ? ['pointerdown', 'click', 'keydown', 'scroll'] : [];
    events.forEach((evt) => document.addEventListener(evt, resetTimer, true));

    return () => {
      clearTimeout(timeoutId);
      events.forEach((evt) => document.removeEventListener(evt, resetTimer, true));
    };
  }, [isAwake, isWindowOpen, nfcEnabled, checkInId, isConfirmationVisible, handleFinish]);

  useEffect(() => {
    if (!requestConfirmation && !suggestionConfirmation) return;
    const deadline = Date.now() + SUCCESS_RESET_MS;
    setConfirmationRemainingMs(SUCCESS_RESET_MS);
    const interval = setInterval(() => setConfirmationRemainingMs(Math.max(0, deadline - Date.now())), 100);
    const timer = setTimeout(handleFinish, SUCCESS_RESET_MS);
    return () => { clearInterval(interval); clearTimeout(timer); };
  }, [requestConfirmation, suggestionConfirmation, handleFinish]);

  useEffect(() => {
    setVisibleLimit(PAGE_BATCH_SIZE);
  }, [searchQuery, onlyAvailable]);

  const filteredTracks = useMemo(() => {
    const q = normalizeJukeboxSearch(searchQuery);
    return tracks.filter((track) => {
      if (onlyAvailable && track.blockReason) return false;
      if (!q) return true;
      return (
        normalizeJukeboxSearch(track.title).includes(q) ||
        normalizeJukeboxSearch(track.artist).includes(q)
      );
    });
  }, [tracks, searchQuery, onlyAvailable]);

  const visibleTracks = useMemo(
    () => filteredTracks.slice(0, visibleLimit),
    [filteredTracks, visibleLimit]
  );

  const hasMoreTracks = visibleTracks.length < filteredTracks.length;

  const requestMutation = useMutation({
    onMutate: () => sessionRef.current,
    mutationFn: async (trackId) => {
      if (!customer?.checkInId) throw new Error('Cliente não identificado.');
      const response = await api.post('/dj/jukebox/request', {
        checkInId: customer.checkInId,
        trackId
      });
      return response.data;
    },
    onSuccess: (result, _trackId, session) => {
      queryClient.invalidateQueries({ queryKey: ['jukebox-bootstrap', unitId] });
      if (session !== sessionRef.current) return;
      setSelectedTrack(null);
      setRequestError('');
      setRequestConfirmation(result);
    },
    onError: (err, _trackId, session) => {
      if (session !== sessionRef.current) return;
      setRequestError(err.response?.data?.error || err.message || 'Não foi possível enviar seu pedido.');
    }
  });

  const suggestionMutation = useMutation({
    onMutate: () => sessionRef.current,
    mutationFn: async (payload) => {
      const response = await api.post('/dj/jukebox/suggestions', payload);
      return response.data;
    },
    onSuccess: (result, _payload, session) => {
      if (session !== sessionRef.current) return;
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
      confirmationRemainingMs,
      confirmationDurationMs: SUCCESS_RESET_MS,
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
