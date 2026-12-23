import {useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowLeft,CheckCircle,Plus,Search,Send,ChevronRight} from 'lucide-react';
import {api} from '../../services/api';
import {useAuth} from '../../contexts/AuthContext';
import {GlassDatePicker} from '../common/GlassDatePicker';
import './PeopleNativeHr.css';

const labels={survey:'Pesquisas internas',suggestion:'Sugestões',onboarding:'Onboarding',training:'Treinamentos',pdi:'Plano de desenvolvimento individual'};
const status={OPEN:'Aberto',CLOSED:'Encerrado',PENDING:'Pendente',IN_PROGRESS:'Em andamento',SUBMITTED:'Enviado',VERIFIED:'Verificado',REVIEWED:'Revisado',ACCEPTED:'Aceito',DECLINED:'Recusado'};
const date=value=>value?new Date(value).toLocaleDateString('pt-BR'):'—';
const errorText=e=>e?.response?.data?.error||'Não foi possível realizar a operação. Confira a conexão e tente novamente.';
const query=(scope,kind,user,page)=>['native-hr',scope,kind,user?.unitId,user?.id,page];
const get=(url,params,signal)=>api.get(url,{params,signal,skipGlobalErrorBanner:true}).then(r=>r.data);
const post=(url,body)=>api.post(url,body,{skipGlobalErrorBanner:true}).then(r=>r.data);
const patch=(url,body)=>api.patch(url,body,{skipGlobalErrorBanner:true}).then(r=>r.data);

