import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

const PRESENCE_EVENTS = ['new_checkin', 'checkout_completed', 'return_reopened', 'returns_updated'];

export function useBarPresence(unitId, socket) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['bar-presence', unitId],
    queryFn: async ({ signal }) => (await api.get('/consumption/presence', { signal })).data,
    enabled: Boolean(unitId),
    staleTime: 10000,
    refetchInterval: 15000
  });

  useEffect(() => {
    if (!socket || !unitId) return;
    const refresh = (payload) => {
      if (payload?.unitId && payload.unitId !== unitId) return;
      queryClient.invalidateQueries({ queryKey: ['bar-presence', unitId] });
    };
    PRESENCE_EVENTS.forEach((event) => socket.on(event, refresh));
    socket.on('connect', refresh);
    return () => {
      PRESENCE_EVENTS.forEach((event) => socket.off(event, refresh));
      socket.off('connect', refresh);
    };
  }, [unitId, socket, queryClient]);

  return query;
}
