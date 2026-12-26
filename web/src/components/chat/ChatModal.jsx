import { useState, useEffect, useRef, useMemo, useId } from 'react';
import { X, Search, Loader2, MessageCircle, ArrowLeft, Users, BriefcaseBusiness } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { ChatComposer } from './ChatComposer';
import { ChatQuickNav, ChatExtraPanel, ChatProfile } from './ChatWorkspacePanels';
import { useProfile } from '../configuracoes/useProfile';
import { useAuth } from '../../contexts/AuthContext';
import { useChat, CHAT_ROLE_LABELS, formatChatTime, getInitials } from './useChat';

export function ChatModal({ originRect, onClose, previewGroups, inviteId, onOpenMyRh, initialTab, onOpenProfile }) {
  const { user } = useAuth();
  const account = useProfile(Boolean(user));
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, {
    verticalInset: 0,
    fluid: true
  });
  const { state, actions, mutations } = useChat(true);
  const setActiveConversationIdRef = useRef(actions.setActiveConversationId);
  setActiveConversationIdRef.current = actions.setActiveConversationId;

  const [tab, setTab] = useState(inviteId ? 'groups' : ['groups','settings'].includes(initialTab) ? initialTab : 'conversations');
  const [profile, setProfile] = useState(null);
  const [showHrContacts, setShowHrContacts] = useState(false);
  useEffect(() => {
    if (inviteId) {
      setProfile(null);
      setTab('groups');
    }
  }, [inviteId]);
  const hostRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const messagesEndRef = useRef(null);
  const titleId = useId();
  const dismissRef = useRef(null);
  const backRef = useRef(null);
  const conversationsScroll = useScrollGrab();
  const messagesScroll = useScrollGrab();
  const onlineScroll = useScrollGrab({ axis: 'x' });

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
    messagesEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeConversationId, messages.length]);

  useEffect(() => {
    const opener = document.activeElement;
    dismissRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (activeConversationId && window.matchMedia('(max-width: 47.999rem)').matches) {
      backRef.current?.focus({ preventScroll: true });
    }
  }, [activeConversationId]);

  const backToConversations = () => {
    setProfile(null);
    actions.setActiveConversationId(null);
    requestAnimationFrame(() => dismissRef.current?.focus({ preventScroll: true }));
  };

  const handleKeyDown = (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...(hostRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)') ?? [])]
      .filter((element) => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  };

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
    setProfile(null);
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
    setProfile(null);
    actions.setActiveConversationId(conv.id);
    if (conv.unreadCount > 0) {
      actions.markRead(conv.id);
    }
  };

  const handleSubmit = () => {
    actions.sendMessage(draft);
    setDraft('');
  };

  const peer = activeConversation?.peer;
  const peerCaption = peer && [
    peer.isOnline ? 'Online agora' : 'Offline',
    peer.position || CHAT_ROLE_LABELS[peer.role]
  ].filter(Boolean).join(' · ');
  const isChat = tab === 'conversations';
  const title = tab === 'groups' ? 'Grupos' : tab === 'settings' ? 'Configurações' : 'Chat interno';

  return (
    <div ref={hostRef} className="workspace-module workspace-chat-host" data-open data-module="chat" onKeyDown={handleKeyDown}>
      <div data-tutorial-card="chat" ref={backdropRef} className="operation-viewport fixed inset-0 z-120"
        onClick={(event) => { if (event.target === backdropRef.current) triggerClose(); }}>
        <section ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
          className="operation-window workspace-chat-window relative w-full min-w-0"
          data-conversation={isChat && Boolean(activeConversationId)} data-peer-profile={Boolean(profile)}
          data-chat-color={account.data?.profile?.chatBubbleColor || "jade"}>
          <div ref={contentRef} className="operation-shell workspace-chat-shell" style={{ opacity: 0 }}>
            <header className="operation-header voucher-header workspace-chat-header">
              <button ref={dismissRef} type="button" onClick={triggerClose}
                className="operation-close workspace-chat-close cursor-pointer" aria-label="Fechar chat">
                <X size={18} aria-hidden="true" />
              </button>
              {isChat && activeConversationId && (
                <button ref={backRef} type="button" onClick={profile ? () => setProfile(null) : backToConversations}
                  className="operation-close workspace-chat-back cursor-pointer" aria-label={profile ? "Voltar para conversa" : "Voltar para conversas"}>
                  <ArrowLeft size={18} aria-hidden="true" />
                </button>
              )}
              <div className="workspace-chat-heading min-w-0">
                <h1 id={titleId} className="operation-title truncate">
                  <span className="workspace-chat-title">{title}</span>
                  {isChat && profile && <span className="workspace-chat-mobile-profile-title">Perfil</span>}
                  {isChat && peer && <button type="button" className="workspace-chat-peer-title workspace-chat-mobile-peer"
                    onClick={() => setProfile(peer)} aria-label={`Ver perfil de ${peer.name}`}>
                    <span className="relative shrink-0">
                      <span className="workspace-chat-avatar">
                        {peer.avatarBase64 ? <img draggable={false} src={peer.avatarBase64} alt="" className="w-full h-full object-cover" /> : getInitials(peer.nickname || peer.name)}
                      </span>
                      {peer.isOnline && <span className="workspace-chat-online-dot" aria-hidden="true" />}
                    </span>
                    <span className="workspace-chat-peer-copy">
                      <span className="workspace-chat-peer-name truncate">{peer.name}</span>
                      <span className="workspace-chat-peer-meta truncate">{peerCaption}</span>
                    </span>
                  </button>}
                </h1>
              </div>
              {isChat && <span className="workspace-chat-count" aria-label={`${onlineContacts.length} pessoas online`}>
                <span aria-hidden="true" />{onlineContacts.length} online
              </span>}
            </header>

            {isChat ? <div className="workspace-chat-layout">
              <aside className="workspace-chat-sidebar" aria-label="Conversas">

              <div className="workspace-chat-sidebar-top">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-60 flex items-center gap-1.5">
                    <Users size={12} /> Equipe online
                  </span>
                </div>

                {onlineContacts.length === 0 ? (
                  <span className="text-xs opacity-45 font-medium py-1">
                    Ninguém online agora.
                  </span>
                ) : (
                  <div {...onlineScroll} className="workspace-chat-online no-scrollbar">
                    {onlineContacts.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => handleSelectContact(person.id)}
                        data-grab-option className="flex flex-col items-center gap-1.5 shrink-0 w-14 group cursor-pointer"
                        title={`${person.name} (${CHAT_ROLE_LABELS[person.role] || person.role})`}
                      >
                        <div className="relative">
                          <div className="workspace-chat-avatar">
                            {person.avatarBase64 ? (
                              <img draggable={false} src={person.avatarBase64} alt={person.name} className="w-full h-full object-cover" />
                            ) : (
                              getInitials(person.nickname || person.name)
                            )}
                          </div>
                          <span className="workspace-chat-online-dot" />
                        </div>
                        <span className="text-[11px] font-semibold truncate w-full text-center opacity-80 group-hover:opacity-100">
                          {person.nickname || person.name.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {onOpenMyRh && (
                  <div className="flex flex-col gap-2 mb-2">
                    <button type="button" className="voucher-secondary flex items-center gap-2 w-full justify-start" aria-expanded={showHrContacts} onClick={() => setShowHrContacts(v => !v)}>
                      <BriefcaseBusiness size={17} aria-hidden="true"/> Falar com RH
                    </button>
                    {showHrContacts && (
                      <div className="flex flex-col gap-1 rounded-xl border border-solid-border p-2">
                        {contacts.filter(person => person.isHrContact === true && person.unitId === user?.unitId).length === 0 ? (
                          <p className="text-xs text-work-muted">Canal do RH ainda não configurado nesta unidade.</p>
                        ) : contacts.filter(person => person.isHrContact === true && person.unitId === user?.unitId).map(person => (
                          <button type="button" className="voucher-secondary justify-start text-left" key={person.id} onClick={() => {setShowHrContacts(false);handleSelectContact(person.id)}}>{person.name}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="workspace-chat-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar colaborador ou setor"
                    aria-label="Buscar colaborador ou setor"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="workspace-chat-search-clear" aria-label="Limpar busca"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div {...conversationsScroll} className="workspace-chat-conversations no-scrollbar">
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
                              data-grab-option className="workspace-chat-row" aria-pressed={isSelected}
                            >
                              <div className="relative shrink-0">
                                <div className="workspace-chat-avatar">
                                  {peer?.avatarBase64 ? (
                                    <img draggable={false} src={peer.avatarBase64} alt={peer.name} className="w-full h-full object-cover" />
                                  ) : (
                                    getInitials(peer?.nickname || peer?.name)
                                  )}
                                </div>
                                {peer?.isOnline && (
                                  <span className="workspace-chat-online-dot" />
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
                                    <span className="workspace-chat-unread tabular-nums">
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
                            data-grab-option className="workspace-chat-row"
                          >
                            <div className="relative shrink-0">
                              <div className="workspace-chat-avatar">
                                {contact.avatarBase64 ? (
                                  <img draggable={false} src={contact.avatarBase64} alt={contact.name} className="w-full h-full object-cover" />
                                ) : (
                                  getInitials(contact.nickname || contact.name)
                                )}
                              </div>
                              {contact.isOnline && (
                                <span className="workspace-chat-online-dot" />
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
                            data-grab-option className="workspace-chat-row"
                          >
                            <div className="relative shrink-0">
                              <div className="workspace-chat-avatar">
                                {contact.avatarBase64 ? (
                                  <img draggable={false} src={contact.avatarBase64} alt={contact.name} className="w-full h-full object-cover" />
                                ) : (
                                  getInitials(contact.nickname || contact.name)
                                )}
                              </div>
                              {contact.isOnline && (
                                <span className="workspace-chat-online-dot" />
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

            <section className="workspace-chat-thread" aria-label="Mensagens">
              {!activeConversationId || !activeConversation ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 opacity-50 gap-3">
                  <div className="w-16 h-16 rounded-3xl bg-current/10 flex items-center justify-center">
                    <MessageCircle size={30} />
                  </div>
                  <div className="flex flex-col gap-1 max-w-xs">
                    <strong className="text-base font-bold">Selecione uma conversa</strong>
                  </div>
                </div>
              ) : (
                <>
                  <div className="workspace-chat-thread-body workspace-chat-direct-body" data-profile={Boolean(profile)}>
                    <div className="workspace-chat-thread-main">
                  <div className="workspace-chat-thread-header">
                    <button type="button" className="flex items-center gap-3 min-w-0 cursor-pointer text-left"
                      onClick={() => setProfile(peer)} aria-label={peer?.name ? `Ver perfil de ${peer.name}` : 'Ver perfil'}>
                      <div className="relative shrink-0">
                        <div className="workspace-chat-avatar">
                          {activeConversation.peer?.avatarBase64 ? (
                            <img draggable={false} src={activeConversation.peer.avatarBase64} alt={activeConversation.peer.name} className="w-full h-full object-cover" />
                          ) : (
                            getInitials(activeConversation.peer?.nickname || activeConversation.peer?.name)
                          )}
                        </div>
                        {activeConversation.peer?.isOnline && (
                          <span className="workspace-chat-online-dot" />
                        )}
                      </div>

                      <div className="workspace-chat-peer-copy">
                        <strong className="workspace-chat-peer-name truncate">{peer?.name}</strong>
                        <span className="workspace-chat-peer-meta truncate">{peerCaption}</span>
                      </div>
                    </button>
                  </div>

                  <div {...messagesScroll} className="workspace-chat-messages no-scrollbar">
                    {isLoadingMessages ? (
                      <div className="flex-1 flex items-center justify-center">
                        <Loader2 size={24} className="animate-spin text-accent" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center text-xs font-semibold opacity-45">
                        Nenhuma mensagem ainda.
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.senderId === user?.id;
                        return (
                          <div
                            key={msg.id}
                            className={`workspace-chat-message flex flex-col ${isMine ? 'self-end items-end' : 'self-start items-start'}`}
                          >
                            <div
                              className="workspace-chat-bubble whitespace-pre-wrap" data-own={isMine || undefined}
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

                  <ChatComposer draft={draft} onDraftChange={setDraft} onSubmit={handleSubmit}
                    isSending={mutations.sendMessageMutation.isPending} />
                    </div>
                    {profile && <ChatProfile person={profile} onBack={() => setProfile(null)} />}
                  </div>
                </>
              )}
            </section>

            </div> : <ChatExtraPanel view={tab} contacts={contacts} user={user}
              previewGroups={previewGroups} account={account} inviteId={inviteId} onOpenProfile={onOpenProfile} />}
          </div>
        </section>
      </div>
      <ChatQuickNav tab={tab} onOpenMyRh={onOpenMyRh} onSelect={(next) => {
        setProfile(null);
        setTab(next);
      }} />
    </div>
  );
}