import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { ChevronDown, Search, X } from 'lucide-react';

export function OperationHeader({ titleId, title, subtitle, status, onClose }) {
  return (
    <header className="operation-header">
      <button type="button" aria-label="Fechar" className="btn-secondary operation-close" onClick={onClose}>
        <X size={18} strokeWidth={2.5} />
      </button>
      <div className="min-w-0 flex-1">
        <h1 id={titleId} className="operation-title">{title}</h1>
        <p className="operation-subtitle">{subtitle}</p>
      </div>
      {status && <span className="operation-status">{status}</span>}
      <ModuleChatButton />
    </header>
  );
}

export function OperationLayout({ children, renderSummary, summaryLabel, total, error, floatingAction = false }) {
  const summaryId = useId();
  const layoutGrab = useScrollGrab({ inner: '.operation-scroll' });
  const scrollRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [dock, setDock] = useState(null);

  return (
    <div {...layoutGrab} className="operation-layout" data-floating-action={floatingAction || undefined}>
      <div className="operation-scroll" ref={scrollRef}>
        <button
          type="button"
          className="operation-toggle"
          aria-controls={summaryId}
          aria-expanded={expanded}
          onClick={() => {
            if (!expanded && scrollRef.current) scrollRef.current.scrollTop = 0;
            setExpanded(!expanded);
          }}
        >
          <span>{summaryLabel}</span>
          <span className="operation-toggle-total tabular">{total}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        {error && !expanded && <p className="operation-mobile-error" role="alert">{error}</p>}
        <div className="operation-grid">
          <div className="operation-main">{children}</div>
          <section className="operation-aside" id={summaryId} aria-label={summaryLabel} data-expanded={expanded}>
            {renderSummary(dock)}
          </section>
        </div>
      </div>
      <div className="operation-dock" ref={setDock} />
    </div>
  );
}

export function OperationAction({ children, dock }) {
  return (
    <>
      <div className="operation-action-desktop">{children}</div>
      {dock && createPortal(children, dock)}
    </>
  );
}

export function OperationSearchToggle({ id, expanded, onToggle }) {
  return (
    <button
      type="button"
      className="operation-search-toggle"
      aria-expanded={expanded}
      aria-controls={id}
      aria-label="Buscar adicionais"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      <Search size={16} aria-hidden="true" />
    </button>
  );
}

export function OperationSearchField({ id, value, onChange }) {
  return (
    <div className="operation-search-field">
      <input
        id={id}
        className="pos-input"
        type="search"
        aria-label="Buscar adicionais"
        placeholder="Buscar adicionais..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus
      />
      {value && (
        <button type="button" className="operation-search-clear" aria-label="Limpar busca de adicionais" onClick={() => onChange('')}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
