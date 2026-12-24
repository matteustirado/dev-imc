import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, RefreshCw, ExternalLink } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { GlassDatePicker } from '../common/GlassDatePicker';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const time=value=>value?new Date(value).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
const labels={APPROVED:'Aprovado',PENDING:'Pendente',REPROVED:'Reprovado'};

export function EmployeeOfficialHistory({todayOnly=false,managedLinkId=null}){
 const {user}=useAuth();
 const [draft,setDraft]=useState(()=>({from:todayOnly?today():today().slice(0,7)+'-01',to:today()}));
 const [range,setRange]=useState(draft);
 const activeRange=todayOnly?{from:today(),to:today()}:range;
 const allowed=!!user?.id&&(managedLinkId?['ADMIN','DEVELOPER'].includes(user.role)&&user.effectiveRole===user.role:!['DEVELOPER','SYSTEM','CLIENT'].includes(user.role)&&!['DEVELOPER','SYSTEM','CLIENT'].includes(user.effectiveRole));
 const path=managedLinkId?'/solides/dp/history/'+encodeURIComponent(managedLinkId):'/solides/me/history';
 const q=useQuery({queryKey:['solides','my-history',user?.id,user?.unitId,managedLinkId,activeRange],queryFn:async({signal})=>(await api.get(path,{signal,params:activeRange,timeout:40000,skipGlobalErrorBanner:true})).data,enabled:allowed,retry:false,gcTime:0,staleTime:0});
 const valid=Boolean(draft.from&&draft.to&&draft.from<=draft.to&&draft.to<=today()&&Date.parse(draft.to)-Date.parse(draft.from)<=30*86400000);
 const items=Array.isArray(q.data?.items)?q.data.items:[];
 return <section className="employee-portal-card voucher-work">
  <div className="flex items-center justify-between gap-2">
   <h2 className="flex items-center gap-2"><History size={18}/><span>{todayOnly?'Marcações de hoje':'Histórico de ponto'}</span></h2>
   <button type="button" className="operation-close" aria-label="Atualizar histórico" disabled={!allowed||q.isFetching} onClick={()=>q.refetch()}><RefreshCw size={16} className={q.isFetching?'animate-spin':''}/></button>
  </div>
  {!todayOnly&&<form className="flex flex-col gap-3" onSubmit={e=>{e.preventDefault();if(valid)setRange({...draft})}}>
   <div className="grid grid-cols-2 gap-2"><GlassDatePicker label="De" required value={draft.from} onChange={from=>setDraft(x=>({...x,from}))}/><GlassDatePicker label="Até" required value={draft.to} onChange={to=>setDraft(x=>({...x,to}))}/></div>
   <button type="submit" className="btn-secondary self-end" disabled={!valid||q.isFetching||!allowed}>Consultar período</button>
  </form>}
  {!allowed?<p role="status">Consulta restrita ao colaborador vinculado.</p>:q.isPending?<p role="status">Consultando marcações na Sólides DP.</p>:q.isError?<p role="alert">Não foi possível consultar as marcações. Tente novamente ou acesse a Sólides.</p>:items.length?<ul className="flex flex-col gap-2">{items.map(item=><li key={item.id} className="border-b border-current/10 py-2 flex flex-col gap-1"><div className="flex justify-between gap-2"><strong>{item.date.split('-').reverse().join('/')}</strong><span className="text-xs">{item.excluded===true?'Excluído':labels[item.status]}</span></div><div className="grid grid-cols-2 gap-2 text-sm"><div>Entrada<br/>{time(item.entry)}</div><div>Saída<br/>{time(item.exit)}</div></div></li>)}</ul>:<p role="status">Nenhuma marcação retornada pela Sólides neste período.</p>}
  <p className="people-provider-note text-xs text-work-muted">Consulta oficial de leitura. O registro de ponto e o espelho permanecem no portal oficial.</p>
  <a href="https://app.tangerino.com.br/" target="_blank" rel="noopener noreferrer" className="voucher-secondary employee-portal-link">Abrir Sólides DP <ExternalLink size={14}/></a>
 </section>;
}
