import { useState } from 'react';
import {
  LayoutDashboard,
  Scale,
  PackageCheck,
  Boxes,
  FlaskConical,
  TrendingUp,
  Plus,
  FileText,
  ShoppingCart,
  AlertTriangle,
  ArrowLeft,
  History,
  Truck,
  CalendarClock
} from 'lucide-react';
import { StageReveal } from '../components/common/StageReveal';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';
import {
  useStock,
  INITIAL_ITEM_FORM,
  INITIAL_INVOICE_FORM,
  INITIAL_PURCHASE_FORM,
  INITIAL_LOSS_FORM,
  STOCK_CATEGORIES,
  STOCK_UNITS
} from '../components/estoque/useStock';
import { StockList } from '../components/estoque/StockList';
import { StockItemForm } from '../components/estoque/StockItemForm';
import { StockLossForm } from '../components/estoque/StockLossForm';
import { StockPurchaseList, StockPurchaseForm } from '../components/estoque/StockPurchaseList';
import { StockInvoiceList, StockInvoiceForm } from '../components/estoque/StockInvoiceFlow';
import { ProcurementCentralTab } from '../components/compras/ProcurementCentralTab';
import { ProcurementMovementsTab } from '../components/compras/ProcurementMovementsTab';
import { ProcurementQuotesTab } from '../components/compras/ProcurementQuotesTab';
import { ProcurementSuppliersTab } from '../components/compras/ProcurementSuppliersTab';
import { ProcurementRecipesTab } from '../components/compras/ProcurementRecipesTab';
import { ValidityControlTab } from '../components/compras/ValidityControlTab';

const NAV_TABS = [
  { id: 'CENTRAL', label: 'Central de Compras', icon: LayoutDashboard },
  { id: 'QUOTES', label: 'Cotações', icon: Scale },
  { id: 'ORDERS', label: 'Pedidos & Recebimentos', icon: PackageCheck },
  { id: 'STOCK', label: 'Estoque & Validade', icon: Boxes },
  { id: 'RECIPES', label: 'Fichas & Produção', icon: FlaskConical },
  { id: 'CMV', label: 'CMV & Preços', icon: TrendingUp }
];

