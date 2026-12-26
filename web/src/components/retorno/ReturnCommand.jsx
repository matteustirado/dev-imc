import { OperationAction } from '../common/OperationLayout';
import { useState } from 'react';
import { RotateCcw, Loader2, Ticket, X, Fingerprint, Lock, Gift } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function ReturnCommand({ retorno, actionDock }) {
  const { state, actions, drags, mutations } = retorno;

  const [isEditingVoucher, setIsEditingVoucher] = useState(false);
  const [tempVoucher, setTempVoucher] = useState('');

  const handleApplyVoucher = async () => {
    if (!tempVoucher.trim()) return;
    const ok = await actions.applyVoucher(tempVoucher);
    if (ok) {
      setIsEditingVoucher(false);
      setTempVoucher('');
    }
  };

  const getButtonState = () => {
    if (mutations.launchReturnMutation.isPending) {
      return { icon: <Loader2 size={20} className="animate-spin" />, label: 'Reabrindo...' };
    }
    if (!state.selectedComanda) {
      return { icon: <RotateCcw size={20} />, label: 'Selecione a Comanda' };
    }
    if (state.nfcEnabled && !state.nfcLinked) {
      return { icon: <Fingerprint size={20} />, label: 'Vincule a NFC' };
    }
    if (!state.hasLockerSelected) {
      return { icon: <Lock size={20} />, label: 'Selecione um Armário' };
    }
    return { icon: <RotateCcw size={20} />, label: 'Confirmar Retorno' };
  };

  const btnState = getButtonState();

  return (
    <div className="operation-command">
      <div className="flex items-start justify-between mb-4 shrink-0">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Comanda</h2>
          <p className="text-xs font-bold text-sky-500 mt-0.5">
            {state.selectedComanda ? `Cód: ${state.selectedComanda.comandaCode}` : 'Aguardando Seleção'}
          </p>
        </div>
        <span className="text-xs font-semibold text-accent bg-accent-soft px-3 py-1 rounded-full tabular">
          Reentrada
        </span>
      </div>

      {state.selectedComanda && (
        <div className="flex flex-col gap-1.5 mb-2 shrink-0">
          {state.appliedVoucher ? (
            <div className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-success-soft/40 border border-success/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-success min-w-0">
                  <Ticket size={14} className="shrink-0" />
                  <span className="truncate">{state.appliedVoucher.code} · {state.appliedVoucher.effect?.badgeLabel}</span>
                </div>
                <button type="button" onClick={actions.removeVoucher} className="text-[11px] font-bold text-danger hover:underline shrink-0 cursor-pointer">
                  Remover
                </button>
              </div>
              {state.voucherFreeItems.length > 0 && (
                <div className="flex flex-col gap-0.5 pt-1 border-t border-success/20 text-[11px] text-success">
                  <span className="font-bold flex items-center gap-1">
                    <Gift size={11} /> Cortesia liberada para resgate no pedido:
                  </span>
                  <span className="opacity-85">
                    {state.voucherFreeItems.map((fi) => `${fi.quantity}x ${fi.name}`).join(', ')}
                  </span>
                </div>
              )}
            </div>
          ) : isEditingVoucher ? (
            <div className="flex flex-col gap-1.5 animate-in fade-in zoom-in-95 duration-200">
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

      <div {...drags.comandaScrollDrag.scrollProps} className="operation-command-list flex-1 overflow-y-auto no-scrollbar select-none cursor-grab active:cursor-grabbing flex flex-col gap-3 py-4 border-t border-b border-current/10 text-sm pr-0.5">

        {state.selectedComanda ? (
          <>
            <div className="flex justify-between items-center text-success shrink-0">
              <div className="flex flex-col">
                <span className="font-bold">Isenção de Entrada</span>
                <span className="text-[10px] opacity-70">Benefício de Retorno ({state.returnTimeLabel})</span>
              </div>
              <span className="tabular font-bold">R$ 0,00</span>
            </div>

            {state.selectedTier && (
              <>
                <div className="w-full h-px bg-current/10 my-1 shrink-0" />
                <div className="flex justify-between items-center shrink-0">
                  <div className="flex flex-col">
                    <span className="font-medium">
                      {state.selectedLocker
                        ? `Novo Armário #${state.selectedLocker.number} (${state.selectedTier.name})`
                        : `Novo Armário Tam. ${state.selectedTier.name}`}
                    </span>
                    <span className="text-[10px] opacity-60 mt-0.5">Anterior: Tam. {state.selectedComanda.oldLockerTierName}</span>
                  </div>
                  <span className={`tabular font-semibold ${state.lockerDiff === 0 ? 'text-success' : ''}`}>
                    {state.lockerDiff === 0 ? 'R$ 0,00' : formatCurrency(state.lockerDiff)}
                  </span>
                </div>
              </>
            )}

            {state.nfcEnabled && state.nfcLinked && state.wristbandCharge > 0 && (
              <div className="flex justify-between items-center text-warning shrink-0 pt-1">
                <div className="flex flex-col">
                  <span className="font-semibold">Nova Pulseira NFC</span>
                  <span className="text-[11px] opacity-80">Removida no checkout ao devolver</span>
                </div>
                <span className="tabular font-bold">{formatCurrency(state.wristbandCharge)}</span>
              </div>
            )}

            {state.discountAmt > 0 && (
              <div className="flex justify-between items-center text-success font-bold shrink-0 pt-1">
                <span>Desconto ({state.appliedVoucher?.code})</span>
                <span className="tabular">- {formatCurrency(state.discountAmt)}</span>
              </div>
            )}

            {state.processedAdditionals.length > 0 && (
              <div className="w-full h-px bg-current/10 my-1 shrink-0" />
            )}

            {state.processedAdditionals.map((item) => (
              <div key={item.id} className="flex justify-between items-start gap-3 shrink-0">
                <div className="min-w-0 flex-1">
                  <span className={`block font-medium ${item.isFree ? 'text-success font-bold' : ''}`}>{item.label}</span>
                  <span className="text-[11px] opacity-60">
                    Qtd: {item.qty}{item.freeQty > 0 ? ` (${item.freeQty} cortesia)` : ''}
                  </span>
                </div>
                <span className={`tabular font-bold min-w-16 text-right ${item.isFree ? 'text-success' : ''}`}>
                  {formatCurrency(item.subtotal)}
                </span>
              </div>
            ))}
          </>
        ) : (
          <div className="h-full flex items-center justify-center opacity-50 text-sm text-center px-4">
            Pesquise o código do cliente ao lado para iniciar a reabertura.
          </div>
        )}
      </div>

      <div className="shrink-0 pt-4">
        {state.apiError && (
          <div className="mb-3 text-[13px] font-semibold text-danger bg-danger-soft p-3 rounded-xl text-center animate-in fade-in">
            {state.apiError}
          </div>
        )}
        <div className="operation-total pb-3">
          <h3>Total do retorno</h3>
          <span className="text-xl font-black tabular tracking-tight">
            {state.selectedComanda ? formatCurrency(state.grandTotal) : 'R$ 0,00'}
          </span>
        </div>
        <OperationAction dock={actionDock}>
          <button data-tutorial-zone="retorno-confirm"
            type="button"
            onClick={actions.handleLaunchReturn}
            disabled={!state.canLaunch}
            className="btn-primary operation-primary w-full h-14! text-base! disabled:opacity-50"
          >
            {btnState.icon}
            {btnState.label}
          </button>
        </OperationAction>
      </div>
    </div>
  );
}