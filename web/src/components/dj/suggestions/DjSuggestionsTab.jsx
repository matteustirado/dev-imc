import { useScrollGrab } from '../../../hooks/useScrollGrab';
import { useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Trash2,
  Phone,
  Copy,
  Check,
  Loader2,
  Search
} from 'lucide-react';
import { useDjSuggestions } from './useDjSuggestions';

const STATUS_META = {
  NEW: { label: 'Nova', cls: 'bg-amber-500/15 border-amber-500/35 text-warning' },
  ADDED: { label: 'Adicionada', cls: 'bg-emerald-500/15 border-emerald-500/35 text-success' },
  DISMISSED: { label: 'Descartada', cls: 'bg-white/10 border-white/15 text-ink-muted' }
};

function formatDate(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function DjSuggestionsTab() {
  const suggestionsDrag = useScrollGrab();
  const { suggestions, counts, isLoading, updateStatusMutation, deleteMutation } =
    useDjSuggestions(true);

  const [statusFilter, setStatusFilter] = useState('NEW');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suggestions.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.artist.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        String(item.whatsapp || '').toLowerCase().includes(q)
      );
    });
  }, [suggestions, statusFilter, search]);

  const handleCopy = (item) => {
    navigator.clipboard?.writeText(`${item.artist} - ${item.title}`).catch(() => {});
    setCopiedId(item.id);
    setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4">
      <div className="dj-suggestions-toolbar surface-solid border border-solid-border rounded-3xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shrink-0">
        <select aria-label="Filtrar sugestões" className="dj-suggestions-select pos-input glass-select" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="NEW">Novas</option><option value="ADDED">Adicionadas</option><option value="DISMISSED">Descartadas</option><option value="ALL">Todas</option></select>
        <div className="dj-suggestions-filters flex flex-wrap items-center gap-1.5">
          {[
            { id: 'NEW', label: 'Novas' },
            { id: 'ADDED', label: 'Adicionadas' },
            { id: 'DISMISSED', label: 'Descartadas' },
            { id: 'ALL', label: 'Todas' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)} aria-pressed={statusFilter===tab.id}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-accent text-white border-accent'
                  : 'bg-white/5 border-white/10 opacity-75 hover:opacity-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="dj-search md:w-72"><Search size={15}/><input type="search" aria-label="Buscar sugestões" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar sugestões..." /></label>
      </div>

      <div {...suggestionsDrag} className="dj-section-list flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center py-12">
            <Loader2 size={24} className="animate-spin text-accent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 py-12 opacity-65 text-center">
            <Sparkles size={26} />
            <strong className="text-sm font-bold">Nenhuma sugestão nesta aba</strong>
            <span className="text-xs max-w-sm">
              As músicas sugeridas pelos clientes no Modo Descanso da Jukebox aparecem aqui em tempo real.
            </span>
          </div>
        ) : (
          filtered.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.NEW;
            return (
              <div
                key={item.id}
                className="dj-suggestion-row list-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-solid-panel hover:bg-solid-border border border-solid-border transition-colors shrink-0"
              >
                <div className="dj-suggestion-title min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-sm font-bold truncate">
                      {item.title} - {item.artist}
                    </strong>
                    {item.status!=="NEW"&&<span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${meta.cls}`}>{meta.label}</span>}
                  </div>
                  <div className="dj-suggestion-date flex flex-wrap items-center gap-3 text-[11px] opacity-65 mt-1">
                    <span>{formatDate(item.createdAt)}</span>
                    {item.whatsapp && (
                      <span className="inline-flex items-center gap-1 text-success font-semibold">
                        <Phone size={11} /> {item.whatsapp}
                      </span>
                    )}
                  </div>
                </div>

                <div className="dj-suggestion-actions flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="h-8 px-2.5 rounded-xl bg-solid-panel hover:bg-solid-border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Copiar Artista - Música"
                  >
                    {copiedId === item.id ? <Check size={12} className="text-success" /> : <Copy size={12} />}
                    <span>{copiedId === item.id ? 'Copiado' : 'Copiar'}</span>
                  </button>

                  {item.status !== 'ADDED' && (
                    <button
                      type="button"
                      disabled={updateStatusMutation.isPending}
                      onClick={() => updateStatusMutation.mutate({ id: item.id, status: 'ADDED' })}
                      className="h-8 px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-success hover:bg-emerald-500 hover:text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Marcar como adicionada ao acervo"
                    >
                      <CheckCircle2 size={12} />
                      <span>Adicionada</span>
                    </button>
                  )}

                  {item.status !== 'DISMISSED' && (
                    <button
                      type="button"
                      disabled={updateStatusMutation.isPending}
                      onClick={() => updateStatusMutation.mutate({ id: item.id, status: 'DISMISSED' })}
                      className="h-8 px-2.5 rounded-xl bg-solid-panel hover:bg-solid-border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      title="Descartar sugestão"
                    >
                      <XCircle size={12} />
                      <span>Descartar</span>
                    </button>
                  )}

                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
