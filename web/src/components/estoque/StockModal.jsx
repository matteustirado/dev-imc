import { useEffect } from 'react';
import { X, ArrowLeft, Plus, FileText, ShoppingCart, AlertTriangle } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useStock, INITIAL_ITEM_FORM, INITIAL_INVOICE_FORM, INITIAL_PURCHASE_FORM, INITIAL_LOSS_FORM, STOCK_CATEGORIES, STOCK_UNITS } from './useStock';

import { StockList } from './StockList';
import { StockItemForm } from './StockItemForm';
import { StockLossForm } from './StockLossForm';
import { StockPurchaseList, StockPurchaseForm } from './StockPurchaseList';
import { StockInvoiceList, StockInvoiceForm } from './StockInvoiceFlow';

export function StockModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);

  const { state, actions, mutations } = useStock();
  const { activeTab, viewMode, formData, invoiceData, purchaseData, lossData, error, stockItems, purchases, invoices, isLoading } = state;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (viewMode !== 'list') {
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          actions.setViewMode('list');
        } else {
          e.stopPropagation(); triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [viewMode, triggerClose, actions]);

  const handleCreateNew = () => {
    if (activeTab === 'ITEMS') { actions.setFormData(INITIAL_ITEM_FORM); actions.setViewMode('form'); }
    else if (activeTab === 'INVOICES') { actions.setInvoiceData(INITIAL_INVOICE_FORM); actions.setViewMode('form'); }
    else if (activeTab === 'PURCHASES') { actions.setPurchaseData(INITIAL_PURCHASE_FORM); actions.setViewMode('form'); }
    actions.setError('');
  };

  const handleOpenLoss = () => {
    actions.setLossData(INITIAL_LOSS_FORM);
    actions.setError('');
    actions.setViewMode('loss');
  };

  const handleEditItem = (item) => {
    actions.setFormData(item);
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleGenerateSmartList = () => {
    const shortages = (stockItems || []).filter((item) => item.currentStock < item.minStock);
    const smartItems = shortages.map((item) => ({
      id: `smart-${item.id}`,
      inventoryItemId: item.id,
      name: item.name,
      unit: item.unit,
      packName: item.packName || '',
      unitsPerPack: item.unitsPerPack || 1,
      supplier: item.supplier || '',
      orderQty: Math.max(1, Number((item.minStock - item.currentStock).toFixed(4)))
    }));
    actions.setError('');
    actions.setPurchaseData({ ...INITIAL_PURCHASE_FORM, items: smartItems, supplier: 'Pedido Inteligente Automático' });
    actions.setViewMode('form');
  };

  const handleSaveItem = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    if (!formData.name || formData.avgCost === '') return actions.setError('Nome e Custo Médio são obrigatórios.');
    mutations.saveItemMutation.mutate(formData);
  };

  const handleSaveInvoice = (payloadOrEvent) => {
    if (payloadOrEvent?.preventDefault) payloadOrEvent.preventDefault();
    actions.setError('');
    const payload = payloadOrEvent && !payloadOrEvent.preventDefault ? payloadOrEvent : invoiceData;
    mutations.reconcileInvoiceMutation.mutate(payload);
  };

  const handleSavePurchase = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    mutations.savePurchaseMutation.mutate(purchaseData);
  };

  const handleSaveLoss = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    mutations.registerLossMutation.mutate(lossData);
  };

  const handleSaveCount = (counts) => {
    mutations.saveCountMutation.mutate(counts);
  };

  const isFormActive = viewMode === 'form';

  const headerTitle = isFormActive ? (
    activeTab === 'ITEMS' ? (formData.id ? 'Editar Produto' : 'Novo Produto') :
    activeTab === 'INVOICES' ? 'Conciliação de Entrada (NF-e)' :
    'Novo Pedido de Compras'
  ) : 'Gestão de Estoque';

  return (
    <div ref={backdropRef} className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md" onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}>
      <div ref={modalRef} onClick={(e) => e.stopPropagation()} className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl">
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.04)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-5">
              {isFormActive ? (
                <button type="button" onClick={() => { actions.setError(''); actions.setViewMode('list'); }} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer"><ArrowLeft size={18} strokeWidth={2.5} /></button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer"><X size={18} strokeWidth={2.5} /></button>
              )}
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">{headerTitle}</h1>
                <p className="text-xs opacity-60 mt-0.5">Inventário, Notas Fiscais e Lista de Compras</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {!isFormActive && (
                <div className="flex items-center gap-2">
                  {activeTab === 'ITEMS' && (
                    <>
                      <button onClick={handleOpenLoss} className="btn-secondary h-10! px-4! rounded-xl! shadow-sm text-[13px]! whitespace-nowrap text-danger hover:text-danger hover:border-danger/30 hover:bg-danger-soft">
                        <AlertTriangle size={16} /> Avarias
                      </button>
                      <button onClick={handleCreateNew} className="btn-primary h-10! px-5! rounded-xl! shadow-md text-[13px]! whitespace-nowrap"><Plus size={16} /> Novo Produto</button>
                    </>
                  )}
                  {activeTab === 'INVOICES' && (
                    <button onClick={handleCreateNew} className="btn-primary h-10! px-5! rounded-xl! shadow-md text-[13px]! whitespace-nowrap"><FileText size={16} /> Lançar NF</button>
                  )}
                  {activeTab === 'PURCHASES' && (
                    <button onClick={handleCreateNew} className="btn-primary h-10! px-5! rounded-xl! shadow-md text-[13px]! whitespace-nowrap"><ShoppingCart size={16} /> Gerar Pedido Manual</button>
                  )}
                </div>
              )}
              <div className="hidden md:flex flex-col items-end border-l border-current/10 pl-6">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Almoxarifado</span>
                <span className="text-sm font-bold text-success tabular">Geral</span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${!isFormActive ? 'translate-x-0 opacity-100 z-10' : '-translate-x-8 opacity-0 pointer-events-none'}`}>
              <div className="bg-solid-panel rounded-3xl p-3 flex items-center gap-4 mb-5 shrink-0 shadow-sm border border-solid-border-strong overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-2">
                  <button onClick={() => { actions.setError(''); actions.setActiveTab('ITEMS'); actions.setViewMode('list'); }} className={`px-6 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${activeTab === 'ITEMS' ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md' : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>Produtos</button>
                  <button onClick={() => { actions.setError(''); actions.setActiveTab('PURCHASES'); actions.setViewMode('list'); }} className={`px-6 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${activeTab === 'PURCHASES' ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md' : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>Pedidos de Compras</button>
                  <button onClick={() => { actions.setError(''); actions.setActiveTab('INVOICES'); actions.setViewMode('list'); }} className={`px-6 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${activeTab === 'INVOICES' ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md' : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>Entrada de NFs</button>
                </div>
              </div>

              {activeTab === 'ITEMS' && <StockList items={stockItems} isLoading={isLoading} onEdit={handleEditItem} onDelete={(id) => mutations.deleteItemMutation.mutate(id)} onSaveCount={handleSaveCount} isSavingCount={mutations.saveCountMutation.isPending} />}
              {activeTab === 'PURCHASES' && <StockPurchaseList purchases={purchases} stockItems={stockItems} isLoading={isLoading} onGenerateSmartList={handleGenerateSmartList} />}
              {activeTab === 'INVOICES' && <StockInvoiceList invoices={invoices} isLoading={isLoading} />}
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${isFormActive ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              {viewMode === 'form' && activeTab === 'ITEMS' && (
                <StockItemForm formData={formData} setFormData={actions.setFormData} onSave={handleSaveItem} isPending={mutations.saveItemMutation.isPending} error={error} categories={STOCK_CATEGORIES} units={STOCK_UNITS} />
              )}

              {viewMode === 'form' && activeTab === 'INVOICES' && (
                <StockInvoiceForm
                  invoiceData={invoiceData}
                  setInvoiceData={actions.setInvoiceData}
                  onSave={handleSaveInvoice}
                  isPending={mutations.reconcileInvoiceMutation.isPending}
                  error={error}
                  stockItems={stockItems}
                  purchases={purchases}
                />
              )}

              {viewMode === 'form' && activeTab === 'PURCHASES' && (
                <StockPurchaseForm
                  purchaseData={purchaseData}
                  setPurchaseData={actions.setPurchaseData}
                  onSave={handleSavePurchase}
                  isPending={mutations.savePurchaseMutation.isPending}
                  error={error}
                  stockItems={stockItems}
                />
              )}
            </div>

            {viewMode === 'loss' && (
              <StockLossForm
                lossData={lossData}
                setLossData={actions.setLossData}
                onSave={handleSaveLoss}
                onCancel={() => { actions.setError(''); actions.setViewMode('list'); }}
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