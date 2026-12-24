import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Eye,
  LayoutList,
  X,
  CheckCheck,
  CheckCircle2,
  XCircle,
  Banknote,
  Tag,
  Ticket,
  Package,
  ShieldAlert,
  LifeBuoy,
  Sparkles,
  Megaphone,
  Loader2
} from 'lucide-react';
import { useNotifications } from './useNotifications';
import { ClientBlockReview, ClientBlockFeedback } from './ClientBlockNotification';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';

function formatNotifTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getCategoryMeta(category, metadata) {
  if (metadata?.type === 'HR_ANNOUNCEMENT') return { icon: Megaphone, color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30', label: 'Comunicado' };
  switch (category) {
    case 'CASH_MOVEMENT':
      return { icon: Banknote, color: 'text-warning bg-warning-soft border-warning/30', label: 'Caixa' };
    case 'PRICING':
      return { icon: Tag, color: 'text-sky-400 bg-sky-500/15 border-sky-500/30', label: 'Preços' };
    case 'VOUCHER':
      return { icon: Ticket, color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30', label: 'Voucher' };
    case 'STOCK':
      return { icon: Package, color: 'text-danger bg-danger-soft border-danger/30', label: 'Estoque' };
    case 'SECURITY':
      return { icon: ShieldAlert, color: 'text-danger bg-danger-soft border-danger/30', label: 'Segurança' };
    case 'SUPPORT':
      return { icon: LifeBuoy, color: 'text-accent bg-accent-soft border-accent/30', label: 'Suporte' };
    default:
      return { icon: Sparkles, color: 'text-accent bg-accent-soft border-accent/30', label: 'Sistema' };
  }
}

const NOTIFICATION_TYPES = {
  pending: 'Requer resposta',
  dev: 'DEV',
  system: 'Sistema',
  hr: 'Comunicado'
};

const pendingGroupInvite = (item) => item.metadata?.type === 'CHAT_GROUP_INVITE' && !item.metadata?.status;

function getNotificationType(item) {
  if (item.metadata?.type === 'HR_ANNOUNCEMENT') return 'hr';
  if (pendingGroupInvite(item) || (item.requiresConfirmation && !item.confirmedAt)) return 'pending';
  if (item.category === 'SUPPORT' && item.metadata?.ticketId) return 'dev';
  return 'system';
}

export function NotificationPopover({ isOpen, onClose, onOpenGroupInvite }) {
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const canConfirm = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(effectiveRole);

  const {
    notifications,
    totalUnread,
    isLoading,
    markRead,
    markAllRead,
    confirmNotification,
    decideApproval,
    isConfirmingId,
    isDecidingId,
    decideError,
    clearDecideError,
    isMarkingAll
  } = useNotifications(isOpen);

  const [activeTab, setActiveTab] = useState('ALL');
  const listScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen && decideError) {
      clearDecideError();
    }
  }, [isOpen, decideError, clearDecideError]);

  const filtered = useMemo(() => {
    if (activeTab === 'HR') return notifications.filter(n => n.metadata?.type === 'HR_ANNOUNCEMENT');
    if (activeTab === 'UNREAD') return notifications.filter((n) => !n.isRead);
    if (activeTab === 'PENDING') return notifications.filter((n) => getNotificationType(n) === 'pending');
    if (activeTab === 'SYSTEM') return notifications.filter((n) => getNotificationType(n) === 'system');
    return notifications;
  }, [notifications, activeTab]);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('button, input, textarea, select, a, [contenteditable]')) return;
    if (!listScrollRef.current) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = listScrollRef.current.scrollTop;
    listScrollRef.current.style.cursor = 'grabbing';
  };

  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (listScrollRef.current) listScrollRef.current.style.cursor = 'grab';
  };

  const handlePointerMove = (e) => {
    if (!drag.current.isDown || !listScrollRef.current) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    listScrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-120 pointer-events-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        id="workspace-notifications"
        role="region"
        aria-labelledby="workspace-notifications-title"
        className="workspace-notifications animate-in fade-in slide-in-from-top-2 duration-200"
      >
        <header className="workspace-notifications-header">
          <button type="button" onClick={onClose} className="operation-close workspace-notifications-close" aria-label="Fechar notificações">
            <X size={18} aria-hidden="true" />
          </button>
          <div className="workspace-notifications-heading min-w-0">
            <h2 id="workspace-notifications-title" className="operation-title">Notificações</h2>
            {totalUnread > 0 && <p className="workspace-notifications-caption">{totalUnread} {totalUnread === 1 ? 'não lida' : 'não lidas'}</p>}
          </div>
          {totalUnread > 0 && (
            <button type="button" disabled={isMarkingAll} onClick={markAllRead}
              className="workspace-notifications-read" aria-label="Marcar todas como lidas" title="Marcar todas como lidas">
              <CheckCheck size={17} aria-hidden="true" /><span>Ler todas</span>
            </button>
          )}
        </header>

        <div className="workspace-notifications-filters" role="group" aria-label="Filtrar notificações">
          {[
            { id: 'ALL', label: 'Todas' },
            { id: 'UNREAD', label: 'Não lidas' },
            { id: 'PENDING', label: 'Pendências' },
            { id: 'SYSTEM', label: 'Sistema' },
            { id: 'HR', label: 'Comunicados' }
          ].map((tab) => (
            <button key={tab.id} type="button" onClick={() => {
              setActiveTab(tab.id);
              if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
            }} aria-pressed={activeTab === tab.id} aria-label={tab.label} title={tab.label}
              className={tab.id === 'ALL' ? 'workspace-notifications-all' : undefined}>
              {tab.id === 'ALL' && <LayoutList size={17} aria-hidden="true" />}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {decideError && (
          <div className="mx-3 mt-3 px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold flex items-center justify-between gap-2 shrink-0">
            <span className="min-w-0">{decideError}</span>
            <button
              type="button"
              onClick={clearDecideError}
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dispensar aviso"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div
          ref={listScrollRef}
          data-scroll-grab="legacy" onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerMove={handlePointerMove}
          className="workspace-notifications-list no-scrollbar"
        >
          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 size={22} className="animate-spin text-accent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="workspace-notifications-empty">
              Nenhuma notificação nesta aba.
            </div>
          ) : (
            filtered.map((item) => {
              const meta = getCategoryMeta(item.category,item.metadata);
              const Icon = meta.icon;
              const type = getNotificationType(item);
              const isApproval = Boolean(item.isApprovalRequest || item.metadata?.isApprovalRequest);
              const approvalStatus = item.approvalStatus || item.metadata?.approvalStatus || null;
              const isBlockReview = item.metadata?.approvalType === 'CLIENT_BLOCK_INCIDENT';
              const isReturnBlockReview = item.metadata?.approvalType === 'RETURN_BLOCK_APPROVAL';
              const isBlockResult = item.metadata?.type === 'CLIENT_BLOCK_RESULT';
              const isConfirming = isConfirmingId === item.id;
              const isDeciding = isDecidingId === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (drag.current.dragged) return;
                    if (!item.isRead) markRead(item.id);
                  }}
                  className="workspace-notification"
                  data-unread={!item.isRead || undefined}
                  data-type={type}
                >
                  <div className="flex items-start gap-3">
                    <div className={`workspace-notification-icon ${meta.color}`}>
                      <Icon size={17} aria-hidden="true" />
                    </div>

                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="workspace-notification-title">{item.title}</strong>
                        {!item.isRead && (
                          <button type="button" className="workspace-notification-dot" title="Marcar como lida"
                            aria-label={`Marcar como lida: ${item.title}`} onClick={(event) => {
                              event.stopPropagation();
                              markRead(item.id);
                            }} />
                        )}
                      </div>
                      <p className="workspace-notification-body wrap-break-word whitespace-pre-line">
                        {item.body}
                      </p>
                      <div className="workspace-notification-meta">
                        <span className="workspace-notification-origin">
                          <span className="workspace-notification-type">{NOTIFICATION_TYPES[type]}</span>
                          {meta.label !== NOTIFICATION_TYPES[type] && <span>{meta.label}</span>}
                          {item.createdByName && <span>{item.createdByName}</span>}
                        </span>
                        <span className="tabular-nums">{formatNotifTime(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {pendingGroupInvite(item) && item.metadata.inviteId && onOpenGroupInvite && (
                    <button type="button" className="voucher-secondary flex w-full justify-center" onClick={(event) => {
                      event.stopPropagation();
                      if (!item.isRead) markRead(item.id);
                      onOpenGroupInvite(event, item.metadata.inviteId);
                    }}>Ver convite</button>
                  )}
                  {isBlockReview && <ClientBlockReview notification={item} canReview={user?.role === 'ADMIN'} />}
                  {isBlockResult && <ClientBlockFeedback notification={item} />}
                  {isReturnBlockReview && user?.role === 'ADMIN' && effectiveRole !== 'SYSTEM' && !item.confirmedAt && (
                    <details className="grid gap-2 border-t border-current/10 pt-2 text-xs">
                      <summary className="voucher-secondary flex w-full cursor-pointer items-center justify-center gap-2">
                        <Eye size={14} aria-hidden="true" />
                        Revisar solicitação
                      </summary>
                      <p className="mt-2 font-semibold wrap-break-word">{item.metadata?.payload?.guestName} · {item.metadata?.payload?.comandaCode}</p>
                      <p className="mt-1 wrap-break-word whitespace-pre-wrap"><strong>Justificativa:</strong> {item.metadata?.payload?.reason}</p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" disabled={isDeciding} className="voucher-secondary disabled:opacity-50" onClick={(event) => {
                          event.stopPropagation();
                          clearDecideError();
                          decideApproval(item.id, 'REJECTED');
                        }}>Recusar</button>
                        <button type="button" disabled={isDeciding} className="btn-primary disabled:opacity-50" onClick={(event) => {
                          event.stopPropagation();
                          clearDecideError();
                          decideApproval(item.id, 'APPROVED');
                        }}>Aprovar remoção</button>
                      </div>
                    </details>
                  )}
                  {!isBlockReview && item.requiresConfirmation && (!isReturnBlockReview || item.confirmedAt) && (
                    <div className="pt-2 border-t border-current/10 flex items-center justify-between gap-2">
                      {item.confirmedAt ? (
                        isApproval && approvalStatus === 'REJECTED' ? (
                          <span className="text-[11px] font-bold text-danger flex items-center gap-1.5">
                            <XCircle size={14} />
                            Recusado por {item.confirmedByName} às {formatNotifTime(item.confirmedAt)}
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-success flex items-center gap-1.5">
                            <CheckCircle2 size={14} />
                            {isApproval ? 'Aprovado' : 'Confirmado'} por {item.confirmedByName} às {formatNotifTime(item.confirmedAt)}
                          </span>
                        )
                      ) : canConfirm ? (
                        isApproval ? (
                          <div className="w-full grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={isDeciding}
                              onClick={(e) => {
                                e.stopPropagation();
                                clearDecideError();
                                decideApproval(item.id, 'REJECTED');
                              }}
                              className="h-9 rounded-xl bg-danger-soft hover:bg-danger text-danger hover:text-white border border-danger/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                            >
                              {isDeciding ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                              Recusar
                            </button>
                            <button
                              type="button"
                              disabled={isDeciding}
                              onClick={(e) => {
                                e.stopPropagation();
                                clearDecideError();
                                decideApproval(item.id, 'APPROVED');
                              }}
                              className="h-9 rounded-xl bg-success hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                            >
                              {isDeciding ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                              Aprovar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isConfirming}
                            onClick={(e) => {
                              e.stopPropagation();
                              confirmNotification(item.id);
                            }}
                            className="w-full h-9 rounded-xl bg-success hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                          >
                            {isConfirming ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                            Confirmar Comprovante
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] font-semibold text-warning">
                          {isApproval ? 'Aguardando aprovação da supervisão' : 'Aguardando confirmação da supervisão'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
