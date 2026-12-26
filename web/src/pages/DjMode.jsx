import { useState } from 'react';
import { Disc3, ListMusic, Sparkles, WifiOff, AlertTriangle, Loader2, CheckCircle2, ChevronRight, Plus, History } from 'lucide-react';
import { useScrollGrab } from '../hooks/useScrollGrab';
import { WorkspaceSectionMotion } from '../hooks/useSpatialMorph';
import { StageReveal } from '../components/common/StageReveal';
import { useDjTracks } from '../components/dj/tracks/useDjTracks';
import { DjTracksTab } from '../components/dj/tracks/DjTracksTab';
import { formatTotalDuration, useDjPlaylists } from '../components/dj/playlists/useDjPlaylists';
import { DjPlaylistsTab } from '../components/dj/playlists/DjPlaylistsTab';
import { useDjSuggestions } from '../components/dj/suggestions/useDjSuggestions';
import { DjSuggestionsTab } from '../components/dj/suggestions/DjSuggestionsTab';
import { DjSectionModal } from '../components/dj/DjSectionModal';
import { DjQuickNav } from '../components/dj/DjQuickNav';
import { useDjController } from '../components/dj/live/useDjController';
import { DjNowPlayingDeck } from '../components/dj/live/DjNowPlayingDeck';
import { DjQueuePanel } from '../components/dj/live/DjQueuePanel';
import { DjIntervention } from '../components/dj/live/DjIntervention';

