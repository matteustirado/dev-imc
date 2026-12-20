import { OperationAction } from '../common/OperationLayout';
import { useEffect, useState } from 'react';
import {
  Ticket,
  User,
  Fingerprint,
  Lock,
  ChevronRight,
  ChevronDown,
  Loader2,
  X,
  Users,
  Gift,
  Info,
  Sparkles
} from 'lucide-react';
import { formatCurrency } from './useCheckIn';

const APPLIES_TO_LABEL = {
  ENTRY: 'Entrada',
  LOCKER: 'Armário',
  CONSUMPTION: 'Consumo',
  TOTAL: 'Conta Total'
};

export function CheckInCommand({ checkIn, actionDock }) {
  const { state, actions, drags, mutations } = checkIn;

  const [isEditingVoucher, setIsEditingVoucher] = useState(false);
  const [tempVoucher, setTempVoucher] = useState('');
  const [isVoucherDescOpen, setIsVoucherDescOpen] = useState(false);
  const [consumedIds, setConsumedIds] = useState(new Set());

  const appliedVoucherKey = state.appliedVoucher
    ? `${state.appliedVoucher.id || ''}:${state.appliedVoucher.code || ''}`
    : '';
  const hasVoucherDescription = Boolean(state.appliedVoucher?.description);

  useEffect(() => {
    setIsVoucherDescOpen(Boolean(appliedVoucherKey && hasVoucherDescription));
  }, [appliedVoucherKey, hasVoucherDescription]);

  const toggleConsumed = (id) => {
    setConsumedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApplyVoucher = async () => {
    if (!tempVoucher.trim()) return;
    const ok = await actions.applyVoucher(tempVoucher);
    if (ok) {
      setIsEditingVoucher(false);
      setTempVoucher('');
    }
  };

  const totalItemsCount =
    (state.isGuestActive && state.comandaCode ? 1 : 0) +
    (state.selectedTier ? 1 : 0) +
    (state.nfcEnabled && state.nfcLinked && state.wristbandCharge > 0 ? 1 : 0) +
    state.processedAdditionals.reduce((sum, i) => sum + i.qty, 0);

  const getLaunchButtonState = () => {
    if (mutations.launchMutation.isPending) {
      return { icon: <Loader2 size={20} className="animate-spin" />, label: 'Processando...' };
    }
    if (!state.isGuestActive) {
      return { icon: <User size={20} />, label: 'Informe o Nome' };
    }
    if (state.isPreparing || !state.comandaCode) {
      return { icon: <Loader2 size={20} className="animate-spin" />, label: 'Gerando Comanda...' };
    }
    if (state.nfcEnabled && !state.nfcLinked) {
      return { icon: <Fingerprint size={20} />, label: 'Vincule a NFC' };
    }
    if (!state.hasLockerSelected) {
      return { icon: <Lock size={20} />, label: 'Selecione um Armário' };
    }
    if (state.requiresCompanionName && !state.companionName.trim()) {
      return { icon: <Users size={20} />, label: 'Informe o Acompanhante' };
    }
    return { icon: <ChevronRight size={20} />, label: 'Lançar Check-in' };
  };

  const btnState = getLaunchButtonState();
  const voucherDisplayLabel = state.appliedVoucher?.code || state.appliedVoucher?.name || 'Voucher';
  const voucherAppliesLabel = APPLIES_TO_LABEL[state.appliedVoucher?.voucher?.appliesTo] || 'Entrada';

  return (
    <div className="operation-command">
      <div className="flex items-start justify-between mb-4 shrink-0">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Comanda</h2>
          {state.isGuestActive ? (
            <p className="text-xs font-bold text-sky-500 mt-0.5 tabular">
              {state.isPreparing ? 'Gerando código...' : `Cód: ${state.comandaCode}`}
            </p>
          ) : (
            <p className="text-xs opacity-50 mt-0.5">Aguardando nome do cliente</p>
          )}
        </div>
        <span className="text-xs font-semibold text-accent bg-accent-soft px-3 py-1 rounded-full tabular">
          {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'itens'}
        </span>
      </div>

      {state.isGuestActive && (
        <div className="flex flex-col gap-2 mb-2 shrink-0">
          {state.appliedVoucher ? (
            <div className="flex flex-col gap-2 p-3 rounded-2xl bg-success-soft/40 border border-success/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-success min-w-0">
                  {state.appliedVoucher.criteriaLabel ? (
                    <Sparkles size={14} className="shrink-0" />
                  ) : (
                    <Ticket size={14} className="shrink-0" />
                  )}
                  <span className="truncate">
                    {voucherDisplayLabel} · {state.appliedVoucher.effect?.badgeLabel}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsVoucherDescOpen((prev) => !prev)}
                    aria-expanded={isVoucherDescOpen}
                    title={isVoucherDescOpen ? 'Recolher descrição do voucher' : 'Expandir descrição do voucher'}
                    className="h-6 px-2 rounded-lg bg-success/15 hover:bg-success/25 text-success text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Info size={11} />
                    <span>{isVoucherDescOpen ? 'Recuar' : 'Detalhes'}</span>
                    <ChevronDown
                      size={11}
                      className={`transition-transform duration-200 ${isVoucherDescOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={actions.removeVoucher}
                    className="text-[11px] font-bold text-danger hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                </div>
              </div>

              {isVoucherDescOpen && (
                <div className="rounded-xl bg-solid-card/90 border border-success/25 px-3 py-2.5 text-[11px] leading-relaxed text-ink animate-in fade-in slide-in-from-top-1 duration-150 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    <span className="truncate">{state.appliedVoucher.name}</span>
                    <span className="shrink-0 text-success">{voucherAppliesLabel}</span>
                  </div>
                  {state.appliedVoucher.criteriaLabel && (
                    <span className="text-[10px] font-bold text-accent">
                      Critério: {state.appliedVoucher.criteriaLabel}
                    </span>
                  )}
                  <p className="text-ink/85 whitespace-pre-line">
                    {state.appliedVoucher.description || 'Nenhuma observação adicional cadastrada para este voucher.'}
                  </p>
                </div>
              )}

              {state.voucherFreeItems.length > 0 && (
                <div className="flex flex-col gap-1 pt-1 border-t border-success/20 text-[11px] text-success">
                  <span className="font-bold flex items-center gap-1">
                    <Gift size={11} /> Cortesia liberada para resgate no pedido:
                  </span>
                  <span className="opacity-85">
                    {state.voucherFreeItems.map((fi) => `${fi.quantity}x ${fi.name}`).join(', ')}
                  </span>
                </div>
              )}

              {state.requiresCompanionName && (
                <div className="flex flex-col gap-1 pt-1">
                  <label className="text-[10px] font-bold uppercase text-ink-muted flex items-center gap-1">
                    <Users size={11} /> Nome do Acompanhante (Voucher Filho)
                  </label>
                  <input
                    type="text"
                    value={state.companionName}
                    onChange={(e) => actions.setCompanionName(e.target.value)}
                    placeholder="Nome da 2ª pessoa..."
                    className="pos-input h-9! rounded-xl! px-3! text-xs font-semibold bg-solid-card!"
                  />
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
                  placeholder="Ex: DUPLA, VIP..."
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

      <div {...drags.comandaScrollDrag.scrollProps} className="operation-command-list flex-1 overflow-y-auto no-scrollbar select-none cursor-grab active:cursor-grabbing flex flex-col gap-2 py-4 border-t border-b border-current/10 text-sm pr-0.5">
        {totalItemsCount === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center opacity-40 px-4">
            <span className="text-sm font-semibold">Comanda zerada</span>
            <span className="text-xs mt-1">Informe o nome do cliente e selecione um armário para iniciar.</span>
          </div>
        ) : (
          <>
            {state.isGuestActive && state.comandaCode && (
              <div className="flex justify-between items-start shrink-0 p-1.5 -mx-1.5">
                <div className="flex flex-col">
                  <span className="font-medium">Entrada</span>
                  {state.priceRuleLabel && (
                    <span className="text-[10px] opacity-60">{state.priceRuleLabel}</span>
                  )}
                </div>
                <span className="tabular font-semibold">{formatCurrency(state.entryPrice)}</span>
              </div>
            )}

            {state.selectedTier && (
              <div className="flex justify-between items-center shrink-0 p-1.5 -mx-1.5">
                <div className="flex flex-col">
                  <span className="font-medium">
                    {state.selectedLocker
                      ? `Armário #${state.selectedLocker.number} (${state.selectedTier.name})`
                      : `Armário Tam. ${state.selectedTier.name}`}
                  </span>
                  {!state.selectedLocker && (
                    <span className="text-[10px] opacity-60">Alocação automática</span>
                  )}
                </div>
                <span className="tabular font-semibold">{formatCurrency(state.lockerPrice)}</span>
              </div>
            )}

            {state.nfcEnabled && state.nfcLinked && state.wristbandCharge > 0 && (
              <div className="flex justify-between items-center text-warning shrink-0 p-1.5 -mx-1.5">
                <div className="flex flex-col">
                  <span className="font-semibold">Pulseira NFC</span>
                  <span className="text-[11px] opacity-80">Removida no checkout ao devolver</span>
                </div>
                <span className="tabular font-bold">{formatCurrency(state.wristbandCharge)}</span>
              </div>
            )}

            {state.discountAmt > 0 && (
              <div className="flex justify-between items-center text-success font-bold shrink-0 p-1.5 -mx-1.5">
                <span className="truncate pr-2">Desconto ({voucherDisplayLabel})</span>
                <span className="tabular shrink-0">- {formatCurrency(state.discountAmt)}</span>
              </div>
            )}

            {state.processedAdditionals.length > 0 && (
              <div className="w-full h-px bg-current/10 my-2 shrink-0" />
            )}

            {state.processedAdditionals.map((item) => {
              const isConsumed = consumedIds.has(item.id);
              return (
                <div key={item.id} onClick={() => toggleConsumed(item.id)} className="flex justify-between items-start gap-3 shrink-0 p-1.5 -mx-1.5 rounded-lg cursor-pointer hover:bg-current/5 transition-colors">
                  <div className="min-w-0 flex-1">
                    <span className={`block transition-colors ${isConsumed ? 'text-ink-muted opacity-60 font-medium' : item.isFree ? 'text-success font-bold' : 'text-sky-500 font-bold'}`}>
                      {item.label}
                    </span>
                    <span className={`text-[11px] opacity-60 ${isConsumed ? 'line-through' : ''}`}>
                      Qtd: {item.qty}{item.freeQty > 0 ? ` (${item.freeQty} cortesia)` : ''}
                    </span>
                  </div>
                  <span className={`tabular font-bold min-w-16 text-right transition-colors ${isConsumed ? 'text-ink-muted opacity-60' : item.isFree ? 'text-success' : 'text-sky-500'}`}>
                    {formatCurrency(item.subtotal)}
                  </span>
                </div>
              );
            })}
          </>
        )}
      </div>

      <div className="shrink-0 pt-3">
        {state.apiError && (
          <div className="mb-3 text-[13px] font-semibold text-danger bg-danger-soft p-3 rounded-xl text-center animate-in fade-in">
            {state.apiError}
          </div>
        )}
        <div className="operation-total pb-3">
          <h3>Total estimado</h3>
          <span className="text-xl font-black tabular tracking-tight">
            {formatCurrency(state.grandTotal)}
          </span>
        </div>
        <OperationAction dock={actionDock}>
          <button
            type="button"
            onClick={actions.handleLaunch}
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
