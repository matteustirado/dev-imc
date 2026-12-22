import { useEffect, useState, useRef, useContext, useCallback } from 'react';
import { Plus, ListMusic, Trash2, Search, Check, ArrowLeft, Music2, Loader2, ImagePlus, X, Image, Trash } from 'lucide-react';
import { DjSectionDetailContext } from '../DjSectionModal';
import { useScrollGrab } from '../../../hooks/useScrollGrab';
import { formatDuration, useDjTracks } from '../tracks/useDjTracks';
import { formatTotalDuration, useDjPlaylists } from './useDjPlaylists';

export function DjPlaylistsTab({ newRequest = 0, onDetailChange }) {
  const drag = useScrollGrab();
  const detailDrag = useScrollGrab({inner:'.dj-playlist-tracks'});
  const setDetail = useContext(DjSectionDetailContext);
  const { playlists, createMutation, updateMutation, deleteMutation, isLoading } = useDjPlaylists(true);
  const { tracks } = useDjTracks(true);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [trackSearch, setTrackSearch] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [cover,setCover] = useState(null);
  const [coverFile,setCoverFile] = useState(null);
  const coverInput = useRef(null);
  const latestRequest = useRef(newRequest);
  const [ids, setIds] = useState([]);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const playlist = playlists.find(p => p.id === selected);
  const choose = (p) => {
    setSelected(p?.id || 'new'); setName(p?.name || ''); setDescription(p?.description || '');
    setCover(p?.coverUrl || null); setCoverFile(null); setIds((p?.items || []).map(i => i.trackId)); setTrackSearch(''); setError(''); setConfirmDelete(false); setMobileDetail(true);
  };
  useEffect(() => { if (!selected && playlists.length) { choose(playlists[0]); setMobileDetail(false); } }, [playlists, selected]);
  useEffect(()=>{ if(newRequest!==latestRequest.current){latestRequest.current=newRequest;choose(null);} },[newRequest]);
  useEffect(()=>{onDetailChange?.(mobileDetail);return()=>onDetailChange?.(false);},[mobileDetail,onDetailChange]);
  useEffect(()=>{if(!setDetail)return;setDetail(mobileDetail?{mobileOnly:true,onBack:()=>setMobileDetail(false)}:null);return()=>setDetail(null);},[mobileDetail,setDetail]);
  useEffect(()=>()=>{if(cover?.startsWith("blob:"))URL.revokeObjectURL(cover);},[cover]);
  const pickCover=e=>{const file=e.target.files?.[0];if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){setError("Escolha uma imagem JPG, PNG ou WebP de até 5 MB.");return;}setCover(URL.createObjectURL(file));setCoverFile(file);setError("");e.target.value="";};
  const matched = playlists.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  const filtered = tracks.filter(t => (!trackSearch ? ids.includes(t.id) : (t.title + ' ' + t.artist).toLowerCase().includes(trackSearch.toLowerCase())));
  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const payload = { name: name.trim(), description: description.trim() || null, shuffle: true, trackIds: ids };
      if(coverFile) payload.coverData = await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(coverFile);});
      else if(!cover && playlist?.coverUrl) payload.coverData = null;
      let id = selected;
      if (selected === 'new') {
        const data = await createMutation.mutateAsync(payload);
        id = data.playlist.id; setSelected(id);
      } else await updateMutation.mutateAsync({id, payload});
      setCoverFile(null);
      setMobileDetail(false);
    } catch (e) { setError(e.response?.data?.error || 'Não foi possível concluir o salvamento. Confira os dados e tente novamente.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setError('');
    try { await deleteMutation.mutateAsync(selected); setSelected(null); setMobileDetail(false); setConfirmDelete(false); }
    catch(e) { setError(e.response?.data?.error || 'Não foi possível excluir a playlist.'); }
    finally { setBusy(false); }
  };
  return <div className="dj-playlist-editor flex-1 min-h-0" data-detail={mobileDetail}>
    <section className="dj-playlist-sidebar surface-solid border border-solid-border rounded-3xl p-3 flex flex-col gap-3 min-h-0">
      <div className="dj-playlist-list-header flex items-center justify-between gap-2"><strong>Playlists</strong><button type="button" className="btn-primary h-9! px-3! flex items-center gap-1 text-xs!" onClick={() => choose(null)} disabled={busy}><Plus size={15}/> Nova</button></div>
      <label className="dj-search"><Search size={15}/><input type="search" aria-label="Buscar playlist" placeholder="Buscar playlist..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div {...drag} className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
        {isLoading ? <Loader2 className="animate-spin"/> : matched.map(p=><button type="button" key={p.id} data-selected={selected===p.id} data-grab-option className={'dj-playlist-choice list-card text-left p-3 rounded-xl border '+(selected===p.id?'border-solid-border-strong bg-solid-border':'border-solid-border bg-solid-panel')} onClick={()=>choose(p)} disabled={busy}><span className="dj-playlist-thumbnail">{p.coverUrl?<img src={p.coverUrl} alt=""/>:<ListMusic size={21}/>}</span><span className="flex-1 min-w-0"><strong className="block truncate text-sm">{p.name}</strong><small className="opacity-65">{p.tracksCount} músicas · {formatTotalDuration(p.totalDurationSec)}</small></span></button>)}
      </div>
    </section>
    <section {...detailDrag} className="dj-playlist-detail surface-solid border border-solid-border rounded-3xl p-3 md:p-4 flex flex-col gap-3 min-h-0">
      {selected ? <>
        <div className="dj-playlist-info">
          <div className="dj-playlist-photo"><input type="file" ref={coverInput} accept="image/jpeg,image/png,image/webp" hidden onChange={pickCover}/><button type="button" className="dj-playlist-image" onClick={()=>coverInput.current?.click()} aria-label="Escolher capa" disabled={busy}>{cover?<img src={cover} alt="Capa da playlist"/>:<><ImagePlus size={25}/><span>Adicionar capa</span></>}</button>{cover&&<div className="dj-playlist-photo-actions"><button type="button" aria-label="Trocar foto" title="Trocar foto" onClick={()=>coverInput.current?.click()}><Image size={17}/><span>Trocar foto</span></button><button type="button" aria-label="Remover foto" title="Remover foto" onClick={()=>{setCover(null);setCoverFile(null);}}><Trash2 size={16}/></button></div>}</div>
          <div className="dj-playlist-text-fields">
        <label className="flex flex-col gap-1 text-xs font-semibold">Nome<input className="pos-input" maxLength={120} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Descrição<textarea className="pos-input dj-playlist-description resize-none h-16!" maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} disabled={busy}/></label>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2"><strong className="text-sm">Músicas</strong><span className="text-xs opacity-60">{ids.length} selecionadas</span></div>
        <label className="dj-search"><Search size={15}/><input type="search" aria-label="Buscar no acervo" placeholder="Buscar no acervo..." value={trackSearch} onChange={e=>setTrackSearch(e.target.value)}/></label>
        <div className="dj-playlist-tracks flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-1">
          {filtered.map(t=><div key={t.id} data-grab-option className="dj-playlist-track-row flex items-center gap-3 rounded-xl p-2 border border-solid-border bg-solid-panel"><img src={t.thumbnailUrl || undefined} className="w-14 aspect-video rounded-lg object-cover" alt=""/><span className="flex-1 min-w-0"><strong className="block truncate text-xs">{t.title}</strong><small className="block truncate opacity-65">{t.artist} · {formatDuration(t.durationSec)}</small></span><button type="button" aria-label={(ids.includes(t.id)?"Remover ":"Incluir ")+t.title} title={ids.includes(t.id)?"Remover música":"Adicionar música"} className={ids.includes(t.id)?"dj-playlist-remove":"dj-playlist-add"} disabled={busy} onClick={()=>setIds(prev=>prev.includes(t.id)?prev.filter(id=>id!==t.id):[...prev,t.id])}>{ids.includes(t.id)?<X size={17}/>:<Plus size={17}/>}</button></div>)}
          {!filtered.length && <div className="text-xs opacity-60 p-3">Busque músicas do acervo.</div>}
        </div>
        {error && <p className="text-danger text-xs">{error}</p>}
        {confirmDelete ? <div className="flex gap-2 items-center justify-end text-xs"><span>Excluir esta playlist?</span><button onClick={()=>setConfirmDelete(false)}>Voltar</button><button className="text-danger font-bold" disabled={busy} onClick={remove}>Excluir</button></div> : <div className="dj-playlist-actions flex justify-end gap-2">
          {selected!=='new' && <button type="button" disabled={busy} onClick={()=>setConfirmDelete(true)} className="h-10 rounded-xl px-3 flex items-center gap-1 text-danger bg-danger-soft text-xs"><Trash2 size={15}/> Excluir</button>}
          <button type="button" disabled={busy||!name.trim()} onClick={save} className="btn-primary h-10! px-4! flex items-center gap-2 text-xs!">{busy?<Loader2 size={15} className="animate-spin"/>:<Check size={15}/>} Salvar</button>
        </div>}
      </> : <div className="flex-1 grid place-content-center text-center opacity-60"><Music2 size={24} className="mx-auto"/><small>Selecione ou crie uma playlist.</small></div>}
    </section>
  </div>;
}
