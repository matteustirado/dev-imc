import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

const EMPTY_LOCKERS = [];

export const MAX_COLUMN_HEIGHT_CM = 195;

export function buildLockerColumns(lockers = [], tiers = []) {
  const columns = [];
  let currentRows = [];
  let currentHeight = 0;
  let pendingHalfWidth = null;

  lockers.forEach((locker) => {
    const tierObj = tiers.find((t) => t.id === locker.tierId);
    const actualHeight = tierObj && Number(tierObj.height) > 0 ? Number(tierObj.height) : 22;
    const actualWidth = tierObj && Number(tierObj.width) > 0 ? Number(tierObj.width) : 30;
    const isHalfWidth = actualWidth <= 16;

    if (isHalfWidth) {
      if (pendingHalfWidth) {
        pendingHalfWidth.items.push(locker);
        pendingHalfWidth = null;
      } else {
        if (currentHeight + actualHeight > MAX_COLUMN_HEIGHT_CM && currentRows.length > 0) {
          columns.push({ rows: currentRows, height: currentHeight });
          currentRows = [];
          currentHeight = 0;
        }
        const newRow = { id: `${locker.id}_row`, isHalfWidth: true, height: actualHeight, items: [locker] };
        currentRows.push(newRow);
        currentHeight += actualHeight;
        pendingHalfWidth = newRow;
      }
    } else {
      pendingHalfWidth = null;
      if (currentHeight + actualHeight > MAX_COLUMN_HEIGHT_CM && currentRows.length > 0) {
        columns.push({ rows: currentRows, height: currentHeight });
        currentRows = [];
        currentHeight = 0;
      }
      currentRows.push({ id: `${locker.id}_row`, isHalfWidth: false, height: actualHeight, items: [locker] });
      currentHeight += actualHeight;
    }
  });

  if (currentRows.length > 0) {
    columns.push({ rows: currentRows, height: currentHeight });
  }

  return columns;
}

export function useLockers() {
  const queryClient = useQueryClient();

  const { data: tiers = [], isLoading: isLoadingTiers } = useQuery({
    queryKey: ['lockerTiers'],
    queryFn: async () => {
      const response = await api.get('/lockers/tiers');
      return response.data;
    },
    staleTime: 1000 * 60 * 10
  });

  const { data: lockers = EMPTY_LOCKERS, isLoading: isLoadingLockers } = useQuery({
    queryKey: ['lockers'],
    queryFn: async () => {
      const response = await api.get('/lockers');
      return response.data;
    },
    staleTime: 1000 * 30
  });

  useEffect(() => {
    const expiries = lockers.map((locker) => Date.parse(locker.reservedUntil)).filter(Number.isFinite);
    if (!expiries.length) return;
    const timer = setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ['lockers'] });
      queryClient.invalidateQueries({ queryKey: ['operational-summary'] });
    }, Math.max(500, Math.min(...expiries) - Date.now() + 100));
    return () => clearTimeout(timer);
  }, [lockers, queryClient]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['lockerTiers'] });
    queryClient.invalidateQueries({ queryKey: ['lockers'] });
  };

  const saveTierMutation = useMutation({
    mutationFn: async (tierData) => {
      const response = await api.post('/lockers/tiers', tierData);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const deleteTierMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/lockers/tiers/${id}`);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const addLockersBatchMutation = useMutation({
    mutationFn: async ({ qty, tierId }) => {
      const response = await api.post('/lockers/batch', { qty, tierId });
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const updateLockerMutation = useMutation({
    mutationFn: async ({ id, number, tierId, status }) => {
      const response = await api.put(`/lockers/${id}`, { number, tierId, status });
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const deleteLockerMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/lockers/${id}`);
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const clearLockersMutation = useMutation({
    mutationFn: async () => {
      const response = await api.delete('/lockers/clear');
      return response.data;
    },
    onSuccess: invalidateAll
  });

  const swapLockerMutation = useMutation({
    mutationFn: async ({ checkInId, newLockerId }) => {
      const response = await api.post('/lockers/swap', { checkInId, newLockerId });
      return response.data;
    },
    onSuccess: () => {
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ['active-checkins'] });
    }
  });

  const findActiveCheckIn = async (query) => {
    const response = await api.get('/lockers/find-checkin', { params: { q: query } });
    return response.data;
  };

  return {
    state: {
      tiers,
      lockers,
      isLoading: isLoadingTiers || isLoadingLockers,
      isLoadingTiers,
      isLoadingLockers
    },
    actions: {
      findActiveCheckIn
    },
    mutations: {
      saveTierMutation,
      deleteTierMutation,
      addLockersBatchMutation,
      updateLockerMutation,
      deleteLockerMutation,
      clearLockersMutation,
      swapLockerMutation
    }
  };
}