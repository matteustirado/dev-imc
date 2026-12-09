import { useState } from 'react';
import { Loader2, Edit2, Trash2, AlertTriangle, Barcode, ClipboardCheck } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

const roundQty = (val) => Math.round((Number(val) + Number.EPSILON) * 10000) / 10000;

const pluralizePack = (packName, count) => {
  if (!packName || count <= 1) return packName;
  if (packName.endsWith('ão')) return `${packName.slice(0, -2)}ões`;
  if (packName.endsWith('s')) return packName;
  return `${packName}s`;
};

const formatStockDisplay = (total, unitsPerPack, packName, unit) => {
  const safeTotal = roundQty(total);
  if (!unitsPerPack || unitsPerPack <= 1) return `${safeTotal.toLocaleString('pt-BR')} ${unit}`;
  const packs = Math.floor(safeTotal / unitsPerPack);
  const remainder = roundQty(safeTotal - (packs * unitsPerPack));
  const pStr = packs > 0 ? `${packs} ${pluralizePack(packName, packs)}` : '';
  const uStr = remainder > 0 ? `${remainder.toLocaleString('pt-BR')} ${unit}` : '';
  if (packs > 0 && remainder > 0) return `${pStr} e ${uStr}`;
  if (packs > 0) return pStr;
  if (remainder > 0) return uStr;
  return `0 ${unit}`;
};

const formatDiffDisplay = (diff, unitsPerPack, packName, unit) => {
  const safeDiff = roundQty(diff);
  if (safeDiff === 0) return `OK (0)`;
  const sign = safeDiff > 0 ? '+' : '-';
  const absDiff = Math.abs(safeDiff);
  if (!unitsPerPack || unitsPerPack <= 1) return `${sign}${absDiff.toLocaleString('pt-BR')} ${unit}`;

  const packs = Math.floor(absDiff / unitsPerPack);
  const remainder = roundQty(absDiff - (packs * unitsPerPack));
  const pStr = packs > 0 ? `${packs} ${pluralizePack(packName, packs)}` : '';
  const uStr = remainder > 0 ? `${remainder.toLocaleString('pt-BR')} ${unit}` : '';

  if (packs > 0 && remainder > 0) return `${sign} ${pStr}, ${uStr}`;
  if (packs > 0) return `${sign} ${pStr}`;
  return `${sign} ${uStr}`;
};

