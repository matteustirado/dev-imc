import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const INITIAL_TICKET_FORM = {
  id: null,
  subject: 'erro',
  title: '',
  description: '',
  imageBase64: null
};

export const TICKET_SUBJECTS = [
  { value: 'erro', label: 'Erro no Sistema (Bug)' },
  { value: 'ferramenta', label: 'Solicitar Nova Ferramenta/Ideia' },
  { value: 'acesso', label: 'Problemas de Acesso/Senha' },
  { value: 'presencial', label: 'Suporte Presencial (Hardware)' },
  { value: 'outros', label: 'Outros' }
];

export function useSupport({ scope = 'unit' } = {}) {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState('list');
  const [formData, setFormData] = useState(INITIAL_TICKET_FORM);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [error, setError] = useState('');

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['support-tickets', scope],
    queryFn: async () => {
      const response = await api.get('/support/tickets', {
        params: scope === 'all' ? { scope: 'all' } : undefined
      });
      return response.data;
    }
  });

  const selectedTicket = tickets.find((t) => t.id === selectedTicketId) || null;

  const createTicketMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/support/tickets', payload);
      return response.data;
    },
    onSuccess: () => {
      setError('');
      setFormData(INITIAL_TICKET_FORM);
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      setViewMode('list');
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao abrir chamado.');
    }
  });

  const sendMessageMutation = useMutation({
    mutationFn: async ({ id, text }) => {
      const response = await api.post(`/support/tickets/${id}/messages`, { text });
      return response.data;
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao enviar mensagem.');
    }
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }) => {
      const response = await api.patch(`/support/tickets/${id}/status`, { status });
      return response.data;
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['dev-overview'] });
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao atualizar status do chamado.');
    }
  });

  return {
    state: {
      tickets,
      isLoading,
      viewMode,
      formData,
      selectedTicketId,
      selectedTicket,
      error
    },
    actions: {
      setViewMode,
      setFormData,
      setSelectedTicketId,
      setError
    },
    mutations: {
      createTicketMutation,
      sendMessageMutation,
      updateStatusMutation
    }
  };
}

export function useDevConsole(enabled = true) {
  const queryClient = useQueryClient();
  const [testLogs, setTestLogs] = useState([]);

  const overviewQuery = useQuery({
    queryKey: ['dev-overview'],
    queryFn: async () => {
      const response = await api.get('/support/dev/overview');
      return response.data;
    },
    enabled,
    refetchInterval: 15000
  });

  const runTestMutation = useMutation({
    mutationFn: async (action) => {
      const response = await api.post('/support/dev/test', { action });
      return response.data;
    },
    onSuccess: (data) => {
      setTestLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          action: data.action,
          ok: true,
          summary: data.summary,
          time: new Date().toLocaleTimeString('pt-BR')
        },
        ...prev.slice(0, 19)
      ]);
      queryClient.invalidateQueries({ queryKey: ['dev-overview'] });
    },
    onError: (err, action) => {
      setTestLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          action,
          ok: false,
          summary: err.response?.data?.error || 'Falha ao executar teste.',
          time: new Date().toLocaleTimeString('pt-BR')
        },
        ...prev.slice(0, 19)
      ]);
    }
  });

  return {
    overview: overviewQuery.data || null,
    isLoading: overviewQuery.isLoading,
    isFetching: overviewQuery.isFetching,
    refetch: overviewQuery.refetch,
    testLogs,
    clearLogs: () => setTestLogs([]),
    runTest: (action) => runTestMutation.mutate(action),
    isRunningTest: runTestMutation.isPending,
    runningAction: runTestMutation.variables
  };
}