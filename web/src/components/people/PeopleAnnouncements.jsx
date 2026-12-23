import { useState } from 'react';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { Megaphone,Send } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useScrollGrab } from '../../hooks/useScrollGrab';

export function PeopleAnnouncements() {
  const {user}=useAuth();
  const [page,setPage]=useState(0);
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [confirm,setConfirm]=useState(false);
  const [requestId,setRequestId]=useState(null);
  const [message,setMessage]=useState('');
  const qc=useQueryClient();
  const grab=useScrollGrab();
  const key=['people-hr-announcements',user?.id,user?.unitId,page];
  const allowed=user?.role==='ADMIN';
  const notices=useQuery({queryKey:key,queryFn:async()=> (await api.get('/notifications/hr/announcements',{params:{page}})).data,enabled:allowed,retry:false});
  const publish=useMutation({
    mutationFn:async()=> (await api.post('/notifications/hr/announcements',{title,body,requestId,audience:'UNIT'})).data,
    onSuccess:result=>{setConfirm(false);setRequestId(null);setTitle('');setBody('');setMessage('Comunicado enviado para '+result.recipientCount+' colaboradores.');setPage(0);qc.invalidateQueries({queryKey:['people-hr-announcements',user.id]})},
    onError:()=>setMessage('Não foi possível confirmar o envio. Tente novamente com a mesma mensagem ou atualize a lista.')
  });
  if(!allowed)return <div className="voucher-work rounded-2xl p-4 text-sm">Publicação e histórico restritos à gerência da unidade.</div>;
  return <div {...grab} className="operation-scroll flex flex-col gap-3 min-h-0 flex-1">
    <section className="voucher-work rounded-2xl p-4 flex flex-col gap-3">
      <h2 className="font-semibold flex items-center gap-2"><Megaphone size={17}/> Novo comunicado</h2>
      <label className="flex flex-col gap-1 text-sm">Título<input className="pos-input" maxLength={120} value={title} disabled={confirm} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="flex flex-col gap-1 text-sm">Mensagem<textarea className="pos-input min-h-24 resize-none" maxLength={2000} value={body} disabled={confirm} onChange={e=>setBody(e.target.value)}/></label>
      <p className="text-xs text-work-muted">Público: colaboradores ativos desta unidade. Não inclua informações pessoais ou confidenciais.</p>
      {confirm ? <div role="group" aria-label="Confirmar envio" className="flex flex-col gap-2"><strong className="text-sm">Confirmar publicação para a equipe?</strong><div className="flex flex-wrap gap-2 justify-end"><button className="voucher-secondary" type="button" disabled={publish.isPending} onClick={()=>{setConfirm(false);setRequestId(null);setMessage('')}}>Cancelar</button><button className="btn-primary" type="button" disabled={publish.isPending} onClick={()=>publish.mutate()}>{publish.isPending?'Enviando...':'Confirmar envio'}</button></div></div>:
      <button className="btn-primary self-end flex items-center gap-2" type="button" disabled={!title.trim()||!body.trim()||!globalThis.crypto?.randomUUID} onClick={()=>{setRequestId(crypto.randomUUID());setConfirm(true);setMessage('')}}><Send size={16}/> Revisar envio</button>}
      {message&&<p role="status" className="text-sm">{message}</p>}
    </section>
    <h2 className="font-semibold text-sm">Comunicados publicados</h2>
    {notices.isPending?<p role="status" className="text-xs">Carregando...</p>:notices.isError?<p role="alert" className="text-sm text-danger">Não foi possível carregar os comunicados.</p>:
      notices.data?.items?.length?notices.data.items.map(i=><article key={i.id} className="voucher-work rounded-2xl p-4 flex flex-col gap-2"><div className="flex flex-wrap justify-between gap-2"><strong>{i.title}</strong><span className="text-xs text-work-muted">{new Date(i.createdAt).toLocaleString('pt-BR')}</span></div><p className="text-sm whitespace-pre-wrap break-words">{i.body}</p><small className="text-work-muted">{i.recipientCount} destinatários</small></article>):<p className="text-xs text-work-muted">Nenhum comunicado publicado.</p>}
    {(page>0||notices.data?.hasNext)&&<div className="flex justify-end gap-2"><button className="voucher-secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}>Anterior</button><button className="voucher-secondary" disabled={!notices.data?.hasNext} onClick={()=>setPage(p=>p+1)}>Próxima</button></div>}
  </div>;
}
