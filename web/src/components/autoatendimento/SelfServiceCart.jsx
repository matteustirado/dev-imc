import { useDragToScroll } from '../../hooks/useDragToScroll';
import { ShoppingCart, ChevronDown, Loader2, AlertTriangle, Gift } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';
import { getClientDisplayCopy } from '../../utils/clientDisplayI18n';

export function SelfServiceCart({
  locale = 'pt',
  cartLines,
  totalItems,
  totalPrice,
  limitExceeded,
  consumptionBlocked,
  orderError,
  isCommandOpen,
  setIsCommandOpen,
  updateQty,
  onConfirm,
  isSubmitting
}) {
  const { dragProps } = useDragToScroll();
  const copy = getClientDisplayCopy(locale).selfService;

  return (
    <div className={`absolute bottom-2 left-2 right-2 sm:bottom-4 sm:left-4 sm:right-4 lg:bottom-6 lg:left-6 lg:right-6 z-40 h-[calc(100%-5rem)] sm:h-[calc(100%-120px)] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${isCommandOpen ? 'translate-y-0' : 'translate-y-[calc(100%-4rem)]'}`}>
      <div className="w-full h-full flex flex-col terminal-surface rounded-2xl shadow-[0_-10px_40px_rgba(0,0,0,0.35)] overflow-hidden">

        <button
          type="button"
          onClick={() => setIsCommandOpen(!isCommandOpen)}
          className="w-full h-16 flex items-center justify-between gap-2 px-3 sm:px-6 shrink-0 border-b border-white/10 bg-white/5 cursor-pointer hover:bg-white/10 transition-colors"
        >
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <div className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-white transition-transform duration-500 ${isCommandOpen ? 'rotate-180 bg-white/10' : 'bg-white/15'}`}>
              {isCommandOpen ? <ChevronDown size={20} /> : <ShoppingCart size={20} />}
            </div>
            <div className="flex flex-col items-start min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wide opacity-60">{copy.cartTitle}</span>
              <span className="text-sm sm:text-xl font-bold text-white tabular truncate max-w-full">
                {cartLines.length > 0 ? formatCurrency(totalPrice) : copy.cartEmptyLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {!isCommandOpen && totalItems > 0 && (
              <span className="text-[11px] font-bold text-white/60 uppercase tracking-widest mr-2 hidden md:block">
                {copy.tapToConfirm}
              </span>
            )}
            <span className="text-xs sm:text-sm font-semibold bg-white/10 px-2 sm:px-4 py-1.5 whitespace-nowrap rounded-full tabular">
              {totalItems} {totalItems === 1 ? copy.itemSingular : copy.itemPlural}
            </span>
          </div>
        </button>

        <div {...dragProps} className="terminal-scroll flex-1 overflow-y-auto p-3 sm:p-5 flex flex-col gap-3">
          {cartLines.map((line) => (
            <div key={line.productId} className="flex flex-col gap-2 terminal-card rounded-xl p-3">
              <div className="flex flex-wrap sm:flex-nowrap justify-between items-center gap-2 sm:gap-4">
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-lg font-bold text-white truncate">{line.name}</span>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-white/50">
                    <span>{formatCurrency(line.unitPrice)} {copy.each}</span>
                    {line.freeUnits > 0 && (
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <Gift size={12} /> {line.freeUnits} {copy.courtesyUnit}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 sm:gap-4 w-full sm:w-auto shrink-0">
                  <span className={`text-lg font-bold tabular-nums ${line.subtotal === 0 ? 'text-emerald-400' : 'text-white'}`}>
                    {formatCurrency(line.subtotal)}
                  </span>
                  <div className="flex items-center gap-2 bg-white/10 rounded-full p-1 border border-white/10">
                    <button type="button" onClick={() => updateQty(line.productId, -1)} className="w-12 h-12 shrink-0 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center font-bold text-xl cursor-pointer">-</button>
                    <span className="w-6 text-center text-lg font-semibold text-white">{line.qty}</span>
                    <button type="button" onClick={() => updateQty(line.productId, 1)} className="w-12 h-12 shrink-0 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-xl cursor-pointer shadow-md">+</button>
                  </div>
                </div>
              </div>

              {line.bonusQty > 0 && (
                <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-warning/15 border border-warning/30 text-warning text-xs font-bold">
                  <span>+{line.bonusQty}x {line.name} ({line.bonusLabel})</span>
                  <span className="tabular-nums">{formatCurrency(0)}</span>
                </div>
              )}
            </div>
          ))}

          {cartLines.length === 0 && (
            <div className="flex-1 flex items-center justify-center opacity-40 font-bold text-lg">
              {copy.cartEmptyPrompt}
            </div>
          )}
        </div>

        {(limitExceeded || orderError) && (
          <div className="px-3 sm:px-6 pb-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-bold text-danger bg-danger-soft border border-danger/40 px-4 py-3 rounded-xl">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{orderError || copy.limitExceededError}</span>
            </div>
          </div>
        )}

        {cartLines.length > 0 && (
          <div className="p-3 sm:p-6 border-t border-white/10 flex items-center justify-between gap-4 shrink-0">
            <span className="text-xs text-white/60 font-semibold hidden md:block">
              {copy.cartFooterNote}
            </span>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isSubmitting || limitExceeded || consumptionBlocked}
              className="terminal-primary min-h-12 w-full sm:w-auto px-4 sm:px-8 rounded-xl text-sm sm:text-base font-semibold cursor-pointer disabled:opacity-40 flex items-center gap-2 ml-auto"
            >
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : null}
              {isSubmitting ? copy.sendingToBar : copy.confirmOrderNow(formatCurrency(totalPrice))}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
