import { Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCloseCurrency(value) {
  return currencyFormatter.format(Number(value) || 0);
}

function CloseValueRow({ label, value, className = '' }) {
  const formatted = formatCloseCurrency(value);
  const amount = formatted.replace('R$', '').trim();

  return (
    <div className={`close-value-row ${className}`}>
      <span>{label}</span>
      <span className="close-money tabular font-semibold">
        <span className="sr-only">{formatted}</span>
        <span className="close-money-symbol" aria-hidden="true">R$</span>
        <span aria-hidden="true">{amount}</span>
      </span>
    </div>
  );
}

export function CloseCommand({ closeLogic, id, expanded, children }) {
  const { state } = closeLogic;
  const summaryGrab = useScrollGrab();

  return (
    <section id={id} className="close-summary min-w-0" data-expanded={expanded}>
      <div {...summaryGrab} className="close-summary-content">
        <header className="close-summary-header flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">Resumo do Turno</h2>
          {state.shift?.shortCode && <span className="close-shift-chip rounded-full px-3 py-1 text-xs font-bold tabular">#{state.shift.shortCode}</span>}
        </header>

        <div className="close-ledger text-sm">
          <section className="close-ledger-group">
            <h3 className="close-rule-title">Entradas</h3>
            <CloseValueRow label="Dinheiro" value={state.totalCashDrawer} />
            <CloseValueRow label="Débito" value={state.totalDebit} />
            <CloseValueRow label="Crédito" value={state.totalCredit} />
            <CloseValueRow label="PIX" value={state.totalPix} />
          </section>

          <section className="close-ledger-group">
            <h3 className="close-rule-title">Saídas</h3>
            <CloseValueRow label={`Sangrias · ${state.sangrias.length}`} value={state.totalSangrias} />
            <CloseValueRow label={`NFs · ${state.nfs.length}`} value={state.totalNfs} />
          </section>

          <div className="close-ledger-group close-cash-totals">
            <CloseValueRow label="Espécie total movimentado" value={state.totalCashReported} className="font-semibold" />
            {state.shift?.initialBalance > 0 && (
              <CloseValueRow label="Fundo de troco inicial" value={state.shift.initialBalance} className="text-work-muted text-xs" />
            )}
          </div>
        </div>

        {state.apiError && (
          <div role="alert" className="mt-4 flex min-w-0 items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft p-3 text-sm font-semibold text-ink">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="wrap-anywhere min-w-0">{state.apiError}</span>
          </div>
        )}
      </div>

      <div className="close-total">
        <h3 className="close-rule-title">Total</h3>
        <p className="tabular text-right text-xl font-black tracking-tight wrap-anywhere">{formatCloseCurrency(state.grandTotalReported)}</p>
      </div>
      {children}
    </section>
  );
}

export function CloseFooter({ closeLogic, reviewTriggerRef, mobile = false }) {
  const { state, actions, mutations } = closeLogic;

  return (
    <footer className={mobile ? 'close-dock close-dock-mobile' : 'close-dock close-dock-desktop'}>
      <button
        type="button"
        onClick={(e) => {
          reviewTriggerRef.current = e.currentTarget;
          actions.handleClose();
        }}
        disabled={!state.shift || mutations.closeMutation.isPending}
        className="btn-primary close-primary h-12! w-full shrink-0 text-sm! disabled:cursor-not-allowed disabled:opacity-50"
      >
        {mutations.closeMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
        {mutations.closeMutation.isPending ? 'Encerrando...' : 'Encerrar turno'}
      </button>
    </footer>
  );
}
