import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowUpRight, BriefcaseBusiness, CalendarClock, CalendarDays,
  ClipboardList, Clock3, ExternalLink, FileCheck2, FileSignature, Files, Fingerprint,
  GraduationCap, History, Loader2, LockKeyhole, MessageCircle, ReceiptText, RefreshCw,
  ScrollText, Settings2, Target, UsersRound, Wallet, X
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { QuickNavBar } from '../dashboard/QuickNavBar';
import { canAccessEmployeePortal, employeePortalStatus, EMPLOYEE_PORTAL_STATUS_TEXT, PORTAL_STATUS } from './EmployeePortalModel';
import {EmployeeNativeHr} from './PeopleNativeHr';
import {EmployeeOfficialProfiler} from './EmployeeOfficialProfiler';
import {EmployeeOfficialSchedule} from './EmployeeOfficialSchedule';
import {EmployeeScheduleExceptions} from './EmployeeScheduleExceptions';
import {EmployeeOfficialAdjustments} from './EmployeeOfficialAdjustments';
import {EmployeeDpRequestForm} from './EmployeeDpRequestForm';
import {Plus as RequestPlus} from 'lucide-react';
import {EmployeeOfficialHistory} from './EmployeeOfficialHistory';
import {EmployeeOfficialBalance} from './EmployeeOfficialBalance';
import './EmployeePortal.css';

const DP_URL = 'https://app.tangerino.com.br/';
const POINT_GUIDE = 'https://ajuda.solides.com.br/hc/pt-br/articles/25327971456525-Como-bater-ponto-na-S%C3%B3lides';
const SUPERAPP_GUIDE = 'https://ajuda.solides.com.br/hc/pt-br/articles/27885725922189-SuperApp-como-baixar-e-utilizar-o-novo-App-da-S%C3%B3lides';

const portalSections = [
  { id: 'ponto', label: 'Meu ponto', icon: Fingerprint, partial:true, tabs: [
    { id: 'hoje', label: 'Hoje', icon: CalendarClock },
    { id: 'historico', label: 'Histórico', icon: History, verified:true },
    { id: 'banco', label: 'Banco de horas', icon: Clock3, status:'yellow' },
    { id: 'espelho', label: 'Espelho', icon: ScrollText }
  ] },
  { id: 'escala', label: 'Minha escala', icon: CalendarDays, tabs: [] },
  { id: 'solicitacoes', label: 'Solicitações', icon: ClipboardList, partial:true, tabs: [] },
  { id: 'documentos', label: 'Documentos', icon: Files, tabs: [
    { id: 'holerites', label: 'Holerites', icon: ReceiptText },
    { id: 'espelho', label: 'Espelho de ponto', icon: ScrollText },
    { id: 'comprovantes', label: 'Comprovantes', icon: FileCheck2 },
    { id: 'contratos', label: 'Contratos', icon: FileSignature },
    { id: 'beneficios', label: 'Benefícios', icon: Wallet }
  ] },
  { id: 'desenvolvimento', label: 'Desenvolvimento', icon: GraduationCap, tabs: [
    { id: 'feedbacks', label: 'Feedbacks', icon: MessageCircle },
    { id: 'pdi', label: 'PDI', icon: Target, native:'pdi' },
    { id: 'treinamentos', label: 'Treinamentos', icon: GraduationCap, native:'training' },
    { id: 'avaliacoes', label: 'Avaliações', icon: FileCheck2 },
    { id: 'profiler', label: 'Meu Profiler', icon: UsersRound, official:true }
  ] },
  { id: 'participacao', label: 'Participação', icon: ClipboardList, tabs: [
    { id:'survey',label:'Pesquisas',icon:ClipboardList,native:'survey' },
    { id:'suggestion',label:'Sugestões',icon:MessageCircle,native:'suggestion' },
    { id:'onboarding',label:'Onboarding',icon:UsersRound,native:'onboarding' }
  ] }
];

const sections = portalSections.map(section => ({...section,pending:true,tabs:section.tabs.map(tab=>({...tab,pending:true}))}));

