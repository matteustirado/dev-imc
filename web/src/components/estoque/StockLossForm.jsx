import { useRef, useState, useEffect } from 'react';
import { Loader2, AlertTriangle, ChevronDown, PackageMinus } from 'lucide-react';
import { LOSS_REASONS } from './useStock';

const sanitizeDecimal = (value) => {
  const normalized = String(value).replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
};

function CustomSelect({ label, value, options, onChange, icon }) {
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
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleOptionClick = (val, e) => {
    if (drag.current.dragged) { e.preventDefault(); e.stopPropagation(); return; }
    onChange(val); setIsOpen(false);
  };

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-[10px] font-bold uppercase text-ink-muted flex items-center gap-1.5 pointer-events-none">{icon} {label}</label>
      <button type="button" onClick={() => setIsOpen(!isOpen)} className={`select-trigger w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-danger bg-danger-soft/10' : ''}`}>
        <span className="truncate pr-2">{value || "Selecione..."}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-danger' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div ref={listRef} data-scroll-grab="legacy" onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar z-50">
          {options.map(opt => (
            <button key={opt} type="button" onClick={(e) => handleOptionClick(opt, e)} className={`dropdown-item ${value === opt ? 'active' : ''}`}>{opt}</button>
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
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const filtered = stockItems.filter(item => item.name.toLowerCase().includes(value.toLowerCase()));

  return (
    <div className="flex flex-col gap-1.5 relative w-full" ref={ref}>
      <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Buscar Produto Avariado</label>
      <input type="text" value={value} onChange={(e) => { onChange(e.target.value); setIsOpen(true); }} onFocus={() => setIsOpen(true)} placeholder="Digite o nome..." className="pos-input h-11 text-[13px] font-semibold relative z-10" />
      {isOpen && value.length > 0 && filtered.length > 0 && (
        <div ref={listRef} data-scroll-grab="legacy" onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar z-50">
          {filtered.map(opt => (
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
                Disponível: {opt.currentStock.toLocaleString('pt-BR')} {opt.unit}
                {opt.unitsPerPack > 1 ? ` (1 ${opt.packName} = ${opt.unitsPerPack} ${opt.unit})` : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StockLossForm({ lossData, setLossData, onSave, onCancel, isPending, error, stockItems }) {
  const selectedItem = stockItems?.find(i => i.id === lossData.itemId);

  const handleAddFullPack = () => {
    if (!selectedItem) return;
    const current = parseFloat(lossData.qty) || 0;
    setLossData({ ...lossData, qty: String(current + selectedItem.unitsPerPack) });
  };

  return (
    <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={onCancel}>
      <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-5 shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-200 relative">

        <div className="flex items-center gap-3 border-b border-solid-border pb-4 pointer-events-none">
          <div className="w-10 h-10 rounded-xl bg-danger-soft flex items-center justify-center text-danger shrink-0">
            <PackageMinus size={20} />
          </div>
          <div className="flex flex-col">
            <h3 className="text-sm font-bold text-ink">Registrar Avaria (Baixa)</h3>
            <p className="text-[11px] text-ink-muted">A quantidade será deduzida imediatamente na unidade do item.</p>
          </div>
        </div>

        <div className="flex flex-col gap-4 relative z-50">
          <ItemAutocomplete
            value={lossData.name}
            onChange={(val) => setLossData({ ...lossData, name: val, itemId: '' })}
            onSelect={(opt) => setLossData({ ...lossData, name: opt.name, itemId: opt.id })}
            stockItems={stockItems}
          />
        </div>

        <div className="grid grid-cols-2 gap-4 relative z-40">
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Quantidade ({selectedItem?.unit || 'UN'})</label>
            <input
              type="text"
              inputMode="decimal"
              value={lossData.qty}
              onChange={(e) => setLossData({ ...lossData, qty: sanitizeDecimal(e.target.value) })}
              placeholder="0"
              className="pos-input h-11 font-bold tabular-nums border-danger/30 focus:border-danger text-center text-[15px] bg-solid-card"
            />
            {selectedItem && selectedItem.unitsPerPack > 1 && (
              <button
                type="button"
                onClick={handleAddFullPack}
                className="text-[10px] font-bold text-accent hover:underline text-left cursor-pointer"
              >
                +1 {selectedItem.packName} inteiro ({selectedItem.unitsPerPack} {selectedItem.unit})
              </button>
            )}
          </div>

          <CustomSelect
            label="Motivo da Baixa"
            icon={<AlertTriangle size={14} className="text-danger" />}
            value={lossData.reason}
            options={LOSS_REASONS}
            onChange={(val) => setLossData({ ...lossData, reason: val })}
          />
        </div>

        <div className="flex flex-col gap-1.5 relative z-10">
          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Observações</label>
          <input
            type="text"
            value={lossData.obs}
            onChange={(e) => setLossData({ ...lossData, obs: e.target.value })}
            placeholder="Ex: Garrafa quebrou no balcão 2"
            className="pos-input h-11 text-[13px] font-medium bg-solid-card"
          />
        </div>

        {error && <div className="bg-danger-soft border border-danger/30 text-danger p-3 rounded-xl text-xs font-semibold flex items-center gap-2">⚠️ {error}</div>}

        <div className="flex items-center gap-3 mt-2 border-t border-solid-border pt-4">
          <button type="button" onClick={onCancel} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">
            Cancelar
          </button>
          <button type="button" onClick={onSave} disabled={isPending || !lossData.itemId || !lossData.qty || Number(lossData.qty) <= 0} className="flex-[1.5] h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] flex items-center justify-center gap-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer">
            {isPending ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar e Baixar'}
          </button>
        </div>

      </div>
    </div>
  );
}