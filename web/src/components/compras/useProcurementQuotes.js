import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export function useProcurementQuotes() {
  const queryClient = useQueryClient();
  const [selectedRoundId, setSelectedRoundId] = useState(null);
  const [rankingMode, setRankingMode] = useState('EFFECTIVE_COST');
  const [quoteError, setQuoteError] = useState('');

  const invalidateQuotes = () => {
    queryClient.invalidateQueries({ queryKey: ['quote-rounds'] });
    queryClient.invalidateQueries({ queryKey: ['quote-round-detail'] });
    queryClient.invalidateQueries({ queryKey: ['requisitions'] });
    queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
    queryClient.invalidateQueries({ queryKey: ['purchases'] });
    queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    queryClient.invalidateQueries({ queryKey: ['stockItems'] });
    queryClient.invalidateQueries({ queryKey: ['cmv-engineering'] });
  };

  const { data: rounds = [], isLoading: loadingRounds } = useQuery({
    queryKey: ['quote-rounds'],
    queryFn: async () => {
      const res = await api.get('/stock/quotes');
      return res.data;
    }
  });

  const { data: roundDetail, isLoading: loadingDetail } = useQuery({
    queryKey: ['quote-round-detail', selectedRoundId, rankingMode],
    queryFn: async () => {
      const res = await api.get(`/stock/quotes/${selectedRoundId}?rankingMode=${rankingMode}`);
      return res.data;
    },
    enabled: Boolean(selectedRoundId)
  });

  const createRequisitionMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/stock/requisitions', payload);
      return res.data;
    },
    onSuccess: (data) => {
      setQuoteError('');
      invalidateQuotes();
      if (data?.quoteRound?.id) {
        setSelectedRoundId(data.quoteRound.id);
      }
    },
    onError: (err) => {
      setQuoteError(err.response?.data?.error || 'Erro ao criar rodada de cotação.');
    }
  });

  const cancelRoundMutation = useMutation({
    mutationFn: async ({ roundId, reason }) => {
      const res = await api.patch(`/stock/quotes/${roundId}/cancel`, { reason });
      return res.data;
    },
    onSuccess: () => {
      setQuoteError('');
      invalidateQuotes();
    },
    onError: (err) => {
      setQuoteError(err.response?.data?.error || 'Erro ao cancelar rodada de cotação.');
    }
  });

  const saveOfferMutation = useMutation({
    mutationFn: async ({ roundId, payload }) => {
      const res = await api.post(`/stock/quotes/${roundId}/offers`, payload);
      return res.data;
    },
    onSuccess: () => {
      setQuoteError('');
      invalidateQuotes();
    },
    onError: (err) => {
      setQuoteError(err.response?.data?.error || 'Erro ao registrar oferta.');
    }
  });

  const deleteOfferMutation = useMutation({
    mutationFn: async (offerId) => {
      const res = await api.delete(`/stock/quotes/offers/${offerId}`);
      return res.data;
    },
    onSuccess: () => {
      setQuoteError('');
      invalidateQuotes();
    },
    onError: (err) => {
      setQuoteError(err.response?.data?.error || 'Erro ao remover oferta.');
    }
  });

  const selectOfferMutation = useMutation({
    mutationFn: async ({ offerId, payload }) => {
      const res = await api.patch(`/stock/quotes/offers/${offerId}/select`, payload);
      return res.data;
    },
    onSuccess: () => {
      setQuoteError('');
      invalidateQuotes();
    },
    onError: (err) => {
      setQuoteError(err.response?.data?.error || 'Erro ao selecionar oferta.');
    }
  });

  const generateOrdersMutation = useMutation({
    mutationFn: async ({ roundId, payload }) => {
      const res = await api.post(`/stock/quotes/${roundId}/generate-orders`, payload);
      return res.data;
    },
    onSuccess: () => {
      setQuoteError('');
      invalidateQuotes();
    },
    onError: (err) => {
      setQuoteError(err.response?.data?.error || 'Erro ao gerar pedidos a partir da cotação.');
    }
  });

  return {
    state: {
      selectedRoundId,
      rankingMode,
      rounds,
      roundDetail,
      loadingRounds,
      loadingDetail,
      quoteError
    },
    actions: {
      setSelectedRoundId,
      setRankingMode,
      setQuoteError
    },
    mutations: {
      createRequisitionMutation,
      cancelRoundMutation,
      saveOfferMutation,
      deleteOfferMutation,
      selectOfferMutation,
      generateOrdersMutation
    }
  };
}
