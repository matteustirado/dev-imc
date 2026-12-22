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
  ClipboardCheck,
  Flame,
  Clock
} from 'lucide-react';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useScrollGrab } from '../../hooks/useScrollGrab';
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
  actions: { title: 'Ações imediatas', subtitle: '' },
  orders: {
    title: 'Pedidos',
    subtitle: 'Preços contratados, conferência parcial de NF-e, conciliação financeira e estornos'
  },
  stock: {
    title: 'Estoque',
    subtitle: 'Saldos físicos, embalagens, pendências, controle de validade (8×5cm) e movimentações'
  },
  quotes: {
    title: 'Cotação',
    subtitle: 'Rodadas de cotação, comparativo por unidade-base e gestão de fornecedores'
  },
  recipes: {
    title: 'Ficha Técnica',
    subtitle: 'Receitas versionadas, diluição/ABV, produção de lotes (pré-batch) e plano por meta'
  },
  cmv: {
    title: 'Engenharia de Preços',
    subtitle: 'Análise de custos, margem, simulador de precificação e fechamento por período'
  },
  reports: {
    title: 'Relatórios',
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
  immediateActions = [],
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

  const [detail, setDetail] = useState(null);
  const actionsDrag = useScrollGrab();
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

  useEffect(() => { setDetail(null); }, [section, ordersSubTab, stockSubTab, viewMode]);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 63.999rem)');
    const reset = () => { if (!mobile.matches) setDetail(null); };
    mobile.addEventListener('change', reset);
    return () => mobile.removeEventListener('change', reset);
  }, []);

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
        } else if (detail) {
          e.stopPropagation();
          setDetail(null);
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [viewMode, triggerClose, actions, detail]);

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
    : detail?.title || meta.title;

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50 pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={headerTitle} className="operation-window procurement-section-window relative w-full min-w-0"
      >
        <div
          ref={contentRef}
          className="operation-shell"
          style={{ opacity: 0 }}
        >
          <header className="operation-header procurement-section-header">
            <div className="procurement-section-heading">
              {isFormActive || detail ? (
                <button
                  type="button"
                  onClick={() => {
                    if (detail && !isFormActive) { setDetail(null); return; }
                    actions.setError('');
                    actions.setViewMode('list');
                  }}
                  aria-label="Voltar" className="operation-close"
                >
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={triggerClose}
                  aria-label="Fechar seção" className="operation-close"
                >
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}
              <div className="flex flex-col min-w-0">
                <h1 className="operation-title">
                  {headerTitle}
                </h1>
                <p className="operation-subtitle">{meta.subtitle}</p>
              </div>
            </div>

            {!isFormActive && !detail && (
              <div className="procurement-header-actions">
                {section === 'orders' && (
                  <>
                    <button
                      type="button"
                      onClick={openNewPurchase} aria-label="Novo pedido" title="Novo pedido"
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <ShoppingCart size={15} /> <span>Novo Pedido</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewReceipt(null)} aria-label="Lançar NF-e" title="Lançar NF-e"
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <FileText size={15} /> <span>Lançar NF-e</span>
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
                          onClick={handleTriggerCount} aria-label="Lançar contagem" title="Lançar contagem"
                          className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold text-accent hover:bg-accent hover:text-white cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                        >
                          <ClipboardCheck size={15} /> <span>Lançar Contagem</span>
                        </button>
                        <button
                          type="button"
                          onClick={openLossForm} aria-label="Avarias" title="Avarias"
                          className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold text-danger hover:bg-danger-soft cursor-pointer flex items-center gap-1.5"
                        >
                          <AlertTriangle size={15} /> <span>Avarias</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={openNewItem} aria-label="Novo insumo" title="Novo insumo"
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> <span>Novo Insumo</span>
                    </button>
                  </>
                )}

                {section === 'quotes' && (
                  <>
                    <button
                      type="button"
                      onClick={handleTriggerNewSupplier} aria-label="Novo fornecedor" title="Novo fornecedor"
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Truck size={15} /> <span>Novo Fornecedor</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTriggerNewQuote} aria-label="Nova cotação" title="Nova cotação"
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> <span>Nova Cotação</span>
                    </button>
                  </>
                )}

                {section === 'recipes' && (
                  <>
                    <button
                      type="button"
                      onClick={() => recipesActionsRef.current?.openNewRecipe('SUB_RECIPE')} aria-label="Novo preparo" title="Novo preparo"
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> <span>Novo Preparo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => recipesActionsRef.current?.openNewRecipe('DRINK')} aria-label="Nova ficha de drink" title="Nova ficha de drink"
                      className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus size={15} /> <span>Nova Ficha de Drink</span>
                    </button>
                  </>
                )}
              </div>
            )}
            <ModuleChatButton />
          </header>

          <div className="procurement-section-body" data-detail={Boolean(detail)}>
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
            ) : section === 'actions' ? (
              <div {...actionsDrag} className="procurement-actions-page no-scrollbar">
                {immediateActions.length === 0 ? <div className="procurement-empty"><Clock size={22} /><span>Nenhuma pendência imediata.</span></div> : immediateActions.map((entry) => (
                  <div className="list-card procurement-action-row" key={entry.id}>
                    <span className="procurement-action-icon" data-severity={entry.severity}>{entry.category === 'VALIDITY' ? <CalendarClock size={17} /> : entry.category === 'SPIKE' ? <Flame size={17} /> : <ShoppingCart size={17} />}</span>
                    <div className="procurement-action-copy"><strong>{entry.title}</strong><small>{entry.meta}</small></div>
                    <button type="button" className="procurement-action-button" data-severity={entry.severity} onClick={entry.onClick}>{entry.actionLabel}</button>
                  </div>
                ))}
              </div>
            ) : section === 'orders' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="procurement-subtabs flex items-center gap-2 mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOrdersSubTab('PURCHASES')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      ordersSubTab === 'PURCHASES'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    Pedidos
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
                    Recebimentos
                  </button>
                </div>

                {error && (
                  <div className="mb-3 px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
                    {error}
                  </div>
                )}

                {ordersSubTab === 'PURCHASES' ? (
                  <StockPurchaseList
                    mobileDetail={detail?.id || null}
                    onMobileDetail={setDetail}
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
                    mobileDetail={detail?.id || null}
                    onMobileDetail={setDetail}
                    invoices={invoices}
                    isLoading={isLoading}
                    canReverse={isManager}
                    onReverseReceipt={(payload) => mutations.reverseReceiptMutation.mutate(payload)}
                  />
                )}
              </div>
            ) : section === 'stock' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="procurement-subtabs flex items-center gap-2 mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStockSubTab('ITEMS')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      stockSubTab === 'ITEMS'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    Itens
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
                    <CalendarClock size={13} /> E x V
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
                    <History size={13} /> Trilha
                  </button>
                </div>

                {error && (
                  <div className="mb-3 px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
                    {error}
                  </div>
                )}

                {stockSubTab === 'ITEMS' ? (
                  <StockList
                    mobileDetail={detail?.id || null}
                    onMobileDetail={setDetail}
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
                <div className="procurement-subtabs flex items-center gap-2 mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuotesSubTab('ROUNDS')}
                    className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
                      quotesSubTab === 'ROUNDS'
                        ? 'bg-accent text-white border-accent shadow-sm'
                        : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Scale size={13} /> Rodadas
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
                    <Truck size={13} /> Fornecedores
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
