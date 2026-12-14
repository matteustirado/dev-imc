import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Loader2,
  UserCheck,
  ShieldOff,
  ShieldCheck,
  KeyRound,
  Trash2,
  Save,
  Copy,
  Check,
  Ticket,
  Calendar,
  Globe,
  AlertTriangle,
  AtSign,
  Phone,
  Mail
} from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { formatCurrency } from '../checkin/useCheckIn';
import {
  useClients,
  CLIENT_FILTER_OPTIONS,
  formatClientDate,
  formatClientDateTime,
  maskCpfInput
} from './useClients';

export function ClientsModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);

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
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [passwordDialog, blockDialog, deleteDialog, triggerClose]);

  const handleSelectClient = (client) => {
    setSelectedId(client.id);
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
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >
          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 gap-4">
            <div className="flex items-center gap-5 min-w-0">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">
                  Gestão de Clientes · Portal Ipanema
                </h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">
                  Contas Nível 0 · Alteração de dados críticos, reset de senha, bloqueio e exclusão
                </p>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-6 border-l border-current/10 pl-6 shrink-0">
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

          <div className="flex-1 min-h-0 flex flex-col p-6 md:p-8 gap-4">

            <div className="bg-solid-panel rounded-3xl p-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm border border-solid-border-strong">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5">
                {CLIENT_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFilter(opt.value)}
                    className={`h-9 px-4 rounded-xl text-xs font-bold transition-all shrink-0 border cursor-pointer flex items-center gap-1.5 ${
                      filter === opt.value
                        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-sm'
                        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="opacity-70 tabular-nums">({counts[opt.value] || 0})</span>
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-80 shrink-0">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nome, @username, e-mail ou CPF..."
                  className="pos-input w-full h-9! rounded-xl! pl-9! pr-8! text-xs font-semibold bg-(--color-solid-card)! border-(--color-solid-border-strong)!"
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
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_460px] gap-5 overflow-hidden">

                <div className="flex flex-col gap-2 overflow-y-auto no-scrollbar pr-1 pb-6 min-h-0">
                  {filteredClients.map((client) => {
                    const isSelected = activeClient?.id === client.id;
                    return (
                      <div
                        key={client.id}
                        onClick={() => handleSelectClient(client)}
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
                              <span>·</span>
                              <span className="truncate">{client.email}</span>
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

                {activeClient && (
                  <div className="surface-solid rounded-3xl border border-solid-border-strong p-5 flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar shadow-lg">
                    <div className="flex items-start justify-between gap-3 border-b border-solid-border pb-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-13 h-13 rounded-2xl bg-solid-panel border border-solid-border-strong overflow-hidden flex items-center justify-center shrink-0">
                          {activeClient.avatarUrl ? (
                            <img src={activeClient.avatarUrl} alt={activeClient.fullName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-base font-black text-accent">
                              {activeClient.fullName.substring(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <strong className="text-base font-black text-ink truncate leading-tight">
                            {activeClient.fullName}
                          </strong>
                          <span className="text-xs font-bold text-accent flex items-center gap-1 mt-0.5">
                            <AtSign size={12} /> {activeClient.username}
                          </span>
                          <span className="text-[10.5px] font-semibold text-ink-muted mt-0.5 tabular-nums">
                            Cadastro: {formatClientDate(activeClient.createdAt)}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border shrink-0 ${
                          activeClient.isBlocked
                            ? 'bg-danger-soft text-danger border-danger/30'
                            : 'bg-success-soft text-success border-success/30'
                        }`}
                      >
                        {activeClient.isBlocked ? 'Bloqueado' : 'Ativo'}
                      </span>
                    </div>

                    {activeClient.isBlocked && (
                      <div className="p-3 rounded-2xl bg-danger-soft border border-danger/30 text-xs font-semibold text-danger flex items-start gap-2.5">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <strong>Conta bloqueada no portal</strong>
                          {activeClient.blockReason && (
                            <span className="opacity-90 wrap-break-word">{activeClient.blockReason}</span>
                          )}
                          {activeClient.blockedBy && (
                            <span className="text-[10.5px] opacity-75">
                              Por {activeClient.blockedBy.name} · {formatClientDateTime(activeClient.blockedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={handleOpenPasswordReset}
                        className="h-10 px-3 rounded-xl bg-solid-panel border border-solid-border-strong hover:border-accent text-ink text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <KeyRound size={14} className="text-accent shrink-0" />
                        <span className="truncate">Reset Senha</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenBlockDialog}
                        className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          activeClient.isBlocked
                            ? 'bg-success-soft border-success/30 text-success hover:brightness-110'
                            : 'bg-warning-soft border-warning/30 text-warning hover:brightness-110'
                        }`}
                      >
                        {activeClient.isBlocked ? (
                          <>
                            <ShieldCheck size={14} className="shrink-0" />
                            <span>Desbloquear</span>
                          </>
                        ) : (
                          <>
                            <ShieldOff size={14} className="shrink-0" />
                            <span>Bloquear</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenDeleteDialog}
                        className="h-10 px-3 rounded-xl bg-danger-soft border border-danger/30 text-danger hover:bg-danger hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Trash2 size={14} className="shrink-0" />
                        <span>Excluir</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 border-b border-solid-border pb-2">
                      <button
                        type="button"
                        onClick={() => setDetailTab('DATA')}
                        className={`h-8 px-3.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          detailTab === 'DATA' ? 'bg-accent text-white' : 'bg-solid-panel text-ink-muted hover:text-ink'
                        }`}
                      >
                        Dados Críticos
                      </button>
                      <button
                        type="button"
                        onClick={() => { setDetailTab('VOUCHERS'); setIsEditing(false); }}
                        className={`h-8 px-3.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          detailTab === 'VOUCHERS' ? 'bg-accent text-white' : 'bg-solid-panel text-ink-muted hover:text-ink'
                        }`}
                      >
                        Cupons ({activeClient.counts?.vouchers || 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => { setDetailTab('VISITS'); setIsEditing(false); }}
                        className={`h-8 px-3.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          detailTab === 'VISITS' ? 'bg-accent text-white' : 'bg-solid-panel text-ink-muted hover:text-ink'
                        }`}
                      >
                        Visitas ({activeClient.counts?.checkIns || 0})
                      </button>
                    </div>

                    {detailTab === 'DATA' && !isEditing && (
                      <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-0.5">
                            <span className="text-[10px] font-bold uppercase text-ink-muted">CPF</span>
                            <strong className="font-bold text-ink tabular-nums">
                              {activeClient.cpf || (activeClient.isForeigner ? 'Estrangeiro (Dispensado)' : 'Não informado')}
                            </strong>
                          </div>
                          <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-0.5">
                            <span className="text-[10px] font-bold uppercase text-ink-muted">Nascimento</span>
                            <strong className="font-bold text-ink tabular-nums">
                              {formatClientDate(activeClient.birthDate)}
                            </strong>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-2 text-xs font-semibold">
                          <div className="flex items-center gap-2 text-ink">
                            <Mail size={13} className="text-accent shrink-0" />
                            <span className="truncate">{activeClient.email}</span>
                          </div>
                          <div className="flex items-center gap-2 text-ink">
                            <Phone size={13} className="text-success shrink-0" />
                            <span className="tabular-nums">{activeClient.fullPhone || `${activeClient.ddi} ${activeClient.phone}`}</span>
                          </div>
                          <div className="flex items-center gap-2 text-ink-muted">
                            <Calendar size={13} className="shrink-0" />
                            <span className="tabular-nums">Último login: {formatClientDateTime(activeClient.lastLoginAt)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleStartEdit}
                          className="btn-primary h-10! rounded-xl! text-xs! font-bold w-full cursor-pointer mt-1"
                        >
                          Alterar Dados Críticos / Contato
                        </button>
                      </div>
                    )}

                    {detailTab === 'DATA' && isEditing && editForm && (
                      <form onSubmit={handleSaveEdit} className="flex flex-col gap-3">
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold text-ink-muted">Nome Completo</label>
                          <input
                            type="text"
                            required
                            value={editForm.fullName}
                            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                            className="pos-input h-10! text-xs! font-semibold"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-ink-muted">@Username</label>
                            <input
                              type="text"
                              required
                              value={editForm.username}
                              onChange={(e) => setEditForm({ ...editForm, username: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '') })}
                              className="pos-input h-10! text-xs! font-semibold"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-ink-muted">Nascimento (+18)</label>
                            <input
                              type="date"
                              required
                              value={editForm.birthDate}
                              onChange={(e) => setEditForm({ ...editForm, birthDate: e.target.value })}
                              className="pos-input h-10! text-xs! font-semibold tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-[1fr_auto] gap-2.5 items-end">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-ink-muted">
                              CPF {editForm.isForeigner ? '(Opcional)' : '(Obrigatório)'}
                            </label>
                            <input
                              type="text"
                              required={!editForm.isForeigner}
                              maxLength={14}
                              value={editForm.cpf}
                              onChange={(e) => setEditForm({ ...editForm, cpf: maskCpfInput(e.target.value) })}
                              placeholder="000.000.000-00"
                              className="pos-input h-10! text-xs! font-semibold tabular-nums"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditForm({ ...editForm, isForeigner: !editForm.isForeigner })}
                            className={`h-10 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                              editForm.isForeigner
                                ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
                                : 'bg-solid-panel border-solid-border-strong text-ink-muted'
                            }`}
                          >
                            Estrangeiro
                          </button>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold text-ink-muted">E-mail</label>
                          <input
                            type="email"
                            required
                            value={editForm.email}
                            onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                            className="pos-input h-10! text-xs! font-semibold"
                          />
                        </div>

                        <div className="grid grid-cols-[90px_1fr] gap-2.5">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-ink-muted">DDI</label>
                            <input
                              type="text"
                              value={editForm.ddi}
                              onChange={(e) => setEditForm({ ...editForm, ddi: e.target.value })}
                              className="pos-input h-10! text-xs! font-semibold tabular-nums"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-ink-muted">Telefone</label>
                            <input
                              type="text"
                              required
                              value={editForm.phone}
                              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                              className="pos-input h-10! text-xs! font-semibold tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => { setIsEditing(false); setEditForm(null); }}
                            className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={mutations.updateClientMutation.isPending}
                            className="flex-1 btn-primary h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {mutations.updateClientMutation.isPending ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Save size={14} />
                            )}
                            Salvar Alterações
                          </button>
                        </div>
                      </form>
                    )}

                    {detailTab === 'VOUCHERS' && (
                      <div className="flex flex-col gap-2">
                        {isLoadingDetail ? (
                          <div className="py-8 flex justify-center">
                            <Loader2 size={20} className="animate-spin text-accent" />
                          </div>
                        ) : !clientDetail?.vouchers?.length ? (
                          <div className="py-8 text-center text-xs font-semibold text-ink-muted">
                            Nenhum cupom emitido por este cliente.
                          </div>
                        ) : (
                          clientDetail.vouchers.map((v) => (
                            <div key={v.id} className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Ticket size={15} className="text-accent shrink-0" />
                                <div className="flex flex-col min-w-0">
                                  <strong className="font-mono font-bold text-ink truncate">{v.code}</strong>
                                  <span className="text-[11px] text-ink-muted truncate">{v.title}</span>
                                </div>
                              </div>
                              <div className="flex flex-col items-end shrink-0 tabular-nums">
                                <span className="font-bold text-ink">{formatClientDate(v.eventDate)}</span>
                                <span className={`text-[10px] font-bold uppercase ${v.status === 'USED' ? 'text-success' : v.status === 'ACTIVE' ? 'text-accent' : 'text-ink-muted'}`}>
                                  {v.status === 'USED' ? 'Utilizado' : v.status === 'ACTIVE' ? 'Ativo' : v.status}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {detailTab === 'VISITS' && (
                      <div className="flex flex-col gap-2">
                        {isLoadingDetail ? (
                          <div className="py-8 flex justify-center">
                            <Loader2 size={20} className="animate-spin text-accent" />
                          </div>
                        ) : !clientDetail?.checkIns?.length ? (
                          <div className="py-8 text-center text-xs font-semibold text-ink-muted">
                            Nenhuma visita vinculada a esta conta até o momento.
                          </div>
                        ) : (
                          clientDetail.checkIns.map((ci) => (
                            <div key={ci.id} className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex items-center justify-between gap-2 text-xs">
                              <div className="flex flex-col min-w-0">
                                <strong className="font-mono font-bold text-ink">Comanda {ci.comandaCode}</strong>
                                <span className="text-[11px] text-ink-muted tabular-nums">
                                  {formatClientDateTime(ci.createdAt)}
                                </span>
                              </div>
                              <div className="flex flex-col items-end shrink-0 tabular-nums">
                                <strong className="text-ink font-bold">{formatCurrency(ci.entryPrice)}</strong>
                                <span className="text-[10px] font-bold uppercase text-ink-muted">{ci.status}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {passwordDialog && activeClient && (
            <div
              className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
              onClick={() => setPasswordDialog(false)}
            >
              <form
                onSubmit={handleConfirmPasswordReset}
                onClick={(e) => e.stopPropagation()}
                className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <KeyRound size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-ink">Redefinir Senha</h3>
                    <p className="text-xs text-ink-muted truncate">
                      {activeClient.fullName} (@{activeClient.username})
                    </p>
                  </div>
                </div>

                {generatedPassword ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-xs text-ink-muted leading-relaxed">
                      Senha atualizada e sessões anteriores revogadas. Entregue a senha temporária abaixo presencialmente ao cliente (ela não será exibida novamente):
                    </p>
                    <div className="p-4 rounded-2xl bg-solid-panel border border-accent/40 flex items-center justify-between gap-3">
                      <span className="font-mono text-xl font-black tracking-widest text-accent select-all">
                        {generatedPassword}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="h-9 px-3 rounded-xl bg-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedPass ? <Check size={14} /> : <Copy size={14} />}
                        {copiedPass ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPasswordDialog(false)}
                      className="btn-primary h-11! rounded-xl! text-xs! font-bold w-full cursor-pointer"
                    >
                      Concluir
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-ink-muted">
                        Nova Senha (deixe em branco para gerar automática)
                      </label>
                      <input
                        type="text"
                        value={customPassword}
                        onChange={(e) => setCustomPassword(e.target.value)}
                        placeholder="Opcional · mínimo 6 caracteres"
                        className="pos-input h-11! text-sm! font-semibold"
                      />
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <button
                        type="button"
                        onClick={() => setPasswordDialog(false)}
                        className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={mutations.resetPasswordMutation.isPending || (customPassword.trim().length > 0 && customPassword.trim().length < 6)}
                        className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold cursor-pointer disabled:opacity-50"
                      >
                        {mutations.resetPasswordMutation.isPending ? 'Redefinindo...' : 'Confirmar Reset'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}

          {blockDialog && activeClient && (
            <div
              className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
              onClick={() => setBlockDialog(false)}
            >
              <form
                onSubmit={handleConfirmBlock}
                onClick={(e) => e.stopPropagation()}
                className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${activeClient.isBlocked ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'}`}>
                    {activeClient.isBlocked ? <ShieldCheck size={20} /> : <ShieldOff size={20} />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-ink">
                      {activeClient.isBlocked ? 'Desbloquear Conta?' : 'Bloquear Conta?'}
                    </h3>
                    <p className="text-xs text-ink-muted truncate">
                      {activeClient.fullName} (@{activeClient.username})
                    </p>
                  </div>
                </div>

                {!activeClient.isBlocked ? (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-ink-muted">Motivo do bloqueio (opcional)</label>
                    <textarea
                      rows={3}
                      value={blockReasonDraft}
                      onChange={(e) => setBlockReasonDraft(e.target.value)}
                      placeholder="Ex: Divergência cadastral ou solicitação administrativa..."
                      className="pos-input py-2.5! px-3.5! rounded-2xl! text-xs font-medium resize-none"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted leading-relaxed">
                    O cliente voltará a ter acesso imediato ao portal ipanema-rio e à emissão de cupons.
                  </p>
                )}

                <div className="flex items-center gap-3 mt-1">
                  <button
                    type="button"
                    onClick={() => setBlockDialog(false)}
                    className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={mutations.toggleBlockMutation.isPending}
                    className={`flex-1 h-11 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                      activeClient.isBlocked ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-warning hover:brightness-110'
                    }`}
                  >
                    {mutations.toggleBlockMutation.isPending
                      ? 'Salvando...'
                      : activeClient.isBlocked
                        ? 'Desbloquear'
                        : 'Confirmar Bloqueio'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {deleteDialog && activeClient && (
            <div
              className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
              onClick={() => setDeleteDialog(false)}
            >
              <form
                onSubmit={handleConfirmDelete}
                onClick={(e) => e.stopPropagation()}
                className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-danger-soft text-danger flex items-center justify-center shrink-0">
                    <Trash2 size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-ink">Excluir e Arquivar Conta</h3>
                    <p className="text-xs text-ink-muted truncate">
                      {activeClient.fullName} (@{activeClient.username})
                    </p>
                  </div>
                </div>

                <p className="text-xs text-ink-muted leading-relaxed">
                  Os dados serão arquivados para auditoria interna, os cupons não usados serão cancelados e o e-mail, @username e CPF ficarão livres para novo cadastro.
                </p>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-ink-muted">Motivo (opcional)</label>
                  <input
                    type="text"
                    value={deleteReasonDraft}
                    onChange={(e) => setDeleteReasonDraft(e.target.value)}
                    placeholder="Ex: Solicitação presencial do cliente"
                    className="pos-input h-10! text-xs! font-semibold"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-ink-muted">
                    Digite <strong>{activeClient.username}</strong> para confirmar:
                  </label>
                  <input
                    type="text"
                    required
                    value={deleteConfirmUsername}
                    onChange={(e) => setDeleteConfirmUsername(e.target.value)}
                    placeholder={activeClient.username}
                    className="pos-input h-10! text-xs! font-semibold"
                  />
                </div>

                <div className="flex items-center gap-3 mt-1">
                  <button
                    type="button"
                    onClick={() => setDeleteDialog(false)}
                    className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={
                      mutations.deleteClientMutation.isPending ||
                      deleteConfirmUsername.trim().replace(/^@+/, '').toLowerCase() !== activeClient.username.toLowerCase()
                    }
                    className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    {mutations.deleteClientMutation.isPending ? 'Excluindo...' : 'Confirmar Exclusão'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}