import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';

export function useOperational(unitId, enabled = true) {
  return useQuery({
    queryKey: ['operational-summary', unitId],
    queryFn: async () => {
      const response = await api.get('/operational/summary');
      return response.data;
    },
    enabled: Boolean(unitId) && enabled,
    refetchInterval: 15000,
    staleTime: 10000
  });
}

export function useOperationalHistory({ filter = 'ALL', search = '', enabled = true }) {
  return useQuery({
    queryKey: ['operational-history', filter, search],
    queryFn: async () => {
      const response = await api.get('/operational/history', {
        params: { filter, search }
      });
      return response.data;
    },
    enabled,
    staleTime: 5000
  });
}