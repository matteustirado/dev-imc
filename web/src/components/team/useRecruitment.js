import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const RECRUITMENT_STATUS_OPTIONS = [
  {
    value: 'RECEIVED',
    label: 'Recebido',
    badgeClass: 'bg-accent-soft text-accent border-accent/30'
  },
  {
    value: 'REVIEWING',
    label: 'Em Análise',
    badgeClass: 'bg-warning-soft text-warning border-warning/30'
  },
  {
    value: 'INTERVIEW',
    label: 'Entrevista',
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
  },
  {
    value: 'HIRED',
    label: 'Contratado',
    badgeClass: 'bg-success-soft text-success border-success/30'
  },
  {
    value: 'ARCHIVED',
    label: 'Arquivado',
    badgeClass: 'bg-solid-panel text-ink-muted border-solid-border-strong'
  }
];

export function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(0)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatApplicationDate(isoValue) {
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

export function useRecruitment(enabled = true) {
  const queryClient = useQueryClient();
  const [downloadingId, setDownloadingId] = useState(null);
  const [actionError, setActionError] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['recruitment'],
    queryFn: async () => {
      const response = await api.get('/team/recruitment');
      return response.data;
    },
    enabled,
    staleTime: 15000
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status, internalNotes }) => {
      const response = await api.patch(`/team/recruitment/${id}`, {
        status,
        internalNotes
      });
      return response.data;
    },
    onSuccess: () => {
      setActionError('');
      queryClient.invalidateQueries({ queryKey: ['recruitment'] });
    },
    onError: (err) => {
      setActionError(err.response?.data?.error || 'Erro ao atualizar candidatura.');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/team/recruitment/${id}`);
      return response.data;
    },
    onSuccess: () => {
      setActionError('');
      queryClient.invalidateQueries({ queryKey: ['recruitment'] });
    },
    onError: (err) => {
      setActionError(err.response?.data?.error || 'Erro ao excluir candidatura.');
    }
  });

  const downloadResume = useCallback(async (application) => {
    if (!application?.id) return;
    setDownloadingId(application.id);
    setActionError('');

    try {
      const response = await api.get(`/team/recruitment/${application.id}/resume`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = String(application.fullName || 'curriculo')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40) || 'candidato';
      a.href = url;
      a.download = `curriculo_${application.protocol || application.id}_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.response?.data?.error || 'Não foi possível baixar o currículo PDF.');
    } finally {
      setDownloadingId(null);
    }
  }, []);

  return {
    applications: data?.applications || [],
    areas: data?.areas || [],
    counts: data?.counts || { ALL: 0, RECEIVED: 0, REVIEWING: 0, INTERVIEW: 0, HIRED: 0, ARCHIVED: 0 },
    isLoading,
    downloadingId,
    actionError,
    setActionError,
    refetch,
    downloadResume,
    updateMutation,
    deleteMutation
  };
}