const descriptions = {
  historico: 'Consulte as marcações confirmadas pelo provedor no seu histórico individual.',
  banco: 'Consulte os saldos e movimentos do seu banco de horas.',
  espelho: 'Consulte seu espelho de ponto e os registros disponíveis para conferência.',
  semana: 'Consulte sua escala de trabalho da semana.',
  folgas: 'Consulte as folgas previstas para o seu cadastro.',
  trocas: 'Consulte as trocas de escala solicitadas ou confirmadas.',
  solicitacoes: 'Acompanhe solicitações de férias, folgas, ajustes, atestados e documentos.',
  holerites: 'Consulte os holerites liberados para o seu cadastro.',
  comprovantes: 'Consulte comprovantes disponibilizados pelo Departamento Pessoal.',
  contratos: 'Consulte seus documentos contratuais.',
  beneficios: 'Consulte os benefícios disponibilizados para você.',
  feedbacks: 'Acompanhe os feedbacks liberados para o seu perfil.',
  pdi: 'Consulte seu plano individual de desenvolvimento.',
  treinamentos: 'Acompanhe os treinamentos disponíveis para você.',
  avaliacoes: 'Consulte suas avaliações publicadas.',
  profiler: 'Consulte seu perfil comportamental quando estiver disponível.'
};

const sectionMenu = [{ id: 'inicio', label: 'Ferramentas do Meu RH', icon: ArrowLeft }, ...sections];
const scaleFilters = [
  { id: 'semana', label: 'Semana' },
  { id: 'folgas', label: 'Folgas' },
  { id: 'trocas', label: 'Trocas' }
];

function getInitialSection(value) {
  return sections.some(section => section.id === value) ? value : null;
}

function useViewport() {
  const getViewport = () => ({
    mobile: window.matchMedia('(max-width: 47.999rem)').matches,
    dual: window.matchMedia('(min-width: 85rem)').matches
  });
  const [viewport, setViewport] = useState(getViewport);
  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 47.999rem)');
    const dualQuery = window.matchMedia('(min-width: 85rem)');
    const sync = () => setViewport(getViewport());
    mobileQuery.addEventListener('change', sync);
    dualQuery.addEventListener('change', sync);
    return () => {
      mobileQuery.removeEventListener('change', sync);
      dualQuery.removeEventListener('change', sync);
    };
  }, []);
  return viewport;
}

function usePortalConnection(user) {
  return useQuery({
    queryKey: ['employee-portal-status', user?.id, user?.unitId],
    queryFn: async ({ signal }) => {
      const response = await api.get('/solides/me', { signal, timeout: 10000, skipGlobalErrorBanner: true });
      return { status: response.data?.status, livePunchSupported: response.data?.livePunchSupported === true };
    },
    enabled: canAccessEmployeePortal(user),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: true
  });
}

function OfficialLink({ href, children, primary = false }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={primary ? 'btn-primary employee-portal-link' : 'voucher-secondary employee-portal-link'}>
      <span>{children}</span>
      <ExternalLink size={15} aria-hidden="true" />
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}

function ConnectionNotice({ status, onRetry, isFetching }) {
  const text = EMPLOYEE_PORTAL_STATUS_TEXT[status];
  const Icon = status === PORTAL_STATUS.CHECKING ? Loader2 : LockKeyhole;
  return (
    <div className="employee-portal-notice voucher-work" role="status">
      <Icon size={19} aria-hidden="true" className={status === PORTAL_STATUS.CHECKING ? 'animate-spin' : ''} />
      <div>
        <strong>{text.label}</strong>
        <p>{text.detail}</p>
      </div>
      {status !== PORTAL_STATUS.FORBIDDEN && (
        <button type="button" className="operation-close employee-portal-reload" aria-label="Consultar conexão novamente"
          onClick={onRetry} disabled={isFetching}>
          <RefreshCw size={15} aria-hidden="true" className={isFetching ? 'animate-spin' : ''} />
        </button>
      )}
    </div>
  );
}

