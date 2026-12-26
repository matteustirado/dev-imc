import { useState, useEffect, useRef } from 'react';
import { Music2, ListMusic, Headphones, ArrowLeft, Search, Plus, Check, Loader2, Zap } from 'lucide-react';
import { useScrollGrab } from '../../../hooks/useScrollGrab';
import { formatDuration } from '../tracks/useDjTracks';

const OPTIONS = [{id:'music', label:'Música', Icon:Music2},{id:'playlist',label:'Playlist',Icon:ListMusic},{id:'dj',label:'DJs',Icon:Headphones}];

export function DjIntervention({ tracks, playlists, controller, guestDjs = [], onAddDj, onStartDj, guestDj, onError, onFeedback }) {
  const drag = useScrollGrab();
  const cardRef = useRef(null);
  const [focused,setFocused] = useState(false);
  useEffect(()=>{const close=e=>{if(!cardRef.current?.contains(e.target))setFocused(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  const [mode, setMode] = useState(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [hours, setHours] = useState(2);
  const [busy, setBusy] = useState(false);
  const open = id => {setMode(id); setSearch(''); setSelected(null); setFocused(false);};
  const q = search.trim().toLowerCase();
  const items = mode==='music' ? tracks.filter(t=>t.status==='ACTIVE' && (t.title+' '+t.artist).toLowerCase().includes(q)) : mode==='playlist' ? playlists.filter(p=>p.isActive && p.activeTracksCount>0 && p.name.toLowerCase().includes(q)) : guestDjs.filter(d=>d.name.toLowerCase().includes(q));
  const blocked = !controller.isConnected || controller.isMutating || busy;
  const dispatch = item => {
    onError(''); onFeedback('');
    if(mode==='music') controller.overrideMutation.mutate({trackId:item.id,playNow:false},{onSuccess:()=>{onFeedback('Música adicionada à fila.');open(null);},onError:e=>onError(e.response?.data?.error || 'Não foi possível inserir a música.')});
    if(mode==='playlist') controller.activatePlaylistMutation.mutate({playlistId:item.id,playImmediately:true},{onSuccess:()=>{onFeedback('Playlist selecionada.');open(null);},onError:e=>onError(e.response?.data?.error || 'Não foi possível trocar a playlist.')});
    if(mode==='dj') {setSelected(item);setSearch(item.name);setFocused(false);}
  };
  const start = async () => {
    if(!search.trim() || !onStartDj || !Number.isFinite(Number(hours)) || Number(hours)<=0) return;
    setBusy(true);
    try {const existing=guestDjs.find(d=>d.name.trim().toLowerCase()===search.trim().toLowerCase());const dj=selected||existing||(onAddDj?await onAddDj(search.trim()):{name:search.trim()});await onStartDj(dj,Number(hours));open(null); }
    catch(e){onError(e.response?.data?.error || e.message || 'Não foi possível iniciar o DJ.');}
    finally{setBusy(false);}
  };
  return <article data-tutorial-trigger="dj-intervention" ref={cardRef} className="workspace-operation-card surface-glass-card dj-overview-card dj-intervention-card" data-searching={Boolean(focused&&q)} data-mode={mode||'home'}>
    <div className="dj-intervention-inner">
      <header className="dj-card-heading">
        {mode ? <button type="button" aria-label="Voltar à intervenção" className="workspace-icon dj-intervention-back" onClick={()=>open(null)}><ArrowLeft size={19}/></button> : <span className="workspace-icon" data-tone="entrada"><Zap size={21}/></span>}
        <span className="dj-card-title"><strong>{mode?OPTIONS.find(o=>o.id===mode).label:'Intervenção'}</strong><small>{mode?'Intervenção':'Controle da reprodução'}</small></span>
      </header>
      {!mode ? <div className="workspace-card-shortcuts dj-intervention-options">{OPTIONS.map(({id,label,Icon})=><button type="button" key={id} onClick={()=>open(id)}><Icon size={17}/><span>{label}</span></button>)}</div> : <>
        <div className="dj-intervention-search-wrap">
          <label className="dj-search dj-intervention-search"><Search size={15}/><input autoFocus aria-label={mode==='music'?'Buscar música ou artista':mode==='playlist'?'Buscar playlist':'Buscar DJ'} value={search} onFocus={()=>setFocused(true)} onChange={e=>{setSearch(e.target.value);setFocused(true);setSelected(null);}} onKeyDown={e=>{if(e.key==='Escape')setFocused(false);}} maxLength={120} placeholder={mode==='music'?'Música ou artista':mode==='playlist'?'Nome da playlist':'Nome do DJ'}/></label>
          {focused&&q&&(mode!=="dj"||items.length>0)&&<div {...drag} className="dropdown-content no-scrollbar dj-intervention-dropdown">
            {items.map(item=><button type="button" data-grab-option disabled={blocked} key={item.id} className="dropdown-item dj-dropdown-row" data-selected={selected?.id===item.id} onClick={()=>dispatch(item)}>
              {item.thumbnailUrl?<img src={item.thumbnailUrl} alt=""/>:mode==='dj'?<Headphones size={17}/>:<ListMusic size={17}/>}
              <span className="min-w-0 flex-1 text-left"><strong className="block truncate">{item.title||item.name}</strong>{mode==='music'&&<small className="block truncate opacity-65">{item.artist} · {formatDuration(item.durationSec)}</small>}{mode==='playlist'&&<small className="block opacity-65">{item.activeTracksCount} músicas</small>}</span>
              {mode==='dj'?selected?.id===item.id?<Check size={16}/>:null:<Plus size={17}/>}
            </button>)}
            {!items.length&&<small className="block opacity-65 px-3 py-3">{"Nenhum resultado."}</small>}
          </div>}
        </div>
        {mode==='dj'&&<div className="dj-dj-fields">
          <div className="dj-guest-duration"><label className="flex items-center gap-1 min-w-0 text-xs">Horas<input aria-label="Duração em horas" type="number" min=".5" max="24" step=".5" value={hours} onChange={e=>setHours(e.target.value)} className="pos-input dj-hours-input h-8! w-14! px-1!"/></label><button disabled={blocked||!search.trim()||!onStartDj||Number(hours)<.5||Number(hours)>24} onClick={start} className="btn-primary h-8! px-2! text-xs!">{busy?<Loader2 size={14} className="animate-spin"/>:'Iniciar'}</button></div>
        </div>}
        {mode==='dj'&&!onStartDj&&<small className="opacity-60 text-[10px]">Integração pendente.</small>}
      </>}
    </div>
  </article>;
}
