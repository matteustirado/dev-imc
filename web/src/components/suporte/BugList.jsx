import { Loader2, MessageSquare, Archive, Bug, Wrench, Key, Laptop, HelpCircle } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { TICKET_SUBJECTS } from './useSupport';

export function BugList({
  tickets = [],
  isLoading,
  onOpenChat,
  onDismiss,
  isUpdatingStatus = false,
  showAuthor = false
}) {
  const scroll = useDragToScroll();
  const getSubjectIcon = (subject) => {
    if (subject === 'erro') return <Bug size={16} />;
    if (subject === 'ferramenta') return <Wrench size={16} />;
    if (subject === 'acesso') return <Key size={16} />;
    if (subject === 'presencial') return <Laptop size={16} />;
    return <HelpCircle size={16} />;
  };

  const getStatusColor = (status) => {
    if (status === 'resolved') return 'bg-success-soft text-success border-success/30';
    if (status === 'dismissed') return 'bg-solid-panel text-ink-muted border-solid-border';
    return 'bg-warning-soft text-warning border-warning/30';
  };

  const formatDate = (isoString) => {
    const d = new Date(isoString);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')} às ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="bug-table-head grid grid-cols-[2.5fr_1.3fr_1fr_1.2fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>Assunto do Chamado</span>
        <span>Categoria</span>
        <span>Data</span>
        <span className="text-right pr-2">Status / Ação</span>
      </div>

      <div {...scroll.dragProps} className="bug-list-scroll flex-1 overflow-y-auto no-scrollbar pb-3">
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum chamado encontrado.
            </div>
          ) : tickets.map((ticket) => {
            const isDismissed = ticket.status === 'dismissed';
            const subjectLabel = TICKET_SUBJECTS.find((s) => s.value === ticket.subject)?.label || ticket.subject;
            const msgCount = ticket.messages?.length || 0;

            return (
              <div
                key={ticket.id}
                className={`bug-list-row list-card grid grid-cols-[2.5fr_1.3fr_1fr_1.2fr] gap-4 items-center px-5 py-3 group ${isDismissed ? 'opacity-50 grayscale-50' : ''}`}
              >
                <div className="bug-list-main flex items-center gap-3 min-w-0">
                  <div className={`bug-list-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm border ${getStatusColor(ticket.status)}`}>
                    {getSubjectIcon(ticket.subject)}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <strong className="block text-sm font-bold text-ink truncate">{ticket.title}</strong>
                    <span className="text-[11px] font-medium text-ink-muted mt-0.5 truncate">
                      {showAuthor ? `${ticket.authorName}${ticket.unitName ? ` · ${ticket.unitName}` : ''} — ` : ''}
                      {ticket.description}
                    </span>
                  </div>
                </div>

                <div className="bug-list-category flex flex-col gap-0.5 min-w-0 pointer-events-none">
                  <span className="text-[10.5px] font-bold text-ink truncate bg-solid-panel border border-solid-border w-fit px-2 py-0.5 rounded-md uppercase max-w-full">
                    {subjectLabel.split(' ')[0]}
                  </span>
                </div>

                <div className="bug-list-date flex flex-col min-w-0 pointer-events-none">
                  <span className="text-[12px] font-medium text-ink tabular-nums">{formatDate(ticket.date)}</span>
                  <span className="text-[10px] font-bold text-ink-muted">
                    {msgCount} {msgCount === 1 ? 'resposta' : 'respostas'}
                  </span>
                </div>

                <div className="bug-list-actions flex items-center justify-end gap-2 opacity-85 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    aria-label="Acompanhar chamado" title="Acompanhar chamado"
                    onClick={() => onOpenChat(ticket)}
                    className={`h-8 px-3.5 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border shadow-sm ${
                      ticket.status === 'pending'
                        ? 'bg-accent-soft text-accent border-accent/30 hover:bg-accent hover:text-white'
                        : 'bg-solid-panel border-solid-border text-ink-muted hover:text-ink'
                    }`}
                  >
                    <MessageSquare size={14} />
                    <span className="bug-action-label text-[11px] font-bold tracking-wide">Acompanhar</span>
                  </button>

                  {onDismiss && !isDismissed && ticket.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => onDismiss(ticket.id)}
                      className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-solid-border text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm disabled:opacity-40"
                      title="Dispensar / Arquivar"
                    >
                      <Archive size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}