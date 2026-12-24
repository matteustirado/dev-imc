import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { EmployeeOfficialHistory } from './EmployeeOfficialHistory';
import { EmployeeOfficialBalance } from './EmployeeOfficialBalance';
import { EmployeeOfficialSchedule } from './EmployeeOfficialSchedule';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const start=()=>today().slice(0,7)+'-01';
const labels={APROVADO:'Aprovado',PENDENTE:'Pendente',REPROVADO:'Reprovado'};
const dateLabel=value=>value.split('-').reverse().join('/');

export function EmployeeOfficialAdjustments({managedLinkId=null,mode=null}={}){
 const {user}=useAuth();
 const [draft,setDraft]=useState(()=>({from:start(),to:today()})),[range,setRange]=useState(draft);
 const allowed=!!user?.id&&(managedLinkId?['ADMIN','DEVELOPER'].includes(user.role)&&user.effectiveRole===user.role:!['DEVELOPER','SYSTEM','CLIENT'].includes(user.role)&&!['DEVELOPER','SYSTEM','CLIENT'].includes(user.effectiveRole));
 const [filter,setFilter]=useState(mode==='vacation'?'ferias':mode==='leave'?'afastamento':'');
 const path=managedLinkId?'/solides/dp/adjustments/'+encodeURIComponent(managedLinkId):'/solides/me/adjustments';
 const q=useQuery({queryKey:['solides','my-adjustments',user?.id,user?.unitId,managedLinkId,range],queryFn:async({signal})=>(await api.get(path,{signal,params:range,timeout:40000,skipGlobalErrorBanner:true})).data,enabled:allowed,retry:false,gcTime:0,staleTime:0});
 const valid=Boolean(draft.from&&draft.to&&draft.to>=draft.from&&Date.parse(draft.to)-Date.parse(draft.from)<=30*86400000);
 const all=Array.isArray(q.data?.items)?q.data.items:[];
 const normalize=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const items=all.filter(item=>!filter||normalize(item.reason).includes(filter));
 return <section className="employee-portal-card voucher-work">
  <div className="flex items-center justify-between gap-2">
   <h2 className="flex items-center gap-2"><ClipboardList size={18}/><span>Ajustes no DP</span><span className="workspace-pending-inline" data-tone="yellow" title="Integração parcial" aria-label="Integração parcial"/></h2>
   <button type="button" className="operation-close" aria-label="Atualizar ajustes" disabled={!allowed||q.isFetching} onClick={()=>q.refetch()}><RefreshCw size={16} className={q.isFetching?'animate-spin':''}/></button>
  </div>
  <form className="flex flex-col gap-3" onSubmit={e=>{e.preventDefault();if(valid)setRange({...draft})}}>
   <div className="grid grid-cols-2 gap-2"><GlassDatePicker label="De" required value={draft.from} onChange={from=>setDraft(x=>({...x,from}))}/><GlassDatePicker label="Até" required value={draft.to} onChange={to=>setDraft(x=>({...x,to}))}/></div>
   <button type="submit" className="btn-secondary self-end" disabled={!valid||q.isFetching||!allowed}>Consultar período</button>
  </form>
  {mode&&<label className="flex flex-col gap-1"><span className="text-xs text-work-muted">Motivo informado pelo DP</span><select className="pos-input glass-select" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todos os motivos</option><option value="ferias">Férias</option><option value="afastamento">Afastamento</option>{all.some(x=>normalize(x.reason).includes("atestado"))&&<option value="atestado">Atestado</option>}</select></label>}
  {!allowed?<p role="status">Consulta restrita ao colaborador vinculado.</p>:q.isPending?<p role="status">Consultando registros na Sólides DP.</p>:q.isError?<p role="alert">Não foi possível consultar o período. Tente novamente ou acesse a Sólides.</p>:items.length?<ul className="flex flex-col gap-2">{items.map(item=><li key={item.id} className="border-b border-current/10 py-2 flex flex-col gap-1"><div className="flex items-center justify-between gap-2"><strong className="min-w-0 break-words">{item.reason}</strong><span className="text-xs shrink-0">{labels[item.status]}</span></div><p className="text-sm">{dateLabel(item.from)} – {dateLabel(item.to)}{item.allDay?' · Dia inteiro':''}</p></li>)}</ul>:<p role="status">Nenhum ajuste retornado pela Sólides para este período e filtro.</p>}
  <p className="people-provider-note text-xs text-work-muted">Leitura parcial de ajustes, inclusive férias e afastamentos quando registrados nessa categoria. A abertura de solicitações e a validação dos primeiros registros reais permanecem pendentes.</p>
  <a href="https://app.tangerino.com.br/" target="_blank" rel="noopener noreferrer" className="voucher-secondary employee-portal-link">Abrir Sólides DP <ExternalLink size={14}/></a>
 </section>;
}

export function PeopleManagedAdjustments({mode,kind='adjustments'}){
 const {user}=useAuth();
 const allowed=!!user?.id&&['ADMIN','DEVELOPER'].includes(user.role)&&user.effectiveRole===user.role;
 const [search,setSearch]=useState(''),[chosen,setChosen]=useState(null);
 const q=useQuery({queryKey:['solides','adjustment-targets',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/dp/adjustment-targets',{signal,skipGlobalErrorBanner:true})).data,enabled:allowed,retry:false,gcTime:0});
 const targets=Array.isArray(q.data)?q.data:[];
 const rows=targets.filter(x=>x.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
 const selected=targets.find(x=>x.id===chosen);
 if(!allowed)return <div className="voucher-work people-dashboard-info"><p>Consulta restrita à administração autorizada da unidade.</p></div>;
 return <div className="flex flex-col gap-3 min-w-0">
  <section className="voucher-work people-dashboard-info"><h2>{kind==='history'?'Marcações por colaborador':kind==='balance'?'Saldo por colaborador':kind==='schedule'?'Escala por colaborador':'Ajustes oficiais por colaborador'}</h2><p className="people-provider-note">{mode==='attendance'?'Registros de hoje na Sólides. Não representa presença em tempo real.':'Somente vínculos DP confirmados. Consulta oficial de leitura, sem alterações.'}</p></section>
  <label className="voucher-list-search people-dashboard-search"><Search size={16}/><input className="pos-input" type="search" aria-label="Buscar colaborador" placeholder="Buscar colaborador" value={search} onChange={e=>{setSearch(e.target.value);setChosen(null)}}/></label>
  {q.isPending?<p role="status">Consultando vínculos confirmados.</p>:q.isError?<p role="alert">Não foi possível consultar vínculos.</p>:!targets.length?<p role="status">Nenhum vínculo DP confirmado. Confira em Integrações → Conexões.</p>:<ul className="people-dashboard-catalog-list">{rows.map(row=><li className="voucher-work" key={row.id}><button className="people-directory-row" type="button" aria-pressed={row.id===chosen} onClick={()=>setChosen(row.id)}><strong>{row.name}</strong><span>{row.id===chosen?'Selecionado':'Consultar'}</span></button></li>)}</ul>}
  {selected&&(kind==='history'?<EmployeeOfficialHistory key={selected.id+':'+mode} managedLinkId={selected.id} todayOnly={mode==='attendance'}/>:kind==='balance'?<EmployeeOfficialBalance key={selected.id+':'+mode} managedLinkId={selected.id}/>:kind==='schedule'?<EmployeeOfficialSchedule key={selected.id+':'+mode} managedLinkId={selected.id}/>:<EmployeeOfficialAdjustments managedLinkId={selected.id} mode={mode} key={selected.id+':'+mode}/>)}
 </div>;
}
