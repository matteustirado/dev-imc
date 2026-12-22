import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, CheckCircle2, Archive, RotateCcw, Image as ImageIcon, X } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { TICKET_SUBJECTS } from './useSupport';

function formatDateTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function BugChat({
  ticket,
  isDevView = false,
  onReply,
  isSending = false,
  onChangeStatus,
  isUpdatingStatus = false
}) {
  const [replyText, setReplyText] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const scroll = useDragToScroll();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ticket?.messages?.length]);

  if (!ticket) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm font-semibold opacity-50">
        Selecione um chamado para visualizar os detalhes.
      </div>
    );
  }

  const subjectLabel = TICKET_SUBJECTS.find((s) => s.value === ticket.subject)?.label || ticket.subject;
  const isResolved = ticket.status === 'resolved';
  const isDismissed = ticket.status === 'dismissed';
  const canReply = isDevView || (!isResolved && !isDismissed);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!replyText.trim() || isSending) return;
    onReply(replyText.trim());
    setReplyText('');
  };

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full relative">
      <div className="bug-chat-card surface-solid rounded-3xl flex flex-col h-full overflow-hidden shadow-sm border border-solid-border">

        <div className="bug-chat-head p-5 md:p-6 border-b border-solid-border bg-solid-panel shrink-0 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-solid-card border border-solid-border text-ink-muted">
                  {subjectLabel}
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${
                  isResolved
                    ? 'bg-success-soft text-success border-success/30'
                    : isDismissed
                      ? 'bg-solid-card text-ink-muted border-solid-border'
                      : 'bg-warning-soft text-warning border-warning/30'
                }`}>
                  {isResolved ? 'Resolvido' : isDismissed ? 'Arquivado' : 'Pendente'}
                </span>
                {ticket.unitName && isDevView && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-accent-soft text-accent border border-accent/25">
                    {ticket.unitName}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-ink mt-2 wrap-break-word">{ticket.title}</h3>
              <p className="text-[13px] text-ink-muted mt-1 leading-relaxed wrap-break-word">{ticket.description}</p>
              <span className="text-[11px] font-semibold text-ink-muted/70 mt-2">
                Aberto por <strong className="text-ink">{ticket.authorName}</strong> em {formatDateTime(ticket.date)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {ticket.imageBase64 && (
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-solid-card hover:bg-solid-border border border-solid-border-strong text-xs font-bold text-ink flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ImageIcon size={14} /> Ver Print
                </button>
              )}

              {isDevView && onChangeStatus && (
                <>
                  {!isResolved && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => onChangeStatus('RESOLVED')}
                      className="h-9 px-3.5 rounded-xl bg-success hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-40"
                    >
                      <CheckCircle2 size={14} /> Resolver
                    </button>
                  )}
                  {!isDismissed && !isResolved && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => onChangeStatus('DISMISSED')}
                      className="h-9 px-3 rounded-xl bg-solid-card hover:bg-solid-border border border-solid-border-strong text-ink-muted hover:text-ink text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
                    >
                      <Archive size={14} /> Arquivar
                    </button>
                  )}
                  {(isResolved || isDismissed) && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => onChangeStatus('PENDING')}
                      className="h-9 px-3.5 rounded-xl bg-warning-soft hover:bg-warning text-warning hover:text-white border border-warning/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
                    >
                      <RotateCcw size={14} /> Reabrir
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div {...scroll.dragProps} className="bug-chat-scroll flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-4">
          {ticket.messages?.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs font-semibold text-ink-muted opacity-60">
              Nenhuma resposta registrada ainda. Envie uma mensagem abaixo.
            </div>
          ) : (
            ticket.messages.map((msg) => {
              const isOwnSide = isDevView ? msg.sender === 'dev' : msg.sender !== 'dev';
              return (
                <div key={msg.id} className={`flex flex-col max-w-[78%] ${isOwnSide ? 'self-end items-end' : 'self-start items-start'}`}>
                  <div className={`px-4 py-3 rounded-2xl text-[13.5px] font-medium leading-relaxed wrap-break-word ${
                    msg.sender === 'dev'
                      ? 'bg-accent-soft border border-accent/25 text-ink'
                      : 'bg-solid-panel border border-solid-border text-ink'
                  }`}>
                    {msg.text}
                  </div>
                  <span className="text-[10px] font-bold text-ink-muted mt-1 px-1 uppercase tracking-wider">
                    {msg.sender === 'dev' ? `${msg.authorName} · DEV` : msg.authorName} · {formatDateTime(msg.date)}
                  </span>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {canReply ? (
          <form onSubmit={handleSubmit} className="bug-chat-form p-4 border-t border-solid-border bg-solid/80 backdrop-blur-sm shrink-0 flex gap-3">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={isDevView ? 'Responder ao operador como DEV...' : 'Escreva uma resposta ou detalhe adicional...'}
              className="pos-input flex-1 h-12"
            />
            <button
              type="submit" aria-label="Enviar resposta"
              disabled={!replyText.trim() || isSending}
              className="btn-primary px-6 h-12! disabled:opacity-50 cursor-pointer flex items-center gap-2"
            >
              {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              <span className="bug-action-label">Enviar</span>
            </button>
          </form>
        ) : (
          <div className="p-4 border-t border-solid-border bg-solid-panel text-center text-xs font-semibold text-ink-muted">
            Este chamado está encerrado e não aceita novas mensagens.
          </div>
        )}
      </div>

      {previewOpen && ticket.imageBase64 && (
        <div
          data-bug-image-preview
          onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setPreviewOpen(false); } }}
          className="fixed inset-0 z-80 bg-black/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
          onClick={() => setPreviewOpen(false)}
        >
          <div className="relative max-w-4xl max-h-[85vh] flex flex-col items-end gap-3" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>
            <img
              src={ticket.imageBase64}
              alt="Captura anexada"
              className="max-w-full max-h-[78vh] rounded-2xl border border-white/20 shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}