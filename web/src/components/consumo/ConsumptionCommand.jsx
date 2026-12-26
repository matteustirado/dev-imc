import { ShoppingCart, Loader2, AlertTriangle, CheckCircle2, Gift } from 'lucide-react';
import { OperationAction } from '../common/OperationLayout';
import { formatCurrency } from '../checkin/useCheckIn';

export function ConsumptionCommand({ consumo, dock }) {
  const { state, actions, drags, mutations } = consumo;

  const totalCount =
    state.processedAdditionals.reduce((sum, i) => sum + i.qty, 0) +
    state.processedConsumption.reduce((sum, i) => sum + i.qty + (i.bonusQty || 0), 0);

  return (
    <div className="operation-command consumption-command">
      <div className="flex items-start justify-between mb-2 shrink-0">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Novos Pedidos</h2>
          <p className="text-xs font-semibold opacity-60 mt-0.5">
            {state.customerTab
              ? `Comanda ${state.customerTab.comandaCode}${state.customerTab.clientUsername ? ` · @${state.customerTab.clientUsername}` : ''}`
              : 'Identifique uma comanda'}
          </p>
        </div>
        <span className="text-xs font-semibold text-accent bg-accent-soft px-3 py-1 rounded-full tabular shrink-0">
          {totalCount} {totalCount === 1 ? 'item' : 'itens'}
        </span>
      </div>

      {state.customerTab?.replacementAt && (
        <p className="py-2 text-xs font-semibold text-success" role="status">TAG NFC · Pulseira substituída</p>
      )}

      {state.customerTab?.freeAllowances?.length > 0 && (
        <div className="mb-2 px-3 py-2 rounded-xl bg-success-soft/35 border border-success/30 text-[11px] font-bold text-success flex items-center gap-1.5 shrink-0">
          <Gift size={13} className="shrink-0" />
          <span className="truncate">
            Cortesias: {state.customerTab.freeAllowances.map((a) => `${a.remainingQuota}x ${a.productName}`).join(', ')}
          </span>
        </div>
      )}

      <div {...drags.comandaScrollDrag.scrollProps} className="flex-1 min-h-0 overflow-y-auto no-scrollbar select-none cursor-grab active:cursor-grabbing flex flex-col gap-2 py-4 border-t border-b border-current/10 text-sm mt-1">

        {!state.hasItems && (
          <div className="flex-1 flex flex-col items-center justify-center opacity-40">
            <ShoppingCart size={32} className="mb-2" />
            <span className="text-xs font-semibold">Carrinho Vazio</span>
          </div>
        )}

        {state.processedConsumption.map((item) => (
          <div key={item.id} className="flex flex-col gap-1 shrink-0">
            <div className="flex justify-between items-start gap-3 p-2 -mx-2 rounded-lg">
              <div className="min-w-0 flex-1">
                <span className={`block truncate font-bold ${item.isFree ? 'text-success' : 'text-sky-500'}`}>
                  {item.label}
                </span>
                <span className="text-[11px] opacity-60">
                  Qtd: {item.qty}{item.freeUnits > 0 ? ` (${item.freeUnits} cortesia)` : ''}
                </span>
              </div>
              <span className={`tabular font-bold min-w-16 text-right pt-1 ${item.isFree ? 'text-success' : 'text-sky-500'}`}>
                {formatCurrency(item.subtotal)}
              </span>
            </div>

            {item.bonusQty > 0 && (
              <div className="flex justify-between items-center text-xs text-warning font-bold px-2.5 py-1 rounded-lg bg-warning-soft/30">
                <span className="truncate">+{item.bonusQty}x {item.label} ({item.bonusLabel})</span>
                <span className="tabular shrink-0">{formatCurrency(0)}</span>
              </div>
            )}
          </div>
        ))}

        {state.processedAdditionals.map((item) => (
          <div key={item.id} className="flex justify-between items-start gap-3 shrink-0 p-2 -mx-2 rounded-lg">
            <div className="min-w-0 flex-1">
              <span className={`block font-bold ${item.isFree ? 'text-success' : 'text-sky-500'}`}>
                {item.label}
              </span>
              <span className="text-[11px] opacity-60">
                Qtd: {item.qty}{item.freeUnits > 0 ? ` (${item.freeUnits} cortesia)` : ''}
              </span>
            </div>
            <span className={`tabular font-bold min-w-16 text-right pt-1 ${item.isFree ? 'text-success' : 'text-sky-500'}`}>
              {formatCurrency(item.subtotal)}
            </span>
          </div>
        ))}
      </div>

      <div data-tutorial-zone="consumo-confirm" className="shrink-0 pt-3 flex flex-col gap-3">
        <button
          type="button"
          aria-pressed={state.markDelivered}
          onClick={() => actions.setMarkDelivered(!state.markDelivered)}
          className="h-10 px-3.5 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-between cursor-pointer hover:border-ink/30 transition-colors"
        >
          <span className="text-xs font-bold text-ink">Entregue em mãos (pular fila)</span>
          <div className={`w-9 h-5 rounded-full flex items-center p-0.5 transition-colors border-2 ${state.markDelivered ? 'bg-success border-success' : 'bg-transparent border-ink'}`}>
            <div className={`w-3 h-3 rounded-full transition-transform ${state.markDelivered ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
          </div>
        </button>

        {state.successMessage && (
          <div className="text-xs font-bold text-success bg-success-soft/40 border border-success/30 p-3 rounded-xl flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{state.successMessage}</span>
          </div>
        )}

        {(state.orderError || state.limitExceeded) && (
          <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 p-3 rounded-xl flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{state.orderError || 'Limite de consumo excedido nesta comanda.'}</span>
          </div>
        )}

        <div className="pb-1 flex items-end justify-between">
          <span className="text-sm font-bold">Total Lançamento</span>
          <span className="text-2xl font-black text-accent tabular leading-none tracking-tight">{formatCurrency(state.grandTotal)}</span>
        </div>

        <OperationAction dock={dock}>
        <button
          type="button"
          onClick={actions.handleLaunch}
          disabled={!state.canLaunch}
          className="btn-primary w-full h-14! text-base! font-black disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
        >
          {mutations.launchMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : null}
          {mutations.launchMutation.isPending
            ? 'Lançando...'
            : !state.customerTab
              ? 'Busque uma Comanda'
              : state.customerTab.clientAccountBlocked
                ? 'Cliente Bloqueado'
                : state.customerTab.consumptionBlocked
                  ? 'Consumo Bloqueado'
                  : 'Lançar na Conta'}
        </button>
        </OperationAction>
      </div>
    </div>
  );
}
