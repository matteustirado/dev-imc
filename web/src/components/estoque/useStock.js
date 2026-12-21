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

export const PENDING_REASONS = [
  { value: 'NO_QUOTE', label: 'Sem cotação' },
  { value: 'PRICE_TO_CONFIRM', label: 'Preço a confirmar' },
  { value: 'PACK_UNIT_TO_CONFIRM', label: 'Embalagem/unidade a confirmar' },
  { value: 'SUPPLIER_TO_CONFIRM', label: 'Fornecedor a confirmar' },
  { value: 'PHOTO_PENDING', label: 'Foto pendente' }
];

export const PENDING_REASON_LABELS = Object.fromEntries(
  PENDING_REASONS.map((r) => [r.value, r.label])
);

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
export const CATALOG_STATUS_LABELS = Object.fromEntries(
  CATALOG_STATUSES.map((s) => [s.value, s.label])
);
export const PACK_NAMES = ['Fardo', 'Caixa', 'Engradado', 'Pacote', 'Saco', 'Garrafa', 'Galão', 'Lata', 'Pote', 'Unidade'];
export const LOSS_REASONS = ['Quebra', 'Vencimento', 'Degustação', 'Erro de Preparo', 'Furtos/Perdas', 'Outros'];

export function createIdempotencyKey() {
  try {
    return crypto.randomUUID();
  } catch {
    return `inv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function createEmptyPack(isDefault = false) {
  return {
    id: null,
    tempKey: `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    packName: 'Caixa',
    packContent: '',
    barcode: '',
    isDefault,
    notes: ''
  };
}

export function createInitialItemForm() {
  return {
    id: null,
    idempotencyKey: createIdempotencyKey(),
    sku: '',
    name: '',
    brand: '',
    variant: '',
    category: 'Bebidas',
    family: '',
    supplier: '',
    unit: 'UN',
    baseUnit: 'un',
    packName: 'Caixa',
    unitsPerPack: 1,
    packContent: '',
    packs: [],
    isDraft: false,
    isActive: true,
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
    imageBase64: null,
    pendings: [],
    quoteStatus: 'NO_QUOTE',
    bestOfferSummary: null,
    derivedPendingReasons: [],
    activePendingReasons: [],
    hasPending: false
  };
}

export const INITIAL_ITEM_FORM = createInitialItemForm();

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

export const INITIAL_LIST_FILTERS = {
  searchQuery: '',
  pendingFilter: 'ALL',
  reasonFilter: 'ALL',
  includeInactive: false
};

export function mapApiInventoryItem(item) {
  const packs = Array.isArray(item.packs)
    ? item.packs.map((p) => ({
        id: p.id || null,
        tempKey: p.id || `pack-${Math.random().toString(36).slice(2, 8)}`,
        packName: p.packName || '',
        packContent:
          p.packContent !== null && p.packContent !== undefined
            ? String(parseFloat(p.packContent))
            : '',
        barcode: p.barcode || '',
        isDefault: Boolean(p.isDefault),
        isConfirmed: Boolean(p.isConfirmed),
        notes: p.notes || ''
      }))
    : [];

  return {
    id: item.id,
    idempotencyKey: null,
    sku: item.sku || '',
    name: item.name,
    brand: item.brand || '',
    variant: item.variant || '',
    category: item.category || 'Bebidas',
    family: item.family || '',
    supplier: item.supplier?.name || (typeof item.supplier === 'string' ? item.supplier : ''),
    supplierId: item.supplierId || null,
    unit: item.measureUnit || item.unit || 'UN',
    baseUnit: item.baseUnit || 'un',
    packName: item.packName || 'Unidade',
    unitsPerPack: parseFloat(item.unitsPerPack) || 1,
    packContent:
      item.packContent !== null && item.packContent !== undefined
        ? String(parseFloat(item.packContent))
        : '',
    packs,
    hasUnconfirmedPack: Boolean(item.hasUnconfirmedPack),
    isDraft: Boolean(item.isDraft),
    isActive: item.isActive !== false,
    currentStock: parseFloat(item.currentStock) || 0,
    minStock: parseFloat(item.minStock) || 0,
    avgCost: parseFloat(item.averageCost ?? item.avgCost) || 0,
    barcode: item.barcode || '',
    catalogStatus: item.catalogStatus || 'ACTIVE',
    originTag: item.originTag || '',
    notes: item.notes || '',
    isPreparedItem: Boolean(item.isPreparedItem),
    requiresValidityLabel: Boolean(item.requiresValidityLabel),
    openedShelfLifeDays: item.openedShelfLifeDays ? String(item.openedShelfLifeDays) : '',
    storageCondition: item.storageCondition || STORAGE_CONDITIONS[0],
    alcoholAbv: item.alcoholAbv !== null && item.alcoholAbv !== undefined ? String(parseFloat(item.alcoholAbv)) : '',
    imageBase64: item.imageBase64 || null,
    quoteStatus: item.quoteStatus || 'NO_QUOTE',
    bestOfferSummary: item.bestOfferSummary || null,
    pendings: Array.isArray(item.pendings) ? item.pendings : [],
    derivedPendingReasons: Array.isArray(item.derivedPendingReasons) ? item.derivedPendingReasons : [],
    activePendingReasons: Array.isArray(item.activePendingReasons) ? item.activePendingReasons : [],
    hasPending: Boolean(item.hasPending),
    linksCount: item.linksCount || null
  };
}

