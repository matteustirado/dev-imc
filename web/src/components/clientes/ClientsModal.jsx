import { useState, useEffect, useMemo } from 'react';
import { X, Search, Loader2, UserCheck, Globe, ArrowLeft } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useDragScroll } from '../checkin/useCheckIn';
import { useClients, CLIENT_FILTER_OPTIONS } from './useClients';
import { ClientDetailPanel } from './ClientDetailPanel';
import { ClientActionDialogs } from './ClientActionDialogs';
import { GuestBlockList } from './GuestBlockList';

export function ClientsModal({ originRect, onClose, unitId, peopleWorkspace = false, initialGuestBlocks = false }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, peopleWorkspace ? { verticalInset: 0 } : undefined);
  const filterScrollDrag = useDragScroll('x');
  const listScrollDrag = useDragScroll('y');

  const [showGuestBlocks, setShowGuestBlocks] = useState(initialGuestBlocks);
  const [detailOpen, setDetailOpen] = useState(false);
  const [compact, setCompact] = useState(() => peopleWorkspace && window.matchMedia('(max-width: 63.999rem)').matches);

  useEffect(() => {
    if (!peopleWorkspace) return;
    const media=window.matchMedia('(max-width: 63.999rem)');
    const update=()=>setCompact(media.matches);
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  }, [peopleWorkspace]);
  const [filter, setFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [detailTab, setDetailTab] = useState('DATA');

  const [editForm, setEditForm] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  const [passwordDialog, setPasswordDialog] = useState(false);
  const [customPassword, setCustomPassword] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [copiedPass, setCopiedPass] = useState(false);

  const [blockDialog, setBlockDialog] = useState(false);
  const [blockReasonDraft, setBlockReasonDraft] = useState('');

  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteReasonDraft, setDeleteReasonDraft] = useState('');
  const [deleteConfirmUsername, setDeleteConfirmUsername] = useState('');

  const {
    clients,
    counts,
    clientDetail,
    isLoadingList,
    isLoadingDetail,
    error,
    feedback,
    setError,
    setFeedback,
    mutations
  } = useClients(selectedId);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (filter === 'ACTIVE' && c.isBlocked) return false;
      if (filter === 'BLOCKED' && !c.isBlocked) return false;
      if (filter === 'FOREIGNER' && !c.isForeigner) return false;
      if (!q) return true;
      const haystack = `${c.fullName} @${c.username} ${c.email} ${c.cpf || ''} ${c.fullPhone || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [clients, filter, searchQuery]);

  const activeClientSummary = useMemo(() => {
    if (!filteredClients.length) return null;
    if (selectedId) {
      const found = filteredClients.find((c) => c.id === selectedId);
      if (found) return found;
    }
    return filteredClients[0];
  }, [filteredClients, selectedId]);

  useEffect(() => {
    if (activeClientSummary && activeClientSummary.id !== selectedId) {
      setSelectedId(activeClientSummary.id);
    } else if (!activeClientSummary && selectedId !== null) {
      setSelectedId(null);
    }
  }, [activeClientSummary, selectedId]);

  const activeClient =
    clientDetail && activeClientSummary && clientDetail.id === activeClientSummary.id
      ? clientDetail
      : activeClientSummary;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (passwordDialog || blockDialog || deleteDialog) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setPasswordDialog(false);
          setBlockDialog(false);
          setDeleteDialog(false);
        } else {
          e.stopPropagation();
          if (peopleWorkspace && compact && detailOpen) setDetailOpen(false); else triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [passwordDialog, blockDialog, deleteDialog, triggerClose, peopleWorkspace, compact, detailOpen]);

  const handleSelectClient = (client) => {
    setSelectedId(client.id);
    if (peopleWorkspace) setDetailOpen(true);
    setDetailTab('DATA');
    setIsEditing(false);
    setEditForm(null);
    setError('');
    setFeedback('');
  };

  const handleStartEdit = () => {
    if (!activeClient) return;
    setError('');
    setFeedback('');
    setEditForm({
      fullName: activeClient.fullName || '',
      username: activeClient.username || '',
      email: activeClient.email || '',
      cpf: activeClient.cpf || '',
      isForeigner: Boolean(activeClient.isForeigner),
      birthDate: activeClient.birthDate || '',
      ddi: activeClient.ddi || '+55',
      phone: activeClient.phone || ''
    });
    setIsEditing(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!activeClient || !editForm) return;
    mutations.updateClientMutation.mutate(
      { id: activeClient.id, payload: editForm },
      {
        onSuccess: () => {
          setIsEditing(false);
          setEditForm(null);
        }
      }
    );
  };

  const handleOpenPasswordReset = () => {
    setCustomPassword('');
    setGeneratedPassword('');
    setCopiedPass(false);
    setError('');
    setPasswordDialog(true);
  };

  const handleConfirmPasswordReset = (e) => {
    e.preventDefault();
    if (!activeClient) return;
    mutations.resetPasswordMutation.mutate(
      { id: activeClient.id, newPassword: customPassword.trim() },
      {
        onSuccess: (data) => {
          setGeneratedPassword(data.temporaryPassword || '');
          setCustomPassword('');
        }
      }
    );
  };

  const handleCopyPassword = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopiedPass(true);
      setTimeout(() => setCopiedPass(false), 2000);
    } catch {
      return;
    }
  };

  const handleOpenBlockDialog = () => {
    if (!activeClient) return;
    setBlockReasonDraft(activeClient.blockReason || '');
    setError('');
    setBlockDialog(true);
  };

  const handleConfirmBlock = (e) => {
    e.preventDefault();
    if (!activeClient) return;
    const nextBlocked = !activeClient.isBlocked;
    mutations.toggleBlockMutation.mutate(
      {
        id: activeClient.id,
        isBlocked: nextBlocked,
        reason: nextBlocked ? blockReasonDraft.trim() : ''
      },
      {
        onSuccess: () => {
          setBlockDialog(false);
          setBlockReasonDraft('');
        }
      }
    );
  };

  const handleOpenDeleteDialog = () => {
    setDeleteReasonDraft('');
    setDeleteConfirmUsername('');
    setError('');
    setDeleteDialog(true);
  };

  const handleConfirmDelete = (e) => {
    e.preventDefault();
    if (!activeClient) return;
    if (deleteConfirmUsername.trim().replace(/^@+/, '').toLowerCase() !== activeClient.username.toLowerCase()) {
      return;
    }
    mutations.deleteClientMutation.mutate(
      { id: activeClient.id, reason: deleteReasonDraft.trim() },
      {
        onSuccess: () => {
          setDeleteDialog(false);
          setSelectedId(null);
          setIsEditing(false);
          setEditForm(null);
        }
      }
    );
  };

  return (
    <div
      ref={backdropRef}
      className={peopleWorkspace ? "operation-viewport fixed inset-0 z-50" : "fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"}
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className={peopleWorkspace ? "operation-window people-legacy-window relative w-full min-w-0" : "surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"} role={peopleWorkspace?"dialog":undefined} aria-label={peopleWorkspace?(showGuestBlocks?"Bloqueados avulsos":"Clientes"):undefined}
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >
          <div className={peopleWorkspace?"people-legacy-header operation-header flex justify-between items-center shrink-0":"flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 gap-4"}>
            <div className={peopleWorkspace?"flex items-center gap-2 flex-1 min-w-0":"flex items-center gap-5 min-w-0"}>
              <button
                type="button"
                onClick={peopleWorkspace && compact && detailOpen ? ()=>setDetailOpen(false) : triggerClose}
                aria-label={peopleWorkspace && compact && detailOpen?"Voltar":"Fechar"}
                className={peopleWorkspace?"operation-close cursor-pointer":"btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"}
              >
                {peopleWorkspace && compact && detailOpen?<ArrowLeft size={18} />:<X size={18} strokeWidth={2.5} />}
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">
                  {peopleWorkspace?(showGuestBlocks?"Bloqueados avulsos":"Clientes"):"Gestão de Clientes · Portal Ipanema"}
                </h1>
                <p className={peopleWorkspace?"hidden":"text-xs opacity-60 mt-0.5 truncate"}>
                  Contas Nível 0 · Alteração de dados críticos, reset de senha, bloqueio e exclusão
                </p>
              </div>
            </div>

            {peopleWorkspace&&<ModuleChatButton/>}<div className={peopleWorkspace?"hidden xl:flex items-center gap-4 border-l border-current/10 pl-4 shrink-0":"hidden md:flex items-center gap-6 border-l border-current/10 pl-6 shrink-0"}>
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Ativos</span>
                <span className="text-sm font-bold text-success tabular-nums">{counts.ACTIVE}</span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Bloqueados</span>
                <span className="text-sm font-bold text-danger tabular-nums">{counts.BLOCKED}</span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Arquivados</span>
                <span className="text-sm font-bold text-ink-muted tabular-nums">{counts.ARCHIVED}</span>
              </div>
            </div>
          </div>

          <div className={peopleWorkspace?"people-legacy-body flex-1 min-h-0 flex flex-col gap-3":"flex-1 min-h-0 flex flex-col p-3 sm:p-6 md:p-8 gap-4"}>
            {!peopleWorkspace&&<div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary" aria-pressed={!showGuestBlocks} onClick={() => setShowGuestBlocks(false)}>Contas do portal</button>
              <button type="button" className="btn-secondary" aria-pressed={showGuestBlocks} onClick={() => setShowGuestBlocks(true)}>Bloqueados avulsos</button>
            </div>}
            {showGuestBlocks ? <GuestBlockList management unitId={unitId} /> : <>
            <div className={peopleWorkspace?"people-client-filter voucher-list-tools":"bg-solid-panel rounded-3xl p-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm border border-solid-border-strong"} data-detail={detailOpen}>
              {peopleWorkspace&&<select className="workspace-filter-select pos-input glass-select" aria-label="Filtro de clientes" value={filter} onChange={event=>setFilter(event.target.value)}>{CLIENT_FILTER_OPTIONS.map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}</select>}
              <div
                {...filterScrollDrag.scrollProps}
                className={peopleWorkspace?"voucher-list-filters":"flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5 select-none cursor-grab active:cursor-grabbing"}
              >
                {CLIENT_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFilter(opt.value)}
                    aria-pressed={filter===opt.value} className={peopleWorkspace?"voucher-secondary":`h-9 px-4 rounded-xl text-xs font-bold transition-all shrink-0 border cursor-pointer flex items-center gap-1.5 ${
                      filter === opt.value
                        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-sm'
                        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {!peopleWorkspace&&<span className="opacity-70 tabular-nums">({counts[opt.value] || 0})</span>}
                  </button>
                ))}
              </div>

              <div className={peopleWorkspace?"voucher-list-search":"relative w-full sm:w-80 shrink-0"}>
                <Search size={15} className={peopleWorkspace?"shrink-0":"absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink"} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Buscar clientes" placeholder={peopleWorkspace?"Nome, @ ou CPF":"Buscar nome, @username, e-mail ou CPF..."}
                  className={peopleWorkspace?"pos-input w-full min-w-0":"pos-input w-full h-9! rounded-xl! pl-9! pr-8! text-xs font-semibold bg-(--color-solid-card)! border-(--color-solid-border-strong)!"}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca" className={peopleWorkspace?"shrink-0 opacity-50 hover:opacity-100 cursor-pointer":"absolute right-2.5 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100 cursor-pointer"}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
                {error}
              </div>
            )}

            {feedback && (
              <div className="px-4 py-3 rounded-2xl bg-success-soft border border-success/30 text-success text-xs font-bold shrink-0">
                {feedback}
              </div>
            )}

            {isLoadingList ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3">
                <Loader2 size={26} className="animate-spin text-accent" />
                <span className="text-sm font-semibold opacity-60">Carregando base de clientes...</span>
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-solid-border-strong rounded-3xl p-8">
                <div className="w-14 h-14 rounded-2xl bg-solid-panel flex items-center justify-center text-ink-muted">
                  <UserCheck size={26} />
                </div>
                <div>
                  <p className="text-sm font-bold text-ink">Nenhum cliente encontrado</p>
                  <p className="text-xs text-ink-muted mt-1">
                    Os cadastros realizados no site institucional ipanema-rio aparecerão listados aqui.
                  </p>
                </div>
              </div>
            ) : (
              <div className={peopleWorkspace?"people-client-grid flex-1 min-h-0 grid gap-4 overflow-hidden":"flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_460px] gap-5 overflow-hidden"} data-detail={detailOpen}>
                <div
                  {...listScrollDrag.scrollProps}
                  className={`${peopleWorkspace?"people-client-list ":""}flex flex-col gap-2 overflow-y-auto no-scrollbar pr-1 pb-6 min-h-0 select-none cursor-grab active:cursor-grabbing`}
                >
                  {filteredClients.map((client) => {
                    const isSelected = activeClient?.id === client.id;
                    return (
                      <div
                        key={client.id}
                        onClick={() => handleSelectClient(client)} role={peopleWorkspace?"button":undefined} tabIndex={peopleWorkspace?0:undefined} data-selected={isSelected && (!compact || detailOpen)} onKeyDown={peopleWorkspace?(event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();handleSelectClient(client)}}):undefined}
                        className={`list-card p-3.5 px-4 flex items-center justify-between gap-3 cursor-pointer transition-all border ${
                          isSelected
                            ? 'border-accent bg-accent/10 shadow-md'
                            : 'border-solid-border hover:border-solid-border-strong'
                        } ${client.isBlocked ? 'opacity-80' : ''}`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-full bg-solid-panel border border-solid-border-strong overflow-hidden flex items-center justify-center shrink-0">
                            {client.avatarUrl ? (
                              <img src={client.avatarUrl} alt={client.fullName} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-xs font-black text-accent">
                                {client.fullName.substring(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-col min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <strong className="text-sm font-bold text-ink truncate">{client.fullName}</strong>
                              {client.isForeigner && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[9px] font-black uppercase shrink-0 flex items-center gap-0.5">
                                  <Globe size={9} /> EXT
                                </span>
                              )}
                            </div>
                            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-0.5 text-[11px] font-semibold text-ink-muted">
                              <span className="text-accent font-bold">@{client.username}</span>
                              <span className={peopleWorkspace?"people-client-email":undefined}>·</span>
                              <span className={peopleWorkspace?"truncate people-client-email":"truncate"}>{client.email}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="hidden sm:flex flex-col items-end text-[10px] font-bold text-ink-muted tabular-nums">
                            <span>{client.counts?.vouchers || 0} cupons</span>
                            <span>{client.counts?.checkIns || 0} visitas</span>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                              client.isBlocked
                                ? 'bg-danger-soft text-danger border-danger/30'
                                : 'bg-success-soft text-success border-success/30'
                            }`}
                          >
                            {client.isBlocked ? 'Bloqueado' : 'Ativo'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className={peopleWorkspace?"people-client-detail min-h-0 flex flex-col":"contents"}><ClientDetailPanel
                  activeClient={activeClient}
                  clientDetail={clientDetail}
                  isLoadingDetail={isLoadingDetail}
                  detailTab={detailTab}
                  setDetailTab={setDetailTab}
                  isEditing={isEditing}
                  setIsEditing={setIsEditing}
                  editForm={editForm}
                  setEditForm={setEditForm}
                  onStartEdit={handleStartEdit}
                  onSaveEdit={handleSaveEdit}
                  isSavingEdit={mutations.updateClientMutation.isPending}
                  onOpenPasswordReset={handleOpenPasswordReset}
                  onOpenBlockDialog={handleOpenBlockDialog}
                  onOpenDeleteDialog={handleOpenDeleteDialog}
                /></div>
              </div>
            )}
            </>}
          </div>

          <ClientActionDialogs
            activeClient={activeClient}
            passwordDialog={passwordDialog}
            onClosePassword={() => setPasswordDialog(false)}
            customPassword={customPassword}
            setCustomPassword={setCustomPassword}
            generatedPassword={generatedPassword}
            copiedPass={copiedPass}
            onCopyPassword={handleCopyPassword}
            onConfirmPasswordReset={handleConfirmPasswordReset}
            isResetPending={mutations.resetPasswordMutation.isPending}
            blockDialog={blockDialog}
            onCloseBlock={() => setBlockDialog(false)}
            blockReasonDraft={blockReasonDraft}
            setBlockReasonDraft={setBlockReasonDraft}
            onConfirmBlock={handleConfirmBlock}
            isBlockPending={mutations.toggleBlockMutation.isPending}
            deleteDialog={deleteDialog}
            onCloseDelete={() => setDeleteDialog(false)}
            deleteReasonDraft={deleteReasonDraft}
            setDeleteReasonDraft={setDeleteReasonDraft}
            deleteConfirmUsername={deleteConfirmUsername}
            setDeleteConfirmUsername={setDeleteConfirmUsername}
            onConfirmDelete={handleConfirmDelete}
            isDeletePending={mutations.deleteClientMutation.isPending}
          />
        </div>
      </div>
    </div>
  );
}
