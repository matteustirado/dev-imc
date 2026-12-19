import { useState, useMemo } from 'react';
import { Loader2, Shield, Edit2, Power, Trash2, Download, Search, X } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';
import { useSystem } from '../sistemas/useSystem';
import { getRoleShortBadge } from '../../utils/rbac';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { canManageRole } from './useTeam';
import { downloadBadgeSvg } from './badgeUtils';

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function TeamList({
  activeTab,
  setActiveTab,
  members,
  isLoading,
  error,
  actorId,
  actorRole,
  onEdit,
  onToggle,
  isTogglePending,
  onDelete,
  isDeletePending
}) {
  const [memberToDelete, setMemberToDelete] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const { state: systemState } = useSystem();
  const companyName = systemState.settings?.companyName || 'Vórtice Club';

  const tabsDrag = useDragToScroll('x');
  const listDrag = useDragToScroll('y');

  const isCollaborators = activeTab === 'FIXED';
  const isFreela = activeTab === 'FREELA';
  const isSystems = activeTab === 'SYSTEM';
  const isAccountEntity = isCollaborators || isSystems;

  const filteredMembers = useMemo(() => {
    const query = normalizeSearchText(searchQuery);
    if (!query) return members || [];
    return (members || []).filter((member) =>
      normalizeSearchText(member.name).includes(query)
    );
  }, [members, searchQuery]);

  const searchPlaceholder = isSystems
    ? 'Buscar sistema por nome...'
    : isFreela
      ? 'Buscar freelancer por nome...'
      : 'Buscar colaborador por nome...';

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">

      <div className="bg-solid-panel rounded-3xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 shrink-0 shadow-sm border border-solid-border-strong">
        <div
          {...tabsDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5 cursor-grab active:cursor-grabbing select-none"
        >
          <button
            type="button"
            onClick={() => setActiveTab('FIXED')}
            className={`w-34 shrink-0 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
              isCollaborators
                ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
            }`}
          >
            Colaboradores
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('FREELA')}
            className={`w-34 shrink-0 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
              isFreela
                ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
            }`}
          >
            Freelancers
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SYSTEM')}
            className={`w-34 shrink-0 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
              isSystems
                ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
            }`}
          >
            Sistemas
          </button>
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pos-input h-10! w-full rounded-xl! pl-9! pr-8! text-xs! font-semibold"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {error}
        </div>
      )}

      <div className="grid grid-cols-[2fr_1.5fr_1.2fr_0.9fr_1.1fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>{isSystems ? 'Sistema' : isCollaborators ? 'Colaborador' : 'Freelancer'}</span>
        <span>{isSystems ? 'Setor & Liberação' : isCollaborators ? 'Setor & Cargo' : 'Data & Horário'}</span>
        <span className="text-center">{isAccountEntity ? 'Permissão' : 'Valor Diária'}</span>
        <span className="text-center">Status</span>
        <span className="text-right pr-2">Ações</span>
      </div>

      <div
        {...listDrag.dragProps}
        className="flex-1 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
              <span className="text-sm font-semibold opacity-60">Carregando equipe...</span>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              {searchQuery.trim()
                ? 'Nenhum registro encontrado para esta busca.'
                : 'Nenhum registro encontrado nesta lista.'}
            </div>
          ) : filteredMembers.map((member) => {
            const isSelf = isAccountEntity && member.id === actorId;
            const allowedToManage = !isAccountEntity || canManageRole(actorRole, member.role, member.position);
            const roleBadge = getRoleShortBadge(member.role, member.position, member.shift);
            const isSystemTerminal = isAccountEntity && (member.role === 'SYSTEM' || member.position === 'Sistema');

            return (
              <div key={member.id} className={`list-card grid grid-cols-[2fr_1.5fr_1.2fr_0.9fr_1.1fr] gap-4 items-center px-5 py-3 group ${!member.isActive ? 'opacity-60 grayscale hover:grayscale-0' : ''}`}>

                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-solid-panel border border-solid-border-strong flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                    {member.avatarBase64 ? (
                      <img src={member.avatarBase64} alt={member.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-ink-muted font-bold text-xs opacity-50">
                        {member.name.substring(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <strong className="block text-sm font-semibold text-ink truncate">{member.name}</strong>
                    {isSystems ? (
                      <span className="text-[11px] font-medium text-ink-muted mt-0.5 truncate">
                        {member.username ? `Usuário: ${member.username}` : 'Perfil de sistema'}
                      </span>
                    ) : isCollaborators ? (
                      <span className="text-[11px] font-medium text-ink-muted mt-0.5 truncate">
                        {member.nfcHash ? `NFC: ${member.nfcHash}` : 'Sem crachá vinculado'}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-ink-muted mt-0.5 truncate">Setor: {member.sector}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-xs font-semibold text-ink truncate">
                    {isAccountEntity ? `${member.sector || 'Geral'}${member.position ? ` · ${member.position}` : ''}` : member.date}
                  </span>
                  <span className="text-[10px] text-ink-muted font-bold truncate">
                    {isSystemTerminal ? `Liberação: ${member.shift}` : member.shift}
                  </span>
                </div>

                <div className="flex justify-center">
                  {isAccountEntity ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-solid-panel border border-solid-border text-[10.5px] font-bold text-ink-muted whitespace-nowrap">
                      <Shield size={12} className={member.role === 'NONE' ? 'opacity-40' : 'text-accent'} />
                      {roleBadge}
                    </span>
                  ) : (
                    <span className="text-sm font-black text-ink tabular-nums">{formatCurrency(member.dailyRate)}</span>
                  )}
                </div>

                <div className="flex justify-center">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold tracking-wide uppercase shadow-sm ${member.isActive ? 'bg-success-soft text-success border border-success/30' : 'bg-danger-soft text-danger border border-danger/30'}`}>
                    {member.isActive ? (isAccountEntity ? 'Ativo' : 'Confirmado') : (isAccountEntity ? 'Bloqueado' : 'Cancelado')}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                  {isCollaborators && (
                    <button
                      type="button"
                      onClick={() => downloadBadgeSvg(member, companyName)}
                      className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm"
                      title="Baixar Crachá"
                    >
                      <Download size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(member)}
                    disabled={!allowedToManage}
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed border border-solid-border shadow-sm"
                    title={allowedToManage ? 'Editar' : 'Sem permissão para editar este nível'}
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggle(member.id)}
                    disabled={isTogglePending || !allowedToManage || isSelf}
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-warning hover:text-white text-ink-muted transition-colors cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed border border-solid-border shadow-sm"
                    title={isAccountEntity ? 'Bloquear / Desbloquear' : 'Cancelar Freela'}
                  >
                    <Power size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberToDelete(member)}
                    disabled={isDeletePending || !allowedToManage || isSelf}
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed border border-solid-border shadow-sm"
                    title="Excluir"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

              </div>
            );
          })}
        </div>
      </div>

      {memberToDelete && (
        <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setMemberToDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1">
                <Trash2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Registro?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Você está prestes a remover <strong>{memberToDelete.name}</strong>. Registros com histórico operacional serão desativados para manter a auditoria.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button type="button" onClick={() => setMemberToDelete(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
              <button type="button" onClick={() => { onDelete(memberToDelete.id); setMemberToDelete(null); }} className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
