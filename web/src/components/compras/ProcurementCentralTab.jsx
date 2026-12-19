import {
  AlertTriangle,
  PackageCheck,
  ShoppingCart,
  Clock,
  CheckCircle2,
  Wallet,
  ShieldAlert,
  ArrowUpRight,
  Loader2,
  Boxes
} from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function ProcurementCentralTab({
  overview,
  isLoading,
  onCreatePurchaseFromShortages,
  onReceiveOrder,
  onGoToOrders,
  onGoToInventory
}) {
  if (isLoading && !overview) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16">
        <Loader2 size={28} className="animate-spin text-accent" />
        <span className="text-xs font-semibold text-ink-muted">Carregando central de compras...</span>
      </div>
    );
  }

  const summary = overview?.summary || {};
  const queues = overview?.queues || {};
  const belowMinItems = queues.belowMinItems || [];
  const openOrders = queues.openOrders || [];
  const reviewItems = queues.reviewItems || [];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-5 pb-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
        <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted uppercase tracking-wider">
            <span>Estoque Valorizado</span>
            <Boxes size={15} className="text-accent" />
          </div>
          <strong className="text-2xl font-black text-ink tabular-nums">
            {formatCurrency(summary.stockValue || 0)}
          </strong>
          <span className="text-[11px] font-semibold text-ink-muted">
            {summary.activeItemsCount || 0} itens ativos · {summary.uncoveredCount || 0} sem cobertura
          </span>
        </div>

        <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted uppercase tracking-wider">
            <span>Comprometido</span>
            <ShoppingCart size={15} className="text-warning" />
          </div>
          <strong className="text-2xl font-black text-ink tabular-nums">
            {formatCurrency(summary.committedTotal || 0)}
          </strong>
          <span className="text-[11px] font-semibold text-ink-muted">
            {summary.openOrdersCount || 0} pedidos abertos · {summary.partialOrdersCount || 0} parciais
          </span>
        </div>

        <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted uppercase tracking-wider">
            <span>Recebido (NFs)</span>
            <PackageCheck size={15} className="text-success" />
          </div>
          <strong className="text-2xl font-black text-success tabular-nums">
            {formatCurrency(summary.receivedTotal || 0)}
          </strong>
          <span className="text-[11px] font-semibold text-ink-muted">
            Entradas confirmadas no estoque físico
          </span>
        </div>

        <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted uppercase tracking-wider">
            <span>Pago (Conciliado)</span>
            <Wallet size={15} className="text-sky-400" />
          </div>
          <strong className="text-2xl font-black text-ink tabular-nums">
            {formatCurrency(summary.paidTotal || 0)}
          </strong>
          <span className="text-[11px] font-semibold text-ink-muted">
            {summary.unpaidOrdersCount || 0} pedidos com saldo a pagar
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 flex-1 min-h-0">
        <div className="surface-solid rounded-3xl border border-solid-border flex flex-col overflow-hidden min-h-72">
          <div className="px-6 py-4 border-b border-solid-border bg-solid-panel flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle size={16} className="text-warning shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-ink truncate">Itens Abaixo do Mínimo</h3>
                <p className="text-[11px] text-ink-muted truncate">
                  Desconta uma única vez o saldo físico e as linhas já em aberto.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={belowMinItems.filter((i) => !i.coveredByOpenOrder).length === 0}
              onClick={() => onCreatePurchaseFromShortages(belowMinItems.filter((i) => !i.coveredByOpenOrder))}
              className="btn-primary h-9! px-3.5! rounded-xl! text-xs! font-bold shrink-0 disabled:opacity-40 cursor-pointer"
            >
              Gerar Pedido
            </button>
          </div>

          <div className="p-4 flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2">
            {belowMinItems.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border rounded-2xl">
                Todos os itens ativos estão dentro do estoque mínimo.
              </div>
            ) : belowMinItems.map((item) => (
              <div
                key={item.id}
                className="list-card px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex flex-col min-w-0">
                  <strong className="text-sm font-bold text-ink truncate">
                    {item.sku ? `[${item.sku}] ` : ''}{item.name}
                  </strong>
                  <span className="text-[11px] text-ink-muted truncate">
                    Saldo: {item.currentStock} {item.unit} · Mín: {item.minStock}
                    {item.inTransitQty > 0 ? ` · Em aberto: +${item.inTransitQty}` : ''}
                  </span>
                </div>
                {item.coveredByOpenOrder ? (
                  <span className="px-2.5 py-1 rounded-lg bg-success-soft text-success border border-success/30 text-[10px] font-bold uppercase shrink-0 flex items-center gap-1">
                    <CheckCircle2 size={11} /> Coberto
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-warning-soft text-warning border border-warning/30 text-[11px] font-black tabular-nums shrink-0">
                    Pedir {item.netGap} {item.unit}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="surface-solid rounded-3xl border border-solid-border flex flex-col overflow-hidden min-h-72">
          <div className="px-6 py-4 border-b border-solid-border bg-solid-panel flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock size={16} className="text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-ink truncate">Pedidos Abertos & Parciais</h3>
                <p className="text-[11px] text-ink-muted truncate">
                  {summary.overdueOrdersCount || 0} atrasados · {summary.pendingApprovalCount || 0} aguardando aprovação
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToOrders}
              className="btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold shrink-0 cursor-pointer flex items-center gap-1"
            >
              Ver Todos <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="p-4 flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2">
            {openOrders.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border rounded-2xl">
                Nenhum pedido pendente de recebimento.
              </div>
            ) : openOrders.map((order) => (
              <div
                key={order.id}
                className="list-card px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm font-bold text-ink tabular-nums">{order.shortCode}</strong>
                    <span className="text-xs font-semibold text-ink-muted truncate">{order.supplier}</span>
                    {order.isOverdue && (
                      <span className="px-2 py-0.5 rounded-md bg-danger-soft text-danger text-[10px] font-bold uppercase">
                        Atrasado
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-ink-muted mt-0.5">
                    {order.pendingItemsCount} linha(s) pendente(s) · Contratado: {formatCurrency(order.total)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onReceiveOrder(order)}
                  className="h-9 px-3 rounded-xl bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <PackageCheck size={14} /> Receber
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {reviewItems.length > 0 && (
        <div className="surface-solid rounded-3xl border border-warning/35 p-5 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-warning-soft text-warning flex items-center justify-center shrink-0">
              <ShieldAlert size={18} />
            </div>
            <div className="min-w-0">
              <strong className="text-sm font-bold text-ink block">
                {reviewItems.length} item(ns) em fila de revisão cadastral
              </strong>
              <span className="text-xs text-ink-muted">
                Itens marcados como Revisar, Futuro ou Alternativa não geram pedido automático até validação.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToInventory}
            className="btn-secondary h-9! px-4! rounded-xl! text-xs! font-bold cursor-pointer"
          >
            Revisar no Estoque
          </button>
        </div>
      )}
    </div>
  );
}