export function useStock({ includeOverview = true, includeMovements = true } = {}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('ITEMS');
  const [viewMode, setViewMode] = useState('list');
  const [listFilters, setListFilters] = useState(INITIAL_LIST_FILTERS);

  const [formData, setFormData] = useState(() => createInitialItemForm());
  const [invoiceData, setInvoiceData] = useState(INITIAL_INVOICE_FORM);
  const [purchaseData, setPurchaseData] = useState(INITIAL_PURCHASE_FORM);
  const [lossData, setLossData] = useState(INITIAL_LOSS_FORM);
  const [error, setError] = useState('');

  const invalidateAllStock = () => {
    queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
    queryClient.invalidateQueries({ queryKey: ['stockItems'] });
    queryClient.invalidateQueries({ queryKey: ['stockItems-all'] });
    queryClient.invalidateQueries({ queryKey: ['menuItems'] });
    queryClient.invalidateQueries({ queryKey: ['purchases'] });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
    queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-lots'] });
    queryClient.invalidateQueries({ queryKey: ['recipes'] });
    queryClient.invalidateQueries({ queryKey: ['quote-rounds'] });
    queryClient.invalidateQueries({ queryKey: ['quote-round-detail'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-links'] });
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
    queryKey: ['stockItems', listFilters.includeInactive],
    queryFn: async () => {
      const suffix = listFilters.includeInactive ? '?includeInactive=true' : '';
      const res = await api.get(`/stock/inventory${suffix}`);
      return res.data.map(mapApiInventoryItem);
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
      const payload = {
        ...item,
        avgCost: item.avgCost === '' || item.avgCost === null || item.avgCost === undefined ? 0 : item.avgCost
      };
      const res = await api.post('/stock/inventory', payload);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar produto.')
  });

  const addPackMutation = useMutation({
    mutationFn: async ({ itemId, payload }) => {
      const res = await api.post(`/stock/inventory/${itemId}/packs`, payload);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao adicionar embalagem.')
  });

  const addPendingMutation = useMutation({
    mutationFn: async ({ itemId, payload }) => {
      const res = await api.post(`/stock/inventory/${itemId}/pendings`, payload);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao registrar pendência.')
  });

  const updatePendingMutation = useMutation({
    mutationFn: async ({ itemId, pendingId, payload }) => {
      const res = await api.patch(`/stock/inventory/${itemId}/pendings/${pendingId}`, payload);
      return res.data;
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao atualizar pendência.')
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/stock/inventory/${id}`);
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao inativar produto.')
  });

  const reactivateItemMutation = useMutation({
    mutationFn: async (id) => {
      await api.patch(`/stock/inventory/${id}/reactivate`);
    },
    onSuccess: () => {
      setError('');
      invalidateAllStock();
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao reativar produto.')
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
      listFilters,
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
      setListFilters,
      setFormData,
      setInvoiceData,
      setPurchaseData,
      setLossData,
      setError
    },
    mutations: {
      saveSupplierMutation,
      saveItemMutation,
      addPackMutation,
      addPendingMutation,
      updatePendingMutation,
      deleteItemMutation,
      reactivateItemMutation,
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
