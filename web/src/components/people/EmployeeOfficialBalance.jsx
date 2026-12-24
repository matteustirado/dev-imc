import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock3, RefreshCw, ExternalLink } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { GlassDatePicker } from '../common/GlassDatePicker';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const hours=value=>{
 if(!Number.isSafeInteger(value))return '—';
 const abs=Math.abs(value);
 return (value<0?'−':'')+String(Math.floor(abs/60)).padStart(2,'0')+'h '+String(abs%60).padStart(2,'0')+'min';
};

export function EmployeeOfficialBalance({managedLinkId=null}={}){
 const {user}=useAuth();
 const [draft,setDraft]=useState(()=>({from:today().slice(0,7)+'-01',to:today()}));
 const [range,setRange]=useState(draft);
 const allowed=!!user?.id&&(managedLinkId?['ADMIN','DEVELOPER'].includes(user.role)&&user.effectiveRole===user.role:!['DEVELOPER','SYSTEM','CLIENT'].includes(user.role)&&!['DEVELOPER','SYSTEM','CLIENT'].includes(user.effectiveRole));
 const path=managedLinkId?'/solides/dp/balance/'+encodeURIComponent(managedLinkId):'/solides/me/balance';
 const q=useQuery({queryKey:['solides','my-balance',user?.id,user?.unitId,managedLinkId,range],queryFn:async({signal})=>(await api.get(path,{signal,params:range,timeout:40000,skipGlobalErrorBanner:true})).data,enabled:allowed,retry:false,gcTime:0,staleTime:0});
 const valid=Boolean(draft.from&&draft.to&&draft.from<=draft.to&&draft.to<=today()&&Date.parse(draft.to)-Date.parse(draft.from)<=30*86400000);
 const balance=q.data?.balance;
 const totals=balance?[
  ['Saldo do período',balance.periodMinutes],
  ['Saldo acumulado',balance.totalMinutes],
  ['Horas previstas',balance.plannedMinutes],
  ['Horas trabalhadas',balance.workedMinutes],
  ['Média diária',balance.averageMinutes]
 ].filter(([,value])=>Number.isSafeInteger(value)):[];
 return <section className="employee-portal-card voucher-work">
  <div className="flex items-center justify-between gap-2">
   <h2 className="flex items-center gap-2"><Clock3 size={18}/><span>Banco de horas</span><span className="workspace-pending-inline" data-tone="yellow" title="Validação parcial" aria-label="Integração parcial"/></h2>
   <button type="button" className="operation-close" aria-label="Atualizar banco de horas" disabled={!allowed||q.isFetching} onClick={()=>q.refetch()}><RefreshCw size={16} className={q.isFetching?'animate-spin':''}/></button>
  </div>
  <form className="flex flex-col gap-3" onSubmit={e=>{e.preventDefault();if(valid)setRange({...draft})}}>
   <div className="grid grid-cols-2 gap-2"><GlassDatePicker label="De" required value={draft.from} onChange={from=>setDraft(x=>({...x,from}))}/><GlassDatePicker label="Até" required value={draft.to} onChange={to=>setDraft(x=>({...x,to}))}/></div>
   <button type="submit" className="btn-secondary self-end" disabled={!valid||q.isFetching||!allowed}>Consultar período</button>
  </form>
  {!allowed?<p role="status">Consulta restrita ao colaborador vinculado.</p>:q.isPending?<p role="status">Consultando o banco de horas na Sólides DP.</p>:q.isError?<p role="alert">Não foi possível consultar o saldo. Tente novamente ou acesse a Sólides.</p>:balance&&totals.length?<div className="grid grid-cols-2 gap-2">{totals.map(([label,value])=><div key={label} className="voucher-work min-w-0 p-3 flex flex-col gap-1"><span className="text-xs text-work-muted">{label}</span><strong className="text-base break-words tabular-nums">{hours(value)}</strong></div>)}{Number.isSafeInteger(balance.workedDays)&&<div className="voucher-work min-w-0 p-3 flex flex-col gap-1"><span className="text-xs text-work-muted">Dias trabalhados</span><strong>{balance.workedDays}</strong></div>}</div>:<p role="status">Nenhum saldo retornado pela Sólides neste período.</p>}
  <p className="people-provider-note text-xs text-work-muted">Valores oficiais informados pela Sólides, sem cálculo ou ajuste pelo Vórtice.</p>
  <a href="https://app.tangerino.com.br/" target="_blank" rel="noopener noreferrer" className="voucher-secondary employee-portal-link">Abrir Sólides DP <ExternalLink size={14}/></a>
 </section>;
}
