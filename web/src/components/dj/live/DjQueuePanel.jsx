import { useState } from 'react';
import {
  ListOrdered,
  History,
  Ban,
  Music2,
  AlertTriangle,
  Loader2
} from 'lucide-react';
import { formatDuration } from '../tracks/useDjTracks';
import { SOURCE_META } from './useDjController';

const HISTORY_STATUS_META = {
  PLAYED: { label: 'Tocada', cls: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' },
  SKIPPED: { label: 'Pulada', cls: 'bg-amber-500/15 border-amber-500/30 text-amber-400' },
  VETOED: { label: 'Vetada', cls: 'bg-danger-soft border-danger/35 text-danger' },
  FAILED: { label: 'Falhou', cls: 'bg-danger-soft border-danger/35 text-danger' }
};

function formatShortTime(iso) {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function DjQueuePanel({
  queue = [],
  recentHistory = [],
  isConnected,
  vetoMutation,
  onError
}) {
  const [view, setView] = useState('queue');
  const [vetoTarget, setVetoTarget] = useState(null);
  const [vetoReason, setVetoReason] = useState('');

  const handleConfirmVeto = () => {
    if (!vetoTarget) return;
    onError?.('');
    vetoMutation.mutate(
      {
        queueItemId: vetoTarget.id,
        reason: vetoReason.trim() || null
      },
      {
        onSuccess: () => {
          setVetoTarget(null);
          setVetoReason('');
        },
        onError: (err) => {
          onError?.(err.response?.data?.error || 'Erro ao vetar item da fila.');
        }
      }
    );
  };

  return (
    <div className="surface-glass rounded-3xl md:rounded-4xl p-5 md:p-6 flex flex-col gap-4 min-h-0 overflow-hidden relative">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 bg-black/25 p-1 rounded-2xl border border-white/10">
          <button
            type="button"
            onClick={() => setView('queue')}
            className={`h-8 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              view === 'queue' ? 'bg-accent text-white shadow-sm' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <ListOrdered size={13} />
            <span>Fila ({queue.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setView('history')}
            className={`h-8 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              view === 'history' ? 'bg-accent text-white shadow-sm' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <History size={13} />
            <span>Histórico</span>
          </button>
        </div>

        <span className="text-[10.5px] font-semibold opacity-60 hidden sm:inline">
          Override → Jukebox → Playlist
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2 pr-0.5">
        {view === 'queue' ? (
          queue.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-10 opacity-65">
              <ListOrdered size={24} />
              <strong className="text-xs font-bold">Fila de pedidos vazia</strong>
              <span className="text-[11px] max-w-xs">
                A playlist em atividade assume o piloto automático até entrar um Override do DJ ou pedido da Jukebox.
              </span>
            </div>
          ) : (
            queue.map((item, idx) => {
              const sourceMeta = SOURCE_META[item.source] || SOURCE_META.PLAYLIST;
              const track = item.track;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors shrink-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-5 text-center text-[11px] font-mono font-bold opacity-50 shrink-0">
                      {idx + 1}
                    </span>

                    {track?.thumbnailUrl ? (
                      <img
                        src={track.thumbnailUrl}
                        alt={track.title}
                        loading="lazy"
                        className="w-12 h-8 rounded-lg object-cover bg-black/40 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                        <Music2 size={13} className="opacity-60" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <strong className="text-xs font-bold block truncate">
                        {track?.title || 'Faixa removida'}
                      </strong>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-[11px] opacity-70 truncate max-w-36">
                          {track?.artist || '-'}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold uppercase shrink-0 ${sourceMeta.cls}`}>
                          {item.source === 'JUKEBOX' && item.requesterName
                            ? item.requesterName
                            : sourceMeta.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!isConnected || vetoMutation.isPending}
                    onClick={() => {
                      setVetoTarget(item);
                      setVetoReason('');
                    }}
                    className="h-8 px-2.5 rounded-xl bg-danger-soft text-danger hover:bg-danger hover:text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-40"
                    title="Vetar / remover da fila"
                  >
                    <Ban size={12} />
                    <span>Vetar</span>
                  </button>
                </div>
              );
            })
          )
        ) : recentHistory.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-10 opacity-65">
            <History size={24} />
            <span className="text-xs font-semibold">Nenhum histórico registrado ainda.</span>
          </div>
        ) : (
          recentHistory.map((item) => {
            const statusMeta = HISTORY_STATUS_META[item.status] || HISTORY_STATUS_META.PLAYED;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/5 border border-white/10 shrink-0"
              >
                <div className="min-w-0 flex-1">
                  <strong className="text-xs font-bold block truncate">
                    {item.track?.title || 'Faixa removida'}
                  </strong>
                  <span className="text-[11px] opacity-65 block truncate">
                    {item.track?.artist || '-'} · {formatDuration(item.track?.durationSec)} · {formatShortTime(item.finishedAt || item.createdAt)}
                  </span>
                </div>
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase shrink-0 ${statusMeta.cls}`}>
                  {statusMeta.label}
                </span>
              </div>
            );
          })
        )}
      </div>

      {vetoTarget && (
        <div
          className="fixed inset-0 z-130 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
          onClick={() => setVetoTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 max-w-md w-full flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-ink">Vetar música da fila?</h3>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                <strong>{vetoTarget.track?.artist} — {vetoTarget.track?.title}</strong> será removida da fila antes de tocar.
              </p>
            </div>

            {vetoTarget.source === 'JUKEBOX' && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>
                  Pedido de cliente: o item &ldquo;Pedido de Música&rdquo; vinculado na comanda será estornado automaticamente.
                </span>
              </div>
            )}

            <input
              type="text"
              maxLength={200}
              value={vetoReason}
              onChange={(e) => setVetoReason(e.target.value)}
              placeholder="Motivo do veto (opcional)..."
              className="pos-input h-10! text-xs!"
            />

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setVetoTarget(null)}
                className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!isConnected || vetoMutation.isPending}
                onClick={handleConfirmVeto}
                className="flex-1 h-10 rounded-xl bg-danger text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                {vetoMutation.isPending && <Loader2 size={13} className="animate-spin" />}
                <span>Confirmar Veto</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
