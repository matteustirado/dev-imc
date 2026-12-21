import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, X } from 'lucide-react';
import { api } from '../../services/api';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { guestBlockSearch } from './guestBlockSearch';

const formatDate = (value) => value ? new Date(value).toLocaleString('pt-BR', {
  dateStyle: 'short', timeStyle: 'short'
}) : '—';

function GuestBlockDetails({ id }) {
  const detail = useQuery({
    queryKey: ['guest-blocks', 'detail', id],
    queryFn: async ({ signal }) => (await api.get('/client-blocks/guests/' + id, { signal })).data,
    retry: false, gcTime: 0
  });
  if (detail.isPending) return <p role="status" className="text-xs text-work-muted">Consultando bloqueio…</p>;
  if (detail.isError) return <p role="alert" className="text-xs text-danger">Não foi possível consultar este bloqueio.</p>;
  return <dl className="grid min-w-0 gap-1 text-xs text-work-muted">
    <div><dt className="inline font-semibold">Comanda da ocorrência: </dt><dd className="inline">{detail.data.comandaCode || '—'}</dd></div>
    <div><dt className="inline font-semibold">Ocorrência: </dt><dd className="inline">{formatDate(detail.data.occurredAt)}</dd></div>
    <div><dt className="inline font-semibold">Bloqueio aprovado em: </dt><dd className="inline">{formatDate(detail.data.blockedAt)}</dd></div>
    <div><dt className="inline font-semibold">Válido até: </dt><dd className="inline">{detail.data.blockExpiresAt ? formatDate(detail.data.blockExpiresAt) : 'Indeterminado'}</dd></div>
    {detail.data.reason && <div className="wrap-anywhere"><dt className="inline font-semibold">Motivo: </dt><dd className="inline">{detail.data.reason}</dd></div>}
  </dl>;
}

function GuestBlockRow({ item, open, onToggle, fullRow = false }) {
  const detailId = useId();
  if (fullRow) return <li className="guest-matches-row">
    <button type="button" data-grab-option aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
      <span className="truncate" title={item.name}>{item.name}</span>
      <span>{open ? 'Ocultar' : 'Ver bloqueio'}</span>
    </button>
    <div id={detailId} hidden={!open}>{open && <GuestBlockDetails id={item.id} />}</div>
  </li>;
  return <li className="grid min-w-0 gap-1 rounded-xl border border-solid-border bg-current/5 px-2.5 py-1.5">
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="truncate text-sm font-semibold" title={item.name}>{item.name}</span>
      <button type="button" className="btn-secondary shrink-0 min-h-10!" aria-expanded={open} aria-controls={detailId}
        onClick={onToggle}>{open ? 'Ocultar bloqueio' : 'Ver bloqueio'}</button>
    </div>
    <div id={detailId} hidden={!open}>{open && <GuestBlockDetails id={item.id} />}</div>
  </li>;
}

