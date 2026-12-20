import { useId } from 'react';
import { Loader2, AlertTriangle, Check, Printer, LogOut } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function CloseConfirmation({ closeLogic, dialogRef }) {
  const { state, actions, mutations } = closeLogic;
  const titleId = useId();
  const descriptionId = useId();

  if (!state.showCloseConfirm && !state.confirmationData) return null;

  if (state.confirmationData) {
    const secondsLeft = Math.max(1, Math.ceil(state.remainingMs / 1000));

    return (
      <div className="close-viewport close-confirmation fixed inset-0 z-60 bg-black/60 backdrop-blur-sm grid justify-items-center">
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1} className="surface-work close-confirmation-panel max-w-sm w-full min-w-0 rounded-3xl border border-solid-border-strong p-4 sm:p-7 flex flex-col gap-3 shadow-2xl text-center">
          <div className="w-16 h-16 shrink-0 rounded-full bg-success/20 text-success flex items-center justify-center mx-auto mb-2">
            <Check size={32} strokeWidth={3} />
          </div>
          <h2 id={titleId} className="text-xl sm:text-2xl font-black text-ink tracking-tight leading-tight">
            Turno Encerrado<br />com Sucesso
          </h2>
          <p id={descriptionId} className="text-sm font-semibold text-work-muted mb-1 mt-1">
            Turno #{state.confirmationData.shiftShortCode} conciliado e enviado à impressora.<br />Sua sessão será encerrada automaticamente.
          </p>
          <div className="flex flex-col gap-2.5 mt-2">
            <button
              type="button"
              data-initial-focus
              onClick={actions.finishAndReloadShift}
              disabled={state.isLoggingOut}
              className="btn-primary close-primary w-full h-12! rounded-2xl! text-sm! font-bold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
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
              className="btn-secondary close-secondary w-full h-12! rounded-2xl text-xs font-bold cursor-pointer flex items-center justify-center gap-2 border border-solid-border-strong disabled:opacity-50"
            >
              <Printer size={15} /> Reimprimir Fechamento
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="close-viewport close-confirmation fixed inset-0 z-60 bg-black/60 backdrop-blur-md grid justify-items-center"
    >
      <div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1} className="surface-work close-confirmation-panel max-w-md w-full min-w-0 rounded-3xl border border-solid-border-strong p-4 sm:p-7 flex flex-col gap-3 shadow-2xl">

        <div className="flex flex-col gap-2 text-center mb-1">
          <div className="w-16 h-16 shrink-0 rounded-full close-warning flex items-center justify-center mx-auto mb-1 border border-warning/20 shadow-inner">
            <AlertTriangle size={28} strokeWidth={2.5} />
          </div>
          <h2 id={titleId} className="text-xl sm:text-2xl font-black text-ink tracking-tight leading-tight">
            Encerrar Turno?
          </h2>
          <p id={descriptionId} className="text-sm text-work-muted font-medium">
            Isso vai fechar o caixa atual, imprimir o fechamento e encerrar sua sessão automaticamente.
          </p>
        </div>

        {state.openCheckInsCount > 0 && (
          <div className="px-4 py-3 rounded-2xl close-warning border border-warning/40 text-xs font-bold flex items-center gap-2.5">
            <AlertTriangle size={16} className="shrink-0" />
            <span>
              Atenção: ainda há {state.openCheckInsCount} comanda(s) aberta(s) na casa. Elas seguirão ativas para o próximo turno.
            </span>
          </div>
        )}

        <div className="bg-solid-panel border border-solid-border-strong rounded-2xl p-4 flex flex-col gap-3 my-2">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 items-center border-b border-solid-border pb-3">
            <span className="text-xs font-bold text-work-muted uppercase">Total Informado</span>
            <span className="text-xl font-black text-ink tabular wrap-anywhere min-w-0">{formatCurrency(state.grandTotalReported)}</span>
          </div>

          <div className="flex flex-col gap-1.5 text-[13px] font-semibold">
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-work-muted">
              <span>Total Dinheiro de Gaveta</span>
              <span className="tabular">{formatCurrency(state.totalCashDrawer)}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-work-muted">
              <span>Retiradas (Sangrias + NFs)</span>
              <span className="tabular">{formatCurrency(state.totalSangrias + state.totalNfs)}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-work-muted mt-1">
              <span>Cartões e PIX Computados</span>
              <span className="tabular">{formatCurrency(state.totalPix + state.totalCredit + state.totalDebit)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 mt-1">
          <button
            type="button"
            onClick={actions.confirmClose}
            disabled={mutations.closeMutation.isPending}
            className="btn-primary close-primary w-full min-h-12! h-auto! py-2! text-sm! sm:text-base! disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {mutations.closeMutation.isPending ? <Loader2 size={20} className="animate-spin" /> : 'Sim, Encerrar Turno e Imprimir'}
          </button>

          <button
            type="button"
            data-initial-focus
            onClick={() => actions.setShowCloseConfirm(false)}
            disabled={mutations.closeMutation.isPending}
            className="btn-secondary close-secondary w-full h-12! disabled:opacity-50 cursor-pointer"
          >
            Voltar e revisar valores
          </button>
        </div>
      </div>
    </div>
  );
}
