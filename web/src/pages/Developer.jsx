import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';
import { api } from '../services/api';
import { DeveloperDashboard } from '../components/developer/DeveloperDashboard';
import { SupportModal } from '../components/suporte/SupportModal';
export function Developer({unitId}){
 const {user}=useAuth();
 const allowed=resolveEffectiveRole(user)==='DEVELOPER'&&user?.role==='DEVELOPER';
 const [support,setSupport]=useState(null);
 const query=useQuery({queryKey:['developer-panel',user?.id,unitId],queryFn:async({signal})=>(await api.get('/support/dev/panel',{signal,skipGlobalErrorBanner:true})).data,enabled:allowed,staleTime:15000,gcTime:0,refetchInterval:30000,refetchIntervalInBackground:false,retry:false});
 if(!allowed)return null;
 return <><DeveloperDashboard data={query.isError||!query.data?null:{...query.data,browserOnline:navigator.onLine}} loading={query.isFetching} error={query.isError} refresh={query.refetch} openSupport={setSupport} executeAction={async action=>{const {data}=await api.post('/support/dev/test',{action,confirmed:['socket_ping','force_resync','test_audit'].includes(action)},{skipGlobalErrorBanner:true});return {ok:data.success===true,summary:data.summary}}}/>{support&&<SupportModal initialSection={support==='nativeqa'?'dev':support==='release'?'releases':'tickets'} scope="unit" onClose={()=>setSupport(null)}/>}</>
}
