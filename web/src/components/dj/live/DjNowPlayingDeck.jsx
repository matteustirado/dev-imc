import { useEffect, useState } from 'react';
import { SkipForward, Music2, Loader2, AlertTriangle, Headphones, Volume2, VolumeX } from 'lucide-react';
import { formatDuration } from '../tracks/useDjTracks';

export function DjNowPlayingDeck({ state, liveElapsedSec, isConnected, isMutating, skipMutation, onError, guestDj, muted = false, onToggleMute }) {
  const currentTrack = state?.currentTrack;
  const [confirmSkip, setConfirmSkip] = useState(false);
  useEffect(() => setConfirmSkip(false), [currentTrack?.id]);
  const duration = currentTrack?.durationSec || 0;
  const progress = duration ? Math.min(100, liveElapsedSec / duration * 100) : 0;
  const blocked = !isConnected || !state?.settings?.djEnabled || isMutating || Boolean(guestDj);
  const skip = () => {
    setConfirmSkip(false); onError?.('');
    skipMutation.mutate(undefined, {onError:err=>onError?.(err.response?.data?.error || 'Erro ao pular faixa.')});
  };
  return <div className="dj-now-playing surface-glass rounded-3xl p-4 flex flex-col gap-3">
    <h2 className="dj-now-title text-base font-bold">Tocando agora</h2>
    {guestDj ? <div className="dj-guest-playing"><Headphones size={42}/><strong>{guestDj.name}</strong><span>DJ ao vivo · até {new Date(guestDj.endsAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></div> : currentTrack ? <>
      <div className="dj-vinyl-track">
        <div className="jukebox-record-stage dj-record-stage"><div className={`jukebox-vinyl ${state?.isPlaying?'jukebox-vinyl-playing':''}`} aria-hidden="true"><span className="jukebox-vinyl-label"/></div><div className="jukebox-cover">{currentTrack.thumbnailUrl?<img src={currentTrack.thumbnailUrl} alt={currentTrack.title}/>:<Music2 size={28}/>}</div></div>
        <div className="dj-track-details"><div className="min-w-0 flex-1"><h3 className="font-bold text-lg truncate" title={currentTrack.title}>{currentTrack.title}</h3><p className="text-sm opacity-70 truncate">{currentTrack.artist}</p></div>        <div className="dj-track-controls"><button type="button" title="Pular música" aria-label="Pular música" disabled={blocked} onClick={()=>state.currentSource==='JUKEBOX'?setConfirmSkip(true):skip()} className="dj-skip-button flex items-center justify-center gap-2 disabled:opacity-40">{skipMutation.isPending?<Loader2 size={21} className="animate-spin"/>:<SkipForward size={19}/>}<span>Pular música</span></button><button type="button" title={muted?"Ativar som":"Silenciar"} aria-label={muted?"Ativar som":"Silenciar"} aria-pressed={muted} disabled={blocked||!onToggleMute} onClick={onToggleMute} className="dj-mute-button dj-skip-button flex items-center justify-center disabled:opacity-40">{muted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button></div></div>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 flex flex-col gap-1 min-w-0">
          <div className="h-1.5 rounded-full bg-white/15 overflow-hidden"><div className="h-full bg-accent rounded-full transition-all duration-700" style={{width:progress+'%'}}/></div>
          <div className="flex justify-between text-[10px] tabular-nums opacity-70"><span>{formatDuration(liveElapsedSec)}</span><span>{formatDuration(duration)}</span></div>
        </div>

      </div>
      {confirmSkip && <div className="flex flex-wrap gap-2 items-center text-xs text-warning"><AlertTriangle size={15}/> Pular pedido estorna o item da comanda. <button onClick={()=>setConfirmSkip(false)}>Cancelar</button><button disabled={blocked} onClick={skip} className="font-bold">Confirmar</button></div>}
    </> : <div className="flex-1 py-8 flex flex-col gap-2 items-center opacity-65"><Music2 size={30}/><span>Nenhuma música tocando</span></div>}
  </div>;
}
