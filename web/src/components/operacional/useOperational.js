import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';

export function useOperational(unitId, enabled = true) {
  return useQuery({
    queryKey: ['operational-summary', unitId],
    queryFn: async ({ signal }) => {
      const response = await api.get('/operational/summary', { signal });
      return response.data;
    },
    enabled: Boolean(unitId) && enabled,
    refetchInterval: 15000,
    staleTime: 10000
  });
}

export function useOperationalHistory({ filter = 'ALL', search = '', enabled = true }) {
  const { user } = useAuth();
  const unitId = user?.unitId;

  return useQuery({
    queryKey: ['operational-history', unitId, filter, search],
    queryFn: async ({ signal }) => {
      const response = await api.get('/operational/history', {
        signal,
        params: { filter, search }
      });
      return response.data;
    },
    enabled: Boolean(unitId) && enabled,
    staleTime: 5000
  });
}