import { useScrollGrab } from '../../../hooks/useScrollGrab';
import { useMemo, useState, useEffect, useContext } from 'react';
import {
  Search,
  Plus,
  Music2,
  Pencil,
  Trash2,
  Loader2,
  RefreshCw,
  Volume2,
  AlertTriangle,
  Radio
} from 'lucide-react';
import { DJ_WEEKDAYS, formatDuration, useDjTracks } from './useDjTracks';
import { DjSectionDetailContext } from '../DjSectionModal';
import { DjTrackModal } from './DjTrackModal';

const STATUS_META = {
  ACTIVE: { label: 'Ativa', cls: 'bg-emerald-500/15 border-emerald-500/30 text-success' },
  UNAVAILABLE: { label: 'Indisponível', cls: 'bg-amber-500/15 border-amber-500/30 text-warning' },
  ARCHIVED: { label: 'Arquivada', cls: 'bg-white/10 border-white/15 text-ink-muted' }
};

export function DjTracksTab() {
  const tracksDrag = useScrollGrab();
  const setDetail = useContext(DjSectionDetailContext);
  const {
    tracks,
    counts,
    isLoading,
    isFetching,
    refetch,
    inspectMutation,
    createMutation,
    updateMutation,
    deleteMutation
  } = useDjTracks(true);

  const [search, setSearch] = useState('');
  const [weekdayFilter, setWeekdayFilter] = useState('ALL');
  const [modalTrack, setModalTrack] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmDeleteTrack, setConfirmDeleteTrack] = useState(null);
  const [actionError, setActionError] = useState('');

  useEffect(()=>{if(!setDetail)return;setDetail(isModalOpen?{title:modalTrack?'Editar música':'Nova música',onBack:()=>setIsModalOpen(false)}:null);return()=>setDetail(null);},[isModalOpen,modalTrack,setDetail]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((track) => {
      if (weekdayFilter !== 'ALL') {
        const day = Number(weekdayFilter);
        if (Array.isArray(track.allowedWeekdays) && !track.allowedWeekdays.includes(day)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        track.artist.toLowerCase().includes(q) ||
        track.youtubeId.toLowerCase().includes(q)
      );
    });
  }, [tracks, search, weekdayFilter]);

  const handleOpenCreate = () => {
    setModalTrack(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (track) => {
    setModalTrack(track);
    setIsModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteTrack) return;
    setActionError('');
    deleteMutation.mutate(confirmDeleteTrack.id, {
      onSuccess: () => setConfirmDeleteTrack(null),
      onError: (err) => {
        setActionError(err.response?.data?.error || 'Erro ao excluir faixa.');
        setConfirmDeleteTrack(null);
      }
    });
  };

  if (isModalOpen) return <DjTrackModal track={modalTrack} onClose={() => setIsModalOpen(false)} inspectMutation={inspectMutation} createMutation={createMutation} updateMutation={updateMutation} />;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4">
      <div className="dj-library-toolbar surface-solid border border-solid-border rounded-3xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3 shrink-0">
        <div className="dj-library-filters flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={weekdayFilter}
            onChange={(e) => setWeekdayFilter(e.target.value)}
            aria-label="Filtrar por dia" className="pos-input glass-select h-11 text-xs font-bold"
          >
            <option value="ALL">Todos</option>
            {DJ_WEEKDAYS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
        <label className="dj-search"><Search size={16}/><input type="search" aria-label="Buscar música ou artista" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Música, artista ou ID..." /></label>
        <div className="dj-library-create">

          <button
            type="button"
            onClick={handleOpenCreate}
            className="btn-primary h-11! px-4! rounded-2xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            <span>Nova Música</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2 shrink-0">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div {...tracksDrag} className="dj-section-list flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-12">
            <Loader2 size={26} className="animate-spin text-accent" />
            <span className="text-xs font-semibold opacity-60">Carregando acervo de músicas...</span>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 py-12 opacity-65 text-center">
            <Music2 size={28} />
            <strong className="text-sm font-bold">
              {tracks.length === 0 ? 'Acervo ainda vazio' : 'Nenhuma faixa encontrada com os filtros atuais'}
            </strong>
            <span className="text-xs max-w-md">
              {tracks.length === 0
                ? 'Clique em "Nova Música" e cole uma URL do YouTube para começar a montar o acervo.'
                : 'Limpe a busca ou ajuste os filtros para visualizar outras faixas.'}
            </span>
          </div>
        ) : (
          filteredTracks.map((track) => {
            const statusMeta = STATUS_META[track.status] || STATUS_META.ACTIVE;
            return (
              <div
                key={track.id}
                className="dj-track-row list-card flex items-center justify-between gap-3 p-3 rounded-2xl transition-colors shrink-0"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {track.thumbnailUrl ? (
                    <img
                      src={track.thumbnailUrl}
                      alt={track.title}
                      loading="lazy"
                      className="w-16 h-10 rounded-xl object-cover bg-black/40 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <Music2 size={16} className="opacity-60" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <strong className="text-sm font-bold truncate">{track.title}</strong>
                      {track.status !== "ACTIVE" && <span className="text-xs text-warning">{statusMeta.label}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] opacity-70 mt-0.5">
                      <span className="font-semibold truncate">{track.artist}</span>
                      <span className="tabular-nums">{formatDuration(track.durationSec)}</span>
                      <span className="tabular-nums">{track.playCount} toques</span>

                      {track.playlistsCount > 0 && (
                        <span>{track.playlistsCount} playlist(s)</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(track)}
                    className="w-8 h-8 rounded-xl bg-solid-panel hover:bg-solid-border flex items-center justify-center cursor-pointer"
                    title="Editar faixa"
                  >
                    <Pencil size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTrack(track)}
                    className="w-8 h-8 rounded-xl bg-danger-soft text-danger hover:bg-danger hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                    title="Excluir faixa"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>


      {confirmDeleteTrack && (
        <div
          className="fixed inset-0 z-130 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
          onClick={() => setConfirmDeleteTrack(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 max-w-sm w-full flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-ink">Excluir música do acervo?</h3>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                <strong>{confirmDeleteTrack.artist} — {confirmDeleteTrack.title}</strong> será removida do acervo e das playlists vinculadas.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteTrack(null)}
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