function PointToday({ status, onRetry, isFetching }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <>
      <section className="employee-portal-card employee-portal-clock voucher-work">
        <p>{now.toLocaleDateString('pt-BR', { dateStyle: 'full', timeZone: 'America/Sao_Paulo' })}</p>
        <strong className="employee-portal-time">{now.toLocaleTimeString('pt-BR', { hour12: false, timeZone: 'America/Sao_Paulo' })}</strong>
        <p>Horário de Brasília · relógio informativo</p>
        <OfficialLink href={DP_URL} primary>Registrar ponto na Sólides</OfficialLink>
        <p>Selecione Registrar ponto no portal oficial. O código do empregador, o PIN e a validação por foto serão solicitados exclusivamente pela Sólides, conforme as regras da sua empresa.</p>
        <OfficialLink href={POINT_GUIDE}>Como registrar o ponto</OfficialLink>
      </section>
      <ConnectionNotice status={status} onRetry={onRetry} isFetching={isFetching} />
      {status===PORTAL_STATUS.LINKED?<EmployeeOfficialHistory todayOnly/>:<section className="employee-portal-card voucher-work">
        <h2 className="flex items-center gap-2"><span className="workspace-pending-inline" aria-hidden="true"/>Marcações de hoje</h2>
        <p>As marcações não estão disponíveis no Vórtice até a conexão e o vínculo individual serem validados. A confirmação de um registro deve ser conferida no portal oficial.</p>
      </section>}
    </>
  );
}

function PortalHome({ onSelect, status, onRetry, isFetching, entries }) {
  return (
    <>
      <ConnectionNotice status={status} onRetry={onRetry} isFetching={isFetching} />
      <div className="employee-portal-grid">
        {entries.map(({ id, label, icon: Icon, pending, status }) => (
          <button key={id} type="button" data-tutorial-zone={"rh-"+id} className="workspace-tool voucher-work" aria-description={pending?(status==='yellow'?'Integração parcial':'Funcionalidade incompleta'):undefined} onClick={() => onSelect(id)}>
            {pending&&<span className="workspace-pending-dot" data-tone={status} aria-hidden="true"/>}
            <Icon size={22} aria-hidden="true" />
            <strong>{label}</strong>
            <ArrowUpRight size={15} aria-hidden="true" className="employee-portal-tile-arrow" />
          </button>
        ))}
      </div>
    </>
  );
}

function ScaleSelector({ value, onChange }) {
  return (
    <div className="employee-portal-scale-filter">
      <div className="employee-portal-scale-buttons" role="group" aria-label="Visualização da escala">
        {scaleFilters.map(filter => (
          <button key={filter.id} type="button" className="voucher-secondary" aria-pressed={value === filter.id}
            onClick={() => onChange(filter.id)}>{filter.label}</button>
        ))}
      </div>
      <label className="employee-portal-scale-select">
        <span className="sr-only">Visualização da escala</span>
        <select className="pos-input glass-select" value={value} onChange={event => onChange(event.target.value)}>
          {scaleFilters.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}
        </select>
      </label>
    </div>
  );
}

function UnavailableRecords({ section, tab, scale, status, onRetry, isFetching }) {
  const description = descriptions[section === 'escala' ? scale : tab || section];
  const href = section === 'desenvolvimento' ? SUPERAPP_GUIDE : DP_URL;
  return (
    <>
      <ConnectionNotice status={status} onRetry={onRetry} isFetching={isFetching} />
      <section className="employee-portal-card employee-portal-unavailable voucher-work">
        <LockKeyhole size={28} aria-hidden="true" />
        <h2 className="flex items-center justify-center gap-2"><span className="workspace-pending-inline" aria-hidden="true"/>Disponibilidade pendente</h2>
        <p>{description}</p>
        <p>O Vórtice ainda não consulta ou altera estes registros. Consulte-os nos canais oficiais da Sólides se estiverem habilitados para sua conta.</p>
        {section === 'solicitacoes' && <p>O envio de solicitações pelo Vórtice ainda não está habilitado. Nenhum pedido será registrado aqui.</p>}
        <OfficialLink href={href} primary>{section === 'desenvolvimento' ? 'Como acessar o SuperApp' : 'Abrir Sólides DP'}</OfficialLink>
      </section>
    </>
  );
}

