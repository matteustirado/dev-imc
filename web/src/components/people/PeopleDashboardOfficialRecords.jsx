import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Search,RefreshCw,LockKeyhole} from 'lucide-react';
import {useAuth} from '../../contexts/AuthContext';
import {api} from '../../services/api';
import {GlassDatePicker} from '../common/GlassDatePicker';
const normalize=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const start=()=>new Date(Date.parse(today()+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
export function PeopleDashboardOfficialRecords({kind}){
 const {user}=useAuth();
 const [search,setSearch]=useState(''),[selected,setSelected]=useState(null),[dates,setDates]=useState({from:start(),to:today()}),[range,setRange]=useState(dates);
 const canRead=user?.role==='ADMIN'&&user?.effectiveRole!=='SYSTEM';
 const q=useQuery({queryKey:['solides','official-records',user?.id,user?.unitId,kind,range],queryFn:async({signal})=>(await api.get('/solides/gestao/records/'+kind,{signal,params:kind==='reviews'?range:{},skipGlobalErrorBanner:true})).data,enabled:canRead,retry:false,staleTime:60000,gcTime:0});
 const rows=(q.data?.items||[]).filter(r=>normalize([r.name,r.type,r.profile,r.classification,r.position].filter(Boolean).join(' ')).includes(normalize(search)));
 if(!canRead)return <div className="people-dashboard-empty voucher-work"><LockKeyhole size={24}/><h2>Acesso restrito</h2><p>Somente a gerência autorizada da unidade pode consultar estes dados pessoais.</p></div>;
 return <div className="flex flex-col gap-3 min-w-0">
 <div className="people-insight-source"><p className="people-provider-note text-xs text-work-muted">Consulta Sólides Gestão {q.isSuccess?'· '+new Date(q.data.checkedAt).toLocaleString('pt-BR'):''}</p><button type="button" aria-label="Atualizar" className="btn-secondary" disabled={q.isFetching} onClick={()=>q.refetch()}><RefreshCw size={16}/></button></div>
 {kind==='reviews'&&<form className="voucher-work people-dashboard-info" onSubmit={e=>{e.preventDefault();setSelected(null);setRange({...dates})}}><div className="grid grid-cols-2 gap-2"><GlassDatePicker label="De" required value={dates.from} onChange={value=>setDates({...dates,from:value})}/><GlassDatePicker label="Até" required value={dates.to} onChange={value=>setDates({...dates,to:value})}/></div><button className="btn-secondary self-end" disabled={q.isFetching||!dates.from||!dates.to||dates.from>dates.to||dates.to>today()}>Consultar intervalo</button></form>}
 <label className="voucher-list-search people-dashboard-search"><Search size={16}/><input type="search" className="pos-input" aria-label="Buscar" placeholder="Buscar colaborador" value={search} onChange={e=>setSearch(e.target.value)}/></label>
 {q.isPending?<p role="status" className="text-sm text-work-muted">Consultando origem oficial.</p>:q.isError?<p role="alert" className="text-sm text-danger">A Sólides não confirmou a consulta. Verifique o acesso ao módulo.</p>:rows.length===0?<p className="text-sm text-work-muted">Nenhum registro disponível para este filtro.</p>:<ul className="people-dashboard-catalog-list">{rows.map((r,i)=>{const key=r.externalId+':'+r.employeeId+':'+i,open=selected===key;return <li className="voucher-work" key={key}><button type="button" className="people-directory-row" aria-expanded={open} onClick={()=>setSelected(open?null:key)}><div><strong>{r.name}</strong><span>{[r.type,r.classification,r.position,r.profile].filter(Boolean).join(' · ')||'Avaliação'}</span></div><span className="text-xs text-work-muted">{r.date||''}</span></button>{open&&<div className="px-3 pb-3 flex flex-col gap-2">{r.evaluator&&<p className="text-xs">Avaliador: {r.evaluator}</p>}{r.comment&&<p className="text-sm whitespace-pre-wrap break-words">{r.comment}</p>}{r.criteria?.map((c,j)=><div className="people-insight-line text-sm" key={j}><span>{c.label}</span><strong>{c.grade}</strong></div>)}{!r.comment&&!r.criteria?.length&&<p className="text-xs text-work-muted">Sem detalhes adicionais disponibilizados pela origem.</p>}</div>}</li>})}</ul>}
 <p className="people-provider-note text-xs text-work-muted">Registros oficiais somente leitura. A avaliação e a publicação devem ser gerenciadas no sistema de origem.</p>
 </div>;
}
export function PeopleDashboardCatalogWages(){
 const {user}=useAuth();
 const [search,setSearch]=useState('');
 const allowed=user?.role==='ADMIN'&&user?.effectiveRole!=='SYSTEM';
 const q=useQuery({queryKey:['solides','catalog-wages',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/gestao/catalog-wages',{signal,skipGlobalErrorBanner:true})).data,enabled:allowed,retry:false,gcTime:0});
 const rows=(q.data?.items||[]).filter(r=>normalize(r.name).includes(normalize(search)));
 if(!allowed)return <div className="people-dashboard-empty voucher-work"><LockKeyhole size={24}/><p>Consulta restrita à gerência.</p></div>;
 return <div className="flex flex-col gap-3 min-w-0"><article className="voucher-work people-dashboard-info"><h2>Pisos salariais por cargo</h2><p className="people-provider-note">Valores cadastrados no catálogo oficial da Sólides. Não representam a remuneração individual nem a pesquisa salarial.</p></article><label className="voucher-list-search"><Search size={16}/><input className="pos-input" type="search" placeholder="Buscar cargo" value={search} onChange={e=>setSearch(e.target.value)}/></label>{q.isPending?<p>Consultando catálogo.</p>:q.isError?<p role="alert">Consulta indisponível.</p>:<ul className="people-dashboard-catalog-list">{rows.map(r=><li className="voucher-work people-insight-row" key={r.externalId}><strong>{r.name}</strong><span className="text-sm tabular">{r.minimumWage===null?'Não informado':r.minimumWage.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</span></li>)}</ul>}</div>;
}