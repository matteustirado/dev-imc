import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export function useRecipesAndValidity({ lotStatus = 'ACTIVE' } = {}) {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['recipes'] });
    queryClient.invalidateQueries({ queryKey: ['production-batches'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-lots'] });
    queryClient.invalidateQueries({ queryKey: ['stockItems'] });
    queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
    queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
    queryClient.invalidateQueries({ queryKey: ['quote-rounds'] });
  };

  const { data: menuProducts = [] } = useQuery({
    queryKey: ['recipe-menu-products'],
    queryFn: async () => {
      const res = await api.get('/stock/menu-products');
      return res.data;
    }
  });

  const { data: recipes = [], isLoading: loadingRecipes } = useQuery({
    queryKey: ['recipes'],
    queryFn: async () => {
      const res = await api.get('/stock/recipes');
      return res.data;
    }
  });

  const { data: batches = [], isLoading: loadingBatches } = useQuery({
    queryKey: ['production-batches'],
    queryFn: async () => {
      const res = await api.get('/stock/production/batches');
      return res.data;
    }
  });

  const { data: lotsData, isLoading: loadingLots } = useQuery({
    queryKey: ['inventory-lots', lotStatus],
    queryFn: async () => {
      const res = await api.get(`/stock/lots?status=${lotStatus}`);
      return res.data;
    }
  });

  const saveRecipeMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/stock/recipes', payload);
      return res.data;
    },
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao salvar ficha técnica.')
  });

  const deleteRecipeMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/stock/recipes/${id}`);
    },
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao remover ficha técnica.')
  });

  const produceBatchMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/stock/production/batches', payload);
      return res.data;
    },
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao produzir lote.')
  });

  const planProductionMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/stock/production/plan', payload);
      return res.data;
    },
    onSuccess: (data) => {
      setActionError('');
      if (data?.requisition) invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao calcular plano de produção.')
  });

  const openLotMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/stock/lots/open', payload);
      return res.data;
    },
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao abrir lote / gerar etiqueta.')
  });

  const markPrintedMutation = useMutation({
    mutationFn: async (lotId) => {
      const res = await api.patch(`/stock/lots/${lotId}/printed`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-lots'] });
    }
  });

  const consumeLotMutation = useMutation({
    mutationFn: async (lotId) => {
      const res = await api.patch(`/stock/lots/${lotId}/consume`);
      return res.data;
    },
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao encerrar lote.')
  });

  const discardLotMutation = useMutation({
    mutationFn: async ({ lotId, payload }) => {
      const res = await api.post(`/stock/lots/${lotId}/discard`, payload);
      return res.data;
    },
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err.response?.data?.error || 'Erro ao descartar lote vencido.')
  });

  return {
    state: {
      menuProducts,
      recipes,
      batches,
      lotsSummary: lotsData?.summary || {},
      lots: lotsData?.lots || [],
      loadingRecipes,
      loadingBatches,
      loadingLots,
      actionError
    },
    actions: {
      setActionError
    },
    mutations: {
      saveRecipeMutation,
      deleteRecipeMutation,
      produceBatchMutation,
      planProductionMutation,
      openLotMutation,
      markPrintedMutation,
      consumeLotMutation,
      discardLotMutation
    }
  };
}
