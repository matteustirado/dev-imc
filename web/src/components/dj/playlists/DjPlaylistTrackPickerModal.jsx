import { useEffect, useMemo, useState } from 'react';
import { X, Search, Check, Music2, Loader2, AlertTriangle, Plus } from 'lucide-react';
import { formatDuration, useDjTracks } from '../tracks/useDjTracks';

export function DjPlaylistTrackPickerModal({
  playlist,
  onClose,
  addItemsMutation
}) {
  const { tracks, isLoading } = useDjTracks(true);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const existingIds = useMemo(
    () => new Set((playlist?.items || []).map((i) => i.trackId)),
    [playlist?.items]
  );

  const availableTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (t.status === 'ARCHIVED') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.youtubeId.toLowerCase().includes(q)
      );
    });
  }, [tracks, search]);

  const selectableFilteredIds = useMemo(
    () => availableTracks.filter((t) => !existingIds.has(t.id)).map((t) => t.id),
    [availableTracks, existingIds]
  );

  const toggleTrack = (trackId) => {
    if (existingIds.has(trackId)) return;
    setSelectedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      selectableFilteredIds.forEach((id) => next.add(id));
      return Array.from(next);
    });
  };

  const handleConfirm = () => {
    if (selectedIds.length === 0) return;
    setError('');
    addItemsMutation.mutate(
      { playlistId: playlist.id, trackIds: selectedIds },
      {
        onSuccess: () => onClose(),
        onError: (err) => setError(err.response?.data?.error || 'Erro ao adicionar músicas na playlist.')
      }
    );
  };

  return (
    <div
      className="fixed inset-0 z-120 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-solid border border-solid-border-strong rounded-4xl w-full max-w-2xl h-[82vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-solid-border flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink truncate">
              Adicionar Músicas · {playlist.name}
            </h2>
            <p className="text-[11px] text-ink-muted truncate">
              Selecione uma ou várias faixas do acervo para inserir nesta playlist.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-solid-panel border border-solid-border flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 border-b border-solid-border flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar no acervo por artista ou música..."
              className="pos-input pl-10! h-10! text-xs!"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={selectableFilteredIds.length === 0}
              onClick={handleSelectAllFiltered}
              className="h-10 px-3 rounded-xl bg-solid-panel border border-solid-border-strong text-[11px] font-bold text-ink hover:border-accent cursor-pointer disabled:opacity-40"
            >
              Marcar filtradas ({selectableFilteredIds.length})
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="h-10 px-3 rounded-xl bg-solid-panel border border-solid-border-strong text-[11px] font-bold text-ink-muted hover:text-ink cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2 shrink-0">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 flex flex-col gap-2">
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center py-12">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          ) : availableTracks.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 py-12 text-ink-muted text-center">
              <Music2 size={26} />
              <span className="text-xs font-semibold">Nenhuma música encontrada no acervo.</span>
            </div>
          ) : (
            availableTracks.map((track) => {
              const alreadyIn = existingIds.has(track.id);
              const isSelected = selectedIds.includes(track.id);
              return (
                <button
                  key={track.id}
                  type="button"
                  disabled={alreadyIn}
                  onClick={() => toggleTrack(track.id)}
                  className={`w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-2xl border transition-colors shrink-0 ${
                    alreadyIn
                      ? 'bg-solid-panel/50 border-solid-border opacity-50 cursor-not-allowed'
                      : isSelected
                        ? 'bg-accent/15 border-accent cursor-pointer'
                        : 'bg-solid-panel border-solid-border hover:border-accent/50 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        alreadyIn
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                          : isSelected
                            ? 'bg-accent border-accent text-white'
                            : 'border-solid-border-strong'
                      }`}
                    >
                      {(alreadyIn || isSelected) && <Check size={12} strokeWidth={3} />}
                    </div>

                    {track.thumbnailUrl ? (
                      <img
                        src={track.thumbnailUrl}
                        alt={track.title}
                        loading="lazy"
                        className="w-12 h-8 rounded-lg object-cover bg-black/40 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-8 rounded-lg bg-black/30 flex items-center justify-center shrink-0">
                        <Music2 size={14} className="opacity-60" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <strong className="text-xs font-bold text-ink block truncate">{track.title}</strong>
                      <span className="text-[11px] text-ink-muted block truncate">
                        {track.artist} · {formatDuration(track.durationSec)}
                      </span>
                    </div>
                  </div>

                  {alreadyIn ? (
                    <span className="text-[10px] font-bold uppercase text-emerald-400 px-2 py-0.5 rounded-md bg-emerald-500/10 shrink-0">
                      Na playlist
                    </span>
                  ) : track.status === 'UNAVAILABLE' ? (
                    <span className="text-[10px] font-bold uppercase text-amber-400 px-2 py-0.5 rounded-md bg-amber-500/10 shrink-0">
                      Indisponível
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <div className="px-6 py-4 border-t border-solid-border flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs font-semibold text-ink-muted">
            {selectedIds.length === 0
              ? 'Nenhuma música selecionada'
              : `${selectedIds.length} música(s) selecionada(s)`}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-bold text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0 || addItemsMutation.isPending}
              onClick={handleConfirm}
              className="btn-primary h-10! px-5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {addItemsMutation.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Plus size={14} />
              )}
              <span>Adicionar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
