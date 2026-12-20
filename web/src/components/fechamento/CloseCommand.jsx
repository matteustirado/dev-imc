import { Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function CloseCommand({ closeLogic }) {
  const { state } = closeLogic;

  return (
    <div className="min-w-0 rounded-2xl border border-solid-border bg-solid-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Resumo do Turno</h2>
          <p className="text-sm text-work-muted">Soma das declarações e retiradas</p>
        </div>
        {state.shift?.shortCode && (
          <span className="text-xs font-bold text-ink bg-solid-panel px-3 py-1 rounded-full tabular">
            #{state.shift.shortCode}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4 pt-4 border-t border-solid-border text-sm">

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-work-muted mb-1">Entradas (Físico)</span>
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span>Gaveta (Dinheiro)</span>
            <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalCashDrawer)}</span>
          </div>
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span>Máquina (Débito)</span>
            <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalDebit)}</span>
          </div>
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span>Máquina (Crédito)</span>
            <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalCredit)}</span>
          </div>
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span>PIX Direto</span>
            <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalPix)}</span>
          </div>
        </div>

        <div className="w-full h-px bg-current/10 my-1 shrink-0" />

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-work-muted mb-1">Retiradas (Dinheiro)</span>
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span>Sangrias ({state.sangrias.length})</span>
            <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalSangrias)}</span>
          </div>
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span>NFs Avulsas ({state.nfs.length})</span>
            <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalNfs)}</span>
          </div>
        </div>

        <div className="w-full h-px bg-current/10 my-1 shrink-0" />

        <div className="flex flex-col gap-2">
          <div className="flex justify-between items-baseline gap-3 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-work-muted">Espécie Total Movimentado</span>
            <span className="tabular font-bold text-right wrap-anywhere min-w-0">{formatCurrency(state.totalCashReported)}</span>
          </div>
          {state.shift?.initialBalance > 0 && (
            <div className="flex justify-between items-baseline gap-3 shrink-0 text-xs text-work-muted">
              <span>Fundo de Troco Inicial</span>
              <span className="tabular font-semibold text-right wrap-anywhere min-w-0">{formatCurrency(state.shift.initialBalance)}</span>
            </div>
          )}
        </div>
      </div>

      {state.apiError && (
        <div role="alert" className="mt-4 text-sm font-semibold text-ink bg-danger-soft border border-danger/30 p-3 rounded-xl flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 text-danger" />
          <span className="wrap-anywhere min-w-0">{state.apiError}</span>
        </div>
      )}
    </div>
  );
}

export function CloseFooter({ closeLogic, reviewTriggerRef }) {
  const { state, actions, mutations } = closeLogic;

  return (
    <footer className="surface-work border-t border-solid-border px-3 py-2.5 sm:px-6 sm:py-3">
      <div className="flex flex-col min-w-0 gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 sm:flex-col sm:items-start min-w-0">
          <span className="text-xs sm:text-sm font-semibold text-work-muted">Fechamento geral informado</span>
          <span className="text-xl sm:text-2xl font-black text-ink tabular tracking-tight wrap-anywhere">{formatCurrency(state.grandTotalReported)}</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            reviewTriggerRef.current = e.currentTarget;
            actions.handleClose();
          }}
          disabled={!state.shift || mutations.closeMutation.isPending}
          className="btn-primary close-primary w-full sm:w-auto h-12! sm:h-14! text-sm! sm:text-base! shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {mutations.closeMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
          {mutations.closeMutation.isPending ? 'Encerrando...' : 'Encerrar turno'}
        </button>
      </div>
    </footer>
  );
}
