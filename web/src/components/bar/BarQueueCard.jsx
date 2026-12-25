import { useRef, useEffect } from 'react';
import { Clock, AlertTriangle, User } from 'lucide-react';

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

  const clearClickTimer = () => {
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
  };

  const handleCardClick = () => {
    if (!isPrep) return;
    if (clickTimerRef.current) {
      clearClickTimer();
      return;
    }
    clickTimerRef.current = setTimeout(() => {
      clickTimerRef.current = null;
      onInspectRecipe(item);
    }, 230);
  };

  const handleCardDoubleClick = () => {
    clearClickTimer();
    onDeliver(item.id);
  };

  return (
    <article
      data-tutorial-zone="bar-item" role="button"
      tabIndex={0}
      aria-label={isPrep ? 'Abrir receita de ' + item.productName + '; Shift e Enter para entregar' : 'Entregar ' + item.productName}
      title={isPrep ? '1 clique: receita · 2 cliques: entrega' : '2 cliques: entrega'}
      onClick={handleCardClick}
      onDoubleClick={handleCardDoubleClick}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.repeat) return;
        event.preventDefault();
        clearClickTimer();
        if (isPrep && !event.shiftKey) onInspectRecipe(item);
        else onDeliver(item.id);
      }}
      className={`terminal-card relative rounded-[1.4rem] p-3.5 sm:p-4 lg:p-[1.125rem] flex flex-col gap-3.5 min-w-0 transition-colors select-none touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
        isUrgent
          ? 'border-l-[3px]! border-l-danger!'
          : isWarning
            ? 'border-l-[3px]! border-l-warning!'
            : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="terminal-card min-w-8 h-8 px-1.5 rounded-lg text-xs font-bold text-ink-muted grid place-items-center tabular-nums shrink-0">
            #{position}
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted truncate" title={item.category}>
            {item.category || (isPrep ? 'Preparo' : 'Pronto')}
          </span>
        </div>

        <span
          className={`px-2.5 py-1.5 rounded-full text-xs font-bold tabular-nums flex items-center gap-1.5 shrink-0 ${
            isUrgent
              ? 'bg-danger-soft text-danger'
              : isWarning
                ? 'bg-warning-soft text-warning'
                : 'text-ink-muted terminal-card'
          }`}
          aria-label={`Tempo na fila: ${formatElapsed(item.requestedAt, nowMs)}`}
        >
          <Clock size={13} />
          {formatElapsed(item.requestedAt, nowMs)}
        </span>
      </div>

      <div className="flex items-start gap-3 min-w-0">
        {item.imageBase64 && (
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 border border-solid-border bg-solid-panel">
            <img src={item.imageBase64} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="flex flex-col min-w-0 flex-1 gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg sm:text-xl font-bold text-ink leading-snug break-words min-w-0">
              {item.productName}
            </h3>
            <span className="px-2.5 h-8 rounded-lg bg-accent-soft text-accent font-bold text-base tabular-nums shrink-0 flex items-center">
              {item.quantity}x
            </span>
          </div>
          {item.note && (
            <span className="text-sm font-medium text-ink-muted break-words">
              {item.note}
            </span>
          )}
          {item.allergyAlert && (
            <span className="text-xs font-semibold text-warning flex items-start gap-1.5 break-words">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{item.allergyAlert}</span>
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-solid-border pt-3 mt-auto flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-sm font-semibold text-ink flex items-center gap-1.5 min-w-0" title={item.guestName}>
            <User size={15} className="text-ink-muted shrink-0" />
            <span className="truncate">{item.guestName}</span>
          </span>
          <span className="text-xs font-bold text-ink uppercase tracking-wide shrink-0 tabular-nums">
            {item.comandaCode}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted min-w-0">
          <span className="truncate" title={item.playerUuid}>
            UUID: {item.playerUuid}
          </span>
          {item.lockerNumber && (
            <span className="shrink-0 font-semibold">Arm. #{item.lockerNumber}</span>
          )}
        </div>
      </div>
    </article>
  );
}
