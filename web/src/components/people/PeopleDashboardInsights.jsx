import {useMemo,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Search,RefreshCw,Network,CalendarDays} from 'lucide-react';
import {api} from '../../services/api';
import {useAuth} from '../../contexts/AuthContext';

const monthNames=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const brDate=value=>value?value.split('-').reverse().join('/'):'Não informado';
const normalized=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const monthNow=()=>Number(new Intl.DateTimeFormat('en',{timeZone:'America/Sao_Paulo',month:'numeric'}).format(new Date()));
export function usePeopleInsights(enabled){
 const {user}=useAuth();
 return useQuery({queryKey:['solides','insights',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/gestao/insights',{signal,skipGlobalErrorBanner:true})).data,enabled:enabled&&!!user?.id,retry:false,staleTime:300000,gcTime:0,refetchOnWindowFocus:false});
}
function List({rows,subtitle,end}){
 return rows.length?<ul className="people-dashboard-catalog-list">{rows.map(row=><li key={row.externalId} className="voucher-work people-insight-row"><div><strong>{row.name}</strong><span className="text-xs text-work-muted">{subtitle(row)}</span></div>{end&&<span className="text-xs tabular shrink-0">{end(row)}</span>}</li>)}</ul>:<p className="text-sm text-work-muted">Nenhum resultado encontrado.</p>;
}
function Counters({items}){
 return <div className="people-insight-metrics">{items.map(([title,value])=><div key={title} className="voucher-work"><span className="text-xs text-work-muted">{title}</span><strong className="text-xl tabular">{value}</strong></div>)}</div>;
}
export function PeopleDashboardInsights({kind,query}){
 const [search,setSearch]=useState(''),[month,setMonth]=useState(monthNow);
 const d=query.data;
 const match=useMemo(()=>row=>normalized([row.name,row.department,row.position,row.manager].join(' ')).includes(normalized(search)),[search]);
 if(query.isPending)return <p role="status" className="text-sm text-work-muted">Consultando a Sólides Gestão.</p>;
 if(query.isError||!d)return <div className="people-dashboard-empty voucher-work"><p role="alert">Não foi possível consultar a Sólides Gestão.</p><button className="btn-secondary" onClick={()=>query.refetch()}><RefreshCw size={16}/> Tentar novamente</button></div>;
 const searchBox=<label className="voucher-list-search people-dashboard-search"><Search size={16}/><input type="search" className="pos-input" aria-label="Buscar colaborador" placeholder="Buscar colaborador" value={search} onChange={e=>setSearch(e.target.value)}/></label>;
 const content=()=>{
  if(kind==='people')return <><Counters items={ [['Ativos',d.people.active],['Inativos',d.people.inactive],['Setores',d.people.departments.filter(x=>x.label!=='Não informado').length],['Cargos',d.people.positions.filter(x=>x.label!=='Não informado').length]] }/>{[['Por setor',d.people.departments],['Por cargo',d.people.positions]].map(([title,items])=><article className="voucher-work people-dashboard-info" key={title}><h2>{title}</h2>{items.map(item=><div className="people-insight-line" key={item.label}><span>{item.label}</span><strong className="tabular">{item.count}</strong></div>)}</article>)}</>;
  if(kind==='organization'){
   const groups=new Map();
   d.organization.forEach(row=>{const manager=row.managerId?d.organization.find(x=>x.externalId===row.managerId):null;const key=manager?.externalId||'unassigned';const group=groups.get(key)||{label:manager?.name||'Sem gestor interno confirmado',rows:[]};group.rows.push(row);groups.set(key,group);});
   return <>{!d.coverage.managerLinks&&<p className="text-warning text-xs">Nenhuma relação de gestão interna foi informada no cadastro oficial.</p>}{searchBox}{[...groups].sort(([a],[b])=>a==='unassigned'?1:b==='unassigned'?-1:0).map(([key,group])=>{const rows=group.rows.filter(match);return rows.length>0&&<article className="voucher-work people-dashboard-info" key={key}><h2 className="flex items-center gap-2"><Network size={16}/>{group.label}</h2><List rows={rows} subtitle={r=>[r.position,r.department].filter(Boolean).join(' · ')||'Não informado'}/></article>})}</>;
  }
  if(kind==='birthdays')return <><div className="flex gap-2 items-center"><CalendarDays size={17}/><select className="glass-select pos-input flex-1" aria-label="Mês" value={month} onChange={e=>setMonth(Number(e.target.value))}>{monthNames.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></div>{searchBox}<List rows={d.birthdays.filter(row=>Number(row.birthday.slice(0,2))===month&&match(row))} subtitle={r=>r.department||'Setor não informado'} end={r=>r.birthday.split('-').reverse().join('/')}/>{d.coverage.missingBirthdays>0&&<p className="text-xs text-work-muted">{d.coverage.missingBirthdays} colaboradores sem data disponível.</p>}</>;
  if(kind==='termination')return <>{searchBox}<List rows={d.departures.filter(match)} subtitle={r=>[r.position,r.department].filter(Boolean).join(' · ')} end={r=>brDate(r.dismissal)}/>{d.coverage.missingDismissal>0&&<p className="text-xs text-work-muted">{d.coverage.missingDismissal} inativos sem data oficial de desligamento.</p>}</>;
  if(kind==='turnover')return <><p className="people-provider-note text-xs text-work-muted">Estimativa a partir dos cadastros disponíveis na Sólides nos últimos 12 meses, não do histórico completo de movimentos. Índice: média de admissões e desligamentos dividida pelo efetivo médio estimado. Sem base suficiente, não há índice.</p><ul className="people-dashboard-catalog-list">{[...d.turnover].reverse().map(row=><li className="voucher-work people-insight-row" key={row.month}><div><strong>{row.month.split('-').reverse().join('/')}</strong><span className="text-xs text-work-muted">{row.admissions} adm. · {row.dismissals} desl.</span></div><strong>{row.rate===null?'—':row.rate.toLocaleString('pt-BR')+'%'}</strong></li>)}</ul>{(d.coverage.missingAdmission>0||d.coverage.missingDismissal>0)&&<p className="text-warning text-xs">Datas incompletas: {d.coverage.missingAdmission} admissões e {d.coverage.missingDismissal} desligamentos sem data.</p>}</>;
  return null;
 };
 return <div className="flex flex-col gap-3 min-w-0"><div className="people-insight-source"><span className="text-xs text-work-muted">Sólides Gestão · {new Date(d.checkedAt).toLocaleString('pt-BR')}</span><button aria-label="Atualizar consulta" className="btn-secondary" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={16}/></button></div>{content()}</div>;
}