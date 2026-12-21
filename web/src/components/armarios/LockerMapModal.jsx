import { useState, useRef, useMemo, useEffect, useCallback, useId } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { OperationHeader } from '../common/OperationLayout';
import { useLockers, buildLockerColumns } from './useLockers';
import { LockerBoard, LockerLegend, LockerTile } from './LockerVisuals';

export function LockerMapModal({
  originRect,
  onClose,
  onSelectLocker,
  subtitle = 'Selecione um armário para alocar na comanda'
}) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, { verticalInset:0, fluid:true });
  const { state } = useLockers();
  const { tiers, lockers, isLoading } = state;
  const titleId = useId();
  const filtersGrab = useScrollGrab({ axis:'x' });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTier, setFilterTier] = useState('ALL');
  const [selectionError, setSelectionError] = useState('');
  const selecting = useRef(false);
  const scrollRef = useRef(null);
  const searchRef = useRef(null);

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

  const columns = useMemo(() => buildLockerColumns(lockers, tiers), [lockers, tiers]);
  const filterOptions = useMemo(() => ['ALL', ...tiers.map((t) => t.name)], [tiers]);
  const checkIsMatch = useCallback((locker) => {
    const tierName = tiers.find((t) => t.id === locker.tierId)?.name || locker.tierName || '?';
    if (filterTier !== 'ALL' && tierName !== filterTier) return false;
    const q = searchQuery.trim().toLowerCase();
    return !q || String(locker.number).toLowerCase().includes(q) || Boolean(locker.clientCode?.toLowerCase().includes(q));
  }, [tiers, filterTier, searchQuery]);
  const filtering = filterTier !== 'ALL' || Boolean(searchQuery.trim());
  const firstMatchingColumn = useMemo(() =>
    columns.findIndex((col) => col.rows.some((row) => row.items.some((locker) => checkIsMatch(locker))))
  , [columns, checkIsMatch]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!filtering || !scroll || firstMatchingColumn < 0) return;
    const first = scroll.querySelector('[data-locker-column]');
    const match = scroll.querySelectorAll('[data-locker-column]')[firstMatchingColumn];
    if (first && match) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      scroll.scrollTo({ left:match.offsetLeft - first.offsetLeft, behavior:reduced ? 'instant' : 'smooth' });
    }
  }, [filtering, firstMatchingColumn, searchQuery, filterTier]);

  const selectLocker = async (locker) => {
    if (locker.status !== 'AVAILABLE' || locker.reservedUntil || !onSelectLocker || selecting.current) return;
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
  };

  return (
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-70"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()} className="operation-window lockers-window relative w-full min-w-0"
      >
        <div ref={contentRef} className="operation-shell" style={{ opacity:0 }}>
          <OperationHeader titleId={titleId} title="Mapa de armários" subtitle={subtitle} onClose={triggerClose} />
          <div className="lockers-body no-scrollbar">
            <div className="lockers-stack">
              <div className="lockers-toolbar">
                <div {...filtersGrab} className="lockers-filter-list no-scrollbar" aria-label="Tamanhos de armário" role="group">
                  {filterOptions.map((tierName) => (
                    <button type="button" key={tierName} data-grab-option
                      className="lockers-pill" aria-pressed={filterTier === tierName}
                      onClick={() => setFilterTier(tierName)}
                    >
                      {tierName === 'ALL' ? 'Todos' : `Tam. ${tierName}`}
                    </button>
                  ))}
                </div>
                <div className="lockers-search">
                  <Search size={16} aria-hidden="true" />
                  <input type="search" ref={searchRef} value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Número ou comanda" aria-label="Buscar por número do armário ou comanda"
                  />
                  {searchQuery && <button type="button" aria-label="Limpar busca" onClick={() => {
                    setSearchQuery('');
                    searchRef.current?.focus();
                  }}><X size={16} aria-hidden="true" /></button>}
                </div>
              </div>
              {selectionError && <p role="alert" className="lockers-notice">{selectionError}</p>}
              {filtering && !isLoading && lockers.length > 0 && firstMatchingColumn < 0 && (
                <p role="status" className="lockers-notice">Nenhum armário corresponde à busca.</p>
              )}
              <LockerBoard columns={columns} scrollRef={scrollRef} renderLocker={!isLoading && lockers.length ? (locker, row) => (
                <LockerTile
                  key={locker.id}
                  locker={locker}
                  half={row.isHalfWidth}
                  tierName={tiers.find((t) => t.id === locker.tierId)?.name || locker.tierName || '?'}
                  dimmed={!checkIsMatch(locker)}
                  disabled={locker.status !== 'AVAILABLE' || Boolean(locker.reservedUntil) || !checkIsMatch(locker)}
                  showClientCode
                  onClick={() => selectLocker(locker)}
                />
              ) : null}>
                {isLoading ? <div className="flex items-center gap-2" role="status"><Loader2 size={20} className="animate-spin" />Carregando armários…</div>
                  : <div><strong>Nenhum armário cadastrado</strong><p className="mt-1 text-sm">Configure a malha na gestão de Armários.</p></div>}
              </LockerBoard>
              <LockerLegend />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
