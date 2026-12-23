import {
  ArrowLeft, ArrowUpRight, BadgeCheck, Ban, BookOpen, BriefcaseBusiness,
  Building2, CalendarClock, CalendarDays, CalendarX, ChartNoAxesCombined,
  ClipboardCheck, ClipboardList, Clock, ContactRound, FileText, Files, Fingerprint,
  Gift, GraduationCap, HeartHandshake, HeartPulse, History, Link2, ListChecks,
  Megaphone, MessageSquare, Network, ShieldCheck, Target, UserCheck, UserRound,
  UserRoundMinus, UserRoundPlus, UsersRound, Wallet, Brain, AlertTriangle, Cake,
  Lightbulb, LockKeyhole, ScrollText, X
} from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { StageReveal } from '../common/StageReveal';
import { SpatialCarousel } from '../dashboard/SpatialCarousel';
import { QuickNavBar } from '../dashboard/QuickNavBar';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { WorkspaceSectionMotion, useSpatialMorph } from '../../hooks/useSpatialMorph';
import { TeamModal } from '../team/TeamModal';
import { ClientsModal } from '../clientes/ClientsModal';
import { ClientIncidentsList } from '../clientes/ClientIncidentsList';
import { PeopleAnnouncements } from './PeopleAnnouncements';
import { PeopleDashboardIntegration, PeopleDashboardCatalog, PeopleDashboardLinks, PeopleDashboardSync, useIntegrationStatus, useIntegrationAudit } from './PeopleDashboardIntegration';
import { PeopleDashboardDirectory, PeopleDashboardOfficialCatalogs } from './PeopleDashboardDirectory';
import { PeopleDashboardInsights,usePeopleInsights } from './PeopleDashboardInsights';
import {PeopleDashboardOfficialRecords,PeopleDashboardCatalogWages} from './PeopleDashboardOfficialRecords';
import {PeopleNativeHr} from './PeopleNativeHr';
import './PeopleDashboard.css';

