import { Loader2, AlertTriangle, Check, Printer, LogOut } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function CloseConfirmation({ closeLogic }) {
  const { state, actions, mutations } = closeLogic;

  if (!state.showCloseConfirm && !state.confirmationData) return null;

  if (state.confirmationData) {
    const secondsLeft = Math.max(1, Math.ceil(state.remainingMs / 1000));

    return (
      <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200 p-6">
        <div className="surface-solid border border-solid-border-strong p-8 rounded-4xl flex flex-col gap-4 shadow-2xl w-full max-w-sm text-center animate-in zoom-in-95 duration-200">
          <div className="w-16 h-16 rounded-full bg-success/20 text-success flex items-center justify-center mx-auto mb-2">
            <Check size={32} strokeWidth={3} />
          </div>
          <h2 className="text-2xl font-black text-ink tracking-tight leading-tight">
            Turno Encerrado<br />com Sucesso
          </h2>
          <p className="text-sm font-semibold text-ink-muted mb-1 mt-1">
            Turno #{state.confirmationData.shiftShortCode} conciliado e enviado à impressora.<br />Sua sessão será encerrada automaticamente.
          </p>
          <div className="flex flex-col gap-2.5 mt-2">
            <button
              type="button"
              onClick={actions.finishAndReloadShift}
              disabled={state.isLoggingOut}
              className="btn-primary w-full h-12! rounded-2xl! text-sm! font-bold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {state.isLoggingOut ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Saindo...
                </>
              ) : (
                <>
                  <LogOut size={16} /> Sair Agora ({secondsLeft}s)
                </>
              )}
            </button>
            <button
              type="button"
              onClick={actions.reprintCloseReceipt}
              disabled={state.isLoggingOut}
              className="btn-secondary w-full h-11 rounded-2xl text-xs font-bold cursor-pointer flex items-center justify-center gap-2 border border-solid-border-strong disabled:opacity-50"
            >
              <Printer size={15} /> Reimprimir Fechamento
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' || e.key === 'Esc') {
      if (!mutations.closeMutation.isPending) {
        e.preventDefault();
        e.stopPropagation();
        actions.setShowCloseConfirm(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-60 bg-black/60 backdrop-blur-md flex items-center justify-center animate-in fade-in duration-200 p-6"
      onKeyDown={handleKeyDown}
      tabIndex={-1}
      ref={(el) => el && el.focus()}
    >
      <div className="surface-solid border border-solid-border-strong p-8 rounded-4xl flex flex-col gap-4 shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>

        <div className="flex flex-col gap-2 text-center mb-1">
          <div className="w-16 h-16 rounded-full bg-warning-soft text-warning flex items-center justify-center mx-auto mb-1 border border-warning/20 shadow-inner">
            <AlertTriangle size={28} strokeWidth={2.5} />
          </div>
          <h3 className="text-2xl font-black text-ink tracking-tight leading-tight">
            Encerrar Turno?
          </h3>
          <p className="text-[13px] text-ink-muted font-medium px-4">
            Isso vai fechar o caixa atual, imprimir o fechamento e encerrar sua sessão automaticamente.
          </p>
        </div>

        {state.openCheckInsCount > 0 && (
          <div className="px-4 py-3 rounded-2xl bg-warning-soft border border-warning/40 text-warning text-xs font-bold flex items-center gap-2.5">
            <AlertTriangle size={16} className="shrink-0" />
            <span>
              Atenção: ainda há {state.openCheckInsCount} comanda(s) aberta(s) na casa. Elas seguirão ativas para o próximo turno.
            </span>
          </div>
        )}

        <div className="bg-solid-panel border border-solid-border-strong rounded-2xl p-4 flex flex-col gap-3 my-2">
          <div className="flex justify-between items-center border-b border-solid-border pb-3">
            <span className="text-xs font-bold text-ink-muted uppercase">Total Informado</span>
            <span className="text-xl font-black text-ink">{formatCurrency(state.grandTotalReported)}</span>
          </div>

          <div className="flex flex-col gap-1.5 text-[13px] font-semibold">
            <div className="flex justify-between text-ink-muted">
              <span>Total Dinheiro de Gaveta</span>
              <span>{formatCurrency(state.totalCashDrawer)}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Retiradas (Sangrias + NFs)</span>
              <span>{formatCurrency(state.totalSangrias + state.totalNfs)}</span>
            </div>
            <div className="flex justify-between text-sky-500/80 mt-1">
              <span>Cartões e PIX Computados</span>
              <span>{formatCurrency(state.totalPix + state.totalCredit + state.totalDebit)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 mt-1">
          <button
            type="button"
            onClick={actions.confirmClose}
            disabled={mutations.closeMutation.isPending}
            className="btn-primary w-full h-14! text-base! shadow-lg disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {mutations.closeMutation.isPending ? <Loader2 size={20} className="animate-spin" /> : 'Sim, Encerrar Turno e Imprimir'}
          </button>

          <button
            type="button"
            onClick={() => actions.setShowCloseConfirm(false)}
            disabled={mutations.closeMutation.isPending}
            className="btn-secondary bg-transparent hover:bg-solid-panel! text-ink-muted w-full h-12! disabled:opacity-50 cursor-pointer"
          >
            Voltar e revisar valores
          </button>
        </div>
      </div>
    </div>
  );
}