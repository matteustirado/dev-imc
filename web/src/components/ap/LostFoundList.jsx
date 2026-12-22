import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Glasses, IdCard, Loader2, Pencil, Search, X } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';

const FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'stored', label: 'Guardados' },
  { id: 'returned', label: 'Devolvidos' }
];
const normalize = (value) => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
const formatDate = (value) => value?.split('-').reverse().join('/') || 'Não informada';
const formatReturned = (value) => value ? new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'
}).format(new Date(value)) : '';

export function LostFoundList({
  items = [], isLoading, isError, onRetry, error, onEdit,
  onReturn, isReturnPending
}) {
  const ids = useId();
  const searchRef = useRef(null);
  const resultsRef = useRef(null);
  const confirmRef = useRef(null);
  const grab = useScrollGrab({ inner: '.lost-results', suppressWithoutOverflow: true });
  const filterGrab = useScrollGrab({ axis: 'x' });
  const [expanded, setExpanded] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const terms = normalize(search.trim()).split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (status !== 'all' && item.status !== status) return false;
      const fields = normalize([item.docName, item.docType, item.docNumber, item.objName, item.objColor, item.foundBy].filter(Boolean).join(' '));
      return terms.every((term) => fields.includes(term));
    });
  }, [items, status, search]);

  useEffect(() => {
    if (confirmation) confirmRef.current?.focus();
  }, [confirmation]);

  useEffect(() => {
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
  }, [status, search]);

  function toggle(id) {
    setExpanded((previous) => previous === id ? null : id);
    setConfirmation(null);
  }

  function ask(id) {
    setExpanded(id);
    setConfirmation(id);
  }

  function cancel(event) {
    setConfirmation(null);
    const parent = event.currentTarget.closest('.lost-card');
    parent?.querySelector('[aria-expanded]')?.focus({ preventScroll: true });
  }

  return (
    <section {...grab} className="lost-list" aria-label="Lista de achados">
      <div className="lost-controls">
        <select className="workspace-filter-select pos-input glass-select" aria-label="Status dos achados"
          value={status} onChange={(event) => { setStatus(event.target.value); setConfirmation(null); }}>
          {FILTERS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        <div {...filterGrab} className="lost-filters" role="group" aria-label="Status dos achados">
          {FILTERS.map(({ id, label }) => <button key={id} type="button" data-grab-option
            className="history-filter" aria-pressed={status === id}
            onClick={() => { setStatus(id); setConfirmation(null); }}>
            {label}
          </button>)}
        </div>
        <div className="history-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" ref={searchRef} className="history-search-input"
            aria-label="Buscar achados por nome, objeto ou documento" placeholder="Nome, objeto ou documento"
            value={search} onChange={(event) => setSearch(event.target.value)} />
          {search && <button type="button" className="history-clear" aria-label="Limpar busca"
            onClick={() => { setSearch(''); searchRef.current?.focus(); }}><X size={17} aria-hidden="true" /></button>}
        </div>
      </div>

      {error && <p className="lost-error" role="alert">{error}</p>}
      <p className="lost-count" role="status">{!isLoading && !isError && (
        filtered.length + (filtered.length === 1 ? ' resultado' : ' resultados')
      )}</p>

      <div className="lost-columns lost-list-head" aria-hidden="true">
        <span>Item</span><span>Tipo</span><span>Encontrado em</span><span>Ações</span>
      </div>

      <div ref={resultsRef} className="lost-results" tabIndex={filtered.length ? 0 : undefined}
        role="region" aria-label="Resultados de Achados e Perdidos">
        {isLoading ? <div className="history-state" role="status">
          <Loader2 size={24} className="motion-safe:animate-spin" aria-hidden="true" /> Carregando achados
        </div> : isError ? <div className="history-state" role="alert">
          <AlertCircle size={24} aria-hidden="true" /> Não foi possível carregar os achados.
          <button type="button" className="history-filter" onClick={() => onRetry()}>Tentar novamente</button>
        </div> : !filtered.length ? <div className="history-state">
          <Search size={24} aria-hidden="true" />
          <p>{search.trim() || status !== 'all' ? 'Nenhum item encontrado com esses filtros.' : 'Nenhum achado registrado.'}</p>
        </div> : <ul className="lost-rows">
          {filtered.map((item) => {
            const isDoc = item.type === 'document';
            const isReturned = item.status === 'returned';
            const isExpanded = expanded === item.id;
            const name = isDoc ? item.docName : item.objName;
            const kind = isDoc ? item.docType : 'Objeto';
            const detailsId = ids + item.id;
            return <li key={item.id} className="lost-card">
              <div className="lost-columns lost-row" onClick={(event) => {
                if (!event.target.closest('button')) toggle(item.id);
              }}>
                <button type="button" data-grab-option className="lost-item"
                  aria-expanded={isExpanded} aria-controls={detailsId} onClick={() => toggle(item.id)}>
                  <span className="lost-thumb">{item.imageBase64
                    ? <img src={item.imageBase64} alt="" loading="lazy" draggable={false} />
                    : isDoc ? <IdCard size={19} aria-hidden="true" /> : <Glasses size={19} aria-hidden="true" />}</span>
                  <span className="min-w-0">
                    <strong className="lost-ellipsis" title={name}>{name}</strong>
                    {!isDoc && <span className="lost-ellipsis lost-secondary" title={item.objColor}>{item.objColor}</span>}
                  </span>
                  <ChevronDown className="lost-chevron" size={15} aria-hidden="true" />
                </button>
                <span className="lost-secondary lost-kind-label" title={kind}>{kind}</span>
                <div className="lost-date">
                  <span className="tabular">{formatDate(item.dateFound)}</span>
                  <span className="lost-status" data-returned={isReturned}>{isReturned ? 'Devolvido' : 'Guardado'}</span>
                </div>
                {!isReturned && <div className="lost-actions">
                  <button type="button" className="lost-return" disabled={isReturnPending}
                    aria-label="Devolver" title="Devolver" onClick={() => ask(item.id)}>
                    <Check size={16} aria-hidden="true" /> <span>Devolver</span>
                  </button>
                  <button type="button" className="lost-icon" aria-label={'Editar ' + name} title="Editar" disabled={isReturnPending}
                    onClick={() => onEdit(item)}><Pencil size={16} aria-hidden="true" /></button>
                </div>}
              </div>


              <div id={detailsId} hidden={!isExpanded} className="lost-detail">
                {isExpanded && <>
                  {item.imageBase64 && <img src={item.imageBase64} alt={'Foto de ' + name} draggable={false} />}
                  <dl>
                    <div><dt>{isDoc ? 'Nome no documento' : 'Objeto'}</dt><dd>{name}</dd></div>
                    {isDoc && item.docNumber && <div><dt>Referência</dt><dd>{item.docNumber}</dd></div>}
                    {!isDoc && item.objColor && <div><dt>Cor e detalhes</dt><dd>{item.objColor}</dd></div>}
                    <div><dt>Quem encontrou</dt><dd>{item.foundBy || 'Não informado'}</dd></div>
                    <div><dt>Registrado por</dt><dd>{item.registeredByName || 'Não informado'}</dd></div>
                    {item.returnedAt && <div><dt>Devolvido em</dt><dd>{formatReturned(item.returnedAt)}</dd></div>}
                  </dl>
                  {confirmation === item.id && <div className="lost-confirm" role="group" aria-label="Confirmar ação"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); cancel(event); }
                    }}>
                    <p role="status">Confirma a devolução ao dono?</p>
                    <div>
                      <button type="button" ref={confirmRef} className="voucher-secondary" onClick={cancel}>Cancelar</button>
                      <button type="button" className="btn-primary" disabled={isReturnPending} onClick={(event) => {
                        cancel(event);
                        onReturn(item.id);
                      }}>Confirmar devolução</button>
                    </div>
                  </div>}
                </>}
              </div>
            </li>;
          })}
        </ul>}
      </div>
    </section>
  );
}