function Notice({children,error=false}){return <p role={error?'alert':'status'} className={'text-sm '+(error?'text-danger':'text-work-muted')}>{children}</p>}
function Pages({page,next,setPage}){return (page>0||next)&&<div className="flex justify-end gap-2"><button className="voucher-secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}>Anterior</button><button className="voucher-secondary" disabled={!next} onClick={()=>setPage(p=>p+1)}>Próxima</button></div>}
function State({value}){return <span className="hr-state" data-state={value}>{status[value]||value}</span>}
function Back({onClick}){return <button type="button" className="voucher-secondary self-start flex gap-2 items-center" onClick={onClick}><ArrowLeft size={16}/> Voltar</button>}
function Confirm({children,onCancel,onConfirm,busy}){return <div role="group" className="hr-confirm"><p>{children}</p><div className="flex justify-end gap-2 flex-wrap"><button className="voucher-secondary" type="button" disabled={busy} onClick={onCancel}>Cancelar</button><button className="btn-primary" type="button" disabled={busy} onClick={onConfirm}>{busy?'Aguarde…':'Confirmar'}</button></div></div>}
function Card({children}){return <section className="voucher-work hr-card">{children}</section>}

function PublishForm({kind,onBack,onDone,user}){
 const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[items,setItems]=useState(''),[selected,setSelected]=useState([]),[term,setTerm]=useState(''),[confirm,setConfirm]=useState(false),[dueDate,setDueDate]=useState('');
 const roster=useQuery({queryKey:['native-hr','employees',user?.unitId,user?.id],queryFn:({signal})=>get('/hr/admin/employees',{},signal),retry:false,gcTime:0});
 const save=useMutation({mutationFn:()=>post('/hr/admin/'+kind,{title:title.trim(),description:description.trim(),items:items.split('\n').map(i=>i.trim()).filter(Boolean),employeeIds:selected,confirmed:true,dueDate}),onSuccess:onDone,onError:()=>setConfirm(false)});
 const lines=items.split('\n').map(i=>i.trim()).filter(Boolean);
 const valid=(kind!=='pdi'||!!dueDate)&&title.trim().length>=2&&lines.length>=1&&lines.length<=20&&lines.every(i=>i.length<=500)&&selected.length>=1&&selected.length<=100;
 const employees=roster.data||[];
 const filtered=employees.filter(e=>e.name.toLocaleLowerCase('pt-BR').includes(term.trim().toLocaleLowerCase('pt-BR')));
 const busy=save.isPending||confirm;
 const toggle=id=>setSelected(previous=>previous.includes(id)?previous.filter(v=>v!==id):previous.length<100?[...previous,id]:previous);
 return <div className="hr-stack"><Back onClick={onBack}/><Card><h2 className="font-semibold">Nova {kind==='survey'?'pesquisa':kind==='training'?'atividade de treinamento':kind==='pdi'?'meta de PDI':'atividade de onboarding'}</h2>
 <label className="hr-label">{kind==='pdi'?'Meta':'Título'}<input className="pos-input" maxLength={120} value={title} disabled={busy} onChange={e=>setTitle(e.target.value)}/></label>
 <label className="hr-label">Descrição e orientações<textarea className="pos-input" rows={3} maxLength={2000} value={description} disabled={busy} onChange={e=>setDescription(e.target.value)}/></label>
 <label className="hr-label">{kind==='survey'?'Perguntas (respostas em texto)':'Etapas e tarefas'}<textarea className="pos-input" rows={4} maxLength={10020} placeholder="Uma pergunta ou etapa por linha" value={items} disabled={busy} onChange={e=>setItems(e.target.value)}/></label>
 <GlassDatePicker label="Prazo de conclusão" value={dueDate} onChange={setDueDate} required={kind==="pdi"} disabled={busy}/><Notice>{lines.length}/20 itens. {kind==='survey'?'As respostas são identificadas pelo nome do colaborador e visíveis ao RH. Não é uma pesquisa anônima.':'O colaborador acompanha as etapas e envia para verificação do RH.'}</Notice>
 <div className="flex flex-wrap items-center justify-between gap-2"><strong>Destinatários ({selected.length}/100)</strong>{employees.length>0&&employees.length<=100&&<button className="voucher-secondary" type="button" disabled={busy} onClick={()=>setSelected(selected.length===employees.length?[]:employees.map(e=>e.id))}>{selected.length===employees.length?'Desmarcar todos':'Selecionar todos'}</button>}</div>
 <label className="voucher-list-search"><Search size={16}/><input className="pos-input" type="search" value={term} disabled={busy} onChange={e=>setTerm(e.target.value)} placeholder="Buscar colaborador" aria-label="Buscar colaborador"/></label>
 {roster.isPending?<Notice>Carregando colaboradores...</Notice>:roster.isError?<Notice error>{errorText(roster.error)}</Notice>:<ul className="hr-employees">{filtered.map(e=><li key={e.id}><label className="hr-check"><input type="checkbox" checked={selected.includes(e.id)} onChange={()=>toggle(e.id)} disabled={busy||(!selected.includes(e.id)&&selected.length>=100)}/><span>{e.name}</span></label></li>)}{filtered.length===0&&<li><Notice>Nenhum colaborador disponível.</Notice></li>}</ul>}
 {save.isError&&<Notice error>{errorText(save.error)}</Notice>}
 {confirm?<Confirm busy={save.isPending} onCancel={()=>setConfirm(false)} onConfirm={()=>save.mutate()}>Publicar imediatamente para {selected.length} colaborador(es)? O conteúdo e as respostas serão armazenados no Vórtice.</Confirm>:<button className="btn-primary self-end" disabled={!valid||roster.isError||save.isPending} onClick={()=>setConfirm(true)}>Revisar e publicar</button>}</Card></div>;
}
function AdminProgram({program,kind,onBack,onRefresh}){
 const [confirm,setConfirm]=useState(null);
 const mutation=useMutation({mutationFn:()=>confirm==='close'?patch('/hr/admin/programs/'+kind+'/'+program.id+'/close',{confirmed:true}):patch('/hr/admin/assignments/'+confirm+'/verify',{confirmed:true}),onSuccess:()=>{setConfirm(null);onRefresh()},onError:()=>setConfirm(null)});
 const completed=program.assignments.filter(a=>['SUBMITTED','VERIFIED'].includes(a.status)).length;
 return <div className="hr-stack"><Back onClick={onBack}/><Card><div className="hr-line"><strong>{program.title}</strong><State value={program.status}/></div><p className="hr-copy">{program.description}</p>{program.dueAt&&<Notice>Prazo: {new Date(program.dueAt).toLocaleDateString("pt-BR",{timeZone:"UTC"})}</Notice>}<Notice>Publicada em {date(program.createdAt)} · {completed}/{program.assignments.length} com envio concluído</Notice>{kind==='survey'&&<Notice>Respostas individuais identificadas: acesso exclusivo da Gerência autorizada.</Notice>}
 <ol className="hr-items">{program.items.map((item,i)=><li key={i}>{item}</li>)}</ol>
 {program.status==='OPEN'&&<button className="voucher-secondary self-end" disabled={mutation.isPending} onClick={()=>setConfirm('close')}>Encerrar</button>}
 {confirm==='close'&&<Confirm busy={mutation.isPending} onCancel={()=>setConfirm(null)} onConfirm={()=>mutation.mutate()}>Encerrar esta atividade? Os envios existentes permanecem disponíveis; novos envios serão bloqueados.</Confirm>}
 {mutation.isError&&<Notice error>{errorText(mutation.error)}</Notice>}</Card>
 <h2 className="font-semibold">Colaboradores e respostas</h2>{program.assignments.map(a=><Card key={a.id}><div className="hr-line"><strong>{a.employee.name}</strong><State value={a.status}/></div>{Array.isArray(a.answer)&&<ul className="hr-answer-list">{program.items.map((item,i)=><li key={i}><b>{item}</b><span>{kind==='survey'?a.answer[i]:a.answer[i]?'Concluído':'Pendente'}</span></li>)}</ul>}{a.submittedAt&&<Notice>Enviado em {date(a.submittedAt)}</Notice>}{a.verifiedAt&&<Notice>Verificado em {date(a.verifiedAt)}</Notice>}{kind!=='survey'&&a.status==='SUBMITTED'&&<button type="button" className="btn-primary self-end" disabled={mutation.isPending} onClick={()=>setConfirm(a.id)}><CheckCircle size={16}/> Verificar conclusão</button>}{confirm===a.id&&<Confirm busy={mutation.isPending} onCancel={()=>setConfirm(null)} onConfirm={()=>mutation.mutate()}>Confirmar que {a.employee.name} concluiu todas as etapas?</Confirm>}</Card>)}</div>;
}
function AdminSuggestion({row,onBack,onRefresh}){
 const [decision,setDecision]=useState('REVIEWED'),[reply,setReply]=useState(''),[confirm,setConfirm]=useState(false);
 const mutation=useMutation({mutationFn:()=>patch('/hr/admin/suggestions/'+row.id+'/review',{status:decision,reply:reply.trim(),confirmed:true}),onSuccess:()=>{setConfirm(false);onRefresh()},onError:()=>setConfirm(false)});
 return <div className="hr-stack"><Back onClick={onBack}/><Card><div className="hr-line"><strong>{row.title}</strong><State value={row.status}/></div><Notice>{row.author.name} · {date(row.createdAt)}</Notice><p className="hr-copy">{row.content}</p>{row.reply&&<><strong>Retorno do RH</strong><p className="hr-copy">{row.reply}</p></>}{row.status==='PENDING'&&<><label className="hr-label">Decisão<select className="pos-input glass-select" value={decision} disabled={mutation.isPending||confirm} onChange={e=>setDecision(e.target.value)}>{['REVIEWED','ACCEPTED','DECLINED'].map(v=><option key={v} value={v}>{status[v]}</option>)}</select></label><label className="hr-label">Retorno ao colaborador<textarea className="pos-input" rows={3} maxLength={2000} value={reply} disabled={mutation.isPending||confirm} onChange={e=>setReply(e.target.value)}/></label>{confirm?<Confirm busy={mutation.isPending} onCancel={()=>setConfirm(false)} onConfirm={()=>mutation.mutate()}>Registrar a decisão e disponibilizar o retorno ao autor?</Confirm>:<button className="btn-primary self-end" disabled={!reply.trim()||mutation.isPending} onClick={()=>setConfirm(true)}>Revisar decisão</button>}</>}{mutation.isError&&<Notice error>{errorText(mutation.error)}</Notice>}</Card></div>;
}

export function PeopleNativeHr({kind}){
 const {user}=useAuth();const qc=useQueryClient();const [page,setPage]=useState(0),[selected,setSelected]=useState(null),[creating,setCreating]=useState(false);
 const allowed=user?.role==='ADMIN'&&(!user.effectiveRole||user.effectiveRole==='ADMIN');
 const cacheKey=query('admin',kind,user,page);
 const q=useQuery({queryKey:cacheKey,queryFn:({signal})=>get('/hr/admin/'+kind,{page},signal),enabled:allowed,retry:false,gcTime:0});
 const refresh=()=>qc.invalidateQueries({queryKey:cacheKey});
 if(!allowed)return <Notice error>Somente a Gerência autorizada pode consultar e administrar estes registros de RH.</Notice>;
 const entries=q.data?.items||[],row=entries.find(i=>i.id===selected);
 if(creating)return <PublishForm kind={kind} user={user} onBack={()=>setCreating(false)} onDone={()=>{setCreating(false);setPage(0);qc.invalidateQueries({queryKey:['native-hr','admin',kind,user?.unitId,user?.id]})}}/>;
 if(row)return kind==='suggestion'?<AdminSuggestion key={row.id} row={row} onBack={()=>setSelected(null)} onRefresh={refresh}/>:<AdminProgram key={row.id} program={row} kind={kind} onBack={()=>setSelected(null)} onRefresh={refresh}/>;
 return <div className="hr-stack"><Card><div className="hr-line"><h2>{labels[kind]}</h2>{kind!=='suggestion'&&<button className="btn-primary shrink-0" type="button" onClick={()=>setCreating(true)}><Plus size={16}/> Nova</button>}</div><p className="text-sm text-work-muted">{kind==='suggestion'?'Receba sugestões identificadas dos colaboradores e responda por aqui.':'Crie e publique atividades para colaboradores da unidade e acompanhe os envios.'}</p></Card>
 {q.isPending?<Notice>Carregando...</Notice>:q.isError?<Notice error>{errorText(q.error)}</Notice>:entries.length?entries.map(item=><button type="button" key={item.id} className="voucher-work hr-list-row" onClick={()=>setSelected(item.id)}><div><strong>{item.title}</strong><small>{kind==='suggestion'?item.author.name+' · ':item.assignments.length+' colaborador(es) · '}{date(item.createdAt)}</small></div><State value={item.status}/><ChevronRight size={16}/></button>):<Notice>Nenhum registro publicado.</Notice>}<Pages page={page} next={q.data?.hasMore} setPage={setPage}/></div>;
}

function EmployeeAssignment({row,kind,onBack,onRefresh}){
 const program=row.program;
 const [answer,setAnswer]=useState(()=>row.answer||program.items.map(()=>kind==='survey'?'':false)),[confirm,setConfirm]=useState(false);
 const mutation=useMutation({mutationFn:submit=>patch('/hr/me/assignments/'+row.id,{answer,submit}),onSuccess:()=>{setConfirm(false);onRefresh()},onError:()=>setConfirm(false)});
 const readonly=program.status!=='OPEN'||['SUBMITTED','VERIFIED'].includes(row.status);
 const valid=kind==='survey'?answer.every(v=>v.trim()):answer.every(Boolean);
 const update=(i,v)=>{setAnswer(old=>old.map((x,index)=>index===i?v:x));setConfirm(false)};
 return <div className="hr-stack"><Back onClick={onBack}/><Card><div className="hr-line"><strong>{program.title}</strong><State value={row.status}/></div><p className="hr-copy">{program.description}</p>{program.dueAt&&<Notice>Prazo: {new Date(program.dueAt).toLocaleDateString("pt-BR",{timeZone:"UTC"})}</Notice>}{kind==='survey'&&<Notice>Suas respostas são identificadas. A Gerência autorizada terá acesso a elas.</Notice>}{program.status==='CLOSED'&&<Notice>Atividade encerrada pelo RH.</Notice>}{program.items.map((item,i)=>kind==='survey'?<label key={i} className="hr-label">{i+1}. {item}<textarea className="pos-input" rows={3} maxLength={1000} value={answer[i]} disabled={readonly||mutation.isPending||confirm} onChange={e=>update(i,e.target.value)}/></label>:<label key={i} className="hr-check"><input type="checkbox" checked={Boolean(answer[i])} disabled={readonly||mutation.isPending||confirm} onChange={e=>update(i,e.target.checked)}/><span>{item}</span></label>)}
 {row.verifiedAt&&<Notice>Conclusão verificada pelo RH em {date(row.verifiedAt)}.</Notice>}
 {!readonly&&(confirm?<Confirm busy={mutation.isPending} onCancel={()=>setConfirm(false)} onConfirm={()=>mutation.mutate(true)}>{kind==='survey'?'Enviar suas respostas identificadas? O envio não poderá ser editado.':'Enviar a conclusão de todas as etapas para verificação do RH?'}</Confirm>:<div className="flex flex-wrap justify-end gap-2">{kind!=='survey'&&<button className="voucher-secondary" disabled={mutation.isPending} onClick={()=>mutation.mutate(false)}>Salvar progresso</button>}<button className="btn-primary" disabled={!valid||mutation.isPending} onClick={()=>setConfirm(true)}><Send size={15}/> Enviar</button></div>)}
 {mutation.isError&&<Notice error>{errorText(mutation.error)}</Notice>}{mutation.isSuccess&&!readonly&&<Notice>Progresso salvo.</Notice>}</Card></div>;
}
function SuggestionForm({onBack,onDone}){
 const [title,setTitle]=useState(''),[content,setContent]=useState(''),[confirm,setConfirm]=useState(false);
 const mutation=useMutation({mutationFn:()=>post('/hr/me/suggestion',{title:title.trim(),content:content.trim(),confirmed:true}),onSuccess:onDone,onError:()=>setConfirm(false)});
 return <div className="hr-stack"><Back onClick={onBack}/><Card><h2>Nova sugestão</h2><Notice>O RH receberá a sugestão com seu nome e poderá responder neste espaço.</Notice><label className="hr-label">Título<input className="pos-input" maxLength={120} value={title} disabled={confirm||mutation.isPending} onChange={e=>setTitle(e.target.value)}/></label><label className="hr-label">Sugestão<textarea className="pos-input" rows={4} maxLength={3000} value={content} disabled={confirm||mutation.isPending} onChange={e=>setContent(e.target.value)}/></label>{confirm?<Confirm busy={mutation.isPending} onCancel={()=>setConfirm(false)} onConfirm={()=>mutation.mutate()}>Enviar esta sugestão identificada ao RH?</Confirm>:<button className="btn-primary self-end" disabled={title.trim().length<2||content.trim().length<2||mutation.isPending} onClick={()=>setConfirm(true)}>Revisar envio</button>}{mutation.isError&&<Notice error>{errorText(mutation.error)}</Notice>}</Card></div>;
}
export function EmployeeNativeHr({kind}){
 const {user}=useAuth(),qc=useQueryClient();
 const [selected,setSelected]=useState(null),[creating,setCreating]=useState(false),[page,setPage]=useState(0);
 const cacheKey=query('me',kind,user,page),q=useQuery({queryKey:cacheKey,queryFn:({signal})=>get('/hr/me/'+kind,{page},signal),retry:false,gcTime:0});
 const rows=q.data?.items||[],row=rows.find(i=>i.id===selected);
 const refresh=()=>qc.invalidateQueries({queryKey:cacheKey});
 if(creating)return <SuggestionForm onBack={()=>setCreating(false)} onDone={()=>{setCreating(false);setPage(0);qc.invalidateQueries({queryKey:['native-hr','me',kind,user?.unitId,user?.id]})}}/>;
 if(row&&kind!=='suggestion')return <EmployeeAssignment key={row.id} row={row} kind={kind} onBack={()=>setSelected(null)} onRefresh={refresh}/>;
 if(row)return <div className="hr-stack"><Back onClick={()=>setSelected(null)}/><Card><div className="hr-line"><strong>{row.title}</strong><State value={row.status}/></div><Notice>{date(row.createdAt)}</Notice><p className="hr-copy">{row.content}</p>{row.reply&&<><strong>Retorno do RH</strong><p className="hr-copy">{row.reply}</p></>}</Card></div>;
 return <div className="hr-stack"><Card><div className="hr-line"><h2>{labels[kind]}</h2>{kind==='suggestion'&&<button type="button" className="btn-primary shrink-0" onClick={()=>setCreating(true)}><Plus size={16}/> Nova</button>}</div><Notice>{kind==='suggestion'?'Envie sugestões ao RH e acompanhe o retorno.':'Acompanhe as atividades atribuídas especificamente a você.'}</Notice></Card>{q.isPending?<Notice>Carregando...</Notice>:q.isError?<Notice error>{errorText(q.error)}</Notice>:rows.length?rows.map(x=><button type="button" key={x.id} className="voucher-work hr-list-row" onClick={()=>setSelected(x.id)}><div><strong>{x.title||x.program.title}</strong><small>{date(x.createdAt||x.program.createdAt)}{x.program?.status==='CLOSED'?' · Encerrado':''}</small></div><State value={x.status}/><ChevronRight size={16}/></button>):<Notice>Nenhum registro disponível.</Notice>}<Pages page={page} next={q.data?.hasMore} setPage={setPage}/></div>;
}