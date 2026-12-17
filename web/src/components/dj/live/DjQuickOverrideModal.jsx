import { useEffect, useMemo, useState } from 'react';
import { X, Search, Play, Plus, Music2, Loader2, AlertTriangle } from 'lucide-react';
import { formatDuration } from '../tracks/useDjTracks';

export function DjQuickOverrideModal({
  tracks = [],
  isConnected,
  overrideMutation,
  onClose
}) {
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (t.status !== 'ACTIVE') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.youtubeId.toLowerCase().includes(q)
      );
    });
  }, [tracks, search]);

  const handleDispatch = (trackId, playNow) => {
    setError('');
    overrideMutation.mutate(
      { trackId, playNow },
      {
        onSuccess: () => onClose(),
        onError: (err) => setError(err.response?.data?.error || 'Erro ao enviar faixa para o Maestro.')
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
        className="surface-solid border border-solid-border-strong rounded-4xl w-full max-w-2xl h-[80vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-solid-border flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink truncate">Furar Fila · Acervo Completo</h2>
            <p className="text-[11px] text-ink-muted truncate">
              Insira uma faixa como próxima da fila ou corte para tocar agora no telão.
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

        <div className="p-4 border-b border-solid-border shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar música ou artista no acervo..."
              className="pos-input pl-10! h-11! text-xs!"
            />
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2 shrink-0">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 flex flex-col gap-2">
          {activeTracks.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 py-12 text-ink-muted text-center">
              <Music2 size={26} />
              <span className="text-xs font-semibold">Nenhuma música ativa encontrada.</span>
            </div>
          ) : (
            activeTracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-solid-panel border border-solid-border hover:border-accent/50 transition-colors shrink-0"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {track.thumbnailUrl ? (
                    <img
                      src={track.thumbnailUrl}
                      alt={track.title}
                      loading="lazy"
                      className="w-14 h-9 rounded-xl object-cover bg-black/40 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-9 rounded-xl bg-black/30 flex items-center justify-center shrink-0">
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

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!isConnected || overrideMutation.isPending}
                    onClick={() => handleDispatch(track.id, false)}
                    className="h-9 px-3 rounded-xl bg-solid border border-solid-border-strong hover:border-accent text-[11px] font-bold text-ink flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    title="Colocar como próxima na fila"
                  >
                    {overrideMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                    <span>Na Fila</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isConnected || overrideMutation.isPending}
                    onClick={() => handleDispatch(track.id, true)}
                    className="btn-primary h-9! px-3! rounded-xl! text-[11px]! font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    title="Tocar agora no telão"
                  >
                    <Play size={12} />
                    <span>Agora</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
