import {useMemo,useState,useContext} from 'react';
import {WorkspaceNavigation} from '../dashboard/WorkspaceNavigation';
import {ArrowLeft,Printer,Search,Monitor,ShieldCheck} from 'lucide-react';

import {DevCleanupSection} from '../suporte/DevCleanupSection';
import {DevReleaseNotesPanel} from '../suporte/DevReleaseNotesPanel';
import {BugList} from '../suporte/BugList';
import {BugChat} from '../suporte/BugChat';
import {useSupport} from '../suporte/useSupport';
import {PrinterContent} from '../common/PrinterContent';

function DevTicketWorkspace(){
 const {state,actions,mutations}=useSupport({scope:'unit'});
 const [filter,setFilter]=useState('pending'),[search,setSearch]=useState('');
 const rows=useMemo(()=>state.tickets.filter(t=>(filter==='all'||t.status===filter)&&[t.title,t.description,t.authorName].some(v=>String(v||'').toLowerCase().includes(search.toLowerCase()))),[state.tickets,filter,search]);
 if(state.viewMode==='chat'&&state.selectedTicket)return <div className="dev-workflow-chat"><button type="button" className="btn-secondary mb-3 flex items-center gap-2" onClick={()=>actions.setViewMode('list')}><ArrowLeft size={15}/>Voltar aos chamados</button><BugChat ticket={state.selectedTicket} isDevView onReply={text=>mutations.sendMessageMutation.mutate({id:state.selectedTicket.id,text})} isSending={mutations.sendMessageMutation.isPending} onChangeStatus={status=>mutations.updateStatusMutation.mutate({id:state.selectedTicket.id,status})} isUpdatingStatus={mutations.updateStatusMutation.isPending}/></div>;
 return <div className="dev-workflow-tickets"><div className="voucher-work dev-filter"><div className="dev-ticket-filters">{[['pending','Pendentes'],['resolved','Resolvidos'],['dismissed','Arquivados'],['all','Todos']].map(([id,label])=><button key={id} type="button" className="btn-secondary" aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div><label className="voucher-list-search dev-ticket-search"><Search size={16}/><input className="pos-input" type="search" aria-label="Buscar chamados" placeholder="Buscar chamados" value={search} onChange={e=>setSearch(e.target.value)}/></label></div><BugList tickets={rows} isLoading={state.isLoading} showAuthor onOpenChat={ticket=>{actions.setSelectedTicketId(ticket.id);actions.setViewMode('chat')}} onDismiss={id=>mutations.updateStatusMutation.mutate({id,status:'DISMISSED'})} isUpdatingStatus={mutations.updateStatusMutation.isPending}/></div>
}

function PrinterDemo(){
 const [width,setWidth]=useState(80),[station,setStation]=useState('local'),[notice,setNotice]=useState('');
 return <div className="voucher-work dev-records"><h2><Printer size={17} className="inline-block mr-1"/>Ferramentas de impressão</h2><p className="dev-muted">Demonstração local. Nenhum periférico será acionado.</p><div className="dev-repair-form"><label>Largura de papel<select className="pos-input glass-select" value={width} onChange={e=>setWidth(Number(e.target.value))}><option value={58}>58 mm</option><option value={80}>80 mm</option></select></label><label>Destino<select className="pos-input glass-select" value={station} onChange={e=>setStation(e.target.value)}><option value="local">Impressora local de demonstração</option><option value="main">Estação principal de demonstração</option></select></label><button type="button" className="btn-secondary" onClick={()=>setNotice('Simulação: teste de impressão de '+width+' mm encaminhado ao destino selecionado.')}>Simular página de teste</button><button type="button" className="btn-secondary" onClick={()=>setNotice('Simulação: código de pareamento solicitado. Nenhuma estação real foi alterada.')}>Simular pareamento</button>{notice&&<p role="status">{notice}</p>}</div></div>
}

export function DeveloperWorkflow({section,preview,data}){const navigation=useContext(WorkspaceNavigation);const modes=navigation?.terminalModes||[];
 if(section==='operationQA')return <DevCleanupSection section="all" preview={preview} openShiftCode={data?.counters?.openShiftCode||''}/>;
 if(['testcheckins','cleanupcheckin','cleanupshift'].includes(section))return <DevCleanupSection section={section} openShiftCode={data?.counters?.openShiftCode||''}/>;
 if(section==='release')return <div className="dev-workflow-release"><DevReleaseNotesPanel active/></div>;
 if(section==='tickets')return <DevTicketWorkspace/>;
 if(section==='printtools')return preview?<PrinterDemo/>:<PrinterContent/>;
 if(section==='devterminals')return <div className="voucher-work dev-records"><h2><Monitor size={16} className="inline-block mr-1"/>Controle de terminais</h2><p className="dev-muted">Abrir os modos autorizados neste dispositivo. O PDV mantém a regra do segundo monitor; o telão usa seu aplicativo próprio.</p><div className="dev-action-grid">{modes.map(mode=><button key={mode.id} type="button" className="btn-secondary" onClick={()=>navigation?.onSelectTerminal?.(mode.id)}>{preview?'Simular: ':'Abrir '}{mode.label}</button>)}</div>{!modes.length&&<p className="dev-muted">Nenhum modo disponível neste ambiente.</p>}</div>;
 return null;
}
