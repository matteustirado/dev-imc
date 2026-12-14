import { useState, useMemo, useEffect } from 'react';
import {
  Mail,
  Phone,
  AtSign,
  Calendar,
  Search,
  X,
  Trash2,
  Loader2,
  Check,
  Inbox,
  MessageSquare,
  Reply
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { MarketingModalHeaderActions } from './MarketingSectionModal';

const CONTACT_STATUS_OPTIONS = [
  { value: 'RECEIVED', label: 'Recebido', badge: 'bg-accent-soft text-accent border-accent/30' },
  { value: 'READ', label: 'Lido', badge: 'bg-warning-soft text-warning border-warning/30' },
  { value: 'REPLIED', label: 'Respondido', badge: 'bg-success-soft text-success border-success/30' },
  { value: 'ARCHIVED', label: 'Arquivado', badge: 'bg-solid-panel text-ink-muted border-solid-border-strong' }
];

function formatDateTime(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function MarketingContactsTab({ contactsData, initialSelectedId = null }) {
  const { messages, counts, isLoading, updateContactMutation, deleteContactMutation } = contactsData;

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(initialSelectedId);
  const [notesDraft, setNotesDraft] = useState('');
  const [notesDirty, setNotesDirty] = useState(false);
  const [msgToDelete, setMsgToDelete] = useState(null);

  const filterBarDrag = useDragToScroll('x');
  const listDrag = useDragToScroll('y');
  const detailDrag = useDragToScroll('y');

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
      setNotesDirty(false);
    }
  }, [initialSelectedId]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = `${m.fullName} ${m.email} ${m.protocol} ${m.topic} ${m.message} ${m.username || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [messages, statusFilter, searchQuery]);

  const activeMessage = useMemo(() => {
    if (!filteredMessages.length) return null;
    if (selectedId) {
      const found = filteredMessages.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return filteredMessages[0];
  }, [filteredMessages, selectedId]);

  const currentNotes = notesDirty ? notesDraft : (activeMessage?.internalNotes || '');

  const handleSelectMessage = (msg) => {
    setSelectedId(msg.id);
    setNotesDraft(msg.internalNotes || '');
    setNotesDirty(false);
  };

  const handleStatusUpdate = (nextStatus) => {
    if (!activeMessage || updateContactMutation.isPending) return;
    updateContactMutation.mutate({
      id: activeMessage.id,
      status: nextStatus,
      internalNotes: currentNotes
    });
  };

  const handleSaveNotes = () => {
    if (!activeMessage || updateContactMutation.isPending) return;
    updateContactMutation.mutate(
      {
        id: activeMessage.id,
        status: activeMessage.status,
        internalNotes: currentNotes
      },
      {
        onSuccess: () => setNotesDirty(false)
      }
    );
  };

  const handleConfirmDelete = () => {
    if (!msgToDelete) return;
    const idToRemove = msgToDelete.id;
    deleteContactMutation.mutate(idToRemove, {
      onSuccess: () => {
        if (selectedId === idToRemove) {
          setSelectedId(null);
          setNotesDirty(false);
        }
        setMsgToDelete(null);
      }
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-5 relative">
      {activeMessage && (
        <MarketingModalHeaderActions>
          <a
            href={`mailto:${activeMessage.email}?subject=${encodeURIComponent(`Re: ${activeMessage.topic} [${activeMessage.protocol}]`)}`}
            className="btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! font-bold flex items-center gap-2 whitespace-nowrap"
          >
            <Reply size={15} />
            <span>Responder E-mail</span>
          </a>
        </MarketingModalHeaderActions>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-solid-panel border border-solid-border-strong rounded-3xl p-3 shrink-0 shadow-sm">
        <div
          {...filterBarDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5 cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`h-10 px-4 rounded-xl text-xs font-bold shrink-0 border cursor-pointer transition-all ${
              statusFilter === 'ALL'
                ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-md'
                : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)! hover:border-(--color-ink)!'
            }`}
          >
            Todas ({counts.ALL || 0})
          </button>
          {CONTACT_STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`h-10 px-4 rounded-xl text-xs font-bold shrink-0 border cursor-pointer transition-all ${
                statusFilter === opt.value
                  ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-md'
                  : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)! hover:border-(--color-ink)!'
              }`}
            >
              {opt.label} ({counts[opt.value] || 0})
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar nome, assunto ou protocolo..."
            className="pos-input w-full h-10! rounded-xl! pl-9! pr-8! text-xs font-semibold bg-(--color-solid-card)!"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <Loader2 size={24} className="animate-spin text-accent" />
          <span className="text-xs font-semibold opacity-60">Carregando mensagens...</span>
        </div>
      ) : filteredMessages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-solid-border-strong rounded-3xl p-8">
          <Inbox size={28} className="opacity-40" />
          <div>
            <p className="text-sm font-bold text-ink">Nenhuma mensagem encontrada</p>
            <p className="text-xs text-ink-muted mt-1">
              As mensagens enviadas pelo formulário Contato Geral do site aparecerão aqui.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_450px] gap-6 overflow-hidden">
          <div
            {...listDrag.dragProps}
            className="flex flex-col gap-3 overflow-y-auto no-scrollbar pr-1 pb-12 min-h-0 cursor-grab active:cursor-grabbing"
          >
            {filteredMessages.map((msg) => {
              const isSelected = activeMessage?.id === msg.id;
              const statusMeta = CONTACT_STATUS_OPTIONS.find((s) => s.value === msg.status) || CONTACT_STATUS_OPTIONS[0];
              return (
                <div
                  key={msg.id}
                  onClick={() => handleSelectMessage(msg)}
                  className={`list-card p-4 px-5 flex items-start justify-between gap-4 cursor-pointer transition-all border ${
                    isSelected
                      ? 'border-(--color-ink)! bg-(--color-solid-panel)! shadow-md ring-1 ring-(--color-ink)/20'
                      : 'border-solid-border hover:border-solid-border-strong'
                  }`}
                >
                  <div className="flex flex-col min-w-0 flex-1 gap-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <strong className="text-sm font-bold text-ink truncate">{msg.fullName}</strong>
                      <span className="text-[10.5px] font-mono font-bold opacity-55 shrink-0">{msg.protocol}</span>
                    </div>
                    <span className="text-xs font-bold text-accent truncate">{msg.topic}</span>
                    <p className="text-xs text-ink-muted line-clamp-2 leading-relaxed">{msg.message}</p>
                    <span className="text-[11px] font-semibold text-ink-muted tabular-nums mt-0.5">
                      {msg.email} · {formatDateTime(msg.createdAt)}
                    </span>
                  </div>

                  <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border shrink-0 ${statusMeta.badge}`}>
                    {statusMeta.label}
                  </span>
                </div>
              );
            })}
          </div>

          {activeMessage && (
            <div
              {...detailDrag.dragProps}
              className="surface-solid rounded-3xl border border-solid-border-strong p-6 flex flex-col gap-5 min-h-0 overflow-y-auto no-scrollbar pb-10 shadow-lg cursor-grab active:cursor-grabbing"
            >
              <div className="flex items-start justify-between gap-3 border-b border-solid-border pb-4">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-mono font-bold uppercase text-accent">
                    {activeMessage.protocol} · Idioma {String(activeMessage.locale || 'pt').toUpperCase()}
                  </span>
                  <h3 className="text-lg font-black text-ink leading-tight mt-1 wrap-break-word">
                    {activeMessage.fullName}
                  </h3>
                  <span className="text-xs font-bold text-ink-muted block mt-1">{activeMessage.topic}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setMsgToDelete(activeMessage)}
                  className="w-9 h-9 rounded-xl bg-solid-panel border border-solid-border hover:bg-danger hover:text-white text-ink-muted flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  title="Excluir mensagem"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="flex flex-col gap-2.5 text-xs font-semibold">
                <div className="flex items-center gap-2.5 text-ink">
                  <Mail size={14} className="text-accent shrink-0" />
                  <a
                    href={`mailto:${activeMessage.email}?subject=${encodeURIComponent(`Re: ${activeMessage.topic} [${activeMessage.protocol}]`)}`}
                    className="truncate hover:underline"
                  >
                    {activeMessage.email}
                  </a>
                </div>
                {activeMessage.fullPhone && (
                  <div className="flex items-center gap-2.5 text-ink">
                    <Phone size={14} className="text-success shrink-0" />
                    <span className="tabular-nums">{activeMessage.fullPhone}</span>
                  </div>
                )}
                {activeMessage.username && (
                  <div className="flex items-center gap-2.5 text-ink-muted">
                    <AtSign size={14} className="text-accent shrink-0" />
                    <span>Cliente do portal: @{activeMessage.username}</span>
                  </div>
                )}
                <div className="flex items-center gap-2.5 text-ink-muted">
                  <Calendar size={14} className="shrink-0" />
                  <span className="tabular-nums">{formatDateTime(activeMessage.createdAt)}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                  <MessageSquare size={12} /> Mensagem Recebida
                </span>
                <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border text-xs leading-relaxed text-ink whitespace-pre-wrap max-h-52 overflow-y-auto no-scrollbar">
                  {activeMessage.message}
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Status de Atendimento
                </span>
                <div className="flex flex-wrap gap-2">
                  {CONTACT_STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={updateContactMutation.isPending}
                      onClick={() => handleStatusUpdate(opt.value)}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all disabled:opacity-50 ${
                        activeMessage.status === opt.value
                          ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                          : 'bg-(--color-solid-panel)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 mt-auto pt-4 border-t border-solid-border">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Notas Internas
                  </label>
                  {activeMessage.handledBy && (
                    <span className="text-[10.5px] font-semibold text-ink-muted truncate max-w-48">
                      Por {activeMessage.handledBy.name}
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={currentNotes}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesDirty(true);
                  }}
                  placeholder="Registre o retorno dado ou encaminhamento interno..."
                  className="pos-input py-3! px-4! rounded-2xl! text-xs font-medium leading-relaxed resize-none"
                />
                <button
                  type="button"
                  disabled={!notesDirty || updateContactMutation.isPending}
                  onClick={handleSaveNotes}
                  className="btn-primary h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 shadow-sm"
                >
                  {updateContactMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Salvar Notas
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {msgToDelete && (
        <div
          className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setMsgToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80"
          >
            <div className="text-center flex flex-col gap-1.5">
              <h3 className="text-base font-bold text-ink">Excluir Mensagem?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                O contato <strong>{msgToDelete.protocol}</strong> de {msgToDelete.fullName} será removido.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMsgToDelete(null)}
                className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteContactMutation.isPending}
                onClick={handleConfirmDelete}
                className="flex-1 h-10 rounded-xl bg-danger text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}