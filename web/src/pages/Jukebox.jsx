import {
  Search,
  Loader2,
  CheckCircle2,
  LogOut,
  AtSign,
  Music2,
  ListOrdered,
  Radio,
  Ban,
  Keyboard,
  X,
  Clock,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { formatDuration } from '../components/dj/tracks/useDjTracks';
import { useJukebox } from '../components/jukebox/useJukebox';
import { JukeboxAuth } from '../components/jukebox/JukeboxAuth';
import { JukeboxRestMode } from '../components/jukebox/JukeboxRestMode';
import { JukeboxSearchKeyboard } from '../components/jukebox/JukeboxSearchKeyboard';

function getInitials(name) {
  const parts = String(name || 'CL').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const BLOCK_REASON_BADGE = {
  PLAYING_NOW: { label: 'Tocando agora', cls: 'bg-emerald-500 text-black' },
  IN_QUEUE: { label: 'Na fila', cls: 'bg-sky-500 text-black' },
  TRACK_COOLDOWN: { label: 'Tocou agora pouco', cls: 'bg-amber-500 text-black' },
  ARTIST_COOLDOWN: { label: 'Artista em espera', cls: 'bg-amber-500/90 text-black' }
};

export function Jukebox({ unitId, onExitDisplay }) {
  const { state, actions, mutations } = useJukebox(unitId);
  const {
    isAwake,
    isLoading,
    isWindowOpen,
    nfcEnabled,
    nfcReader,
    settings,
    nowPlaying,
    queue,
    filteredTracks,
    visibleTracks,
    hasMoreTracks,
    customer,
    isLookingUp,
    authError,
    searchQuery,
    onlyAvailable,
    selectedTrack,
    isQueueModalOpen,
    isSearchKeyboardOpen,
    requestError,
    requestConfirmation,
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
      className="w-full h-screen overflow-hidden relative flex flex-col bg-[#050a07] text-white"
      data-theme="night"
    >
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ${
            isAwake ? 'opacity-30 scale-105 blur-md' : 'opacity-100 scale-100'
          }`}
          style={{ backgroundImage: 'url("/assets/bg-full-logo.webp")' }}
        />
        <div className="absolute inset-0 bg-linear-to-t from-[#030604] via-transparent to-[#030604] opacity-80" />
      </div>

      {!isAwake ? (
        <div
          className="absolute inset-0 z-10 w-full h-full flex flex-col items-center justify-between pt-8 pb-16 md:pb-24 px-6 cursor-pointer animate-in fade-in duration-700"
          onClick={() => actions.setIsAwake(true)}
        >
          {onExitDisplay && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExitDisplay();
              }}
              className="absolute top-6 right-6 w-11 h-11 rounded-full bg-black/40 hover:bg-white/15 border border-white/10 text-white/40 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Sair do Modo Jukebox"
            >
              <LogOut size={18} />
            </button>
          )}

          {nowPlaying?.isPlaying && nowPlaying.track ? (
            <div className="surface-glass rounded-full pl-2.5 pr-5 py-2 flex items-center gap-3 border border-white/15 shadow-2xl max-w-md">
              {nowPlaying.track.thumbnailUrl ? (
                <img
                  src={nowPlaying.track.thumbnailUrl}
                  alt={nowPlaying.track.title}
                  className="w-11 h-11 rounded-full object-cover shrink-0 border border-white/20"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-accent/20 text-accent flex items-center justify-center shrink-0">
                  <Music2 size={18} />
                </div>
              )}
              <div className="min-w-0 text-left">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1">
                  <Radio size={10} className="animate-pulse" /> Tocando Agora
                </span>
                <strong className="text-sm font-bold block truncate">{nowPlaying.track.title}</strong>
                <span className="text-xs text-white/65 block truncate">{nowPlaying.track.artist}</span>
              </div>
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-col items-center gap-3 animate-pulse text-center">
            <span className="text-white text-2xl md:text-3xl font-black tracking-widest uppercase drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]">
              {isWindowOpen ? 'Toque na tela para pedir uma música' : 'Toque na tela para sugerir uma música'}
            </span>
            <span className="w-24 h-1.5 bg-white/80 rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.6)]" />
          </div>
        </div>
      ) : requestConfirmation ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="surface-glass rounded-4xl p-10 md:p-12 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-emerald-500/30 text-center">
            <div className="w-24 h-24 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 size={48} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-white tracking-tight">Música na Fila!</h2>
              <p className="text-white/75 mt-2 text-base font-semibold">
                {requestConfirmation.track?.artist} — {requestConfirmation.track?.title}
              </p>
              <p className="text-white/55 mt-1 text-sm">
                Posição atual na fila: <strong className="text-emerald-400">#{requestConfirmation.queuePosition}</strong>
              </p>
            </div>
            <div className="w-full rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between">
              <span className="text-xs uppercase font-bold text-white/50">
                Comanda {requestConfirmation.comandaCode}
              </span>
              <span className="text-lg font-black text-emerald-400 tabular-nums">
                {requestConfirmation.chargedAmount > 0
                  ? formatCurrency(requestConfirmation.chargedAmount)
                  : 'Cortesia · R$ 0,00'}
              </span>
            </div>
            <button
              type="button"
              onClick={actions.handleFinish}
              className="btn-primary w-full h-14! rounded-2xl! text-base! font-black cursor-pointer"
            >
              Concluir e Sair
            </button>
          </div>
        </div>
      ) : suggestionConfirmation ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="surface-glass rounded-4xl p-10 md:p-12 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-accent/35 text-center">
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
              className="btn-primary w-full h-14! rounded-2xl! text-base! font-black cursor-pointer"
            >
              Voltar à Tela Inicial
            </button>
          </div>
        </div>
      ) : !isWindowOpen ? (
        <JukeboxRestMode
          settings={settings}
          suggestionMutation={mutations.suggestionMutation}
          onCancel={actions.handleFinish}
        />
      ) : !customer ? (
        <JukeboxAuth
          nfcEnabled={nfcEnabled}
          nfcReader={nfcReader}
          isLookingUp={isLookingUp}
          authError={authError}
          onSubmitCode={actions.lookupCustomer}
          onCancel={actions.handleFinish}
        />
      ) : (
        <div className="relative z-10 w-full h-full flex flex-col p-6 animate-in fade-in duration-500 gap-4 max-w-7xl mx-auto">
          <header className="flex items-center justify-between surface-glass rounded-3xl px-6 py-4 shadow-xl shrink-0 h-20">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-full bg-accent text-white flex items-center justify-center font-black text-lg shrink-0 overflow-hidden">
                {customer.clientAvatarUrl ? (
                  <img
                    src={customer.clientAvatarUrl}
                    alt={customer.guestName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(customer.guestName)
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xl font-bold truncate">Olá, {customer.guestName}</span>
                  {customer.clientUsername && (
                    <span className="text-xs font-bold text-accent bg-accent/15 border border-accent/30 px-2.5 py-0.5 rounded-full flex items-center gap-0.5 shrink-0">
                      <AtSign size={11} />
                      {customer.clientUsername}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-[13px] font-semibold">
                  <span className="text-sky-400 tabular">Cód: {customer.comandaCode}</span>
                  <span
                    className={
                      customer.quota.remaining > 0 ? 'text-emerald-400' : 'text-amber-400'
                    }
                  >
                    {customer.quota.remaining}/{customer.quota.max} pedidos disponíveis
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => actions.setIsQueueModalOpen(true)}
                className="px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-sm transition-colors cursor-pointer flex items-center gap-2"
              >
                <ListOrdered size={16} />
                <span className="hidden md:inline">Fila Atual</span>
                <span className="text-sky-400 tabular-nums">{queue.length}</span>
              </button>
              <button
                type="button"
                onClick={actions.handleFinish}
                className="px-6 py-3 rounded-full bg-current/10 hover:bg-danger/20 hover:text-danger text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Sair
              </button>
            </div>
          </header>

          {isBlockedForRequest ? (
            <div className="flex-1 surface-glass rounded-4xl flex flex-col items-center justify-center p-10 text-center gap-4 border border-danger/30">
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
            <div className="flex-1 min-h-0 surface-glass rounded-4xl flex flex-col overflow-hidden shadow-2xl relative">
              <div className="bg-black/40 p-4 md:p-5 flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-white/10">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => actions.setOnlyAvailable(false)}
                    className={`h-11 px-5 rounded-xl font-bold text-sm transition-colors cursor-pointer ${
                      !onlyAvailable
                        ? 'bg-white text-black'
                        : 'bg-white/5 text-white/60 hover:bg-white/10 border border-white/10'
                    }`}
                  >
                    Todo o Catálogo ({filteredTracks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.setOnlyAvailable(true)}
                    className={`h-11 px-5 rounded-xl font-bold text-sm transition-colors cursor-pointer ${
                      onlyAvailable
                        ? 'bg-white text-black'
                        : 'bg-white/5 text-white/60 hover:bg-white/10 border border-white/10'
                    }`}
                  >
                    Disponíveis Agora
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-1 max-w-md min-w-60">
                  <div
                    className="relative flex-1"
                    onClick={() => actions.setIsSearchKeyboardOpen(true)}
                  >
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                    <input
                      type="text"
                      readOnly
                      inputMode="none"
                      value={searchQuery}
                      placeholder="Buscar artista ou música..."
                      className="w-full h-12 pl-11 pr-10 rounded-2xl bg-black/50 border border-white/15 text-white placeholder-white/40 outline-none focus:border-accent font-semibold cursor-pointer"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          actions.setSearchQuery('');
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => actions.setIsSearchKeyboardOpen((v) => !v)}
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isSearchKeyboardOpen
                        ? 'bg-accent border-accent text-white'
                        : 'bg-white/10 border-white/15 text-white/80 hover:bg-white/20'
                    }`}
                    title="Alternar teclado virtual"
                  >
                    <Keyboard size={18} />
                  </button>
                </div>
              </div>

              {quotaExhausted && (
                <div className="mx-6 mt-4 px-4 py-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-2 shrink-0">
                  <Clock size={15} className="shrink-0" />
                  <span>
                    Você já utilizou seus {customer.quota.max} pedidos nos últimos {customer.quota.windowMin} minutos. Aguarde para pedir novamente.
                  </span>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-6">
                {isLoading ? (
                  <div className="w-full h-full flex items-center justify-center text-accent flex-col gap-4">
                    <Loader2 size={40} className="animate-spin" />
                    <span className="font-bold">Carregando catálogo musical...</span>
                  </div>
                ) : visibleTracks.length === 0 ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/45 font-bold text-lg gap-2">
                    <Music2 size={32} />
                    <span>Nenhuma música encontrada.</span>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                      {visibleTracks.map((track) => {
                        const badge = track.blockReason ? BLOCK_REASON_BADGE[track.blockReason] : null;
                        const disabled = Boolean(track.blockReason) || quotaExhausted;

                        return (
                          <button
                            key={track.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              actions.setRequestError('');
                              actions.setIsSearchKeyboardOpen(false);
                              actions.setSelectedTrack(track);
                            }}
                            className={`group relative rounded-3xl overflow-hidden flex flex-col aspect-video text-left transition-all duration-300 bg-white/5 border ${
                              disabled
                                ? 'opacity-50 cursor-not-allowed border-white/10'
                                : 'border-white/10 hover:scale-[1.02] hover:border-accent shadow-lg cursor-pointer'
                            }`}
                          >
                            {track.thumbnailUrl ? (
                              <img
                                src={track.thumbnailUrl}
                                alt={track.title}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center opacity-30">
                                <Music2 size={28} />
                              </div>
                            )}

                            <div className="absolute inset-0 bg-linear-to-t from-black/95 via-black/35 to-transparent pointer-events-none" />

                            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                              {badge ? (
                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shadow-lg ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-white/85 text-[10px] font-bold tabular-nums">
                                  {formatDuration(track.durationSec)}
                                </span>
                              )}

                              <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-sky-400 text-[10.5px] font-black tabular-nums">
                                {customer.requestPrice > 0
                                  ? formatCurrency(customer.requestPrice)
                                  : 'R$ 0,00'}
                              </span>
                            </div>

                            <div className="absolute bottom-3.5 left-3.5 right-3.5 flex flex-col pointer-events-none">
                              <strong className="text-[15px] font-bold text-white leading-tight line-clamp-1 drop-shadow">
                                {track.title}
                              </strong>
                              <span className="text-xs font-semibold text-white/75 truncate mt-0.5 drop-shadow">
                                {track.artist}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {hasMoreTracks && (
                      <div className="flex justify-center pt-6 pb-2">
                        <button
                          type="button"
                          onClick={actions.handleLoadMore}
                          className="h-12 px-8 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-sm font-bold text-white cursor-pointer transition-colors"
                        >
                          Carregar mais músicas ({filteredTracks.length - visibleTracks.length} restantes)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {isSearchKeyboardOpen && (
                <JukeboxSearchKeyboard
                  value={searchQuery}
                  onChange={actions.setSearchQuery}
                  onClose={() => actions.setIsSearchKeyboardOpen(false)}
                />
              )}
            </div>
          )}

          {selectedTrack && (
            <div
              className="fixed inset-0 z-120 bg-black/75 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
              onClick={() => actions.setSelectedTrack(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="surface-glass rounded-4xl p-7 max-w-md w-full flex flex-col gap-5 border border-white/20 shadow-2xl"
              >
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black/50 border border-white/10">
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

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-white/60">
                    {customer.requestProductName || 'Pedido de Música'}
                  </span>
                  <span className="text-lg font-black text-sky-400 tabular-nums">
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
                    className="flex-1 h-13 rounded-2xl bg-white/10 hover:bg-white/20 text-sm font-bold text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={mutations.requestMutation.isPending}
                    onClick={() => mutations.requestMutation.mutate(selectedTrack.id)}
                    className="btn-primary flex-1 h-13! rounded-2xl! text-sm! font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {mutations.requestMutation.isPending && <Loader2 size={16} className="animate-spin" />}
                    <span>Confirmar Pedido</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {isQueueModalOpen && (
            <div
              className="fixed inset-0 z-120 bg-black/75 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
              onClick={() => actions.setIsQueueModalOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="surface-glass rounded-4xl p-6 max-w-xl w-full max-h-[80vh] flex flex-col gap-4 border border-white/20 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-lg font-black">Fila Atual ({queue.length})</h3>
                  <button
                    type="button"
                    onClick={() => actions.setIsQueueModalOpen(false)}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                {nowPlaying?.isPlaying && nowPlaying.track && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center gap-3">
                    <Radio size={18} className="text-emerald-400 animate-pulse shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
                        Tocando Agora
                      </span>
                      <strong className="text-sm font-bold block truncate">
                        {nowPlaying.track.title}
                      </strong>
                      <span className="text-xs text-white/70 block truncate">
                        {nowPlaying.track.artist}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2">
                  {queue.length === 0 ? (
                    <div className="py-10 text-center text-sm text-white/50 font-semibold">
                      Nenhum pedido aguardando na fila. Seu pedido entra como o próximo!
                    </div>
                  ) : (
                    queue.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3"
                      >
                        <span className="w-7 text-center font-mono text-xs font-black text-sky-400 shrink-0">
                          #{item.position}
                        </span>
                        <div className="min-w-0 flex-1">
                          <strong className="text-sm font-bold block truncate">
                            {item.track?.title}
                          </strong>
                          <span className="text-xs text-white/65 block truncate">
                            {item.track?.artist}
                            {item.requesterName ? ` · pedido por ${item.requesterName}` : ''}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
