import { useState, useMemo } from 'react';
import {
  Disc3,
  ListMusic,
  Sparkles,
  Tv,
  Radio,
  WifiOff,
  AlertTriangle,
  Zap,
  Play,
  ArrowUpRight,
  Loader2,
  RefreshCw,
  CheckCircle2
} from 'lucide-react';
import { StageReveal } from '../components/common/StageReveal';
import { useDjTracks } from '../components/dj/tracks/useDjTracks';
import { DjTracksTab } from '../components/dj/tracks/DjTracksTab';
import { useDjPlaylists } from '../components/dj/playlists/useDjPlaylists';
import { DjPlaylistsTab } from '../components/dj/playlists/DjPlaylistsTab';
import { useDjSuggestions } from '../components/dj/suggestions/useDjSuggestions';
import { DjSuggestionsTab } from '../components/dj/suggestions/DjSuggestionsTab';
import { DjSectionModal } from '../components/dj/DjSectionModal';
import { DjQuickNav } from '../components/dj/DjQuickNav';
import { useDjController } from '../components/dj/live/useDjController';
import { DjNowPlayingDeck } from '../components/dj/live/DjNowPlayingDeck';
import { DjQueuePanel } from '../components/dj/live/DjQueuePanel';
import { DjQuickOverrideModal } from '../components/dj/live/DjQuickOverrideModal';

