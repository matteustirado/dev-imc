import { KeyRound, ShieldOff, ShieldCheck, Trash2, Copy, Check } from 'lucide-react';

export function ClientActionDialogs({
  activeClient,
  passwordDialog,
  onClosePassword,
  customPassword,
  setCustomPassword,
  generatedPassword,
  copiedPass,
  onCopyPassword,
  onConfirmPasswordReset,
  isResetPending,
  blockDialog,
  onCloseBlock,
  blockReasonDraft,
  setBlockReasonDraft,
  onConfirmBlock,
  isBlockPending,
  deleteDialog,
  onCloseDelete,
  deleteReasonDraft,
  setDeleteReasonDraft,
  deleteConfirmUsername,
  setDeleteConfirmUsername,
  onConfirmDelete,
  isDeletePending
}) {
  if (!activeClient) return null;

  return (
    <>
      {passwordDialog && (
        <div
          className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={onClosePassword}
        >
          <form
            onSubmit={onConfirmPasswordReset}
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
                    onClick={onCopyPassword}
                    className="h-9 px-3 rounded-xl bg-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedPass ? <Check size={14} /> : <Copy size={14} />}
                    {copiedPass ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onClosePassword}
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
                    onClick={onClosePassword}
                    className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isResetPending || (customPassword.trim().length > 0 && customPassword.trim().length < 6)}
                    className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isResetPending ? 'Redefinindo...' : 'Confirmar Reset'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {blockDialog && (
        <div
          className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={onCloseBlock}
        >
          <form
            onSubmit={onConfirmBlock}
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
                onClick={onCloseBlock}
                className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isBlockPending}
                className={`flex-1 h-11 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                  activeClient.isBlocked ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-warning hover:brightness-110'
                }`}
              >
                {isBlockPending
                  ? 'Salvando...'
                  : activeClient.isBlocked
                    ? 'Desbloquear'
                    : 'Confirmar Bloqueio'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteDialog && (
        <div
          className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={onCloseDelete}
        >
          <form
            onSubmit={onConfirmDelete}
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
                onClick={onCloseDelete}
                className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  isDeletePending ||
                  deleteConfirmUsername.trim().replace(/^@+/, '').toLowerCase() !== activeClient.username.toLowerCase()
                }
                className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                {isDeletePending ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