const tab = (id, label, icon, capability = null) => ({ id, label, icon, capability });
export const PEOPLE_MODULES = [
  { id:'team', title:'Equipes', label:'Equipes', desc:'Cadastro e permissões', icon:UsersRound, tone:'entry', tabs:[
    tab('collaborators','Colaboradores',UsersRound,'directory'),tab('roles','Cargos e setores',Building2,'official-catalogs'),tab('organization','Organograma',Network,'insights-organization'),tab('access','Acessos',ShieldCheck,'team-access'),tab('freelancers','Freelancers',UserRoundPlus,'team-freela'),tab('termination','Desligamentos',UserRoundMinus,'insights-termination')
  ]},
  { id:'journey', title:'Jornada', label:'Jornada', desc:'Escala, ponto e cobertura', icon:CalendarClock, tone:'return', tabs:[
    tab('attendance','Presença',UserCheck),tab('schedule','Escalas',CalendarDays,'dp-schedules'),tab('clock','Ponto',Fingerprint),tab('hours','Banco de horas',Clock),tab('adjustment','Ajustes',ClipboardCheck,'dp-adjustments')
  ]},
  { id:'department', title:'Departamento pessoal', label:'Departamento pessoal', desc:'Rotinas e aprovações', icon:BriefcaseBusiness, tone:'entry', tabs:[
    tab('requests','Solicitações',ClipboardList),tab('vacation','Férias',CalendarDays),tab('leave','Afastamentos',CalendarX),tab('documents','Documentos',Files),tab('payroll','Folha',Wallet)
  ]},
  { id:'recruitment', title:'Recrutamento', label:'Recrutamento', desc:'Seleção e contratação', icon:UserRoundPlus, tone:'return', tabs:[
    tab('jobs','Vagas',BriefcaseBusiness),tab('candidates','Candidatos',UsersRound,'team-recruitment'),tab('talent','Banco de talentos',ContactRound),tab('profiler','Profiler',Brain,'records-profiler'),tab('admission','Admissão',BadgeCheck)
  ]},
  { id:'development', title:'Desenvolvimento', label:'Desenvolvimento', desc:'Desempenho e carreira · Em implantação', icon:GraduationCap, tabs:[
    tab('feedback','Feedbacks',MessageSquare,'records-feedback'),tab('incidents','Ocorrências',AlertTriangle,'records-incidents'),tab('reviews','Avaliações',ClipboardCheck,'records-reviews'),tab('pdi','PDI',Target,'native-pdi'),tab('training','Treinamentos',BookOpen,'native-training'),tab('profile','Profiler',Brain,'records-profiler')
  ]},
  { id:'engagement', title:'Engajamento', label:'Engajamento', desc:'Clima e cultura · Em implantação', icon:HeartHandshake,tabs:[
    tab('communication','Comunicados',Megaphone,'announcements'),tab('surveys','Pesquisas',ClipboardList,'native-survey'),tab('suggestions','Sugestões',Lightbulb,'native-suggestion'),tab('onboarding','Onboarding',ListChecks,'native-onboarding'),tab('birthdays','Aniversários',Cake,'insights-birthdays')
  ]},
  { id:'benefits', title:'Benefícios', label:'Benefícios', desc:'Gestão e elegibilidade · Em implantação', icon:Gift,tabs:[
    tab('benefits','Benefícios',Gift),tab('beneficiaries','Beneficiários',UsersRound),tab('salary','Cargos e salários',Wallet,'catalog-wages'),tab('research','Pesquisa salarial',ChartNoAxesCombined),tab('health','Saúde ocupacional',HeartPulse)
  ]},
  { id:'reports', title:'Relatórios', label:'Relatórios', desc:'Indicadores · Em implantação', icon:ChartNoAxesCombined,tabs:[
    tab('people','Pessoas',UsersRound,'insights-people'),tab('journey','Jornada',CalendarClock),tab('costs','Custos',Wallet),tab('turnover','Rotatividade',History,'insights-turnover')
  ]},
  { id:'clients', title:'Clientes', label:'Clientes', desc:'Cadastro e acesso', icon:ContactRound,tabs:[
    tab('registered','Cadastrados',UserRound,'clients'),tab('guests','Bloqueados avulsos',Ban,'guests'),tab('incidents','Ocorrências',AlertTriangle,'client-incidents')
  ]},
  { id:'integration', title:'Integrações', label:'Integrações', desc:'Sólides RH e DP', icon:Link2,tabs:[
    tab('connection','Conexões',Link2,'connection'),tab('mapping','Vínculos',UsersRound,'links'),tab('sync','Sincronização',History,'sync'),tab('audit','Auditoria',ScrollText,'sync-audit')
  ]}
];

const desktopQuery = '(min-width: 48rem)';
const railQuery = '(min-width: 85rem)';
const subscribe = (query) => (fn) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', fn);
  return () => media.removeEventListener('change', fn);
};
const desktop = subscribe(desktopQuery);
const rails = subscribe(railQuery);
const isDesktop = () => window.matchMedia(desktopQuery).matches;
const hasRails = () => window.matchMedia(railQuery).matches;
const serverSnapshot = () => false;

