import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const INITIAL_ITEM_FORM = {
  id: null,
  name: '',
  category: 'Bebidas',
  supplier: '',
  unit: 'UN',
  packName: 'Fardo',
  unitsPerPack: 1,
  currentStock: 0,
  minStock: 10,
  avgCost: 0,
  barcode: '',
  imageBase64: null,
};

export const INITIAL_INVOICE_FORM = { id: null, nfNumber: '', supplier: '', purchaseOrderId: '', date: '', items: [] };
export const INITIAL_PURCHASE_FORM = { id: null, supplier: '', expectedDate: '', items: [] };
export const INITIAL_LOSS_FORM = { id: null, itemId: '', name: '', qty: '', reason: 'Quebra', obs: '' };

export const STOCK_CATEGORIES = ['Bebidas', 'Comidas', 'Insumos', 'Descartáveis', 'Limpeza'];
export const STOCK_UNITS = ['UN', 'KG', 'L', 'GRAMAS', 'ML'];
export const PACK_NAMES = ['Fardo', 'Caixa', 'Engradado', 'Pacote', 'Saco', 'Garrafa', 'Galão', 'Lata', 'Pote', 'Unidade'];
export const LOSS_REASONS = ['Quebra', 'Vencimento', 'Degustação', 'Erro de Preparo', 'Furtos/Perdas', 'Outros'];

export function useStock() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('ITEMS');
  const [viewMode, setViewMode] = useState('list');

  const [formData, setFormData] = useState(INITIAL_ITEM_FORM);
  const [invoiceData, setInvoiceData] = useState(INITIAL_INVOICE_FORM);
  const [purchaseData, setPurchaseData] = useState(INITIAL_PURCHASE_FORM);
  const [lossData, setLossData] = useState(INITIAL_LOSS_FORM);
  const [error, setError] = useState('');

  const { data: stockItems, isLoading: loadingItems } = useQuery({
    queryKey: ['stockItems'],
    queryFn: async () => {
      const res = await api.get('/stock/inventory');
      return res.data.map(item => ({
        id: item.id,
        name: item.name,
        category: item.category,
        supplier: item.supplier?.name || '',
        unit: item.measureUnit,
        packName: item.packName || 'Unidade',
        unitsPerPack: parseFloat(item.unitsPerPack) || 1,
        currentStock: parseFloat(item.currentStock) || 0,
        minStock: parseFloat(item.minStock) || 0,
        avgCost: parseFloat(item.averageCost) || 0,
        barcode: item.barcode || '',
        imageBase64: item.imageBase64
      }));
    }
  });

  const { data: purchases, isLoading: loadingPurchases } = useQuery({
    queryKey: ['purchases'],
    queryFn: async () => []
  });

  const { data: invoices, isLoading: loadingInvoices } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => []
  });

  const saveItemMutation = useMutation({
    mutationFn: async (item) => {
      const res = await api.post('/stock/inventory', item);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      setViewMode('list');
    },
    onError: (err) => setError(err.response?.data?.error || 'Erro ao salvar produto.')
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/stock/inventory/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stockItems'] })
  });

  const saveCountMutation = useMutation({
    mutationFn: async (counts) => {
      await api.post('/stock/inventory/count', { counts });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stockItems'] })
  });

  const reconcileInvoiceMutation = useMutation({
    mutationFn: async (data) => console.log('Reconciliar...', data),
    onSuccess: () => { setViewMode('list'); }
  });

  const savePurchaseMutation = useMutation({
    mutationFn: async (data) => console.log('Pedido...', data),
    onSuccess: () => { setViewMode('list'); }
  });

  const registerLossMutation = useMutation({
    mutationFn: async (data) => console.log('Avaria...', data),
    onSuccess: () => { setViewMode('list'); }
  });

  return {
    state: { activeTab, viewMode, formData, invoiceData, purchaseData, lossData, error, stockItems, purchases, invoices, isLoading: loadingItems || loadingPurchases || loadingInvoices },
    actions: { setActiveTab, setViewMode, setFormData, setInvoiceData, setPurchaseData, setLossData, setError },
    mutations: { saveItemMutation, deleteItemMutation, reconcileInvoiceMutation, savePurchaseMutation, registerLossMutation, saveCountMutation }
  };
}