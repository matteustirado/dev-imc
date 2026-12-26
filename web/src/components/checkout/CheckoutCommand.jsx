import { OperationAction } from '../common/OperationLayout';
import { useState } from 'react';
import { groupMusicRequests } from './groupMusicRequests';
import {
  Printer,
  Loader2,
  Ticket,
  X,
  ChevronUp,
  ChevronDown,
  Trash2,
  CheckCircle2,
  Fingerprint,
  Clock,
  Send
} from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function CheckoutCommand({ checkout, actionDock }) {
  const { state, actions, drags, mutations } = checkout;

  const [isEditingVoucher, setIsEditingVoucher] = useState(false);
  const [tempVoucher, setTempVoucher] = useState('');
  const [showPaymentDetails, setShowPaymentDetails] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [expandedMusic, setExpandedMusic] = useState({});
  const displayItems = groupMusicRequests(state.items, state.pendingVoids, state.approvedVoids).flatMap((item) =>
    item.musicGroup && expandedMusic[item.uid] ? [item, ...item.requests] : [item]
  );

  const handleRemoveAndCheckOverlay = (id) => {
    actions.handleRemovePayment(id);
    if (state.paymentMethods.length <= 1) {
      setShowPaymentDetails(false);
    }
  };

  const handleApplyVoucher = async () => {
    if (!tempVoucher.trim()) return;
    const ok = await actions.applyVoucher(tempVoucher);
    if (ok) {
      setIsEditingVoucher(false);
      setTempVoucher('');
    }
  };

  const handleConfirmVoid = async () => {
    const ok = await actions.confirmVoidDraft(voidReason);
    if (ok) {
      setVoidReason('');
    }
  };

  const subtitleText = state.items.length === 0
    ? 'Vincule uma comanda para iniciar o fechamento'
    : state.isManager
      ? state.hasNfcDepositItems
        ? 'Confirme a devolução da pulseira ou toque em um item para estornar'
        : 'Toque em um item da lista caso precise estornar'
      : 'Toque em um item para solicitar estorno ao Supervisor/Gerente';

  return (
    <div className="operation-command">
      <div className="flex items-start justify-between mb-3 shrink-0 gap-2">
        <div className="min-w-0">
          <h2 data-tutorial-zone="checkout-extrato" className="text-lg font-bold tracking-tight">Extrato da Conta</h2>
          <p className="text-xs opacity-60 leading-snug">{subtitleText}</p>
        </div>
        <span className="text-xs font-semibold text-accent bg-accent-soft px-3 py-1 rounded-full tabular shrink-0">
          {state.items.filter((i) => !i.isCanceled).length} {state.items.filter((i) => !i.isCanceled).length === 1 ? 'item' : 'itens'}
        </span>
      </div>

      {state.linkedWristbands.length > 0 && (
        <div data-tutorial-zone="checkout-voucher" className="flex flex-col gap-1.5 mb-2 shrink-0">
          {state.appliedVoucher ? (
            <button
              type="button"
              onClick={actions.removeVoucher}
              className="text-[13px] font-semibold text-success hover:text-danger flex items-center gap-1.5 w-fit cursor-pointer transition-colors pb-1"
            >
              <Ticket size={14} /> Voucher {state.appliedVoucher.code} aplicado <span className="underline opacity-60 ml-1 text-xs">Remover</span>
            </button>
          ) : isEditingVoucher ? (
            <div className="flex flex-col gap-1.5 animate-in fade-in zoom-in-95 duration-200 pb-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tempVoucher}
                  onChange={(e) => setTempVoucher(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleApplyVoucher(); } }}
                  placeholder="Código do voucher..."
                  className="pos-input h-9! rounded-xl! px-4! text-xs font-semibold uppercase"
                  autoFocus
                />
                <button
                  type="button"
                  disabled={state.isValidatingVoucher || !tempVoucher.trim()}
                  onClick={handleApplyVoucher}
                  className="h-9 px-4 rounded-xl bg-accent text-white text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center"
                >
                  {state.isValidatingVoucher ? <Loader2 size={14} className="animate-spin" /> : 'Aplicar'}
                </button>
                <button
                  type="button"
                  onClick={() => { setIsEditingVoucher(false); setTempVoucher(''); }}
                  className="h-9 px-3 rounded-xl bg-current/10 hover:bg-current/20 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              {state.voucherError && (
                <span className="text-[11px] font-bold text-danger px-1">{state.voucherError}</span>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingVoucher(true)}
              className="text-[13px] font-semibold text-accent hover:text-accent-hover hover:underline flex items-center gap-1.5 w-fit cursor-pointer transition-colors pb-1"
            >
              <Ticket size={14} /> Adicionar voucher
            </button>
          )}
        </div>
      )}

      {state.voidDraft && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="mb-2.5 p-3 rounded-2xl bg-warning-soft/55 border border-warning/40 flex flex-col gap-2 shrink-0 animate-in fade-in duration-150"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs font-bold text-warning block">
                Solicitar estorno ao Supervisor / Gerente
              </span>
              <span className="text-[11px] opacity-80 block truncate mt-0.5">
                {state.voidDraft.label} · {formatCurrency(state.voidDraft.amount)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setVoidReason('');
                actions.cancelVoidDraft();
              }}
              className="w-6 h-6 rounded-full bg-current/10 hover:bg-current/20 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X size={12} />
            </button>
          </div>

          <input
            type="text"
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleConfirmVoid();
              }
            }}
            placeholder="Motivo do estorno (opcional)..."
            maxLength={200}
            className="pos-input h-9! rounded-xl! px-3 text-xs font-semibold"
            autoFocus
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setVoidReason('');
                actions.cancelVoidDraft();
              }}
              className="flex-1 h-8 rounded-xl bg-solid-card border border-solid-border text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={state.isRequestingVoid}
              onClick={handleConfirmVoid}
              className="flex-1 h-8 rounded-xl bg-warning text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-50"
            >
              {state.isRequestingVoid ? <Loader2 size={13} className="animate-spin" /> : <Send size={12} />}
              <span>Solicitar</span>
            </button>
          </div>
        </div>
      )}

      <div className="operation-extract border-t border-b border-current/10">

        <div hidden={showPaymentDetails} {...drags.commandScrollDrag.scrollProps} className={`operation-extract-items overflow-y-auto no-scrollbar select-none cursor-grab active:cursor-grabbing flex flex-col gap-3 py-4 pr-0.5 transition-opacity duration-300 ${showPaymentDetails ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          {state.items.length === 0 ? (
            <div className="h-full flex items-center justify-center opacity-50 text-sm text-center">Aguardando comandas...</div>
          ) : (
            <>
              {displayItems.map((item) => {
                if (item.musicGroup) {
                  const expanded = Boolean(expandedMusic[item.uid]);
                  return (
                    <button key={item.uid} type="button" aria-expanded={expanded} onClick={() => setExpandedMusic((prev) => ({ ...prev, [item.uid]: !expanded }))} className="flex justify-between items-start gap-3 text-left p-1.5 -mx-1.5 rounded-lg hover:bg-current/5 cursor-pointer">
                      <div className="min-w-0 flex-1">
                        <span className={`block font-medium ${item.subtotal === 0 ? 'text-success' : ''}`}>{item.label}{state.linkedWristbands.length > 1 ? ` · ${item.comandaCode}` : ''}</span>
                        <span className="text-[11px] opacity-60">Qtd: {item.qty}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <strong className={`tabular pt-0.5 ${item.subtotal === 0 ? 'text-success' : ''}`}>{formatCurrency(item.subtotal)}</strong>
                        <ChevronDown size={14} className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'} />
                      </div>
                    </button>
                  );
                }
                const isNfc = item.id === 'base-nfc';
                const isExtraDay = item.id === 'base-entry-extra';
                const targetKey = item.orderItemId || item.id;
                const vKey = `${item.checkInId}:${targetKey}`;
                const pendingVoid = state.pendingVoids?.[vKey];
                const approvedVoid = state.approvedVoids?.[vKey];

                if (isNfc) {
                  return (
                    <div
                      key={item.uid}
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-colors ${
                        item.isCanceled
                          ? 'bg-success-soft/50 border-success/30'
                          : 'bg-sky-500/10 border-sky-500/30'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className={`block text-sm font-bold truncate ${item.isCanceled ? 'text-success' : 'text-sky-500'}`}>
                          {item.label}{item.comandaCode ? ` · ${item.comandaCode}` : ''}
                        </span>
                        <span className="text-[11px] opacity-70 block">
                          {item.isCanceled ? 'Devolvida — caução isenta' : `Caução: ${formatCurrency(item.subtotal)}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => actions.toggleItemRemoval(item.uid)}
                        className={`h-8 px-3 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                          item.isCanceled
                            ? 'bg-success text-white hover:brightness-110'
                            : 'bg-sky-500 text-white hover:brightness-110'
                        }`}
                      >
                        {item.isCanceled ? <CheckCircle2 size={13} /> : <Fingerprint size={13} />}
                        <span>{item.isCanceled ? 'Devolvida' : 'Marcar devolvida'}</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.uid}
                    onClick={() => actions.toggleItemRemoval(item.uid)}
                    className={`flex justify-between items-start gap-3 p-1.5 -mx-1.5 rounded-lg transition-colors cursor-pointer hover:bg-current/5 group ${
                      item.isCanceled
                        ? 'opacity-45'
                        : pendingVoid
                          ? 'bg-warning-soft/35 border border-warning/35 px-2 mx-0'
                          : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 flex items-center">
                      <div className="flex-1 min-w-0">
                        <span className={`block font-medium transition-all ${item.isCanceled ? 'line-through opacity-60' : isExtraDay ? 'text-purple-500 font-bold' : item.isFree ? 'text-success' : 'group-hover:opacity-100'}`}>
                          {item.label}
                        </span>
                        {pendingVoid ? (
                          <span className="text-[11px] font-bold text-warning flex items-center gap-1 mt-0.5">
                            <Clock size={11} className="animate-pulse shrink-0" />
                            Aguardando aprovação de estorno
                          </span>
                        ) : item.isCanceled ? (
                          <span className="text-[11px] opacity-70">
                            {approvedVoid
                              ? `Estorno aprovado por ${approvedVoid.approvedByName} (toque para restaurar)`
                              : 'Estornado (toque para restaurar)'}
                          </span>
                        ) : (
                          <span className="text-[11px] opacity-60">
                            Qtd: {item.qty}{isExtraDay ? ' (Diária Automática)' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`tabular font-bold min-w-16 text-right pt-0.5 transition-all ${item.isCanceled ? 'line-through opacity-60' : isExtraDay ? 'text-purple-500' : item.isFree ? 'text-success' : 'group-hover:opacity-100'}`}>
                      {formatCurrency(item.subtotal)}
                    </span>
                  </div>
                );
              })}

              {(state.voucherDiscountAmt > 0 || state.manualDiscountAmt > 0) && (
                <>
                  <div className="w-full h-px bg-current/10 my-1 shrink-0" />
                  <div className="flex flex-col gap-1.5 text-success font-bold shrink-0 pt-1 px-1.5">
                    {state.voucherDiscountAmt > 0 && (
                      <div className="flex justify-between w-full text-xs">
                        <span>Voucher ({state.appliedVoucher?.code})</span>
                        <span className="tabular">- {formatCurrency(state.voucherDiscountAmt)}</span>
                      </div>
                    )}
                    {state.manualDiscountAmt > 0 && (
                      <div className="flex justify-between w-full text-xs">
                        <span>Desconto{state.manualDiscounts.some((d) => d.approvalId) ? ' (Aprovado)' : ''}</span>
                        <span className="tabular">- {formatCurrency(state.manualDiscountAmt)}</span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div hidden={!showPaymentDetails} className={`operation-extract-payments flex flex-col py-3 px-1 transition-all duration-300 border-y border-current/5 ${showPaymentDetails ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8 pointer-events-none'}`}>
          <div className="flex items-center justify-between mb-3 shrink-0 px-2 border-b border-current/10 pb-3">
            <div className="flex flex-col">
              <span className="text-[13px] font-bold uppercase tracking-wider">Detalhes do Recebimento</span>
              <span className="text-[11px] font-medium opacity-60 mt-0.5">Lista de transações individuais</span>
            </div>
            <button type="button" onClick={() => setShowPaymentDetails(false)} className="w-8 h-8 rounded-full bg-current/5 hover:bg-current/10 flex items-center justify-center transition-colors cursor-pointer"><X size={15} /></button>
          </div>

          <div {...drags.paymentsDrag.scrollProps} className="flex-1 overflow-y-auto no-scrollbar select-none cursor-grab active:cursor-grabbing flex flex-col gap-2 pb-2 px-2">
            {state.paymentMethods.map((pm) => (
              <div key={pm.id} className="flex justify-between items-center bg-current/5 border border-current/10 p-3 rounded-xl hover:border-current/20 hover:bg-current/10 transition-all group">
                <span className="text-sm font-bold flex items-center gap-1.5">
                  {pm.method}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold text-success tabular">{formatCurrency(pm.amount)}</span>
                  <button type="button" onClick={() => handleRemoveAndCheckOverlay(pm.id)} className="w-7 h-7 rounded-full bg-current/5 hover:bg-danger-soft hover:text-danger flex items-center justify-center opacity-60 cursor-pointer transition-colors group-hover:opacity-100">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      <div className="shrink-0 pt-4 flex flex-col gap-2.5">
        {state.approvalFeedback && (
          <div className="text-xs font-bold text-success bg-success-soft border border-success/30 p-3 rounded-xl flex items-center justify-between gap-2">
            <span>{state.approvalFeedback}</span>
            <button
              type="button"
              onClick={actions.clearApprovalFeedback}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {state.apiError && (
          <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 p-3 rounded-xl text-center">
            {state.apiError}
          </div>
        )}

        <div className="flex items-center justify-between opacity-80">
          <span className="text-sm font-medium">Subtotal</span>
          <span className="text-base font-bold tabular">{formatCurrency(state.grandTotal + state.discountAmt)}</span>
        </div>
        <div className="operation-total">
          <h3 data-tutorial-zone="checkout-total">Total a pagar</h3>
          <span className="text-xl font-black tabular">{formatCurrency(state.grandTotal)}</span>
        </div>

        {state.totalPaid > 0 && (
          <button
            type="button"
            onClick={() => setShowPaymentDetails(!showPaymentDetails)}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border mt-1 animate-in fade-in zoom-in-95 duration-200 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] ${state.remaining > 0 ? 'bg-warning-soft border-warning text-warning' : state.change > 0 ? 'bg-success-soft border-success text-success' : 'bg-current/5 border-current/10'}`}
          >
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">{state.remaining > 0 ? 'Falta Pagar' : state.change > 0 ? 'Troco a Devolver' : 'Conta Paga'}</span>
                <ChevronUp size={12} className={`transition-transform duration-300 opacity-60 ${showPaymentDetails ? 'rotate-180' : ''}`} />
              </div>
              <span className="text-[10px] font-semibold opacity-70 mt-0.5">Recebido: {formatCurrency(state.totalPaid)}</span>
            </div>
            <span className="text-xl font-black tabular leading-none">{formatCurrency(state.remaining > 0 ? state.remaining : state.change)}</span>
          </button>
        )}

        <OperationAction dock={actionDock}>
          <button data-tutorial-zone="checkout-confirm" type="button" onClick={actions.handleCheckout} disabled={!state.isFullyPaid || mutations.checkoutMutation.isPending} className="btn-primary operation-primary w-full h-14! text-sm! mt-1.5 disabled:opacity-50">
            {mutations.checkoutMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Printer size={18} />}
            {mutations.checkoutMutation.isPending ? 'Finalizando...' : state.linkedWristbands.length === 0 ? 'Aguardando Comandas' : !state.isFullyPaid ? `Falta ${formatCurrency(state.remaining)}` : 'Finalizar & Imprimir'}
          </button>
        </OperationAction>
      </div>
    </div>
  );
}
