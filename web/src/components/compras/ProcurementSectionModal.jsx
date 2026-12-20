import { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowLeft,
  Plus,
  FileText,
  ShoppingCart,
  AlertTriangle,
  Scale,
  Truck,
  History,
  CalendarClock,
  ClipboardCheck
} from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import {
  createInitialItemForm,
  INITIAL_INVOICE_FORM,
  INITIAL_PURCHASE_FORM,
  INITIAL_LOSS_FORM,
  STOCK_CATEGORIES,
  STOCK_UNITS
} from '../estoque/useStock';
import { StockList } from '../estoque/StockList';
import { StockItemForm } from '../estoque/StockItemForm';
import { StockLossForm } from '../estoque/StockLossForm';
import { StockPurchaseList, StockPurchaseForm } from '../estoque/StockPurchaseList';
import { StockInvoiceList, StockInvoiceForm } from '../estoque/StockInvoiceFlow';
import { ProcurementMovementsTab } from './ProcurementMovementsTab';
import { ProcurementQuotesTab } from './ProcurementQuotesTab';
import { ProcurementSuppliersTab } from './ProcurementSuppliersTab';
import { ProcurementRecipesTab } from './ProcurementRecipesTab';
import { ValidityControlTab } from './ValidityControlTab';
import { ProcurementReportsTab } from './ProcurementReportsTab';
import { ProcurementCmvTab } from './ProcurementCmvTab';

const SECTION_META = {
  orders: {
    title: 'Pedidos & Recebimentos',
    subtitle: 'Preços contratados, conferência parcial de NF-e, conciliação financeira e estornos'
  },
  stock: {
    title: 'Estoque & Validade',
    subtitle: 'Saldos físicos, embalagens, pendências, controle de validade (8×5cm) e movimentações'
  },
  quotes: {
    title: 'Cotações & Fornecedores',
    subtitle: 'Rodadas de cotação, comparativo por unidade-base e gestão de fornecedores'
  },
  recipes: {
    title: 'Fichas Técnicas & Produção',
    subtitle: 'Receitas versionadas, diluição/ABV, produção de lotes (pré-batch) e plano por meta'
  },
  cmv: {
    title: 'CMV & Engenharia de Preços',
    subtitle: 'Análise de custos, margem, simulador de precificação e fechamento por período'
  },
  reports: {
    title: 'Relatórios do Setor',
    subtitle: 'Compras e pagamentos, controle de validades e perdas, e picos de venda'
  }
};

