import {
  Loader2,
  ShieldOff,
  ShieldCheck,
  KeyRound,
  Trash2,
  Save,
  Ticket,
  Calendar,
  AlertTriangle,
  AtSign,
  Phone,
  Mail
} from 'lucide-react';
import { formatCurrency, useDragScroll } from '../checkin/useCheckIn';
import {
  formatClientDate,
  formatClientDateTime,
  maskCpfInput
} from './useClients';

export function ClientDetailPanel({
  activeClient,
  clientDetail,
  isLoadingDetail,
  detailTab,
  setDetailTab,
  isEditing,
  setIsEditing,
  editForm,
  setEditForm,
  onStartEdit,
  onSaveEdit,
  isSavingEdit,
  onOpenPasswordReset,
  onOpenBlockDialog,
  onOpenDeleteDialog
}) {
  const detailScrollDrag = useDragScroll('y');

  if (!activeClient) return null;

  return (
    <div
      {...detailScrollDrag.scrollProps}
      className="surface-solid rounded-3xl border border-solid-border-strong p-5 flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar shadow-lg select-none cursor-grab active:cursor-grabbing"
    >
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
          onClick={onOpenPasswordReset}
          className="h-10 px-3 rounded-xl bg-solid-panel border border-solid-border-strong hover:border-accent text-ink text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <KeyRound size={14} className="text-accent shrink-0" />
          <span className="truncate">Reset Senha</span>
        </button>
        <button
          type="button"
          onClick={onOpenBlockDialog}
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
          onClick={onOpenDeleteDialog}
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
            onClick={onStartEdit}
            className="btn-primary h-10! rounded-xl! text-xs! font-bold w-full cursor-pointer mt-1"
          >
            Alterar Dados Críticos / Contato
          </button>
        </div>
      )}

      {detailTab === 'DATA' && isEditing && editForm && (
        <form onSubmit={onSaveEdit} className="flex flex-col gap-3">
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
              disabled={isSavingEdit}
              className="flex-1 btn-primary h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSavingEdit ? (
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
  );
}
