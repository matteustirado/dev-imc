import { CheckCircle2, Pause, X, Users, ArrowRight } from 'lucide-react';
import { formatCurrency } from './useCheckIn';

export function CheckInConfirmation({ checkIn }) {
  const { state, actions } = checkIn;
  const { confirmationData, remainingMs, isCardHovered } = state;

  if (!confirmationData) return null;

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progressPercent = (remainingMs / 10000) * 100;
  const childVoucher = confirmationData.childVoucher;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-black/65 backdrop-blur-md animate-in fade-in duration-200">
      <div
        onMouseEnter={() => actions.setIsCardHovered(true)}
        onMouseLeave={() => actions.setIsCardHovered(false)}
        className="surface-solid relative w-full max-w-md rounded-3xl p-7 pb-8 flex flex-col gap-6 animate-in zoom-in-95 duration-300 overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight leading-tight">Check-in Confirmado</h2>
              <p className="text-xs opacity-60 mt-0.5">
                {confirmationData.nfcLinked ? 'Sessão iniciada e pulseira ativa' : 'Sessão iniciada por comanda'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold tabular flex items-center gap-1 border ${isCardHovered ? 'bg-amber-500/15 border-amber-500/30 text-amber-500' : 'bg-current/5 border-current/15 opacity-60'}`}>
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
              <span className="text-xs font-semibold opacity-60">Valor Inicial</span>
              <strong className="text-xl font-black text-accent tabular">{formatCurrency(confirmationData.totalAmount)}</strong>
              <span className="text-xs opacity-60">Aberto na conta</span>
            </div>
          </div>
        </div>

        {childVoucher && (
          <div className="rounded-2xl bg-accent-soft/30 border border-accent/30 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-accent">
                <Users size={15} /> Voucher de Acompanhante Gerado
              </div>
              <span className="text-xs font-black tracking-widest uppercase px-2.5 py-1 rounded-lg bg-accent text-white">
                {childVoucher.code}
              </span>
            </div>
            <p className="text-xs opacity-75">
              Reservado para <strong>{childVoucher.reservedForName}</strong>
              {childVoucher.validUntil
                ? ` até ${new Date(childVoucher.validUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`
                : '.'}
            </p>
            <button
              type="button"
              onClick={() => actions.startCompanionCheckIn(childVoucher)}
              className="btn-primary w-full h-11! rounded-xl! text-xs! font-bold flex items-center justify-center gap-2"
            >
              Iniciar Check-in do Acompanhante <ArrowRight size={15} />
            </button>
          </div>
        )}

        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-current/10">
          <div className={`h-full transition-all duration-100 ease-linear ${isCardHovered ? 'bg-amber-400' : 'bg-accent'}`} style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
    </div>
  );
}