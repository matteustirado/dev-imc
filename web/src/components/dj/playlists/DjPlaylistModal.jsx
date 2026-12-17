import { useEffect, useState } from 'react';
import { X, ListMusic, Shuffle, Loader2, AlertTriangle } from 'lucide-react';
import { PLAYLIST_COLORS } from './useDjPlaylists';

export function DjPlaylistModal({
  playlist = null,
  onClose,
  onSaved,
  createMutation,
  updateMutation
}) {
  const isEditing = Boolean(playlist);

  const [name, setName] = useState(playlist?.name || '');
  const [description, setDescription] = useState(playlist?.description || '');
  const [color, setColor] = useState(playlist?.color || PLAYLIST_COLORS[0]);
  const [shuffle, setShuffle] = useState(Boolean(playlist?.shuffle));
  const [isActive, setIsActive] = useState(playlist ? Boolean(playlist.isActive) : true);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Informe o nome da playlist.');
      return;
    }

    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      color,
      shuffle,
      ...(isEditing ? { isActive } : {})
    };

    if (isEditing) {
      updateMutation.mutate(
        { id: playlist.id, payload },
        {
          onSuccess: (data) => {
            onSaved?.(data.playlist);
            onClose();
          },
          onError: (err) => setError(err.response?.data?.error || 'Erro ao atualizar playlist.')
        }
      );
      return;
    }

    createMutation.mutate(payload, {
      onSuccess: (data) => {
        onSaved?.(data.playlist);
        onClose();
      },
      onError: (err) => setError(err.response?.data?.error || 'Erro ao criar playlist.')
    });
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div
      className="fixed inset-0 z-120 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-solid border border-solid-border-strong rounded-4xl w-full max-w-lg flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-solid-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
              style={{ backgroundColor: color }}
            >
              <ListMusic size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink truncate">
                {isEditing ? 'Editar Playlist' : 'Nova Playlist'}
              </h2>
              <p className="text-[11px] text-ink-muted truncate">
                Monte seleções prontas para colocar em atividade na casa.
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

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {error && (
            <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Nome da Playlist</label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Pop & Funk Noite, Lounge Diurno, Eletrônica..."
              className="pos-input font-semibold"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Descrição (opcional)</label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Clima, estilo ou orientação de quando ativar..."
              className="w-full rounded-2xl bg-solid-panel border border-solid-border-strong p-3 text-xs font-medium text-ink outline-none focus:border-accent resize-none"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-ink-muted">Cor de Identificação</label>
            <div className="flex items-center gap-2 flex-wrap">
              {PLAYLIST_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Cor ${hex}`}
                  className={`w-8 h-8 rounded-xl transition-transform cursor-pointer ${
                    color === hex ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-black/40' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Shuffle size={15} className="text-accent shrink-0" />
              <div className="min-w-0">
                <strong className="text-xs font-bold text-ink block">Ordem Aleatória (Shuffle)</strong>
                <span className="text-[10.5px] text-ink-muted block">
                  Embaralha as faixas em vez de seguir a ordem fixa.
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={shuffle}
              onClick={() => setShuffle((v) => !v)}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                shuffle ? 'bg-accent' : 'bg-white/15'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  shuffle ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {isEditing && (
            <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex items-center justify-between gap-3">
              <div className="min-w-0">
                <strong className="text-xs font-bold text-ink block">Playlist Habilitada</strong>
                <span className="text-[10.5px] text-ink-muted block">
                  Playlists desabilitadas não podem ser colocadas em atividade.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                onClick={() => setIsActive((v) => !v)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  isActive ? 'bg-accent' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    isActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-solid-border">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-bold text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="btn-primary h-10! px-5! rounded-xl! text-xs! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {isSaving && <Loader2 size={14} className="animate-spin" />}
              <span>{isEditing ? 'Salvar Alterações' : 'Criar Playlist'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
