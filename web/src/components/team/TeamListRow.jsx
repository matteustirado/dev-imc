import { Shield, Edit2, Power, Trash2, Download } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';
import { getRoleShortBadge } from '../../utils/rbac';
import { canManageRole } from './useTeam';
import { downloadBadgeSvg } from './badgeUtils';

export function TeamListRow({
  member,
  activeTab,
  companyName,
  actorId,
  actorRole,
  onEdit,
  onToggle,
  isTogglePending,
  onRequestDelete,
  isDeletePending
}) {
  const isCollaborators = activeTab === 'FIXED';
  const isSystems = activeTab === 'SYSTEM';
  const isAccountEntity = isCollaborators || isSystems;

  const isSelf = isAccountEntity && member.id === actorId;
  const allowedToManage = !isAccountEntity || canManageRole(actorRole, member.role, member.position);
  const roleBadge = getRoleShortBadge(member.role, member.position, member.shift);
  const isSystemTerminal = isAccountEntity && (member.role === 'SYSTEM' || member.position === 'Sistema');

  return (
    <div
      className={`list-card grid grid-cols-[2fr_1.5fr_1.2fr_0.9fr_1.1fr] gap-4 items-center px-5 py-3 group ${
        !member.isActive ? 'opacity-60 grayscale hover:grayscale-0' : ''
      }`}
    >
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
          <strong className="block text-sm font-semibold text-ink truncate">{member.gestaoReference?.name||member.name}</strong>
          {member.gestaoReference&&<span className="text-[11px] text-ink-muted truncate">Sólides: {[member.gestaoReference.position,member.gestaoReference.sector].filter(Boolean).join(' · ')||'Vinculado'}</span>}
          {isSystems ? (
            <span className="text-[11px] font-medium text-ink-muted mt-0.5 truncate">
              {member.username ? `Usuário: ${member.username}` : 'Perfil de sistema'}
            </span>
          ) : isCollaborators ? (
            <span className="text-[11px] font-medium text-ink-muted mt-0.5 truncate">
              {member.nfcHash ? `NFC: ${member.nfcHash}` : 'Sem crachá vinculado'}
            </span>
          ) : (
            <span className="text-[11px] font-bold text-ink-muted mt-0.5 truncate">
              Setor: {member.sector}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-xs font-semibold text-ink truncate">
          {isAccountEntity
            ? `${member.sector || 'Geral'}${member.position ? ` · ${member.position}` : ''}`
            : member.date}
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
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold tracking-wide uppercase shadow-sm ${
            member.isActive
              ? 'bg-success-soft text-success border border-success/30'
              : 'bg-danger-soft text-danger border border-danger/30'
          }`}
        >
          {member.isActive
            ? (isAccountEntity ? 'Ativo' : 'Confirmado')
            : (isAccountEntity ? 'Bloqueado' : 'Cancelado')}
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
          onClick={() => onRequestDelete(member)}
          disabled={isDeletePending || !allowedToManage || isSelf}
          className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed border border-solid-border shadow-sm"
          title="Excluir"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