function GuestBlockMatches({ items, hasNext, anchorRef }) {
  const panelId = useId();
  const fieldRef = useRef(null);
  const panelRef = useRef(null);
  const grab = useScrollGrab();
  const [open, setOpen] = useState(true);
  const [openId, setOpenId] = useState(null);
  const nativePopover = typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function';

  function close(restoreFocus = false) {
    setOpen(false);
    setOpenId(null);
    if (restoreFocus) anchorRef?.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = anchorRef?.current ?? fieldRef.current;
    const panel = panelRef.current;
    const viewport = window.visualViewport;
    function position() {
      const rect = anchor.getBoundingClientRect();
      if (!nativePopover) {
        panel.style.width = rect.width + 'px';
        panel.style.left = (rect.left - fieldRef.current.getBoundingClientRect().left) + 'px';
        return;
      }
      const x = viewport?.offsetLeft ?? 0;
      const y = viewport?.offsetTop ?? 0;
      const viewWidth = viewport?.width ?? window.innerWidth;
      const viewHeight = viewport?.height ?? window.innerHeight;
      const width = Math.max(0, Math.min(rect.width, viewWidth - 16));
      const left = Math.max(x + 8, Math.min(rect.left, x + viewWidth - width - 8));
      const below = Math.max(0, y + viewHeight - rect.bottom - 14);
      const above = Math.max(0, rect.top - y - 14);
      const useAbove = below < 170 && above > below;
      Object.assign(panel.style, {
        left: left + 'px', width: width + 'px',
        top: useAbove ? 'auto' : (rect.bottom + 6) + 'px',
        bottom: useAbove ? (window.innerHeight - rect.top + 6) + 'px' : 'auto',
        maxHeight: Math.min(300, useAbove ? above : below) + 'px'
      });
    }
    position();
    if (nativePopover) panel.showPopover();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    viewport?.addEventListener('resize', position);
    return () => {
      if (nativePopover && panel.matches(':popover-open')) panel.hidePopover();
      observer.disconnect();
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
      viewport?.removeEventListener('resize', position);
    };
  }, [open, nativePopover, anchorRef]);

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (event.target !== anchorRef?.current && !fieldRef.current?.contains(event.target)) close();
    }
    function escape(event) {
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open, anchorRef]);

  if (!open) return null;
  return <div ref={fieldRef} className="guest-matches-field" data-guest-matches-open="">
    <section ref={panelRef} id={panelId} popover={nativePopover ? 'manual' : undefined}
      className="guest-matches-popover" aria-label="Possíveis correspondências" {...grab}>
      <div className="guest-matches-header">
        <h3><ShieldAlert size={15} aria-hidden="true" /> Possíveis correspondências</h3>
        <span className="guest-matches-count">{items.length}{hasNext ? '+' : ''}</span>
        <button type="button" className="guest-matches-dismiss" aria-label="Fechar correspondências" onClick={() => close(true)}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <p className="mb-2 text-xs text-work-muted">Nome igual não confirma a identidade.</p>
      <ul className="grid min-w-0 gap-1.5">
        {items.map((item) => <GuestBlockRow key={item.id} item={item} open={item.id === openId} fullRow
          onToggle={() => setOpenId((current) => current === item.id ? null : item.id)} />)}
      </ul>
      {hasNext && <p className="mt-2 text-xs text-work-muted">Digite mais do nome para refinar a lista.</p>}
    </section>
  </div>;
}

export function GuestBlockList({ name = '', management = false, unitId, anchorRef }) {
  const titleId = useId();
  const searchId = useId();
  const grab = useScrollGrab();
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const term = guestBlockSearch(management ? filter : name, management);
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(term), 300);
    return () => clearTimeout(id);
  }, [term]);
  const valid = term !== null;
  const active = valid && debounced === term;
  const listing = useQuery({
    queryKey: ['guest-blocks', management ? 'list' : 'match', unitId ?? null, debounced, page],
    queryFn: async ({ signal }) => (await api.post('/client-blocks/guests/' + (management ? 'list' : 'match'),
      { query: debounced, page }, { signal })).data,
    enabled: active, retry: false, gcTime: 0
  });
  const items = active ? listing.data?.items ?? [] : [];
  if (!management) {
    if (active && listing.isError) return <p role="alert" className="text-xs text-danger">Não foi possível consultar os bloqueios avulsos.</p>;
    return items.length ? <GuestBlockMatches key={term} items={items} hasNext={listing.data?.hasNext} anchorRef={anchorRef} /> : null;
  }

  return <section aria-labelledby={titleId} className="flex min-h-0 flex-1 flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong id={titleId} className="text-sm">Bloqueados avulsos</strong>
      <input id={searchId} aria-label="Buscar bloqueio pelo nome" type="search" maxLength={100} placeholder="Buscar por nome"
        className="pos-input w-full sm:w-60" value={filter}
        onChange={(event) => { setFilter(event.target.value); setPage(0); setOpenId(null); }} />
    </div>
    {active && listing.isError && <p role="alert" className="text-xs text-danger">Não foi possível consultar os bloqueios avulsos.</p>}
    {management && !valid && <p className="text-xs text-work-muted">Digite pelo menos três letras para buscar.</p>}
    {management && active && listing.isPending && <p role="status" className="text-xs text-work-muted">Carregando…</p>}
    {management && active && listing.isSuccess && !items.length && <p className="text-xs text-work-muted">Nenhum bloqueio avulso encontrado.</p>}
    {items.length > 0 && <ul {...grab} className="grid min-h-0 content-start gap-1.5 overflow-y-auto">
      {items.map((item) => <GuestBlockRow key={item.id} item={item} open={item.id === openId}
        onToggle={() => setOpenId((current) => current === item.id ? null : item.id)} />)}
    </ul>}
    {management && (page > 0 || (active && listing.data?.hasNext)) && <div className="flex items-center justify-end gap-2">
      <button type="button" className="btn-secondary" disabled={!page} onClick={() => { setOpenId(null); setPage(page - 1); }}>Anterior</button>
      <button type="button" className="btn-secondary" disabled={!active || !listing.data?.hasNext}
        onClick={() => { setOpenId(null); setPage(page + 1); }}>Próxima</button>
    </div>}
  </section>;
}