const labels={red:'Em implantação',yellow:'Integração parcial',green:'Disponível'};
function PendingDot({status='red'}){if(status==='green')return null;return <span className='people-pending-dot' data-tone={status} role='img' aria-label={labels[status]} title={labels[status]}/>}
function sectionStatus(section,integration,syncStatus,insights,native,auditAvailable){
  if(section.capability?.startsWith('native-'))return native?.available===true?'green':'red';
  const configured=integration?.gestao?.configured===true;
  if(section.capability==='catalog-wages')return configured?'yellow':'red';
  if(section.capability?.startsWith('records-'))return configured?(section.capability==='records-profiler'?'green':'yellow'):'red';
  if(section.capability?.startsWith('insights-')){
    if(!configured||!insights)return 'red';
    const type=section.capability.slice(9);
    if(type==='organization'&&insights.people.active>1&&!insights.coverage.managerLinks)return 'yellow';
    if(type==='turnover'&&(insights.coverage.missingAdmission||insights.coverage.missingDismissal||insights.turnover.some(month=>month.rate===null)))return 'yellow';
    if(type==='birthdays'&&insights.coverage.missingBirthdays)return 'yellow';
    if(type==='termination'&&insights.coverage.missingDismissal)return 'yellow';
    return 'green';
  }
  switch(section.capability){
    case 'team-access':case 'team-freela':case 'team-recruitment':case 'clients':case 'guests':case 'client-incidents':case 'announcements':return 'green';
    case 'directory':return configured?(integration.gestao.writeAvailable?'green':'yellow'):'red';
    case 'official-catalogs':return configured?(integration.gestao.catalogWriteAvailable?'green':'yellow'):'red';
    case 'links':return integration?.gestao?.linksEnabled?'green':'red';
    case 'connection':return configured?(integration?.dp?.configured?'green':'yellow'):'red';
    case 'sync':return syncStatus?.enabled&&syncStatus?.configured?'green':'red';
    case 'sync-audit':return auditAvailable?'green':syncStatus?.enabled&&syncStatus?.configured?'yellow':'red';
    default:return 'red';
  }
}
function OverviewCards({ open, expanded, modules }) {
  const upper = modules.slice(0, 4);
  const lower = modules.slice(4);
  return (
    <StageReveal className={expanded
      ? 'people-dashboard workspace-dashboard-desktop pointer-events-auto w-full max-h-full overflow-y-auto no-scrollbar flex flex-col items-center gap-4 md:gap-4.5 py-5'
      : 'people-dashboard workspace-dashboard no-scrollbar pointer-events-auto'}>
      {expanded ? (
        <div className="workspace-desktop-operations grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-6 shrink-0">
          {upper.map(({id,title,desc,icon:Icon,tabs,status},i) => (
            <article key={id} className="workspace-operation-card people-dashboard-card surface-glass-card rounded-3xl md:rounded-4xl transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group relative">
              <button className="people-dashboard-heading" type="button" onClick={event=>open(id,event)}>
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="min-w-0"><h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">{title}<PendingDot status={status}/></h2><p className="text-xs opacity-75 mt-1 leading-snug">{desc}</p></div>
                  <span className={'w-8 h-8 rounded-full flex items-center justify-center shrink-0 '+['icon-sky','icon-sky','icon-emerald','icon-amber'][i]}><Icon size={16}/></span>
                </div>
              </button>
              <ul className="people-dashboard-links" aria-label={title}>
                {tabs.map(t => <li key={t.id}><button type="button" onClick={event=>open(id,event,t.id)}><span>{t.label}<PendingDot status={t.status}/></span><ArrowUpRight size={13} aria-hidden="true"/></button></li>)}
              </ul>
            </article>
          ))}
        </div>
      ) : (
        <section className="workspace-operations" aria-label="Atalhos de gestão de pessoas">
          {upper.map(({id,title,desc,icon:Icon,tone,status})=><article key={id} className="workspace-operation-card surface-glass-card"><button type="button" className="workspace-operation-main" onClick={event=>open(id,event)}>
            <span className="workspace-card-line"><span className="workspace-icon" data-tone={tone}><Icon size={21}/></span><ArrowUpRight className="workspace-card-arrow" size={15}/></span>
            <strong>{title}<PendingDot status={status}/></strong><span className="workspace-card-stat"><span>{desc}</span></span>
          </button></article>)}
        </section>
      )}
      {expanded?<div className="workspace-desktop-carousel"><SpatialCarousel modules={lower.map(m=>({...m,title:<span>{m.title}<PendingDot status={m.status}/></span>,active:true}))} onOpenModal={open}/></div>:
        <section className="workspace-tools" aria-label="Módulos do sistema">{lower.map(({id,title,icon:Icon,status})=><button type="button" className="workspace-tool surface-glass" key={id} onClick={event=>open(id,event)}><Icon size={21}/><strong>{title}<PendingDot status={status}/></strong></button>)}</section>}
    </StageReveal>
  );
}

