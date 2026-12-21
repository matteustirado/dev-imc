import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  Eye,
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

function getCategoryMeta(category) {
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

export function NotificationPopover({ isOpen, onClose }) {
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const canConfirm = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(effectiveRole);

  const {
    notifications,
    totalUnread,
    pendingConfirmations,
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
    if (activeTab === 'UNREAD') return notifications.filter((n) => !n.isRead);
    if (activeTab === 'PENDING') return notifications.filter((n) => n.requiresConfirmation && !n.confirmedAt);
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
        className="fixed top-20 right-4 md:right-6 w-[calc(100vw-32px)] max-w-md max-h-[calc(100vh-140px)] surface-glass-card rounded-3xl border border-solid-border-strong shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
      >
        <div className="px-5 py-4 border-b border-current/10 bg-current/5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Bell size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink leading-tight">Notificações</h2>
              <span className="text-[11px] opacity-65">
                {totalUnread > 0 ? `${totalUnread} não lida(s)` : 'Tudo em dia'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {totalUnread > 0 && (
              <button
                type="button"
                disabled={isMarkingAll}
                onClick={markAllRead}
                className="h-8 px-2.5 rounded-lg bg-current/5 hover:bg-current/10 border border-current/10 text-[11px] font-bold text-ink-muted hover:text-ink flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40"
                title="Marcar todas como lidas"
              >
                <CheckCheck size={13} /> Ler todas
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-current/5 hover:bg-current/10 flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer transition-colors"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-current/10 bg-current/5 flex items-center gap-2 shrink-0">
          {[
            { id: 'ALL', label: `Todas (${notifications.length})` },
            { id: 'UNREAD', label: `Não lidas (${totalUnread})` },
            { id: 'PENDING', label: `Pendências (${pendingConfirmations})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 h-8 rounded-xl text-[11px] font-semibold transition-all cursor-pointer border ${
                activeTab === tab.id
                  ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                  : 'bg-current/5 border-current/10 text-ink-muted hover:text-ink hover:border-current/25'
              }`}
            >
              {tab.label}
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
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div
          ref={listScrollRef}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onPointerMove={handlePointerMove}
          className="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-2 min-h-0 cursor-grab active:cursor-grabbing select-none"
        >
          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 size={22} className="animate-spin text-accent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-xs font-semibold opacity-60">
              Nenhuma notificação nesta aba.
            </div>
          ) : (
            filtered.map((item) => {
              const meta = getCategoryMeta(item.category);
              const Icon = meta.icon;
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
                  className={`rounded-2xl p-3.5 border transition-colors flex flex-col gap-2.5 cursor-pointer shrink-0 ${
                    !item.isRead
                      ? 'bg-current/10 border-current/20'
                      : 'bg-current/5 border-current/10 hover:bg-current/10'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.color}`}>
                      <Icon size={16} />
                    </div>

                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-xs font-bold text-ink truncate">{item.title}</strong>
                        {!item.isRead && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
                      </div>
                      <p className="text-[12px] opacity-80 mt-1 leading-snug wrap-break-word whitespace-pre-line">
                        {item.body}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] font-semibold opacity-60">
                        <span>{meta.label} · {item.createdByName}</span>
                        <span className="tabular-nums">{formatNotifTime(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>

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
