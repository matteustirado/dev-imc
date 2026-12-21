import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
export { MENU_GROUPS } from './menuCategories';

export const INITIAL_FORM = {
  id: null,
  name: '',
  description: '',
  ingredients: [''],
  stockComponents: [],
  allergyAlert: '',
  group: 'Bebidas',
  category: '',
  fulfillmentStation: 'SOFT',
  preparationMethod: '',
  price: '',
  vipPrice: '',
  isDraft: false,
  isAvailable: true,
  isActive: true,
  imageBase64: null,
  promotions: []
};

export const FULFILLMENT_STATIONS = [
  {
    value: 'SOFT',
    title: 'Atendente de Bar',
    subtitle: 'Itens prontos · Água, latas, cervejas, snacks'
  },
  {
    value: 'PREP',
    title: 'Barman · Preparo',
    subtitle: 'Drinks e pratos montados na hora (exibe receita)'
  },
  {
    value: 'NONE',
    title: 'Sem Fila de Bar',
    subtitle: 'Adicionais e serviços entregues na recepção'
  }
];

export function useMenu() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState('list');
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [error, setError] = useState('');

  const { data: menuItems, isLoading, isError, refetch } = useQuery({
    queryKey: ['menuItems'],
    queryFn: async () => {
      const response = await api.get('/catalog');
      return response.data;
    }
  });

  const saveMutation = useMutation({
    mutationFn: async (item) => {
      const cleanedIngredients = (item.ingredients || []).filter((ing) => ing.trim() !== '');
      const cleanedComponents = (item.stockComponents || [])
        .filter((c) => c.inventoryItemId && parseFloat(c.quantity) > 0)
        .map((c) => ({
          inventoryItemId: c.inventoryItemId,
          quantity: parseFloat(c.quantity)
        }));

      const isServiceOrAdd = item.group === 'Adicionais' || item.group === 'Serviços';
      const fulfillmentStation = isServiceOrAdd ? 'NONE' : (item.fulfillmentStation || 'SOFT');
      const preparationMethod = fulfillmentStation === 'PREP' ? (item.preparationMethod || '').trim() : '';
      const rawPriceEmpty = item.price === '' || item.price === null || item.price === undefined;
      const isDraft = Boolean(item.isDraft) || rawPriceEmpty;

      const payload = {
        ...item,
        isDraft,
        isAvailable: isDraft ? false : Boolean(item.isAvailable),
        fulfillmentStation,
        preparationMethod,
        ingredients: cleanedIngredients,
        stockComponents: cleanedComponents
      };

      const response = await api.post('/catalog', payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
      queryClient.invalidateQueries({ queryKey: ['menuCategories'] });
      setFormData(INITIAL_FORM);
      setError('');
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar produto.')
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: async (id) => {
      await api.patch(`/catalog/${id}/availability`);
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao alterar disponibilidade.')
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/catalog/${id}`);
    },
    onSuccess: () => { setError(''); queryClient.invalidateQueries({ queryKey: ['menuItems'] }); },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao retirar produto do cardápio.')
  });

  const togglePromoMutation = useMutation({
    mutationFn: async () => null,
    onSuccess: () => { setError(''); queryClient.invalidateQueries({ queryKey: ['menuItems'] }); },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao retirar produto do cardápio.')
  });

  return {
    state: { viewMode, formData, error, menuItems, isLoading, isError, refetch },
    actions: { setViewMode, setFormData, setError },
    mutations: { saveMutation, toggleAvailabilityMutation, deleteMutation, togglePromoMutation }
  };
}
