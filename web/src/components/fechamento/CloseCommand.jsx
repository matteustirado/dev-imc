import { Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function CloseCommand({ closeLogic }) {
  const { state, actions, drags, mutations } = closeLogic;

  return (
    <div className="surface-solid rounded-3xl p-5 md:p-6 flex flex-col h-auto lg:h-full min-h-0 shrink-0 lg:overflow-hidden shadow-xl">
      <div className="flex items-start justify-between mb-4 md:mb-5 shrink-0">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Resumo do Turno</h2>
          <p className="text-xs opacity-60">Soma das declarações e retiradas</p>
        </div>
        {state.shift?.shortCode && (
          <span className="text-xs font-bold text-warning bg-warning-soft px-3 py-1 rounded-full tabular">
            #{state.shift.shortCode}
          </span>
        )}
      </div>

      <div {...drags.commandScrollDrag.scrollProps} className="flex-1 min-h-0 lg:overflow-y-auto no-scrollbar select-none cursor-grab active:cursor-grabbing flex flex-col gap-4 py-4 border-t border-b border-current/10 text-sm pr-0.5">

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider opacity-60 mb-1">Entradas (Físico)</span>
          <div className="flex justify-between items-center opacity-80 shrink-0">
            <span>Gaveta (Dinheiro)</span>
            <span className="tabular font-semibold">{formatCurrency(state.totalCashDrawer)}</span>
          </div>
          <div className="flex justify-between items-center opacity-80 shrink-0">
            <span>Máquina (Débito)</span>
            <span className="tabular font-semibold">{formatCurrency(state.totalDebit)}</span>
          </div>
          <div className="flex justify-between items-center opacity-80 shrink-0">
            <span>Máquina (Crédito)</span>
            <span className="tabular font-semibold">{formatCurrency(state.totalCredit)}</span>
          </div>
          <div className="flex justify-between items-center opacity-80 shrink-0">
            <span>PIX Direto</span>
            <span className="tabular font-semibold">{formatCurrency(state.totalPix)}</span>
          </div>
        </div>

        <div className="w-full h-px bg-current/10 my-1 shrink-0" />

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider opacity-60 mb-1">Retiradas (Dinheiro)</span>
          <div className="flex justify-between items-center text-warning shrink-0">
            <span>Sangrias ({state.sangrias.length})</span>
            <span className="tabular font-semibold">{formatCurrency(state.totalSangrias)}</span>
          </div>
          <div className="flex justify-between items-center text-warning shrink-0">
            <span>NFs Avulsas ({state.nfs.length})</span>
            <span className="tabular font-semibold">{formatCurrency(state.totalNfs)}</span>
          </div>
        </div>

        <div className="w-full h-px bg-current/10 my-1 shrink-0" />

        <div className="flex flex-col gap-2">
          <div className="flex justify-between items-center shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">Espécie Total Movimentado</span>
            <span className="tabular font-bold opacity-80">{formatCurrency(state.totalCashReported)}</span>
          </div>
          {state.shift?.initialBalance > 0 && (
            <div className="flex justify-between items-center shrink-0 text-xs opacity-60">
              <span>Fundo de Troco Inicial</span>
              <span className="tabular font-semibold">{formatCurrency(state.shift.initialBalance)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 pt-4 flex flex-col gap-3">
        {state.apiError && (
          <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 p-3 rounded-xl flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{state.apiError}</span>
          </div>
        )}

        <div className="pb-2 flex flex-col gap-1">
          <span className="text-sm font-bold">Fechamento Geral Reportado</span>
          <span className="text-3xl font-black text-warning tabular leading-none tracking-tight">{formatCurrency(state.grandTotalReported)}</span>
        </div>

        <button
          type="button"
          onClick={actions.handleClose}
          disabled={!state.shift || mutations.closeMutation.isPending}
          className="btn-primary w-full h-14! text-base! bg-[#D97706]! hover:bg-[#B45309]! disabled:opacity-50! cursor-pointer"
        >
          {mutations.closeMutation.isPending ? <Loader2 size={20} className="animate-spin" /> : <ArrowRight size={20} />}
          {mutations.closeMutation.isPending ? 'Encerrando...' : 'Encerrar Turno'}
        </button>
      </div>
    </div>
  );
}