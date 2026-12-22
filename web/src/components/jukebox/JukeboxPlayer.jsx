import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Clock, Lightbulb, Loader2, Music2, Search, Send, X } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { JukeboxSearchKeyboard } from './JukeboxSearchKeyboard';
import { getJukeboxSearchAction } from './jukeboxSearchAction';

const BLOCK_LABELS = {
  PLAYING_NOW: 'Tocando agora',
  IN_QUEUE: 'Na fila',
  TRACK_COOLDOWN: 'Tocou recentemente',
  ARTIST_COOLDOWN: 'Artista em espera'
};

function TrackImage({ track }) {
  return track?.thumbnailUrl
    ? <img src={track.thumbnailUrl} alt="" loading="lazy" />
    : <Music2 size={20} aria-hidden="true" />;
}

function NowPlaying({ nowPlaying, suggestOnly }) {
  const track = nowPlaying?.track;
  return (
    <section className="jukebox-now-playing" aria-label="Tocando agora">
      <div className="jukebox-record-stage">
        <div className={`jukebox-vinyl ${nowPlaying?.isPlaying ? 'jukebox-vinyl-playing' : ''}`} aria-hidden="true">
          <span className="jukebox-vinyl-label" />
        </div>
        <div className="jukebox-cover">
          {track?.thumbnailUrl ? <img src={track.thumbnailUrl} alt={`Capa de ${track.title}`} /> : <Music2 size={48} strokeWidth={1.25} aria-hidden="true" />}
        </div>
      </div>
      <div className="min-w-0 text-center">
        <span className="jukebox-playing-label"><i aria-hidden="true" />{nowPlaying?.isPlaying ? 'Tocando agora' : 'Jukebox'}</span>
        <h2 className="text-xl sm:text-2xl font-bold truncate" title={track?.title}>{track?.title || 'Aguardando reprodução'}</h2>
        <p className="text-sm text-white/65 truncate" title={track?.artist}>{track?.artist || (suggestOnly ? 'Sugira uma música' : 'Escolha a próxima música')}</p>
      </div>
    </section>
  );
}

function SuggestionDialog({ initialTitle, initialArtist, allowContact, onClose, mutation }) {
  const [title, setTitle] = useState(initialTitle);
  const [artist, setArtist] = useState(initialArtist);
  const [field, setField] = useState('artist');
  const [whatsapp, setWhatsapp] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!artist.trim() || !title.trim() || mutation.isPending) return;
    setError('');
    mutation.mutate({ artist: artist.trim(), title: title.trim(), whatsapp: whatsapp.trim() || null }, {
      onError: err => setError(err.response?.data?.error || 'Não foi possível enviar a sugestão.')
    });
  };
  return (
    <div className="fixed inset-0 z-120 bg-black/75 backdrop-blur-md grid place-items-center p-3" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label="Enviar sugestão" onSubmit={submit} onClick={e => e.stopPropagation()} className="terminal-surface w-full max-w-lg max-h-[94dvh] overflow-y-auto terminal-scroll rounded-3xl p-4 flex flex-col gap-3">
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Enviar sugestão</h2>
          <button type="button" onClick={onClose} className="terminal-control rounded-full w-11 h-11 grid place-items-center" aria-label="Fechar sugestão"><X size={18} /></button>
        </header>
        {[[ 'title', 'Música', title ], ['artist', 'Artista', artist], ...(allowContact ? [['whatsapp', 'WhatsApp (opcional)', whatsapp]] : [])].map(([id, label, value]) => (
          <label key={id} className="flex flex-col gap-1 text-sm text-white/70">
            {label}
            <input value={value} readOnly onClick={() => setField(id)} onFocus={() => setField(id)} maxLength={180} inputMode="none" autoComplete="off" className="terminal-control h-12 rounded-xl px-3 w-full text-white" />
          </label>
        ))}
        <JukeboxSearchKeyboard value={field === 'whatsapp' ? whatsapp : field === 'artist' ? artist : title} onChange={field === 'whatsapp' ? value => setWhatsapp(value.replace(/[^0-9]/g, '')) : field === 'artist' ? setArtist : setTitle} maxLength={field === 'whatsapp' ? 20 : 180} />
        {error && <div role="alert" className="text-danger text-sm">{error}</div>}
        <button type="submit" className="terminal-primary rounded-xl font-semibold flex items-center justify-center gap-2" disabled={mutation.isPending || !title.trim() || !artist.trim()}>
          {mutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Send size={17} />} Enviar sugestão
        </button>
      </form>
    </div>
  );
}

