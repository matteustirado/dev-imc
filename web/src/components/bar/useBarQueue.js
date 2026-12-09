import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export function useBarQueue({ station, unitId, socket }) {
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [deliverError, setDeliverError] = useState('');

  const { data: queue = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ['barQueue', station],
    queryFn: async () => {
      const response = await api.get('/consumption/queue', {
        params: { station }
      });
      return response.data;
    },
    refetchInterval: 15000
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleQueueUpdated = (payload) => {
      if (payload?.unitId && unitId && payload.unitId !== unitId) return;
      if (!payload?.stations || payload.stations.includes(station)) {
        queryClient.invalidateQueries({ queryKey: ['barQueue', station] });
      }
    };

    socket.on('bar_queue_updated', handleQueueUpdated);
    return () => {
      socket.off('bar_queue_updated', handleQueueUpdated);
    };
  }, [socket, station, unitId, queryClient]);

  const deliverMutation = useMutation({
    mutationFn: async (orderItemId) => {
      const response = await api.patch(`/consumption/queue/${orderItemId}/deliver`);
      return response.data;
    },
    onMutate: async (orderItemId) => {
      setDeliverError('');
      await queryClient.cancelQueries({ queryKey: ['barQueue', station] });
      const previous = queryClient.getQueryData(['barQueue', station]);
      queryClient.setQueryData(['barQueue', station], (old = []) =>
        old.filter((item) => item.id !== orderItemId)
      );
      return { previous };
    },
    onError: (err, _orderItemId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['barQueue', station], context.previous);
      }
      setDeliverError(err.response?.data?.error || 'Erro ao confirmar entrega do pedido.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['barQueue', station] });
    }
  });

  return {
    state: {
      queue,
      isLoading,
      isFetching,
      nowMs,
      deliverError,
      isConnected: Boolean(socket?.connected)
    },
    actions: {
      refetch,
      deliverItem: (orderItemId) => deliverMutation.mutate(orderItemId),
      clearError: () => setDeliverError('')
    },
    mutations: {
      deliverMutation
    }
  };
}