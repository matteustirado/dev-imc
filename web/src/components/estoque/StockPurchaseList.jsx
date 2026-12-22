import { useScrollGrab } from '../../hooks/useScrollGrab';
import { useRef, useState, useEffect } from 'react';
import {
  Loader2,
  FileText,
  CheckCircle2,
  Clock,
  ShoppingCart,
  ChevronRight,
  Plus,
  X,
  ListOrdered,
  Truck,
  PackageCheck,
  ShieldCheck,
  Wallet,
  Ban,
  AlertTriangle
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';

function ItemAutocomplete({ value, onChange, onSelect, stockItems = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const listDrag = useDragToScroll('y');

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = stockItems.filter(
    (item) =>
      item.isActive !== false &&
      (item.name.toLowerCase().includes(value.toLowerCase()) ||
        (item.brand && item.brand.toLowerCase().includes(value.toLowerCase())) ||
        (item.sku && item.sku.toLowerCase().includes(value.toLowerCase())))
  );

  return (
    <div className="flex flex-col relative w-full" ref={ref}>
      <input
        type="text"
        value={value}
        onChange={(e) => { onChange(e.target.value); setIsOpen(true); }}
        onFocus={() => setIsOpen(true)}
        placeholder="Busque o produto..."
        className="pos-input h-10 text-sm font-semibold relative z-10"
      />
      {isOpen && value.length > 0 && filtered.length > 0 && (
        <div {...listDrag.dragProps} className="dropdown-content no-scrollbar z-50 cursor-grab active:cursor-grabbing">
          {filtered.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={opt.isDraft}
              onClick={() => {
                onSelect(opt);
                setIsOpen(false);
              }}
              className={`dropdown-item flex flex-col gap-0.5 ${opt.isDraft ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span className="font-bold">
                {opt.sku ? `[${opt.sku}] ` : ''}{opt.name}
                {opt.isDraft ? ' (Rascunho — confirmar embalagem)' : ''}
              </span>
              <span className="text-[10px] opacity-70">
                Estoque: {opt.currentStock.toLocaleString('pt-BR')} {opt.unit} · Custo médio: {formatCurrency(opt.avgCost)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const PAYMENT_BADGE = {
  PENDING: { label: 'A pagar', cls: 'bg-white/5 text-ink-muted border-solid-border' },
  PARTIAL: { label: 'Pago parcial', cls: 'bg-warning-soft text-warning border-warning/30' },
  PAID: { label: 'Pago', cls: 'bg-success-soft text-success border-success/30' }
};

export function StockPurchaseList({
  mobileDetail = null,
  onMobileDetail,
  purchases = [],
  stockItems = [],
  isLoading,
  canManageApprovals = false,
  onGenerateSmartList,
  onReceiveOrder,
  onApproveOrder,
  onRecordPayment,
  onCancelOrder
}) {
  const listDrag = useScrollGrab({ suppressWithoutOverflow: true });
  const [paymentModalOrder, setPaymentModalOrder] = useState(null);
  const [paidInput, setPaidInput] = useState('');

  const shortagesCount =
    stockItems?.filter(
      (i) => i.isActive !== false && i.catalogStatus === 'ACTIVE' && !i.isDraft && i.minStock > 0 && i.currentStock < i.minStock
    ).length || 0;

  const openPaymentModal = (order) => {
    setPaymentModalOrder(order);
    setPaidInput(String(order.paidAmount > 0 ? order.paidAmount : order.total));
  };

  const handleConfirmPayment = () => {
    if (!paymentModalOrder || !onRecordPayment) return;
    const val = parseFloat(String(paidInput || '0').replace(',', '.'));
    if (!Number.isFinite(val) || val < 0) return;
    onRecordPayment({ id: paymentModalOrder.id, paidAmount: val });
    setPaymentModalOrder(null);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative procurement-order-list" data-mobile-detail={Boolean(mobileDetail)}>
      <div className={`procurement-list-toolbar surface-solid rounded-2xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3 shadow-sm transition-colors border shrink-0 ${shortagesCount > 0 ? 'border-accent/40 bg-accent-soft/10' : 'border-solid-border'}`}>
        <div className="flex items-center gap-4 min-w-0">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${shortagesCount > 0 ? 'bg-accent-soft text-accent' : 'bg-solid-panel text-ink-muted'}`}>
            <ShoppingCart size={24} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink">Reposição por Mínimo</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              {shortagesCount > 0 ? (
                <>O sistema identificou <strong>{shortagesCount} itens ativos</strong> abaixo do mínimo.</>
              ) : (
                'Nenhum item ativo abaixo do estoque mínimo no momento.'
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGenerateSmartList}
          disabled={shortagesCount === 0}
          className="btn-primary shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          Montar Pedido Sugerido <ChevronRight size={16} />
        </button>
      </div>

      <div className="procurement-list-header grid grid-cols-[1.1fr_1.6fr_1.4fr_1.3fr_1.3fr_1.4fr] gap-3 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>Pedido</span>
        <span>Fornecedor</span>
        <span>Entrega / Itens</span>
        <span className="text-right">Contratado / Receb.</span>
        <span className="text-center">Pagamento</span>
        <span className="text-right pr-1">Status & Ações</span>
      </div>

      <div
        {...listDrag}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing"
      >
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : purchases.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum pedido de compras registrado.
            </div>
          ) : purchases.map((order) => {
            const isDelivered = order.rawStatus === 'RECEIVED';
            const isPartial = order.rawStatus === 'PARTIALLY_RECEIVED';
            const isCancelled = order.rawStatus === 'CANCELLED';
            const canReceive = !isDelivered && !isCancelled;
            const payBadge = PAYMENT_BADGE[order.paymentStatus] || PAYMENT_BADGE.PENDING;

            return (
              <div key={order.id} className="procurement-row-wrap" data-selected={mobileDetail === order.id}>
                <button type="button" data-grab-option className="procurement-compact-row list-card" onClick={() => onMobileDetail?.({ id: order.id, title: 'Pedido ' + (order.shortCode || '') })}><strong>{order.shortCode}</strong><span>{order.supplier}</span><span aria-hidden="true" className="procurement-row-chevron">›</span></button>
                <div
                data-selected={mobileDetail === order.id}
                className={`procurement-full-row list-card shrink-0 grid grid-cols-[1.1fr_1.6fr_1.4fr_1.3fr_1.3fr_1.4fr] gap-3 items-center px-5 py-3.5 group ${isCancelled ? 'opacity-55' : ''}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-center shrink-0 text-ink">
                    <FileText size={15} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <strong className="block text-sm font-bold text-ink truncate tabular-nums">{order.shortCode}</strong>
                    <span className="text-[10px] font-semibold text-ink-muted truncate">
                      {order.approvedByName ? `Aprov.: ${order.approvedByName.split(' ')[0]}` : 'Sem aprovação'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-ink truncate">{order.supplier}</span>
                  {order.supplierBranch && (
                    <span className="text-[11px] text-ink-muted truncate">{order.supplierBranch}</span>
                  )}
                </div>

                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className={`text-[12.5px] font-semibold tabular-nums flex items-center gap-1 ${order.isOverdue ? 'text-danger' : 'text-ink'}`}>
                    {order.isOverdue && <AlertTriangle size={12} className="shrink-0" />}
                    {new Date(order.date).toLocaleDateString('pt-BR')}
                  </span>
                  <span className="text-[11px] font-semibold text-ink-muted">
                    {order.itemsCount} {order.itemsCount === 1 ? 'linha' : 'linhas'}
                    {order.pendingItemsCount > 0 && !isCancelled ? ` · ${order.pendingItemsCount} pend.` : ''}
                  </span>
                </div>

                <div className="flex flex-col items-end tabular-nums">
                  <span className="text-[13.5px] font-bold text-ink">{formatCurrency(order.total)}</span>
                  <span className="text-[10.5px] font-semibold text-ink-muted">
                    Receb.: {formatCurrency(order.receivedValue)}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1">
                  <span className={`px-2.5 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${payBadge.cls}`}>
                    {payBadge.label}
                  </span>
                  {order.paidAmount > 0 && (
                    <span className="text-[10px] font-bold text-ink-muted tabular-nums">
                      {formatCurrency(order.paidAmount)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  <span className={`px-2.5 py-1 rounded-lg flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider border ${
                    isCancelled
                      ? 'bg-danger-soft text-danger border-danger/30'
                      : isDelivered
                        ? 'bg-success-soft text-success border-success/30'
                        : isPartial
                          ? 'bg-accent-soft text-accent border-accent/30'
                          : 'bg-warning-soft text-warning border-warning/30'
                  }`}>
                    {isCancelled ? <Ban size={11} /> : isDelivered ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                    {isCancelled ? 'Cancelado' : isDelivered ? 'Recebido' : isPartial ? 'Parcial' : 'Aberto'}
                  </span>

                  {canReceive && onReceiveOrder && (
                    <button
                      type="button"
                      onClick={() => onReceiveOrder(order)}
                      className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-success hover:text-white border border-solid-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer"
                      title="Registrar recebimento (NF-e) deste pedido"
                    >
                      <PackageCheck size={14} />
                    </button>
                  )}

                  {canManageApprovals && !isCancelled && !order.approvedAt && onApproveOrder && (
                    <button
                      type="button"
                      onClick={() => onApproveOrder(order.id)}
                      className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer"
                      title="Aprovar pedido"
                    >
                      <ShieldCheck size={14} />
                    </button>
                  )}

                  {canManageApprovals && !isCancelled && onRecordPayment && (
                    <button
                      type="button"
                      onClick={() => openPaymentModal(order)}
                      className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer"
                      title="Registrar pagamento / conciliar"
                    >
                      <Wallet size={14} />
                    </button>
                  )}

                  {canManageApprovals && !isCancelled && order.receiptsCount === 0 && onCancelOrder && (
                    <button
                      type="button"
                      onClick={() => onCancelOrder(order.id)}
                      className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-danger hover:text-white border border-solid-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer"
                      title="Cancelar pedido"
                    >
                      <Ban size={14} />
                    </button>
                  )}
                </div>
              </div>
              {mobileDetail === order.id && (order.items || []).length > 0 && <section className="procurement-line-details list-card"><h3>Itens do pedido</h3>{order.items.map((line) => <div key={line.id} className="procurement-line"><div><strong>{line.name}</strong><small>Pedido: {line.qty} {line.unit} · Recebido: {line.receivedQty || 0} · Pendente: {line.pendingQty || 0}</small></div><b>{formatCurrency(line.contractedTotal || 0)}</b></div>)}</section>}
              </div>
            );
          })}
        </div>
      </div>

      {paymentModalOrder && (
        <div
          className="fixed inset-0 z-80 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPaymentModalOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-sm flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-ink">Conciliar Pagamento</h3>
              <p className="text-xs text-ink-muted mt-0.5">
                {paymentModalOrder.shortCode} · {paymentModalOrder.supplier} (Contratado: {formatCurrency(paymentModalOrder.total)})
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Valor Pago Confirmado (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))}
                className="pos-input font-bold tabular-nums text-right"
              />
              <span className="text-[11px] text-ink-muted">
                Pagamento é registrado separadamente do estoque e não altera o saldo físico.
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmPayment}
                className="flex-1 btn-primary h-10! rounded-xl! text-xs! font-bold cursor-pointer"
              >
                Salvar Pagamento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function StockPurchaseForm({ purchaseData, setPurchaseData, onSave, isPending, error, stockItems }) {
  const formDrag = useDragToScroll('y');

  const handleItemChange = (id, field, value) => {
    setPurchaseData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    }));
  };

  const handleSelectItem = (id, opt) => {
    setPurchaseData((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id
          ? {
              ...item,
              inventoryItemId: opt.id,
              name: opt.name,
              unit: opt.unit,
              unitCost: opt.avgCost > 0 ? String(opt.avgCost) : '',
              packName: opt.packName || '',
              unitsPerPack: opt.unitsPerPack || 1,
              supplier: opt.supplier || ''
            }
          : item
      )
    }));
  };

  const addItem = () => {
    setPurchaseData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { id: `new-${Date.now()}`, inventoryItemId: '', name: '', orderQty: '', unitCost: '', unit: 'UN', supplier: '', packName: '', unitsPerPack: 1 }
      ]
    }));
  };

  const removeItem = (id) => {
    setPurchaseData((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id)
    }));
  };

  const groupedItems = purchaseData.items.reduce((acc, item) => {
    const sup = item.supplier || purchaseData.supplier || 'Sem Fornecedor Vinculado';
    if (!acc[sup]) acc[sup] = [];
    acc[sup].push(item);
    return acc;
  }, {});

  const itemsTotal = purchaseData.items.reduce((sum, item) => {
    const qty = parseFloat(item.orderQty) || 0;
    const cost = parseFloat(item.unitCost) || 0;
    return sum + qty * cost;
  }, 0);
  const freight = parseFloat(purchaseData.freightCost) || 0;
  const discount = parseFloat(purchaseData.discountAmount) || 0;
  const grandTotal = Math.max(0, itemsTotal + freight - discount);

  return (
    <div className="flex flex-col h-full min-h-0 max-w-5xl mx-auto w-full">
      <div
        {...formDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 pb-6 cursor-grab active:cursor-grabbing"
      >
        <div className="flex flex-col gap-6">
          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-4 shadow-sm mt-2 shrink-0">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
              <FileText size={16} className="text-accent" /> Condições do Pedido de Compra
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Fornecedor</label>
                <input type="text" value={purchaseData.supplier} onChange={(e) => setPurchaseData({ ...purchaseData, supplier: e.target.value })} placeholder="Ex: GRF Distribuidora" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Ref. Externa (Opcional)</label>
                <input type="text" value={purchaseData.externalRef || ''} onChange={(e) => setPurchaseData({ ...purchaseData, externalRef: e.target.value })} placeholder="Ex: 27368" className="pos-input font-semibold tabular-nums" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Previsão de Entrega</label>
                <input type="date" value={purchaseData.expectedDate} onChange={(e) => setPurchaseData({ ...purchaseData, expectedDate: e.target.value })} className="pos-input font-bold tabular-nums" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Frete (R$)</label>
                <input type="text" inputMode="decimal" value={purchaseData.freightCost || ''} onChange={(e) => setPurchaseData({ ...purchaseData, freightCost: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="0.00" className="pos-input font-bold tabular-nums text-right" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Desconto Contratado (R$)</label>
                <input type="text" inputMode="decimal" value={purchaseData.discountAmount || ''} onChange={(e) => setPurchaseData({ ...purchaseData, discountAmount: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="0.00" className="pos-input font-bold tabular-nums text-right" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Observações</label>
                <input type="text" value={purchaseData.notes || ''} onChange={(e) => setPurchaseData({ ...purchaseData, notes: e.target.value })} placeholder="Prazo, retirada, condições..." className="pos-input font-semibold" />
              </div>
            </div>
          </div>

          <div className="surface-solid rounded-3xl flex flex-col shadow-sm overflow-hidden border border-solid-border shrink-0">
            <div className="p-6 border-b border-solid-border bg-solid-panel pointer-events-none flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                  <ListOrdered size={16} className="text-accent" /> Linhas do Pedido (Preço Contratado)
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">O preço unitário informado fica congelado no pedido, independente do custo médio do estoque.</p>
              </div>
              <span className="text-base font-black text-accent tabular-nums">{formatCurrency(grandTotal)}</span>
            </div>

            <div className="p-5 flex flex-col gap-2 bg-solid/50 relative">
              {purchaseData.items.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-solid-border-strong rounded-2xl">
                  <ShoppingCart size={32} className="text-ink-muted mb-1 opacity-50 pointer-events-none" />
                  <span className="text-sm font-semibold text-ink pointer-events-none">Pedido vazio.</span>
                  <button type="button" onClick={addItem} className="btn-secondary shadow-sm cursor-pointer mt-2 z-10 relative">
                    <Plus size={16} /> Adicionar Produto ao Pedido
                  </button>
                </div>
              ) : (
                Object.entries(groupedItems).map(([supName, itemsGroup]) => (
                  <div key={supName} className="flex flex-col gap-3 mb-6 last:mb-0">
                    <div className="flex items-center gap-2 px-2 border-b border-solid-border pb-2 pointer-events-none">
                      <Truck size={16} className="text-ink-muted" />
                      <span className="text-sm font-bold text-ink uppercase tracking-wide">{supName}</span>
                    </div>
                    {itemsGroup.map((item) => {
                      const realIndex = purchaseData.items.findIndex((i) => i.id === item.id);
                      const lineTotal = (parseFloat(item.orderQty) || 0) * (parseFloat(item.unitCost) || 0);
                      return (
                        <div key={item.id} style={{ zIndex: 100 - realIndex }} className="list-card shrink-0 p-4 flex flex-col md:flex-row md:items-center gap-3 border-solid-border-strong shadow-sm relative">
                          <div className="flex-1 flex flex-col gap-1 z-50">
                            <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Produto</label>
                            <ItemAutocomplete
                              value={item.name}
                              onChange={(val) => {
                                handleItemChange(item.id, 'name', val);
                                handleItemChange(item.id, 'inventoryItemId', '');
                              }}
                              onSelect={(opt) => handleSelectItem(item.id, opt)}
                              stockItems={stockItems}
                            />
                          </div>
                          <div className="w-full md:w-32 flex flex-col gap-1 shrink-0">
                            <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Qtd ({item.unit})</label>
                            <input type="number" step="any" min="0" value={item.orderQty} onChange={(e) => handleItemChange(item.id, 'orderQty', e.target.value)} className="pos-input h-10 text-sm tabular-nums text-center px-2" placeholder="0" />
                          </div>
                          <div className="w-full md:w-36 flex flex-col gap-1 shrink-0">
                            <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Preço Unit. (R$)</label>
                            <input type="text" inputMode="decimal" value={item.unitCost ?? ''} onChange={(e) => handleItemChange(item.id, 'unitCost', e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))} className="pos-input h-10 text-sm tabular-nums text-right px-3" placeholder="0.00" />
                          </div>
                          <div className="w-full md:w-28 flex flex-col items-end justify-end shrink-0 md:pt-4">
                            <span className="text-xs font-black text-ink tabular-nums">{formatCurrency(lineTotal)}</span>
                          </div>
                          <button type="button" onClick={() => removeItem(item.id)} className="w-10 h-10 shrink-0 mt-2 md:mt-5 rounded-xl bg-danger-soft text-danger flex items-center justify-center hover:bg-danger hover:text-white transition-colors cursor-pointer self-end relative z-10">
                            <X size={16} strokeWidth={3} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}

              {purchaseData.items.length > 0 && (
                <button type="button" onClick={addItem} className="mt-4 h-12 w-full border-2 border-dashed border-solid-border-strong rounded-2xl flex items-center justify-center gap-2 text-[13px] font-bold text-ink-muted hover:text-ink hover:border-solid-border hover:bg-solid-panel transition-all cursor-pointer z-10 relative bg-solid-card shadow-sm">
                  <Plus size={16} strokeWidth={2.5} /> Adicionar Mais Produtos
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold shrink-0">
              {error}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button type="button" onClick={onSave} disabled={isPending || purchaseData.items.length === 0} className="btn-primary flex-1 shadow-lg h-12! text-[15px] cursor-pointer">
          {isPending ? <Loader2 size={18} className="animate-spin" /> : `Salvar Pedido de Compras · ${formatCurrency(grandTotal)}`}
        </button>
      </div>
    </div>
  );
}
