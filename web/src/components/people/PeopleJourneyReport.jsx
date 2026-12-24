import {useState} from 'react';
import {useInfiniteQuery} from '@tanstack/react-query';
import {Search,RefreshCw} from 'lucide-react';
import {useAuth} from '../../contexts/AuthContext';
import {api} from '../../services/api';
import {GlassDatePicker} from '../common/GlassDatePicker';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const hours=n=>Number.isSafeInteger(n)?(n<0?'-':'')+Math.floor(Math.abs(n)/60)+'h '+String(Math.abs(n)%60).padStart(2,'0')+'min':'—';
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function PeopleJourneyReport(){
 const {user}=useAuth(),allowed=!!user?.id&&['ADMIN','DEVELOPER'].includes(user.role)&&user.effectiveRole===user.role;
 const [draft,setDraft]=useState(()=>({from:today().slice(0,7)+'-01',to:today()})),[range,setRange]=useState(null),[search,setSearch]=useState('');
 const valid=draft.from&&draft.to&&draft.from<=draft.to&&draft.to<=today()&&Date.parse(draft.to)-Date.parse(draft.from)<=30*86400000;
 const q=useInfiniteQuery({queryKey:['solides','journey-report',user?.id,user?.unitId,range],enabled:allowed&&!!range,initialPageParam:{page:1},queryFn:async({pageParam,signal})=>(await api.get('/solides/dp/journey-report',{signal,params:{...range,...pageParam},timeout:90000,skipGlobalErrorBanner:true})).data,getNextPageParam:last=>last.nextPage?{page:last.nextPage,snapshot:last.snapshot}:undefined,retry:false,gcTime:0,staleTime:0});
 const rows=q.data?.pages.flatMap(p=>p.rows)||[],total=q.data?.pages[0]?.total??null;
 const filtered=rows.filter(r=>normalize(r.name).includes(normalize(search)));
 const known=rows.filter(r=>r.balanceStatus==='available');
 const fields=[['Previsto','plannedMinutes'],['Trabalhado','workedMinutes'],['Saldo do período','periodMinutes']];
 const sum=key=>{const values=known.map(r=>r[key]).filter(Number.isSafeInteger);return {count:values.length,value:values.length?values.reduce((a,b)=>a+b,0):null}};
 if(!allowed)return <p role="alert">Relatório restrito à gestão autorizada.</p>;
 return <div className="flex flex-col gap-3 min-w-0">
  <section className="voucher-work people-dashboard-info"><h2>Relatório de jornada</h2><p className="people-provider-note">Horas previstas, trabalhadas e saldo do período informados pela Sólides. A escala exibida é a atual, não uma reconstrução histórica. Somente colaboradores com vínculo DP confirmado.</p></section>
  <form className="voucher-work people-dashboard-info" onSubmit={e=>{e.preventDefault();if(valid){setSearch('');if(range?.from===draft.from&&range?.to===draft.to)q.refetch();else setRange({...draft});}}}><div className="grid grid-cols-2 gap-2"><GlassDatePicker label="De" required value={draft.from} onChange={from=>setDraft(x=>({...x,from}))}/><GlassDatePicker label="Até" required value={draft.to} onChange={to=>setDraft(x=>({...x,to}))}/></div><button type="submit" className="btn-secondary self-end" disabled={!valid||q.isFetching}>Consultar período</button></form>
  {range&&(q.isPending?<p role="status">Consultando jornada oficial…</p>:!q.data?<p role="alert">Não foi possível consultar. Tente novamente.</p>:<>
   <section className="grid grid-cols-2 md:grid-cols-4 gap-2"><div className="voucher-work p-3 flex flex-col"><span className="text-xs">Consultados</span><strong>{rows.length}/{total}</strong></div>{fields.map(([label,key])=>{const value=sum(key);return <div key={key} className="voucher-work p-3 flex flex-col"><span className="text-xs">{label}</span><strong>{hours(value.value)}</strong><span className="text-xs text-work-muted">{value.count}/{total} com dados</span></div>})}</section>
   <p className="text-xs text-work-muted">Totais apenas dos valores recebidos ({known.length}/{total}). Ausência de dados nunca equivale a zero.</p>
   <label className="voucher-list-search people-dashboard-search"><Search size={16}/><input className="pos-input" type="search" placeholder="Buscar colaborador" aria-label="Buscar colaborador" value={search} onChange={e=>setSearch(e.target.value)}/></label>
   {filtered.length?<ul className="people-dashboard-catalog-list">{filtered.map(r=><li className="voucher-work p-3 flex flex-col gap-2" key={r.id}><div className="flex justify-between gap-2"><strong className="break-words min-w-0">{r.name}</strong><span className="text-xs">{r.balanceStatus==='available'?'Consultado':r.balanceStatus==='empty'?'Sem saldo retornado':'Indisponível'}</span></div><p className="text-xs text-work-muted">Escala atual: {r.currentSchedule|| (r.scheduleStatus==='unassigned'?'não informada':r.scheduleStatus==='complex'?'não semanal':'indisponível')}</p><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[...fields,['Saldo acumulado','totalMinutes']].map(([label,key])=><div className="min-w-0" key={key}><small>{label}</small><div className="tabular-nums">{hours(r[key])}</div></div>)}</div></li>)}</ul>:<p>Nenhum colaborador retornado para este filtro.</p>}
   {q.isError&&<p role="alert">Consulta parcial interrompida. Os valores anteriores não representam todos os colaboradores; consulte novamente.</p>}
   {q.hasNextPage&&<button type="button" className="btn-secondary self-end" disabled={q.isFetching} onClick={()=>q.fetchNextPage()}><RefreshCw size={15} className={q.isFetchingNextPage?'animate-spin':''}/> {q.isFetchingNextPage?'Consultando…':'Carregar mais colaboradores'}</button>}
  </>)}
 </div>;
}