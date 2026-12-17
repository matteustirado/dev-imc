import { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  Music2,
  Volume2,
  Loader2,
  Radio,
  ListMusic,
  AlertTriangle,
  Check
} from 'lucide-react';
import { formatDuration } from '../tracks/useDjTracks';
import { SOURCE_META } from './useDjController';

export function DjNowPlayingDeck({
  state,
  liveElapsedSec,
  isConnected,
  isMutating,
  playMutation,
  pauseMutation,
  skipMutation,
  adjustGainMutation,
  onError
}) {
  const currentTrack = state?.currentTrack || null;
  const nextTrack = state?.nextTrack || null;
  const isPlaying = Boolean(state?.isPlaying);
  const djEnabled = Boolean(state?.settings?.djEnabled);
  const currentSource = state?.currentSource || null;
  const nextSource = state?.nextSource || null;
  const requesterName = state?.currentQueueItem?.requesterName || null;

  const [gainDraft, setGainDraft] = useState(0);
  const [confirmSkipJukebox, setConfirmSkipJukebox] = useState(false);

  useEffect(() => {
    setGainDraft(Number(currentTrack?.manualGainDb ?? 0));
    setConfirmSkipJukebox(false);
  }, [currentTrack?.id, currentTrack?.manualGainDb]);

  const durationSec = currentTrack?.durationSec || 0;
  const progressPct = durationSec > 0 ? Math.min(100, (liveElapsedSec / durationSec) * 100) : 0;
  const remainingSec = Math.max(0, durationSec - liveElapsedSec);

  const controlsBlocked = !isConnected || !djEnabled || isMutating;
  const savedGain = Number(currentTrack?.manualGainDb ?? 0);
  const gainChanged = Boolean(currentTrack) && Math.abs(gainDraft - savedGain) > 0.01;

  const currentSourceMeta = currentSource ? SOURCE_META[currentSource] : null;
  const nextSourceMeta = nextSource ? SOURCE_META[nextSource] : null;

  const handleTogglePlay = () => {
    onError?.('');
    if (isPlaying) {
      pauseMutation.mutate(undefined, {
        onError: (err) => onError?.(err.response?.data?.error || 'Erro ao pausar reprodução.')
      });
    } else {
      playMutation.mutate(undefined, {
        onError: (err) => onError?.(err.response?.data?.error || 'Erro ao iniciar reprodução.')
      });
    }
  };

  const executeSkip = () => {
    onError?.('');
    setConfirmSkipJukebox(false);
    skipMutation.mutate(undefined, {
      onError: (err) => onError?.(err.response?.data?.error || 'Erro ao pular faixa.')
    });
  };

  const handleSkipClick = () => {
    if (currentSource === 'JUKEBOX') {
      setConfirmSkipJukebox(true);
      return;
    }
    executeSkip();
  };

  const handleApplyGain = () => {
    if (!currentTrack || !isConnected) return;
    onError?.('');
    adjustGainMutation.mutate(
      { trackId: currentTrack.id, manualGainDb: Number(gainDraft) },
      {
        onError: (err) => onError?.(err.response?.data?.error || 'Erro ao ajustar volume da faixa.')
      }
    );
  };

  return (
    <div className="surface-glass rounded-3xl md:rounded-4xl p-4 md:p-5 flex flex-col justify-between gap-3 h-full min-h-0 overflow-hidden relative">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isPlaying
                ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,199,89,0.8)] animate-pulse'
                : 'bg-white/30'
            }`}
          />
          <h2 className="text-base font-black tracking-tight truncate">
            {isPlaying ? 'No Ar Agora' : 'Mesa em Espera'}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {currentSourceMeta && (
            <span className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold uppercase tracking-wider ${currentSourceMeta.cls}`}>
              {currentSource === 'JUKEBOX' && requesterName
                ? `Jukebox · ${requesterName}`
                : currentSourceMeta.label}
            </span>
          )}
          {state?.activePlaylist && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: state.activePlaylist.color }}
              />
              <span className="truncate max-w-36">{state.activePlaylist.name}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col justify-center">
        {currentTrack ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
              <div className="relative w-full sm:w-36 aspect-video rounded-2xl overflow-hidden bg-black/50 border border-white/15 shrink-0 shadow-lg">
                {currentTrack.thumbnailUrl ? (
                  <img
                    src={currentTrack.thumbnailUrl}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Music2 size={24} className="opacity-40" />
                  </div>
                )}
                {isPlaying && (
                  <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-[9.5px] font-bold text-emerald-400 flex items-center gap-1">
                    <Radio size={9} className="animate-pulse" /> AO VIVO
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 w-full">
                <h3 className="text-base md:text-lg font-black tracking-tight leading-snug line-clamp-2">
                  {currentTrack.title}
                </h3>
                <p className="text-xs md:text-sm font-semibold opacity-75 mt-0.5 truncate">
                  {currentTrack.artist}
                </p>

                <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-semibold opacity-70">
                  <span className="tabular-nums">Duração: {formatDuration(durationSec)}</span>
                  {currentTrack.loudnessDb !== null && currentTrack.loudnessDb !== undefined && (
                    <span className="tabular-nums">YouTube: {currentTrack.loudnessDb} dB</span>
                  )}
                  <span className="tabular-nums text-accent font-bold">
                    Ganho DJ: {savedGain > 0 ? `+${savedGain}` : savedGain} dB
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-700 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] font-mono opacity-70 tabular-nums">
                <span>{formatDuration(liveElapsedSec)}</span>
                <span>-{formatDuration(remainingSec)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-6 flex items-center gap-2">
                <button
                  type="button"
                  disabled={controlsBlocked}
                  onClick={handleTogglePlay}
                  className="btn-primary flex-1 h-10! rounded-xl! text-xs! font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  {playMutation.isPending || pauseMutation.isPending ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : isPlaying ? (
                    <Pause size={15} />
                  ) : (
                    <Play size={15} />
                  )}
                  <span>{isPlaying ? 'Pausar' : 'Retomar'}</span>
                </button>

                <button
                  type="button"
                  disabled={controlsBlocked}
                  onClick={handleSkipClick}
                  className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
                >
                  {skipMutation.isPending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <SkipForward size={14} />
                  )}
                  <span>Pular</span>
                </button>
              </div>

              <div className="md:col-span-6 px-3 py-2 rounded-xl bg-black/25 border border-white/10 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
                  <span className="flex items-center gap-1.5 opacity-80">
                    <Volume2 size={12} className="text-accent" /> Ganho
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-accent tabular-nums">
                      {gainDraft > 0 ? `+${gainDraft}` : gainDraft} dB
                    </span>
                    {gainChanged && (
                      <button
                        type="button"
                        disabled={!isConnected || adjustGainMutation.isPending}
                        onClick={handleApplyGain}
                        className="px-2 py-0.5 rounded-md bg-accent text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        {adjustGainMutation.isPending ? (
                          <Loader2 size={10} className="animate-spin" />
                        ) : (
                          <Check size={10} />
                        )}
                        Aplicar
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  disabled={!isConnected}
                  value={gainDraft}
                  onChange={(e) => setGainDraft(Number(e.target.value))}
                  className="w-full h-1.5 accent-accent cursor-pointer disabled:opacity-40"
                />
              </div>
            </div>

            {confirmSkipJukebox && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 text-xs text-amber-200">
                  <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Pedido da <strong>Jukebox</strong>: pular agora estorna o item da comanda automaticamente.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmSkipJukebox(false)}
                    className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={controlsBlocked}
                    onClick={executeSkip}
                    className="h-8 px-3 rounded-xl bg-amber-500 text-black text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center gap-3 py-4">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center opacity-75">
              <Music2 size={24} />
            </div>
            <div className="max-w-sm">
              <h3 className="text-sm font-bold">Nenhuma música tocando no momento</h3>
              <p className="text-xs opacity-65 mt-1 leading-relaxed">
                {state?.activePlaylist
                  ? `A playlist "${state.activePlaylist.name}" está em atividade. Clique em Iniciar para disparar o Maestro.`
                  : 'Coloque uma playlist em atividade ou fure a fila com uma música do acervo para começar.'}
              </p>
            </div>
            <button
              type="button"
              disabled={controlsBlocked}
              onClick={handleTogglePlay}
              className="btn-primary h-10! px-5! rounded-xl! text-xs! font-black flex items-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {playMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              <span>Iniciar Reprodução</span>
            </button>
          </div>
        )}
      </div>

      <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="text-[10px] font-black uppercase tracking-wider opacity-60 shrink-0">
            A Seguir
          </span>
          {nextTrack ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {nextTrack.thumbnailUrl ? (
                <img
                  src={nextTrack.thumbnailUrl}
                  alt={nextTrack.title}
                  className="w-10 h-6 rounded-md object-cover bg-black/40 shrink-0"
                />
              ) : (
                <div className="w-10 h-6 rounded-md bg-white/10 flex items-center justify-center shrink-0">
                  <ListMusic size={11} className="opacity-60" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <strong className="text-xs font-bold block truncate">{nextTrack.title}</strong>
                <span className="text-[10.5px] opacity-65 block truncate">
                  {nextTrack.artist} · {formatDuration(nextTrack.durationSec)}
                </span>
              </div>
            </div>
          ) : (
            <span className="text-xs opacity-50 truncate">Sem próxima faixa preparada no buffer</span>
          )}
        </div>

        {nextSourceMeta && (
          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase shrink-0 ${nextSourceMeta.cls}`}>
            {nextSourceMeta.label}
          </span>
        )}
      </div>
    </div>
  );
}
