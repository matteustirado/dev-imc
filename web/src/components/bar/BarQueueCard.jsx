import { useRef, useEffect } from 'react';
import { Clock, BookOpen, AlertTriangle, User } from 'lucide-react';

function formatElapsed(requestedAt, nowMs) {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(requestedAt).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function BarQueueCard({
  item,
  position,
  station,
  nowMs,
  onDeliver,
  onInspectRecipe
}) {
  const clickTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
  }, []);

  const elapsedMinutes = Math.max(0, Math.floor((nowMs - new Date(item.requestedAt).getTime()) / 60000));
  const isUrgent = elapsedMinutes >= 10;
  const isWarning = elapsedMinutes >= 5 && elapsedMinutes < 10;
  const isPrep = station === 'PREP';

  const handleCardClick = () => {
    if (!isPrep) return;
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
      return;
    }
    clickTimerRef.current = setTimeout(() => {
      clickTimerRef.current = null;
      onInspectRecipe(item);
    }, 230);
  };

  const handleCardDoubleClick = () => {
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    onDeliver(item.id);
  };

  return (
    <div
      onClick={handleCardClick}
      onDoubleClick={handleCardDoubleClick}
      className={`surface-solid rounded-3xl p-5 flex flex-col gap-4 border-2 transition-all duration-200 select-none cursor-pointer hover:scale-[1.01] active:scale-[0.98] shadow-lg ${
        isUrgent
          ? 'border-danger/60 bg-danger-soft/15'
          : isWarning
            ? 'border-warning/50'
            : 'border-solid-border-strong hover:border-accent/50'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-black text-ink-muted flex items-center justify-center tabular-nums">
            #{position}
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            {item.category || (isPrep ? 'Preparo' : 'Pronto')}
          </span>
        </div>

        <span
          className={`px-2.5 py-1 rounded-xl text-xs font-black tabular-nums flex items-center gap-1.5 border ${
            isUrgent
              ? 'bg-danger text-white border-danger'
              : isWarning
                ? 'bg-warning-soft text-warning border-warning/40'
                : 'bg-solid-panel text-ink-muted border-solid-border-strong'
          }`}
        >
          <Clock size={12} />
          {formatElapsed(item.requestedAt, nowMs)}
        </span>
      </div>

      <div className="flex items-start gap-3">
        {item.imageBase64 && (
          <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-solid-border-strong bg-solid-panel shadow-sm">
            <img src={item.imageBase64} alt={item.productName} className="w-full h-full object-cover" />
          </div>
        )}
        <div className="px-3 py-1.5 rounded-2xl bg-accent text-white font-black text-xl tabular-nums shrink-0 leading-none">
          {item.quantity}x
        </div>
        <div className="flex flex-col min-w-0 flex-1">
          <h3 className="text-lg font-black text-ink leading-snug wrap-break-word">
            {item.productName}
          </h3>
          {item.note && (
            <span className="text-xs font-semibold text-accent mt-1 wrap-break-word">
              {item.note}
            </span>
          )}
          {item.allergyAlert && (
            <span className="text-[11px] font-bold text-warning flex items-center gap-1 mt-1">
              <AlertTriangle size={12} className="shrink-0" /> Alerta de alergia
            </span>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-solid-panel border border-solid-border p-3.5 flex flex-col gap-1.5 mt-auto">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-ink flex items-center gap-1.5 truncate">
            <User size={14} className="text-accent shrink-0" />
            <span className="truncate">{item.guestName}</span>
          </span>
          <span className="text-xs font-black text-sky-500 uppercase tracking-wider shrink-0 tabular-nums">
            {item.comandaCode}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-ink-muted">
          <span className="truncate" title={item.playerUuid}>
            UUID: {item.playerUuid}
          </span>
          {item.lockerNumber && (
            <span className="shrink-0 font-sans font-bold">Arm. #{item.lockerNumber}</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted opacity-70">
          2x clique para entregar
        </span>

        {isPrep && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (clickTimerRef.current) {
                clearTimeout(clickTimerRef.current);
                clickTimerRef.current = null;
              }
              onInspectRecipe(item);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            className="h-9 px-3.5 rounded-xl bg-accent-soft text-accent hover:bg-accent hover:text-white border border-accent/25 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <BookOpen size={13} /> Detalhar
          </button>
        )}
      </div>
    </div>
  );
}