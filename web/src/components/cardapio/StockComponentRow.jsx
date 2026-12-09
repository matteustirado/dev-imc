import { useRef, useState, useEffect } from 'react';
import { Trash2 } from 'lucide-react';

const sanitizeDecimal = (value) => {
  const normalized = String(value).replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
};

export function StockComponentRow({ component, onChange, onRemove, stockItems = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState(component.name || '');
  const ref = useRef(null);

  useEffect(() => { setSearch(component.name || ''); }, [component.name]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = stockItems.filter(item => item.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 relative" ref={ref}>
      <div className="flex-1 relative">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            onChange({ ...component, name: e.target.value, inventoryItemId: '' });
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Selecione o item do estoque..."
          className="pos-input h-10! w-full font-semibold"
        />

        {isOpen && filtered.length > 0 && (
          <div className="dropdown-content no-scrollbar z-50">
            {filtered.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSearch(item.name);
                  onChange({
                    ...component,
                    inventoryItemId: item.id,
                    name: item.name,
                    unit: item.unit,
                    packName: item.packName,
                    unitsPerPack: item.unitsPerPack
                  });
                  setIsOpen(false);
                }}
                className="dropdown-item flex flex-col gap-0.5"
              >
                <span className="font-bold">{item.name}</span>
                <span className="text-[10px] opacity-70">
                  Baixa em: {item.unit} · Saldo: {item.currentStock.toLocaleString('pt-BR')} {item.unit}
                  {item.unitsPerPack > 1 ? ` (${item.packName} ${item.unitsPerPack} ${item.unit})` : ''}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="relative w-32">
          <input
            type="text"
            inputMode="decimal"
            value={component.quantity ?? ''}
            onChange={(e) => onChange({ ...component, quantity: sanitizeDecimal(e.target.value) })}
            placeholder="Qtd"
            className="pos-input h-10! w-full pr-14! text-right font-bold tabular-nums"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-accent uppercase pointer-events-none">
            {component.unit || 'UN'}
          </span>
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="w-10 h-10 rounded-xl bg-solid-panel hover:bg-danger hover:text-white border border-solid-border-strong text-ink-muted transition-colors flex items-center justify-center cursor-pointer shrink-0"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}