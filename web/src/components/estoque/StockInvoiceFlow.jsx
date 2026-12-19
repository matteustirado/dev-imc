import { useRef, useState, useEffect } from 'react';
import {
  Loader2,
  FileCheck,
  CheckCircle2,
  PackageCheck,
  FileText,
  ChevronDown,
  X,
  AlertTriangle,
  Plus,
  RotateCcw
} from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

function CustomSelect({ label, value, options, onChange, icon, placeholder = 'Selecione...' }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    const handleClickOutside = (e) => { if (ref.current && !ref.current.contains(e.target)) setIsOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    drag.current.isDown = true; drag.current.dragged = false; drag.current.startY = e.clientY; drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerUp = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return; e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleOptionClick = (val, e) => {
    if (drag.current.dragged) { e.preventDefault(); e.stopPropagation(); return; }
    onChange(val); setIsOpen(false);
  };

  const selectedOption = options.find((o) => o.value === value);
  const displayValue = selectedOption ? selectedOption.label : placeholder;

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">{icon} {label}</label>
      <button type="button" onClick={() => setIsOpen(!isOpen)} className={`w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}>
        <span className="truncate pr-2">{displayValue}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div ref={listRef} onPointerDown={handlePointerDown} onPointerLeave={handlePointerLeave} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar z-50">
          {options.map((opt) => (
            <button key={opt.value} type="button" onClick={(e) => handleOptionClick(opt.value, e)} className={`dropdown-item ${value === opt.value ? 'active' : ''}`}>{opt.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function ItemAutocomplete({ value, onChange, onSelect, stockItems = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    const handleClickOutside = (e) => { if (ref.current && !ref.current.contains(e.target)) setIsOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    drag.current.isDown = true; drag.current.dragged = false; drag.current.startY = e.clientY; drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerUp = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return; e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const filtered = stockItems.filter((item) => item.name.toLowerCase().includes(value.toLowerCase()));

  return (
    <div className="flex flex-col relative w-full" ref={ref}>
      <input type="text" value={value} onChange={(e) => { onChange(e.target.value); setIsOpen(true); }} onFocus={() => setIsOpen(true)} placeholder="Busque o produto..." className="pos-input h-10 text-sm font-semibold relative z-10" />
      {isOpen && value.length > 0 && filtered.length > 0 && (
        <div ref={listRef} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar z-50">
          {filtered.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={(e) => {
                if (drag.current.dragged) { e.preventDefault(); e.stopPropagation(); return; }
                onSelect(opt); setIsOpen(false);
              }}
              className="dropdown-item flex flex-col gap-0.5"
            >
              <span className="font-bold">{opt.sku ? `[${opt.sku}] ` : ''}{opt.name}</span>
              <span className="text-[10px] opacity-70">Und: {opt.unit} · Em Estoque: {opt.currentStock}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StockInvoiceList({
  invoices = [],
  isLoading,
  canReverse = false,
  onReverseReceipt
}) {
  const [reversingInv, setReversingInv] = useState(null);
  const [reverseReason, setReverseReason] = useState('');

  const handleConfirmReverse = () => {
    if (!reversingInv || !onReverseReceipt) return;
    onReverseReceipt({
      id: reversingInv.id,
      reason: reverseReason.trim() || 'Estorno operacional de recebimento'
    });
    setReversingInv(null);
    setReverseReason('');
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="grid grid-cols-[1.5fr_2fr_1.4fr_1.3fr_1.3fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>Nota Fiscal</span>
        <span>Fornecedor</span>
        <span>Pedido Vinculado</span>
        <span className="text-right">Valor NF</span>
        <span className="text-right pr-2">Status</span>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : invoices.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhuma Nota Fiscal processada ainda.
            </div>
          ) : invoices.map((inv) => {
            const isReversed = inv.status === 'REVERSED';
            return (
              <div key={inv.id} className={`list-card grid grid-cols-[1.5fr_2fr_1.4fr_1.3fr_1.3fr] gap-4 items-center px-5 py-4 group ${isReversed ? 'opacity-55' : ''}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-center shadow-sm text-ink-muted shrink-0">
                    <FileText size={16} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <strong className={`text-sm font-bold text-ink tabular-nums truncate ${isReversed ? 'line-through' : ''}`}>
                      {inv.nfNumber}
                    </strong>
                    <span className="text-[11px] font-medium text-ink-muted">
                      {new Date(inv.date).toLocaleDateString('pt-BR')} · {inv.itemsCount} {inv.itemsCount === 1 ? 'item' : 'itens'}
                    </span>
                  </div>
                </div>
                <span className="text-sm font-semibold text-ink truncate">{inv.supplier}</span>
                <span className="text-[12.5px] font-bold text-accent tabular-nums bg-accent-soft border border-accent/20 px-2.5 py-0.5 w-fit rounded-md">
                  {inv.purchaseId || 'NF Avulsa'}
                </span>
                <span className="text-[14px] font-bold text-ink tabular-nums text-right">{formatCurrency(inv.total)}</span>
                <div className="flex items-center justify-end gap-2">
                  <div className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider border ${
                    isReversed
                      ? 'bg-danger-soft text-danger border-danger/30'
                      : 'bg-success-soft text-success border-success/30'
                  }`}>
                    {isReversed ? <RotateCcw size={12} /> : <CheckCircle2 size={12} strokeWidth={3} />}
                    {isReversed ? 'Estornada' : 'Confirmada'}
                  </div>

                  {canReverse && !isReversed && onReverseReceipt && (
                    <button
                      type="button"
                      onClick={() => setReversingInv(inv)}
                      className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-danger hover:text-white border border-solid-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer"
                      title="Estornar recebimento (cria movimento compensatório)"
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {reversingInv && (
        <div
          className="fixed inset-0 z-80 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setReversingInv(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-sm flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-ink">Estornar Recebimento?</h3>
              <p className="text-xs text-ink-muted mt-1">
                NF <strong>{reversingInv.nfNumber}</strong> ({reversingInv.supplier}). Será gerado movimento compensatório de saída e o saldo pendente do pedido será reaberto.
              </p>
            </div>
            <input
              type="text"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Motivo do estorno..."
              className="pos-input text-xs font-semibold"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReversingInv(null)}
                className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReverse}
                className="flex-1 h-10 rounded-xl bg-danger hover:brightness-110 text-white text-xs font-bold cursor-pointer"
              >
                Confirmar Estorno
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function StockInvoiceForm({
  invoiceData,
  setInvoiceData,
  onSave,
  isPending,
  error,
  stockItems = [],
  purchases = [],
  canApproveExcess = false
}) {
  const formScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });
  const [reconciliationItems, setReconciliationItems] = useState([]);

  const PO_OPTIONS = [
    { value: '', label: 'NF Avulsa (Sem Pedido Vinculado)' },
    ...purchases
      .filter((p) => p.rawStatus !== 'RECEIVED' && p.rawStatus !== 'CANCELLED')
      .map((p) => ({
        value: p.id,
        label: `${p.shortCode || p.id} - ${p.supplier}${p.rawStatus === 'PARTIALLY_RECEIVED' ? ' (Parcial)' : ''}`
      }))
  ];

  useEffect(() => {
    if (!invoiceData.purchaseOrderId) {
      setReconciliationItems((prev) => prev.filter((i) => i.status === 'extra'));
      return;
    }

    const selectedPo = purchases.find((p) => p.id === invoiceData.purchaseOrderId);
    if (selectedPo && selectedPo.items) {
      const pendingLines = selectedPo.items
        .filter((i) => (i.pendingQty ?? i.qty) > 0.0001)
        .map((i) => {
          const pending = i.pendingQty ?? i.qty;
          const unitCost = Number(i.unitCost || 0);
          return {
            id: i.id,
            purchaseOrderItemId: i.id,
            inventoryItemId: i.inventoryItemId,
            name: i.name,
            orderedQty: i.orderedQty ?? i.qty,
            alreadyReceivedQty: i.receivedQty ?? 0,
            expectedQty: pending,
            unit: i.unit || 'UN',
            receivedQty: pending,
            rejectedQty: 0,
            unitCost,
            cost: Number((pending * unitCost).toFixed(2)).toFixed(2),
            divergenceReason: '',
            lotCode: '',
            expiresOn: '',
            status: 'delivered'
          };
        });
      setReconciliationItems(pendingLines);
    } else {
      setReconciliationItems([]);
    }
  }, [invoiceData.purchaseOrderId, purchases]);

  const handleSelectPurchaseOrder = (poId) => {
    const selectedPo = purchases.find((p) => p.id === poId);
    setInvoiceData((prev) => ({
      ...prev,
      purchaseOrderId: poId,
      supplier: selectedPo?.supplier || prev.supplier || ''
    }));
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button, select, textarea, .dropdown-content')) return;
    drag.current.isDown = true; drag.current.startY = e.clientY; drag.current.scrollTop = formScrollRef.current.scrollTop;
    formScrollRef.current.style.cursor = 'grabbing';
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (formScrollRef.current) formScrollRef.current.style.cursor = 'grab';
    e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return; e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    formScrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleStatusChange = (id, newStatus) => {
    setReconciliationItems((prev) => prev.map((item) => {
      if (item.id !== id) return item;
      let newQty = item.receivedQty;
      if (newStatus === 'missing') newQty = 0;
      if (newStatus === 'delivered') newQty = item.expectedQty;
      const nextCost =
        item.unitCost > 0 ? Number((Number(newQty || 0) * item.unitCost).toFixed(2)).toFixed(2) : item.cost;
      return { ...item, status: newStatus, receivedQty: newQty, cost: nextCost };
    }));
  };

  const handleItemChange = (id, field, value) => {
    setReconciliationItems((prev) => prev.map((item) => {
      if (item.id !== id) return item;
      const next = { ...item, [field]: value };
      if (field === 'receivedQty' && item.unitCost > 0) {
        const parsedQty = parseFloat(value) || 0;
        next.cost = Number((parsedQty * item.unitCost).toFixed(2)).toFixed(2);
      }
      return next;
    }));
  };

  const handleSelectExtraItem = (id, opt) => {
    setReconciliationItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, inventoryItemId: opt.id, name: opt.name, unit: opt.unit || 'UN', unitCost: opt.avgCost || 0 }
          : item
      )
    );
  };

  const addExtraItem = () => {
    setReconciliationItems((prev) => [
      ...prev,
      {
        id: `extra-${Date.now()}`,
        purchaseOrderItemId: null,
        inventoryItemId: '',
        name: '',
        expectedQty: 0,
        unit: 'UN',
        receivedQty: 1,
        rejectedQty: 0,
        unitCost: 0,
        cost: '',
        divergenceReason: '',
        lotCode: '',
        expiresOn: '',
        status: 'extra'
      }
    ]);
  };

  const removeExtraItem = (id) => {
    setReconciliationItems((prev) => prev.filter((item) => item.id !== id));
  };

  const hasExcess = reconciliationItems.some(
    (item) => item.status !== 'extra' && item.status !== 'missing' && Number(item.receivedQty || 0) > Number(item.expectedQty || 0) + 0.0001
  );

  const handleConfirm = () => {
    onSave({
      ...invoiceData,
      items: reconciliationItems
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0 max-w-5xl mx-auto w-full">
      <div ref={formScrollRef} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onPointerMove={handlePointerMove} className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-6 cursor-grab active:cursor-grabbing">

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-4 shadow-sm mt-2 shrink-0">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <FileCheck size={16} className="text-accent" /> Dados da Nota Fiscal / Recebimento
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Número da NF-e</label>
              <input type="text" value={invoiceData.nfNumber} onChange={(e) => setInvoiceData({ ...invoiceData, nfNumber: e.target.value })} placeholder="Ex: 000.123.456" className="pos-input font-bold tabular-nums" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Fornecedor</label>
              <input type="text" value={invoiceData.supplier} onChange={(e) => setInvoiceData({ ...invoiceData, supplier: e.target.value })} placeholder="Nome do Fornecedor" className="pos-input font-semibold" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Data da NF</label>
              <input type="date" value={invoiceData.date || ''} onChange={(e) => setInvoiceData({ ...invoiceData, date: e.target.value })} className="pos-input font-bold tabular-nums" />
            </div>
            <CustomSelect label="Vincular Pedido" value={invoiceData.purchaseOrderId} options={PO_OPTIONS} onChange={handleSelectPurchaseOrder} />
          </div>
        </div>

        <div className="surface-solid rounded-3xl flex flex-col shadow-sm overflow-hidden border border-solid-border shrink-0">
          <div className="p-6 border-b border-solid-border bg-solid-panel pointer-events-none">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <PackageCheck size={16} className="text-success" /> Conferência de Recebimento
            </h3>
            <p className="text-xs text-ink-muted mt-1">
              Ao vincular um pedido, exibimos apenas o <strong>saldo pendente real</strong> de cada linha. Recebimentos parciais mantêm o pedido aberto até completar.
            </p>
          </div>

          <div className="p-5 flex flex-col gap-3 bg-solid/50 relative">
            {reconciliationItems.length === 0 ? (
              <div className="py-2 flex justify-center w-full relative z-10">
                <button type="button" onClick={addExtraItem} className="h-12 w-full max-w-sm border-2 border-dashed border-solid-border-strong rounded-2xl flex items-center justify-center gap-2 text-[13px] font-bold text-ink-muted hover:text-ink hover:border-solid-border hover:bg-solid-panel transition-all cursor-pointer bg-solid-card shadow-sm">
                  <Plus size={16} strokeWidth={2.5} /> Adicionar Produto à NF
                </button>
              </div>
            ) : (
              reconciliationItems.map((item, index) => {
                if (item.status === 'extra') {
                  return (
                    <div key={item.id} style={{ zIndex: 100 - index }} className="list-card p-4 flex flex-col gap-4 border-accent shadow-sm animate-in fade-in slide-in-from-top-4 relative">
                      <div className="flex items-center justify-between border-b border-solid-border pb-3">
                        <div className="flex items-center gap-2 text-accent pointer-events-none">
                          <Plus size={16} strokeWidth={3} />
                          <strong className="text-sm font-bold">Produto Avulso</strong>
                        </div>
                        <button type="button" onClick={() => removeExtraItem(item.id)} className="w-8 h-8 rounded-full bg-danger-soft text-danger flex items-center justify-center hover:bg-danger hover:text-white transition-colors cursor-pointer">
                          <X size={14} strokeWidth={3} />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-4">
                        <div className="flex flex-col gap-1 z-50">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Buscar Produto</label>
                          <ItemAutocomplete
                            value={item.name}
                            onChange={(val) => {
                              handleItemChange(item.id, 'name', val);
                              handleItemChange(item.id, 'inventoryItemId', '');
                            }}
                            onSelect={(opt) => handleSelectExtraItem(item.id, opt)}
                            stockItems={stockItems}
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Quantidade ({item.unit})</label>
                          <input type="number" step="any" min="0" value={item.receivedQty} onChange={(e) => handleItemChange(item.id, 'receivedQty', e.target.value)} className="pos-input h-10 text-sm tabular-nums text-center" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Custo Total (R$)</label>
                          <input type="text" inputMode="decimal" value={item.cost} onChange={(e) => handleItemChange(item.id, 'cost', e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))} placeholder="0.00" className="pos-input h-10 text-sm tabular-nums text-right" />
                        </div>
                      </div>
                    </div>
                  );
                }

                const isExcessLine = item.status !== 'missing' && Number(item.receivedQty || 0) > Number(item.expectedQty || 0) + 0.0001;

                return (
                  <div key={item.id} style={{ zIndex: 100 - index }} className={`list-card p-4 flex flex-col gap-3 transition-colors relative ${item.status === 'delivered' ? 'border-success bg-success-soft/20' : item.status === 'missing' ? 'border-danger bg-danger-soft/20' : item.status === 'different' ? 'border-warning bg-warning-soft/20' : 'border-solid-border-strong'}`}>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex flex-col pointer-events-none">
                        <strong className="text-sm font-bold text-ink">{item.name}</strong>
                        <span className="text-[11px] font-semibold text-ink-muted mt-0.5">
                          Pendente: <strong>{item.expectedQty} {item.unit}</strong>
                          {item.alreadyReceivedQty > 0 ? ` (já recebido: ${item.alreadyReceivedQty} de ${item.orderedQty})` : ` (pedido: ${item.orderedQty})`}
                          {item.unitCost > 0 ? ` · Contratado: ${formatCurrency(item.unitCost)}/${item.unit}` : ''}
                        </span>
                      </div>
                      <div className="flex bg-solid border border-solid-border p-1 rounded-[14px] shrink-0 relative z-10">
                        <button type="button" onClick={() => handleStatusChange(item.id, 'delivered')} className={`flex items-center gap-1.5 px-3 h-8 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${item.status === 'delivered' ? 'bg-success text-white shadow-md' : 'text-ink-muted hover:bg-solid-panel'}`}><CheckCircle2 size={14} /> Completo</button>
                        <button type="button" onClick={() => handleStatusChange(item.id, 'different')} className={`flex items-center gap-1.5 px-3 h-8 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${item.status === 'different' ? 'bg-warning text-white shadow-md' : 'text-ink-muted hover:bg-solid-panel'}`}><AlertTriangle size={14} /> Parcial / Dif.</button>
                        <button type="button" onClick={() => handleStatusChange(item.id, 'missing')} className={`flex items-center gap-1.5 px-3 h-8 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${item.status === 'missing' ? 'bg-danger text-white shadow-md' : 'text-ink-muted hover:bg-solid-panel'}`}><X size={14} strokeWidth={3} /> Não Veio</button>
                      </div>
                    </div>

                    {item.status && item.status !== 'missing' && (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-1 pt-3 border-t border-solid-border animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Aceito ({item.unit})</label>
                          <input type="number" step="any" min="0" value={item.receivedQty} onChange={(e) => handleItemChange(item.id, 'receivedQty', e.target.value)} disabled={item.status === 'delivered'} className={`pos-input h-10 text-sm tabular-nums text-center font-bold relative z-10 ${item.status === 'delivered' ? 'opacity-60 cursor-not-allowed bg-transparent' : 'bg-solid-card'} ${isExcessLine ? 'border-danger! text-danger!' : ''}`} />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Custo Total NF (R$)</label>
                          <input type="text" inputMode="decimal" value={item.cost} onChange={(e) => handleItemChange(item.id, 'cost', e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))} placeholder="0.00" className="pos-input h-10 text-sm tabular-nums text-right font-bold bg-solid-card relative z-10" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Lote (Opcional)</label>
                          <input type="text" value={item.lotCode || ''} onChange={(e) => handleItemChange(item.id, 'lotCode', e.target.value)} placeholder="Lote" className="pos-input h-10 text-xs font-semibold bg-solid-card relative z-10" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Validade (Opcional)</label>
                          <input type="date" value={item.expiresOn || ''} onChange={(e) => handleItemChange(item.id, 'expiresOn', e.target.value)} className="pos-input h-10 text-xs font-semibold bg-solid-card relative z-10" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {hasExcess && canApproveExcess && (
              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-warning-soft/50 border border-warning/40 text-xs font-bold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(invoiceData.allowExcess)}
                  onChange={(e) => setInvoiceData({ ...invoiceData, allowExcess: e.target.checked })}
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
                <span>Aprovar explicitamente recebimento acima da quantidade pendente do pedido (alçada Gerência/DEV).</span>
              </label>
            )}

            {reconciliationItems.length > 0 && (
              <button type="button" onClick={addExtraItem} className="mt-2 h-12 w-full border-2 border-dashed border-solid-border-strong rounded-2xl flex items-center justify-center gap-2 text-[13px] font-bold text-ink-muted hover:text-ink hover:border-solid-border hover:bg-solid-panel transition-all cursor-pointer relative z-0 bg-solid-card shadow-sm">
                <Plus size={16} strokeWidth={2.5} /> Adicionar Produto Avulso à NF
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold">
            {error}
          </div>
        )}
      </div>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button type="button" onClick={handleConfirm} disabled={isPending || reconciliationItems.length === 0 || !invoiceData.nfNumber?.trim()} className="btn-primary flex-1 shadow-lg h-12! text-[15px] disabled:opacity-50 cursor-pointer">
          {isPending ? <Loader2 size={18} className="animate-spin" /> : 'Confirmar Recebimento e Injetar no Estoque'}
        </button>
      </div>
    </div>
  );
}
