import { useState, useMemo } from 'react';
import {
  CalendarClock,
  Plus,
  Printer,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  Clock,
  Loader2,
  X,
  Search
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { STORAGE_CONDITIONS } from '../estoque/useStock';
import { useRecipesAndValidity } from './useRecipesAndValidity';
import { ValidityLabelModal } from './ValidityLabelModal';
import { formatLabelDateOnly, formatLabelDateTime } from '../common/validityLabelPrinter';

const URGENCY_META = {
  EXPIRED: { label: 'Vencido', cls: 'bg-danger-soft text-danger border-danger/40' },
  EXPIRING_TODAY: { label: 'Vence Hoje', cls: 'bg-warning-soft text-warning border-warning/40' },
  EXPIRING_48H: { label: 'Próx. 48h', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/35' },
  OK: { label: 'No Prazo', cls: 'bg-success-soft text-success border-success/30' },
  CONSUMED: { label: 'Consumido', cls: 'bg-white/5 text-ink-muted border-solid-border' },
  DISCARDED: { label: 'Descartado', cls: 'bg-danger-soft/50 text-danger border-danger/25' }
};

export function ValidityControlTab({ stockItems = [] }) {
  const listDrag = useDragToScroll('y');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [labelModalLot, setLabelModalLot] = useState(null);
  const [discardModalLot, setDiscardModalLot] = useState(null);
  const [discardReason, setDiscardReason] = useState('Validade expirada');
  const [discardDeductStock, setDiscardDeductStock] = useState(true);

  const [openForm, setOpenForm] = useState({
    inventoryItemId: '',
    quantity: '',
    shelfLifeDays: '',
    storageCondition: STORAGE_CONDITIONS[0],
    notes: ''
  });

  const { state, actions, mutations } = useRecipesAndValidity({ lotStatus: statusFilter });
  const { lotsSummary, lots, loadingLots, actionError } = state;

  const activeItems = useMemo(
    () => (stockItems || []).filter((i) => i.isActive !== false),
    [stockItems]
  );

  const selectedOpenItem = useMemo(
    () => activeItems.find((i) => i.id === openForm.inventoryItemId) || null,
    [activeItems, openForm.inventoryItemId]
  );

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lots.filter((l) => {
      if (urgencyFilter !== 'ALL' && l.urgency !== urgencyFilter) return false;
      if (q && !l.itemName.toLowerCase().includes(q) && !l.lotCode.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [lots, urgencyFilter, search]);

  const handleSelectItemToOpen = (itemId) => {
    const ref = activeItems.find((i) => i.id === itemId);
    setOpenForm({
      inventoryItemId: itemId,
      quantity: ref ? String(ref.unitsPerPack || 1) : '1',
      shelfLifeDays: ref?.openedShelfLifeDays ? String(ref.openedShelfLifeDays) : '3',
      storageCondition: ref?.storageCondition || STORAGE_CONDITIONS[0],
      notes: ''
    });
  };

  const handleOpenNewModal = () => {
    actions.setActionError('');
    setOpenForm({
      inventoryItemId: '',
      quantity: '',
      shelfLifeDays: '3',
      storageCondition: STORAGE_CONDITIONS[0],
      notes: ''
    });
    setShowOpenModal(true);
  };

  const handleSubmitOpenLot = (e) => {
    e.preventDefault();
    if (!openForm.inventoryItemId) return;
    mutations.openLotMutation.mutate(
      {
        inventoryItemId: openForm.inventoryItemId,
        quantity: openForm.quantity,
        shelfLifeDays: openForm.shelfLifeDays,
        storageCondition: openForm.storageCondition,
        saveDefaultsOnItem: true,
        notes: openForm.notes
      },
      {
        onSuccess: (res) => {
          setShowOpenModal(false);
          if (res?.lot) {
            setLabelModalLot(res.lot);
          }
        }
      }
    );
  };

  const handleConfirmDiscard = () => {
    if (!discardModalLot) return;
    mutations.discardLotMutation.mutate(
      {
        lotId: discardModalLot.id,
        payload: {
          reason: discardReason.trim() || 'Validade expirada',
          deductStock: discardDeductStock
        }
      },
      {
        onSuccess: () => {
          setDiscardModalLot(null);
          setDiscardReason('Validade expirada');
        }
      }
    );
  };

  const previewExpiresDate = useMemo(() => {
    const days = parseInt(openForm.shelfLifeDays, 10);
    if (!Number.isInteger(days) || days < 1) return null;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }, [openForm.shelfLifeDays]);

  return (
    <div className="procurement-validity flex-1 flex flex-col min-h-0 gap-4">
      <div className="procurement-validity-stats grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
        <button
          type="button"
          onClick={() => { setStatusFilter('ACTIVE'); setUrgencyFilter('EXPIRED'); }}
          className={`surface-solid rounded-2xl p-3.5 border text-left cursor-pointer transition-all ${
            urgencyFilter === 'EXPIRED' ? 'border-danger ring-1 ring-danger/40' : 'border-solid-border hover:border-danger/50'
          }`}
        >
          <span className="text-[11px] font-bold uppercase text-danger flex items-center gap-1.5">
            <AlertTriangle size={13} /> Vencidos
          </span>
          <strong className="text-2xl font-black text-danger tabular-nums block mt-1">
            {lotsSummary.expiredCount || 0}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('ACTIVE'); setUrgencyFilter('EXPIRING_TODAY'); }}
          className={`surface-solid rounded-2xl p-3.5 border text-left cursor-pointer transition-all ${
            urgencyFilter === 'EXPIRING_TODAY' ? 'border-warning ring-1 ring-warning/40' : 'border-solid-border hover:border-warning/50'
          }`}
        >
          <span className="text-[11px] font-bold uppercase text-warning flex items-center gap-1.5">
            <Clock size={13} /> Vence 24h
          </span>
          <strong className="text-2xl font-black text-warning tabular-nums block mt-1">
            {lotsSummary.expiringTodayCount || 0}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('ACTIVE'); setUrgencyFilter('EXPIRING_48H'); }}
          className={`surface-solid rounded-2xl p-3.5 border text-left cursor-pointer transition-all ${
            urgencyFilter === 'EXPIRING_48H' ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-solid-border hover:border-amber-400/50'
          }`}
        >
          <span className="text-[11px] font-bold uppercase text-amber-400 flex items-center gap-1.5">
            <CalendarClock size={13} /> Vence 48h
          </span>
          <strong className="text-2xl font-black text-amber-400 tabular-nums block mt-1">
            {lotsSummary.expiring48hCount || 0}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('ACTIVE'); setUrgencyFilter('ALL'); }}
          className={`surface-solid rounded-2xl p-3.5 border text-left cursor-pointer transition-all ${
            urgencyFilter === 'ALL' && statusFilter === 'ACTIVE' ? 'border-accent ring-1 ring-accent/40' : 'border-solid-border hover:border-accent/50'
          }`}
        >
          <span className="text-[11px] font-bold uppercase text-success flex items-center gap-1.5">
            <CheckCircle2 size={13} /> Ativos
          </span>
          <strong className="text-2xl font-black text-ink tabular-nums block mt-1">
            {lotsSummary.activeCount || 0}
          </strong>
        </button>
      </div>

      <div className="procurement-validity-tools flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1 min-w-60">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por produto ou código do lote..."
              className="pos-input h-10 pl-10 text-xs font-semibold w-full"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setUrgencyFilter('ALL');
            }}
            className="pos-input h-10 w-36 text-xs font-bold procurement-validity-history"
          >
            <option value="ACTIVE">Somente Ativos</option>
            <option value="ALL">Todos (Histórico)</option>
            <option value="DISCARDED">Descartados</option>
            <option value="CONSUMED">Consumidos</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleOpenNewModal}
          className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus size={15} /> Abrir Produto & Imprimir Etiqueta
        </button>
      </div>

      {actionError && (
        <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {actionError}
        </div>
      )}

      <div
        {...listDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
      >
        <div className="flex flex-col gap-2">
          {loadingLots ? (
            <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : filteredLots.length === 0 ? (
            <div className="py-12 text-center surface-solid rounded-3xl border border-dashed border-solid-border-strong text-sm text-ink-muted">
              Nenhum lote/etiqueta encontrado neste filtro.
            </div>
          ) : filteredLots.map((lot) => {
            const meta = URGENCY_META[lot.urgency] || URGENCY_META.OK;
            const isActive = lot.status === 'ACTIVE';

            return (
              <div
                key={lot.id}
                className={`procurement-validity-row list-card shrink-0 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 ${
                  lot.urgency === 'EXPIRED' ? 'border-danger/50 bg-danger-soft/15' : ''
                }`}
              >
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-sm font-bold text-ink truncate">
                      {lot.sku ? `[${lot.sku}] ` : ''}{lot.itemName}
                    </strong>
                    <span className="px-2 py-0.5 rounded bg-solid-panel border border-solid-border text-[10px] font-mono font-bold text-ink-muted">
                      {lot.lotCode}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-accent-soft text-accent text-[10px] font-bold uppercase">
                      {lot.origin === 'PRODUCED' ? 'Produzido' : 'Aberto'}
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-muted mt-0.5">
                    {lot.origin === 'PRODUCED' ? 'Fab.' : 'Abert.'}: <strong>{formatLabelDateTime(lot.manufacturedAt)}</strong>
                    {' · '}
                    Validade ({lot.shelfLifeDays}d): <strong className={lot.urgency === 'EXPIRED' ? 'text-danger' : 'text-ink'}>{formatLabelDateOnly(lot.expiresAt)}</strong>
                    {' · '}
                    {lot.storageCondition}
                    {' · '}
                    {lot.initialQty} {lot.unitLabel}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <span className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold uppercase tracking-wider ${meta.cls}`}>
                    {meta.label}
                  </span>

                  <button
                    type="button"
                    onClick={() => setLabelModalLot(lot)}
                    className="h-8 px-3 rounded-lg bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-ink text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Visualizar e imprimir etiqueta 8x5cm"
                  >
                    <Printer size={13} /> Etiqueta
                  </button>

                  {isActive && (
                    <>
                      <button
                        type="button"
                        onClick={() => mutations.consumeLotMutation.mutate(lot.id)}
                        className="h-8 px-2.5 rounded-lg bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Marcar recipiente como totalmente utilizado"
                      >
                        <CheckCircle2 size={13} /> Zerou
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscardModalLot(lot)}
                        className="h-8 px-2.5 rounded-lg bg-danger-soft hover:bg-danger text-danger hover:text-white border border-danger/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Descartar lote vencido/impróprio"
                      >
                        <Trash2 size={13} /> Descartar
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showOpenModal && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowOpenModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitOpenLot}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-lg flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-solid-border pb-3">
              <div>
                <h3 className="text-base font-bold text-ink">Abrir / Manipular Produto</h3>
                <p className="text-xs text-ink-muted">
                  Data de abertura = agora · Validade calculada pelos dias configurados.
                </p>
              </div>
              <button type="button" onClick={() => setShowOpenModal(false)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-ink-muted">Produto / Insumo *</label>
              <select
                required
                value={openForm.inventoryItemId}
                onChange={(e) => handleSelectItemToOpen(e.target.value)}
                className="pos-input font-semibold"
              >
                <option value="">Selecione o item...</option>
                {activeItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.sku ? `[${i.sku}] ` : ''}{i.name}
                    {i.openedShelfLifeDays ? ` (${i.openedShelfLifeDays}d)` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">
                  Validade após aberto (dias) *
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  max="1825"
                  value={openForm.shelfLifeDays}
                  onChange={(e) => setOpenForm({ ...openForm, shelfLifeDays: e.target.value })}
                  className="pos-input font-black tabular-nums text-center"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">
                  Quantidade ({selectedOpenItem?.unit || 'UN'})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={openForm.quantity}
                  onChange={(e) => setOpenForm({ ...openForm, quantity: e.target.value })}
                  className="pos-input font-bold tabular-nums text-center"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-ink-muted">Conservação / Armazenamento</label>
              <select
                value={openForm.storageCondition}
                onChange={(e) => setOpenForm({ ...openForm, storageCondition: e.target.value })}
                className="pos-input font-semibold"
              >
                {STORAGE_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {previewExpiresDate && (
              <div className="px-4 py-3 rounded-2xl bg-accent-soft/40 border border-accent/25 flex items-center justify-between text-xs font-bold">
                <span className="text-ink-muted">Validade impressa na etiqueta:</span>
                <span className="text-accent tabular-nums">{formatLabelDateOnly(previewExpiresDate.toISOString())}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button type="button" onClick={() => setShowOpenModal(false)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={mutations.openLotMutation.isPending} className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                {mutations.openLotMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
                <span>Registrar & Abrir Etiqueta</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {discardModalLot && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDiscardModalLot(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-sm flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-danger">Descartar Lote</h3>
              <p className="text-xs text-ink-muted mt-1">
                <strong>{discardModalLot.itemName}</strong> ({discardModalLot.lotCode}) · {discardModalLot.remainingQty} {discardModalLot.unitLabel}
              </p>
            </div>
            <input
              type="text"
              value={discardReason}
              onChange={(e) => setDiscardReason(e.target.value)}
              placeholder="Motivo do descarte..."
              className="pos-input text-xs font-semibold"
            />
            <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={discardDeductStock}
                onChange={(e) => setDiscardDeductStock(e.target.checked)}
                className="accent-rose-500"
              />
              <span>Baixar saldo restante como perda (LOSS) no estoque</span>
            </label>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setDiscardModalLot(null)} className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="button" onClick={handleConfirmDiscard} className="flex-1 h-10 rounded-xl bg-danger text-white text-xs font-bold cursor-pointer">
                Confirmar Descarte
              </button>
            </div>
          </div>
        </div>
      )}

      <ValidityLabelModal
        lot={labelModalLot}
        onClose={() => setLabelModalLot(null)}
        onPrinted={(lotId) => mutations.markPrintedMutation.mutate(lotId)}
      />
    </div>
  );
}
