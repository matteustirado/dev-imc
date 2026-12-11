import { useState, useEffect, useRef, useMemo } from 'react';
import { X, Search, Send, Loader2, MessageCircle, ArrowLeft, Users } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useAuth } from '../../contexts/AuthContext';
import { useChat, CHAT_ROLE_LABELS, formatChatTime, getInitials } from './useChat';

export function ChatModal({ originRect, onClose }) {
  const { user } = useAuth();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, {
    isOverlay: true
  });
  const { state, actions, mutations } = useChat(true);
  const setActiveConversationIdRef = useRef(actions.setActiveConversationId);
  setActiveConversationIdRef.current = actions.setActiveConversationId;

  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const {
    contacts,
    onlineContacts,
    conversations,
    activeConversationId,
    activeConversation,
    messages,
    isLoadingConversations,
    isLoadingMessages
  } = state;

  useEffect(() => {
    if (!activeConversationId) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversationId, messages.length]);

  useEffect(() => {
    if (activeConversationId) {
      inputRef.current?.focus();
    }
  }, [activeConversationId]);

  useEffect(() => {
    return () => {
      setActiveConversationIdRef.current(null);
    };
  }, []);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredConversations = useMemo(() => {
    if (!normalizedSearch) return conversations;
    return conversations.filter((conv) => {
      const peer = conv.peer;
      if (!peer) return false;
      const haystack = `${peer.name} ${peer.nickname} ${peer.sector} ${peer.position} ${CHAT_ROLE_LABELS[peer.role] || ''}`.toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [conversations, normalizedSearch]);

  const existingPeerIds = useMemo(() => {
    return new Set(conversations.map((c) => c.peer?.id).filter(Boolean));
  }, [conversations]);

  const matchingNewContacts = useMemo(() => {
    if (!normalizedSearch) return [];
    return contacts.filter((contact) => {
      if (existingPeerIds.has(contact.id)) return false;
      const haystack = `${contact.name} ${contact.nickname} ${contact.sector} ${contact.position} ${CHAT_ROLE_LABELS[contact.role] || ''}`.toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [contacts, existingPeerIds, normalizedSearch]);

  const handleSelectContact = (contactId) => {
    const existing = conversations.find((c) => c.peer?.id === contactId);
    if (existing) {
      actions.setActiveConversationId(existing.id);
      if (existing.unreadCount > 0) actions.markRead(existing.id);
      setSearchQuery('');
      return;
    }
    actions.openDirectChat(contactId);
    setSearchQuery('');
  };

  const handleSelectConversation = (conv) => {
    actions.setActiveConversationId(conv.id);
    if (conv.unreadCount > 0) {
      actions.markRead(conv.id);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!draft.trim() || mutations.sendMessageMutation.isPending) return;
    actions.sendMessage(draft);
    setDraft('');
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-120 flex items-center justify-center p-4 md:p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-5xl h-[86vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0" style={{ opacity: 0 }}>

          <div className="flex items-center justify-between px-6 md:px-8 py-4 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">Chat Interno</h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">Comunicação em tempo real entre colaboradores da unidade</p>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-current/5 border border-current/10 text-xs font-bold shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="tabular-nums">{onlineContacts.length} online agora</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[340px_1fr] overflow-hidden">

            <aside className={`border-r border-current/10 flex flex-col min-h-0 bg-current/5 ${activeConversationId ? 'hidden md:flex' : 'flex'}`}>

              <div className="p-4 border-b border-current/10 flex flex-col gap-3 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-60 flex items-center gap-1.5">
                    <Users size={12} /> Online Agora ({onlineContacts.length})
                  </span>
                </div>

                {onlineContacts.length === 0 ? (
                  <span className="text-xs opacity-45 font-medium py-1">
                    Nenhum outro colaborador conectado no momento.
                  </span>
                ) : (
                  <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                    {onlineContacts.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => handleSelectContact(person.id)}
                        className="flex flex-col items-center gap-1.5 shrink-0 w-14 group cursor-pointer"
                        title={`${person.name} (${CHAT_ROLE_LABELS[person.role] || person.role})`}
                      >
                        <div className="relative">
                          <div className="w-11 h-11 rounded-full bg-solid-card border border-solid-border-strong overflow-hidden flex items-center justify-center text-xs font-bold text-ink group-hover:border-accent transition-colors">
                            {person.avatarBase64 ? (
                              <img src={person.avatarBase64} alt={person.name} className="w-full h-full object-cover" />
                            ) : (
                              getInitials(person.nickname || person.name)
                            )}
                          </div>
                          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0e1929]" />
                        </div>
                        <span className="text-[11px] font-semibold truncate w-full text-center opacity-80 group-hover:opacity-100">
                          {person.nickname || person.name.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar colaborador ou setor..."
                    className="pos-input w-full h-10! rounded-xl! pl-9! pr-8! text-xs font-semibold"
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

              <div className="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-1.5 min-h-0">
                {isLoadingConversations ? (
                  <div className="py-10 flex justify-center">
                    <Loader2 size={22} className="animate-spin text-accent" />
                  </div>
                ) : (
                  <>
                    {filteredConversations.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-50 px-2 pt-1">
                          Conversas Recentes
                        </span>
                        {filteredConversations.map((conv) => {
                          const isSelected = conv.id === activeConversationId;
                          const peer = conv.peer;
                          const isOwnLast = conv.lastMessage?.senderId === user?.id;

                          return (
                            <button
                              key={conv.id}
                              type="button"
                              onClick={() => handleSelectConversation(conv)}
                              className={`w-full p-3 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer border ${
                                isSelected
                                  ? 'bg-accent/15 border-accent/40'
                                  : 'bg-transparent border-transparent hover:bg-current/5'
                              }`}
                            >
                              <div className="relative shrink-0">
                                <div className="w-11 h-11 rounded-full bg-solid-card border border-solid-border-strong overflow-hidden flex items-center justify-center text-xs font-bold text-ink">
                                  {peer?.avatarBase64 ? (
                                    <img src={peer.avatarBase64} alt={peer.name} className="w-full h-full object-cover" />
                                  ) : (
                                    getInitials(peer?.nickname || peer?.name)
                                  )}
                                </div>
                                {peer?.isOnline && (
                                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0e1929]" />
                                )}
                              </div>

                              <div className="flex flex-col min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-sm font-bold text-ink truncate">{peer?.name}</strong>
                                  <span className="text-[10px] font-semibold opacity-50 tabular-nums shrink-0">
                                    {formatChatTime(conv.lastMessage?.createdAt || conv.lastMessageAt)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-0.5">
                                  <span className="text-xs opacity-65 truncate">
                                    {conv.lastMessage
                                      ? `${isOwnLast ? 'Você: ' : ''}${conv.lastMessage.body}`
                                      : `${peer?.sector || 'Equipe'} · Iniciar conversa`}
                                  </span>
                                  {conv.unreadCount > 0 && (
                                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-accent text-white text-[10px] font-black flex items-center justify-center tabular-nums shrink-0">
                                      {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {matchingNewContacts.length > 0 && (
                      <div className="flex flex-col gap-1.5 mt-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-50 px-2 pt-1">
                          Iniciar Nova Conversa
                        </span>
                        {matchingNewContacts.map((contact) => (
                          <button
                            key={contact.id}
                            type="button"
                            disabled={mutations.openDirectMutation.isPending}
                            onClick={() => handleSelectContact(contact.id)}
                            className="w-full p-3 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer hover:bg-current/5 border border-transparent"
                          >
                            <div className="relative shrink-0">
                              <div className="w-10 h-10 rounded-full bg-solid-card border border-solid-border-strong overflow-hidden flex items-center justify-center text-xs font-bold text-ink">
                                {contact.avatarBase64 ? (
                                  <img src={contact.avatarBase64} alt={contact.name} className="w-full h-full object-cover" />
                                ) : (
                                  getInitials(contact.nickname || contact.name)
                                )}
                              </div>
                              {contact.isOnline && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0e1929]" />
                              )}
                            </div>

                            <div className="flex flex-col min-w-0 flex-1">
                              <strong className="text-sm font-bold text-ink truncate">{contact.name}</strong>
                              <span className="text-[11px] opacity-60 truncate">
                                {CHAT_ROLE_LABELS[contact.role] || contact.role}
                                {contact.sector ? ` · ${contact.sector}` : ''}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {!normalizedSearch && filteredConversations.length === 0 && contacts.length > 0 && (
                      <div className="flex flex-col gap-1.5 mt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-50 px-2 pt-1">
                          Equipe Disponível
                        </span>
                        {contacts.slice(0, 12).map((contact) => (
                          <button
                            key={contact.id}
                            type="button"
                            disabled={mutations.openDirectMutation.isPending}
                            onClick={() => handleSelectContact(contact.id)}
                            className="w-full p-3 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer hover:bg-current/5 border border-transparent"
                          >
                            <div className="relative shrink-0">
                              <div className="w-10 h-10 rounded-full bg-solid-card border border-solid-border-strong overflow-hidden flex items-center justify-center text-xs font-bold text-ink">
                                {contact.avatarBase64 ? (
                                  <img src={contact.avatarBase64} alt={contact.name} className="w-full h-full object-cover" />
                                ) : (
                                  getInitials(contact.nickname || contact.name)
                                )}
                              </div>
                              {contact.isOnline && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0e1929]" />
                              )}
                            </div>
                            <div className="flex flex-col min-w-0 flex-1">
                              <strong className="text-sm font-bold text-ink truncate">{contact.name}</strong>
                              <span className="text-[11px] opacity-60 truncate">
                                {CHAT_ROLE_LABELS[contact.role] || contact.role}
                                {contact.sector ? ` · ${contact.sector}` : ''}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {normalizedSearch && filteredConversations.length === 0 && matchingNewContacts.length === 0 && (
                      <div className="py-12 text-center text-xs font-semibold opacity-50 px-4">
                        Nenhum colaborador encontrado para "{searchQuery}".
                      </div>
                    )}
                  </>
                )}
              </div>
            </aside>

            <section className={`flex flex-col min-h-0 overflow-hidden ${activeConversationId ? 'flex' : 'hidden md:flex'}`}>
              {!activeConversationId || !activeConversation ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 opacity-50 gap-3">
                  <div className="w-16 h-16 rounded-3xl bg-current/10 flex items-center justify-center">
                    <MessageCircle size={30} />
                  </div>
                  <div className="flex flex-col gap-1 max-w-xs">
                    <strong className="text-base font-bold">Selecione uma conversa</strong>
                    <span className="text-xs leading-relaxed">
                      Clique em alguém online acima ou pesquise pelo nome para enviar uma mensagem direta.
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="px-6 py-4 border-b border-current/10 bg-current/5 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => actions.setActiveConversationId(null)}
                        className="md:hidden w-9 h-9 rounded-full bg-current/10 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <ArrowLeft size={16} />
                      </button>

                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full bg-solid-card border border-solid-border-strong overflow-hidden flex items-center justify-center text-xs font-bold text-ink">
                          {activeConversation.peer?.avatarBase64 ? (
                            <img src={activeConversation.peer.avatarBase64} alt={activeConversation.peer.name} className="w-full h-full object-cover" />
                          ) : (
                            getInitials(activeConversation.peer?.nickname || activeConversation.peer?.name)
                          )}
                        </div>
                        {activeConversation.peer?.isOnline && (
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0e1929]" />
                        )}
                      </div>

                      <div className="flex flex-col min-w-0">
                        <strong className="text-sm font-bold text-ink truncate">
                          {activeConversation.peer?.name}
                        </strong>
                        <span className="text-[11px] font-semibold opacity-65 truncate">
                          {activeConversation.peer?.isOnline ? 'Online agora' : 'Offline'} ·{' '}
                          {CHAT_ROLE_LABELS[activeConversation.peer?.role] || activeConversation.peer?.role}
                          {activeConversation.peer?.sector ? ` · ${activeConversation.peer.sector}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-3 min-h-0">
                    {isLoadingMessages ? (
                      <div className="flex-1 flex items-center justify-center">
                        <Loader2 size={24} className="animate-spin text-accent" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center text-xs font-semibold opacity-45">
                        Nenhuma mensagem ainda. Diga olá para iniciar a conversa.
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.senderId === user?.id;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col max-w-[78%] ${isMine ? 'self-end items-end' : 'self-start items-start'}`}
                          >
                            <div
                              className={`px-4 py-2.5 rounded-2xl text-[13.5px] font-medium leading-relaxed wrap-break-word whitespace-pre-wrap ${
                                isMine
                                  ? 'bg-accent text-white rounded-br-md'
                                  : 'surface-solid border border-solid-border-strong text-ink rounded-bl-md'
                              }`}
                            >
                              {msg.body}
                            </div>
                            <span className="text-[10px] font-semibold opacity-50 mt-1 px-1 tabular-nums">
                              {formatChatTime(msg.createdAt)}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  <form onSubmit={handleSubmit} className="p-4 border-t border-current/10 bg-current/5 flex items-center gap-3 shrink-0">
                    <input
                      ref={inputRef}
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={`Mensagem para ${activeConversation.peer?.nickname || activeConversation.peer?.name}...`}
                      maxLength={2000}
                      className="pos-input flex-1 h-12! rounded-2xl! px-4! text-sm font-medium"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || mutations.sendMessageMutation.isPending}
                      className="btn-primary h-12! px-5! rounded-2xl! text-sm! font-bold flex items-center gap-2 shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      {mutations.sendMessageMutation.isPending ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Send size={16} />
                      )}
                      <span className="hidden sm:inline">Enviar</span>
                    </button>
                  </form>
                </>
              )}
            </section>

          </div>
        </div>
      </div>
    </div>
  );
}