import { useRef, useState, useEffect } from 'react';
import { Loader2, FileText, CheckCircle2, Clock, ShoppingCart, ChevronRight, Plus, X, ListOrdered, Truck } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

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
    drag.current.isDown = true; drag.current.dragged = false;
    drag.current.startY = e.clientY; drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerUp = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const filtered = stockItems.filter((item) => item.name.toLowerCase().includes(value.toLowerCase()));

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
              <span className="font-bold">{opt.name}</span>
              <span className="text-[10px] opacity-70">
                Falta: {Math.max(0, opt.minStock - opt.currentStock).toLocaleString('pt-BR')} {opt.unit} | Em Estoque: {opt.currentStock.toLocaleString('pt-BR')} {opt.unit}
                {opt.unitsPerPack > 1 ? ` (1 ${opt.packName} = ${opt.unitsPerPack} ${opt.unit})` : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StockPurchaseList({ purchases, stockItems, isLoading, onGenerateSmartList }) {
  const shortagesCount = stockItems?.filter((i) => i.currentStock < i.minStock).length || 0;

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className={`surface-solid rounded-2xl p-4 mb-4 flex items-center justify-between shadow-sm transition-colors border ${shortagesCount > 0 ? 'border-accent/40 bg-accent-soft/10' : 'border-solid-border'}`}>
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${shortagesCount > 0 ? 'bg-accent-soft text-accent' : 'bg-solid-panel text-ink-muted'}`}>
            <ShoppingCart size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Gerador Automático de Pedidos</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              {shortagesCount > 0 ? <>O sistema identificou <strong>{shortagesCount} produtos</strong> precisando de reposição urgente.</> : 'Seu estoque está abastecido. Nenhum produto abaixo do mínimo.'}
            </p>
          </div>
        </div>
        <button onClick={onGenerateSmartList} disabled={shortagesCount === 0} className="btn-primary shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
          Gerar Lista Inteligente <ChevronRight size={16} />
        </button>
      </div>

      <div className="grid grid-cols-[1fr_2fr_1.5fr_1.5fr_1fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>Pedido</span>
        <span>Fornecedor</span>
        <span>Data e Qtd Itens</span>
        <span className="text-right">Valor Estimado</span>
        <span className="text-right pr-2">Status</span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : purchases?.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum pedido de compras registrado.
            </div>
          ) : purchases?.map((order) => {
            const isDelivered = order.status === 'DELIVERED' || order.rawStatus === 'RECEIVED';
            const isPartial = order.rawStatus === 'PARTIALLY_RECEIVED';
            return (
              <div key={order.id} className="list-card grid grid-cols-[1fr_2fr_1.5fr_1.5fr_1fr] gap-4 items-center px-5 py-4 group">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-center shrink-0 shadow-sm text-ink"><FileText size={16} /></div>
                  <strong className="block text-sm font-bold text-ink truncate tabular-nums">{order.shortCode || order.id}</strong>
                </div>
                <span className="text-sm font-semibold text-ink truncate">{order.supplier || 'Múltiplos Fornecedores'}</span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-medium text-ink tabular-nums">{new Date(order.date).toLocaleDateString('pt-BR')}</span>
                  <span className="text-[11px] font-semibold text-ink-muted">{order.itemsCount} itens solicitados</span>
                </div>
                <div className="flex justify-end"><span className="text-[14px] font-bold text-ink tabular-nums">{formatCurrency(order.total)}</span></div>
                <div className="flex items-center justify-end gap-2">
                  <div className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider border ${isDelivered ? 'bg-success-soft text-success border-success/30' : isPartial ? 'bg-accent-soft text-accent border-accent/30' : 'bg-warning-soft text-warning border-warning/30'}`}>
                    {isDelivered ? <CheckCircle2 size={12} strokeWidth={3} /> : <Clock size={12} strokeWidth={3} />}
                    {isDelivered ? 'Entregue' : isPartial ? 'Parcial' : 'Pendente'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function StockPurchaseForm({ purchaseData, setPurchaseData, onSave, isPending, error, stockItems }) {
  const formScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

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
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    formScrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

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
      items: [...prev.items, { id: `new-${Date.now()}`, inventoryItemId: '', name: '', orderQty: '', unit: 'UN', supplier: '', packName: '', unitsPerPack: 1 }]
    }));
  };

  const removeItem = (id) => {
    setPurchaseData((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id)
    }));
  };

  const groupedItems = purchaseData.items.reduce((acc, item) => {
    const sup = item.supplier || 'Sem Fornecedor Vinculado / Avulsos';
    if (!acc[sup]) acc[sup] = [];
    acc[sup].push(item);
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <div
        ref={formScrollRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerMove={handlePointerMove}
        className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-6 cursor-grab active:cursor-grabbing"
      >
        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-4 shadow-sm mt-2 shrink-0">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <FileText size={16} className="text-accent" /> Detalhes Gerais do Pedido
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Observações / Fornecedor Global</label>
              <input type="text" value={purchaseData.supplier} onChange={(e) => setPurchaseData({ ...purchaseData, supplier: e.target.value })} placeholder="Ex: Ambev Distribuidora" className="pos-input font-semibold" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Previsão de Entrega Global</label>
              <input type="date" value={purchaseData.expectedDate} onChange={(e) => setPurchaseData({ ...purchaseData, expectedDate: e.target.value })} className="pos-input font-bold tabular-nums" />
            </div>
          </div>
        </div>

        <div className="surface-solid rounded-3xl flex flex-col shadow-sm overflow-hidden border border-solid-border shrink-0">
          <div className="p-6 border-b border-solid-border bg-solid-panel pointer-events-none flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <ListOrdered size={16} className="text-accent" /> Produtos Solicitados
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">Seus itens estão agrupados automaticamente por fornecedor.</p>
            </div>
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
                    return (
                      <div key={item.id} style={{ zIndex: 100 - realIndex }} className="list-card p-4 flex flex-col md:flex-row md:items-center gap-4 border-solid-border-strong shadow-sm animate-in fade-in slide-in-from-top-4 relative">
                        <div className="flex-1 flex flex-col gap-1 z-50">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Buscar Produto</label>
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
                        <div className="w-full md:w-36 flex flex-col gap-1 shrink-0">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Qtd Necessária</label>
                          <div className="flex items-center gap-2">
                            <input type="number" step="any" min="0" value={item.orderQty} onChange={(e) => handleItemChange(item.id, 'orderQty', e.target.value)} className="pos-input h-10 text-sm tabular-nums text-center px-2" placeholder="0" />
                            <span className="text-[11px] font-bold text-ink-muted w-12 truncate">{item.unit}</span>
                          </div>
                        </div>
                        <button type="button" onClick={() => removeItem(item.id)} className="w-10 h-10 shrink-0 mt-4 md:mt-5 rounded-xl bg-danger-soft text-danger flex items-center justify-center hover:bg-danger hover:text-white transition-colors cursor-pointer self-end relative z-10">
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
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold">
            {error}
          </div>
        )}
      </div>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button type="button" onClick={onSave} disabled={isPending || purchaseData.items.length === 0} className="btn-primary flex-1 shadow-lg h-12! text-[15px]">
          {isPending ? <Loader2 size={18} className="animate-spin" /> : 'Salvar Pedido de Compras'}
        </button>
      </div>
    </div>
  );
}