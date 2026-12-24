import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export function useDjSettings(enabled = true) {
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ['dj-settings'],
    queryFn: async () => {
      const response = await api.get('/dj/settings');
      return response.data.settings;
    },
    enabled
  });

  const productsQuery = useQuery({
    queryKey: ['dj-jukebox-products'],
    queryFn: async () => {
      const response = await api.get('/dj/settings/products');
      return response.data.products || [];
    },
    enabled
  });

  const saveMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.put('/dj/settings', payload);
      return response.data.settings;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['dj-settings'], updated);
      queryClient.invalidateQueries({ queryKey: ['dj-settings'] });
    }
  });

  return {
    settings: settingsQuery.data || null,
    isLoading: settingsQuery.isLoading, isError: settingsQuery.isError,
    products: productsQuery.data || [],
    isLoadingProducts: productsQuery.isLoading,
    saveMutation
  };
}
