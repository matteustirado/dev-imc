import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ChevronLeft,ChevronRight,ExternalLink} from 'lucide-react';
import {useAuth} from '../../contexts/AuthContext';
import {api} from '../../services/api';
const dayLabels=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
const current=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(new Date());
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const dateLabel=s=>s.split('-').reverse().join('/');
const monthLabel=m=>new Date(m+'-15T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
export function EmployeeScheduleExceptions({mode}){
 const {user}=useAuth(),allowed=!!user?.id&&!['DEVELOPER','SYSTEM','CLIENT'].includes(user.role)&&!['DEVELOPER','SYSTEM','CLIENT'].includes(user.effectiveRole);
 const [month,setMonth]=useState(current),[year,mo]=month.split('-').map(Number),[cy,cm]=current().split('-').map(Number);
 const offset=(year-cy)*12+mo-cm;
 const move=delta=>{const next=new Date(Date.UTC(year,mo-1+delta,1));setMonth(next.toISOString().slice(0,7));};
 const range={from:month+'-01',to:month+'-'+String(new Date(Date.UTC(year,mo,0)).getUTCDate()).padStart(2,'0')};
 const ownSchedule=useQuery({queryKey:['solides','my-schedule',user?.id,user?.unitId,null],queryFn:async({signal})=>(await api.get('/solides/me/schedule',{signal,timeout:40000,skipGlobalErrorBanner:true})).data,enabled:allowed&&mode==='folgas',retry:false,gcTime:0});
 const records=useQuery({queryKey:['solides','schedule-exceptions',user?.id,user?.unitId,mode,month],queryFn:async({signal})=>(await api.get(mode==='folgas'?'/solides/me/adjustments':'/solides/me/schedule-changes',{signal,timeout:40000,params:mode==='folgas'?range:{year,month:mo},skipGlobalErrorBanner:true})).data,enabled:allowed,retry:false,gcTime:0});
 const base=ownSchedule.data?.kind==='weekly'?dayLabels.filter((_,i)=>!ownSchedule.data.days.some(d=>d.day===i+1)):null;
 const rows=(records.data?.items||[]).filter(r=>mode!=='folgas'||/\bfolgas?\b/.test(normalize(r.reason)));
 if(!allowed)return <p>Consulta restrita ao colaborador vinculado.</p>;
 return <div className="flex flex-col gap-3 min-w-0">
 {mode==='folgas'&&<section className="employee-portal-card voucher-work"><h2>Escala base atual</h2>{ownSchedule.isPending?<p>Consultando escala…</p>:base===null?<p>Não foi possível identificar dias sem horário em uma escala semanal fixa.</p>:base.length?<ul>{base.map(d=><li key={d} className="border-b border-current/10 py-2">{d}</li>)}</ul>:<p>Todos os dias têm horários na escala base.</p>}<p className="people-provider-note text-xs text-work-muted">Dias sem horário na escala base não confirmam folgas avulsas, feriados ou trocas.</p></section>}
 <section className="employee-portal-card voucher-work"><h2>{mode==='folgas'?'Folgas registradas':'Trocas registradas'}</h2><div className="flex items-center justify-between gap-2"><button className="operation-close" type="button" aria-label="Mês anterior" disabled={offset<=-12} onClick={()=>move(-1)}><ChevronLeft size={18}/></button><strong className="capitalize">{monthLabel(month)}</strong><button className="operation-close" type="button" aria-label="Próximo mês" disabled={offset>=11} onClick={()=>move(1)}><ChevronRight size={18}/></button></div>
 {records.isPending?<p role="status">Consultando registros oficiais…</p>:records.isError?<p role="alert">Não foi possível consultar este mês. Confira a Sólides DP.</p>:rows.length?<ul className="flex flex-col gap-2">{rows.map(r=><li key={r.id||r.date} className="border-b border-current/10 py-2"><strong>{mode==='folgas'?r.reason:r.name}</strong><p>{mode==='folgas'?dateLabel(r.from)+' – '+dateLabel(r.to)+' · '+({APROVADO:'Aprovado',PENDENTE:'Pendente',REPROVADO:'Reprovado'}[r.status]||'Em conferência'):dateLabel(r.date)}</p></li>)}</ul>:<p role="status">Nenhum registro dessa categoria retornado para o mês.</p>}
 <p className="people-provider-note text-xs text-work-muted">{mode==='folgas'?'Motivos de ajuste identificados como folga no DP.':'Substituições de escala explicitamente identificadas na origem. Pedidos ainda não confirmados não aparecem aqui.'}</p><a href="https://app.tangerino.com.br/" target="_blank" rel="noopener noreferrer" className="voucher-secondary employee-portal-link">Abrir Sólides DP <ExternalLink size={14}/></a></section></div>;
}