export function Procurement() {
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const isManager = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';
  const canAdjustStock = effectiveRole === 'SUPERVISOR' || isManager;

  const [section, setSection] = useState('CENTRAL');
  const [quotesSubTab, setQuotesSubTab] = useState('ROUNDS');
  const [ordersSubTab, setOrdersSubTab] = useState('PURCHASES');
  const [stockSubTab, setStockSubTab] = useState('ITEMS');

  const { state, actions, mutations } = useStock({
    includeOverview: true,
    includeMovements: true
  });

  const {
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
    isLoading,
    loadingSuppliers,
    loadingMovements
  } = state;

  const expiredLotsCount = overview?.summary?.expiredLotsCount || 0;
  const expiringSoonCount = overview?.summary?.expiringSoonLotsCount || 0;

  const resetToSection = (nextSection) => {
    actions.setError('');
    actions.setViewMode('list');
    setSection(nextSection);
  };

  const openNewItem = () => {
    actions.setError('');
    actions.setFormData(INITIAL_ITEM_FORM);
    setSection('STOCK');
    setStockSubTab('ITEMS');
    actions.setActiveTab('ITEMS');
    actions.setViewMode('form');
  };

  const openEditItem = (item) => {
    actions.setError('');
    actions.setFormData(item);
    setSection('STOCK');
    setStockSubTab('ITEMS');
    actions.setActiveTab('ITEMS');
    actions.setViewMode('form');
  };

  const openLossForm = () => {
    if (!canAdjustStock) return;
    actions.setError('');
    actions.setLossData(INITIAL_LOSS_FORM);
    setSection('STOCK');
    actions.setViewMode('loss');
  };

  const openNewPurchase = () => {
    actions.setError('');
    actions.setPurchaseData(INITIAL_PURCHASE_FORM);
    setSection('ORDERS');
    setOrdersSubTab('PURCHASES');
    actions.setActiveTab('PURCHASES');
    actions.setViewMode('form');
  };

  const openNewReceipt = (order = null) => {
    actions.setError('');
    actions.setInvoiceData({
      ...INITIAL_INVOICE_FORM,
      purchaseOrderId: order?.id || '',
      supplier: order?.supplier || ''
    });
    setSection('ORDERS');
    setOrdersSubTab('INVOICES');
    actions.setActiveTab('INVOICES');
    actions.setViewMode('form');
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
          .filter((item) => item.catalogStatus === 'ACTIVE' && item.minStock > 0 && item.currentStock < item.minStock)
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
    setSection('ORDERS');
    setOrdersSubTab('PURCHASES');
    actions.setActiveTab('PURCHASES');
    actions.setViewMode('form');
  };

  const handleSaveItem = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    if (!formData.name || formData.avgCost === '') {
      return actions.setError('Nome e Custo Médio são obrigatórios.');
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

  const isFormActive = viewMode === 'form';

  return (
    <StageReveal className="w-full h-full flex flex-col pointer-events-auto max-w-7xl mx-auto px-4 md:px-6 pb-4 gap-4 min-h-0">
      <div className="surface-glass-card rounded-4xl flex-1 flex flex-col overflow-hidden shadow-2xl border border-solid-border-strong min-h-0">
        <header className="px-6 py-4 border-b border-solid-border bg-solid-panel/70 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {isFormActive && (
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
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-black tracking-tight text-ink truncate">
                {isFormActive
                  ? state.activeTab === 'ITEMS'
                    ? (formData.id ? 'Editar Item de Estoque' : 'Novo Item de Estoque')
                    : state.activeTab === 'INVOICES'
                      ? 'Conferência e Entrada de NF-e'
                      : 'Novo Pedido de Compra'
                  : 'Compras e Estoque'}
              </h1>
              <p className="text-xs text-ink-muted truncate">
                Central de compras, cotações V06, pedidos, controle de validade (8×5cm) e fichas técnicas
              </p>
            </div>
          </div>

          {!isFormActive && (
            <div className="flex items-center gap-2 flex-wrap">
              {(expiredLotsCount > 0 || expiringSoonCount > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSection('STOCK');
                    setStockSubTab('VALIDITY');
                  }}
                  className={`h-10 px-3.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                    expiredLotsCount > 0
                      ? 'bg-danger-soft text-danger border-danger/40 animate-pulse'
                      : 'bg-warning-soft text-warning border-warning/40'
                  }`}
                >
                  <CalendarClock size={14} />
                  <span>
                    {expiredLotsCount > 0
                      ? `${expiredLotsCount} vencido(s)`
                      : `${expiringSoonCount} vence(m) em 48h`}
                  </span>
                </button>
              )}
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
              {section === 'STOCK' && (
                <>
                  {canAdjustStock && (
                    <button
                      type="button"
                      onClick={openLossForm}
                      className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold text-danger hover:bg-danger-soft cursor-pointer flex items-center gap-1.5"
                    >
                      <AlertTriangle size={15} /> Avarias
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewItem}
                    className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus size={15} /> Novo Insumo
                  </button>
                </>
              )}
            </div>
          )}
        </header>

        {!isFormActive && (
          <nav className="px-6 py-3 border-b border-solid-border bg-solid-panel/40 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => resetToSection(tab.id)}
                  className={`h-10 px-4 rounded-xl text-xs font-bold flex items-center gap-2 border whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                      : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink)'
                  }`}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex-1 min-h-0 p-6 flex flex-col overflow-hidden relative">
          {isFormActive ? (
            <>
              {state.activeTab === 'ITEMS' && (
                <StockItemForm
                  formData={formData}
                  setFormData={actions.setFormData}
                  onSave={handleSaveItem}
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
          ) : section === 'CENTRAL' ? (
            <ProcurementCentralTab
              overview={overview}
              isLoading={isLoading}
              onCreatePurchaseFromShortages={handleGenerateSmartPurchase}
              onReceiveOrder={openNewReceipt}
              onGoToOrders={() => {
                setSection('ORDERS');
                setOrdersSubTab('PURCHASES');
              }}
              onGoToInventory={() => {
                setSection('STOCK');
                setStockSubTab('ITEMS');
              }}
            />
          ) : section === 'QUOTES' ? (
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
                  stockItems={stockItems}
                  suppliers={suppliers}
                  isManager={isManager}
                  onOrdersGenerated={() => {
                    setSection('ORDERS');
                    setOrdersSubTab('PURCHASES');
                  }}
                />
              ) : (
                <ProcurementSuppliersTab
                  suppliers={suppliers}
                  isLoading={loadingSuppliers}
                  onSave={(payload, opts) => mutations.saveSupplierMutation.mutate(payload, opts)}
                  isSaving={mutations.saveSupplierMutation.isPending}
                  error={error}
                />
              )}
            </div>
          ) : section === 'ORDERS' ? (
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
          ) : section === 'STOCK' ? (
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

              {stockSubTab === 'ITEMS' ? (
                <StockList
                  items={stockItems}
                  isLoading={isLoading}
                  onEdit={openEditItem}
                  onDelete={isManager ? (id) => mutations.deleteItemMutation.mutate(id) : () => {}}
                  onSaveCount={canAdjustStock ? (counts) => mutations.saveCountMutation.mutate(counts) : () => {}}
                  isSavingCount={mutations.saveCountMutation.isPending}
                />
              ) : stockSubTab === 'VALIDITY' ? (
                <ValidityControlTab stockItems={stockItems} />
              ) : (
                <ProcurementMovementsTab movements={movements} isLoading={loadingMovements} />
              )}
            </div>
          ) : section === 'RECIPES' ? (
            <ProcurementRecipesTab
              stockItems={stockItems}
              isManager={isManager}
              onRequisitionCreated={() => {
                setSection('QUOTES');
                setQuotesSubTab('ROUNDS');
              }}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 p-8 surface-solid rounded-3xl border border-dashed border-solid-border-strong">
              <TrendingUp size={36} className="text-accent opacity-80" />
              <h2 className="text-lg font-black text-ink">CMV & Engenharia de Preços — Fase 4.4</h2>
              <p className="text-xs text-ink-muted max-w-lg leading-relaxed">
                Comparativo lado a lado de custo da ficha, custo de reposição cotado, custo contratado e custo médio físico, mais fechamento de CMV projetado, teórico e apurado por inventário.
              </p>
            </div>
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
    </StageReveal>
  );
}
