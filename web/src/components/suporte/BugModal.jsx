import { useEffect, useId, useRef } from 'react';
import { X, ArrowLeft, Plus } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSupport, INITIAL_TICKET_FORM } from './useSupport';
import { BugList } from './BugList';
import { BugForm } from './BugForm';
import { BugChat } from './BugChat';

export function BugModal({ originRect, onClose, initialTab }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, {
    verticalInset: 0,
    fluid: true
  });
  const { state, actions, mutations } = useSupport({ scope: 'unit' });
  const actionsRef = useRef(actions);
  const dismissRef = useRef(null);
  const titleId = useId();
  actionsRef.current = actions;

  const { tickets, isLoading, viewMode, formData, selectedTicket, error } = state;
  const isForm = viewMode === 'form';
  const isChat = viewMode === 'chat';
  const isList = !isForm && !isChat;

  useEffect(() => {
    if (initialTab === 'new_bug') {
      actionsRef.current.setFormData({ ...INITIAL_TICKET_FORM, subject: 'erro' });
      actionsRef.current.setViewMode('form');
    }
  }, [initialTab]);

  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    dismissRef.current?.focus({ preventScroll: true });
  }, [viewMode]);

  const backToList = () => {
    actions.setError('');
    actions.setViewMode('list');
  };

  const handleKey = (event) => {
    if (event.key === 'Escape' && !isList) {
      if (event.target instanceof Element && event.target.closest('[data-bug-select-open], [data-bug-image-preview]')) return;
      event.preventDefault();
      event.stopPropagation();
      backToList();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...(modalRef.current?.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'
    ) ?? [])].filter((element) => element.getClientRects().length);
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  };

  const addTicket = () => {
    actions.setFormData(INITIAL_TICKET_FORM);
    actions.setError('');
    actions.setViewMode('form');
  };

  return (
    <div className="workspace-module workspace-bug-host" data-open data-module="bugs">
      <div ref={backdropRef} className="operation-viewport fixed inset-0 z-120"
        onClick={(event) => { if (event.target === backdropRef.current) triggerClose(); }}>
        <section ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
          onKeyDown={handleKey} className="operation-window bug-window relative w-full min-w-0">
          <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
            <header className="operation-header voucher-header bug-header">
              <button ref={dismissRef} type="button" className="operation-close cursor-pointer"
                aria-label={isList ? 'Fechar chamados' : 'Voltar para chamados'} onClick={isList ? triggerClose : backToList}>
                {isList ? <X size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}
              </button>
              <div className="min-w-0">
                <h1 className="operation-title" id={titleId}>{isForm ? 'Novo chamado' : isChat ? 'Acompanhar chamado' : 'Bugs e chamados'}</h1>
              </div>
              {isList && (
                <button type="button" className="btn-primary voucher-new bug-new"
                  title="Novo chamado" aria-label="Novo chamado" onClick={addTicket}>
                  <Plus size={17} aria-hidden="true" /><span className="workspace-action-label">Novo chamado</span>
                </button>
              )}
            </header>

            <div className="bug-body" data-view={viewMode}>
              {isForm ? (
                <BugForm formData={formData} setFormData={actions.setFormData} isPending={mutations.createTicketMutation.isPending}
                  error={error} onSave={() => mutations.createTicketMutation.mutate(formData)} />
              ) : isChat ? (
                <BugChat ticket={selectedTicket} isDevView={false} isSending={mutations.sendMessageMutation.isPending}
                  onReply={(message) => {
                    if (selectedTicket) mutations.sendMessageMutation.mutate({ id: selectedTicket.id, text: message });
                  }} />
              ) : (
                <BugList tickets={tickets} isLoading={isLoading} isUpdatingStatus={mutations.updateStatusMutation.isPending}
                  onOpenChat={(ticket) => { actions.setSelectedTicketId(ticket.id); actions.setViewMode('chat'); }}
                  onDismiss={(id) => mutations.updateStatusMutation.mutate({ id, status: 'DISMISSED' })} />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
