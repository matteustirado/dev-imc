import { useState, useRef, useEffect } from 'react';
import {
  Fingerprint,
  CreditCard,
  Banknote,
  QrCode,
  Trash2,
  Receipt,
  Plus,
  PlusCircle,
  Check,
  CheckCircle2,
  X,
  ChevronDown,
  Loader2,
  Smartphone,
  Percent,
  Clock,
  Send
} from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

function sanitizeNonNegativeDecimal(raw) {
  const normalized = String(raw ?? '').replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  if (parts.length <= 1) return normalized;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function CheckoutCanvas({ checkout }) {
  const { state, actions } = checkout;

  const [showMixed, setShowMixed] = useState(false);
  const [mixedAmount, setMixedAmount] = useState('');
  const [mixedMethod, setMixedMethod] = useState('PIX');
  const [discountReason, setDiscountReason] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const paymentOptions = ['PIX', 'Crédito', 'Débito', 'Dinheiro', 'Desconto'];

  const dropdownRef = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const addPaymentMethod = (methodLabel, specificAmount = null) => {
    const amountToAdd = specificAmount !== null ? specificAmount : state.remaining;
    if (amountToAdd <= 0) return;
    actions.setPaymentMethods((prev) => [...prev, { id: Date.now() + Math.random(), method: methodLabel, amount: amountToAdd }]);
  };

  const handleMixedSubmit = async () => {
    const val = parseFloat(sanitizeNonNegativeDecimal(mixedAmount));
    if (Number.isNaN(val) || val <= 0) return;

    if (mixedMethod === 'Desconto') {
      const res = await actions.requestOrApplyManualDiscount(val, discountReason);
      if (res?.ok) {
        setMixedAmount('');
        setDiscountReason('');
        if (res.applied && state.remaining - val <= 0.001) {
          setShowMixed(false);
        }
      }
      return;
    }

    if (val <= state.remaining + 0.001) {
      addPaymentMethod(mixedMethod, Number(val.toFixed(2)));
      setMixedAmount('');
      if (state.remaining - val <= 0.001) setShowMixed(false);
    }
  };

  const getGridColsClass = (length) => {
    if (length >= 5) return 'grid-cols-3';
    if (length >= 3) return 'grid-cols-2';
    return 'grid-cols-1';
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.pageY - listRef.current.offsetTop;
    drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const y = e.pageY - listRef.current.offsetTop;
    const walk = (y - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleOptionClick = (method, e) => {
    if (drag.current.dragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setMixedMethod(method);
    setIsDropdownOpen(false);
  };

  const isDiscountMode = mixedMethod === 'Desconto';

  return (
    <div className="flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar pr-1">

      <div className="flex flex-col gap-2 shrink-0">
        <div className="grid grid-cols-2 gap-3">

          {state.linkedWristbands.map((wb) => {
            const isReturned = Boolean(state.wristbandReturnStatus?.[wb.checkInId]);

            return (
              <div
                key={wb.checkInId}
                className="min-h-17 col-span-1 p-3 rounded-2xl border-2 border-success/70 bg-success-soft flex items-center gap-2.5 shrink-0"
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-success text-white shadow-sm">
                  <Fingerprint size={20} />
                </div>

                <div className="min-w-0 text-left flex-1">
                  <strong className="text-sm block truncate text-ink">{wb.guestName}</strong>
                  <span className="text-[11px] opacity-70 block truncate">
                    Cód: {wb.comandaCode}{wb.lockerNumber ? ` · Arm. #${wb.lockerNumber}` : ''}
                  </span>
                </div>

                {wb.hasDepositFee && (
                  <button
                    type="button"
                    onClick={() => actions.toggleWristbandReturned(wb.checkInId)}
                    className={`h-8 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors border ${
                      isReturned
                        ? 'bg-success text-white border-success'
                        : 'bg-sky-500/15 text-sky-400 border-sky-400/40 hover:bg-sky-500 hover:text-white'
                    }`}
                    title={isReturned ? 'Pulseira marcada como devolvida (clique para desfazer)' : 'Confirmar devolução da pulseira física'}
                  >
                    <CheckCircle2 size={13} />
                    <span>{isReturned ? 'Devolvida' : 'Devolver'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => actions.handleRemoveWristband(wb.checkInId)}
                  className="w-8 h-8 rounded-xl bg-current/10 hover:bg-danger text-ink-muted hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  title={`Remover comanda ${wb.comandaCode} do checkout`}
                  aria-label={`Remover comanda ${wb.comandaCode} do checkout`}
                >
                  <X size={15} strokeWidth={2.5} />
                </button>
              </div>
            );
          })}

          {state.linkedWristbands.length < 4 && (
            <div className={`h-17 flex bg-current/5 border border-dashed border-current/20 rounded-2xl focus-within:border-accent focus-within:border-solid transition-all overflow-hidden p-1.5 gap-1.5 ${state.linkedWristbands.length === 0 ? 'col-span-2' : 'col-span-1'}`}>
              {state.nfcEnabled && (
                <button
                  type="button"
                  onClick={actions.handleToggleNfcScan}
                  disabled={state.isLookingUp}
                  className={`flex-1 rounded-xl flex items-center justify-center gap-2 px-3 cursor-pointer transition-colors min-w-0 ${
                    state.nfcReader.isScanning
                      ? 'bg-accent text-white animate-pulse'
                      : 'bg-current/5 hover:bg-current/10'
                  }`}
                >
                  <div className="shrink-0">
                    {state.isLookingUp ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : state.nfcReader.isScanning && state.nfcReader.supportsWebNfc ? (
                      <Smartphone size={16} />
                    ) : (
                      <Plus size={16} className={state.nfcReader.isScanning ? '' : 'opacity-50'} />
                    )}
                  </div>
                  <strong className="text-xs truncate">
                    {state.nfcReader.isScanning
                      ? 'Aproxime NFC...'
                      : state.linkedWristbands.length === 0
                        ? 'Ler Pulseira NFC'
                        : 'Ler NFC'}
                  </strong>
                </button>
              )}

              <div className={`flex bg-current/10 rounded-xl border border-transparent focus-within:border-accent overflow-hidden shrink-0 ${
                !state.nfcEnabled
                  ? 'flex-1'
                  : state.linkedWristbands.length === 0
                    ? 'w-52'
                    : 'w-32'
              }`}>
                <input
                  type="text"
                  placeholder="CÓD. / ARMÁRIO"
                  value={state.searchCode}
                  onChange={(e) => actions.setSearchCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && actions.handleSearchComanda()}
                  maxLength={12}
                  className="w-full h-full text-center bg-transparent text-current text-xs font-bold uppercase outline-none px-2 placeholder:opacity-40"
                />
                <button
                  type="button"
                  onClick={actions.handleSearchComanda}
                  disabled={!state.searchCode.trim() || state.isLookingUp}
                  className="px-3 bg-accent/20 hover:bg-accent text-accent hover:text-white transition-colors cursor-pointer disabled:opacity-30 flex items-center justify-center"
                >
                  {state.isLookingUp ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} strokeWidth={3} />}
                </button>
              </div>
            </div>
          )}

        </div>

        {(state.lookupError || state.nfcReader.readerError) && (
          <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3.5 py-2.5 rounded-xl">
            {state.lookupError || state.nfcReader.readerError}
          </div>
        )}
      </div>

      <div className={`flex flex-col gap-2 shrink-0 transition-opacity duration-300 ${state.linkedWristbands.length === 0 ? 'opacity-30 pointer-events-none' : ''}`}>
        <label className="text-xs font-semibold opacity-60 flex items-center gap-2"><Receipt size={14} /> CPF na Nota (Opcional)</label>
        <div className="relative">
          <input
            type="text"
            value={state.cpf}
            onChange={(e) => actions.handleCpfChange(e.target.value)}
            placeholder="000.000.000-00"
            className={`pos-input h-14! rounded-2xl! px-5 text-base! font-semibold tabular-nums transition-colors ${
              state.cpfIsValid === true ? 'border-success! bg-success-soft!' :
              state.cpfIsValid === false ? 'border-danger! bg-danger-soft!' :
              ''
            }`}
          />
          {state.cpfIsValid === true && <Check size={18} className="absolute right-5 top-4.5 text-success" />}
          {state.cpfIsValid === false && <X size={18} className="absolute right-5 top-4.5 text-danger" />}
        </div>
      </div>

      <div className={`flex flex-col surface-solid rounded-2xl p-5 shrink-0 transition-opacity duration-300 ${state.linkedWristbands.length === 0 ? 'opacity-30 pointer-events-none' : ''}`}>
        <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><CreditCard size={16} className="text-accent" /> Pagamento</h3>

        {showMixed ? (
          <div className="flex flex-col gap-3 mb-5 p-4 rounded-xl bg-current/5 border border-current/15 animate-in fade-in">
            <div className="flex justify-between items-center text-sm font-semibold">
              <span>Pagamento Misto</span>
              <button type="button" onClick={() => setShowMixed(false)} className="opacity-40 hover:opacity-100 cursor-pointer"><X size={16} /></button>
            </div>

            <div className="flex gap-2 relative">
              <div className="relative" ref={dropdownRef}>
                <button type="button" onClick={() => setIsDropdownOpen(!isDropdownOpen)} className={`w-32 h-12 rounded-xl bg-solid-card border px-3 text-[13px] font-bold outline-none flex items-center justify-between cursor-pointer transition-colors ${isDropdownOpen ? 'border-accent bg-solid-panel' : 'border-solid-border-strong hover:border-ink/30'}`}>
                  <span>{mixedMethod}</span>
                  <ChevronDown size={14} className={`transition-transform duration-200 ${isDropdownOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
                </button>

                {isDropdownOpen && (
                  <div
                    ref={listRef}
                    onPointerDown={handlePointerDown}
                    onPointerLeave={handlePointerLeave}
                    onPointerUp={handlePointerUp}
                    onPointerMove={handlePointerMove}
                    className="dropdown-content no-scrollbar"
                  >
                    {paymentOptions.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={(e) => handleOptionClick(m, e)}
                        className={`dropdown-item ${mixedMethod === m ? 'active' : ''}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <input
                type="text"
                inputMode="decimal"
                value={mixedAmount}
                onChange={(e) => setMixedAmount(sanitizeNonNegativeDecimal(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleMixedSubmit()}
                placeholder={isDiscountMode ? 'Desconto (R$)' : 'Valor (R$)'}
                className="pos-input flex-1 h-12! rounded-xl! px-4 text-[13px] font-bold tabular-nums"
              />

              <button
                type="button"
                onClick={handleMixedSubmit}
                disabled={!mixedAmount || (isDiscountMode && state.isRequestingDiscount)}
                title={isDiscountMode && !state.isManager ? 'Solicitar aprovação de desconto' : 'Adicionar'}
                className={`h-12 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95 disabled:opacity-40 disabled:shadow-none disabled:bg-current/10 disabled:text-current/40 ${
                  isDiscountMode && !state.isManager
                    ? 'px-4 bg-warning text-white hover:brightness-110 text-xs font-bold'
                    : 'w-12 bg-success text-white hover:brightness-110'
                }`}
              >
                {isDiscountMode && state.isRequestingDiscount ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : isDiscountMode && !state.isManager ? (
                  <>
                    <Send size={14} />
                    <span>Solicitar</span>
                  </>
                ) : (
                  <Check size={20} strokeWidth={3} />
                )}
              </button>
            </div>

            {isDiscountMode && (
              <div className="flex flex-col gap-1.5">
                <input
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleMixedSubmit()}
                  placeholder="Motivo do desconto (ex: insatisfação com item consumido)..."
                  maxLength={200}
                  className="pos-input h-10! rounded-xl! px-3.5 text-xs font-semibold"
                />
                {!state.isManager && (
                  <span className="text-[11px] font-semibold text-warning px-1">
                    Será enviada uma solicitação para Supervisor/Gerente online aprovar ou recusar.
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2 mb-4">
            <button type="button" onClick={() => addPaymentMethod('PIX')} disabled={state.remaining <= 0} className="p-2 rounded-xl bg-current/5 border border-current/10 hover:border-current/20 flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-30"><QrCode size={18} className="text-emerald-500" /><span className="text-[11px] font-bold">PIX</span></button>
            <button type="button" onClick={() => addPaymentMethod('Crédito')} disabled={state.remaining <= 0} className="p-2 rounded-xl bg-current/5 border border-current/10 hover:border-current/20 flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-30"><CreditCard size={18} className="text-sky-500" /><span className="text-[11px] font-bold">Crédito</span></button>
            <button type="button" onClick={() => addPaymentMethod('Débito')} disabled={state.remaining <= 0} className="p-2 rounded-xl bg-current/5 border border-current/10 hover:border-current/20 flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-30"><CreditCard size={18} className="text-indigo-500" /><span className="text-[11px] font-bold">Débito</span></button>
            <button type="button" onClick={() => addPaymentMethod('Dinheiro')} disabled={state.remaining <= 0} className="p-2 rounded-xl bg-current/5 border border-current/10 hover:border-current/20 flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-30"><Banknote size={18} className="text-emerald-500" /><span className="text-[11px] font-bold">Dinheiro</span></button>
            <button type="button" onClick={() => setShowMixed(true)} disabled={state.remaining <= 0} className="p-2 rounded-xl bg-current/5 border border-current/20 hover:bg-current/10 flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-30"><PlusCircle size={18} className="text-accent" /><span className="text-[11px] font-bold">Misto</span></button>
          </div>
        )}

        {state.pendingDiscounts.length > 0 && (
          <div className="flex flex-col gap-2 mb-3">
            {state.pendingDiscounts.map((pd) => (
              <div
                key={pd.approvalId}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-warning-soft/50 border border-warning/40"
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-warning flex items-center gap-1.5">
                    <Clock size={13} className="animate-pulse shrink-0" />
                    Desconto aguardando aprovação
                  </span>
                  {pd.reason && (
                    <span className="text-[11px] opacity-70 truncate mt-0.5">{pd.reason}</span>
                  )}
                </div>
                <span className="text-sm font-black text-warning tabular-nums shrink-0">
                  - {formatCurrency(pd.amount)}
                </span>
              </div>
            ))}
          </div>
        )}

        {state.manualDiscounts.length > 0 && (
          <div className="flex flex-col gap-2 mb-3">
            {state.manualDiscounts.map((md) => (
              <div
                key={md.id}
                className="flex justify-between items-center bg-success-soft/45 border border-success/35 p-3 rounded-xl gap-2 min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Percent size={14} className="text-success shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-success truncate">
                      Desconto {md.approvalId ? `aprovado (${md.approvedByName})` : 'aplicado'}
                    </span>
                    {md.reason && (
                      <span className="text-[11px] opacity-70 truncate">{md.reason}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-sm font-bold text-success tabular-nums">
                    - {formatCurrency(md.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => actions.handleRemoveManualDiscount(md.id)}
                    className="w-7 h-7 rounded-full bg-current/5 hover:bg-danger-soft hover:text-danger flex items-center justify-center cursor-pointer transition-colors"
                    title="Remover desconto"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {state.displayedPaymentMethods.length > 0 && (
          <div className={`grid gap-2 ${getGridColsClass(state.displayedPaymentMethods.length)}`}>
            {state.displayedPaymentMethods.map((pm) => (
              <div key={pm.id} className="flex justify-between items-center bg-current/5 border border-current/10 p-3 rounded-xl min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-bold truncate">{pm.method}</span>
                  {pm.isGrouped && <span className="text-[9px] font-bold bg-current/10 opacity-70 px-1.5 py-0.5 rounded-md">{pm.count}x</span>}
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-sm font-bold text-success tabular-nums">{formatCurrency(pm.amount)}</span>
                  <button type="button" onClick={() => actions.handleRemovePayment(pm.ids)} className="w-7 h-7 rounded-full bg-current/5 hover:bg-danger-soft hover:text-danger flex items-center justify-center cursor-pointer transition-colors">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
