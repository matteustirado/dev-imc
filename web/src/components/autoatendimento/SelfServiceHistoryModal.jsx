import { useDragToScroll } from '../../hooks/useDragToScroll';
import { X, Receipt, Clock, CheckCircle2, Gift } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';
import { getClientDisplayCopy } from '../../utils/clientDisplayI18n';

export function SelfServiceHistoryModal({ locale = 'pt', customerTab, onClose }) {
  const { dragProps } = useDragToScroll();
  if (!customerTab) return null;

  const copy = getClientDisplayCopy(locale).selfService;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] rounded-2xl terminal-surface flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between px-3 sm:px-7 py-3 sm:py-5 border-b border-white/10 bg-white/5 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
            <div className="w-12 h-12 shrink-0 rounded-full bg-white/10 text-white flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white leading-tight">{copy.historyTitle}</h2>
              <p className="text-xs text-white/60 mt-0.5">
                {customerTab.guestName}
                {customerTab.clientUsername ? ` (@${customerTab.clientUsername})` : ''}
                {` · ${copy.codePrefix}. ${customerTab.comandaCode}`}
                {customerTab.lockerNumber ? ` · ${copy.lockerPrefix} #${customerTab.lockerNumber}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="terminal-control w-12 h-12 shrink-0 rounded-full text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div {...dragProps} className="terminal-scroll flex-1 overflow-y-auto p-3 sm:p-6 flex flex-col gap-3">
          {customerTab.freeAllowances?.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex flex-col gap-1.5">
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
                <Gift size={14} /> {copy.courtesiesAvailableTitle}
              </span>
              <div className="flex flex-wrap gap-2 mt-1">
                {customerTab.freeAllowances.map((a) => (
                  <span key={a.productId} className="text-xs font-bold text-white bg-emerald-500/20 px-3 py-1 rounded-full">
                    {a.remainingQuota}x {a.productName}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between items-center p-4 rounded-xl terminal-card">
            <span className="text-sm font-bold text-white/80">{copy.entryAndLocker}</span>
            <span className="text-base font-semibold text-white tabular-nums">{formatCurrency(customerTab.entryNet)}</span>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-white/50 px-1">{copy.consumedItemsTitle}</span>
            {customerTab.history?.length === 0 ? (
              <div className="py-10 text-center text-white/40 text-sm font-semibold border border-dashed border-white/15 rounded-2xl">
                {copy.noConsumedItems}
              </div>
            ) : (
              customerTab.history.map((item) => {
                const isPending = item.fulfillmentStatus === 'PENDING';
                return (
                  <div key={item.id} className="flex items-center justify-between gap-4 p-4 rounded-xl terminal-card">
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-bold text-white truncate">
                        {item.quantity}x {item.name}
                      </span>
                      <div className="flex items-center gap-2 mt-1">
                        {isPending ? (
                          <span className="text-[11px] font-bold text-warning flex items-center gap-1">
                            <Clock size={12} /> {copy.statusPending}
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 size={12} /> {copy.statusDelivered}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`text-base font-semibold tabular-nums shrink-0 ${item.totalPrice === 0 ? 'text-emerald-400' : 'text-white'}`}>
                      {formatCurrency(item.totalPrice)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="px-3 sm:px-7 py-3 sm:py-5 border-t border-white/10 flex items-center justify-between shrink-0">
          <div className="flex flex-col">
            <span className="text-xs uppercase tracking-wider text-white/50 font-bold">{copy.accumulatedTotal}</span>
            {customerTab.consumptionLimit?.active && (
              <span className="text-[11px] text-white/60">
                {copy.remainingLimit}: {formatCurrency(customerTab.consumptionLimit.remaining)}
              </span>
            )}
          </div>
          <span className="text-2xl font-semibold text-white tabular-nums">{formatCurrency(customerTab.tabTotal)}</span>
        </div>
      </div>
    </div>
  );
}