export function DjMode({ guestDjs, guestDj, onAddDj, onStartDj, muted, onToggleMute } = {}) {
  const [activeModal, setActiveModal] = useState(null);
  const [newPlaylistRequest,setNewPlaylistRequest] = useState(0);
  const [playlistDetail,setPlaylistDetail] = useState(false);
  const dashboardDrag = useScrollGrab();
  const [liveError, setLiveError] = useState('');
  const [liveFeedback, setLiveFeedback] = useState('');
  const tracksData = useDjTracks(true);
  const playlistsData = useDjPlaylists(true);
  const suggestionsData = useDjSuggestions(true);
  const controller = useDjController(true);
  const state = controller.state;
  guestDjs = guestDjs ?? state?.guestDjs ?? [];
  guestDj = guestDj ?? state?.guestDj;
  onStartDj = onStartDj ?? ((dj,hours) => controller.guestMutation.mutateAsync({name:dj.name,hours}));
  onToggleMute = onToggleMute ?? (() => controller.muteMutation.mutate(!state?.muted, {onError:e=>setLiveError(e.response?.data?.error || 'Não foi possível alterar o áudio.')}));
  const newSuggestionsCount = suggestionsData.counts?.NEW || 0;
  const handleOpenSection = (id, e) => {
    e.stopPropagation();
    const anchor = e.currentTarget;
    const rect = anchor.getBoundingClientRect();
    setActiveModal({id,rect,motion:{anchor,openRect:rect,returnRect:rect}});
  };
  const handleQuickSwitch = id => {
    if(!id) return setActiveModal(null);
    setActiveModal(previous=>({id,rect:null,motion:{...previous?.motion,openRect:null}}));
  };
  const cards = [
    {id:'tracks',title:'Acervo',Icon:Disc3,tone:'entrada',subtitle:'Clipes e músicas',stats:[['No acervo',tracksData.counts.total],['Duração total',formatTotalDuration(tracksData.tracks.reduce((sum,t)=>sum+(t.durationSec||0),0))]]},
    {id:'playlists',title:'Playlists',Icon:ListMusic,tone:'return',subtitle:'Seleções musicais',stats:[['Criadas',playlistsData.playlists.length],['Faixas nas listas',playlistsData.playlists.reduce((sum,p)=>sum+(p.tracksCount||0),0)]]},
    {id:'suggestions',title:'Sugestões',Icon:Sparkles,tone:'cash',subtitle:'Pedidos dos clientes',stats:[['Pendentes',newSuggestionsCount],['Adicionadas',suggestionsData.counts?.ADDED||0]]}
  ];
  return <>
    <StageReveal className="workspace-dashboard workspace-dj pointer-events-auto no-scrollbar">
      <div {...dashboardDrag} className="dj-dashboard-scroll no-scrollbar">
        {!controller.isConnected&&<div className="dj-live-message dj-live-warning"><WifiOff size={15}/> Conexão interrompida.</div>}
        {liveError&&<div className="dj-live-message dj-live-error"><AlertTriangle size={15}/>{liveError}</div>}
        {liveFeedback&&<div className="dj-live-message dj-live-feedback"><CheckCircle2 size={15}/>{liveFeedback}</div>}
        <div className="workspace-operations dj-card-grid dj-four-cards">
          {cards.map(({id,title,subtitle,Icon,tone,stats})=><article key={id} className="workspace-operation-card surface-glass-card dj-overview-card"><button type="button" className="workspace-operation-main dj-card-main" onClick={e=>handleOpenSection(id,e)}><span className="dj-card-heading"><span className="workspace-icon" data-tone={tone}><Icon size={21}/></span><span className="dj-card-title"><strong>{title}</strong><small>{subtitle}</small></span></span><span className="dj-card-metrics">{stats.map(([label,value])=><span className="workspace-card-stat" key={label}><span>{label}</span><b>{value}</b></span>)}</span></button></article>)}
              <DjIntervention tracks={tracksData.tracks} playlists={playlistsData.playlists} controller={controller} guestDjs={guestDjs} guestDj={guestDj} onAddDj={onAddDj} onStartDj={onStartDj} onError={setLiveError} onFeedback={setLiveFeedback}/>
        </div>
        <div className="dj-live-grid dj-desk-grid">
          {controller.isLoading&&!state?<div className="surface-glass dj-loading"><Loader2 size={25} className="animate-spin"/>Conectando à mesa...</div>:<>
            <section data-tutorial-trigger="dj-live" className="dj-deck-column">
              <DjNowPlayingDeck state={state} guestDj={guestDj} muted={muted??state?.muted} onToggleMute={onToggleMute} liveElapsedSec={controller.liveElapsedSec} isConnected={controller.isConnected} isMutating={controller.isMutating} skipMutation={controller.skipMutation} onError={setLiveError}/>

            </section>
            <button type="button" className="dj-mobile-queue-toggle surface-glass" onClick={e=>handleOpenSection("queue",e)}><History size={16}/><span>Fila e histórico</span><ChevronRight size={17}/></button>
            <section data-tutorial-trigger="dj-queue" className="dj-queue-column"><DjQueuePanel queue={state?.queue||[]} recentHistory={state?.recentHistory||[]} isConnected={controller.isConnected} vetoMutation={controller.vetoMutation} onError={setLiveError}/></section>
          </>}
        </div>
      </div>
    </StageReveal>
    <WorkspaceSectionMotion.Provider value={activeModal?.motion??null}>
      <div className="workspace-module contents pointer-events-auto" data-open={Boolean(activeModal)||undefined} data-module={activeModal?'dj-'+activeModal.id:undefined}>
        {activeModal&&<DjSectionModal key={activeModal.id} sectionId={activeModal.id} originRect={activeModal.rect} onClose={()=>setActiveModal(null)} headerAction={activeModal.id==="playlists"&&!playlistDetail?<button type="button" className="dj-mobile-playlist-new operation-close" aria-label="Nova playlist" onClick={()=>setNewPlaylistRequest(n=>n+1)}><Plus size={20}/></button>:null}>
          {activeModal.id==='tracks'&&<DjTracksTab/>}
          {activeModal.id==='playlists'&&<DjPlaylistsTab newRequest={newPlaylistRequest} onDetailChange={setPlaylistDetail}/>}
          {activeModal.id==='suggestions'&&<DjSuggestionsTab/>}
          {activeModal.id==='queue'&&<div className="dj-queue-module flex-1 min-h-0 flex flex-col gap-3"><DjIntervention tracks={tracksData.tracks} playlists={playlistsData.playlists} controller={controller} guestDjs={guestDjs} guestDj={guestDj} onAddDj={onAddDj} onStartDj={onStartDj} onError={setLiveError} onFeedback={setLiveFeedback}/>{liveError&&<p className="text-danger text-xs">{liveError}</p>}{liveFeedback&&<p className="text-success text-xs">{liveFeedback}</p>}<DjQueuePanel queue={state?.queue||[]} recentHistory={state?.recentHistory||[]} isConnected={controller.isConnected} vetoMutation={controller.vetoMutation} onError={setLiveError}/></div>}
        </DjSectionModal>}
      </div>
    </WorkspaceSectionMotion.Provider>
    <DjQuickNav activeModule={activeModal?.id||null} onSwitch={handleQuickSwitch} newSuggestionsCount={newSuggestionsCount}/>
  </>;
}
