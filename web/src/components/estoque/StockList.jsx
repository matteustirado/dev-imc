import { useState, useMemo } from 'react';
import {
  Loader2,
  Edit2,
  AlertTriangle,
  Barcode,
  ClipboardCheck,
  Search,
  ClipboardList,
  CheckCircle2,
  RotateCcw,
  X,
  Plus,
  Link2
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';
import {
  PENDING_REASONS,
  PENDING_REASON_LABELS,
  CATALOG_STATUS_LABELS,
  INITIAL_LIST_FILTERS
} from './useStock';
import { StockItemLinksModal } from './StockItemLinksModal';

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
  if (safeDiff === 0) return 'OK (0)';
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

export function StockList({
  items = [],
  isLoading,
  filters,
  onFiltersChange,
  canDeactivate = false,
  onEdit,
  onDelete,
  onReactivate,
  onSaveCount,
  isSavingCount,
  onAddPending,
  onUpdatePending,
  isUpdatingPending = false
}) {
  const listDrag = useDragToScroll('y');
  const modalDrag = useDragToScroll('y');

  const [localFilters, setLocalFilters] = useState(INITIAL_LIST_FILTERS);
  const activeFilters = filters || localFilters;
  const updateFilters = (patch) => {
    const next = { ...activeFilters, ...patch };
    if (onFiltersChange) onFiltersChange(next);
    else setLocalFilters(next);
  };

  const [linksModalItem, setLinksModalItem] = useState(null);
  const [isCounting, setIsCounting] = useState(false);
  const [counts, setCounts] = useState({});

  const [pendingModalItemId, setPendingModalItemId] = useState(null);
  const [editingNotes, setEditingNotes] = useState({});
  const [newPendingForm, setNewPendingForm] = useState({ reason: 'NO_QUOTE', note: '', origin: '' });

  const pendingModalItem = useMemo(
    () => items.find((i) => i.id === pendingModalItemId) || null,
    [items, pendingModalItemId]
  );

  const stats = useMemo(() => {
    const withPendingCount = items.filter((i) => i.isActive && i.hasPending).length;
    const draftCount = items.filter((i) => i.isActive && i.isDraft).length;
    return { withPendingCount, draftCount };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = String(activeFilters.searchQuery || '').trim().toLowerCase();
    return items.filter((item) => {
      if (activeFilters.pendingFilter === 'WITH_PENDING' && !item.hasPending) return false;
      if (activeFilters.pendingFilter === 'DRAFT' && !item.isDraft) return false;
      if (
        activeFilters.reasonFilter !== 'ALL' &&
        !(item.activePendingReasons || []).includes(activeFilters.reasonFilter)
      ) {
        return false;
      }
      if (q) {
        const packText = (item.packs || []).map((p) => `${p.packName} ${p.barcode}`).join(' ');
        const hay = `${item.sku || ''} ${item.name || ''} ${item.brand || ''} ${item.variant || ''} ${item.barcode || ''} ${item.supplier || ''} ${item.category || ''} ${packText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeFilters]);

  const handleStartCount = () => {
    const initialCounts = {};
    items
      .filter((i) => i.isActive)
      .forEach((i) => {
        const packs = i.unitsPerPack > 1 ? Math.floor(i.currentStock / i.unitsPerPack) : 0;
        const units = i.unitsPerPack > 1 ? roundQty(i.currentStock - (packs * i.unitsPerPack)) : roundQty(i.currentStock);
        initialCounts[i.id] = { packs, units };
      });
    setCounts(initialCounts);
    setIsCounting(true);
  };

  const handleCountChange = (id, field, value) => {
    const num = value === '' ? 0 : Math.max(0, Number(value));
    setCounts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: num }
    }));
  };

  const confirmCount = () => {
    onSaveCount(counts);
    setIsCounting(false);
  };

  const openPendingModal = (item) => {
    const draftNotes = {};
    (item.pendings || []).forEach((p) => {
      draftNotes[p.id] = { note: p.note || '', origin: p.origin || '' };
    });
    setEditingNotes(draftNotes);
    setNewPendingForm({ reason: 'NO_QUOTE', note: '', origin: '' });
    setPendingModalItemId(item.id);
  };

  const handleSaveQuickPendingNote = (pending) => {
    if (!pendingModalItem || !onUpdatePending) return;
    const edited = editingNotes[pending.id] || { note: pending.note || '', origin: pending.origin || '' };
    onUpdatePending({
      itemId: pendingModalItem.id,
      pendingId: pending.id,
      payload: {
        note: edited.note,
        origin: edited.origin,
        isResolved: pending.isResolved
      }
    });
  };

  const handleToggleQuickPendingResolved = (pending) => {
    if (!pendingModalItem || !onUpdatePending) return;
    const edited = editingNotes[pending.id] || { note: pending.note || '', origin: pending.origin || '' };
    onUpdatePending({
      itemId: pendingModalItem.id,
      pendingId: pending.id,
      payload: {
        note: edited.note,
        origin: edited.origin,
        isResolved: !pending.isResolved
      }
    });
  };

  const handleAddQuickPending = (e) => {
    e.preventDefault();
    if (!pendingModalItem || !onAddPending) return;
    onAddPending(
      {
        itemId: pendingModalItem.id,
        payload: newPendingForm
      },
      {
        onSuccess: () => setNewPendingForm({ reason: 'NO_QUOTE', note: '', origin: '' })
      }
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-2 mb-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-60">
          <div className="relative flex-1 min-w-44 max-w-xs">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={activeFilters.searchQuery}
              onChange={(e) => updateFilters({ searchQuery: e.target.value })}
              placeholder="Buscar nome, marca, variante, EAN..."
              className="pos-input h-9 pl-9 text-xs font-semibold w-full"
            />
          </div>

          <button
            type="button"
            onClick={() => updateFilters({ pendingFilter: 'ALL', reasonFilter: 'ALL' })}
            className={`h-9 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
              activeFilters.pendingFilter === 'ALL' && activeFilters.reasonFilter === 'ALL'
                ? 'bg-accent text-white border-accent'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            Todos ({items.length})
          </button>

          <button
            type="button"
            onClick={() =>
              updateFilters({
                pendingFilter: activeFilters.pendingFilter === 'WITH_PENDING' ? 'ALL' : 'WITH_PENDING'
              })
            }
            className={`h-9 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
              activeFilters.pendingFilter === 'WITH_PENDING'
                ? 'bg-warning text-white border-warning'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            <ClipboardList size={13} /> Com pendência ({stats.withPendingCount})
          </button>

          {stats.draftCount > 0 && (
            <button
              type="button"
              onClick={() =>
                updateFilters({
                  pendingFilter: activeFilters.pendingFilter === 'DRAFT' ? 'ALL' : 'DRAFT'
                })
              }
              className={`h-9 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                activeFilters.pendingFilter === 'DRAFT'
                  ? 'bg-danger text-white border-danger'
                  : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
              }`}
            >
              Rascunhos ({stats.draftCount})
            </button>
          )}

          <select
            value={activeFilters.reasonFilter}
            onChange={(e) => {
              const val = e.target.value;
              updateFilters({
                reasonFilter: val,
                ...(val !== 'ALL' ? { pendingFilter: 'WITH_PENDING' } : {})
              });
            }}
            className="pos-input h-9 text-xs font-bold w-48"
          >
            <option value="ALL">Motivo da pendência...</option>
            {PENDING_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-solid-card border border-solid-border-strong text-xs font-bold text-ink-muted cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(activeFilters.includeInactive)}
              onChange={(e) => updateFilters({ includeInactive: e.target.checked })}
              className="accent-sky-500 cursor-pointer"
            />
            <span>Inativos</span>
          </label>
        </div>

        {!isCounting ? (
          <button
            type="button"
            onClick={handleStartCount}
            disabled={isLoading || !items.length}
            className="btn-secondary h-9! text-[12.5px]! font-bold bg-solid-card border border-accent/30 text-accent hover:bg-accent hover:text-white cursor-pointer transition-colors shadow-sm shrink-0"
          >
            <ClipboardCheck size={15} strokeWidth={2.5} /> Lançar Contagem
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => setIsCounting(false)} className="btn-secondary h-9! px-4! text-xs! bg-transparent hover:bg-solid-border border-none cursor-pointer">
              Cancelar
            </button>
            <button type="button" onClick={confirmCount} disabled={isSavingCount} className="btn-primary h-9! px-4! text-xs! rounded-xl! shadow-md cursor-pointer">
              {isSavingCount ? <Loader2 size={15} className="animate-spin" /> : 'Confirmar Estoque Físico'}
            </button>
          </div>
        )}
      </div>

      <div className={`grid gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0 ${isCounting ? 'grid-cols-[2.5fr_1fr_2fr_1.5fr]' : 'grid-cols-[2.8fr_0.9fr_1.3fr_0.9fr_1.1fr]'}`}>
        <span>Insumo / Embalagens / Pendências</span>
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

      <div
        {...listDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing"
      >
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum produto encontrado neste filtro.
            </div>
          ) : filteredItems.map((item) => {
            const isLowStock = item.isActive && !item.isDraft && item.minStock > 0 && item.currentStock <= item.minStock;
            const itemCounts = counts[item.id] || { packs: 0, units: 0 };
            const totalCounted = roundQty((itemCounts.packs * item.unitsPerPack) + itemCounts.units);
            const diff = roundQty(totalCounted - item.currentStock);
            const activeReasons = item.activePendingReasons || [];
            const catalogLabel = CATALOG_STATUS_LABELS[item.catalogStatus] || item.catalogStatus;

            return (
              <div
                key={item.id}
                className={`list-card shrink-0 grid gap-4 items-center px-5 py-3 group transition-colors ${!item.isActive ? 'opacity-65' : ''} ${isCounting && diff !== 0 ? (diff > 0 ? 'bg-success-soft/20 border-success/30' : 'bg-danger-soft/20 border-danger/30') : ''} ${isCounting ? 'grid-cols-[2.5fr_1fr_2fr_1.5fr]' : 'grid-cols-[2.8fr_0.9fr_1.3fr_0.9fr_1.1fr]'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-center shrink-0 shadow-sm overflow-hidden pointer-events-none">
                    {item.imageBase64 ? (
                      <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-ink-muted font-bold text-xs opacity-50">{item.name.substring(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0 gap-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {item.sku && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-solid-panel border border-solid-border text-ink-muted">
                          {item.sku}
                        </span>
                      )}
                      <strong className="text-sm font-semibold text-ink truncate">{item.name}</strong>
                      {item.brand && (
                        <span className="text-[10px] font-semibold text-ink-muted">· {item.brand}</span>
                      )}
                      {item.variant && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-accent-soft/50 text-accent">
                          {item.variant}
                        </span>
                      )}
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                        !item.isActive
                          ? 'bg-danger-soft text-danger border-danger/30'
                          : item.catalogStatus === 'ACTIVE'
                            ? 'bg-success-soft/40 text-success border-success/25'
                            : 'bg-solid-panel text-ink-muted border-solid-border'
                      }`}>
                        {!item.isActive ? 'Inativo' : catalogLabel}
                      </span>
                      {item.isDraft && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-danger-soft text-danger border border-danger/30">
                          Rascunho
                        </span>
                      )}
                    </div>

                    {activeReasons.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {activeReasons.map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            onClick={() => openPendingModal(item)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-warning-soft text-warning border border-warning/30 hover:bg-warning hover:text-white transition-colors cursor-pointer"
                            title="Clique para ver detalhes e resolver pendências"
                          >
                            {PENDING_REASON_LABELS[reason] || reason}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-[10.5px] text-ink-muted flex-wrap">
                      {item.barcode && (
                        <span className="font-mono font-bold flex items-center gap-1"><Barcode size={11} /> {item.barcode}</span>
                      )}
                      {item.packs.length > 0 ? (
                        <span className="font-semibold text-accent truncate">
                          {item.packs.map((p) => `${p.packName}${p.packContent ? ` (${p.packContent}${item.baseUnit})` : ' (a confirmar)'}`).join(' · ')}
                        </span>
                      ) : item.packContent ? (
                        <span className="font-semibold text-accent">
                          Emb.: {item.packName} ({item.packContent} {item.baseUnit})
                        </span>
                      ) : (
                        <span className="font-semibold text-danger">Embalagem não confirmada</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-0.5 min-w-0 pointer-events-none">
                  <span className="text-[12px] font-bold text-ink-muted truncate bg-solid-panel border border-solid-border w-fit px-2 py-0.5 rounded-md">
                    {item.category || 'Geral'}
                  </span>
                </div>

                {isCounting ? (
                  !item.isActive || item.isDraft ? (
                    <>
                      <div className="text-center text-xs font-bold text-danger">
                        {!item.isActive ? 'Inativo' : 'Rascunho — confirme embalagem antes de contar'}
                      </div>
                      <div className="text-right pr-2 text-xs font-bold text-ink-muted">—</div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-center gap-3">
                        {item.unitsPerPack > 1 && (
                          <div className="flex flex-col gap-1 items-center">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={itemCounts.packs === 0 ? '' : itemCounts.packs}
                              onChange={(e) => handleCountChange(item.id, 'packs', e.target.value)}
                              placeholder="0"
                              className="pos-input h-9 w-16 text-center text-[13px] font-bold shadow-sm"
                            />
                            <span className="text-[9px] font-bold uppercase text-ink-muted">{pluralizePack(item.packName, 2)}</span>
                          </div>
                        )}
                        <div className="flex flex-col gap-1 items-center">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={itemCounts.units === 0 ? '' : itemCounts.units}
                            onChange={(e) => handleCountChange(item.id, 'units', e.target.value)}
                            placeholder="0"
                            className="pos-input h-9 w-20 text-center text-[13px] font-bold shadow-sm"
                          />
                          <span className="text-[9px] font-bold uppercase text-ink-muted">{item.unit}</span>
                        </div>
                      </div>

                      <div className="flex justify-end pr-2 pointer-events-none">
                        <span className={`text-[13px] font-black tabular-nums tracking-tight px-2 py-1 rounded-lg border ${diff > 0 ? 'bg-success-soft text-success border-success/30' : diff < 0 ? 'bg-danger-soft text-danger border-danger/30' : 'bg-solid-panel text-ink-muted border-solid-border'}`}>
                          {formatDiffDisplay(diff, item.unitsPerPack, item.packName, item.unit)}
                        </span>
                      </div>
                    </>
                  )
                ) : (
                  <>
                    <div className="flex flex-col items-end gap-0.5 pointer-events-none">
                      <div className="flex items-center gap-1.5">
                        {isLowStock && <span className="text-warning"><AlertTriangle size={14} strokeWidth={2.5} /></span>}
                        <span className={`text-[13px] font-black tabular-nums tracking-tight ${isLowStock ? 'text-warning' : 'text-ink'}`}>
                          {formatStockDisplay(item.currentStock, item.unitsPerPack, item.packName, item.unit)}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-ink-muted tabular-nums uppercase">
                        Mín: {formatStockDisplay(item.minStock, item.unitsPerPack, item.packName, item.unit)}
                      </span>
                    </div>

                    <div className="flex flex-col items-end pointer-events-none">
                      <span className="text-[13px] font-bold text-ink tabular-nums">{formatCurrency(item.avgCost)}</span>
                      <span className="text-[10px] font-semibold text-ink-muted uppercase">por {item.unit}</span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openPendingModal(item)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer border shadow-sm ${
                          item.hasPending
                            ? 'bg-warning-soft text-warning border-warning/35 hover:bg-warning hover:text-white'
                            : 'bg-solid text-ink-muted border-solid-border hover:bg-accent hover:text-white opacity-70 group-hover:opacity-100'
                        }`}
                        title="Gerenciar pendências e histórico"
                      >
                        <ClipboardList size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm opacity-70 group-hover:opacity-100"
                        title="Abrir e editar insumo"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLinksModalItem(item)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm opacity-70 group-hover:opacity-100"
                        title="Consultar vínculos e inativar/reativar"
                      >
                        <Link2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {pendingModalItem && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingModalItemId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-2xl max-h-[85vh] flex flex-col gap-4 shadow-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 border-b border-solid-border pb-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black text-ink truncate">
                    {pendingModalItem.sku ? `[${pendingModalItem.sku}] ` : ''}{pendingModalItem.name}
                  </h3>
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-solid-panel border border-solid-border text-ink-muted">
                    {CATALOG_STATUS_LABELS[pendingModalItem.catalogStatus] || pendingModalItem.catalogStatus}
                  </span>
                  {pendingModalItem.isDraft && (
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-danger-soft text-danger border border-danger/30">
                      Rascunho
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Edite observações, marque pendências como resolvidas sem apagar histórico ou abra o cadastro completo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingModalItemId(null)}
                className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={15} />
              </button>
            </div>

            <div {...modalDrag.dragProps} className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 cursor-grab active:cursor-grabbing">
              <div className="flex flex-col gap-4">
                {(pendingModalItem.derivedPendingReasons || []).length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-1.5">
                    <span className="text-[10.5px] font-bold uppercase text-ink-muted">
                      Pendências detectadas automaticamente
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {pendingModalItem.derivedPendingReasons.map((r) => (
                        <span key={r} className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-warning-soft text-warning border border-warning/30">
                          {PENDING_REASON_LABELS[r] || r}
                        </span>
                      ))}
                    </div>
                    <span className="text-[11px] text-ink-muted">
                      Ofertas e validade são resolvidas em <strong>Cotações</strong>; embalagens sem fator são corrigidas no cadastro do insumo.
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Pendências registradas em aberto ({(pendingModalItem.pendings || []).filter((p) => !p.isResolved).length})
                  </span>

                  {(pendingModalItem.pendings || []).filter((p) => !p.isResolved).length === 0 ? (
                    <div className="p-4 rounded-2xl border border-dashed border-solid-border text-xs text-ink-muted text-center">
                      Nenhuma pendência manual em aberto.
                    </div>
                  ) : (
                    (pendingModalItem.pendings || [])
                      .filter((p) => !p.isResolved)
                      .map((p) => {
                        const draft = editingNotes[p.id] || { note: p.note || '', origin: p.origin || '' };
                        return (
                          <div key={p.id} className="p-3.5 rounded-2xl bg-warning-soft/15 border border-warning/35 flex flex-col gap-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-xs font-bold text-ink">
                                {PENDING_REASON_LABELS[p.reason] || p.reason}
                              </strong>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isUpdatingPending}
                                  onClick={() => handleSaveQuickPendingNote(p)}
                                  className="h-7 px-2.5 rounded-lg bg-solid-card hover:bg-accent hover:text-white border border-solid-border text-[10.5px] font-bold cursor-pointer transition-colors"
                                >
                                  Salvar nota
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdatingPending}
                                  onClick={() => handleToggleQuickPendingResolved(p)}
                                  className="h-7 px-2.5 rounded-lg bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <CheckCircle2 size={12} /> Resolvida
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr] gap-2">
                              <input
                                type="text"
                                value={draft.note}
                                onChange={(e) =>
                                  setEditingNotes((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, note: e.target.value }
                                  }))
                                }
                                placeholder="Observação curta..."
                                className="pos-input h-9 text-xs font-medium bg-solid-card"
                              />
                              <input
                                type="text"
                                value={draft.origin}
                                onChange={(e) =>
                                  setEditingNotes((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, origin: e.target.value }
                                  }))
                                }
                                placeholder="Origem (ex: V06, aba 01 Cadastro)"
                                className="pos-input h-9 text-xs font-semibold bg-solid-card"
                              />
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>

                {onAddPending && (
                  <form onSubmit={handleAddQuickPending} className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Adicionar motivo de pendência
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={newPendingForm.reason}
                        onChange={(e) => setNewPendingForm({ ...newPendingForm, reason: e.target.value })}
                        className="pos-input h-9 text-xs font-bold"
                      >
                        {PENDING_REASONS.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={newPendingForm.note}
                        onChange={(e) => setNewPendingForm({ ...newPendingForm, note: e.target.value })}
                        placeholder="Observação curta..."
                        className="pos-input h-9 text-xs font-medium"
                      />
                      <input
                        type="text"
                        value={newPendingForm.origin}
                        onChange={(e) => setNewPendingForm({ ...newPendingForm, origin: e.target.value })}
                        placeholder="Origem da dúvida..."
                        className="pos-input h-9 text-xs font-semibold"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isUpdatingPending}
                        className="btn-secondary h-8! px-3! rounded-xl! text-[11px]! font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} /> Registrar Pendência
                      </button>
                    </div>
                  </form>
                )}

                {(pendingModalItem.pendings || []).filter((p) => p.isResolved).length > 0 && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-solid-border">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Histórico resolvido ({(pendingModalItem.pendings || []).filter((p) => p.isResolved).length})
                    </span>
                    {(pendingModalItem.pendings || [])
                      .filter((p) => p.isResolved)
                      .map((rp) => (
                        <div key={rp.id} className="px-3.5 py-2.5 rounded-xl bg-solid-panel border border-solid-border flex items-center justify-between gap-3 text-xs opacity-80">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <CheckCircle2 size={13} className="text-success shrink-0" />
                              <strong className="text-ink">{PENDING_REASON_LABELS[rp.reason] || rp.reason}</strong>
                              {rp.origin && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-solid border border-solid-border text-ink-muted">
                                  {rp.origin}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-ink-muted block mt-0.5">
                              {rp.note ? `${rp.note} · ` : ''}
                              {rp.resolvedAt ? `Resolvida em ${new Date(rp.resolvedAt).toLocaleDateString('pt-BR')}` : ''}
                              {rp.resolvedByName ? ` por ${rp.resolvedByName}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isUpdatingPending}
                            onClick={() => handleToggleQuickPendingResolved(rp)}
                            className="h-7 px-2.5 rounded-lg bg-solid hover:bg-warning-soft text-ink-muted hover:text-warning border border-solid-border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <RotateCcw size={11} /> Reabrir
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-solid-border shrink-0">
              <button
                type="button"
                onClick={() => {
                  const target = pendingModalItem;
                  setPendingModalItemId(null);
                  onEdit(target);
                }}
                className="btn-secondary h-10! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Edit2 size={13} /> Abrir Cadastro Completo
              </button>
              <button
                type="button"
                onClick={() => setPendingModalItemId(null)}
                className="btn-primary h-10! px-5! rounded-xl! text-xs! font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      <StockItemLinksModal
        item={linksModalItem}
        canDeactivate={canDeactivate}
        onClose={() => setLinksModalItem(null)}
        onDeactivate={(id) => {
          onDelete?.(id);
          setLinksModalItem(null);
        }}
        onReactivate={(id) => {
          onReactivate?.(id);
          setLinksModalItem(null);
        }}
      />
    </div>
  );
}
