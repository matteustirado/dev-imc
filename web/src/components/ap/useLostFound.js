import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export function getInitialLostFoundForm() {
  return {
    id: null,
    type: 'object',
    docType: 'RG',
    docName: '',
    docNumber: '',
    objName: '',
    objColor: '',
    dateFound: new Date().toISOString().split('T')[0],
    foundBy: '',
    imageBase64: null,
    status: 'stored'
  };
}

export const INITIAL_LF_FORM = getInitialLostFoundForm();

export const DOC_TYPES = [
  { value: 'RG', label: 'RG / Identidade' },
  { value: 'CNH', label: 'CNH / Habilitação' },
  { value: 'CPF', label: 'CPF' },
  { value: 'Cartao', label: 'Cartão de Banco/Crédito' },
  { value: 'Passaporte', label: 'Passaporte' },
  { value: 'Outro', label: 'Outro Documento' }
];

export function useLostFound() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState('list');
  const [formData, setFormData] = useState(() => getInitialLostFoundForm());
  const [error, setError] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['lostFound'],
    queryFn: async () => {
      const response = await api.get('/lost-found');
      return response.data;
    }
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const response = await api.post('/lost-found', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lostFound'] });
      setError('');
      setFormData(getInitialLostFoundForm());
      setViewMode('list');
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao registrar item.');
    }
  });

  const returnItemMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.patch(`/lost-found/${id}/return`);
      return response.data;
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['lostFound'] });
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao marcar item como devolvido.');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/lost-found/${id}`);
      return response.data;
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['lostFound'] });
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao excluir item.');
    }
  });

  return {
    state: { items, isLoading, viewMode, formData, error },
    actions: { setViewMode, setFormData, setError },
    mutations: { saveMutation, returnItemMutation, deleteMutation }
  };
}