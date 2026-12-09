import { ShoppingCart, ChevronDown } from 'lucide-react';

export function FullMenuCart({ localCart, menuItems, updateQty, isCommandOpen, setIsCommandOpen, totalItems, totalPrice, formatter, handleConfirm }) {
  return (
    <div className={`absolute bottom-6 left-6 right-6 z-40 h-[calc(100%-120px)] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${isCommandOpen ? 'translate-y-0' : 'translate-y-[calc(100%-80px)]'}`}>
      <div className="w-full h-full flex flex-col surface-glass border border-white/20 rounded-3xl shadow-[0_-10px_50px_rgba(0,0,0,0.5)] bg-[#0d1410]/95 backdrop-blur-xl">
        
        <button onClick={() => setIsCommandOpen(!isCommandOpen)} className="w-full h-20 flex items-center justify-between px-8 shrink-0 border-b border-white/10 bg-white/5 cursor-pointer hover:bg-white/10 transition-colors">
          <div className="flex items-center gap-5">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white transition-transform duration-500 ${isCommandOpen ? 'rotate-180 bg-white/10' : 'bg-accent'}`}>
              {isCommandOpen ? <ChevronDown size={20} /> : <ShoppingCart size={20} />}
            </div>
            <div className="flex flex-col items-start">
              <span className="text-[13px] font-bold uppercase tracking-widest opacity-60 text-white">Seus Pedidos</span>
              <span className="text-xl font-black text-accent tabular">{totalItems > 0 ? formatter.format(totalPrice) : 'Comanda Vazia'}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            {!isCommandOpen && totalItems > 0 && (
              <span className="text-[11px] font-bold text-white/60 uppercase tracking-widest animate-pulse mr-2 hidden md:block">
                Toque para ver mais
              </span>
            )}
            <span className="text-sm font-bold bg-white/10 text-white px-4 py-1.5 rounded-full tabular">{totalItems} Itens</span>
          </div>
        </button>
        
        <div className="flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-3">
          {Object.entries(localCart).map(([id, qty]) => {
            const item = menuItems?.find(i => i.id === id);
            if (!item) return null;
            return (
              <div key={id} className="flex justify-between items-center bg-white/5 border border-white/10 rounded-2xl p-4">
                <div className="flex flex-col min-w-0">
                  <span className="text-lg font-bold text-white truncate">{item.name}</span>
                  <span className="text-sm text-white/50">{formatter.format(item.price)} cada</span>
                </div>
                <div className="flex items-center gap-6">
                  <span className="text-xl font-black text-sky-400 tabular-nums">{formatter.format(item.price * qty)}</span>
                  <div className="flex items-center gap-2 bg-white/10 rounded-full p-1 border border-white/10">
                    <button onClick={() => updateQty(id, -1)} className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center font-bold text-xl cursor-pointer">-</button>
                    <span className="w-8 text-center text-lg font-black text-white">{qty}</span>
                    <button onClick={() => updateQty(id, 1)} className="w-10 h-10 rounded-full bg-accent hover:bg-accent-hover text-white flex items-center justify-center font-bold text-xl cursor-pointer shadow-md">+</button>
                  </div>
                </div>
              </div>
            );
          })}
          {totalItems === 0 && <div className="flex-1 flex items-center justify-center opacity-40 font-bold text-lg text-white">Nenhum produto selecionado.</div>}
        </div>

        {totalItems > 0 && (
          <div className="p-6 border-t border-white/10 bg-black/40 flex justify-end shrink-0">
            <button onClick={handleConfirm} className="btn-primary h-16! px-12! rounded-2xl! text-lg shadow-xl shadow-accent-soft font-black cursor-pointer">
              Confirmar Pedido — {formatter.format(totalPrice)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}