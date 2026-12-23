import {useQuery} from '@tanstack/react-query';
import {Brain,RefreshCw,ExternalLink} from 'lucide-react';
import {api} from '../../services/api';
import {useAuth} from '../../contexts/AuthContext';
export function EmployeeOfficialProfiler(){
 const {user}=useAuth();
 const q=useQuery({queryKey:['solides','my-profiler',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/me/profiler',{signal,skipGlobalErrorBanner:true})).data,enabled:!!user?.id&&!['SYSTEM','CLIENT','DEVELOPER'].includes(user.role),retry:false,gcTime:0});
 return <section className="employee-portal-card voucher-work"><Brain size={24}/><h2>Meu Profiler</h2>{q.isPending?<p>Consultando seu perfil oficial…</p>:q.isError?<p>Perfil indisponível. Confirme o vínculo com o RH ou consulte o SuperApp da Sólides.</p>:q.data?.profile?<><strong className="text-2xl">{q.data.profile}</strong><p>Perfil comportamental informado pela Sólides{q.data.date?' · '+q.data.date:''}.</p><p>O resultado é uma referência de autoconhecimento, não um diagnóstico nem uma classificação de capacidade.</p></>:<p>A Sólides ainda não disponibilizou um perfil para seu cadastro.</p>}<div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" disabled={q.isFetching||user?.role==='DEVELOPER'} onClick={()=>q.refetch()}><RefreshCw size={15}/> Atualizar</button><a href="https://ajuda.solides.com.br/hc/pt-br/articles/13146397516813-O-que-%C3%A9-o-Profiler" target="_blank" rel="noopener noreferrer" className="voucher-secondary">Conheça o Profiler <ExternalLink size={14}/></a></div></section>;
}