export function StockList({ items, isLoading, onEdit, onDelete, onSaveCount, isSavingCount }) {
  const [itemToDelete, setItemToDelete] = useState(null);
  const [isCounting, setIsCounting] = useState(false);
  const [counts, setCounts] = useState({});

  const handleStartCount = () => {
    const initialCounts = {};
    items?.forEach(i => {
      const packs = i.unitsPerPack > 1 ? Math.floor(i.currentStock / i.unitsPerPack) : 0;
      const units = i.unitsPerPack > 1 ? roundQty(i.currentStock - (packs * i.unitsPerPack)) : roundQty(i.currentStock);
      initialCounts[i.id] = { packs, units };
    });
    setCounts(initialCounts);
    setIsCounting(true);
  };

  const handleCountChange = (id, field, value) => {
    const num = value === '' ? 0 : Math.max(0, Number(value));
    setCounts(prev => ({
      ...prev,
      [id]: { ...prev[id], [field]: num }
    }));
  };

  const confirmCount = () => {
    onSaveCount(counts);
    setIsCounting(false);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="flex items-center justify-between px-5 mb-4 shrink-0">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-bold text-ink pointer-events-none">Produtos Cadastrados</h3>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-solid-panel border border-solid-border-strong text-ink-muted pointer-events-none">
            {items?.length || 0} itens
          </span>
        </div>

        {!isCounting ? (
          <button onClick={handleStartCount} disabled={isLoading || !items?.length} className="btn-secondary h-9! text-[13px]! font-bold bg-solid-card border border-accent/30 text-accent hover:bg-accent hover:text-white cursor-pointer transition-colors shadow-sm">
            <ClipboardCheck size={16} strokeWidth={2.5} /> Lançar Contagem
          </button>
        ) : (
          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-4 duration-300">
            <button onClick={() => setIsCounting(false)} className="btn-secondary h-9! px-4! text-xs! bg-transparent hover:bg-solid-border border-none">
              Cancelar
            </button>
            <button onClick={confirmCount} disabled={isSavingCount} className="btn-primary h-9! px-5! text-[13px]! rounded-xl! shadow-md">
              {isSavingCount ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar Estoque Físico'}
            </button>
          </div>
        )}
      </div>

      <div className={`grid gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0 ${isCounting ? 'grid-cols-[2.5fr_1fr_2fr_1.5fr]' : 'grid-cols-[2.5fr_1fr_1.5fr_1fr_1fr]'}`}>
        <span>Produto</span>
        <span>Categoria</span>
        {isCounting ? (
          <>
            <span className="text-center">Contagem (Recipiente / Medida)</span>
            <span className="text-right pr-2">Diferença</span>
          </>
        ) : (
          <>
            <span className="text-right">Estoque Físico</span>
            <span className="text-right">Custo Médio</span>
            <span className="text-right pr-2">Ações</span>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          ) : items?.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum produto cadastrado no estoque.
            </div>
          ) : items?.map((item) => {
            const isLowStock = item.currentStock <= item.minStock;
            const itemCounts = counts[item.id] || { packs: 0, units: 0 };
            const totalCounted = roundQty((itemCounts.packs * item.unitsPerPack) + itemCounts.units);
            const diff = roundQty(totalCounted - item.currentStock);

            return (
              <div key={item.id} className={`list-card grid gap-4 items-center px-5 py-3 group transition-colors ${isCounting && diff !== 0 ? (diff > 0 ? 'bg-success-soft/20 border-success/30' : 'bg-danger-soft/20 border-danger/30') : ''} ${isCounting ? 'grid-cols-[2.5fr_1fr_2fr_1.5fr]' : 'grid-cols-[2.5fr_1fr_1.5fr_1fr_1fr]'}`}>
                <div className="flex items-center gap-3 min-w-0 pointer-events-none">
                  <div className="w-11 h-11 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                    {item.imageBase64 ? (
                      <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-ink-muted font-bold text-xs opacity-50">{item.name.substring(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <strong className="block text-sm font-semibold text-ink truncate">{item.name}</strong>
                    <div className="flex items-center gap-2 mt-0.5">
                      {item.barcode ? (
                        <span className="text-[10px] font-mono font-bold text-ink-muted truncate flex items-center gap-1"><Barcode size={12} /> {item.barcode}</span>
                      ) : (
                        <span className="text-[11px] font-medium text-ink-muted truncate">S/ Cód. Barras</span>
                      )}
                      {item.unitsPerPack > 1 && (
                        <span className="text-[10px] font-bold text-accent bg-accent-soft/60 px-1.5 py-0.2 rounded">
                          1 {item.packName} = {item.unitsPerPack} {item.unit}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-0.5 min-w-0 pointer-events-none">
                  <span className="text-[12px] font-bold text-ink-muted truncate bg-solid-panel border border-solid-border w-fit px-2 py-0.5 rounded-md">{item.category}</span>
                </div>

                {isCounting ? (
                  <>
                    <div className="flex items-center justify-center gap-3">
                      {item.unitsPerPack > 1 && (
                        <div className="flex flex-col gap-1 items-center">
                          <input type="number" step="1" min="0" value={itemCounts.packs === 0 ? '' : itemCounts.packs} onChange={(e) => handleCountChange(item.id, 'packs', e.target.value)} placeholder="0" className="pos-input h-9 w-16 text-center text-[13px] font-bold shadow-sm" />
                          <span className="text-[9px] font-bold uppercase text-ink-muted">{pluralizePack(item.packName, 2)}</span>
                        </div>
                      )}
                      <div className="flex flex-col gap-1 items-center">
                        <input type="number" step="any" min="0" value={itemCounts.units === 0 ? '' : itemCounts.units} onChange={(e) => handleCountChange(item.id, 'units', e.target.value)} placeholder="0" className="pos-input h-9 w-20 text-center text-[13px] font-bold shadow-sm" />
                        <span className="text-[9px] font-bold uppercase text-ink-muted">{item.unit}</span>
                      </div>
                    </div>

                    <div className="flex justify-end pr-2 pointer-events-none">
                      <span className={`text-[13px] font-black tabular-nums tracking-tight px-2 py-1 rounded-lg border ${diff > 0 ? 'bg-success-soft text-success border-success/30' : diff < 0 ? 'bg-danger-soft text-danger border-danger/30' : 'bg-solid-panel text-ink-muted border-solid-border'}`}>
                        {formatDiffDisplay(diff, item.unitsPerPack, item.packName, item.unit)}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col items-end gap-0.5 pointer-events-none">
                      <div className="flex items-center gap-1.5">
                        {isLowStock && <span className="text-warning"><AlertTriangle size={14} strokeWidth={2.5} /></span>}
                        <span className={`text-[13px] font-black tabular-nums tracking-tight ${isLowStock ? 'text-warning' : 'text-ink'}`}>
                          {formatStockDisplay(item.currentStock, item.unitsPerPack, item.packName, item.unit)}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-ink-muted tabular-nums uppercase">Mínimo: {formatStockDisplay(item.minStock, item.unitsPerPack, item.packName, item.unit)}</span>
                    </div>

                    <div className="flex flex-col items-end pointer-events-none">
                      <span className="text-[13px] font-bold text-ink tabular-nums">{formatCurrency(item.avgCost)}</span>
                      <span className="text-[10px] font-semibold text-ink-muted uppercase">por {item.unit}</span>
                    </div>

                    <div className="flex items-center justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => onEdit(item)} className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => setItemToDelete(item)} className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {itemToDelete && (
        <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setItemToDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1"><Trash2 size={24} strokeWidth={2.5} /></div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Produto?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">Remover <strong>{itemToDelete.name}</strong> apagará o histórico deste produto. Deseja prosseguir?</p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button onClick={() => setItemToDelete(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
              <button onClick={() => { onDelete(itemToDelete.id); setItemToDelete(null); }} className="flex-1 h-11 rounded-xl bg-danger text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}