function PendingSection({ section, message, restricted=false }) {
  return <div className="people-dashboard-empty voucher-work">
    <LockKeyhole size={26} aria-hidden="true"/>
    <h2>{section.label}</h2>
    <span className="people-dashboard-state">{restricted?"Acesso restrito":<><PendingDot/> Em implantação</>}</span>
    <p>{message || 'Esta ferramenta ainda não está integrada. Nenhum dado de demonstração, alteração ou promessa de sincronização será exibido aqui.'}</p>
  </div>;
}

function PeopleSectionPanel({ title, close, children }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null,close,{verticalInset:0});
  return <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50" onClick={event=>{if(event.target===backdropRef.current)triggerClose()}}>
    <div ref={modalRef} className="operation-window voucher-window relative w-full min-w-0 flex flex-col" role="dialog" aria-label={title} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();triggerClose()}}}>
      <div ref={contentRef} className="flex flex-col flex-1 min-h-0">
        <header className="operation-header"><button type="button" className="operation-close cursor-pointer" aria-label="Fechar" onClick={triggerClose}><X size={18} aria-hidden="true"/></button><h1 className="operation-title min-w-0 flex-1">{title}</h1><ModuleChatButton/></header>
        <div className="people-dashboard-content operation-scroll flex-1 min-h-0">{children}</div>
      </div>
    </div>
  </div>;
}