export function JukeboxPlayer({ state, actions, mutations, quotaExhausted, suggestOnly = false }) {
  const { nowPlaying, queue, searchQuery, filteredTracks, visibleTracks, hasMoreTracks, isLoading, isSearchKeyboardOpen } = state;
  const [chosenId, setChosenId] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [blockNotice, setBlockNotice] = useState(null);
  const { dragProps } = useDragToScroll();
  const searchRef = useRef(null);
  const resultsRef = useRef(null);
  const setSearchKeyboardOpen = actions.setIsSearchKeyboardOpen;
  useEffect(() => {
    if (!isSearchKeyboardOpen) return;
    const terminal = searchRef.current?.closest('.terminal-root');
    const closeOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target) && !resultsRef.current?.contains(event.target)) setSearchKeyboardOpen(false);
    };
    terminal?.addEventListener('pointerdown', closeOutside);
    return () => terminal?.removeEventListener('pointerdown', closeOutside);
  }, [isSearchKeyboardOpen, setSearchKeyboardOpen]);
  const searching = Boolean(searchQuery.trim());
  const selected = filteredTracks.find(track => track.id === chosenId) || (filteredTracks.length === 1 ? filteredTracks[0] : null);
  const missing = searching && !isLoading && filteredTracks.length === 0;
  const searchAction = getJukeboxSearchAction({ query: searchQuery, isLoading, matches: filteredTracks, selected, suggestOnly, quotaExhausted });
  const suggests = searchAction.kind === 'suggestion';
  const updateSearch = (value) => {
    setChosenId(null);
    actions.setSearchQuery(value);
  };
  const handleSend = () => {
    actions.setIsSearchKeyboardOpen(false);
    if (!searchAction.enabled) return;
    if (suggests) setSuggestion({ title: selected?.title || searchQuery, artist: selected?.artist || '' });
    else {
      actions.setRequestError('');
      actions.setSelectedTrack(selected);
    }
  };
  return (
    <div className="relative flex-1 min-h-0 flex flex-col gap-2">
      <div className={`jukebox-player terminal-scroll overflow-y-auto flex-1 min-h-0 flex flex-col gap-3 sm:gap-4 ${isSearchKeyboardOpen ? 'jukebox-player-search' : 'jukebox-player-rest'}`}>
      <div className="jukebox-search-stage">
        <NowPlaying nowPlaying={nowPlaying} suggestOnly={suggestOnly} />
        {isSearchKeyboardOpen && searching && <div ref={resultsRef} className="jukebox-results-popover terminal-surface rounded-xl"><div {...dragProps} className="jukebox-results terminal-scroll overflow-y-auto" aria-label="Resultados da busca">
          {isLoading ? <div className="p-3 text-center text-white/60">Carregando catálogo...</div> : missing ? <p className="text-sm text-white/60 p-2">Música não encontrada no catálogo.</p> : visibleTracks.map(track => {
            const active = track.id === selected?.id;
            return <button key={track.id} type="button" aria-pressed={active} disabled={!suggestOnly && quotaExhausted} onClick={() => { if (!suggestOnly && track.blockReason) { setBlockNotice(track); return; } setChosenId(track.id); actions.setIsSearchKeyboardOpen(false); }} className={`jukebox-track-row ${active ? 'jukebox-track-selected' : ''}`}>
              <span className="jukebox-track-image"><TrackImage track={track} /></span>
              <span className="min-w-0 flex-1 text-left"><strong className="block truncate text-sm">{track.title}</strong><span className="block truncate text-xs text-white/60">{track.artist}</span></span>
              {!suggestOnly && track.blockReason ? <span className="text-[11px] text-amber-300 text-right shrink-0">{BLOCK_LABELS[track.blockReason] || 'Indisponível'}</span> : active ? <Check size={16} className="shrink-0 text-emerald-300" /> : <ChevronRight size={16} className="shrink-0 text-white/40" />}
            </button>;
          })}
          {hasMoreTracks && <button type="button" className="terminal-control rounded-lg w-full text-sm" onClick={actions.handleLoadMore}>Carregar mais</button>}
        </div></div>}
      </div>
      <section ref={searchRef} className="terminal-surface rounded-2xl p-3 sm:p-4 shrink-0 flex flex-col gap-2">
        <div className="terminal-control rounded-xl flex items-center gap-2 px-3 min-w-0">
          <Search size={19} className="text-white/50 shrink-0" />
          <input aria-label="Buscar música ou artista" placeholder="Buscar música ou artista" value={!isSearchKeyboardOpen && selected ? selected.title : searchQuery} readOnly onClick={() => actions.setIsSearchKeyboardOpen(true)} onFocus={() => actions.setIsSearchKeyboardOpen(true)} inputMode="none" maxLength={40} autoComplete="off" className="flex-1 min-w-0 h-12 bg-transparent outline-none text-white placeholder:text-white/50" />
          {searching && <button type="button" aria-label="Limpar busca" onClick={() => updateSearch('')} className="w-9 h-10 grid place-items-center"><X size={17} /></button>}
          <button type="button" title={suggests ? 'Enviar sugestão' : 'Enviar pedido'} aria-label={suggests ? 'Enviar sugestão' : 'Enviar pedido'} disabled={!searchAction.enabled || mutations.requestMutation.isPending || mutations.suggestionMutation.isPending} onClick={handleSend} className="terminal-primary min-h-0 w-10 h-10 shrink-0 rounded-lg grid place-items-center disabled:opacity-40">{suggests ? <Lightbulb size={19} /> : <Send size={19} />}</button>
        </div>
        {isSearchKeyboardOpen && <JukeboxSearchKeyboard value={searchQuery} onChange={updateSearch} />}
        {!suggestOnly && quotaExhausted && <p className="text-xs text-amber-300 flex items-center gap-2"><Clock size={14} /> Limite de pedidos atingido. Aguarde para pedir novamente.</p>}
      </section>
      {!isSearchKeyboardOpen && <section className="jukebox-upcoming-panel terminal-surface rounded-2xl p-3 sm:p-4 shrink-0 flex flex-col gap-1">
        <h2 className="font-semibold text-base mb-1">Próximas da fila</h2>
        <div className={`jukebox-upcoming ${queue.length > 3 ? 'jukebox-upcoming-peek' : ''}`}>
          <div className="jukebox-upcoming-list">
        {queue.length === 0 ? <p className="text-sm text-white/60 py-3">Nenhuma música na fila.</p> : queue.slice(0, 4).map(item => (
          <div className="jukebox-track-row" key={item.id}>
            <span className="text-white/45 text-xs w-4 tabular-nums text-center shrink-0">{item.position}</span>
            <span className="jukebox-track-image"><TrackImage track={item.track} /></span>
            <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{item.track?.title}</strong><span className="block truncate text-xs text-white/60">{item.track?.artist}</span></span>
          </div>
        ))}
          </div>
        </div>
      </section>}
      </div>
      {blockNotice && <div className="fixed inset-0 z-120 bg-black/65 backdrop-blur-md grid place-items-center p-4" onClick={() => setBlockNotice(null)}>
        <div role="alertdialog" aria-modal="true" aria-label="Pedido indisponível" onClick={event => event.stopPropagation()} className="terminal-surface w-full max-w-md rounded-3xl p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3"><span className="w-11 h-11 rounded-2xl bg-amber-400/15 text-amber-300 grid place-items-center"><Clock size={22} /></span><h2 className="text-xl font-bold">Pedido indisponível</h2></div>
            <button type="button" aria-label="Fechar aviso" onClick={() => setBlockNotice(null)} className="w-9 h-9 rounded-full bg-white/10 grid place-items-center"><X size={16} /></button>
          </div>
          <div className="terminal-card rounded-xl p-4"><strong className="block">{blockNotice.title}</strong><span className="text-sm opacity-70">{blockNotice.artist}</span></div>
          <p className="text-base text-amber-300 font-semibold">{blockNotice.blockReason === 'PLAYING_NOW' ? 'Esta música está tocando agora.' : blockNotice.blockReason === 'IN_QUEUE' ? 'Esta música já está na fila.' : blockNotice.blockReason === 'ARTIST_COOLDOWN' ? 'Este artista está em espera.' : 'Esta música tocou recentemente.'}</p>
          <p className="text-sm text-white/80">{blockNotice.blockUntilMs ? `Aguarde aproximadamente ${Math.max(1, Math.ceil((blockNotice.blockUntilMs - Date.now()) / 60000))} min para pedir novamente.` : blockNotice.blockReason === 'ARTIST_COOLDOWN' ? 'Aguarde a música desse artista tocar e o intervalo de segurança terminar.' : 'Aguarde a reprodução e o intervalo de segurança.'}</p>
        </div>
      </div>}
      {suggestion && <SuggestionDialog initialTitle={suggestion.title} initialArtist={suggestion.artist} allowContact={suggestOnly} mutation={mutations.suggestionMutation} onClose={() => setSuggestion(null)} />}
    </div>
  );
}
