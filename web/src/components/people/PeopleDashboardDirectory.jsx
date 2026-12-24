import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Link2, Pencil, RefreshCw, Search, X } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useIntegrationStatus } from './PeopleDashboardIntegration';

function Notice({children,error=false}) {
  return <p role={error?'alert':'status'} className={error?'people-dashboard-notice text-danger':'people-dashboard-notice text-work-muted'}>{children}</p>;
}
function PendingDot({partial=false}){return <span className="people-pending-dot" data-tone={partial?"yellow":"red"} aria-label={partial?"Integração parcial":"Em implantação"} title={partial?"Integração parcial":"Em implantação"}/>}
function formatDate(value){const date=new Date(value);return value&&Number.isFinite(date.getTime())?date.toLocaleString('pt-BR'):'Não verificado'}
const emptyOptions=[];
const fields=[
  {id:'name',label:'Nome',value:'name',type:'text'},
  {id:'positionId',label:'Cargo',value:'position',type:'select'},
  {id:'departmentId',label:'Setor',value:'department',type:'select'}
];
function CatalogSelect({label,options,value,onChange,disabled}){
  return <label className="flex flex-col gap-1 text-sm font-semibold">{label}<select className="pos-input glass-select" value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>
    <option value="">Não informado</option>{options.map(o=><option key={o.externalId} value={String(o.externalId)}>{o.name}</option>)}
  </select></label>;
}
function Profile({row,onBack}){
  const {user}=useAuth();
  const qc=useQueryClient();
  const linked=row.link?.id?row.link:null;
  const queryKey=['solides','gestao-profile',user?.id,user?.unitId,linked?.id];
  const query=useQuery({queryKey,queryFn:async({signal})=>(await api.get('/solides/gestao/links/'+encodeURIComponent(linked.id)+'/profile',{signal,skipGlobalErrorBanner:true})).data,enabled:user?.role==='ADMIN'&&!!linked&&linked.status==='linked',retry:false,gcTime:0});
  const profile=query.data;
  const allowed=user?.role==='ADMIN'&&profile?.writeAvailable===true;
  const catalogs=useQuery({queryKey:['solides','gestao','profile-catalogs',user?.id,user?.unitId],queryFn:async({signal})=>{
    const [a,b]=await Promise.all([api.get('/solides/gestao/cargos',{signal}),api.get('/solides/gestao/departamentos',{signal})]);
    return {positionId:a.data?.items||[],departmentId:b.data?.items||[]};
  },enabled:allowed,retry:false,gcTime:0});
  const [draft,setDraft]=useState(null),[base,setBase]=useState(null),[reason,setReason]=useState(''),[review,setReview]=useState(false),[feedback,setFeedback]=useState(null);
  const changes=useMemo(()=>draft&&base?Object.fromEntries(fields.filter(f=>String(draft[f.id]??'')!==String(base[f.id]??'')).map(f=>[f.id,draft[f.id]])):{},[draft,base]);
  const save=useMutation({
    mutationFn:()=>api.patch('/solides/gestao/links/'+encodeURIComponent(linked.id)+'/profile',{version:base.version,changes,confirmed:true,reason:reason.trim()},{skipGlobalErrorBanner:true}),
    onSuccess:({data})=>{
      setDraft(null);setBase(null);setReview(false);setReason('');
      setFeedback(data?.status==='applied'?{ok:true,message:'Alteração confirmada pela Sólides Gestão.'}:{ok:false,message:'A Sólides não confirmou a alteração. É necessária a verificação antes de nova tentativa.'});
      qc.invalidateQueries({queryKey});
      qc.invalidateQueries({queryKey:['solides','directory',user?.id,user?.unitId]});
    },
    onError:error=>{
      setReview(false);setDraft(null);setBase(null);setReason('');
      const conflict=error?.response?.status===409;
      setFeedback({ok:false,message:conflict?'Cadastro alterado na origem. Consulte novamente antes de editar.':'A alteração não foi confirmada. Verifique a origem antes de tentar novamente.'});
      qc.invalidateQueries({queryKey});qc.invalidateQueries({queryKey:['solides','directory',user?.id,user?.unitId]});
    }
  });
  const details=profile||row;
  const canEdit=allowed&&!catalogs.isError&&!catalogs.isPending;
  const update=(id,value)=>{setDraft(old=>({...old,[id]:value}));setReview(false)};
  const start=()=>{setFeedback(null);setBase(profile);setDraft({name:profile.name||'',positionId:String(profile.positionId||''),departmentId:String(profile.departmentId||'')});setReview(false);setReason('')};
  const valueLabel=(id,value)=>id==='name'?value:(catalogs.data?.[id]||[]).find(o=>String(o.externalId)===String(value))?.name||'Não informado';
  const validDraft=!!draft?.name?.trim()&&draft.name.trim().length>=2&&draft.name.trim().length<=160&&(!Object.hasOwn(changes,'positionId')||!!draft.positionId)&&(!Object.hasOwn(changes,'departmentId')||!!draft.departmentId)&&Object.keys(changes).length>0&&reason.trim().length>=8;
  return <div className="flex min-w-0 flex-col gap-3">
    <div className="flex items-center justify-between gap-2"><button type="button" className="voucher-secondary flex gap-2 items-center" onClick={onBack}><ArrowLeft size={16}/> Voltar à lista</button>{!allowed&&<span className="text-xs text-work-muted"><PendingDot partial/> Edição não liberada</span>}</div>
    <article className="voucher-work people-dashboard-info">
      <h2>{details.name||'Colaborador'}</h2>
      <dl className="people-directory-details">
        <div><dt>Cargo</dt><dd>{details.position||'Não informado'}</dd></div><div><dt>Setor</dt><dd>{details.department||'Não informado'}</dd></div>
        <div><dt>Unidade</dt><dd>{details.unit||'Não informado'}</dd></div><div><dt>Origem</dt><dd>Sólides Gestão</dd></div>
        <div><dt>Vínculo Vórtice</dt><dd>{linked?linked.status==='linked'?'Vinculado':'Revalidação necessária':row.linksAvailable===false?'Consulta de vínculo não habilitada':'Não vinculado'}</dd></div>
        <div><dt>Última verificação do vínculo</dt><dd>{formatDate(linked?.verifiedAt)}</dd></div>
      </dl>
      {!linked&&<Notice>O cadastro já existe na Sólides. A Gerência pode associá-lo ao criar ou editar uma conta em Equipes → Acessos. Casos com dados divergentes devem ser revisados em Integrações → Vínculos.</Notice>}
      {linked?.status==='revalidation_required'&&<Notice>O vínculo requer revalidação na seção Integrações antes de qualquer alteração.</Notice>}
      {user?.role==='ADMIN'&&query.isPending&&linked?.status==='linked'&&<Notice>Consultando o cadastro oficial…</Notice>}
      {user?.role!=='ADMIN'&&linked&&<Notice>A edição do perfil oficial é restrita à gerência da unidade.</Notice>}{query.isError&&<Notice error>Não foi possível confirmar o perfil na origem. Nenhuma edição está disponível.</Notice>}
      {profile&&!allowed&&<Notice>{profile?.blockedReason||'A alteração oficial de cadastro ainda não está liberada para este acesso.'}</Notice>}
      {allowed&&catalogs.isError&&<Notice error>Os catálogos oficiais não puderam ser consultados. Tente novamente antes de editar.</Notice>}
      {feedback&&<Notice error={!feedback.ok}>{feedback.message}</Notice>}
      {canEdit&&!draft&&<button type="button" className="btn-secondary flex items-center justify-center gap-2 self-end" onClick={start}><Pencil size={16}/> Editar na Sólides</button>}
    </article>
    {draft&&canEdit&&<article className="voucher-work people-dashboard-info">
      <h2>Alteração oficial</h2><p>Somente os campos alterados e confirmados serão enviados à Sólides. O cadastro operacional do Vórtice permanece separado. Nenhuma senha, CPF ou credencial será enviada pela tela.</p>
      <label className="flex flex-col gap-1 text-sm font-semibold">Nome<input className="pos-input" value={draft.name} maxLength={160} onChange={e=>update('name',e.target.value)}/></label>
      <CatalogSelect label="Cargo" options={catalogs.data?.positionId||emptyOptions} value={draft.positionId} onChange={v=>update('positionId',v)}/>
      <CatalogSelect label="Setor" options={catalogs.data?.departmentId||emptyOptions} value={draft.departmentId} onChange={v=>update('departmentId',v)}/>
      <label className="flex flex-col gap-1 text-sm font-semibold">Justificativa<textarea rows={2} className="pos-input" maxLength={500} value={reason} onChange={e=>{setReason(e.target.value);setReview(false)}} placeholder="Motivo da alteração (mín. 8 caracteres)"/></label>
      {review&&validDraft?<div className="voucher-work people-dashboard-info" role="group" aria-label="Confirmar alteração oficial"><h2>Revise a alteração</h2>{Object.entries(changes).map(([id,val])=><p key={id}>{fields.find(f=>f.id===id)?.label}: {valueLabel(id,base[id])} → <strong>{valueLabel(id,val)}</strong></p>)}<p>O cadastro oficial será alterado. Confirme somente após verificar a identidade e as informações.</p>
        <div className="flex justify-end flex-wrap gap-2"><button type="button" className="btn-secondary" disabled={save.isPending} onClick={()=>setReview(false)}>Voltar</button><button type="button" className="btn-primary" disabled={save.isPending} onClick={()=>save.mutate()}>{save.isPending?'Confirmando…':'Confirmar alteração na Sólides'}</button></div>
      </div>:<div className="flex justify-end flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={()=>setDraft(null)}>Cancelar</button><button type="button" className="btn-primary" disabled={!validDraft} onClick={()=>setReview(true)}>Revisar alteração</button></div>}
    </article>}
  </div>;
}
export function PeopleDashboardDirectory(){
  const {user}=useAuth();
  const status=useIntegrationStatus();
  const [page,setPage]=useState(1),[query,setQuery]=useState(''),[selected,setSelected]=useState(null);
  const configured=status.data?.gestao?.configured===true;
  const dir=useQuery({queryKey:['solides','directory',user?.id,user?.unitId,page],queryFn:async({signal})=>(await api.get('/solides/gestao/collaborators',{params:{page,pageSize:25},signal,skipGlobalErrorBanner:true})).data,enabled:configured,retry:false,staleTime:30_000,gcTime:0});
  const snapshot=useQuery({queryKey:['solides-sync','status',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides-sync/status',{signal,skipGlobalErrorBanner:true})).data,retry:false,staleTime:15_000,gcTime:0});
  const fallback=useQuery({queryKey:['solides-sync','directory',user?.id,user?.unitId,page],queryFn:async({signal})=>(await api.get('/solides-sync/directory',{params:{page,pageSize:25},signal,skipGlobalErrorBanner:true})).data,
    enabled:configured&&dir.isError&&!!snapshot.data?.lastSyncedAt,retry:false,gcTime:0});
  const referenceAvailable=dir.isError&&fallback.isSuccess&&!!fallback.data?.lastSyncedAt&&
    new Date(fallback.data.lastSyncedAt).getTime()===new Date(snapshot.data?.lastSyncedAt).getTime();
  const reference=referenceAvailable?fallback.data:null;
  const current=dir.isSuccess?dir.data:reference;
  const source=Array.isArray(current?.items)?current.items:[];
  const rows=useMemo(()=>source.filter(row=>[row.name,row.position,row.department,row.registration].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR')))),[source,query]);
  if(status.isPending)return <Notice>Verificando a integração com a Sólides Gestão…</Notice>;
  if(status.isError)return <Notice error>Não foi possível verificar a configuração da integração.</Notice>;
  if(!configured)return <article className="people-dashboard-empty voucher-work"><Link2 size={24}/><h2>Colaboradores da Sólides Gestão</h2><span className="people-dashboard-state"><PendingDot/> Integração pendente</span><p>Configure a integração oficial para consultar a equipe. As contas operacionais existentes continuam disponíveis em Acessos, sem substituição ou sincronização automática.</p></article>;
  if(selected&&!referenceAvailable&&dir.isSuccess)return <Profile key={selected.externalId} row={{...(source.find(row=>row.externalId===selected.externalId)||selected),linksAvailable:dir.data?.linksAvailable}} onBack={()=>setSelected(null)}/>;
  return <div className="flex min-w-0 flex-col gap-3">
    <article className="voucher-work people-dashboard-info"><div className="flex flex-wrap items-center justify-between gap-2"><h2>Diretório oficial de colaboradores</h2><span className="people-dashboard-state">Sólides Gestão</span></div><p className="people-provider-note people-directory-intro">Os nomes, cargos e setores vêm diretamente da Sólides. Gerencie as contas, credenciais e permissões locais apenas em Acessos. Não são criadas contas automaticamente.</p><span className="text-xs text-work-muted">Consulta recebida: {dir.isSuccess?formatDate(dir.data?.checkedAt||dir.dataUpdatedAt):'Ainda não confirmada'}</span>{snapshot.data?.lastSyncedAt&&<span className="text-xs text-work-muted">Última reconciliação confirmada: {formatDate(snapshot.data.lastSyncedAt)}</span>}</article>
    <div className="flex items-center flex-wrap justify-between gap-2"><label className="voucher-list-search people-dashboard-search"><Search size={16}/><input type="search" className="pos-input" aria-label="Buscar colaboradores nesta página" value={query} placeholder="Buscar nesta página" onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" aria-label="Limpar busca" onClick={()=>setQuery('')}><X size={14}/></button>}</label><button type="button" className="voucher-secondary flex items-center gap-2" disabled={dir.isFetching} onClick={()=>dir.refetch()}><RefreshCw size={15} className={dir.isFetching?'animate-spin':undefined}/> Atualizar</button></div>
    {referenceAvailable&&<Notice error>A consulta ao vivo falhou. Exibindo somente a cópia de referência confirmada em {formatDate(reference.lastSyncedAt)}. Não é possível editar ou confirmar vínculos por esta cópia.</Notice>}
    {dir.isPending?<Notice>Consultando diretório…</Notice>:dir.isError&&!referenceAvailable?<Notice error>{fallback.isFetching?'Consulta ao vivo indisponível. Verificando a última referência…':'Não foi possível consultar a origem e não há cópia de referência válida.'}</Notice>:<ul className="people-directory-list">{rows.map(row=><li key={row.externalId} className="voucher-work"><button type="button" className="people-directory-row" onClick={()=>setSelected(row)} disabled={referenceAvailable}><div className="min-w-0"><strong>{row.name||'Nome não informado'}</strong><span>{[row.position,row.department].filter(Boolean).join(' · ')||'Cargo e setor não informados'}</span></div><div className="people-directory-row-status"><span className="text-xs">{row.active===false?'Inativo':row.active===true?'Ativo':'Status não informado'}</span><span className="text-xs text-work-muted">{row.link?.status==='linked'?'Vinculado':row.link?'Revalidação necessária':!referenceAvailable&&dir.data?.linksAvailable===true&&Object.hasOwn(row,'link')?'Sem vínculo':'Vínculo não verificado'}</span></div><ArrowRight size={17}/></button></li>)}</ul>}
    {(dir.isSuccess||referenceAvailable)&&rows.length===0&&<Notice>Nenhum resultado nesta página.</Notice>}
    <div className="flex items-center justify-end gap-2"><button className="btn-secondary" type="button" aria-label="Página anterior" disabled={page<=1||dir.isFetching} onClick={()=>{setPage(p=>p-1);setQuery('')}}><ArrowLeft size={16}/></button><span className="text-xs">Página {page}</span><button className="btn-secondary" type="button" aria-label="Próxima página" disabled={!current?.hasMore||dir.isFetching||fallback.isFetching} onClick={()=>{setPage(p=>p+1);setQuery('')}}><ArrowRight size={16}/></button></div>
  </div>;
}
export function PeopleDashboardOfficialCatalogs(){
  const {user}=useAuth(),status=useIntegrationStatus(),qc=useQueryClient();
  const enabled=status.data?.gestao?.configured===true;
  const available=status.data?.gestao?.catalogWriteAvailable===true;
  const allowed=available&&user?.role==='ADMIN';
  const [tab,setTab]=useState('cargos'),[search,setSearch]=useState(''),[draft,setDraft]=useState(null),[feedback,setFeedback]=useState(null),[review,setReview]=useState(false);
  const base=['solides','official-catalog',user?.id,user?.unitId,tab];
  const q=useQuery({queryKey:base,queryFn:async({signal})=>(await api.get('/solides/gestao/'+tab,{signal,skipGlobalErrorBanner:true})).data,enabled,retry:false,gcTime:0});
  const load=useMutation({mutationFn:async(row)=>(await api.get('/solides/gestao/'+tab+'/'+encodeURIComponent(row.externalId)+'/review',{skipGlobalErrorBanner:true})).data,onSuccess:data=>{setDraft({...data,reason:''});setReview(false);setFeedback(null)},onError:()=>setFeedback({ok:false,message:'Não foi possível revisar o cadastro oficial.'})});
  const save=useMutation({mutationFn:()=>{const body={name:draft.name.trim(),reason:draft.reason.trim(),confirmed:true,...(draft.externalId?{version:draft.version}:{})};return draft.externalId?api.patch('/solides/gestao/'+tab+'/'+encodeURIComponent(draft.externalId),body,{skipGlobalErrorBanner:true}):api.post('/solides/gestao/'+tab,body,{skipGlobalErrorBanner:true});},onSuccess:({data})=>{if(data?.verified!==true){setFeedback({ok:false,message:'Resultado não confirmado. Confira a origem oficial.'});return}setFeedback({ok:true,message:'Alteração confirmada na Sólides Gestão.'});setDraft(null);setReview(false);qc.invalidateQueries({queryKey:['solides','official-catalog',user?.id,user?.unitId]});qc.invalidateQueries({queryKey:['solides','insights',user?.id,user?.unitId]});qc.invalidateQueries({queryKey:['solides','directory',user?.id,user?.unitId]});},onError:error=>{setReview(false);setDraft(null);q.refetch();setFeedback({ok:false,message:error?.response?.status===409?'O cadastro mudou ou o nome já existe. Revise a lista.':'A gravação não foi confirmada. Confira o catálogo oficial antes de tentar novamente.'})}});
  const rows=(q.data?.items||[]).filter(row=>String(row.name||'').toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')));
  const busy=save.isPending||load.isPending;
  const selectTab=id=>{setTab(id);setSearch('');setDraft(null);setReview(false);setFeedback(null)};
  const valid=!!draft?.name?.trim()&&draft.name.trim().length>=2&&draft.name.trim().length<=120&&draft.reason.trim().length>=8;
  if(status.isPending)return <Notice>Verificando integração.</Notice>;
  if(!enabled)return <Notice error={status.isError}>Integração oficial ainda não disponível nesta unidade.</Notice>;
  return <div className="flex flex-col gap-3 min-w-0">
    <article className="voucher-work people-dashboard-info"><div className="flex justify-between items-center gap-2"><h2>Catálogo oficial de cargos e setores</h2>{allowed&&<button type="button" className="btn-primary shrink-0" aria-label={tab==='cargos'?'Novo cargo':'Novo setor'} disabled={busy||q.isError} onClick={()=>{setDraft({name:'',reason:''});setReview(false);setFeedback(null)}}>+ {tab==='cargos'?'Cargo':'Setor'}</button>}</div><p className="people-provider-note">Origem: Sólides Gestão. {available?'Criação e edição de nomes homologadas. A alteração vale para o catálogo da empresa; cargos e setores existentes não são excluídos por este painel.':'Consulta disponível; criação e edição pelo Vórtice aguardam liberação.'}</p><span className="text-xs text-work-muted">{q.isSuccess?'Consulta recebida em '+formatDate(q.dataUpdatedAt):'Consulta ainda não confirmada'}</span>{!available&&<span className="people-dashboard-state"><PendingDot partial/> Edição pendente</span>}</article>
    {feedback&&<Notice error={!feedback.ok}>{feedback.message}</Notice>}
    {draft&&allowed?<article className="voucher-work people-dashboard-info"><h2>{draft.externalId?'Editar nome':'Novo '+(tab==='cargos'?'cargo':'setor')}</h2><label className="flex flex-col gap-1 text-sm">Nome<input className="pos-input" value={draft.name} maxLength={120} onChange={e=>{setDraft({...draft,name:e.target.value});setReview(false)}} disabled={busy}/></label><label className="flex flex-col gap-1 text-sm">Justificativa<textarea className="pos-input" value={draft.reason} maxLength={240} rows={2} onChange={e=>{setDraft({...draft,reason:e.target.value});setReview(false)}} disabled={busy}/></label>{review&&<p role="status">Confirmar {draft.externalId?'alteração':'criação'} de <strong>{draft.name}</strong> no catálogo oficial da empresa? A alteração pode ser vista por outras unidades que utilizem o mesmo catálogo.</p>}<div className="flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={busy} onClick={()=>{setDraft(null);setReview(false)}}>Cancelar</button><button type="button" className="btn-primary" disabled={!valid||busy} onClick={()=>review?save.mutate():setReview(true)}>{busy?'Aguarde…':review?'Confirmar':'Revisar'}</button></div></article>:<>
    <div className="voucher-list-tools"><div className="voucher-list-filters">{[['cargos','Cargos'],['departamentos','Setores']].map(([id,label])=><button type="button" key={id} className="voucher-secondary" aria-pressed={tab===id} disabled={busy} onClick={()=>selectTab(id)}>{label}</button>)}</div><select className="workspace-filter-select glass-select pos-input" value={tab} aria-label="Catálogo" disabled={busy} onChange={e=>selectTab(e.target.value)}><option value="cargos">Cargos</option><option value="departamentos">Setores</option></select><label className="voucher-list-search"><Search size={16}/><input type="search" className="pos-input" value={search} placeholder="Buscar" aria-label="Buscar no catálogo" onChange={e=>setSearch(e.target.value)}/></label></div>
    {q.isPending?<Notice>Consultando catálogo.</Notice>:q.isError?<Notice error>Não foi possível consultar o catálogo oficial.</Notice>:<ul className="people-dashboard-catalog-list">{rows.map(row=><li className="voucher-work people-insight-row" key={row.externalId}><strong className="min-w-0">{row.name}</strong>{allowed&&<button type="button" className="voucher-secondary shrink-0" aria-label={'Editar '+row.name} disabled={busy} onClick={()=>load.mutate(row)}><Pencil size={16}/></button>}</li>)}</ul>}
    {q.isSuccess&&rows.length===0&&<Notice>Nenhum resultado encontrado.</Notice>}
    </>}
  </div>;
}