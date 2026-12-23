import { useState } from 'react';
import { Search, Loader2, AlertTriangle, Music2, Calendar, ExternalLink, Clock } from 'lucide-react';
import { useScrollGrab } from '../../../hooks/useScrollGrab';
import { DJ_WEEKDAYS, formatDuration } from './useDjTracks';

const position = (text) => {
  const parts = text.trim().split(':');
  if(parts.length<2||parts.length>3||parts.some(p=>!/^\d+$/.test(p)))return NaN;
  const numbers=parts.map(Number);
  if(numbers.slice(1).some(n=>n>=60))return NaN;
  return numbers.reduce((sum,n)=>sum*60+n,0);
};

export function DjTrackModal({track=null,onClose,inspectMutation,createMutation,updateMutation}) {
  const drag = useScrollGrab();
  const isEditing = Boolean(track);
  const [youtubeUrl,setYoutubeUrl] = useState(track?.youtubeUrl||'');
  const [title,setTitle] = useState(track?.title||'');
  const [artist,setArtist] = useState(track?.artist||'');
  const [thumbnailUrl,setThumbnailUrl] = useState(track?.thumbnailUrl||null);
  const [durationSec,setDurationSec] = useState(track?.durationSec||0);
  const [start,setStart] = useState(formatDuration(track?.startSec||0));
  const [end,setEnd] = useState(track?.endSec!=null?formatDuration(track.endSec):'');
  const [status,setStatus] = useState(track?.status||'ACTIVE');
  const [allowedWeekdays,setAllowedWeekdays] = useState(Array.isArray(track?.allowedWeekdays)&&track.allowedWeekdays.length?track.allowedWeekdays:DJ_WEEKDAYS.map(d=>d.value));
  const [warnings,setWarnings] = useState([]);
  const [timingStatus,setTimingStatus] = useState(null);
  const [timingSuggestion,setTimingSuggestion] = useState(null);
  const [cinematicSegments,setCinematicSegments] = useState([]);
  const [alreadyExists,setAlreadyExists] = useState(false);
  const [error,setError] = useState('');

  const inspect = () => {
    if(!youtubeUrl.trim()||inspectMutation.isPending)return;
    setError('');setWarnings([]);setAlreadyExists(false);
    inspectMutation.mutate(youtubeUrl.trim(),{
      onSuccess:data=>{
        const meta=data.metadata;
        setYoutubeUrl(meta.youtubeUrl);setTitle(meta.title);setArtist(meta.artist);setThumbnailUrl(meta.thumbnailUrl);setDurationSec(meta.durationSec);
        const suggestion=meta.timingSuggestion;
        setTimingStatus(suggestion?.status||null);
        setTimingSuggestion(suggestion?.status==='suggested'?suggestion:null);
        setCinematicSegments(suggestion?.cinematicSegments||[]);
        setStart(formatDuration(suggestion?.status==='suggested'?suggestion.startSec:0));
        setEnd(suggestion?.status==='suggested'&&suggestion.endSec!=null?formatDuration(suggestion.endSec):'');
        setWarnings(meta.warnings||[]);setAlreadyExists(Boolean(data.alreadyExists));
        if(data.alreadyExists)setError('Este vídeo já existe no acervo desta unidade.');
      },
      onError:err=>setError(err.response?.data?.error||'Não foi possível buscar os dados do vídeo.')
    });
  };
  const toggleDay = value => setAllowedWeekdays(prev=>prev.includes(value)?prev.filter(d=>d!==value):[...prev,value].sort((a,b)=>a-b));
  const all = allowedWeekdays.length===7;
  const toggleAll = () => setAllowedWeekdays(DJ_WEEKDAYS.map(d=>d.value));
  const save = event => {
    event.preventDefault(); if(inspectMutation.isPending || createMutation.isPending || updateMutation.isPending)return;setError('');
    if(!title.trim()||!artist.trim()){setError('Preencha artista e título.');return;}
    if(!allowedWeekdays.length){setError('Selecione pelo menos um dia.');return;}
    const startSec=position(start);
    const endSec=end.trim()?position(end):null;
    if(!Number.isFinite(startSec)||startSec<0||(endSec!==null&&(!Number.isFinite(endSec)||endSec<=startSec))||(durationSec>0&&(startSec>=durationSec||(endSec!==null&&endSec>durationSec)))){
      setError('Informe um início e um fim válidos, dentro da duração da faixa.');return;
    }
    const payload={title:title.trim(),artist:artist.trim(),allowInJukebox:true,allowedWeekdays:all?null:allowedWeekdays,startSec,endSec};
    if(isEditing)updateMutation.mutate({id:track.id,payload:{...payload,status}},{onSuccess:onClose,onError:err=>setError(err.response?.data?.error||'Erro ao atualizar música.')});
    else {
      if(!youtubeUrl.trim()){setError('Informe a URL do YouTube.');return;}
      createMutation.mutate({...payload,youtubeUrl:youtubeUrl.trim(),thumbnailUrl:thumbnailUrl||null,durationSec:durationSec||undefined},{onSuccess:onClose,onError:err=>setError(err.response?.data?.error||'Erro ao cadastrar música.')});
    }
  };
  const isSaving=createMutation.isPending||updateMutation.isPending;
  const finalStart=position(start),finalEnd=end.trim()?position(end):durationSec;
  const cinematicWarning=cinematicSegments.some(([a,b])=>a>finalStart+5&&b<finalEnd-5&&b-a>30);
  return <form onSubmit={save} className="dj-track-editor flex-1 min-h-0 flex flex-col relative">
    <div {...drag} className="dj-track-form-scroll flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-3">
      {!isEditing&&<div className="flex flex-col gap-1.5"><label className="text-xs font-semibold" htmlFor="dj-youtube-url">URL ou ID do YouTube</label><div className="flex gap-2 items-center"><input id="dj-youtube-url" className="pos-input min-w-0 flex-1" value={youtubeUrl} disabled={inspectMutation.isPending} onChange={e=>{setYoutubeUrl(e.target.value);setTimingStatus(null);setTimingSuggestion(null);setCinematicSegments([]);setDurationSec(0);setThumbnailUrl(null);setStart('0:00');setEnd('');setAlreadyExists(false);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();inspect();}}} placeholder="https://www.youtube.com/watch?v=..."/><button type="button" disabled={!youtubeUrl.trim()||inspectMutation.isPending} onClick={inspect} className="btn-primary h-11! px-4! flex items-center gap-1.5 text-xs!">{inspectMutation.isPending?<Loader2 size={14} className="animate-spin"/>:<Search size={15}/>} Buscar</button></div></div>}
      {thumbnailUrl&&<div className="dj-track-preview"><img src={thumbnailUrl} alt={title||'Capa da música'}/><div className="dj-track-preview-caption min-w-0"><strong className="block text-sm truncate">{title||'Sem título'}</strong><small className="block opacity-70">{artist||'Sem artista'} · {formatDuration(durationSec)}</small>{youtubeUrl&&<a href={youtubeUrl} target="_blank" rel="noreferrer" className="text-xs text-accent flex items-center gap-1 mt-1">YouTube <ExternalLink size={12}/></a>}</div></div>}
      {warnings.length>0&&<div className="bg-warning-soft text-warning rounded-xl p-3 text-xs">{warnings.map((message,i)=><div key={i}>{message}</div>)}</div>}
      {error&&<div className="bg-danger-soft text-danger rounded-xl p-3 flex items-center gap-2 text-xs"><AlertTriangle size={16}/>{error}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-xs font-semibold">Artista<input required value={artist} onChange={e=>setArtist(e.target.value)} className="pos-input"/></label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold">Título da música<input required value={title} onChange={e=>setTitle(e.target.value)} className="pos-input"/></label>
      </div>
      <div className="dj-track-settings grid grid-cols-1 md:grid-cols-2 gap-3">
        <section className="dj-track-work rounded-2xl p-3 flex flex-col gap-3">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Clock size={15}/> Trecho da música</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs font-semibold">Início<input value={start} disabled={inspectMutation.isPending} onChange={e=>{setStart(e.target.value);setTimingStatus('manual');}} placeholder="0:00" maxLength={12} className="pos-input text-center tabular-nums"/></label>
            <label className="flex flex-col gap-1 text-xs font-semibold">Fim<input value={end} disabled={inspectMutation.isPending} onChange={e=>{setEnd(e.target.value);setTimingStatus('manual');}} placeholder={durationSec?formatDuration(durationSec):'Final da faixa'} maxLength={12} className="pos-input text-center tabular-nums"/></label>
          </div>
          {cinematicWarning&&<div role="status" className="flex items-center gap-2 rounded-lg bg-warning-soft text-warning p-2 text-xs"><AlertTriangle size={15} className="shrink-0"/><span><strong>Música não indicada.</strong> Trecho sem música de mais de 30 segundos no meio do clipe.</span></div>}
          {inspectMutation.isPending ? <div role="status" className="flex items-center gap-2 text-xs opacity-70"><Loader2 size={14} className="animate-spin"/> Consultando os tempos da música…</div> :
            timingStatus==='suggested' ? <div className="flex flex-wrap items-center justify-between gap-1 text-xs"><span>Sugestão: <a className="underline" href="https://sponsor.ajay.app/" target="_blank" rel="noreferrer">SponsorBlock</a></span><button type="button" className="voucher-secondary" onClick={()=>{setStart('0:00');setEnd('');setTimingStatus('manual');}}>Usar duração inteira</button></div> :
            timingStatus==='manual'&&timingSuggestion ? <button type="button" className="voucher-secondary self-start" onClick={()=>{setStart(formatDuration(timingSuggestion.startSec));setEnd(timingSuggestion.endSec==null?'':formatDuration(timingSuggestion.endSec));setTimingStatus('suggested');}}>Restaurar sugestão</button> :
            timingStatus==='none' ? <p className="text-xs opacity-70">Nenhum corte de início ou fim encontrado.</p> :
            timingStatus==='review' ? <p className="text-xs opacity-70">Trechos conflitantes. Confira os tempos manualmente.</p> :
            ['busy','unavailable'].includes(timingStatus) ? <p className="text-xs opacity-70">Consulta indisponível. Você pode definir os tempos manualmente.</p> : null}
        </section>
        <section className="dj-track-work rounded-2xl p-3 flex flex-col gap-3">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Calendar size={15}/> Dias permitidos</h3>
          <div className="dj-weekdays-grid"><button type="button" className="voucher-secondary" aria-pressed={all} onClick={toggleAll}>Todos</button>{DJ_WEEKDAYS.map(d=><button type="button" key={d.value} className="voucher-secondary" aria-pressed={allowedWeekdays.includes(d.value)} onClick={()=>toggleDay(d.value)}>{d.short}</button>)}</div>
        </section>
      </div>
      {isEditing&&status!=='ACTIVE'&&<label className="dj-track-work rounded-xl p-3 flex items-center justify-between gap-2 text-xs font-semibold">Situação<select value={status} onChange={e=>setStatus(e.target.value)} className="pos-input glass-select max-w-40"><option value="ACTIVE">Disponível</option><option value="UNAVAILABLE">Indisponível</option><option value="ARCHIVED">Arquivada</option></select></label>}
    </div>
    <div className="dj-track-save flex justify-end gap-2"><button type="submit" disabled={isSaving||inspectMutation.isPending||(!isEditing&&(!durationSec||alreadyExists))} className="btn-primary h-11! px-5! text-xs! flex items-center gap-2">{isSaving&&<Loader2 size={14} className="animate-spin"/>}{isEditing?'Salvar':'Cadastrar música'}</button></div>
  </form>;
}