export function EmployeePortalModal({ originRect, onClose, onChat, onOpenChat, onChatTab, initialSection } = {}) {
  const { user } = useAuth();
  const { mobile, dual } = useViewport();
  const [section, setSection] = useState(() => getInitialSection(initialSection) || (mobile ? 'inicio' : 'ponto'));
  const [tab, setTab] = useState(() => sections.find(item => item.id === getInitialSection(initialSection))?.tabs[0]?.id || 'hoje');
  const [scale, setScale] = useState('semana');
  const [newRequest,setNewRequest]=useState(false);
  const query = usePortalConnection(user);
  const nativeReady=useQuery({queryKey:['native-hr','status',user?.unitId,user?.id],queryFn:async({signal})=>(await api.get('/hr/status',{signal,skipGlobalErrorBanner:true})).data,enabled:canAccessEmployeePortal(user),retry:false,gcTime:0});
  const profilerReady=useQuery({queryKey:['solides','my-profiler',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/me/profiler',{signal,skipGlobalErrorBanner:true})).data,enabled:canAccessEmployeePortal(user)&&!['SYSTEM','CLIENT','DEVELOPER'].includes(user?.role),retry:false,gcTime:0});
  const availableSections=sections.map(item=>{
    const tabs=item.tabs.map(t=>({...t,pending:t.verified?false:t.native?nativeReady.data?.available!==true:t.official?!profilerReady.isSuccess:true}));
    return {...item,tabs,status:item.partial?'yellow':undefined,pending:tabs.length===0||tabs.some(t=>t.pending)};
  });
  const titleId = useId();
  const hostRef = useRef(null);
  const dismissRef = useRef(null);
  const scroll = useScrollGrab({allowButtons:true});
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, { verticalInset: 0, fluid: true });
  const current = availableSections.find(item => item.id === section);
  const selectedTab = current?.tabs.find(item => item.id === tab);
  const status = employeePortalStatus({ pending: query.isPending, error: query.error, data: query.data });
  const openChat = onChat || onOpenChat;
  const isHome = section === 'inicio';
  const hasSubNav = Boolean(current?.tabs.length);
  const title = isHome ? 'Meu RH' : section === 'ponto' && tab === 'hoje' ? 'Meu ponto' : selectedTab?.label || current?.label || 'Meu RH';

  function selectSection(id) {
    setNewRequest(false);
    if (id === 'inicio') {
      setSection('inicio');
      return;
    }
    const next = sections.find(item => item.id === id);
    if (!next) return;
    setSection(id);
    setTab(next.tabs[0]?.id || null);
    setScale('semana');
  }

  function selectTab(id) {
    if (id === 'inicio') {
      selectSection(id);
      return;
    }
    if (current?.tabs.some(item => item.id === id)) setTab(id);
  }

  function backOrClose() {
    if(newRequest){setNewRequest(false);return;}
    if (!dual && !isHome) selectSection('inicio');
    else if (mobile && isHome && openChat) openChat();
    else triggerClose();
  }

  const mainNav = mobile && isHome && openChat ? [
    { id: 'conversations', label: 'Conversas', icon: MessageCircle },
    ...(onChatTab ? [
      { id: 'groups', label: 'Grupos', icon: UsersRound },
      { id: 'settings', label: 'Configurações', icon: Settings2 }
    ] : []),
    { id: 'inicio', label: 'Meu RH', icon: BriefcaseBusiness }
  ] : (dual ? availableSections : [sectionMenu[0],...availableSections]);

  const mainSwitch = id => {
    if (id === 'conversations' && openChat) openChat();
    else if (['groups', 'settings'].includes(id) && onChatTab) onChatTab(id);
    else selectSection(id);
  };

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !dual && !isHome) {
      event.preventDefault();
      event.stopPropagation();
      selectSection('inicio');
      return;
    }

    if (event.key !== 'Tab') return;
    const controls = [...(hostRef.current?.querySelectorAll('button:not(:disabled), a[href], select:not(:disabled), input:not(:disabled), textarea:not(:disabled)') || [])]
      .filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }

  useEffect(() => {
    const opener = document.activeElement;
    dismissRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  if (!canAccessEmployeePortal(user)) return null;

  return (
    <div ref={hostRef} className="workspace-module employee-portal-host" data-open="" data-module="meu-rh"
      data-dual-nav={dual && hasSubNav ? 'true' : undefined} onKeyDown={handleKeyDown}>
      <div ref={backdropRef} className="operation-viewport employee-portal-viewport fixed inset-0"
        onClick={event => { if (event.target === backdropRef.current) triggerClose(); }}>
        <section ref={modalRef} className="operation-window voucher-window employee-portal-window relative w-full min-w-0"
          role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <div ref={contentRef} className="voucher-shell" style={{ opacity: 0 }}>
            <header className="operation-header voucher-header">
              <button ref={dismissRef} className="operation-close cursor-pointer" type="button" onClick={backOrClose}
                aria-label={!dual && (!isHome || (mobile && openChat)) ? 'Voltar' : 'Fechar Meu RH'}>
                {!dual && (!isHome || (mobile && openChat)) ? <ArrowLeft size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
              </button>
              <div className="min-w-0">
                <h1 id={titleId} className="operation-title">{title}</h1>
                <p className="operation-subtitle">{user.name || user.nickname || 'Meu perfil'}</p>
              </div>
              {section==='solicitacoes'&&status===PORTAL_STATUS.LINKED&&!newRequest&&<button className="operation-close" type="button" aria-label="Nova solicitação" onClick={()=>setNewRequest(true)}><RequestPlus size={18}/></button>}
              {!mobile && openChat && section!=='solicitacoes' && (
                <button type="button" className="operation-close employee-portal-chat" aria-label="Chat interno" onClick={openChat}>
                  <MessageCircle size={18} aria-hidden="true" />
                </button>
              )}
            </header>
            <div className="employee-portal-content operation-scroll" {...scroll}>
              {isHome ? <PortalHome entries={availableSections} onSelect={selectSection} status={status} onRetry={query.refetch} isFetching={query.isFetching} /> :
                section === 'ponto' && tab === 'hoje' ? <PointToday status={status} onRetry={query.refetch} isFetching={query.isFetching} /> :
                section === 'ponto' && tab === 'historico' && status === PORTAL_STATUS.LINKED ? <EmployeeOfficialHistory/> :
                section === 'ponto' && tab === 'banco' && status === PORTAL_STATUS.LINKED ? <EmployeeOfficialBalance/> :
                section === 'solicitacoes' && status === PORTAL_STATUS.LINKED ? (newRequest?<EmployeeDpRequestForm onClose={()=>setNewRequest(false)}/>:<EmployeeOfficialAdjustments/>) :
                selectedTab?.native ? (nativeReady.data?.available===true?<EmployeeNativeHr key={selectedTab.native} kind={selectedTab.native}/>:<ConnectionNotice status={nativeReady.isPending?PORTAL_STATUS.CHECKING:PORTAL_STATUS.UNAVAILABLE} onRetry={nativeReady.refetch} isFetching={nativeReady.isFetching}/>) :
                selectedTab?.official ? <EmployeeOfficialProfiler key="official-profiler"/> :
                  <>
                    {section === 'escala' && <ScaleSelector value={scale} onChange={setScale} />}
                    {section === 'escala' && status === PORTAL_STATUS.LINKED ? (scale==='semana'?<EmployeeOfficialSchedule/>:<EmployeeScheduleExceptions key={scale} mode={scale}/>) : <UnavailableRecords section={section} tab={tab} scale={scale} status={status} onRetry={query.refetch} isFetching={query.isFetching} />}
                  </>}
            </div>
          </div>
        </section>
      </div>
      {(dual || !hasSubNav) && <QuickNavBar activeGroup="employee-rh-main" activeModule={section}
        modules={mainNav} onSwitch={mainSwitch} showPresence={false} />}
      {hasSubNav && <QuickNavBar activeGroup={'employee-rh-' + section} activeModule={tab}
        modules={dual ? current.tabs : [{ id: 'inicio', label: 'Voltar ao Meu RH', icon: ArrowLeft }, ...current.tabs]}
        onSwitch={selectTab} showPresence={false} />}
    </div>
  );
}
