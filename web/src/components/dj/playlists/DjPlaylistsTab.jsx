import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  ListMusic,
  Play,
  CheckCircle2,
  Pencil,
  Trash2,
  Shuffle,
  Clock,
  Music2,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  Loader2,
  Search,
  Radio
} from 'lucide-react';
import { formatDuration } from '../tracks/useDjTracks';
import { formatTotalDuration, useDjPlaylists } from './useDjPlaylists';
import { DjPlaylistModal } from './DjPlaylistModal';
import { DjPlaylistTrackPickerModal } from './DjPlaylistTrackPickerModal';

export function DjPlaylistsTab() {
  const {
    playlists,
    activePlaylistId,
    isLoading,
    createMutation,
    updateMutation,
    deleteMutation,
    addItemsMutation,
    removeItemMutation,
    reorderMutation,
    activateMutation
  } = useDjPlaylists(true);

  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState('');
  const [playlistModal, setPlaylistModal] = useState({ open: false, playlist: null });
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackSuccess, setFeedbackSuccess] = useState('');

  useEffect(() => {
    if (playlists.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !playlists.some((p) => p.id === selectedId)) {
      const preferred = playlists.find((p) => p.id === activePlaylistId) || playlists[0];
      setSelectedId(preferred.id);
    }
  }, [playlists, selectedId, activePlaylistId]);

  const filteredPlaylists = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        String(p.description || '').toLowerCase().includes(q)
    );
  }, [playlists, search]);

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedId) || null,
    [playlists, selectedId]
  );

  const isSelectedInActivity = Boolean(
    selectedPlaylist && selectedPlaylist.id === activePlaylistId
  );

  const handleActivate = (playlist) => {
    setFeedbackError('');
    setFeedbackSuccess('');
    activateMutation.mutate(playlist.id, {
      onSuccess: () => {
        setFeedbackSuccess(`Playlist "${playlist.name}" colocada em atividade.`);
      },
      onError: (err) => {
        setFeedbackError(err.response?.data?.error || 'Não foi possível ativar esta playlist.');
      }
    });
  };

  const handleMoveItem = (index, direction) => {
    if (!selectedPlaylist) return;
    const targetIndex = index + direction;
    const items = selectedPlaylist.items || [];
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const ordered = items.map((i) => i.trackId);
    const [moved] = ordered.splice(index, 1);
    ordered.splice(targetIndex, 0, moved);

    setFeedbackError('');
    reorderMutation.mutate(
      { playlistId: selectedPlaylist.id, orderedTrackIds: ordered },
      {
        onError: (err) => setFeedbackError(err.response?.data?.error || 'Erro ao reordenar músicas.')
      }
    );
  };

  const handleRemoveItem = (trackId) => {
    if (!selectedPlaylist) return;
    setFeedbackError('');
    removeItemMutation.mutate(
      { playlistId: selectedPlaylist.id, trackId },
      {
        onError: (err) => setFeedbackError(err.response?.data?.error || 'Erro ao remover música.')
      }
    );
  };

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    setFeedbackError('');
    setFeedbackSuccess('');
    deleteMutation.mutate(confirmDelete.id, {
      onSuccess: () => {
        setConfirmDelete(null);
      },
      onError: (err) => {
        setFeedbackError(err.response?.data?.error || 'Erro ao excluir playlist.');
        setConfirmDelete(null);
      }
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {feedbackError && (
        <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2 shrink-0">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{feedbackError}</span>
        </div>
      )}

      {feedbackSuccess && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-bold flex items-center gap-2 shrink-0">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{feedbackSuccess}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 surface-glass rounded-3xl p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ListMusic size={16} className="text-accent shrink-0" />
              <strong className="text-sm font-bold truncate">
                Playlists ({playlists.length})
              </strong>
            </div>

            <button
              type="button"
              onClick={() => setPlaylistModal({ open: true, playlist: null })}
              className="btn-primary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus size={14} />
              <span>Nova</span>
            </button>
          </div>

          <div className="relative shrink-0">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar playlists..."
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-black/30 border border-white/15 text-xs font-medium placeholder:opacity-50 outline-none focus:border-accent"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
            {isLoading ? (
              <div className="flex-1 flex items-center justify-center py-10">
                <Loader2 size={22} className="animate-spin text-accent" />
              </div>
            ) : filteredPlaylists.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 py-10 opacity-65 text-center px-4">
                <ListMusic size={24} />
                <span className="text-xs font-semibold">
                  {playlists.length === 0
                    ? 'Nenhuma playlist criada ainda.'
                    : 'Nenhuma playlist corresponde ao filtro.'}
                </span>
              </div>
            ) : (
              filteredPlaylists.map((playlist) => {
                const isSelected = playlist.id === selectedId;
                const isLive = playlist.id === activePlaylistId;
                return (
                  <div
                    key={playlist.id}
                    onClick={() => {
                      setFeedbackError('');
                      setFeedbackSuccess('');
                      setSelectedId(playlist.id);
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-white/15 border-accent shadow-md'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                          style={{ backgroundColor: playlist.color }}
                        />
                        <strong className="text-sm font-bold truncate">{playlist.name}</strong>
                      </div>
                      {isLive && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0">
                          <Radio size={10} className="animate-pulse" /> Ativa
                        </span>
                      )}
                      {!isLive && !playlist.isActive && (
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold uppercase opacity-60 shrink-0">
                          Desativada
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px] opacity-70">
                      <span className="tabular-nums">
                        {playlist.activeTracksCount} {playlist.activeTracksCount === 1 ? 'música' : 'músicas'} · {formatTotalDuration(playlist.totalDurationSec)}
                      </span>
                      {playlist.shuffle && (
                        <span className="inline-flex items-center gap-1 text-accent font-bold">
                          <Shuffle size={11} /> Aleatória
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 surface-glass rounded-3xl p-5 flex flex-col gap-4 min-h-0 overflow-hidden">
          {!selectedPlaylist ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 opacity-70">
              <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center">
                <ListMusic size={26} />
              </div>
              <div>
                <h3 className="text-base font-bold">Crie sua primeira playlist</h3>
                <p className="text-xs opacity-75 mt-1 max-w-sm">
                  Agrupe faixas do acervo por clima ou estilo e clique em &ldquo;Colocar em Atividade&rdquo; quando quiser tocar na casa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlaylistModal({ open: true, playlist: null })}
                className="btn-primary h-10! px-5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={15} />
                <span>Criar Playlist</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-white/10 shrink-0">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg"
                    style={{ backgroundColor: selectedPlaylist.color }}
                  >
                    <ListMusic size={22} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-black tracking-tight truncate">
                        {selectedPlaylist.name}
                      </h2>
                      {isSelectedInActivity && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[10.5px] font-black uppercase tracking-wider flex items-center gap-1">
                          <Radio size={11} className="animate-pulse" /> Em Atividade
                        </span>
                      )}
                    </div>
                    {selectedPlaylist.description && (
                      <p className="text-xs opacity-70 mt-0.5 line-clamp-2">
                        {selectedPlaylist.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] opacity-70 mt-1.5">
                      <span className="flex items-center gap-1 tabular-nums">
                        <Music2 size={12} /> {selectedPlaylist.activeTracksCount} ativa(s)
                      </span>
                      <span className="flex items-center gap-1 tabular-nums">
                        <Clock size={12} /> {formatTotalDuration(selectedPlaylist.totalDurationSec)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Shuffle size={12} /> {selectedPlaylist.shuffle ? 'Ordem aleatória' : 'Ordem sequencial'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={
                      isSelectedInActivity ||
                      !selectedPlaylist.isActive ||
                      selectedPlaylist.activeTracksCount === 0 ||
                      activateMutation.isPending
                    }
                    onClick={() => handleActivate(selectedPlaylist)}
                    className={`h-10 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 ${
                      isSelectedInActivity
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 cursor-default'
                        : 'btn-primary h-10! px-4! rounded-xl!'
                    }`}
                  >
                    {activateMutation.isPending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isSelectedInActivity ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <Play size={14} />
                    )}
                    <span>{isSelectedInActivity ? 'Em Atividade' : 'Colocar em Atividade'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(true)}
                    className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus size={14} />
                    <span>Adicionar Músicas</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPlaylistModal({ open: true, playlist: selectedPlaylist })}
                    className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center cursor-pointer"
                    title="Editar playlist"
                  >
                    <Pencil size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDelete(selectedPlaylist)}
                    className="w-10 h-10 rounded-xl bg-danger-soft text-danger hover:bg-danger hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                    title="Excluir playlist"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {selectedPlaylist.unavailableTracksCount > 0 && (
                <div className="px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold flex items-center gap-2 shrink-0">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>
                    {selectedPlaylist.unavailableTracksCount} faixa(s) desta playlist está(ão) indisponível(is) ou arquivada(s) e será(ão) pulada(s) automaticamente na reprodução.
                  </span>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
                {selectedPlaylist.items.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center gap-2.5 py-10 opacity-65 text-center">
                    <Music2 size={26} />
                    <span className="text-xs font-semibold">
                      Esta playlist ainda não possui músicas.
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsPickerOpen(true)}
                      className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Selecionar do Acervo</span>
                    </button>
                  </div>
                ) : (
                  selectedPlaylist.items.map((item, idx) => {
                    const track = item.track;
                    if (!track) return null;
                    const isFirst = idx === 0;
                    const isLast = idx === selectedPlaylist.items.length - 1;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors shrink-0"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="w-6 text-center text-xs font-mono font-bold opacity-50 shrink-0">
                            {idx + 1}
                          </span>

                          {track.thumbnailUrl ? (
                            <img
                              src={track.thumbnailUrl}
                              alt={track.title}
                              loading="lazy"
                              className="w-14 h-9 rounded-xl object-cover bg-black/40 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                              <Music2 size={14} className="opacity-60" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <strong className="text-xs md:text-sm font-bold truncate">
                                {track.title}
                              </strong>
                              {track.status !== 'ACTIVE' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[9.5px] font-bold uppercase shrink-0">
                                  {track.status === 'UNAVAILABLE' ? 'Indisponível' : 'Arquivada'}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] opacity-70 block truncate">
                              {track.artist} · {formatDuration(track.durationSec)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isFirst || reorderMutation.isPending}
                            onClick={() => handleMoveItem(idx, -1)}
                            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer disabled:opacity-30"
                            title="Subir na ordem"
                          >
                            <ArrowUp size={13} />
                          </button>

                          <button
                            type="button"
                            disabled={isLast || reorderMutation.isPending}
                            onClick={() => handleMoveItem(idx, 1)}
                            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer disabled:opacity-30"
                            title="Descer na ordem"
                          >
                            <ArrowDown size={13} />
                          </button>

                          <button
                            type="button"
                            disabled={removeItemMutation.isPending}
                            onClick={() => handleRemoveItem(track.id)}
                            className="w-8 h-8 rounded-xl bg-danger-soft text-danger hover:bg-danger hover:text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 ml-1"
                            title="Remover da playlist"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {playlistModal.open && (
        <DjPlaylistModal
          playlist={playlistModal.playlist}
          onClose={() => setPlaylistModal({ open: false, playlist: null })}
          onSaved={(saved) => {
            if (saved?.id) setSelectedId(saved.id);
          }}
          createMutation={createMutation}
          updateMutation={updateMutation}
        />
      )}

      {isPickerOpen && selectedPlaylist && (
        <DjPlaylistTrackPickerModal
          playlist={selectedPlaylist}
          onClose={() => setIsPickerOpen(false)}
          addItemsMutation={addItemsMutation}
        />
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-130 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 max-w-sm w-full flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-ink">Excluir playlist?</h3>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                A playlist <strong>{confirmDelete.name}</strong> será removida. As músicas continuam intactas no acervo.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={handleConfirmDelete}
                className="flex-1 h-10 rounded-xl bg-danger text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
