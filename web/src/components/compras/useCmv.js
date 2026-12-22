import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildPeriodPreset(preset) {
  const today = new Date();
  const endDate = toIsoDate(today);

  if (preset === '7D') {
    const start = new Date(today.getTime() - 6 * 86400000);
    return { startDate: toIsoDate(start), endDate };
  }
  if (preset === '15D') {
    const start = new Date(today.getTime() - 14 * 86400000);
    return { startDate: toIsoDate(start), endDate };
  }
  if (preset === 'MONTH') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { startDate: toIsoDate(start), endDate };
  }
  const start = new Date(today.getTime() - 29 * 86400000);
  return { startDate: toIsoDate(start), endDate };
}

export function useCmv() {
  const queryClient = useQueryClient();
  const initialRange = buildPeriodPreset('30D');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [cmvError, setCmvError] = useState('');

  const { data: engineering, isLoading: loadingEngineering } = useQuery({
    queryKey: ['cmv-engineering'],
    queryFn: async () => {
      const res = await api.get('/stock/cmv/engineering');
      return res.data;
    }
  });

  const { data: closing, isLoading: loadingClosing, error: closingError } = useQuery({
    queryKey: ['cmv-closing', startDate, endDate],
    queryFn: async () => {
      const res = await api.get(`/stock/cmv/closing?startDate=${startDate}&endDate=${endDate}`);
      return res.data;
    },
    enabled: Boolean(startDate && endDate && startDate <= endDate)
  });

  const freezeVersionMutation = useMutation({
    mutationFn: async (versionId) => {
      const res = await api.patch(`/stock/recipes/versions/${versionId}/freeze`);
      return res.data;
    },
    onSuccess: () => {
      setCmvError('');
      queryClient.invalidateQueries({ queryKey: ['cmv-engineering'] });
      queryClient.invalidateQueries({ queryKey: ['recipes'] });
    },
    onError: (err) => setCmvError(err.response?.data?.error || 'Erro ao congelar versão da ficha.')
  });

  const applyPreset = (preset) => {
    const range = buildPeriodPreset(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  return {
    state: {
      startDate,
      endDate,
      engineering,
      closing,
      loadingEngineering,
      loadingClosing,
      cmvError
    },
    actions: {
      setStartDate,
      setEndDate,
      applyPreset,
      setCmvError
    },
    mutations: {
      freezeVersionMutation
    }
  };
}
