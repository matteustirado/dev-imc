import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useMenu, MENU_GROUPS } from '../cardapio/useMenu';

export const INITIAL_VOUCHER_FORM = {
  id: null,
  name: '',
  code: '',
  triggerMode: 'CODE',
  appliesTo: 'ENTRY',
  type: 'indefinido',
  status: 'active',
  dateStart: '',
  dateEnd: '',
  timeStart: '',
  timeEnd: '',
  weekDays: [],
  usageLimit: '',
  benefitType: 'vip',
  benefitValue: '',
  freeItems: [],
  rules: {
    companionDiscountPercent: 100,
    primaryDiscountPercent: 0,
    childValidityMinutes: 30,
    buyQty: 1,
    getQty: 1,
    targetScope: 'PRODUCTS',
    targetCategories: [],
    stackable: false
  }
};

export const TRIGGER_MODES = [
  { value: 'CODE', label: 'Código Resgatável (Manual)' },
  { value: 'AUTOMATIC', label: 'Promoção Automática (Sem Código)' }
];

export const VOUCHER_TARGETS = [
  { value: 'ENTRY', label: 'Entrada (Portaria)' },
  { value: 'LOCKER', label: 'Armário' },
  { value: 'CONSUMPTION', label: 'Consumo (Bar / PDV)' },
  { value: 'TOTAL', label: 'Conta Total' }
];

export const VOUCHER_TYPES = [
  { value: 'indefinido', label: 'Indefinido (Sempre Válido)' },
  { value: 'individual', label: 'Individual (Uso Único)' },
  { value: 'pontual', label: 'Pontual (Data Específica)' },
  { value: 'periodo', label: 'Período (Data Inicial e Final)' },
  { value: 'semanal', label: 'Semanal (Dias da Semana)' }
];

export const BENEFIT_TYPES = [
  { value: 'vip', label: 'Isenção Total (VIP)' },
  { value: 'percent', label: 'Desconto em %' },
  { value: 'fixed', label: 'Desconto em R$' },
  { value: 'fixed_price', label: 'Preço Fixo Promocional (R$)' },
  { value: 'free_item', label: 'Itens Grátis do Cardápio' },
  { value: 'companion_entry', label: 'Entrada em Dupla (Gera Voucher Filho)' },
  { value: 'buy_x_get_y', label: 'Rodada Dupla / Compre X Leve Y' }
];

export const TARGET_SCOPES = [
  { value: 'PRODUCTS', label: 'Produtos Específicos' },
  { value: 'CATEGORIES', label: 'Categorias Inteiras do Cardápio' },
  { value: 'ALL', label: 'Todo o Cardápio' }
];

export const WEEK_DAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'];

export const ALL_MENU_CATEGORIES = Object.values(MENU_GROUPS).flat();

export const VOUCHER_PRESETS = [
  {
    id: 'companion',
    label: 'Entrada em Dupla (2º Grátis)',
    patch: {
      name: 'Promoção Dupla (2º Não Paga)',
      code: 'DUPLA',
      triggerMode: 'CODE',
      appliesTo: 'ENTRY',
      type: 'indefinido',
      benefitType: 'companion_entry',
      benefitValue: '',
      rules: {
        companionDiscountPercent: 100,
        primaryDiscountPercent: 0,
        childValidityMinutes: 30,
        buyQty: 1,
        getQty: 1,
        targetScope: 'PRODUCTS',
        targetCategories: [],
        stackable: false
      }
    }
  },
  {
    id: 'double_friday',
    label: 'Rodada Dupla de Sexta',
    patch: {
      name: 'Rodada Dupla de Sexta',
      code: '',
      triggerMode: 'AUTOMATIC',
      appliesTo: 'CONSUMPTION',
      type: 'semanal',
      weekDays: ['SEX'],
      timeStart: '20:00',
      timeEnd: '23:00',
      benefitType: 'buy_x_get_y',
      benefitValue: '',
      rules: {
        companionDiscountPercent: 100,
        primaryDiscountPercent: 0,
        childValidityMinutes: 30,
        buyQty: 1,
        getQty: 1,
        targetScope: 'CATEGORIES',
        targetCategories: ['Drinks', 'Cervejas'],
        stackable: false
      }
    }
  }
];

export function useVoucher() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState('list');
  const [formData, setFormData] = useState(INITIAL_VOUCHER_FORM);
  const [errorMsg, setErrorMsg] = useState('');

  const { state: menuState } = useMenu();
  const menuItems = menuState.menuItems || [];

  const { data: vouchers = [], isLoading: isLoadingVouchers } = useQuery({
    queryKey: ['vouchers'],
    queryFn: async () => {
      const response = await api.get('/vouchers');
      return response.data;
    },
    staleTime: 1000 * 60 * 2
  });

  const { data: pendingChildren = [], isLoading: isLoadingChildren } = useQuery({
    queryKey: ['voucherChildren'],
    queryFn: async () => {
      const response = await api.get('/vouchers/children');
      return response.data;
    },
    staleTime: 1000 * 20
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['vouchers'] });
    queryClient.invalidateQueries({ queryKey: ['voucherChildren'] });
    queryClient.invalidateQueries({ queryKey: ['automaticPromotions'] });
  };

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const response = await api.post('/vouchers', data);
      return response.data;
    },
    onSuccess: () => {
      invalidateAll();
      setErrorMsg('');
      setViewMode('list');
    },
    onError: (err) => {
      setErrorMsg(err.response?.data?.error || 'Erro ao salvar voucher.');
    }
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.patch(`/vouchers/${id}/toggle`);
      return response.data;
    },
    onSuccess: invalidateAll,
    onError: (err) => {
      setErrorMsg(err.response?.data?.error || 'Erro ao alterar status.');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/vouchers/${id}`);
      return response.data;
    },
    onSuccess: invalidateAll,
    onError: (err) => {
      setErrorMsg(err.response?.data?.error || 'Erro ao excluir voucher.');
    }
  });

  return {
    state: {
      vouchers,
      pendingChildren,
      menuItems,
      isLoading: isLoadingVouchers || isLoadingChildren,
      viewMode,
      formData,
      errorMsg
    },
    actions: {
      setViewMode,
      setFormData,
      setErrorMsg
    },
    mutations: {
      saveMutation,
      toggleStatusMutation,
      deleteMutation
    }
  };
}