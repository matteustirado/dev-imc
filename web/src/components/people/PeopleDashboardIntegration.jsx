import { useMemo, useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Link2, RefreshCw, Search, X } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';

export function useIntegrationStatus(){
  const {user}=useAuth();
  return useQuery({queryKey:['solides','status',user?.id,user?.unitId],queryFn:async({signal})=> (await api.get('/solides/status',{signal})).data,retry:false,staleTime:30_000,gcTime:0});
}

function ErrorNotice({children}){
  return <p role="alert" className="text-danger text-sm rounded-xl border border-danger/30 p-3">{children}</p>;
}

function ConnectionCard({kind,label,config}){
  const [result,setResult]=useState(null);
  const [checking,setChecking]=useState(false);
  async function check(){
    setResult(null);
    setChecking(true);
    try{
      const {data}=await api.get('/solides/'+kind+'/connection');
      setResult(data?.status==='connected'?{ok:true,date:data.checkedAt}:{ok:false});
    }catch{
      setResult({ok:false});
    }finally{setChecking(false)}
  }
  return <article className="voucher-work people-dashboard-integration-card">
    <Link2 size={24} aria-hidden="true"/>
    <h2>{label}</h2>
    <span className="people-dashboard-state">{config?.configured?'Configurada':'Não configurada'}</span>
    <p className="text-sm text-work-muted">{config?.configured?'A credencial está configurada. O teste confirma somente a conexão; os dados exigem a validação da unidade.':'A credencial desta integração deve ser cadastrada no servidor, com acesso autorizado para a empresa.'}</p>
    <button type="button" className="btn-secondary flex items-center justify-center gap-2" onClick={check} disabled={!config?.configured||checking}><RefreshCw className={checking?'animate-spin':undefined} size={15}/>{checking?'Consultando…':'Testar conexão'}</button>
    {result&&(result.ok?<p role="status" className="text-success text-sm">Conexão confirmada{result.date?' em '+new Date(result.date).toLocaleString('pt-BR'):''}.</p>:<ErrorNotice>Não foi possível confirmar a conexão. Verifique as permissões e a disponibilidade do serviço.</ErrorNotice>)}
  </article>;
}

