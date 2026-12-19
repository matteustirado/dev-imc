import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const STORAGE_CONDITIONS = [
  'Refrigerado 2–8 °C',
  'Ambiente seco e fresco',
  'Congelado -18 °C',
  'Bar / Estação refrigerada',
  'Protegido da luz'
];

export const INITIAL_ITEM_FORM = {
  id: null,
  sku: '',
  name: '',
  category: 'Bebidas',
  family: '',
  supplier: '',
  unit: 'UN',
  baseUnit: 'un',
  packName: 'Fardo',
  unitsPerPack: 1,
  packContent: 1,
  currentStock: 0,
  minStock: 10,
  avgCost: 0,
  barcode: '',
  catalogStatus: 'ACTIVE',
  originTag: '',
  notes: '',
  isPreparedItem: false,
  requiresValidityLabel: false,
  openedShelfLifeDays: '',
  storageCondition: STORAGE_CONDITIONS[0],
  alcoholAbv: '',
  imageBase64: null
};

export const INITIAL_INVOICE_FORM = {
  id: null,
  nfNumber: '',
  supplier: '',
  purchaseOrderId: '',
  date: '',
  notes: '',
  allowExcess: false,
  items: []
};

export const INITIAL_PURCHASE_FORM = {
  id: null,
  supplier: '',
  externalRef: '',
  expectedDate: '',
  freightCost: '',
  discountAmount: '',
  notes: '',
  items: []
};

export const INITIAL_LOSS_FORM = { id: null, itemId: '', name: '', qty: '', reason: 'Quebra', obs: '' };

export const STOCK_CATEGORIES = ['Bebidas', 'Comidas', 'Insumos', 'Descartáveis', 'Limpeza'];
export const STOCK_UNITS = ['UN', 'KG', 'L', 'GRAMAS', 'ML'];
export const BASE_UNITS = [
  { value: 'un', label: 'un (unidade)' },
  { value: 'ml', label: 'ml (volume)' },
  { value: 'g', label: 'g (massa)' }
];
export const CATALOG_STATUSES = [
  { value: 'ACTIVE', label: 'Ativo' },
  { value: 'REVIEW', label: 'Em Revisão' },
  { value: 'FUTURE', label: 'Futuro' },
  { value: 'ALTERNATIVE', label: 'Alternativa' },
  { value: 'INACTIVE', label: 'Inativo' }
];
export const PACK_NAMES = ['Fardo', 'Caixa', 'Engradado', 'Pacote', 'Saco', 'Garrafa', 'Galão', 'Lata', 'Pote', 'Unidade'];
export const LOSS_REASONS = ['Quebra', 'Vencimento', 'Degustação', 'Erro de Preparo', 'Furtos/Perdas', 'Outros'];

