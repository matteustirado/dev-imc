import { LockKeyhole, Timer, Wrench } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import './lockers.css';

const labels = { available:'Livre', reserved:'Reservado', occupied:'Ocupado', maintenance:'Manutenção' };
const icons = { reserved:Timer, occupied:LockKeyhole, maintenance:Wrench };

export function LockerTile({ locker, tierName, half, dimmed, disabled, showClientCode, onClick }) {
  const state = locker.status === 'MAINTENANCE' ? 'maintenance'
    : locker.status === 'IN_USE' ? 'occupied'
    : locker.reservedUntil ? 'reserved' : 'available';
  const StatusIcon = icons[state];
  const secondary = showClientCode && state === 'occupied' && locker.clientCode
    ? locker.clientCode : state === 'available' ? tierName : labels[state];
  const description = `Armário ${locker.number}, ${labels[state]}${secondary && secondary !== labels[state] ? `, ${secondary}` : ''}`;

  return (
    <button
      type="button"
      className="lockers-tile"
      data-state={state}
      data-narrow={half || undefined}
      data-dimmed={dimmed || undefined}
      data-grab-option
      disabled={disabled}
      aria-label={description}
      title={description}
      onClick={onClick}
    >
      <span className="lockers-tile-number">{locker.number}</span>
      <span className="lockers-tile-detail">
        {StatusIcon && <StatusIcon size={13} aria-hidden="true" />}
        <span>{secondary}</span>
      </span>
    </button>
  );
}

export function LockerBoard({ columns, scrollRef, children, renderLocker }) {
  const grab = useScrollGrab({ axis:'x' });
  const rowCount = Math.max(1, ...columns.map((col) => col.rows.length));
  return (
    <div className="lockers-board surface-work" style={{ '--locker-rows': rowCount }}>
      <div className="lockers-scale" aria-hidden="true"><span>2 m</span><i /><span>0 m</span></div>
      {renderLocker ? (
        <div
          {...grab}
          ref={scrollRef}
          className="lockers-board-scroll no-scrollbar"
          tabIndex={0}
          role="region"
          aria-label="Malha física; deslize para ver as colunas"
        >
          {columns.map((col, index) => {
            const headroom = 195 - col.height;
            return (
              <div className="lockers-column" data-locker-column="" key={col.rows[0]?.id || index}>
                {headroom > 0 && <div className="lockers-headroom" style={{ flexGrow:headroom }} aria-hidden="true" />}
                {col.rows.map((row) => (
                  <div className="lockers-row" style={{ flexGrow:row.height }} key={row.id}>
                    {row.items.map((locker) => renderLocker(locker, row))}
                  </div>
                ))}
                <div className="lockers-floor" aria-hidden="true" />
              </div>
            );
          })}
        </div>
      ) : <div className="lockers-board-empty">{children}</div>}
    </div>
  );
}

export function LockerLegend() {
  return (
    <ul className="lockers-legend" aria-label="Estados dos armários">
      {Object.entries(labels).map(([state, label]) => (
        <li key={state}><span data-state={state} aria-hidden="true" />{label}</li>
      ))}
    </ul>
  );
}
