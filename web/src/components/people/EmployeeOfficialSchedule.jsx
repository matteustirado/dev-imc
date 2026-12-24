import { useQuery } from '@tanstack/react-query';
import { CalendarDays, RefreshCw, ExternalLink } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';

const weekdays=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const weekOrder=[2,3,4,5,6,7,1];

export function EmployeeOfficialSchedule({managedLinkId=null}={}){
 const {user}=useAuth();
 const allowed=!!user?.id&&(managedLinkId?['ADMIN','DEVELOPER'].includes(user.role)&&user.effectiveRole===user.role:!['DEVELOPER','SYSTEM','CLIENT'].includes(user.role)&&!['DEVELOPER','SYSTEM','CLIENT'].includes(user.effectiveRole));
 const path=managedLinkId?'/solides/dp/schedule/'+encodeURIComponent(managedLinkId):'/solides/me/schedule';
 const q=useQuery({
  queryKey:['solides','my-schedule',user?.id,user?.unitId,managedLinkId],
  queryFn:async({signal})=>(await api.get(path,{signal,timeout:40000,skipGlobalErrorBanner:true})).data,
  enabled:allowed,
  retry:false,gcTime:0,staleTime:0
 });
 const weekly=q.isSuccess&&q.data?.kind==='weekly';
 const days=new Map(weekly?(q.data.days||[]).map(day=>[day.day,day.shifts]):[]);
 return <section className="employee-portal-card voucher-work">
  <div className="flex items-center justify-between gap-2">
   <h2 className="flex items-center gap-2"><CalendarDays size={18}/> Escala semanal</h2>
   <button type="button" className="operation-close" aria-label="Atualizar escala" disabled={q.isFetching||!allowed} onClick={()=>q.refetch()}><RefreshCw size={16} className={q.isFetching?'animate-spin':''}/></button>
  </div>
  {!allowed?<p role="status">Consulta restrita ao colaborador vinculado ou à gestão.</p>:q.isPending?<p role="status">Consultando a escala oficial na Sólides.</p>:q.isError?<p role="status">Não foi possível consultar sua escala. Confirme o vínculo individual com o DP ou tente novamente.</p>:weekly?<>
   {q.data.name&&<strong>{q.data.name}</strong>}
   <p className="people-provider-note">Horários da escala cadastrada. Feriados, folgas avulsas e trocas podem alterar a jornada.</p>
   <div className="flex flex-col gap-1">
   {weekOrder.map(day=><div key={day} className="flex flex-wrap justify-between items-start gap-2 border-b border-current/10 py-2">
    <strong>{weekdays[day-1]}</strong>
    <div className="text-right">{days.has(day)?days.get(day).map((shift,i)=><div key={i}>{shift.start} – {shift.end}{shift.overnight?' (+1 dia)':''}</div>):<span className="opacity-65">Sem horário na escala base</span>}</div>
   </div>)}
   </div>
  </>:<p>{q.data?.kind==='unassigned'?'A Sólides ainda não informou uma escala neste cadastro.':'Sua escala precisa ser conferida no portal oficial por não seguir um padrão semanal fixo.'}</p>}
  <a href="https://app.tangerino.com.br/" target="_blank" rel="noopener noreferrer" className="voucher-secondary employee-portal-link">Abrir Sólides DP <ExternalLink size={14}/></a>
 </section>;
}