export function PeopleDashboardDpLinks(){
  const {user}=useAuth();
  const qc=useQueryClient();
  const key=['solides','dp-links',user?.id,user?.unitId];
  const [confirm,setConfirm]=useState(false),[feedback,setFeedback]=useState(''),[revokeId,setRevokeId]=useState(null),[reason,setReason]=useState('');
  const result=useQuery({queryKey:key,queryFn:async({signal})=>(await api.get('/solides/dp/links',{signal})).data,retry:false,gcTime:0,staleTime:0});
  const data=result.data;
  const approve=useMutation({mutationFn:()=>api.post('/solides/dp/links',{confirmed:true,version:data.reviewVersion}),onSuccess:({data})=>{setFeedback(data.linked+' vínculos DP confirmados. Os acessos existentes não foram alterados.');setConfirm(false);qc.invalidateQueries({queryKey:key})},onError:()=>{setFeedback('A lista mudou ou a confirmação não foi concluída. Revise novamente.');setConfirm(false);qc.invalidateQueries({queryKey:key})}});
  const revoke=useMutation({mutationFn:()=>api.delete('/solides/dp/links/'+encodeURIComponent(revokeId),{data:{confirmed:true,reason:reason.trim()}}),onSuccess:()=>{setFeedback('Vínculo DP removido; os cadastros e acessos foram preservados.');setRevokeId(null);setReason('');qc.invalidateQueries({queryKey:key})},onError:()=>setFeedback('Não foi possível remover o vínculo.')});
  const busy=approve.isPending||revoke.isPending;
  if(result.isPending)return <p role="status">Comparando os cadastros oficiais.</p>;
  if(result.isError)return <ErrorNotice>Não foi possível conferir os vínculos DP. <button type="button" className="underline" onClick={()=>result.refetch()}>Tentar novamente</button></ErrorNotice>;
  const s=data?.summary||{};
  return <section className="people-dashboard-info voucher-work">
    <h2>Vínculos do Departamento Pessoal</h2>
    <p className="people-provider-note">A conferência utiliza os identificadores da Sólides em memória. Os registros sem correspondência ficam pendentes; nenhuma permissão, conta ou cadastro é sobrescrito.</p>
    <dl className="people-directory-details"><div><dt>DP ativo</dt><dd>{s.dpActive??'—'}</dd></div><div><dt>Correspondências</dt><dd>{s.matched??'—'}</dd></div><div><dt>Já vinculados</dt><dd>{s.alreadyLinked??0}</dd></div><div><dt>Prontos para confirmar</dt><dd>{s.ready??0}</dd></div><div><dt>Somente no DP</dt><dd>{s.dpOnly??0}</dd></div><div><dt>Somente no RH</dt><dd>{s.rhOnly??0}</dd></div><div><dt>Revisão necessária</dt><dd>{(s.ambiguous??0)+(s.nameReview??0)+(s.unlinked??0)+(s.ineligible??0)+(s.conflicts??0)+(s.dpMissingIdentifier??0)+(s.rhMissingIdentifier??0)}</dd></div></dl>
    {feedback&&<p role="status">{feedback}</p>}
    <ul className="people-dashboard-catalog-list">{data?.candidates?.map(row=><li key={row.userId} className="voucher-work"><strong>{row.localName}</strong><span className="text-xs text-work-muted">DP: {row.name}</span></li>)}</ul>
    {data?.canApprove&&data?.candidates?.length>0&&<button type="button" className="btn-primary" disabled={busy||result.isFetching} onClick={()=>{setConfirm(true);setRevokeId(null)}}>Revisar {data.candidates.length} vínculos</button>}
    {confirm&&<div role="group" aria-label="Confirmar vínculos DP" className="voucher-work people-dashboard-info"><p>Confirmar somente as correspondências oficiais listadas? Nenhum acesso será alterado.</p><div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" disabled={busy} onClick={()=>setConfirm(false)}>Voltar</button><button type="button" className="btn-primary" disabled={busy||result.isFetching} onClick={()=>approve.mutate()}>Confirmar vínculos</button></div></div>}
    {data?.existing?.length>0&&<><h3>Vínculos DP existentes</h3><ul className="people-dashboard-catalog-list">{data.existing.map(row=><li key={row.id} className="voucher-work"><strong>{row.name}</strong><span className="text-xs text-work-muted">{row.status==='linked'?'Vinculado':'Revalidação necessária'}</span>{data.canApprove&&<button type="button" className="btn-secondary self-end" disabled={busy} onClick={()=>{setRevokeId(row.id);setReason('');setConfirm(false)}}>Revisar remoção</button>}{revokeId===row.id&&<div className="flex flex-col gap-2"><label>Justificativa<input className="pos-input w-full" value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label><div className="flex gap-2"><button type="button" className="btn-secondary" onClick={()=>setRevokeId(null)}>Cancelar</button><button type="button" className="btn-primary" disabled={busy||reason.trim().length<8} onClick={()=>revoke.mutate()}>Remover vínculo</button></div></div>}</li>)}</ul></>}
    <button type="button" className="btn-secondary" disabled={busy||result.isFetching} onClick={()=>{setConfirm(false);result.refetch()}}>Atualizar comparação</button>
  </section>;
}

export function PeopleDashboardIntegration(){
  const {data,isPending,isError,refetch}=useIntegrationStatus();
  const [showDpDirectory,setShowDpDirectory]=useState(false);
  const [showDpLinks,setShowDpLinks]=useState(false);
  if(isPending)return <p className="text-sm text-work-muted" role="status">Verificando configuração…</p>;
  if(isError)return <ErrorNotice>Não foi possível consultar a configuração da integração. <button className="underline" type="button" onClick={()=>refetch()}>Tentar novamente</button></ErrorNotice>;
  return <div className="people-dashboard-integration">
    <div className="people-dashboard-info voucher-work"><h2>Integrações oficiais</h2><p className="people-provider-note">A Sólides Gestão é a origem oficial de nomes, cargos e setores. Os dados são consultados com segurança; alterações são permitidas somente após confirmação da origem e liberação explícita. O DP será a fonte principal após validação da unidade e comparação dos vínculos. Até lá, nenhuma origem é substituída.</p></div>
    <div className="people-dashboard-integration-grid"><ConnectionCard kind="gestao" label="Sólides Gestão" config={data?.gestao}/><ConnectionCard kind="dp" label="Sólides DP" config={data?.dp}/></div>
    {data?.dp?.readEnabled===true&&<section className="people-dashboard-info voucher-work">
      <div className="flex items-center justify-between gap-2"><h2>Diretório do DP</h2><button type="button" className="btn-secondary" onClick={()=>setShowDpDirectory(value=>!value)}>{showDpDirectory?'Recolher':'Consultar'}</button></div>
      <p>Consulta oficial somente leitura. Os cadastros da Gestão e os acessos do Vórtice permanecem inalterados.</p>
      {showDpDirectory&&<PeopleDashboardCatalog kind="dp-directory"/>}
    </section>}
    {data?.dp?.readEnabled===true&&<section className="people-dashboard-info voucher-work">
      <div className="flex justify-between items-center gap-2"><h2>Conferência de vínculos DP</h2><button type="button" className="btn-secondary" onClick={()=>setShowDpLinks(x=>!x)}>{showDpLinks?'Recolher':'Revisar'}</button></div>
      {showDpLinks&&<PeopleDashboardDpLinks/>}
    </section>}
    <p className="people-provider-note text-sm text-work-muted">A marcação de ponto ao vivo ainda não está disponível no Vórtice. Utilize o canal oficial da Sólides para registrar a jornada.</p>
  </div>;
}

const CATALOGS={
  "dp-directory":{api:"dp/collaborators",provider:"dp",label:"Colaboradores da unidade",description:"Lista do Departamento Pessoal. Cadastro sem vínculo não altera permissões nem cria conta.",fields:["name","position","workplace","active"]},
  roles:{api:'gestao/collaborators',provider:'gestao',label:'Cargos e setores dos colaboradores',description:'A consulta mostra o cargo e o setor dos colaboradores nesta página. A edição e a consolidação de cadastros ainda não estão disponíveis.',fields:['name','position','department']},
  organization:{api:'gestao/collaborators',provider:'gestao',label:'Organização',description:'Consulta aos colaboradores e gestores informados pela Sólides. A visualização hierárquica completa e os vínculos ainda não estão disponíveis.',fields:['name','manager','department']},
  schedules:{api:'dp/work-schedules',provider:'dp',label:'Escalas cadastradas',description:'Consulta ao cadastro de escalas do DP. A distribuição individual, alterações e marcações reais da jornada ainda não estão disponíveis.',fields:['name']},
  adjustments:{api:'dp/adjustment-reasons',provider:'dp',label:'Motivos de ajuste de ponto',description:'Consulta ao catálogo de motivos do DP. Esta tela não registra nem aprova ajustes.',fields:['name']}
};
function safeText(value){
  if(typeof value==='string'||typeof value==='number')return String(value);
  if(typeof value==='boolean')return value?'Ativo':'Desligado';
  if(value&&typeof value==='object'&&typeof value.name==='string')return value.name;
  return '';
}
export function PeopleDashboardCatalog({kind}){
  const spec=CATALOGS[kind];
  const {user}=useAuth();
  const [page,setPage]=useState(1);
  const [search,setSearch]=useState('');
  const status=useIntegrationStatus();
  const configured=spec.provider==='dp'?status.data?.dp?.readEnabled===true:status.data?.gestao?.configured===true;
  const query=useQuery({
    queryKey:['solides','catalog',user?.id,user?.unitId,spec.api,page],
    queryFn:async({signal})=> (await api.get('/solides/'+spec.api,{params:{page,pageSize:25},signal})).data,
    enabled:configured,retry:false,staleTime:30_000,gcTime:0
  });
  const rows=useMemo(()=>{
    const term=search.trim().toLocaleLowerCase('pt-BR');
    const source=Array.isArray(query.data?.items)?query.data.items:[];
    return source.filter(row=>spec.fields.some(f=>safeText(row[f]).toLocaleLowerCase('pt-BR').includes(term)));
  },[query.data,search,spec]);
  if(status.isPending)return <p role="status" className="text-sm text-work-muted">Verificando configuração…</p>;
  if(status.isError)return <ErrorNotice>Não foi possível verificar a conexão com a Sólides.</ErrorNotice>;
  if(!configured)return <div className="people-dashboard-empty voucher-work"><Link2 size={24}/><h2>{spec.label}</h2><p>Integração não configurada para esta unidade.</p></div>;
  return <div className="flex flex-col gap-3 min-w-0">
    <div className="people-dashboard-info voucher-work"><h2>{spec.label}</h2><p className="people-provider-note">{spec.description}</p></div>
    <label className="voucher-list-search people-dashboard-search"><Search size={16}/><input type="search" className="pos-input" aria-label="Buscar na página" value={search} placeholder="Buscar na página" onChange={event=>setSearch(event.target.value)}/>{search&&<button type="button" aria-label="Limpar busca" onClick={()=>setSearch('')}><X size={14}/></button>}</label>
    {query.isPending?<p role="status" className="text-sm text-work-muted">Carregando consulta…</p>:query.isError?<ErrorNotice>Não foi possível consultar os dados da Sólides. <button className="underline" onClick={()=>query.refetch()} type="button">Tentar novamente</button></ErrorNotice>:<><ul className="people-dashboard-catalog-list">{rows.map((row,i)=><li className="voucher-work" key={String(row.externalId??i)}>{spec.fields.map((field,index)=>{const label=safeText(row[field]);return label&&(index===0?<strong key={field}>{label}</strong>:<span key={field} className="text-work-muted text-xs">{field==='manager'?'Gestor: ':field==='position'?'Cargo: ':field==='workplace'?'Local: ':field==='active'?'Situação: ':'Setor: '}{label}</span>)})}</li>)}</ul>{rows.length===0&&<p className="text-sm text-work-muted">Nenhum resultado nesta página.</p>}</>}
    <div className="flex justify-end items-center gap-2"><button type="button" className="btn-secondary" disabled={page<=1||query.isFetching} onClick={()=>setPage(p=>p-1)} aria-label="Página anterior"><ArrowLeft size={17}/></button><span className="text-xs">Página {page}</span><button type="button" className="btn-secondary" disabled={!query.data?.hasMore||query.isFetching} onClick={()=>setPage(p=>p+1)} aria-label="Próxima página"><ArrowRight size={17}/></button></div>
  </div>;
}

export function PeopleDashboardLinks(){
  const {user}=useAuth();
  const qc=useQueryClient();
  const allowed=user?.role==='ADMIN' && resolveEffectiveRole(user)==='ADMIN';
  const [linkPage,setLinkPage]=useState(1);
  const keyBase=['solides','links',user?.id,user?.unitId];
  const key=[...keyBase,linkPage];
  const list=useQuery({queryKey:key,queryFn:async({signal})=>(await api.get('/solides/links',{signal,params:{page:linkPage,pageSize:25}})).data,enabled:!!user?.id,retry:false,gcTime:0});
  const enabled=list.data?.enabled===true;
  const [page,setPage]=useState(1),[externalId,setExternalId]=useState(''),[localId,setLocalId]=useState(''),[reason,setReason]=useState(''),[confirm,setConfirm]=useState(false),[removeId,setRemoveId]=useState(null),[feedback,setFeedback]=useState('');
  const team=useQuery({queryKey:['solides','link-targets',user?.id,user?.unitId],queryFn:async({signal})=>{
    const {data}=await api.get('/team',{signal});
    return (data?.fixed||[]).filter(member=>member.isActive&&member.role!=='DEVELOPER'&&!['SYSTEM','DEVELOPER'].includes(resolveEffectiveRole(member))).map(m=>({id:m.id,name:m.name}));
  },enabled:enabled&&allowed,retry:false,gcTime:0});
  const staff=useQuery({queryKey:['solides','link-source',user?.id,user?.unitId,page],queryFn:async({signal})=>(await api.get('/solides/gestao/collaborators',{params:{page,pageSize:25},signal})).data,enabled:enabled&&allowed,retry:false,gcTime:0});
  const linked=Array.isArray(list.data?.items)?list.data.items:[];
  const localName=(id)=>team.data?.find(m=>String(m.id)===String(id))?.name||'Colaborador vinculado';
  const source=staff.data?.items?.find(m=>String(m.externalId)===externalId);
  const local=team.data?.find(m=>String(m.id)===localId);
  const save=useMutation({
    mutationFn:()=>api.post('/solides/links',{userId:localId,gestaoExternalId:externalId,confirmed:true,reason:reason.trim()}),
    onSuccess:()=>{qc.invalidateQueries({queryKey:keyBase});setFeedback('Vínculo gravado e verificado pela API.');setExternalId('');setLocalId('');setReason('');setConfirm(false)},
    onError:()=>{setFeedback('Não foi possível confirmar o vínculo. Revise os dados e as permissões antes de tentar novamente.');setConfirm(false)}
  });
  const remove=useMutation({
    mutationFn:()=>api.delete('/solides/links/'+encodeURIComponent(removeId),{data:{confirmed:true,reason:reason.trim()}}),
    onSuccess:()=>{qc.invalidateQueries({queryKey:keyBase});setFeedback('Vínculo removido. O cadastro original foi preservado.');setRemoveId(null);setReason('');setConfirm(false)},
    onError:()=>{setFeedback('Não foi possível confirmar a remoção.');setConfirm(false)}
  });
  const busy=save.isPending||remove.isPending;
  if(list.isPending)return <p role="status" className="text-sm text-work-muted">Consultando vínculos…</p>;
  if(list.isError)return <ErrorNotice>Não foi possível consultar os vínculos. A integração pode ainda não estar liberada para esta unidade.</ErrorNotice>;
  if(!enabled)return <div className="people-dashboard-empty voucher-work"><Link2 size={24}/><h2>Vínculos ainda não habilitados</h2><p>O vínculo entre as contas requer a configuração oficial e a liberação de uma migração. Nenhum cadastro foi alterado.</p></div>;
  return <div className="flex flex-col gap-3">
    <div className="people-dashboard-info voucher-work"><h2>Vínculos entre contas</h2><p className="people-provider-note">Associe explicitamente um colaborador do Vórtice ao cadastro da Sólides Gestão. A associação não modifica o cadastro, as permissões ou a jornada.</p></div>
    {feedback&&<p role="status" className="text-sm text-work-muted">{feedback}</p>}
    {allowed&&<section className="people-dashboard-info voucher-work">
      <h2>Novo vínculo</h2>
      {team.isError||staff.isError?<ErrorNotice>Não foi possível carregar os colaboradores para vinculação.</ErrorNotice>:<>
      <label className="flex flex-col gap-1 text-sm">Colaborador Vórtice<select className="pos-input glass-select w-full" aria-label="Colaborador Vórtice" value={localId} onChange={e=>{setLocalId(e.target.value);setConfirm(false);setRemoveId(null)}} disabled={busy||team.isPending}><option value="">Selecione</option>{(team.data||[]).filter(row=>!linked.some(link=>String(link.userId)===String(row.id))).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm">Cadastro Sólides Gestão<select className="pos-input glass-select w-full" aria-label="Cadastro Sólides Gestão" value={externalId} onChange={e=>{setExternalId(e.target.value);setConfirm(false);setRemoveId(null)}} disabled={busy||staff.isPending}><option value="">Selecione</option>{(staff.data?.items||[]).filter(row=>row.active!==false&&!linked.some(link=>String(link.gestaoExternalId)===String(row.externalId))).map(row=><option key={row.externalId} value={row.externalId}>{row.name}{row.registration?' · '+row.registration:''}</option>)}</select></label>
      <div className="flex items-center justify-end gap-2"><button type="button" className="btn-secondary" aria-label="Página anterior" disabled={page<=1||busy||staff.isFetching} onClick={()=>{setPage(p=>p-1);setExternalId('');setConfirm(false)}}><ArrowLeft size={15}/></button><span className="text-xs">Página {page}</span><button type="button" className="btn-secondary" aria-label="Próxima página" disabled={!staff.data?.hasMore||busy||staff.isFetching} onClick={()=>{setPage(p=>p+1);setExternalId('');setConfirm(false)}}><ArrowRight size={15}/></button></div>
      <label className="flex flex-col gap-1 text-sm">Justificativa<input className="pos-input" value={reason} maxLength={500} onChange={e=>{setReason(e.target.value);setConfirm(false)}} placeholder="Motivo da associação (mín. 8 caracteres)"/></label>
      <button className="btn-primary" type="button" disabled={!local||!source||reason.trim().length<8||busy} onClick={()=>{setRemoveId(null);setConfirm(true)}}>Revisar vínculo</button>
      {confirm&&!removeId&&local&&source&&<div className="people-dashboard-info voucher-work" role="group" aria-label="Confirmar associação"><strong>Confirme a associação</strong><p>{local.name} (Vórtice) → {source.name} (Sólides Gestão)</p><p>Esta ação cria um vínculo verificável entre as duas identidades.</p><div className="flex flex-wrap gap-2"><button className="btn-secondary" disabled={busy} onClick={()=>setConfirm(false)} type="button">Cancelar</button><button type="button" className="btn-primary" disabled={busy} onClick={()=>save.mutate()}>{busy?'Confirmando…':'Confirmar vínculo'}</button></div></div>}
      </>}
    </section>}
    <section className="people-dashboard-info voucher-work"><h2>Vínculos existentes</h2>{linked.length===0&&<p>Nenhum vínculo cadastrado.</p>}
      <ul className="people-dashboard-catalog-list">{linked.map(link=><li key={link.id} className="voucher-work"><strong>{localName(link.userId)}</strong><span className="text-xs text-work-muted">ID Sólides: {link.gestaoExternalId}</span>{link.status==="revalidation_required"&&<span className="text-sm text-warning">Revalidação necessária após alteração da credencial.</span>}{link.approvedAt&&<span className="text-xs text-work-muted">Aprovado em {new Date(link.approvedAt).toLocaleString('pt-BR')}</span>}{allowed&&list.data?.canRevoke&&<button className="btn-secondary self-end" type="button" disabled={busy} onClick={()=>{setRemoveId(link.id);setReason('');setConfirm(true)}}>Revisar remoção</button>}
      {confirm&&removeId===link.id&&<div role="group" aria-label="Confirmar remoção" className="people-dashboard-info voucher-work"><p>Remover somente a associação entre contas? Nenhum cadastro original será excluído.</p><label className="text-sm">Justificativa<input value={reason} className="pos-input w-full" maxLength={500} onChange={e=>setReason(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button className="btn-secondary" type="button" disabled={busy} onClick={()=>{setConfirm(false);setRemoveId(null);setReason('')}}>Cancelar</button><button className="btn-primary" type="button" disabled={busy||reason.trim().length<8} onClick={()=>remove.mutate()}>Confirmar remoção</button></div></div>}</li>)}</ul>
      <div className="flex items-center justify-end gap-2"><button type="button" className="btn-secondary" aria-label="Vínculos, página anterior" disabled={linkPage<=1||list.isFetching||busy} onClick={()=>{setLinkPage(p=>p-1);setConfirm(false);setRemoveId(null)}}><ArrowLeft size={15}/></button><span className="text-xs">Página {linkPage}</span><button type="button" className="btn-secondary" aria-label="Vínculos, próxima página" disabled={!list.data?.hasMore||list.isFetching||busy} onClick={()=>{setLinkPage(p=>p+1);setConfirm(false);setRemoveId(null)}}><ArrowRight size={15}/></button></div>
    </section>
  </div>;
}

const auditLabels={
  SOLIDES_GESTAO_SYNC_COMPLETED:'Sincronização concluída',
  SOLIDES_GESTAO_SYNC_FAILED:'Sincronização não concluída',
  SOLIDES_GESTAO_LINK_APPROVED:'Vínculo confirmado',
  SOLIDES_GESTAO_LINK_REVOKED:'Vínculo removido',
  SOLIDES_CATALOG_REQUESTED:'Alteração de catálogo solicitada',
  SOLIDES_CATALOG_VERIFIED:'Alteração de catálogo verificada',
  SOLIDES_CATALOG_REVIEW_REQUIRED:'Alteração de catálogo requer revisão',
  SOLIDES_GESTAO_PROFILE_WRITE_ATTEMPT:'Edição cadastral solicitada',
  SOLIDES_GESTAO_PROFILE_WRITE_REJECTED:'Edição cadastral recusada',
  SOLIDES_GESTAO_PROFILE_WRITE_VERIFIED:'Edição cadastral verificada',
  SOLIDES_GESTAO_PROFILE_WRITE_REQUIRES_REVIEW:'Edição cadastral requer revisão'
};
export function useIntegrationAudit(page=1,enabled=true){
  const {user}=useAuth();
  return useQuery({queryKey:['solides-sync','audit',user?.id,user?.unitId,page],queryFn:async({signal})=>(await api.get('/solides-sync/audit',{params:{page,pageSize:25},signal,skipGlobalErrorBanner:true})).data,enabled:enabled&&!!user?.id,retry:false,staleTime:15000,gcTime:0});
}
function IntegrationAuditHistory(){
  const [page,setPage]=useState(1);
  const query=useIntegrationAudit(page);
  return <article className="voucher-work people-dashboard-info"><div className="flex justify-between items-center gap-2"><h2>Histórico de auditoria</h2><button type="button" className="btn-secondary" aria-label="Atualizar histórico" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={16}/></button></div>
    <p>Eventos registrados pelo Vórtice. Sincronizações anteriores à implantação deste histórico podem não estar disponíveis.</p>
    {query.isPending?<p role="status">Consultando histórico.</p>:query.isError?<ErrorNotice>Não foi possível consultar o histórico.</ErrorNotice>:<><ul className="people-dashboard-catalog-list">{query.data?.items?.map(event=><li key={event.id} className="people-insight-line"><strong className="text-sm">{auditLabels[event.action]||'Evento de integração'}</strong><span className="text-xs text-work-muted text-right">{new Date(event.createdAt).toLocaleString('pt-BR')}</span></li>)}</ul>{!query.data?.items?.length&&<p className="text-xs text-work-muted">Nenhum evento registrado nesta página.</p>}<div className="flex flex-wrap gap-2 justify-end items-center"><button type="button" className="btn-secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)} aria-label="Página anterior"><ArrowLeft size={16}/></button><span className="text-xs">{page}</span><button type="button" className="btn-secondary" disabled={!query.data?.hasMore} onClick={()=>setPage(p=>p+1)} aria-label="Próxima página"><ArrowRight size={16}/></button></div></>}
    </article>;
}
export function PeopleDashboardSync({audit=false}){
  const {user}=useAuth();
  const qc=useQueryClient();
  const key=['solides-sync','status',user?.id,user?.unitId];
  const status=useQuery({queryKey:key,queryFn:async({signal})=>(await api.get('/solides-sync/status',{signal,skipGlobalErrorBanner:true})).data,retry:false,staleTime:15_000,gcTime:0,refetchInterval:q=>q.state.data?.syncing?4000:false});
  const [confirm,setConfirm]=useState(false),[feedback,setFeedback]=useState(null);
  const reconcile=useMutation({
    mutationFn:()=>api.post('/solides-sync/reconcile',{},{skipGlobalErrorBanner:true}),
    onSuccess:({data})=>{
      setConfirm(false);
      setFeedback(data?.synced===true?'Consulta reconciliada com sucesso.':'A conclusão ainda não foi confirmada.');
      qc.invalidateQueries({queryKey:key});
      qc.invalidateQueries({queryKey:['solides','directory',user?.id,user?.unitId]});
    },
    onError:error=>{
      setConfirm(false);
      setFeedback(error?.response?.status===429?'Aguarde um minuto antes de uma nova reconciliação.':'A reconciliação não foi confirmada. Consulte o estado antes de tentar novamente.');
      qc.invalidateQueries({queryKey:key});
    }
  });
  const data=status.data;
  const format=value=>value?new Date(value).toLocaleString('pt-BR'):'Sem registro';
  if(status.isPending)return <p role="status" className="text-sm text-work-muted">Consultando estado da integração…</p>;
  if(status.isError)return <ErrorNotice>Não foi possível consultar a sincronização. <button className="underline" type="button" onClick={()=>status.refetch()}>Tentar novamente</button></ErrorNotice>;
  return <div className="flex flex-col gap-3">
    <article className="voucher-work people-dashboard-info">
      <h2>{audit?'Auditoria — resumo da reconciliação':'Reconciliação do diretório oficial'}</h2>
      <span className="people-dashboard-state">{!data?.enabled||!data?.configured?<><span className="people-pending-dot" aria-label="Em implantação"/> Não habilitada</>:data.syncing?'Em andamento':'Habilitada'}</span>
      <p>{audit?'Este painel reúne o estado da última sincronização e os eventos de integração registrados.':'O processo atualiza somente uma cópia de referência do diretório oficial. Não cria contas, não modifica acessos e não sobrescreve colaboradores locais do Vórtice.'}</p>
      <dl className="people-directory-details">
        <div><dt>Último processamento concluído</dt><dd>{format(data?.lastSyncedAt)}</dd></div>
        <div><dt>Última tentativa</dt><dd>{format(data?.lastAttemptAt)}</dd></div>
        <div><dt>Colaboradores na referência</dt><dd>{typeof data?.count==='number'?data.count:'Não consultado'}</dd></div>
        <div><dt>Webhook</dt><dd>{data?.webhookEnabled?'Configurado':'Não habilitado'}</dd></div>
        <div><dt>Resultado da última tentativa</dt><dd>{data?.lastError?'Falha registrada':data?.syncing?'Em andamento':data?.lastSyncedAt?'Concluída':'Sem registro'}</dd></div>
      </dl>
      {data?.lastError&&<ErrorNotice>A última reconciliação registrou erro. Os dados anteriores foram preservados.</ErrorNotice>}
      {feedback&&<p role="status" className="text-sm text-work-muted">{feedback}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary flex items-center gap-2" onClick={()=>status.refetch()} disabled={status.isFetching}><RefreshCw size={16}/> Atualizar estado</button>
        {!audit&&user?.role==='ADMIN'&&<button type="button" className="btn-primary" disabled={!data?.configured||!data?.enabled||data?.syncing||reconcile.isPending} onClick={()=>{setFeedback(null);setConfirm(true)}}>Revisar reconciliação</button>}
      </div>
      {confirm&&!audit&&<div className="voucher-work people-dashboard-info" role="group" aria-label="Confirmar reconciliação"><h2>Confirme a consulta</h2><p>Atualizar a referência de colaboradores a partir da Sólides Gestão, sem criar contas, modificar registros oficiais nem alterar o acesso local?</p><div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn-secondary" disabled={reconcile.isPending} onClick={()=>setConfirm(false)}>Cancelar</button><button type="button" className="btn-primary" disabled={reconcile.isPending||data?.syncing||!data?.enabled} onClick={()=>reconcile.mutate()}>{reconcile.isPending?'Consultando…':'Confirmar reconciliação'}</button></div></div>}
    </article>
    {audit&&<IntegrationAuditHistory/>}
  </div>;
}
