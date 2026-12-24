import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const WEEK_DAYS = [
  { key: 'SEG', short: 'Seg', label: 'Segunda' },
  { key: 'TER', short: 'Ter', label: 'Terça' },
  { key: 'QUA', short: 'Qua', label: 'Quarta' },
  { key: 'QUI', short: 'Qui', label: 'Quinta' },
  { key: 'SEX', short: 'Sex', label: 'Sexta' },
  { key: 'SAB', short: 'Sáb', label: 'Sábado' },
  { key: 'DOM', short: 'Dom', label: 'Domingo' }
];

export function useSystem() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('general');

  const { data: settings, isLoading, isError } = useQuery({
    queryKey: ['systemSettings'],
    queryFn: async () => {
      const response = await api.get('/system');
      return response.data.settings;
    }
  });

  const saveMutation = useMutation({
    mutationFn: async ({ payload, visibilityOnly }) => {
      if (visibilityOnly) await api.patch('/system/public-pricing', { visible: payload.publicPricingVisible });
      else await api.post('/system', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['printer-config'] });
      queryClient.invalidateQueries({ queryKey: ['systemSettings'] });
      queryClient.invalidateQueries({ queryKey: ['operational-summary'] });
      queryClient.invalidateQueries({ queryKey: ['marketing-site-config'] });
    }
  });

  return {
    state: { settings, isLoading, isError, activeTab },
    actions: { setActiveTab },
    mutations: { saveMutation }
  };
}
