import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { X, Search, Loader2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useLockers, buildLockerColumns } from './useLockers';

export function LockerMapModal({
  originRect,
  onClose,
  onSelectLocker,
  subtitle = 'Selecione um armário para alocar na comanda'
}) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state } = useLockers();
  const { tiers, lockers, isLoading } = state;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTier, setFilterTier] = useState('ALL');
  const [selectionError, setSelectionError] = useState('');
  const selecting = useRef(false);

  const scrollRef = useRef(null);
  const drag = useRef({ isDown: false, startX: 0, scrollLeft: 0 });

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [triggerClose]);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button, input')) return;
    drag.current.isDown = true;
    drag.current.startX = e.pageX - scrollRef.current.offsetLeft;
    drag.current.scrollLeft = scrollRef.current.scrollLeft;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - drag.current.startX) * 1.5;
    scrollRef.current.scrollLeft = drag.current.scrollLeft - walk;
  };

  const columns = useMemo(() => buildLockerColumns(lockers, tiers), [lockers, tiers]);

  const filterOptions = useMemo(() => {
    return ['ALL', ...tiers.map((t) => t.name)];
  }, [tiers]);

  const checkIsMatch = useCallback((locker) => {
    let match = true;
    const tierObj = tiers.find((t) => t.id === locker.tierId);
    const tierName = tierObj ? tierObj.name : (locker.tierName || '?');

    if (filterTier !== 'ALL' && tierName !== filterTier) match = false;

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const numMatch = locker.number.toLowerCase().includes(q);
      const codeMatch = locker.clientCode?.toLowerCase().includes(q);
      if (!numMatch && !codeMatch) match = false;
    }
    return match;
  }, [tiers, filterTier, searchQuery]);

  useEffect(() => {
    if (!scrollRef.current) return;
    const matchColIndex = columns.findIndex((col) => col.rows.some((row) => row.items.some((locker) => checkIsMatch(locker))));
    if (matchColIndex !== -1) {
      const scrollPos = matchColIndex * 110;
      scrollRef.current.scrollTo({ left: scrollPos, behavior: 'smooth' });
    }
  }, [columns, checkIsMatch]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-70 grid place-items-center p-2 sm:p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        role="dialog" aria-modal="true" aria-label="Mapa de Armários"
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[min(44rem,calc(100dvh-1rem))] rounded-2xl sm:rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.03)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-3 py-3 sm:px-8 sm:py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex min-w-0 items-center gap-2 sm:gap-5">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
              <div>
                <h1 className="text-xl font-bold tracking-tight leading-tight">Mapa de Armários</h1>
                <p className="text-xs opacity-60 mt-0.5">{subtitle}</p>
              </div>
            </div>

            <div className="hidden md:flex flex-col items-end">
              <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Visualização</span>
              <span className="text-sm font-bold text-accent tabular">Malha Operacional</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-2 pb-3 sm:p-8 sm:pb-4">

            <div className="bg-solid-panel rounded-3xl p-3 flex flex-wrap items-center justify-between gap-2 mb-2 sm:gap-4 sm:mb-6 shrink-0 shadow-sm border border-solid-border-strong">
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto no-scrollbar py-1">
                {filterOptions.map((tierName) => (
                  <button
                    key={tierName}
                    onClick={() => setFilterTier(tierName)}
                    className={`h-10 px-5 rounded-xl text-[13px] font-bold transition-all cursor-pointer border shrink-0 uppercase ${
                      filterTier === tierName
                        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                    }`}
                  >
                    {tierName === 'ALL' ? 'Todos' : `Tam. ${tierName}`}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72 shrink-0">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 opacity-40 text-ink" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por Nº ou Cód. Comanda..."
                  className="pos-input w-full h-10! rounded-xl! pl-10! pr-4! text-[13px] bg-(--color-solid-card)! border-(--color-solid-border-strong)!"
                />
              </div>
            </div>

            <div className="flex-1 bg-current/5 border border-current/10 rounded-2xl p-2 sm:rounded-3xl sm:p-6 overflow-hidden relative flex min-h-0">

              <div className="flex flex-col justify-between items-center w-8 border-r border-current/10 pr-3 shrink-0 h-full py-1">
                <span className="text-[10px] font-bold opacity-40">2m</span>
                <div className="flex-1 w-px bg-current/10 my-2 relative">
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 w-3 h-px bg-current/20"></div>
                </div>
                <span className="text-[10px] font-bold opacity-40">0m</span>
              </div>

              {isLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={28} className="animate-spin text-accent" />
                  <span className="text-xs font-semibold opacity-60">Carregando mapa de armários...</span>
                </div>
              ) : lockers.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-6">
                  <p className="text-sm font-bold text-ink">Nenhum armário cadastrado</p>
                  <p className="text-xs text-ink-muted">Configure os armários na Gestão de Armários para visualizar o mapa.</p>
                </div>
              ) : (
                <div
                  ref={scrollRef}
                  onPointerDown={handlePointerDown}
                  onPointerLeave={handlePointerLeave}
                  onPointerUp={handlePointerUp}
                  onPointerMove={handlePointerMove}
                  className="flex-1 overflow-x-auto overflow-y-hidden no-scrollbar flex items-stretch gap-3 px-4 cursor-grab active:cursor-grabbing"
                >
                  {columns.map((col, colIdx) => {
                    const emptySpaceAtTop = 200 - 5 - col.height;

                    return (
                      <div key={`col-${colIdx}`} className="flex flex-col gap-2.5 h-full shrink-0 w-25">

                        {emptySpaceAtTop > 0 && <div style={{ flex: `${emptySpaceAtTop} 1 0px` }} className="pointer-events-none w-full"></div>}

                        {col.rows.map((row) => (
                          <div key={row.id} style={{ flex: `${row.height} 1 0px` }} className="flex gap-2.5 w-full">

                            {row.items.map((locker) => {
                              const isReserved = Boolean(locker.reservedUntil);
                              const isAvailable = locker.status === 'AVAILABLE' && !isReserved;
                              const isOccupied = locker.status === 'IN_USE';
                              const isMaintenance = locker.status === 'MAINTENANCE';

                              const tierObj = tiers.find((t) => t.id === locker.tierId);
                              const tierName = tierObj ? tierObj.name : (locker.tierName || '?');

                              const isMatch = checkIsMatch(locker);

                              let statusColors = 'bg-[var(--color-solid-card)] border-[var(--color-solid-border-strong)] text-[var(--color-ink)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] shadow-sm';
                              if (isReserved) statusColors = 'bg-amber-500/15 border-amber-500/50 text-ink cursor-not-allowed';
                              if (isOccupied) statusColors = 'bg-danger border-danger text-white cursor-not-allowed shadow-sm opacity-95';
                              if (isMaintenance) statusColors = 'bg-[var(--color-solid-panel)] border-dashed border-[var(--color-solid-border-strong)] opacity-50 text-[var(--color-ink-muted)] cursor-not-allowed shadow-none';

                              const visibilityClass = isMatch ? '' : 'opacity-15 grayscale pointer-events-none';

                              return (
                                <button
                                  key={locker.id}
                                  onClick={async () => {
                                    if (!isAvailable || !onSelectLocker || selecting.current) return;
                                    selecting.current = true;
                                    setSelectionError('');
                                    try {
                                      if (await onSelectLocker(locker) === false) {
                                        setSelectionError('Não foi possível reservar. Confira se o armário ainda está livre.');
                                      } else {
                                        triggerClose();
                                      }
                                    } finally {
                                      selecting.current = false;
                                    }
                                  }}
                                  aria-label={isReserved ? `Armário #${locker.number} reservado` : undefined}
                                  disabled={!isAvailable}
                                  className={`h-full flex-1 rounded-sm flex items-center justify-center gap-1 border transition-all overflow-hidden ${isAvailable ? 'cursor-pointer hover:scale-[1.03] active:scale-95' : ''} ${statusColors} ${visibilityClass}`}
                                >
                                  {isReserved ? (
                                    <span className="px-1 text-[10px] font-bold">{locker.number} · Reservado</span>
                                  ) : isOccupied && locker.clientCode ? (
                                    <div className="flex items-center justify-center w-full px-0.5 text-white font-bold text-[9px] tracking-tighter whitespace-nowrap">
                                      <span className="truncate">{locker.clientCode}</span>
                                    </div>
                                  ) : (
                                    <div className={`flex items-center justify-center gap-0.5 ${row.isHalfWidth ? 'flex-col text-[9px]' : 'flex-row text-[11px]'}`}>
                                      <span className={`font-bold tabular-nums leading-none ${isMaintenance ? 'line-through' : ''}`}>{locker.number}</span>
                                      {!row.isHalfWidth && <span className={`font-bold opacity-40 leading-none ${isOccupied ? 'text-white' : ''}`}>-</span>}
                                      <span className={`font-black uppercase leading-none ${!isOccupied && !isMaintenance ? 'text-accent' : ''} ${isMaintenance ? 'line-through' : ''}`}>{tierName}</span>
                                    </div>
                                  )}
                                </button>
                              );
                            })}

                          </div>
                        ))}

                        <div style={{ flex: '5 1 0px' }} className="pointer-events-none w-full border-t border-solid-border-strong/20 mt-1 opacity-50"></div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="absolute top-0 right-0 bottom-0 w-16 bg-linear-to-l from-solid via-solid/80 to-transparent pointer-events-none rounded-r-3xl z-10 backdrop-blur-[2px] mask-[linear-gradient(to_left,black_20%,transparent_100%)]"></div>
            </div>

            {selectionError && <p role="alert" className="text-sm text-ink">{selectionError}</p>}
            <div className="flex items-center flex-wrap justify-center gap-x-5 gap-y-2 pt-1 shrink-0">
              <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><div className="w-3 h-3 rounded-xs bg-solid-card border border-solid-border-strong"></div> Livre</span>
              <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><span className="size-3 rounded-xs border border-amber-500/50 bg-amber-500/15" /> Reservado</span>
              <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><div className="w-3 h-3 rounded-xs bg-danger border border-danger shadow-sm"></div> Ocupado</span>
              <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><div className="w-3 h-3 rounded-xs bg-solid-panel border border-dashed border-solid-border-strong"></div> Manutenção</span>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}