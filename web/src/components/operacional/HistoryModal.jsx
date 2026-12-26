import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, List, Loader2, Search, ShoppingCart, UserPlus, X } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { useOperationalHistory } from './useOperational';

const HISTORY_FILTERS = [
  { value: 'ALL', label: 'Todos', icon: List },
  { value: 'IN', label: 'Entradas', icon: UserPlus },
  { value: 'OUT', label: 'Saídas', icon: ShoppingCart }
];

export function HistoryModal({ onClose, isOverlay = false }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, {
    isOverlay,
    verticalInset: 0
  });
  const titleId = useId();
  const historyGrab = useScrollGrab({ inner: '.history-results' });
  const searchRef = useRef(null);
  const dismissRef = useRef(null);
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const { data, isLoading, isError, refetch } = useOperationalHistory({
    filter: historyFilter,
    search: searchQuery.trim()
  });
  const events = data?.events ?? [];
  const totalCount = data?.total ?? events.length;
  const hasFilter = historyFilter !== 'ALL' || Boolean(searchQuery.trim());

  useEffect(() => {
    const opener = document.activeElement;
    dismissRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const handleFocus = (event) => {
    if (event.key !== 'Tab') return;
    const controls = Array.from(modalRef.current?.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), [tabindex="0"]'
    ) ?? []).filter((el) => el.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey ? document.activeElement !== first : document.activeElement !== last) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  };

  const clearSearch = () => {
    setSearchQuery('');
    searchRef.current?.focus();
  };

  return (
    <div
      data-tutorial-card="history" ref={backdropRef}
      className={`operation-viewport fixed inset-0 pointer-events-auto ${isOverlay ? 'z-120' : 'z-50'}`}
      onClick={(event) => { if (event.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="operation-window relative w-full min-w-0"
        onKeyDown={handleFocus}
      >
        <div {...historyGrab} ref={contentRef} className="history-shell" style={{ opacity: 0 }}>
          <header className="operation-header history-header">
            <button ref={dismissRef} type="button" aria-label="Fechar histórico" onClick={triggerClose} className="operation-close cursor-pointer">
              <X size={18} strokeWidth={2.5} aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 id={titleId} className="operation-title">Histórico de Movimentação</h1>
              <p className="operation-subtitle">Entradas, saídas e retornos</p>
            </div>
          </header>

          <div className="history-controls">
            <div className="history-search">
              <Search size={18} aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                inputMode="search"
                autoComplete="off"
                aria-label="Buscar por comanda, armário ou nome"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Comanda, armário ou nome"
                className="history-search-input"
              />
              {searchQuery && (
                <button type="button" aria-label="Limpar busca" onClick={clearSearch} className="history-clear cursor-pointer">
                  <X size={17} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="history-filters" role="group" aria-label="Tipo de movimentação">
              {HISTORY_FILTERS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={historyFilter === value}
                  onClick={() => setHistoryFilter(value)}
                  className="history-filter cursor-pointer"
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <p className="history-count" role="status">
            {isLoading ? 'Carregando histórico…' : isError ? '' : `${totalCount} ${totalCount === 1 ? 'registro' : 'registros'}`}
          </p>

          <div className="operation-scroll history-results" tabIndex={events.length > 0 ? 0 : undefined} aria-label="Resultados do histórico">
            {isLoading ? (
              <div className="history-state">
                <Loader2 size={26} className="motion-safe:animate-spin" aria-hidden="true" />
              </div>
            ) : isError ? (
              <div className="history-state" role="alert">
                <AlertCircle size={24} aria-hidden="true" />
                <p>Não foi possível carregar o histórico.</p>
                <button type="button" onClick={() => refetch()} className="history-filter cursor-pointer">Tentar novamente</button>
              </div>
            ) : events.length === 0 ? (
              <div className="history-state">
                <Search size={24} aria-hidden="true" />
                <p>{hasFilter ? 'Nenhum registro encontrado.' : 'Ainda não há movimentações.'}</p>
              </div>
            ) : (
              <ul className="history-list" aria-label="Movimentações">
                {events.map((item) => (
                  <li key={item.id} className="history-row">
                    <div className="history-guest">
                      <span className="history-event" data-kind={item.type}>{item.label}</span>
                      <div className="min-w-0">
                        <p className="history-name" title={item.name}>{item.name}</p>
                        {item.lockerNumber && <p className="history-detail">Armário #{item.lockerNumber}</p>}
                      </div>
                    </div>
                    <div className="history-meta tabular">
                      <span className="font-bold">{item.comanda}</span>
                      <span className="history-detail">{item.time}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