export function DjMode() {
  const [activeModal, setActiveModal] = useState(null);
  const [isOverrideOpen, setIsOverrideOpen] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveFeedback, setLiveFeedback] = useState('');

  const tracksData = useDjTracks(true);
  const playlistsData = useDjPlaylists(true);
  const suggestionsData = useDjSuggestions(true);
  const controller = useDjController(true);

  const conductorState = controller.state;
  const settings = conductorState?.settings;
  const djEnabled = Boolean(settings?.djEnabled);
  const jukeboxOpen = Boolean(settings?.jukeboxWindowOpenNow);
  const displayOnline = Boolean(conductorState?.displayOnline);
  const displayCount = conductorState?.displayCount || 0;
  const newSuggestionsCount = suggestionsData.counts?.NEW || 0;

  const readyPlaylists = useMemo(
    () => playlistsData.playlists.filter((p) => p.isActive && p.activeTracksCount > 0),
    [playlistsData.playlists]
  );

  const activePlaylistId =
    conductorState?.activePlaylist?.id || playlistsData.activePlaylistId || null;

  const handleOpenSection = (id, e) => {
    if (e?.stopPropagation) e.stopPropagation();
    const rect = e?.currentTarget ? e.currentTarget.getBoundingClientRect() : null;
    setActiveModal({ id, rect });
  };

  const handleQuickSwitch = (sectionId) => {
    if (!sectionId) {
      setActiveModal(null);
      return;
    }
    setActiveModal({ id: sectionId, rect: null });
  };

  const handleQuickSwitchPlaylist = (playlistId, playImmediately = false) => {
    if (!playlistId || !controller.isConnected) return;
    setLiveError('');
    setLiveFeedback('');
    controller.activatePlaylistMutation.mutate(
      { playlistId, playImmediately },
      {
        onSuccess: (data) => {
          const name = data?.state?.activePlaylist?.name || 'Playlist';
          setLiveFeedback(
            playImmediately
              ? `"${name}" assumiu o telão agora.`
              : `"${name}" colocada em atividade para a próxima faixa.`
          );
        },
        onError: (err) => {
          setLiveError(err.response?.data?.error || 'Erro ao trocar playlist ativa.');
        }
      }
    );
  };

  const getModalRightMeta = () => {
    if (!activeModal) return null;
    if (activeModal.id === 'tracks') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Acervo</span>
          <span className="text-sm font-bold text-emerald-400 tabular-nums">
            {tracksData.counts.active} ativas · {tracksData.counts.jukeboxAllowed} Jukebox
          </span>
        </div>
      );
    }
    if (activeModal.id === 'playlists') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Em Atividade</span>
          <span className="text-sm font-bold text-accent truncate max-w-44">
            {conductorState?.activePlaylist?.name || 'Nenhuma selecionada'}
          </span>
        </div>
      );
    }
    if (activeModal.id === 'suggestions') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Pendentes</span>
          <span className="text-sm font-bold text-amber-400 tabular-nums">
            {newSuggestionsCount} nova(s)
          </span>
        </div>
      );
    }
    return null;
  };

  return (
    <>
      <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-16px))] md:w-[min(1360px,calc(100vw-32px))] h-full overflow-y-auto lg:overflow-hidden no-scrollbar flex flex-col gap-3.5 md:gap-4 px-3 py-2 md:px-5 md:py-2">
        <div className="surface-glass rounded-3xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 ${
                djEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
              }`}
            >
              <Radio size={12} className={djEnabled ? 'animate-pulse' : ''} />
              <span>{djEnabled ? 'Modo DJ Ativo' : 'Modo DJ Desativado em Sistemas'}</span>
            </span>

            <span
              className={`px-3 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 ${
                displayOnline
                  ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                  : 'bg-white/10 border-white/15 opacity-70'
              }`}
            >
              <Tv size={12} />
              <span>{displayOnline ? `Telão Online (${displayCount})` : 'Telão Offline'}</span>
            </span>

            <span
              className={`px-3 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 ${
                jukeboxOpen
                  ? 'bg-violet-500/15 border-violet-500/35 text-violet-300'
                  : 'bg-white/10 border-white/15 opacity-70'
              }`}
            >
              <Sparkles size={12} />
              <span>{jukeboxOpen ? 'Jukebox Aberta' : 'Jukebox em Modo Descanso'}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => controller.refetch()}
            className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={12} className={controller.isFetching ? 'animate-spin' : ''} />
            <span>Sincronizar</span>
          </button>
        </div>

        {!controller.isConnected && (
          <div className="px-4 py-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center gap-2.5 shrink-0">
            <WifiOff size={15} className="text-amber-400 shrink-0" />
            <span>
              Conexão em tempo real interrompida. Exibindo último estado válido — comandos da mesa temporariamente bloqueados até reconectar.
            </span>
          </div>
        )}

        {liveError && (
          <div className="px-4 py-2 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2 shrink-0">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{liveError}</span>
          </div>
        )}

        {liveFeedback && (
          <div className="px-4 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-bold flex items-center gap-2 shrink-0">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>{liveFeedback}</span>
          </div>
        )}

        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-3.5 md:gap-4 shrink-0">
          <div
            onClick={(e) => handleOpenSection('tracks', e)}
            className="surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-0.5 group cursor-pointer"
          >
            <div className="flex-1 p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-bold tracking-tight leading-snug">
                    Acervo de Músicas
                  </h2>
                  <p className="text-xs opacity-70 mt-0.5">YouTube API, filtros e ganho</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Disc3 size={15} strokeWidth={2.4} />
                </span>
              </div>

              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="opacity-70">Cadastradas</span>
                <span className="font-bold tabular-nums">
                  {tracksData.counts.active} ativas · {tracksData.counts.jukeboxAllowed} Jukebox
                </span>
              </div>
            </div>

            <div className="flex h-10 border-t border-current/10 bg-current/5 shrink-0">
              <button
                type="button"
                onClick={(e) => handleOpenSection('tracks', e)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 text-xs font-bold opacity-80 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
              >
                <Disc3 size={13} className="text-accent shrink-0" />
                <span>Abrir Acervo</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleOpenSection('suggestions', e)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 text-xs font-bold opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Sparkles size={13} className="text-amber-400 shrink-0" />
                <span>Sugestões</span>
                {newSuggestionsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black tabular-nums leading-none">
                    {newSuggestionsCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div
            onClick={(e) => handleOpenSection('playlists', e)}
            className="surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-0.5 group cursor-pointer"
          >
            <div className="flex-1 p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-bold tracking-tight leading-snug">
                    Playlists
                  </h2>
                  <p className="text-xs opacity-70 mt-0.5">Seleções prontas para ativar</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <ListMusic size={15} strokeWidth={2.4} />
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="opacity-70 shrink-0">Em atividade</span>
                <span className="font-bold text-emerald-400 truncate text-right">
                  {conductorState?.activePlaylist?.name || `${playlistsData.playlists.length} criada(s)`}
                </span>
              </div>
            </div>

            <div className="flex h-10 border-t border-current/10 bg-current/5 shrink-0">
              <button
                type="button"
                onClick={(e) => handleOpenSection('playlists', e)}
                className="flex-1 flex items-center justify-between px-4 text-xs font-bold opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <span>Gerenciar Playlists ({playlistsData.playlists.length})</span>
                <ArrowUpRight size={14} className="text-emerald-400 shrink-0" />
              </button>
            </div>
          </div>

          <div className="surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden">
            <div className="flex-1 p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-bold tracking-tight leading-snug">
                    Intervenção Rápida
                  </h2>
                  <p className="text-xs opacity-70 mt-0.5">Troque a playlist ou fure a fila</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center shrink-0">
                  <Zap size={15} strokeWidth={2.4} />
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={activePlaylistId || ''}
                  disabled={
                    !controller.isConnected ||
                    readyPlaylists.length === 0 ||
                    controller.activatePlaylistMutation.isPending
                  }
                  onChange={(e) => {
                    if (e.target.value) handleQuickSwitchPlaylist(e.target.value, false);
                  }}
                  className="flex-1 min-w-0 h-8.5 px-3 rounded-xl bg-black/35 border border-white/15 text-xs font-bold outline-none focus:border-accent cursor-pointer disabled:opacity-40"
                >
                  <option value="" disabled>
                    {readyPlaylists.length === 0 ? 'Nenhuma playlist pronta' : 'Selecionar playlist...'}
                  </option>
                  {readyPlaylists.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.activeTracksCount})
                    </option>
                  ))}
                </select>

                {activePlaylistId && (
                  <button
                    type="button"
                    disabled={
                      !controller.isConnected ||
                      !djEnabled ||
                      controller.activatePlaylistMutation.isPending
                    }
                    onClick={() => handleQuickSwitchPlaylist(activePlaylistId, true)}
                    className="h-8.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-40"
                    title="Cortar e começar a tocar esta playlist agora"
                  >
                    <Play size={11} />
                    <span>Agora</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex h-10 border-t border-current/10 bg-current/5 shrink-0">
              <button
                type="button"
                disabled={!controller.isConnected || tracksData.counts.active === 0}
                onClick={() => setIsOverrideOpen(true)}
                className="flex-1 flex items-center justify-between px-4 text-xs font-bold opacity-85 hover:opacity-100 transition-opacity cursor-pointer disabled:opacity-40"
              >
                <span>Furar Fila · Buscar no Acervo</span>
                <Zap size={14} className="text-amber-400 shrink-0" />
              </button>
            </div>
          </div>
        </div>

        <div className="w-full flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 md:gap-4 pb-1">
          {controller.isLoading && !conductorState ? (
            <div className="lg:col-span-12 surface-glass rounded-3xl md:rounded-4xl flex flex-col items-center justify-center gap-3 py-12">
              <Loader2 size={28} className="animate-spin text-accent" />
              <span className="text-xs font-semibold opacity-65">Conectando à mesa do Maestro...</span>
            </div>
          ) : (
            <>
              <div className="lg:col-span-7 flex flex-col min-h-72 lg:min-h-0">
                <DjNowPlayingDeck
                  state={conductorState}
                  liveElapsedSec={controller.liveElapsedSec}
                  isConnected={controller.isConnected}
                  isMutating={controller.isMutating}
                  playMutation={controller.playMutation}
                  pauseMutation={controller.pauseMutation}
                  skipMutation={controller.skipMutation}
                  adjustGainMutation={controller.adjustGainMutation}
                  onError={(msg) => {
                    setLiveFeedback('');
                    setLiveError(msg);
                  }}
                />
              </div>

              <div className="lg:col-span-5 flex flex-col min-h-72 lg:min-h-0">
                <DjQueuePanel
                  queue={conductorState?.queue || []}
                  recentHistory={conductorState?.recentHistory || []}
                  isConnected={controller.isConnected}
                  vetoMutation={controller.vetoMutation}
                  onError={(msg) => {
                    setLiveFeedback('');
                    setLiveError(msg);
                  }}
                />
              </div>
            </>
          )}
        </div>
      </StageReveal>

      <DjQuickNav
        activeModule={activeModal?.id || null}
        onSwitch={handleQuickSwitch}
        newSuggestionsCount={newSuggestionsCount}
      />

      <div className="contents pointer-events-auto">
        {activeModal && (
          <DjSectionModal
            key={activeModal.id}
            sectionId={activeModal.id}
            originRect={activeModal.rect}
            onClose={() => setActiveModal(null)}
            rightMeta={getModalRightMeta()}
          >
            {activeModal.id === 'tracks' && <DjTracksTab />}
            {activeModal.id === 'playlists' && <DjPlaylistsTab />}
            {activeModal.id === 'suggestions' && <DjSuggestionsTab />}
          </DjSectionModal>
        )}

        {isOverrideOpen && (
          <DjQuickOverrideModal
            tracks={tracksData.tracks}
            isConnected={controller.isConnected}
            overrideMutation={controller.overrideMutation}
            onClose={() => setIsOverrideOpen(false)}
          />
        )}
      </div>
    </>
  );
}
