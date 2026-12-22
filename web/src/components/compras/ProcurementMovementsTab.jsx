import { ArrowDownLeft, ArrowUpRight, RotateCcw, SlidersHorizontal, FlaskConical, Loader2 } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';

const KIND_META = {
  RECEIPT: { label: 'Entrada NF', icon: ArrowDownLeft, cls: 'bg-success-soft text-success border-success/30' },
  PRODUCTION_IN: { label: 'Produção (+)', icon: FlaskConical, cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  PRODUCTION_OUT: { label: 'Produção (−)', icon: FlaskConical, cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
  CONSUMPTION: { label: 'Consumo', icon: ArrowUpRight, cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  LOSS: { label: 'Perda / Avaria', icon: ArrowUpRight, cls: 'bg-danger-soft text-danger border-danger/30' },
  ADJUSTMENT: { label: 'Ajuste', icon: SlidersHorizontal, cls: 'bg-warning-soft text-warning border-warning/30' },
  REVERSAL: { label: 'Estorno', icon: RotateCcw, cls: 'bg-danger-soft text-danger border-danger/30' }
};

export function ProcurementMovementsTab({ movements = [], isLoading }) {
  const listDrag = useDragToScroll('y');

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="procurement-list-header grid grid-cols-[1.2fr_2fr_1fr_1.5fr_1.2fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong shrink-0">
        <span>Tipo</span>
        <span>Item</span>
        <span className="text-right">Qtd / Custo</span>
        <span>Motivo / Origem</span>
        <span className="text-right">Data / Responsável</span>
      </div>

      <div
        {...listDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
      >
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          ) : movements.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
              Nenhuma movimentação registrada ainda.
            </div>
          ) : movements.map((mov) => {
            const meta = KIND_META[mov.kind] || KIND_META.ADJUSTMENT;
            const Icon = meta.icon;
            return (
              <div
                key={mov.id}
                className="procurement-movement-row list-card shrink-0 grid grid-cols-[1.2fr_2fr_1fr_1.5fr_1.2fr] gap-4 items-center px-5 py-3"
              >
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-bold uppercase tracking-wider ${meta.cls}`}>
                    <Icon size={12} />
                    {meta.label}
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <strong className="text-sm font-semibold text-ink truncate">
                    {mov.sku ? `[${mov.sku}] ` : ''}{mov.itemName}
                  </strong>
                  {mov.notes && (
                    <span className="text-[11px] text-ink-muted truncate">{mov.notes}</span>
                  )}
                </div>
                <div className="flex flex-col items-end tabular-nums">
                  <strong className="text-sm font-bold text-ink">
                    {mov.quantity} {mov.unit}
                  </strong>
                  {mov.unitCost !== null && (
                    <span className="text-[10.5px] text-ink-muted">{formatCurrency(mov.unitCost)}</span>
                  )}
                </div>
                <span className="text-xs font-semibold text-ink-muted truncate">{mov.reason || '—'}</span>
                <div className="flex flex-col items-end text-right">
                  <span className="text-xs font-semibold text-ink tabular-nums">
                    {new Date(mov.occurredAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                  <span className="text-[10.5px] text-ink-muted truncate">{mov.actorName}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
