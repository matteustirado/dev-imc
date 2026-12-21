import { useEffect, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import { useScrollGrab } from '../../hooks/useScrollGrab';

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

function GuestBlockRow({ item, open, onToggle }) {
  const detailId = useId();
  return <li className="grid min-w-0 gap-1 rounded-xl border border-solid-border bg-current/5 px-2.5 py-1.5">
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="truncate text-sm font-semibold" title={item.name}>{item.name}</span>
      <button type="button" className="btn-secondary shrink-0 min-h-10!" aria-expanded={open} aria-controls={detailId}
        onClick={onToggle}>{open ? 'Ocultar bloqueio' : 'Ver bloqueio'}</button>
    </div>
    <div id={detailId} hidden={!open}>{open && <GuestBlockDetails id={item.id} />}</div>
  </li>;
}

export function GuestBlockList({ name = '', management = false, unitId }) {
  const titleId = useId();
  const searchId = useId();
  const grab = useScrollGrab();
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const term = (management ? filter : name).trim();
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(term), 300);
    return () => clearTimeout(id);
  }, [term]);
  const valid = (/^[\p{L}\p{M}\d\s.'’\-]+$/u.test(term) && (term.match(/\p{L}/gu)?.length ?? 0) >= 3) || (!term && management);
  const active = valid && debounced === term;
  const listing = useQuery({
    queryKey: ['guest-blocks', management ? 'list' : 'match', unitId ?? null, debounced, page],
    queryFn: async ({ signal }) => (await api.post('/client-blocks/guests/' + (management ? 'list' : 'match'),
      { query: debounced, page }, { signal })).data,
    enabled: active, retry: false, gcTime: 0
  });
  const items = active ? listing.data?.items ?? [] : [];
  if (!management && !items.length && !(active && listing.isError)) return null;

  return <section aria-labelledby={titleId} className={management
    ? 'flex min-h-0 flex-1 flex-col gap-3'
    : 'min-w-0 rounded-xl border border-solid-border bg-current/5 p-2.5'}>
    {management ? <div className="flex flex-wrap items-center justify-between gap-2">
      <strong id={titleId} className="text-sm">Bloqueados avulsos</strong>
      <input id={searchId} aria-label="Buscar bloqueio pelo nome" type="search" maxLength={100} placeholder="Buscar por nome"
        className="pos-input w-full sm:w-60" value={filter}
        onChange={(event) => { setFilter(event.target.value); setPage(0); setOpenId(null); }} />
    </div> : <div className="mb-2" aria-live="polite">
      <strong id={titleId} className="flex items-center gap-1.5 text-xs"><ShieldAlert size={15} aria-hidden="true" /> Possíveis correspondências</strong>
      <p className="mt-1 text-xs text-work-muted">Nome igual não confirma a identidade. Em caso de dúvida, chame a supervisão.</p>
    </div>}
    {active && listing.isError && <p role="alert" className="text-xs text-danger">Não foi possível consultar os bloqueios avulsos.</p>}
    {management && !valid && <p className="text-xs text-work-muted">Digite pelo menos três letras para buscar.</p>}
    {management && active && listing.isPending && <p role="status" className="text-xs text-work-muted">Carregando…</p>}
    {management && active && listing.isSuccess && !items.length && <p className="text-xs text-work-muted">Nenhum bloqueio avulso encontrado.</p>}
    {items.length > 0 && <ul {...(management ? grab : {})} className={management
      ? 'grid min-h-0 content-start gap-1.5 overflow-y-auto' : 'grid min-w-0 gap-1.5'}>
      {items.map((item) => <GuestBlockRow key={item.id} item={item} open={item.id === openId}
        onToggle={() => setOpenId((current) => current === item.id ? null : item.id)} />)}
    </ul>}
    {!management && active && listing.data?.hasNext && <p className="mt-2 text-xs text-work-muted">Digite mais do nome para refinar a lista.</p>}
    {management && (page > 0 || (active && listing.data?.hasNext)) && <div className="flex items-center justify-end gap-2">
      <button type="button" className="btn-secondary" disabled={!page} onClick={() => { setOpenId(null); setPage(page - 1); }}>Anterior</button>
      <button type="button" className="btn-secondary" disabled={!active || !listing.data?.hasNext}
        onClick={() => { setOpenId(null); setPage(page + 1); }}>Próxima</button>
    </div>}
  </section>;
}
