import { useEffect, useRef } from 'react';
import { X, ArrowLeft, Plus } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSupport, INITIAL_TICKET_FORM } from './useSupport';
import { BugList } from './BugList';
import { BugForm } from './BugForm';
import { BugChat } from './BugChat';

export function BugModal({ originRect, onClose, initialTab }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state, actions, mutations } = useSupport({ scope: 'unit' });
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const { tickets, isLoading, viewMode, formData, selectedTicket, error } = state;

  useEffect(() => {
    if (initialTab === 'new_bug') {
      actionsRef.current.setFormData({ ...INITIAL_TICKET_FORM, subject: 'erro' });
      actionsRef.current.setViewMode('form');
    }
  }, [initialTab]);

  const isFormActive = viewMode === 'form';
  const isChatActive = viewMode === 'chat';

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (isFormActive || isChatActive) {
          e.preventDefault();
          e.stopPropagation();
          actions.setViewMode('list');
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isFormActive, isChatActive, triggerClose, actions]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20">
            <div className="flex items-center gap-5">
              {isFormActive || isChatActive ? (
                <button type="button" onClick={() => actions.setViewMode('list')} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">
                  {isFormActive ? 'Reportar Bug / Novo Chamado' : isChatActive ? 'Acompanhamento do Chamado' : 'Reportar Bugs & Chamados'}
                </h1>
                <p className="text-xs opacity-60 mt-0.5">Comunicação direta com o Desenvolvedor do sistema.</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {!isFormActive && !isChatActive && (
                <button
                  type="button"
                  onClick={() => {
                    actions.setFormData(INITIAL_TICKET_FORM);
                    actions.setError('');
                    actions.setViewMode('form');
                  }}
                  className="btn-primary h-10! px-5! rounded-xl! shadow-md text-[13px]! whitespace-nowrap cursor-pointer"
                >
                  <Plus size={16} /> Abrir Chamado
                </button>
              )}
              <div className="hidden md:flex flex-col items-end border-l border-current/10 pl-6">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Status</span>
                <span className="text-sm font-bold text-warning tabular">
                  {tickets.filter((t) => t.status === 'pending').length} Pendentes
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">
            <div className={`absolute inset-0 flex flex-col p-8 transition-all duration-300 ease-out ${!isFormActive && !isChatActive ? 'translate-x-0 opacity-100 z-10' : '-translate-x-8 opacity-0 pointer-events-none'}`}>
              <BugList
                tickets={tickets}
                isLoading={isLoading}
                onOpenChat={(ticket) => {
                  actions.setSelectedTicketId(ticket.id);
                  actions.setViewMode('chat');
                }}
                onDismiss={(id) => mutations.updateStatusMutation.mutate({ id, status: 'DISMISSED' })}
                isUpdatingStatus={mutations.updateStatusMutation.isPending}
              />
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${isFormActive ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              <BugForm
                formData={formData}
                setFormData={actions.setFormData}
                onSave={(e) => {
                  if (e?.preventDefault) e.preventDefault();
                  mutations.createTicketMutation.mutate(formData);
                }}
                isPending={mutations.createTicketMutation.isPending}
                error={error}
              />
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${isChatActive ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              <BugChat
                ticket={selectedTicket}
                isDevView={false}
                onReply={(text) => {
                  if (selectedTicket) {
                    mutations.sendMessageMutation.mutate({ id: selectedTicket.id, text });
                  }
                }}
                isSending={mutations.sendMessageMutation.isPending}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}