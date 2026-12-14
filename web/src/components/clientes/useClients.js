import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const CLIENT_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ACTIVE', label: 'Ativos' },
  { value: 'BLOCKED', label: 'Bloqueados' },
  { value: 'FOREIGNER', label: 'Estrangeiros' }
];

export function formatClientDate(isoValue) {
  if (!isoValue) return '--';
  const clean = String(isoValue).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean.split('-').reverse().join('/');
  }
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleDateString('pt-BR');
}

export function formatClientDateTime(isoValue) {
  if (!isoValue) return '--';
  const d = new Date(isoValue);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function maskCpfInput(raw) {
  return String(raw || '')
    .replace(/\D/g, '')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})/, '$1-$2')
    .replace(/(-\d{2})\d+?$/, '$1');
}

export function useClients(selectedClientId = null) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const { data: listData, isLoading: isLoadingList } = useQuery({
    queryKey: ['clients'],
    queryFn: async () => {
      const response = await api.get('/clients');
      return response.data;
    },
    staleTime: 15000
  });

  const { data: detailData, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['client-detail', selectedClientId],
    queryFn: async () => {
      const response = await api.get(`/clients/${selectedClientId}`);
      return response.data.client;
    },
    enabled: Boolean(selectedClientId),
    staleTime: 10000
  });

  const invalidateClients = (clientId = null) => {
    queryClient.invalidateQueries({ queryKey: ['clients'] });
    if (clientId) {
      queryClient.invalidateQueries({ queryKey: ['client-detail', clientId] });
    }
  };

  const updateClientMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const response = await api.patch(`/clients/${id}`, payload);
      return response.data;
    },
    onSuccess: (data) => {
      setError('');
      setFeedback('Dados do cliente atualizados com sucesso.');
      invalidateClients(data?.client?.id);
    },
    onError: (err) => {
      setFeedback('');
      setError(err.response?.data?.error || 'Erro ao atualizar dados do cliente.');
    }
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ id, newPassword }) => {
      const response = await api.post(`/clients/${id}/reset-password`, {
        newPassword: newPassword || undefined
      });
      return response.data;
    },
    onSuccess: () => {
      setError('');
      setFeedback('Senha redefinida e sessões antigas encerradas.');
    },
    onError: (err) => {
      setFeedback('');
      setError(err.response?.data?.error || 'Erro ao redefinir senha.');
    }
  });

  const toggleBlockMutation = useMutation({
    mutationFn: async ({ id, isBlocked, reason }) => {
      const response = await api.patch(`/clients/${id}/block`, { isBlocked, reason });
      return response.data;
    },
    onSuccess: (data) => {
      setError('');
      setFeedback(
        data?.client?.isBlocked
          ? 'Conta bloqueada com sucesso.'
          : 'Conta desbloqueada com sucesso.'
      );
      invalidateClients(data?.client?.id);
    },
    onError: (err) => {
      setFeedback('');
      setError(err.response?.data?.error || 'Erro ao alterar bloqueio da conta.');
    }
  });

  const deleteClientMutation = useMutation({
    mutationFn: async ({ id, reason }) => {
      const response = await api.delete(`/clients/${id}`, {
        data: { reason }
      });
      return response.data;
    },
    onSuccess: () => {
      setError('');
      setFeedback('Conta arquivada e credenciais liberadas.');
      invalidateClients();
    },
    onError: (err) => {
      setFeedback('');
      setError(err.response?.data?.error || 'Erro ao excluir conta do cliente.');
    }
  });

  return {
    clients: listData?.clients || [],
    counts: listData?.counts || { ALL: 0, ACTIVE: 0, BLOCKED: 0, FOREIGNER: 0, ARCHIVED: 0 },
    clientDetail: detailData || null,
    isLoadingList,
    isLoadingDetail,
    error,
    feedback,
    setError,
    setFeedback,
    mutations: {
      updateClientMutation,
      resetPasswordMutation,
      toggleBlockMutation,
      deleteClientMutation
    }
  };
}