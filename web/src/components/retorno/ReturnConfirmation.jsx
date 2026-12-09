import { CheckCircle2, Pause, X } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function ReturnConfirmation({ retorno }) {
  const { state, actions } = retorno;
  const { confirmationData, remainingMs, isCardHovered } = state;

  if (!confirmationData) return null;

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progressPercent = (remainingMs / 10000) * 100;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-black/65 backdrop-blur-md animate-in fade-in duration-200">
      <div
        onMouseEnter={() => actions.setIsCardHovered(true)}
        onMouseLeave={() => actions.setIsCardHovered(false)}
        className="surface-solid relative w-full max-w-md rounded-3xl p-7 pb-8 shadow-2xl overflow-hidden flex flex-col gap-6 animate-in zoom-in-95 duration-300"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-success-soft border border-success text-success flex items-center justify-center shrink-0 shadow-sm">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight leading-tight">Retorno Confirmado</h2>
              <p className="text-xs opacity-60 mt-0.5">
                {confirmationData.nfcLinked ? 'Nova pulseira ativa e comanda reaberta' : 'Comanda reaberta por código'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold tabular flex items-center gap-1 border ${isCardHovered ? 'bg-warning-soft border-warning text-warning' : 'bg-current/5 border-current/15 opacity-60'}`}>
              {isCardHovered && <Pause size={11} />}{secondsLeft}s
            </span>
            <button
              type="button"
              onClick={() => {
                actions.setConfirmationData(null);
                actions.setRemainingMs(0);
                actions.setIsCardHovered(false);
              }}
              className="w-8 h-8 rounded-full bg-current/10 hover:bg-current/20 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-current/5 border border-current/10 p-5 flex flex-col gap-4">
          <div className="flex justify-between gap-4">
            <div className="flex flex-col gap-0.5 min-w-0 flex-1">
              <span className="text-xs font-semibold opacity-60">Cliente</span>
              <strong className="text-lg font-bold truncate">{confirmationData.guestName}</strong>
            </div>
            <div className="flex flex-col items-end gap-0.5 text-right shrink-0">
              <span className="text-xs font-semibold opacity-60">Cód. Comanda</span>
              <strong className="text-lg font-bold text-sky-500 tabular uppercase">{confirmationData.comandaCode}</strong>
            </div>
          </div>
          <div className="h-px w-full bg-current/10" />
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold opacity-60">Armário</span>
              <strong className="text-xl font-black tabular">#{confirmationData.lockerNumber}</strong>
              <span className="text-xs opacity-60">{confirmationData.lockerLabel}</span>
            </div>
            <div className="flex flex-col items-end gap-0.5 text-right">
              <span className="text-xs font-semibold opacity-60">Valor Adicionado</span>
              <strong className="text-xl font-black text-success tabular">{formatCurrency(confirmationData.totalAmount)}</strong>
              <span className="text-xs opacity-60">Diferenças e adicionais</span>
            </div>
          </div>
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-current/10">
          <div className={`h-full transition-all duration-100 ease-linear ${isCardHovered ? 'bg-warning' : 'bg-success'}`} style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
    </div>
  );
}