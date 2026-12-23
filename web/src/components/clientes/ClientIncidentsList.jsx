import { useEffect, useState } from 'react';
import { ChevronDown, Search, ShieldAlert, Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { useScrollGrab } from '../../hooks/useScrollGrab';

const filters = [
  { id: 'ALL', label: 'Todas' },
  { id: 'PENDING', label: 'Pendentes' },
  { id: 'APPROVED', label: 'Aprovadas' },
  { id: 'REJECTED', label: 'Recusadas' }
];

const stateLabels = {
  PENDING: { text: 'Pendente', tone: 'text-warning' },
  APPROVED: { text: 'Aprovada', tone: 'text-success' },
  REJECTED: { text: 'Recusada', tone: 'text-danger' }
};

const kindLabels = { SAFETY: 'Segurança', CONDUCT: 'Conduta', RULES: 'Descumprimento de regras', OTHER: 'Outro' };

function formatDate(value) {
  if (!value) return 'Não informada';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
    : 'Não informada';
}

function IncidentDetail({ id, unitId, actorId, summary }) {
  const detail = useQuery({
    queryKey: ['client-block-history-detail', unitId, actorId, id],
    queryFn: async ({ signal }) => (await api.get('/client-blocks/' + encodeURIComponent(id), { signal })).data,
    retry: false, gcTime: 0
  });

  if (detail.isPending) return <p role="status" className="flex items-center gap-2 text-xs text-work-muted"><Loader2 className="animate-spin" size={15}/> Consultando ocorrência.</p>;
  if (detail.isError) return <p role="alert" className="text-xs text-danger">Não foi possível consultar os detalhes da ocorrência.</p>;
  const record = detail.data;
  return <dl className="grid min-w-0 gap-2 border-t border-solid-border pt-3 text-xs">
    <div><dt className="text-work-muted">Tipo</dt><dd>{kindLabels[record.kind] ?? 'Outro'} · {record.account ? 'Conta do portal' : 'Cliente avulso'}</dd></div>
    <div><dt className="text-work-muted">Ocorrência</dt><dd className="break-words">{record.reason || 'Não informado'} · {record.location || 'Local não informado'} · {formatDate(record.occurredAt)}</dd></div>
    <div><dt className="text-work-muted">Prazo do bloqueio</dt><dd>{record.blockDurationDays ? record.blockDurationDays + ' dias' : 'Indeterminado'}{record.blockExpiresAt ? ' · Até ' + formatDate(record.blockExpiresAt) : ''}</dd></div>
    <div><dt className="text-work-muted">Relato</dt><dd className="whitespace-pre-wrap break-words select-text">{record.report || 'Não informado'}</dd></div>
    {record.measures && <div><dt className="text-work-muted">Medidas tomadas</dt><dd className="break-words">{record.measures}</dd></div>}
    <div><dt className="text-work-muted">Decisão</dt><dd>{stateLabels[record.status]?.text || 'Em análise'}{summary.reviewedAt ? ' · ' + formatDate(summary.reviewedAt) : ''}</dd></div>
    {record.note && <div><dt className="text-work-muted">Nota interna</dt><dd className="break-words select-text">{record.note}</dd></div>}
  </dl>;
}

export function ClientIncidentsList() {
  const { user } = useAuth();
  const allowed = Boolean(user?.id && user.unitId && user.role === 'ADMIN' && user.effectiveRole !== 'SYSTEM');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const grab = useScrollGrab();

  useEffect(() => {
    const timeout = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const active = allowed && term === search.trim();
  const listing = useQuery({
    queryKey: ['client-block-history', user?.unitId, user?.id, status, term, page],
    queryFn: async ({ signal }) => (await api.post('/client-blocks/incidents/list', { query: term, status, page }, { signal })).data,
    enabled: active, retry: false, gcTime: 0
  });
  const items = active && !listing.isError ? listing.data?.items ?? [] : [];
  const changeFilter = (next) => { setStatus(next); setPage(0); setOpenId(null); };
  const changeSearch = (event) => { setSearch(event.target.value); setPage(0); setOpenId(null); };

  if (!allowed) return <section className="voucher-work rounded-3xl flex min-h-0 flex-1 items-center justify-center p-5 text-center">
    <div className="grid justify-items-center gap-2">
      <ShieldAlert size={27} aria-hidden="true"/>
      <strong>Área reservada à gerência</strong>
      <p className="text-sm text-work-muted">Somente os gerentes autorizados a revisar podem consultar o histórico de ocorrências.</p>
    </div>
  </section>;

  return <section className="flex min-h-0 flex-1 flex-col" aria-label="Histórico de ocorrências de clientes">
    <div className="voucher-list-tools">
      <select className="workspace-filter-select pos-input glass-select" aria-label="Filtrar ocorrências" value={status} onChange={(event) => changeFilter(event.target.value)}>
        {filters.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
      <div role="group" aria-label="Filtros de ocorrências" className="voucher-list-filters">
        {filters.map(({ id, label }) => <button key={id} type="button" className="voucher-secondary" aria-pressed={status === id} onClick={() => changeFilter(id)}>{label}</button>)}
      </div>
      <label className="voucher-list-search">
        <Search size={15} aria-hidden="true"/>
        <input className="pos-input" type="search" maxLength={100} aria-label="Buscar ocorrência por nome ou motivo" placeholder="Buscar nome ou motivo..." value={search} onChange={changeSearch}/>
      </label>
    </div>
    <div {...grab} className="operation-scroll min-h-0 flex-1 pb-4">
      {(!active || listing.isPending) && <p className="py-8 text-center text-sm text-work-muted" role="status">Carregando ocorrências...</p>}
      {active && listing.isError && <p className="py-8 text-center text-sm text-danger" role="alert">{listing.error?.response?.status === 403 ? 'Seu perfil não pode consultar estas ocorrências.' : 'Não foi possível consultar as ocorrências. Tente novamente.'}</p>}
      {active && listing.isSuccess && !items.length && <p className="py-8 text-center text-sm text-work-muted">Nenhuma ocorrência encontrada.</p>}
      <ul className="grid gap-2">
        {items.map((item) => {
          const current = stateLabels[item.status] ?? stateLabels.PENDING;
          const open = openId === item.id;
          const panelId = 'client-incident-' + item.id;
          return <li key={item.id} className="voucher-work min-w-0 rounded-2xl p-3.5">
            <button type="button" data-grab-option className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 text-left cursor-pointer"
              aria-expanded={open} aria-controls={panelId} onClick={() => setOpenId(open ? null : item.id)}>
              <span className="grid min-w-0 gap-0.5">
                <strong className="truncate text-sm" title={item.name}>{item.name || 'Cliente'}</strong>
                <span className="truncate text-xs text-work-muted">{item.username ? '@' + item.username : 'Cliente avulso'} · {kindLabels[item.kind] || 'Outro'}</span>
                <time className="text-xs text-work-muted whitespace-nowrap" dateTime={item.occurredAt ?? item.createdAt}>{formatDate(item.occurredAt ?? item.createdAt)}</time>
              </span>
              <span className={'shrink-0 text-xs font-semibold ' + current.tone}>{current.text}</span>
              <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180 transition-transform' : 'transition-transform'}/>
            </button>
            <div id={panelId} hidden={!open} className="mt-3">
              {open && <IncidentDetail id={item.id} summary={item} actorId={user.id} unitId={user.unitId}/>}
            </div>
          </li>;
        })}
      </ul>
    </div>
    {(page > 0 || (active && listing.data?.hasNext)) && <div className="flex justify-end gap-2 pt-2">
      <button type="button" className="voucher-secondary" disabled={!page || !active} onClick={() => { setOpenId(null); setPage(page - 1); }}>Anterior</button>
      <button type="button" className="voucher-secondary" disabled={!active || !listing.data?.hasNext || listing.isFetching} onClick={() => { setOpenId(null); setPage(page + 1); }}>Próxima</button>
    </div>}
  </section>;
}
