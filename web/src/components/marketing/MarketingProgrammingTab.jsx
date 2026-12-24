import { useEffect, useState, useRef } from 'react';
import { CalendarDays, Music2, Headphones, PartyPopper, Plus, Save, Trash2, Check, Loader2 } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { MarketingModalHeaderActions } from './MarketingSectionModal';
import { LocalizedInput } from './LocalizedInput';
import { SiteImageField } from './SiteImageField';

const DAYS = [[1,'Seg'],[2,'Ter'],[3,'Qua'],[4,'Qui'],[5,'Sex'],[6,'Sáb'],[0,'Dom']];
const TYPES = [['music','Musical', Music2],['dj','DJ', Headphones],['party','Festa', PartyPopper]];
const emptyText = () => ({pt:'',en:'',es:''});
const buttonClass = active => 'min-h-9 px-2 rounded-xl border text-xs font-bold flex justify-center items-center gap-1 cursor-pointer ' +
  (active ? 'bg-accent/15 text-accent border-accent/40' : 'bg-solid-card text-ink-muted border-solid-border');

export function MarketingProgrammingTab({config, saveConfigMutation}) {
  const [entries, setEntries] = useState(() => config?.programming ?? []);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const dirtyRef = useRef(false);
  const drag = useDragToScroll('y');
  useEffect(() => {
    if (!dirtyRef.current && Array.isArray(config?.programming)) setEntries(config.programming);
  }, [config]);
  const change = fn => {
    dirtyRef.current = true; setDirty(true); setNotice(''); setError('');
    setEntries(fn);
  };
  const update = (id, patch) => change(rows => rows.map(row => row.id === id ? {...row,...patch} : row));
  const add = () => change(rows => [...rows, {
    id: crypto.randomUUID(), type:'music', days:[1], title:emptyText(), description:emptyText(),
    start:'', end:'', imageUrl:'', published:false
  }]);
  const save = () => {
    setError(''); setNotice('');
    if (entries.some(e => e.published && !e.imageUrl.trim())) { setError("Adicione uma foto a cada programação publicada."); return; }
    if (entries.some(e => !e.title.pt.trim() || !e.days.length || Boolean(e.start)!==Boolean(e.end) || (e.start && e.start===e.end))) {
      setError('Preencha o título, os dias e os horários válidos de cada programação.'); return;
    }
    saveConfigMutation.mutate({ programming: entries }, {
      onSuccess: () => { dirtyRef.current=false; setDirty(false); setNotice('Programação atualizada no site.'); },
      onError: err => setError(err.response?.data?.error || 'Não foi possível salvar a programação.')
    });
  };
  return <div className="marketing-tab flex flex-col flex-1 min-h-0 gap-4">
    <MarketingModalHeaderActions>
      <button type="button" onClick={save} disabled={!dirty || saveConfigMutation.isPending} className="marketing-floating-save btn-primary h-10! px-4! rounded-xl! text-[13px]! font-bold flex items-center gap-2 disabled:opacity-50">
        {saveConfigMutation.isPending ? <Loader2 size={15} className="animate-spin"/> : <Save size={15}/>}<span>Publicar alterações</span>
      </button>
    </MarketingModalHeaderActions>
    {error && <div role="alert" className="p-3 rounded-xl bg-danger-soft text-danger text-xs font-bold">{error}</div>}
    {notice && <div role="status" className="p-3 rounded-xl bg-success-soft text-success text-xs font-bold flex gap-2"><Check size={14}/>{notice}</div>}
    <div {...drag.dragProps} className="flex-1 overflow-y-auto no-scrollbar min-h-0 pb-12 pr-1 cursor-grab active:cursor-grabbing">
      <section className="marketing-content-card surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
        <div className="border-b border-solid-border pb-4 flex gap-3 items-center">
          <CalendarDays size={20} className="text-accent shrink-0"/>
          <div><h3 className="text-sm font-bold text-ink">Programação semanal</h3><p className="text-xs text-ink-muted mt-1">Música, DJs e festas recorrentes no Espaço 2.</p></div>
        </div>
        <div className="marketing-sticky-action"><button type="button" onClick={add} disabled={entries.length>=100 || saveConfigMutation.isPending} className="btn-secondary h-9! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"><Plus size={14}/> Adicionar programação</button></div>
        {!entries.length && <div className="py-10 text-center border border-dashed border-solid-border-strong rounded-2xl text-xs text-ink-muted">Nenhuma programação cadastrada.</div>}
        {entries.map((row, i) => <article key={row.id} className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black uppercase text-accent">{row.title?.pt || 'Programação '+(i+1)}</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={saveConfigMutation.isPending} aria-pressed={row.published} className={buttonClass(row.published)} onClick={()=>update(row.id,{published:!row.published})}>{row.published?'Publicada':'Rascunho'}</button>
              <button type="button" disabled={saveConfigMutation.isPending} aria-label="Remover programação" className="text-danger p-2 cursor-pointer" onClick={()=>change(rows=>rows.filter(e=>e.id!==row.id))}><Trash2 size={15}/></button>
            </div>
          </div>
          <fieldset disabled={saveConfigMutation.isPending} className="contents">
            <div className="grid grid-cols-3 gap-1.5">{TYPES.map(([type,label,Icon])=><button type="button" key={type} aria-pressed={row.type===type} className={buttonClass(row.type===type)} onClick={()=>update(row.id,{type})}><Icon size={15}/>{label}</button>)}</div>
            <LocalizedInput label="Nome da programação" required value={row.title} onChange={title=>update(row.id,{title})}/>
            <div className="flex flex-col gap-2"><span className="text-xs font-bold text-ink">Dias da semana</span><div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">{DAYS.map(([day,label])=><button type="button" key={day} aria-pressed={row.days.includes(day)} className={buttonClass(row.days.includes(day))} onClick={()=>update(row.id,{days:row.days.includes(day)?row.days.filter(d=>d!==day):[...row.days,day]})}>{label}</button>)}</div></div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-ink flex flex-col gap-2">Início<input type="time" className="pos-input min-w-0 text-center" value={row.start} onChange={e=>update(row.id,{start:e.target.value})}/></label>
              <label className="text-xs font-bold text-ink flex flex-col gap-2">Fim<input type="time" className="pos-input min-w-0 text-center" value={row.end} onChange={e=>update(row.id,{end:e.target.value})}/></label>
            </div>
            <LocalizedInput label="Descrição" multiline value={row.description} onChange={description=>update(row.id,{description})}/>
            <SiteImageField label="Foto da programação" value={row.imageUrl} onChange={imageUrl=>update(row.id,{imageUrl})}/>
          </fieldset>
        </article>)}
      </section>
    </div>
  </div>;
}