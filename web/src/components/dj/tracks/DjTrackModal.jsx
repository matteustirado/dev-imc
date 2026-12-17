import { useEffect, useState } from 'react';
import {
  X,
  Search,
  Loader2,
  AlertTriangle,
  Music2,
  Volume2,
  Calendar,
  ExternalLink
} from 'lucide-react';
import { DJ_WEEKDAYS, formatDuration } from './useDjTracks';

export function DjTrackModal({
  track = null,
  onClose,
  inspectMutation,
  createMutation,
  updateMutation
}) {
  const isEditing = Boolean(track);

  const [youtubeUrl, setYoutubeUrl] = useState(track?.youtubeUrl || '');
  const [title, setTitle] = useState(track?.title || '');
  const [artist, setArtist] = useState(track?.artist || '');
  const [thumbnailUrl, setThumbnailUrl] = useState(track?.thumbnailUrl || null);
  const [durationSec, setDurationSec] = useState(track?.durationSec || 0);
  const [manualGainDb, setManualGainDb] = useState(Number(track?.manualGainDb ?? 0));
  const [status, setStatus] = useState(track?.status || 'ACTIVE');
  const [allowInJukebox, setAllowInJukebox] = useState(track ? Boolean(track.allowInJukebox) : true);
  const [allowedWeekdays, setAllowedWeekdays] = useState(
    Array.isArray(track?.allowedWeekdays) ? track.allowedWeekdays : []
  );
  const [startsOn, setStartsOn] = useState(track?.startsOn || '');
  const [endsOn, setEndsOn] = useState(track?.endsOn || '');

  const [warnings, setWarnings] = useState([]);
  const [alreadyExists, setAlreadyExists] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleInspect = () => {
    const clean = youtubeUrl.trim();
    if (!clean) return;
    setError('');
    setWarnings([]);
    setAlreadyExists(false);

    inspectMutation.mutate(clean, {
      onSuccess: (data) => {
        const meta = data.metadata;
        setYoutubeUrl(meta.youtubeUrl);
        setTitle(meta.title);
        setArtist(meta.artist);
        setThumbnailUrl(meta.thumbnailUrl);
        setDurationSec(meta.durationSec);
        setWarnings(meta.warnings || []);
        setAlreadyExists(Boolean(data.alreadyExists));
        if (data.alreadyExists) {
          setError('Este vídeo já existe no acervo desta unidade.');
        }
      },
      onError: (err) => {
        setError(err.response?.data?.error || 'Não foi possível buscar os dados do vídeo.');
      }
    });
  };

  const toggleWeekday = (dayValue) => {
    setAllowedWeekdays((prev) =>
      prev.includes(dayValue) ? prev.filter((d) => d !== dayValue) : [...prev, dayValue].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim() || !artist.trim()) {
      setError('Preencha artista e título da música.');
      return;
    }

    const normalizedWeekdays =
      allowedWeekdays.length === 0 || allowedWeekdays.length === 7 ? null : allowedWeekdays;

    if (isEditing) {
      updateMutation.mutate(
        {
          id: track.id,
          payload: {
            title: title.trim(),
            artist: artist.trim(),
            status,
            manualGainDb: Number(manualGainDb),
            allowInJukebox,
            allowedWeekdays: normalizedWeekdays,
            startsOn: startsOn || null,
            endsOn: endsOn || null
          }
        },
        {
          onSuccess: () => onClose(),
          onError: (err) => setError(err.response?.data?.error || 'Erro ao atualizar música.')
        }
      );
      return;
    }

    if (!youtubeUrl.trim()) {
      setError('Informe a URL do YouTube.');
      return;
    }

    createMutation.mutate(
      {
        youtubeUrl: youtubeUrl.trim(),
        title: title.trim(),
        artist: artist.trim(),
        thumbnailUrl: thumbnailUrl || null,
        durationSec: durationSec > 0 ? durationSec : undefined,
        manualGainDb: Number(manualGainDb),
        allowInJukebox,
        allowedWeekdays: normalizedWeekdays,
        startsOn: startsOn || null,
        endsOn: endsOn || null
      },
      {
        onSuccess: () => onClose(),
        onError: (err) => setError(err.response?.data?.error || 'Erro ao cadastrar música.')
      }
    );
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div
      className="fixed inset-0 z-120 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-solid border border-solid-border-strong rounded-4xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-solid-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Music2 size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink truncate">
                {isEditing ? 'Editar Faixa do Acervo' : 'Adicionar Música via YouTube'}
              </h2>
              <p className="text-[11px] text-ink-muted truncate">
                Metadados via YouTube Data API v3 · Ganho aplicado no Electron
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-solid-panel border border-solid-border flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-5">
          {!isEditing && (
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-ink-muted">URL ou ID do YouTube</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInspect();
                    }
                  }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="pos-input flex-1 font-medium"
                />
                <button
                  type="button"
                  disabled={!youtubeUrl.trim() || inspectMutation.isPending}
                  onClick={handleInspect}
                  className="btn-primary h-11! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40"
                >
                  {inspectMutation.isPending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Search size={14} />
                  )}
                  <span>Buscar</span>
                </button>
              </div>
            </div>
          )}

          {thumbnailUrl && (
            <div className="flex items-center gap-4 p-3 rounded-2xl bg-solid-panel border border-solid-border">
              <img
                src={thumbnailUrl}
                alt={title || 'Capa do vídeo'}
                className="w-28 h-16 rounded-xl object-cover bg-black/40 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <strong className="text-xs font-bold text-ink block truncate">{title || 'Sem título'}</strong>
                <span className="text-[11px] text-ink-muted block truncate">{artist || 'Sem artista'}</span>
                <div className="flex items-center gap-3 mt-1 text-[11px] font-semibold text-ink-muted">
                  <span>Duração: <strong className="text-ink tabular-nums">{formatDuration(durationSec)}</strong></span>
                  {track?.loudnessDb !== null && track?.loudnessDb !== undefined && (
                    <span>YouTube LUFS: <strong className="text-ink tabular-nums">{track.loudnessDb} dB</strong></span>
                  )}
                  <a
                    href={youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline inline-flex items-center gap-1"
                  >
                    YouTube <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold flex flex-col gap-1">
              {warnings.map((w, idx) => (
                <span key={idx}>• {w}</span>
              ))}
            </div>
          )}

          {error && (
            <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Artista</label>
              <input
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Ex: Dua Lipa"
                className="pos-input font-semibold"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Título da Música</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Houdini"
                className="pos-input font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-bold text-ink">
                <span className="flex items-center gap-1.5">
                  <Volume2 size={14} className="text-accent" /> Ajuste Fino de Ganho
                </span>
                <span className="font-mono text-accent">
                  {manualGainDb > 0 ? `+${manualGainDb}` : manualGainDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-6}
                max={6}
                step={0.5}
                value={manualGainDb}
                onChange={(e) => setManualGainDb(Number(e.target.value))}
                className="w-full accent-accent cursor-pointer"
              />
              <span className="text-[10.5px] text-ink-muted">
                Somado ao nivelamento fixo automático do Electron. Deixe 0 dB por padrão.
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <strong className="text-xs font-bold text-ink block">Liberar na Jukebox</strong>
                  <span className="text-[10.5px] text-ink-muted">Permite que clientes peçam esta faixa.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowInJukebox}
                  onClick={() => setAllowInJukebox((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                    allowInJukebox ? 'bg-accent' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      allowInJukebox ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {isEditing && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-solid-border">
                  <span className="text-xs font-semibold text-ink-muted">Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-8 px-2.5 rounded-lg bg-solid border border-solid-border-strong text-xs font-bold text-ink outline-none"
                  >
                    <option value="ACTIVE">Ativa</option>
                    <option value="UNAVAILABLE">Indisponível</option>
                    <option value="ARCHIVED">Arquivada</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                <Calendar size={14} className="text-accent" /> Dias Permitidos (opcional)
              </span>
              <span className="text-[10.5px] text-ink-muted">
                {allowedWeekdays.length === 0 || allowedWeekdays.length === 7
                  ? 'Todos os dias'
                  : `${allowedWeekdays.length} dia(s) selecionado(s)`}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DJ_WEEKDAYS.map((day) => {
                const active = allowedWeekdays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleWeekday(day.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent text-white border-accent'
                        : 'bg-solid border-solid-border-strong text-ink-muted hover:text-ink'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-ink-muted">Válida a partir de</label>
                <input
                  type="date"
                  value={startsOn}
                  onChange={(e) => setStartsOn(e.target.value)}
                  className="pos-input h-9! text-xs!"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-ink-muted">Expira em</label>
                <input
                  type="date"
                  value={endsOn}
                  onChange={(e) => setEndsOn(e.target.value)}
                  className="pos-input h-9! text-xs!"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-solid-border">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-5 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-bold text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || (!isEditing && alreadyExists)}
              className="btn-primary h-11! px-6! rounded-xl! text-xs! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {isSaving && <Loader2 size={14} className="animate-spin" />}
              <span>{isEditing ? 'Salvar Alterações' : 'Cadastrar no Acervo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
