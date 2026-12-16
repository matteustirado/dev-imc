import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useMenu, MENU_GROUPS } from '../cardapio/useMenu';

export const INITIAL_VOUCHER_FORM = {
  id: null,
  name: '',
  code: '',
  description: '',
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
    description: '',
    clientCriteriaType: 'NONE',
    birthdayWindow: 'DAY',
    minAge: '',
    maxAge: '',
    signupStartDate: '',
    signupEndDate: '',
    maxUsesPerClient: '',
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

export const CLIENT_CRITERIA_TYPES = [
  { value: 'NONE', label: 'Sem critério de cadastro (Geral)' },
  { value: 'BIRTHDAY', label: 'Aniversariante (Data de nascimento do site)' },
  { value: 'AGE_RANGE', label: 'Faixa Etária (Idade mínima / máxima)' },
  { value: 'SIGNUP_PERIOD', label: 'Período de Cadastro no Site' }
];

export const BIRTHDAY_WINDOWS = [
  { value: 'DAY', label: 'Dia exato do aniversário' },
  { value: 'WEEK', label: 'Semana do aniversário (Seg a Dom)' },
  { value: 'MONTH', label: 'Mês inteiro do aniversário' }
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
    id: 'birthday_vip',
    label: 'Aniversariante VIP',
    patch: {
      name: 'Aniversariante VIP',
      code: '',
      description: 'Entrada gratuita automática para clientes cadastrados no site no dia do aniversário. Conferir documento com foto na portaria.',
      triggerMode: 'AUTOMATIC',
      appliesTo: 'ENTRY',
      type: 'indefinido',
      weekDays: [],
      benefitType: 'vip',
      benefitValue: '',
      rules: {
        ...INITIAL_VOUCHER_FORM.rules,
        description: 'Entrada gratuita automática para clientes cadastrados no site no dia do aniversário. Conferir documento com foto na portaria.',
        clientCriteriaType: 'BIRTHDAY',
        birthdayWindow: 'DAY',
        maxUsesPerClient: ''
      }
    }
  },
  {
    id: 'young_vip',
    label: 'VIP por Idade (Quinta)',
    patch: {
      name: 'Quinta Jovem VIP (18 a 25 anos)',
      code: '',
      description: 'Entrada VIP automática às quintas-feiras para clientes cadastrados entre 18 e 25 anos.',
      triggerMode: 'AUTOMATIC',
      appliesTo: 'ENTRY',
      type: 'semanal',
      weekDays: ['QUI'],
      benefitType: 'vip',
      benefitValue: '',
      rules: {
        ...INITIAL_VOUCHER_FORM.rules,
        description: 'Entrada VIP automática às quintas-feiras para clientes cadastrados entre 18 e 25 anos.',
        clientCriteriaType: 'AGE_RANGE',
        minAge: '18',
        maxAge: '25'
      }
    }
  },
  {
    id: 'signup_welcome',
    label: 'Boas-Vindas (Cadastro)',
    patch: {
      name: 'Boas-Vindas Novos Cadastros',
      code: '',
      description: 'Desconto autoaplicável de uso único para clientes que criaram conta no site durante o período da campanha.',
      triggerMode: 'AUTOMATIC',
      appliesTo: 'ENTRY',
      type: 'indefinido',
      weekDays: [],
      benefitType: 'percent',
      benefitValue: '50',
      rules: {
        ...INITIAL_VOUCHER_FORM.rules,
        description: 'Desconto autoaplicável de uso único para clientes que criaram conta no site durante o período da campanha.',
        clientCriteriaType: 'SIGNUP_PERIOD',
        maxUsesPerClient: '1'
      }
    }
  },
  {
    id: 'companion',
    label: 'Entrada em Dupla (2º Grátis)',
    patch: {
      name: 'Promoção Dupla (2º Não Paga)',
      code: 'DUPLA',
      description: 'Ao aplicar na entrada do 1º cliente, informa-se o acompanhante para gerar o voucher filho de entrada gratuita.',
      triggerMode: 'CODE',
      appliesTo: 'ENTRY',
      type: 'indefinido',
      weekDays: [],
      benefitType: 'companion_entry',
      benefitValue: '',
      rules: {
        ...INITIAL_VOUCHER_FORM.rules,
        description: 'Ao aplicar na entrada do 1º cliente, informa-se o acompanhante para gerar o voucher filho de entrada gratuita.',
        companionDiscountPercent: 100,
        primaryDiscountPercent: 0,
        childValidityMinutes: 30
      }
    }
  },
  {
    id: 'double_friday',
    label: 'Rodada Dupla de Sexta',
    patch: {
      name: 'Rodada Dupla de Sexta',
      code: '',
      description: 'Compre 1 drink ou cerveja e ganhe outro igual automaticamente nas sextas-feiras.',
      triggerMode: 'AUTOMATIC',
      appliesTo: 'CONSUMPTION',
      type: 'semanal',
      weekDays: ['SEX'],
      timeStart: '20:00',
      timeEnd: '23:00',
      benefitType: 'buy_x_get_y',
      benefitValue: '',
      rules: {
        ...INITIAL_VOUCHER_FORM.rules,
        description: 'Compre 1 drink ou cerveja e ganhe outro igual automaticamente nas sextas-feiras.',
        buyQty: 1,
        getQty: 1,
        targetScope: 'CATEGORIES',
        targetCategories: ['Drinks', 'Cervejas']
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
