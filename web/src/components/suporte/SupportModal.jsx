import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useEffect, useState, useMemo } from 'react';
import { X, ArrowLeft, Terminal, LifeBuoy, Search, Sparkles } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSupport } from './useSupport';
import { BugList } from './BugList';
import { BugChat } from './BugChat';
import { DevToolsPanel } from './DevToolsPanel';
import { DevReleaseNotesPanel } from './DevReleaseNotesPanel';

export function SupportModal({ originRect, onClose, initialSection='tickets', scope='unit' }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state, actions, mutations } = useSupport({ scope });
  const { tickets, isLoading, viewMode, selectedTicket } = state;

  const [activeSection, setActiveSection] = useState(['tickets','releases','dev'].includes(initialSection)?initialSection:'tickets');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');

  const isChatActive = activeSection === 'tickets' && viewMode === 'chat';

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (isChatActive) {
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
  }, [isChatActive, triggerClose, actions]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.authorName.toLowerCase().includes(q) ||
        (t.unitName || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  const pendingCount = tickets.filter((t) => t.status === 'pending').length;
  const resolvedCount = tickets.filter((t) => t.status === 'resolved').length;

  const topNavClass = (isActive) =>
    `h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap ${
      isActive
        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
    }`;

  return (
    <div
      ref={backdropRef}
      className="workspace-wide-viewport fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="workspace-wide-panel surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.06)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="workspace-wide-header flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20 gap-4">
            <div className="flex items-center gap-5 min-w-0">
              {isChatActive ? (
                <button type="button" onClick={() => actions.setViewMode('list')} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">
                  {isChatActive ? 'Atendimento de Chamado (DEV)' : 'Suporte & Console DEV'}
                </h1>
                <p className="text-xs opacity-60 mt-0.5">Chamados, notas de atualização, telemetria e testes do sistema.</p>
              </div>
              <ModuleChatButton />
            </div>

            {!isChatActive && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSection('tickets')}
                  className={topNavClass(activeSection === 'tickets')}
                >
                  <LifeBuoy size={15} /> Chamados ({pendingCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('releases')}
                  className={topNavClass(activeSection === 'releases')}
                >
                  <Sparkles size={15} /> Notas & Avisos
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('dev')}
                  className={topNavClass(activeSection === 'dev')}
                >
                  <Terminal size={15} /> Console & Testes
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 relative p-8 flex flex-col">
            {activeSection === 'dev' ? (
              <DevToolsPanel active={activeSection === 'dev'} />
            ) : activeSection === 'releases' ? (
              <DevReleaseNotesPanel active={activeSection === 'releases'} />
            ) : isChatActive ? (
              <BugChat
                ticket={selectedTicket}
                isDevView={true}
                onReply={(text) => {
                  if (selectedTicket) {
                    mutations.sendMessageMutation.mutate({ id: selectedTicket.id, text });
                  }
                }}
                isSending={mutations.sendMessageMutation.isPending}
                onChangeStatus={(status) => {
                  if (selectedTicket) {
                    mutations.updateStatusMutation.mutate({ id: selectedTicket.id, status });
                  }
                }}
                isUpdatingStatus={mutations.updateStatusMutation.isPending}
              />
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="bg-solid-panel rounded-3xl p-3 flex flex-wrap items-center justify-between gap-3 mb-5 shrink-0 border border-solid-border-strong">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {[
                      { id: 'pending', label: `Pendentes (${pendingCount})` },
                      { id: 'resolved', label: `Resolvidos (${resolvedCount})` },
                      { id: 'dismissed', label: 'Arquivados' },
                      { id: 'all', label: `Todos (${tickets.length})` }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        className={`px-4 h-10 rounded-xl text-xs font-semibold transition-all border cursor-pointer whitespace-nowrap ${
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
                      placeholder="Buscar título, autor ou unidade..."
                      className="pos-input w-full h-10! rounded-xl! pl-9! pr-4! text-xs bg-(--color-solid-card)!"
                    />
                  </div>
            </div>

                <BugList
                  tickets={filteredTickets}
                  isLoading={isLoading}
                  showAuthor={true}
                  onOpenChat={(ticket) => {
                    actions.setSelectedTicketId(ticket.id);
                    actions.setViewMode('chat');
                  }}
                  onDismiss={(id) => mutations.updateStatusMutation.mutate({ id, status: 'DISMISSED' })}
                  isUpdatingStatus={mutations.updateStatusMutation.isPending}
                />
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}