export function PeopleDashboard({ unitId, role }) {
  const expanded=useSyncExternalStore(desktop,isDesktop,serverSnapshot);
  const dual=useSyncExternalStore(rails,hasRails,serverSnapshot);
  const {user}=useAuth();
  const integration=useIntegrationStatus();
  const syncStatus=useQuery({queryKey:['solides-sync','status',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides-sync/status',{signal,skipGlobalErrorBanner:true})).data,retry:false,staleTime:15_000,gcTime:0});
  const audit=useIntegrationAudit(1,integration.data?.gestao?.configured===true);
  const insights=usePeopleInsights(integration.data?.gestao?.configured===true);
  const native=useQuery({queryKey:['native-hr-status',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/hr/status',{signal,skipGlobalErrorBanner:true})).data,enabled:!!user?.id,retry:false,staleTime:30000,gcTime:0});
  const modules=PEOPLE_MODULES.map(group=>{
    const tabs=group.tabs.map(section=>{const status=sectionStatus(section,integration.data,syncStatus.data,insights.data,native.data,audit.isSuccess&&!audit.isError);return {...section,status,pending:status!=="green"}});
    const status=tabs.some(t=>t.status==="red")?"red":tabs.some(t=>t.status==="yellow")?"yellow":"green";return {...group,tabs,status,pending:status!=="green"};
  });
  const [active,setActive]=useState(null);
  const [level,setLevel]=useState('sections');
  const open=(id,event,sectionId)=>{
    const group=modules.find(m=>m.id===id);
    if(!group)return;
    const anchor=event?.currentTarget?.closest('.workspace-operation-card')??event?.currentTarget;
    const rect=anchor?.getBoundingClientRect()??null;
    const section=group.tabs.find(t=>t.id===sectionId)||group.tabs[0];
    setActive(old=>({groupId:id,sectionId:section.id,motion:rect?{anchor,openRect:rect,returnRect:rect}:{...old?.motion,openRect:null}}));
    setLevel('sections');
  };
  const close=()=>{setActive(null);setLevel('sections')};
  const group=modules.find(m=>m.id===active?.groupId);
  const section=group?.tabs.find(t=>t.id===active?.sectionId);
  const rootItems=group?(modules.indexOf(group)<4?modules.slice(0,4):modules.slice(4)): [];
  const selectSection=id=>open(group.id,null,id);
  const teamTab = {'team-access':'FIXED','team-freela':'FREELA','team-recruitment':'FIXED'}[section?.capability];
  const subItems=[tab('back','Voltar aos módulos',ArrowLeft),...(group?.tabs||[])];
  const navGroup='people-'+group?.id;
  const renderSection=()=>{
    if(teamTab) return <TeamModal key={group.id+':'+section.id} peopleWorkspace peopleAccess={section.capability==="team-access"} initialTab={teamTab} initialRecruitment={section.capability==='team-recruitment'} onClose={close}/>;
    if(['clients','guests'].includes(section.capability)) return <ClientsModal key={section.id} peopleWorkspace initialGuestBlocks={section.capability==='guests'} unitId={unitId} onClose={close}/>;
    if(section.capability==='client-incidents') return <PeopleSectionPanel title={section.label} close={close}>{role==='ADMIN'?<ClientIncidentsList/>:<PendingSection section={section} restricted message="O acesso às ocorrências completas é restrito à gerência responsável pela decisão."/>}</PeopleSectionPanel>;
    if(section.capability==='announcements') return <PeopleSectionPanel title={section.label} close={close}>{role==='ADMIN'?<PeopleAnnouncements/>:<PendingSection section={section} restricted message="A publicação de comunicados é restrita à gerência da unidade."/>}</PeopleSectionPanel>;
    if(section.capability==='links') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardLinks/></PeopleSectionPanel>;
    if(section.capability==='directory') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardDirectory/></PeopleSectionPanel>;
    if(section.capability==='official-catalogs') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardOfficialCatalogs/></PeopleSectionPanel>;
    if(section.capability==='sync'||section.capability==='sync-audit') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardSync key={section.id} audit={section.capability==='sync-audit'}/></PeopleSectionPanel>;
    if(section.capability==='connection') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardIntegration/></PeopleSectionPanel>;
    if(section.capability?.startsWith('native-')) return <PeopleSectionPanel title={section.label} close={close}>{native.data?.available===true?<PeopleNativeHr key={section.id} kind={section.capability.slice(7)}/>:<PendingSection section={section} message='A implantação dos registros nativos ainda não foi confirmada.'/>}</PeopleSectionPanel>;
    if(section.capability==='catalog-wages')return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardCatalogWages/></PeopleSectionPanel>;
    if(section.capability?.startsWith('records-')) return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardOfficialRecords key={section.id} kind={section.capability.slice(8)}/></PeopleSectionPanel>;
    if(section.capability?.startsWith('insights-')) return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardInsights key={section.id} kind={section.capability.slice(9)} query={insights}/></PeopleSectionPanel>;
    if(section.capability==='gestao') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardCatalog key={section.id} kind={section.id==='roles'?'roles':'organization'}/></PeopleSectionPanel>;
    if(section.capability==='dp-schedules'||section.capability==='dp-adjustments') return <PeopleSectionPanel title={section.label} close={close}><PeopleDashboardCatalog key={section.id} kind={section.capability==='dp-schedules'?'schedules':'adjustments'}/></PeopleSectionPanel>;
    return <PeopleSectionPanel title={section.label} close={close}><PendingSection section={section}/></PeopleSectionPanel>;
  };
  return <>
    <OverviewCards open={open} expanded={expanded} modules={modules}/>
    {group&&section&&<><WorkspaceSectionMotion.Provider value={active.motion}>
      <div className="workspace-module people-dashboard-module contents pointer-events-auto" data-open="true" data-module={'people-'+group.id}>
        {renderSection()}
      </div>
    </WorkspaceSectionMotion.Provider>
    {dual?<div className="people-dashboard-nav">
      <QuickNavBar activeGroup={navGroup+'-modules'} activeModule={group.id} modules={rootItems} showPresence={false} onSwitch={id=>open(id)}/>
      <QuickNavBar activeGroup={navGroup+'-sections'} activeModule={section.id} modules={group.tabs} showPresence={false} onSwitch={selectSection}/>
    </div>:<QuickNavBar activeGroup={navGroup+'-'+level} activeModule={level==='modules'?'overview:'+group.id:section.id} modules={level==='modules'?rootItems.map(m=>({...m,related:['overview:'+m.id]})):subItems} onSwitch={id=>{if(id==='back')setLevel('modules');else if(level==='modules')open(id);else selectSection(id)}}/>}</>}
  </>;
}
