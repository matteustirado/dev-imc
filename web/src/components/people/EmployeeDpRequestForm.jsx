import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {api} from '../../services/api';
import {useAuth} from '../../contexts/AuthContext';
import {GlassDatePicker} from '../common/GlassDatePicker';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function EmployeeDpRequestForm({onClose}){
 const {user}=useAuth(),client=useQueryClient();
 const [reasonId,setReason]=useState(''),[from,setFrom]=useState(today),[to,setTo]=useState(today),[confirmed,setConfirmed]=useState(false),[startTime,setStartTime]=useState(''),[endTime,setEndTime]=useState('');
 const q=useQuery({queryKey:['solides','my-request-reasons',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/me/request-reasons',{signal,timeout:40000,skipGlobalErrorBanner:true})).data,retry:false,gcTime:0,staleTime:0});
 const submit=useMutation({mutationFn:async()=>(await api.post('/solides/me/requests',{reasonId,from,to,confirmed,...(selected?.fullDay===false?{startTime,endTime}:{})},{timeout:65000,skipGlobalErrorBanner:true})).data,retry:false,onSuccess:()=>client.invalidateQueries({queryKey:['solides','my-adjustments',user?.id,user?.unitId]})});
 const reasons=Array.isArray(q.data?.items)?q.data.items:[];
 const selected=reasons.find(r=>r.id===reasonId);
 const duration=Date.parse(to+'T'+endTime+':00-03:00')-Date.parse(from+'T'+startTime+':00-03:00');
 const valid=selected&&from&&to&&to>=from&&Date.parse(to)-Date.parse(from)<=30*86400000&&(selected.fullDay===true||(selected.fullDay===false&&duration>0&&duration<=86400000));
 const uncertain=submit.isError;
 const canSend=q.data?.writeAvailable===true&&valid&&confirmed&&!submit.isPending&&!submit.isSuccess&&!uncertain;
 return <section className="employee-portal-card voucher-work flex flex-col gap-3">
  <h2>Nova solicitação</h2>
  <p className="text-xs text-work-muted">Selecione um motivo permitido pelo DP. Envio oficial em situação pendente; a aprovação é feita na Sólides.</p>
  {q.isPending?<p role="status">Consultando motivos permitidos.</p>:q.isError?<p role="alert">Não foi possível consultar os motivos oficiais.</p>:!reasons.length?<p role="status">Nenhum motivo compatível retornado. Use a Sólides DP para outras solicitações.</p>:<form className="flex flex-col gap-3" onSubmit={e=>{e.preventDefault();if(canSend)submit.mutate()}}>
    <label className="flex flex-col gap-1"><span>Motivo</span><select className="pos-input glass-select" value={reasonId} disabled={submit.isPending||submit.isSuccess||uncertain} onChange={e=>{setReason(e.target.value);setStartTime('');setEndTime('');setConfirmed(false)}}><option value="">Selecionar motivo</option>{reasons.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <div className="grid grid-cols-2 gap-2"><GlassDatePicker label="De" required value={from} onChange={value=>{setFrom(value);setConfirmed(false)}}/><GlassDatePicker label="Até" required value={to} onChange={value=>{setTo(value);setConfirmed(false)}}/></div>
    {selected?.fullDay===false&&<div className="grid grid-cols-2 gap-2"><label className="flex flex-col gap-1"><span>Hora inicial</span><input className="pos-input" type="time" required value={startTime} onChange={e=>{setStartTime(e.target.value);setConfirmed(false)}}/></label><label className="flex flex-col gap-1"><span>Hora final</span><input className="pos-input" type="time" required value={endTime} onChange={e=>{setEndTime(e.target.value);setConfirmed(false)}}/></label></div>}
    {q.data?.writeAvailable===true&&<label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>Confirmo o motivo e o período. Desejo enviar ao DP.</span></label>}
    <button type="submit" className="btn-primary" disabled={!canSend}>{submit.isPending?'Enviando…':'Enviar solicitação'}</button>
  </form>}
  {q.isSuccess&&q.data?.writeAvailable!==true&&<p className="text-sm" role="status">Envio oficial em validação. A consulta de motivos está disponível, sem registrar pedidos.</p>}
  {submit.isSuccess&&<p role="status">Solicitação enviada à Sólides com situação pendente.</p>}
  {uncertain&&<p role="alert">{submit.error?.response?.data?.error||'Envio não confirmado. Confira a Sólides antes de tentar novamente.'}</p>}
  <button type="button" className="voucher-secondary" disabled={submit.isPending} onClick={onClose}>Voltar</button>
 </section>;
}