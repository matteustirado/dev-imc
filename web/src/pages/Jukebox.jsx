import {
  Loader2,
  CheckCircle2,
  LogOut,
  AtSign,
  Music2,
  Ban,
  AlertTriangle,
  Sparkles,
  X
} from 'lucide-react';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { formatDuration } from '../components/dj/tracks/useDjTracks';
import { useJukebox } from '../components/jukebox/useJukebox';
import { JukeboxAuth } from '../components/jukebox/JukeboxAuth';
import { JukeboxPlayer } from '../components/jukebox/JukeboxPlayer';

export function Jukebox({ unitId, onExitDisplay }) {
  const { state, actions, mutations } = useJukebox(unitId);
  const {
    isAwake,
    isWindowOpen,
    nfcEnabled,
    nfcReader,
    customer,
    isLookingUp,
    authError,
    selectedTrack,
    requestError,
    requestConfirmation,
    confirmationRemainingMs,
    confirmationDurationMs,
    suggestionConfirmation
  } = state;

  const quotaExhausted = Boolean(customer && customer.quota?.remaining <= 0);
  const isBlockedForRequest = Boolean(
    customer &&
      (customer.clientAccountBlocked ||
        (customer.requestPrice > 0 && customer.consumptionBlocked) ||
        customer.consumptionLimit?.exceededForRequest)
  );

  return (
    <div
      className="terminal-root customer-terminal w-full h-dvh overflow-hidden relative isolate flex flex-col text-white"
      data-theme="night"
    >
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ${
            isAwake ? 'opacity-80 scale-105 blur-sm' : 'opacity-100 scale-100'
          }`}
          style={{ backgroundImage: 'url("/assets/bg-full-logo.webp")' }}
        />
        <div className={`absolute inset-0 transition-colors duration-700 ${isAwake ? 'bg-black/15' : 'bg-black/45'}`} />
      </div>

      {!isAwake ? (
        <div
          className="absolute inset-0 z-10 w-full h-full flex flex-col items-center justify-end pt-4 md:pt-8 pb-9 md:pb-20 px-4 sm:px-6 cursor-pointer animate-in fade-in duration-700"
          onClick={() => actions.setIsAwake(true)}
        >
          {onExitDisplay && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExitDisplay();
              }}
              className="absolute top-3 right-3 sm:top-6 sm:right-6 terminal-control w-12 h-12 rounded-full text-white/40 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Sair do Modo Jukebox"
            >
              <LogOut size={18} />
            </button>
          )}

          <div className="flex flex-col items-center gap-3 text-center">
            <span className="text-white text-lg sm:text-2xl md:text-3xl font-black tracking-wide uppercase drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]">
              {isWindowOpen ? 'Toque na tela para pedir uma música' : 'Toque na tela para sugerir uma música'}
            </span>
            <span className="w-24 h-1.5 bg-white/80 rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.6)]" />
          </div>
        </div>
      ) : requestConfirmation ? (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-md animate-in fade-in duration-200">
          <div role="status" className="terminal-surface relative w-full max-w-md rounded-3xl p-6 pb-8 flex flex-col gap-5 overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={24} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold tracking-tight leading-tight">Pedido confirmado</h2>
                  <p className="text-xs opacity-60 mt-0.5">Música adicionada à fila</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-full text-xs font-bold tabular bg-white/5 border border-white/15 opacity-70">{Math.ceil(confirmationRemainingMs / 1000)}s</span>
                <button type="button" aria-label="Fechar confirmação" onClick={actions.handleFinish} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"><X size={15} /></button>
              </div>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex flex-col gap-3">
              <div className="min-w-0">
                <span className="text-xs opacity-60">Música</span>
                <strong className="block text-lg font-bold break-words">{requestConfirmation.track?.title}</strong>
                <span className="text-sm opacity-70">{requestConfirmation.track?.artist}</span>
              </div>
              <div className="h-px bg-white/10" />
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-xs opacity-60">Comanda</span><strong className="block tabular font-bold text-sky-400">{requestConfirmation.comandaCode}</strong></div>
                <div className="text-right"><span className="text-xs opacity-60">Posição na fila</span><strong className="block text-lg tabular text-emerald-400">#{requestConfirmation.queuePosition}</strong></div>
              </div>
              <div className="h-px bg-white/10" />
              <div className="flex justify-between items-center"><span className="text-xs font-semibold opacity-60">Valor</span><strong className="text-emerald-400 tabular">{formatCurrency(requestConfirmation.chargedAmount || 0)}</strong></div>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/10">
              <div className="h-full bg-sky-500 transition-all duration-100 ease-linear" style={{ width: `${Math.max(0, confirmationRemainingMs / confirmationDurationMs * 100)}%` }} />
            </div>
          </div>
        </div>
      ) : suggestionConfirmation ? (
        <div className="relative z-10 w-full h-full overflow-y-auto terminal-scroll flex flex-col items-center p-3 sm:p-6 animate-in fade-in duration-300">
          <div className="terminal-surface rounded-[28px] p-5 md:p-9 my-auto shrink-0 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-accent/35 text-center">
            <div className="w-24 h-24 rounded-full bg-accent/20 border-2 border-accent text-accent flex items-center justify-center">
              <Sparkles size={44} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-white tracking-tight">Sugestão Enviada!</h2>
              <p className="text-white/70 mt-2 text-base">
                <strong>{suggestionConfirmation.artist} — {suggestionConfirmation.title}</strong> foi enviada para a curadoria do nosso DJ.
              </p>
            </div>
            <button
              type="button"
              onClick={actions.handleFinish}
              className="terminal-primary w-full h-14! rounded-2xl! text-base! font-black cursor-pointer"
            >
              Voltar à Tela Inicial
            </button>
          </div>
        </div>
      ) : isWindowOpen && !customer ? (
        <JukeboxAuth
          nfcEnabled={nfcEnabled}
          nfcReader={nfcReader}
          isLookingUp={isLookingUp}
          authError={authError}
          onSubmitCode={actions.lookupCustomer}
        />
      ) : (
        <div className="relative z-10 w-full h-full min-h-0 flex flex-col p-2 sm:p-4 xl:p-6 animate-in fade-in duration-500 gap-2 sm:gap-3 max-w-2xl mx-auto">
          <header className="terminal-surface rounded-2xl sm:rounded-[26px] flex items-center justify-between gap-1.5 sm:gap-3 px-3 sm:px-4 py-2.5 shadow-xl shrink-0">
            {!isWindowOpen ? <div className="min-w-0"><h2 className="font-semibold text-base sm:text-xl">Jukebox</h2><span className="text-xs font-medium text-amber-300">Pedidos pausados · sugestões disponíveis</span></div> : <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-base sm:text-xl font-bold truncate">{customer.guestName}</span>
                  {customer.clientUsername && (
                    <span className="text-xs font-semibold text-white/70 terminal-card px-2.5 py-0.5 rounded-full hidden lg:flex items-center gap-0.5 shrink-0">
                      <AtSign size={11} />
                      {customer.clientUsername}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 text-[11px] sm:text-[13px] font-semibold">
                  <span className="text-white/85 tabular">Cód: {customer.comandaCode}</span>
                  <span
                    className={
                      (customer.quota?.remaining ?? 0) > 0 ? 'text-emerald-400' : 'text-amber-400'
                    }
                  >
                    {customer.quota?.remaining ?? 0}/{customer.quota?.max ?? 0} pedidos disponíveis
                  </span>
                </div>
              </div>
            </div>}

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={actions.handleFinish}
                className="terminal-control h-12 px-2.5 sm:px-4 rounded-xl hover:bg-danger/20 hover:text-danger text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Sair
              </button>
            </div>
          </header>

          {isWindowOpen && isBlockedForRequest ? (
            <div className="flex-1 terminal-surface rounded-2xl sm:rounded-[28px] flex flex-col items-center justify-center p-10 text-center gap-4 border border-danger/30">
              <div className="w-20 h-20 rounded-3xl bg-danger/20 text-danger flex items-center justify-center">
                <Ban size={40} />
              </div>
              <h2 className="text-2xl font-black text-white">
                {customer.clientAccountBlocked
                  ? 'Conta Bloqueada'
                  : customer.consumptionLimit?.exceededForRequest
                    ? 'Limite de Consumo Atingido'
                    : 'Consumo Bloqueado'}
              </h2>
              <p className="text-white/60 max-w-md text-base">
                Procure a recepção para liberação da sua comanda antes de realizar novos pedidos.
              </p>
            </div>
          ) : (
            <JukeboxPlayer state={state} actions={actions} mutations={mutations} quotaExhausted={quotaExhausted} suggestOnly={!isWindowOpen} />
          )}

          {isWindowOpen && customer && selectedTrack && (
            <div
              className="fixed inset-0 z-120 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
              onClick={() => actions.setSelectedTrack(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="terminal-surface rounded-2xl sm:rounded-[28px] p-3 sm:p-5 max-w-md w-full max-h-[calc(100dvh-24px)] overflow-y-auto terminal-scroll flex flex-col gap-3 sm:gap-4 border border-white/20 shadow-2xl"
              >
                <div className="relative w-full aspect-video max-h-[32dvh] shrink-0 rounded-xl overflow-hidden bg-black/50 border border-white/10">
                  {selectedTrack.thumbnailUrl ? (
                    <img
                      src={selectedTrack.thumbnailUrl}
                      alt={selectedTrack.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-30">
                      <Music2 size={36} />
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xl font-black text-white leading-tight">
                    {selectedTrack.title}
                  </h3>
                  <p className="text-sm font-semibold text-white/70 mt-1">
                    {selectedTrack.artist} · {formatDuration(selectedTrack.durationSec)}
                  </p>
                </div>

                <div className="terminal-card rounded-xl p-4 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-white/60">
                    {customer.requestProductName || 'Pedido de Música'}
                  </span>
                  <span className="text-lg font-black text-white/85 tabular-nums">
                    {customer.requestPrice > 0 ? formatCurrency(customer.requestPrice) : 'R$ 0,00'}
                  </span>
                </div>

                {customer.requestPrice > 0 && (
                  <p className="text-[11.5px] text-white/60 leading-relaxed -mt-2">
                    Lançado na comanda {customer.comandaCode}. Caso a música não toque ou seja vetada, o valor é estornado automaticamente.
                  </p>
                )}

                {requestError && (
                  <div className="px-4 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{requestError}</span>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => actions.setSelectedTrack(null)}
                    className="terminal-control flex-1 h-13 rounded-xl text-sm font-bold text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={mutations.requestMutation.isPending}
                    onClick={() => mutations.requestMutation.mutate(selectedTrack.id)}
                    className="terminal-primary flex-1 h-13! rounded-2xl! text-sm! font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {mutations.requestMutation.isPending && <Loader2 size={16} className="animate-spin" />}
                    <span>Confirmar Pedido</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
