import { useState, useMemo } from 'react';
import { Loader2, Trash2, IdCard, Glasses, CheckCircle2, Camera, Search, Edit2 } from 'lucide-react';

export function LostFoundList({
  items = [],
  isLoading,
  error,
  canDelete,
  onEdit,
  onReturn,
  isReturnPending,
  onDelete,
  isDeletePending
}) {
  const [itemToDelete, setItemToDelete] = useState(null);
  const [itemToReturn, setItemToReturn] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
  };

  const formatReturnedDateTime = (isoStr) => {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'STORED' && item.status !== 'stored') return false;
      if (statusFilter === 'RETURNED' && item.status !== 'returned') return false;
      if (!q) return true;

      const haystack = [
        item.docName,
        item.docType,
        item.docNumber,
        item.objName,
        item.objColor,
        item.foundBy
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [items, statusFilter, searchQuery]);

  const storedCount = items.filter((i) => i.status === 'stored').length;
  const returnedCount = items.filter((i) => i.status === 'returned').length;

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="bg-solid-panel rounded-3xl p-3 flex flex-wrap items-center justify-between gap-4 mb-5 shrink-0 shadow-sm border border-solid-border-strong">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'ALL', label: `Todos (${items.length})` },
            { id: 'STORED', label: `Guardados (${storedCount})` },
            { id: 'RETURNED', label: `Devolvidos (${returnedCount})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-4 h-10 rounded-xl text-[13px] font-semibold transition-all border cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                  : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-64 shrink-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-40 text-ink" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar nome, objeto ou doc..."
            className="pos-input w-full h-10! rounded-xl! pl-9! pr-4! text-[13px] bg-(--color-solid-card)!"
          />
        </div>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {error}
        </div>
      )}

      <div className="grid grid-cols-[2fr_1.4fr_1.3fr_1.3fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>Descrição / Nome</span>
        <span>Tipo do Item</span>
        <span>Data Encontrado</span>
        <span className="text-right pr-2">Ações</span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        <div className="flex flex-col gap-3">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
              <span className="text-xs font-semibold opacity-60">Carregando itens...</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum item encontrado nesta visualização.
            </div>
          ) : filteredItems.map((item) => {
            const isReturned = item.status === 'returned';
            const isDoc = item.type === 'document';
            const isExpanded = expandedId === item.id;

            return (
              <div
                key={item.id}
                className={`flex flex-col transition-all duration-300 ${isExpanded ? 'list-card-expanded bg-solid-card shadow-2xl z-10' : 'list-card hover:bg-solid-panel group'} ${isReturned ? 'opacity-60 grayscale-50' : ''}`}
              >
                <div
                  onClick={() => toggleExpand(item.id)}
                  className="grid grid-cols-[2fr_1.4fr_1.3fr_1.3fr] gap-4 items-center px-5 py-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm transition-colors ${isExpanded && !isReturned ? 'bg-accent text-white border-accent' : isReturned ? 'bg-solid-panel text-ink-muted' : 'bg-solid-panel border border-solid-border-strong text-ink group-hover:bg-accent group-hover:text-white group-hover:border-accent'}`}>
                      {item.imageBase64 ? (
                        <img src={item.imageBase64} alt="Foto" className="w-full h-full object-cover rounded-xl" />
                      ) : (
                        isDoc ? <IdCard size={20} /> : <Glasses size={20} />
                      )}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <strong className={`block text-sm font-bold truncate transition-colors ${isExpanded && !isReturned ? 'text-accent' : 'text-ink group-hover:text-accent'}`}>
                        {isDoc ? item.docName : item.objName}
                      </strong>
                      <span className={`text-[11px] font-bold mt-0.5 truncate ${isExpanded ? 'text-ink' : 'text-ink-muted'}`}>
                        {isDoc ? `Doc: ${item.docNumber || 'S/ Número'}` : `Cor: ${item.objColor}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-0.5 min-w-0 pointer-events-none">
                    <span className="text-[12px] font-bold text-ink truncate bg-solid-panel border border-solid-border w-fit px-2 py-0.5 rounded-md">
                      {isDoc ? item.docType : 'Objeto Perdido'}
                    </span>
                  </div>

                  <div className="flex flex-col min-w-0 pointer-events-none">
                    <span className="text-[13px] font-medium text-ink tabular-nums">{formatDate(item.dateFound)}</span>
                    {isReturned && <span className="text-[10px] font-bold text-success uppercase">Devolvido</span>}
                  </div>

                  <div className="flex items-center justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                    {!isReturned && (
                      <>
                        <button
                          type="button"
                          disabled={isReturnPending}
                          onClick={(e) => { e.stopPropagation(); setItemToReturn(item); }}
                          className="h-8 px-3 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border border-success/30 shadow-sm bg-success-soft text-success hover:bg-success hover:text-white disabled:opacity-40"
                          title="Devolver ao dono"
                        >
                          <CheckCircle2 size={14} /> <span className="text-[11px] font-bold uppercase tracking-wider">Devolver</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onEdit(item); }}
                          className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm"
                          title="Editar registro"
                        >
                          <Edit2 size={14} />
                        </button>
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={isDeletePending}
                        onClick={(e) => { e.stopPropagation(); setItemToDelete(item); }}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm disabled:opacity-40"
                        title="Excluir registro"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="flex flex-col md:flex-row gap-6 border-t border-solid-border animate-in fade-in slide-in-from-top-4 duration-300 p-5 bg-solid/30 rounded-b-2xl cursor-default">

                    <div className="w-full md:w-48 h-48 rounded-2xl bg-solid-panel border border-solid-border-strong flex flex-col items-center justify-center overflow-hidden shrink-0 shadow-inner">
                      {item.imageBase64 ? (
                        <img src={item.imageBase64} alt="Foto Ampliada" className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-ink-muted/50">
                          <Camera size={32} />
                          <span className="text-[10px] font-bold uppercase tracking-widest">Sem Imagem</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-4 flex-1 justify-center">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <h4 className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Quem encontrou/entregou</h4>
                          <p className="text-[14px] font-semibold text-ink mt-0.5">{item.foundBy || 'Não informado / Anônimo'}</p>
                        </div>
                        {item.registeredByName && (
                          <div>
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Registrado por</h4>
                            <p className="text-[14px] font-semibold text-ink mt-0.5">{item.registeredByName}</p>
                          </div>
                        )}
                      </div>

                      {isReturned && (
                        <div>
                          <h4 className="text-[10px] font-bold uppercase tracking-wider text-success">Status de Resgate</h4>
                          <p className="text-[14px] font-semibold text-ink mt-0.5">
                            Devolvido ao proprietário{item.returnedAt ? ` em ${formatReturnedDateTime(item.returnedAt)}` : ''}.
                          </p>
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {itemToReturn && (
        <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setItemToReturn(null)}>
          <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-success-soft text-success flex items-center justify-center mx-auto mb-1">
                <CheckCircle2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Confirmar Devolução?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Você está prestes a marcar <strong>{itemToReturn.type === 'document' ? itemToReturn.docName : itemToReturn.objName}</strong> como devolvido ao dono.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button type="button" onClick={() => setItemToReturn(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
              <button type="button" onClick={() => { onReturn(itemToReturn.id); setItemToReturn(null); }} className="flex-1 h-11 rounded-xl bg-success hover:bg-success/90 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md">Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {itemToDelete && (
        <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setItemToDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1">
                <Trash2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Descartar Item?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Remover apaga este item do sistema. Geralmente usado quando o item é doado ou descartado após o prazo.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button type="button" onClick={() => setItemToDelete(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
              <button type="button" onClick={() => { onDelete(itemToDelete.id); setItemToDelete(null); }} className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}