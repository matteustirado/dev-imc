import { useMemo, useState } from 'react';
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
import { DjTrackModal } from './DjTrackModal';

const STATUS_META = {
  ACTIVE: { label: 'Ativa', cls: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' },
  UNAVAILABLE: { label: 'Indisponível', cls: 'bg-amber-500/15 border-amber-500/30 text-amber-400' },
  ARCHIVED: { label: 'Arquivada', cls: 'bg-white/10 border-white/15 text-white/60' }
};

export function DjTracksTab() {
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
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [jukeboxFilter, setJukeboxFilter] = useState('ALL');
  const [weekdayFilter, setWeekdayFilter] = useState('ALL');
  const [modalTrack, setModalTrack] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmDeleteTrack, setConfirmDeleteTrack] = useState(null);
  const [actionError, setActionError] = useState('');

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((track) => {
      if (statusFilter !== 'ALL' && track.status !== statusFilter) return false;
      if (jukeboxFilter === 'YES' && !track.allowInJukebox) return false;
      if (jukeboxFilter === 'NO' && track.allowInJukebox) return false;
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
  }, [tracks, search, statusFilter, jukeboxFilter, weekdayFilter]);

  const handleOpenCreate = () => {
    setModalTrack(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (track) => {
    setModalTrack(track);
    setIsModalOpen(true);
  };

  const handleToggleJukebox = (track) => {
    setActionError('');
    updateMutation.mutate(
      {
        id: track.id,
        payload: { allowInJukebox: !track.allowInJukebox }
      },
      {
        onError: (err) => setActionError(err.response?.data?.error || 'Erro ao alterar permissão na Jukebox.')
      }
    );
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

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
        <div className="surface-glass rounded-2xl p-4 flex flex-col gap-0.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-65">Total no Acervo</span>
          <strong className="text-xl font-black tabular-nums">{counts.total}</strong>
        </div>
        <div className="surface-glass rounded-2xl p-4 flex flex-col gap-0.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-65">Ativas</span>
          <strong className="text-xl font-black tabular-nums text-emerald-400">{counts.active}</strong>
        </div>
        <div className="surface-glass rounded-2xl p-4 flex flex-col gap-0.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-65">Liberadas Jukebox</span>
          <strong className="text-xl font-black tabular-nums text-accent">{counts.jukeboxAllowed}</strong>
        </div>
        <div className="surface-glass rounded-2xl p-4 flex flex-col gap-0.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-65">Indisponíveis</span>
          <strong className="text-xl font-black tabular-nums text-amber-400">{counts.unavailable}</strong>
        </div>
      </div>

      <div className="surface-glass rounded-3xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3 shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar em todo o acervo por artista, música ou ID do YouTube..."
            className="w-full h-11 pl-10 pr-4 rounded-2xl bg-black/30 border border-white/15 text-sm font-medium placeholder:opacity-50 outline-none focus:border-accent"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 px-3 rounded-2xl bg-black/30 border border-white/15 text-xs font-bold outline-none cursor-pointer"
          >
            <option value="ALL">Status: Todos</option>
            <option value="ACTIVE">Ativas</option>
            <option value="UNAVAILABLE">Indisponíveis</option>
            <option value="ARCHIVED">Arquivadas</option>
          </select>

          <select
            value={jukeboxFilter}
            onChange={(e) => setJukeboxFilter(e.target.value)}
            className="h-11 px-3 rounded-2xl bg-black/30 border border-white/15 text-xs font-bold outline-none cursor-pointer"
          >
            <option value="ALL">Jukebox: Todas</option>
            <option value="YES">Liberadas</option>
            <option value="NO">Bloqueadas</option>
          </select>

          <select
            value={weekdayFilter}
            onChange={(e) => setWeekdayFilter(e.target.value)}
            className="h-11 px-3 rounded-2xl bg-black/30 border border-white/15 text-xs font-bold outline-none cursor-pointer"
          >
            <option value="ALL">Dia: Todos</option>
            {DJ_WEEKDAYS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => refetch()}
            className="w-11 h-11 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center cursor-pointer"
            title="Atualizar acervo"
          >
            <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
          </button>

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

      <div className="flex-1 min-h-0 surface-glass rounded-3xl p-4 overflow-y-auto no-scrollbar flex flex-col gap-2">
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
                className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors shrink-0"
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
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase shrink-0 ${statusMeta.cls}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] opacity-70 mt-0.5">
                      <span className="font-semibold truncate">{track.artist}</span>
                      <span className="tabular-nums">{formatDuration(track.durationSec)}</span>
                      <span className="tabular-nums">{track.playCount} toques</span>
                      {track.manualGainDb !== 0 && (
                        <span className="inline-flex items-center gap-1 text-accent font-bold">
                          <Volume2 size={11} />
                          {track.manualGainDb > 0 ? `+${track.manualGainDb}` : track.manualGainDb} dB
                        </span>
                      )}
                      {track.playlistsCount > 0 && (
                        <span>{track.playlistsCount} playlist(s)</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleJukebox(track)}
                    className={`h-8 px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      track.allowInJukebox
                        ? 'bg-accent/15 border-accent/40 text-accent'
                        : 'bg-white/5 border-white/15 opacity-55 hover:opacity-100'
                    }`}
                    title="Alternar liberação na Jukebox"
                  >
                    <Radio size={12} />
                    <span className="hidden sm:inline">{track.allowInJukebox ? 'Jukebox ON' : 'Jukebox OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(track)}
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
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

      {isModalOpen && (
        <DjTrackModal
          track={modalTrack}
          onClose={() => setIsModalOpen(false)}
          inspectMutation={inspectMutation}
          createMutation={createMutation}
          updateMutation={updateMutation}
        />
      )}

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
