import { ShoppingCart, ChevronDown, Loader2, AlertTriangle, Gift } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function SelfServiceCart({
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
  return (
    <div className={`absolute bottom-6 left-6 right-6 z-40 h-[calc(100%-120px)] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${isCommandOpen ? 'translate-y-0' : 'translate-y-[calc(100%-80px)]'}`}>
      <div className="w-full h-full flex flex-col surface-glass border border-white/20 rounded-3xl shadow-[0_-10px_50px_rgba(0,0,0,0.5)] bg-[#0d1410]/95 backdrop-blur-xl overflow-hidden">

        <button
          type="button"
          onClick={() => setIsCommandOpen(!isCommandOpen)}
          className="w-full h-20 flex items-center justify-between px-8 shrink-0 border-b border-white/10 bg-white/5 cursor-pointer hover:bg-white/10 transition-colors"
        >
          <div className="flex items-center gap-5">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white transition-transform duration-500 ${isCommandOpen ? 'rotate-180 bg-white/10' : 'bg-accent'}`}>
              {isCommandOpen ? <ChevronDown size={20} /> : <ShoppingCart size={20} />}
            </div>
            <div className="flex flex-col items-start">
              <span className="text-[13px] font-bold uppercase tracking-widest opacity-60">Pedido Atual</span>
              <span className="text-xl font-black text-accent tabular">
                {cartLines.length > 0 ? formatCurrency(totalPrice) : 'Nenhum item selecionado'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {!isCommandOpen && totalItems > 0 && (
              <span className="text-[11px] font-bold text-white/60 uppercase tracking-widest animate-pulse mr-2 hidden md:block">
                Toque para confirmar
              </span>
            )}
            <span className="text-sm font-bold bg-white/10 px-4 py-1.5 rounded-full tabular">
              {totalItems} {totalItems === 1 ? 'Item' : 'Itens'}
            </span>
          </div>
        </button>

        <div className="flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-3">
          {cartLines.map((line) => (
            <div key={line.productId} className="flex flex-col gap-2 bg-white/5 border border-white/10 rounded-2xl p-4">
              <div className="flex justify-between items-center gap-4">
                <div className="flex flex-col min-w-0">
                  <span className="text-lg font-bold text-white truncate">{line.name}</span>
                  <div className="flex items-center gap-2 text-sm text-white/50">
                    <span>{formatCurrency(line.unitPrice)} cada</span>
                    {line.freeUnits > 0 && (
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <Gift size={12} /> {line.freeUnits} cortesia
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-6 shrink-0">
                  <span className={`text-xl font-black tabular-nums ${line.subtotal === 0 ? 'text-emerald-400' : 'text-sky-400'}`}>
                    {formatCurrency(line.subtotal)}
                  </span>
                  <div className="flex items-center gap-2 bg-white/10 rounded-full p-1 border border-white/10">
                    <button type="button" onClick={() => updateQty(line.productId, -1)} className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center font-bold text-xl cursor-pointer">-</button>
                    <span className="w-8 text-center text-lg font-black text-white">{line.qty}</span>
                    <button type="button" onClick={() => updateQty(line.productId, 1)} className="w-10 h-10 rounded-full bg-accent hover:bg-accent-hover text-white flex items-center justify-center font-bold text-xl cursor-pointer shadow-md">+</button>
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
              Selecione itens no cardápio para pedir agora.
            </div>
          )}
        </div>

        {(limitExceeded || orderError) && (
          <div className="px-6 pb-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-bold text-danger bg-danger-soft border border-danger/40 px-4 py-3 rounded-xl">
              <AlertTriangle size={15} className="shrink-0" />
              <span>
                {orderError || 'Este pedido ultrapassa o limite de consumo disponível na sua comanda. Procure a recepção.'}
              </span>
            </div>
          </div>
        )}

        {cartLines.length > 0 && (
          <div className="p-6 border-t border-white/10 bg-black/40 flex items-center justify-between gap-4 shrink-0">
            <span className="text-xs text-white/60 font-semibold hidden md:block">
              Seu pedido será enviado imediatamente ao balcão/barman para retirada.
            </span>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isSubmitting || limitExceeded || consumptionBlocked}
              className="btn-primary h-16! px-10! rounded-2xl! text-lg shadow-xl shadow-accent-soft font-black cursor-pointer disabled:opacity-40 flex items-center gap-2 ml-auto"
            >
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : null}
              {isSubmitting ? 'Enviando ao Bar...' : `Confirmar e Pedir Agora — ${formatCurrency(totalPrice)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}