export function useStock({ includeOverview = true, includeMovements = true } = {}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('ITEMS');
  const [viewMode, setViewMode] = useState('list');

  const [formData, setFormData] = useState(INITIAL_ITEM_FORM);
  const [invoiceData, setInvoiceData] = useState(INITIAL_INVOICE_FORM);
  const [purchaseData, setPurchaseData] = useState(INITIAL_PURCHASE_FORM);
  const [lossData, setLossData] = useState(INITIAL_LOSS_FORM);
  const [error, setError] = useState('');

  const invalidateAllStock = () => {
    queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
    queryClient.invalidateQueries({ queryKey: ['stockItems'] });
    queryClient.invalidateQueries({ queryKey: ['purchases'] });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
    queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-lots'] });
    queryClient.invalidateQueries({ queryKey: ['recipes'] });
  };

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['procurement-overview'],
    queryFn: async () => {
      const res = await api.get('/stock/overview');
      return res.data;
    },
    enabled: includeOverview
  });

  const { data: suppliers = [], isLoading: loadingSuppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const res = await api.get('/stock/suppliers');
      return res.data;
    }
  });

  const { data: stockItems = [], isLoading: loadingItems } = useQuery({
    queryKey: ['stockItems'],
    queryFn: async () => {
      const res = await api.get('/stock/inventory');
      return res.data.map((item) => ({
        id: item.id,
        sku: item.sku || '',
        name: item.name,
        category: item.category,
        family: item.family || '',
        supplier: item.supplier?.name || '',
        supplierId: item.supplierId || null,
        unit: item.measureUnit,
        baseUnit: item.baseUnit || 'un',
        packName: item.packName || 'Unidade',
        unitsPerPack: parseFloat(item.unitsPerPack) || 1,
        packContent: parseFloat(item.packContent) || parseFloat(item.unitsPerPack) || 1,
        currentStock: parseFloat(item.currentStock) || 0,
        minStock: parseFloat(item.minStock) || 0,
        avgCost: parseFloat(item.averageCost) || 0,
        barcode: item.barcode || '',
        catalogStatus: item.catalogStatus || 'ACTIVE',
        originTag: item.originTag || '',
        notes: item.notes || '',
        isPreparedItem: Boolean(item.isPreparedItem),
        requiresValidityLabel: Boolean(item.requiresValidityLabel),
        openedShelfLifeDays: item.openedShelfLifeDays ? String(item.openedShelfLifeDays) : '',
        storageCondition: item.storageCondition || STORAGE_CONDITIONS[0],
        alcoholAbv: item.alcoholAbv !== null && item.alcoholAbv !== undefined ? String(parseFloat(item.alcoholAbv)) : '',
        imageBase64: item.imageBase64
      }));
    }
  });

  const { data: purchases = [], isLoading: loadingPurchases } = useQuery({
    queryKey: ['purchases'],
    queryFn: async () => {
      const res = await api.get('/stock/purchases');
      return res.data;
    }
  });

  const { data: invoices = [], isLoading: loadingInvoices } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => {
      const res = await api.get('/stock/invoices');
      return res.data;
    }
  });

  const { data: movements = [], isLoading: loadingMovements } = useQuery({
    queryKey: ['stock-movements'],
    queryFn: async () => {
      const res = await api.get('/stock/movements?limit=100');
      return res.data;
    },
    enabled: includeMovements
  });

  const saveSupplierMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/stock/suppliers', payload);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar fornecedor.')
  });

  const saveItemMutation = useMutation({
    mutationFn: async (item) => {
      const res = await api.post('/stock/inventory', item);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar produto.')
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/stock/inventory/${id}`);
    },
    onSuccess: () => invalidateAllStock()
  });

  const saveCountMutation = useMutation({
    mutationFn: async (counts) => {
      await api.post('/stock/inventory/count', { counts });
    },
    onSuccess: () => invalidateAllStock(),
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar contagem física.')
  });

  const registerLossMutation = useMutation({
    mutationFn: async (data) => {
      const res = await api.post('/stock/loss', data);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      setLossData(INITIAL_LOSS_FORM);
      invalidateAllStock();
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao registrar baixa por avaria.')
  });

  const savePurchaseMutation = useMutation({
    mutationFn: async (data) => {
      const res = await api.post('/stock/purchases', data);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      setPurchaseData(INITIAL_PURCHASE_FORM);
      invalidateAllStock();
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar pedido de compras.')
  });

  const approvePurchaseMutation = useMutation({
    mutationFn: async (id) => {
      const res = await api.patch(`/stock/purchases/${id}/approve`);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao aprovar pedido.')
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async ({ id, paidAmount, paymentStatus }) => {
      const res = await api.patch(`/stock/purchases/${id}/payment`, { paidAmount, paymentStatus });
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao registrar pagamento do pedido.')
  });

  const cancelPurchaseMutation = useMutation({
    mutationFn: async (id) => {
      const res = await api.patch(`/stock/purchases/${id}/cancel`);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao cancelar pedido.')
  });

  const reconcileInvoiceMutation = useMutation({
    mutationFn: async (data) => {
      const res = await api.post('/stock/invoices', data);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      setInvoiceData(INITIAL_INVOICE_FORM);
      invalidateAllStock();
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao processar entrada de NF-e.')
  });

  const reverseReceiptMutation = useMutation({
    mutationFn: async ({ id, reason }) => {
      const res = await api.post(`/stock/invoices/${id}/reverse`, { reason });
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao estornar recebimento.')
  });

  return {
    state: {
      activeTab,
      viewMode,
      formData,
      invoiceData,
      purchaseData,
      lossData,
      error,
      overview,
      suppliers,
      stockItems,
      purchases,
      invoices,
      movements,
      isLoading: loadingItems || loadingPurchases || loadingInvoices || (includeOverview && loadingOverview),
      loadingSuppliers,
      loadingMovements
    },
    actions: {
      setActiveTab,
      setViewMode,
      setFormData,
      setInvoiceData,
      setPurchaseData,
      setLossData,
      setError
    },
    mutations: {
      saveSupplierMutation,
      saveItemMutation,
      deleteItemMutation,
      reconcileInvoiceMutation,
      reverseReceiptMutation,
      savePurchaseMutation,
      approvePurchaseMutation,
      recordPaymentMutation,
      cancelPurchaseMutation,
      registerLossMutation,
      saveCountMutation
    }
  };
}