export function ProcurementSectionModal({
  section,
  initialSubTab = null,
  originRect,
  onClose,
  onSwitchSection,
  stock,
  isManager,
  canAdjustStock
}) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state, actions, mutations } = stock;
  const {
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
    isLoading,
    loadingSuppliers,
    loadingMovements
  } = state;

  const stockListActionsRef = useRef(null);
  const quotesActionsRef = useRef(null);
  const suppliersActionsRef = useRef(null);
  const recipesActionsRef = useRef(null);
  const pendingHeaderActionRef = useRef(null);

  const [quotesSubTab, setQuotesSubTab] = useState(
    section === 'quotes' && initialSubTab ? initialSubTab : 'ROUNDS'
  );
  const [ordersSubTab, setOrdersSubTab] = useState(
    section === 'orders' && initialSubTab ? initialSubTab : 'PURCHASES'
  );
  const [stockSubTab, setStockSubTab] = useState(
    section === 'stock' && initialSubTab ? initialSubTab : 'ITEMS'
  );

  useEffect(() => {
    if (section === 'quotes' && initialSubTab) setQuotesSubTab(initialSubTab);
    if (section === 'orders' && initialSubTab) setOrdersSubTab(initialSubTab);
    if (section === 'stock' && initialSubTab) setStockSubTab(initialSubTab);
  }, [section, initialSubTab]);

  useEffect(() => {
    const action = pendingHeaderActionRef.current;
    if (!action) return;

    if (action === 'START_COUNT' && section === 'stock' && stockSubTab === 'ITEMS' && stockListActionsRef.current) {
      pendingHeaderActionRef.current = null;
      stockListActionsRef.current.startCount();
    } else if (action === 'NEW_QUOTE' && section === 'quotes' && quotesSubTab === 'ROUNDS' && quotesActionsRef.current) {
      pendingHeaderActionRef.current = null;
      quotesActionsRef.current.openNewRound();
    } else if (action === 'NEW_SUPPLIER' && section === 'quotes' && quotesSubTab === 'SUPPLIERS' && suppliersActionsRef.current) {
      pendingHeaderActionRef.current = null;
      suppliersActionsRef.current.openNewSupplier();
    }
  }, [section, stockSubTab, quotesSubTab]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (viewMode !== 'list') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          actions.setError('');
          actions.setViewMode('list');
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [viewMode, triggerClose, actions]);

  const expiredLotsCount = overview?.summary?.expiredLotsCount || 0;
  const isFormActive = viewMode === 'form';
  const meta = SECTION_META[section] || SECTION_META.orders;

  const openNewItem = () => {
    actions.setError('');
    actions.setFormData(createInitialItemForm());
    setStockSubTab('ITEMS');
    actions.setActiveTab('ITEMS');
    actions.setViewMode('form');
    if (section !== 'stock') onSwitchSection('stock', { keepViewMode: true });
  };

  const openEditItem = (item) => {
    actions.setError('');
    actions.setFormData(item);
    setStockSubTab('ITEMS');
    actions.setActiveTab('ITEMS');
    actions.setViewMode('form');
  };

  const handleUseExistingItem = (candidate) => {
    actions.setError('');
    actions.setViewMode('list');
    actions.setListFilters({
      searchQuery: candidate.sku || candidate.name || '',
      pendingFilter: 'ALL',
      reasonFilter: 'ALL',
      includeInactive: candidate.isActive === false
    });
  };

  const handleTriggerCount = () => {
    if (!canAdjustStock) return;
    if (stockSubTab === 'ITEMS' && stockListActionsRef.current) {
      stockListActionsRef.current.startCount();
    } else {
      pendingHeaderActionRef.current = 'START_COUNT';
      setStockSubTab('ITEMS');
    }
  };

  const handleTriggerNewQuote = () => {
    if (quotesSubTab === 'ROUNDS' && quotesActionsRef.current) {
      quotesActionsRef.current.openNewRound();
    } else {
      pendingHeaderActionRef.current = 'NEW_QUOTE';
      setQuotesSubTab('ROUNDS');
    }
  };

  const handleTriggerNewSupplier = () => {
    if (quotesSubTab === 'SUPPLIERS' && suppliersActionsRef.current) {
      suppliersActionsRef.current.openNewSupplier();
    } else {
      pendingHeaderActionRef.current = 'NEW_SUPPLIER';
      setQuotesSubTab('SUPPLIERS');
    }
  };

  const openLossForm = () => {
    if (!canAdjustStock) return;
    actions.setError('');
    actions.setLossData(INITIAL_LOSS_FORM);
    actions.setViewMode('loss');
    if (section !== 'stock') onSwitchSection('stock', { keepViewMode: true });
  };

  const openNewPurchase = () => {
    actions.setError('');
    actions.setPurchaseData(INITIAL_PURCHASE_FORM);
    setOrdersSubTab('PURCHASES');
    actions.setActiveTab('PURCHASES');
    actions.setViewMode('form');
    if (section !== 'orders') onSwitchSection('orders', { keepViewMode: true });
  };

  const openNewReceipt = (order = null) => {
    actions.setError('');
    actions.setInvoiceData({
      ...INITIAL_INVOICE_FORM,
      purchaseOrderId: order?.id || '',
      supplier: order?.supplier || ''
    });
    setOrdersSubTab('INVOICES');
    actions.setActiveTab('INVOICES');
    actions.setViewMode('form');
    if (section !== 'orders') onSwitchSection('orders', { keepViewMode: true });
  };

  const handleGenerateSmartPurchase = (customShortages = null) => {
    const list = Array.isArray(customShortages)
      ? customShortages.map((s) => {
          const ref = stockItems.find((i) => i.id === s.id);
          return {
            id: `smart-${s.id}`,
            inventoryItemId: s.id,
            name: s.name,
            unit: s.unit || ref?.unit || 'UN',
            unitCost: ref?.avgCost > 0 ? String(ref.avgCost) : '',
            packName: ref?.packName || '',
            unitsPerPack: ref?.unitsPerPack || 1,
            supplier: ref?.supplier || s.supplier || '',
            orderQty: Math.max(1, Number((s.netGap ?? (s.minStock - s.currentStock)).toFixed(4)))
          };
        })
      : stockItems
          .filter(
            (item) =>
              item.isActive !== false &&
              item.catalogStatus === 'ACTIVE' &&
              !item.isDraft &&
              item.minStock > 0 &&
              item.currentStock < item.minStock
          )
          .map((item) => ({
            id: `smart-${item.id}`,
            inventoryItemId: item.id,
            name: item.name,
            unit: item.unit,
            unitCost: item.avgCost > 0 ? String(item.avgCost) : '',
            packName: item.packName || '',
            unitsPerPack: item.unitsPerPack || 1,
            supplier: item.supplier || '',
            orderQty: Math.max(1, Number((item.minStock - item.currentStock).toFixed(4)))
          }));

    actions.setError('');
    actions.setPurchaseData({
      ...INITIAL_PURCHASE_FORM,
      supplier: list.length === 1 ? list[0].supplier : '',
      items: list
    });
    setOrdersSubTab('PURCHASES');
    actions.setActiveTab('PURCHASES');
    actions.setViewMode('form');
    if (section !== 'orders') onSwitchSection('orders', { keepViewMode: true });
  };

  const handleSaveItem = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    if (!formData.name || !formData.name.trim()) {
      return actions.setError('O nome do insumo é obrigatório.');
    }
    mutations.saveItemMutation.mutate(formData);
  };

  const handleSavePurchase = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    mutations.savePurchaseMutation.mutate(purchaseData);
  };

  const handleSaveInvoice = (payloadOrEvent) => {
    if (payloadOrEvent?.preventDefault) payloadOrEvent.preventDefault();
    actions.setError('');
    const payload = payloadOrEvent && !payloadOrEvent.preventDefault ? payloadOrEvent : invoiceData;
    mutations.reconcileInvoiceMutation.mutate(payload);
  };

  const handleSaveLoss = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    mutations.registerLossMutation.mutate(lossData);
  };

  const headerTitle = isFormActive
    ? state.activeTab === 'ITEMS'
      ? (formData.id ? 'Editar Insumo' : 'Novo Insumo')
      : state.activeTab === 'INVOICES'
        ? 'Conferência e Entrada de NF-e'
        : 'Novo Pedido de Compra'
    : meta.title;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl border border-solid-border-strong"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.04)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >
          <header className="flex flex-wrap justify-between items-center gap-3 px-6 md:px-8 py-4 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-4 min-w-0">
              {isFormActive ? (
                <button
                  type="button"
                  onClick={() => {
                    actions.setError('');
                    actions.setViewMode('list');
                  }}
                  className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={triggerClose}
                  className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}
              <div className="flex flex-col min-w-0">
                <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">
                  {headerTitle}
                </h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">{meta.subtitle}</p>
              </div>
            </div>

            {!isFormActive && (
              <div className="flex items-center gap-2 flex-wrap">
                {section === 'orders' && (
                  <>
                    <button
                      type="button"
                      onClick={openNewPurchase}
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <ShoppingCart size={15} /> Novo Pedido
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewReceipt(null)}
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <FileText size={15} /> Lançar NF-e
                    </button>
                  </>
                )}

                {section === 'stock' && (
                  <>
                    {canAdjustStock && (
                      <>
                        <button
                          type="button"
                          disabled={isLoading || !stockItems.length}
                          onClick={handleTriggerCount}
                          className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold text-accent hover:bg-accent hover:text-white cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                        >
                          <ClipboardCheck size={15} /> Lançar Contagem
                        </button>
                        <button
                          type="button"
                          onClick={openLossForm}
                          className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold text-danger hover:bg-danger-soft cursor-pointer flex items-center gap-1.5"
                        >
                          <AlertTriangle size={15} /> Avarias
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={openNewItem}
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> Novo Insumo
                    </button>
                  </>
                )}

                {section === 'quotes' && (
                  <>
                    <button
                      type="button"
                      onClick={handleTriggerNewSupplier}
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Truck size={15} /> Novo Fornecedor
                    </button>
                    <button
                      type="button"
                      onClick={handleTriggerNewQuote}
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> Nova Cotação
                    </button>
                  </>
                )}

                {section === 'recipes' && (
                  <>
                    <button
                      type="button"
                      onClick={() => recipesActionsRef.current?.openNewRecipe('SUB_RECIPE')}
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> Novo Preparo
                    </button>
                    <button
                      type="button"
                      onClick={() => recipesActionsRef.current?.openNewRecipe('DRINK')}
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> Nova Ficha de Drink
                    </button>
                  </>
                )}
              </div>
            )}
          </header>

          <div className="flex-1 min-h-0 p-5 md:p-7 flex flex-col overflow-hidden relative">
            {isFormActive ? (
              <>
                {state.activeTab === 'ITEMS' && (
                  <StockItemForm
                    formData={formData}
                    setFormData={actions.setFormData}
                    onSave={handleSaveItem}
                    onUseExistingItem={handleUseExistingItem}
                    isPending={mutations.saveItemMutation.isPending}
                    error={error}
                    categories={STOCK_CATEGORIES}
                    units={STOCK_UNITS}
                    canAdjustBalance={isManager}
                  />
                )}

                {state.activeTab === 'PURCHASES' && (
                  <StockPurchaseForm
                    purchaseData={purchaseData}
                    setPurchaseData={actions.setPurchaseData}
                    onSave={handleSavePurchase}
                    isPending={mutations.savePurchaseMutation.isPending}
                    error={error}
                    stockItems={stockItems}
                  />
                )}

                {state.activeTab === 'INVOICES' && (
                  <StockInvoiceForm
                    invoiceData={invoiceData}
                    setInvoiceData={actions.setInvoiceData}
                    onSave={handleSaveInvoice}
                    isPending={mutations.reconcileInvoiceMutation.isPending}
                    error={error}
                    stockItems={stockItems}
                    purchases={purchases}
                    canApproveExcess={isManager}
                  />
                )}
              </>
            ) : section === 'orders' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center gap-2 mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOrdersSubTab('PURCHASES')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      ordersSubTab === 'PURCHASES'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    Pedidos ({purchases.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrdersSubTab('INVOICES')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      ordersSubTab === 'INVOICES'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    Recebimentos / NFs ({invoices.length})
                  </button>
                </div>

                {error && (
                  <div className="mb-3 px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
                    {error}
                  </div>
                )}

                {ordersSubTab === 'PURCHASES' ? (
                  <StockPurchaseList
                    purchases={purchases}
                    stockItems={stockItems}
                    isLoading={isLoading}
                    canManageApprovals={isManager}
                    onGenerateSmartList={() => handleGenerateSmartPurchase()}
                    onReceiveOrder={openNewReceipt}
                    onApproveOrder={(id) => mutations.approvePurchaseMutation.mutate(id)}
                    onRecordPayment={(payload) => mutations.recordPaymentMutation.mutate(payload)}
                    onCancelOrder={(id) => mutations.cancelPurchaseMutation.mutate(id)}
                  />
                ) : (
                  <StockInvoiceList
                    invoices={invoices}
                    isLoading={isLoading}
                    canReverse={isManager}
                    onReverseReceipt={(payload) => mutations.reverseReceiptMutation.mutate(payload)}
                  />
                )}
              </div>
            ) : section === 'stock' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center gap-2 mb-4 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStockSubTab('ITEMS')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      stockSubTab === 'ITEMS'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    Itens & Saldos ({stockItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockSubTab('VALIDITY')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
                      stockSubTab === 'VALIDITY'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    <CalendarClock size={13} /> Estoque × Validade
                    {expiredLotsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-danger text-white text-[10px] font-black">
                        {expiredLotsCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockSubTab('MOVEMENTS')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
                      stockSubTab === 'MOVEMENTS'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    <History size={13} /> Trilha de Movimentos
                  </button>
                </div>

                {error && (
                  <div className="mb-3 px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
                    {error}
                  </div>
                )}

                {stockSubTab === 'ITEMS' ? (
                  <StockList
                    actionsRef={stockListActionsRef}
                    items={stockItems}
                    isLoading={isLoading}
                    filters={listFilters}
                    onFiltersChange={actions.setListFilters}
                    canDeactivate={isManager}
                    onEdit={openEditItem}
                    onDelete={isManager ? (id) => mutations.deleteItemMutation.mutate(id) : () => {}}
                    onReactivate={isManager ? (id) => mutations.reactivateItemMutation.mutate(id) : () => {}}
                    onSaveCount={canAdjustStock ? (counts) => mutations.saveCountMutation.mutate(counts) : () => {}}
                    isSavingCount={mutations.saveCountMutation.isPending}
                    onAddPending={(args, opts) => mutations.addPendingMutation.mutate(args, opts)}
                    onUpdatePending={(args, opts) => mutations.updatePendingMutation.mutate(args, opts)}
                    isUpdatingPending={mutations.addPendingMutation.isPending || mutations.updatePendingMutation.isPending}
                  />
                ) : stockSubTab === 'VALIDITY' ? (
                  <ValidityControlTab stockItems={stockItems} />
                ) : (
                  <ProcurementMovementsTab movements={movements} isLoading={loadingMovements} />
                )}
              </div>
            ) : section === 'quotes' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center gap-2 mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuotesSubTab('ROUNDS')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
                      quotesSubTab === 'ROUNDS'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Scale size={13} /> Rodadas & Comparador
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuotesSubTab('SUPPLIERS')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
                      quotesSubTab === 'SUPPLIERS'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Truck size={13} /> Fornecedores ({suppliers.length})
                  </button>
                </div>

                {quotesSubTab === 'ROUNDS' ? (
                  <ProcurementQuotesTab
                    actionsRef={quotesActionsRef}
                    stockItems={stockItems}
                    suppliers={suppliers}
                    isManager={isManager}
                    onOrdersGenerated={() => {
                      setOrdersSubTab('PURCHASES');
                      onSwitchSection('orders');
                    }}
                  />
                ) : (
                  <ProcurementSuppliersTab
                    actionsRef={suppliersActionsRef}
                    suppliers={suppliers}
                    isLoading={loadingSuppliers}
                    onSave={(payload, opts) => mutations.saveSupplierMutation.mutate(payload, opts)}
                    isSaving={mutations.saveSupplierMutation.isPending}
                    error={error}
                  />
                )}
              </div>
            ) : section === 'recipes' ? (
              <ProcurementRecipesTab
                actionsRef={recipesActionsRef}
                stockItems={stockItems}
                isManager={isManager}
                onRequisitionCreated={() => {
                  setQuotesSubTab('ROUNDS');
                  onSwitchSection('quotes');
                }}
              />
            ) : section === 'cmv' ? (
              <ProcurementCmvTab isManager={isManager} />
            ) : (
              <ProcurementReportsTab
                initialTab={initialSubTab || 'PURCHASES'}
                overview={overview}
                purchases={purchases}
                invoices={invoices}
                movements={movements}
                onOpenOrderReceipt={openNewReceipt}
                onOpenValidity={() => {
                  setStockSubTab('VALIDITY');
                  onSwitchSection('stock', { subTab: 'VALIDITY' });
                }}
              />
            )}

            {viewMode === 'loss' && canAdjustStock && (
              <StockLossForm
                lossData={lossData}
                setLossData={actions.setLossData}
                onSave={handleSaveLoss}
                onCancel={() => {
                  actions.setError('');
                  actions.setViewMode('list');
                }}
                isPending={mutations.registerLossMutation.isPending}
                error={error}
                stockItems={stockItems}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
