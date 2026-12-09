import { Search, X, Plus, Minus, LayoutGrid, Gift } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

export function ConsumptionCanvas({ consumo, onOpenFullMenu }) {
  const { state, actions } = consumo;

  const safeAdditionalSearch = (state.additionalSearch || '').trim().toLowerCase();
  const filteredAdditionals = (state.additionalCatalog || []).filter((item) =>
    item.name.toLowerCase().includes(safeAdditionalSearch)
  );

  const safeConsumptionSearch = (state.consumptionSearch || '').trim().toLowerCase();
  const filteredConsumption = (state.consumptionCatalog || []).filter((item) =>
    item.name.toLowerCase().includes(safeConsumptionSearch)
  );

  const previewConsumption = filteredConsumption.slice(0, 6);
  const previewAdditionals = filteredAdditionals.slice(0, 4);

  return (
    <div className="flex flex-col gap-5 h-full overflow-y-auto no-scrollbar pr-1 pb-4">

      <div className="flex flex-col surface-solid rounded-3xl overflow-hidden shrink-0 border border-current/10">
        <div className="flex items-center justify-between p-4 border-b border-current/10 bg-current/5 min-h-18">

          <div className={`flex-col ${state.showConsumptionSearch ? 'hidden md:flex' : 'flex'}`}>
            <span className="text-sm font-bold tracking-tight">Bar & Cozinha</span>
            <span className="text-[11px] opacity-60 font-semibold uppercase tracking-wider mt-0.5">Catálogo Rápido</span>
          </div>

          <div className={`flex items-center gap-2 ${state.showConsumptionSearch ? 'w-full md:w-auto' : ''}`}>

            {!state.showConsumptionSearch && (
              <button type="button" onClick={() => actions.setShowConsumptionSearch(true)} className="md:hidden w-9 h-9 rounded-full flex items-center justify-center bg-current/5 text-ink hover:bg-current/10 transition-colors cursor-pointer">
                <Search size={15} />
              </button>
            )}

            <div className={`flex items-center bg-current/5 border border-current/10 rounded-full px-3 h-10 ${state.showConsumptionSearch ? 'flex flex-1 md:flex-initial' : 'hidden md:flex'}`}>
              <Search size={14} className="opacity-40 shrink-0" />
              <input type="text" value={state.consumptionSearch} onChange={(e) => actions.setConsumptionSearch(e.target.value)} placeholder="Buscar produto..." className="bg-transparent text-[13px] text-current outline-none w-full md:w-36 ml-2 font-semibold" autoFocus={state.showConsumptionSearch} />
              {state.consumptionSearch && <button type="button" onClick={() => actions.setConsumptionSearch('')} className="opacity-60 hover:opacity-100 ml-1 cursor-pointer p-1"><X size={12} /></button>}
            </div>

            {!state.showConsumptionSearch && (
              <button type="button" onClick={(e) => onOpenFullMenu('Bebidas', e.currentTarget.getBoundingClientRect())} className="h-10 px-3.5 rounded-full bg-accent/10 text-accent font-bold text-xs flex items-center gap-1.5 hover:bg-accent hover:text-white transition-colors cursor-pointer">
                <LayoutGrid size={13} />
                <span className="hidden md:inline">Ver Tudo</span>
              </button>
            )}

            {state.showConsumptionSearch && (
              <button type="button" onClick={() => { actions.setShowConsumptionSearch(false); actions.setConsumptionSearch(''); }} className="md:hidden w-10 h-10 flex items-center justify-center shrink-0 bg-current/5 rounded-full ml-1 text-ink cursor-pointer">
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 p-2 bg-current/5">
          {previewConsumption.map((item) => {
            const qty = state.consumptionQuantities[item.id] || 0;
            const hasImg = Boolean(item.imageBase64);
            const autoPromo = actions.getProductAutoPromo(item);
            const freeRemaining = state.freeAllowanceMap.get(item.id) || 0;
            const effectivePrice = actions.getEffectivePrice(item);

            return (
              <div key={item.id} className={`relative flex items-center justify-between p-3 rounded-2xl transition-all cursor-pointer select-none overflow-hidden min-h-18 ${qty > 0 ? 'ring-2 ring-accent shadow-md' : 'border border-transparent shadow-sm'}`} onClick={() => actions.updateConsumptionQty(item.id, 1)}>

                {hasImg ? (
                  <>
                    <img src={item.imageBase64} className="absolute inset-0 w-full h-full object-cover z-0" alt={item.name} />
                    <div className="absolute inset-0 bg-black/65 z-0 pointer-events-none" />
                  </>
                ) : (
                  <div className={`absolute inset-0 z-0 ${qty > 0 ? 'bg-accent/10' : 'bg-solid hover:bg-current/5'} border border-current/10`} />
                )}

                <div className="relative z-10 flex items-center gap-3 min-w-0 flex-1">
                  <div className="flex flex-col min-w-0 pr-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`text-[13px] md:text-[15px] font-bold truncate leading-tight ${hasImg ? 'text-white' : 'text-ink'}`}>{item.name}</span>
                      {autoPromo && (
                        <span className="px-2 py-0.5 rounded-md bg-warning text-white text-[9px] font-black uppercase shrink-0">
                          {autoPromo.badgeLabel || 'DOUBLE'}
                        </span>
                      )}
                      {freeRemaining > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[9px] font-black uppercase shrink-0 flex items-center gap-0.5">
                          <Gift size={10} /> {freeRemaining}x
                        </span>
                      )}
                    </div>
                    <span className={`text-[11px] font-semibold uppercase tracking-wider mt-0.5 ${hasImg ? 'text-white/60' : 'opacity-60'}`}>{item.category}</span>
                  </div>
                </div>

                <div className="relative z-10 flex items-center gap-3 shrink-0">
                  <span className={`text-[14px] font-bold tabular-nums ${freeRemaining > 0 ? 'text-emerald-400' : hasImg ? 'text-sky-300' : 'text-accent'}`}>
                    {freeRemaining > 0 ? 'R$ 0,00' : formatCurrency(effectivePrice)}
                  </span>

                  {qty > 0 && (
                    <div onClick={(e) => e.stopPropagation()} className={`flex items-center gap-1 border rounded-full px-1 py-1 animate-in zoom-in-95 duration-200 ${hasImg ? 'bg-white/10 backdrop-blur-md border-white/20' : 'bg-current/10 border-current/20'}`}>
                      <button type="button" onClick={() => actions.updateConsumptionQty(item.id, -1)} className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${hasImg ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-current/10 hover:bg-current/20 text-ink'}`}><Minus size={13} strokeWidth={3} /></button>
                      <span className={`text-[14px] font-black tabular min-w-6 text-center leading-none ${hasImg ? 'text-white' : 'text-ink'}`}>{qty}</span>
                      <button type="button" onClick={() => actions.updateConsumptionQty(item.id, 1)} className="w-7 h-7 rounded-full bg-accent hover:bg-accent-hover text-white flex items-center justify-center cursor-pointer transition-colors shadow-sm"><Plus size={13} strokeWidth={3} /></button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {previewConsumption.length === 0 && (
            <div className="text-center p-6 text-xs opacity-60 font-semibold">Nenhum produto encontrado.</div>
          )}
        </div>
      </div>

      <div className="flex flex-col surface-solid rounded-3xl overflow-hidden shrink-0 border border-current/10">
        <div className="flex items-center justify-between p-4 border-b border-current/10 bg-current/5 min-h-18">

          <div className={`flex-col ${state.showAdditionalSearch ? 'hidden md:flex' : 'flex'}`}>
            <span className="text-sm font-bold tracking-tight">Adicionais de Uso</span>
            <span className="text-[11px] opacity-60 font-semibold uppercase tracking-wider mt-0.5">Chapelaria & Kits</span>
          </div>

          <div className={`flex items-center gap-2 ${state.showAdditionalSearch ? 'w-full md:w-auto' : ''}`}>

            {!state.showAdditionalSearch && (
              <button type="button" onClick={() => actions.setShowAdditionalSearch(true)} className="md:hidden w-9 h-9 rounded-full flex items-center justify-center bg-current/5 text-ink hover:bg-current/10 transition-colors cursor-pointer">
                <Search size={15} />
              </button>
            )}

            <div className={`flex items-center bg-current/5 border border-current/10 rounded-full px-3 h-10 ${state.showAdditionalSearch ? 'flex flex-1 md:flex-initial' : 'hidden md:flex'}`}>
              <Search size={14} className="opacity-40 shrink-0" />
              <input type="text" value={state.additionalSearch} onChange={(e) => actions.setAdditionalSearch(e.target.value)} placeholder="Buscar adicional..." className="bg-transparent text-[13px] text-current outline-none w-full md:w-36 ml-2 font-semibold" autoFocus={state.showAdditionalSearch} />
              {state.additionalSearch && <button type="button" onClick={() => actions.setAdditionalSearch('')} className="opacity-60 hover:opacity-100 ml-1 cursor-pointer p-1"><X size={12} /></button>}
            </div>

            {!state.showAdditionalSearch && (
              <button type="button" onClick={(e) => onOpenFullMenu('Adicionais', e.currentTarget.getBoundingClientRect())} className="h-10 px-3.5 rounded-full bg-accent/10 text-accent font-bold text-xs flex items-center gap-1.5 hover:bg-accent hover:text-white transition-colors cursor-pointer">
                <LayoutGrid size={13} />
                <span className="hidden md:inline">Ver Tudo</span>
              </button>
            )}

            {state.showAdditionalSearch && (
              <button type="button" onClick={() => { actions.setShowAdditionalSearch(false); actions.setAdditionalSearch(''); }} className="md:hidden w-10 h-10 flex items-center justify-center shrink-0 bg-current/5 rounded-full ml-1 text-ink cursor-pointer">
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 p-2 bg-current/5">
          {previewAdditionals.map((item) => {
            const qty = state.additionalQuantities[item.id] || 0;
            const hasImg = Boolean(item.imageBase64);
            const freeRemaining = state.freeAllowanceMap.get(item.id) || 0;
            const effectivePrice = actions.getEffectivePrice(item);

            return (
              <div key={item.id} className={`relative flex items-center justify-between p-3 rounded-2xl transition-all cursor-pointer select-none overflow-hidden min-h-18 ${qty > 0 ? 'ring-2 ring-accent shadow-md' : 'border border-transparent shadow-sm'}`} onClick={() => actions.updateAdditionalQty(item.id, 1)}>

                {hasImg ? (
                  <>
                    <img src={item.imageBase64} className="absolute inset-0 w-full h-full object-cover z-0" alt={item.name} />
                    <div className="absolute inset-0 bg-black/65 z-0 pointer-events-none" />
                  </>
                ) : (
                  <div className={`absolute inset-0 z-0 ${qty > 0 ? 'bg-accent/10' : 'bg-solid hover:bg-current/5'} border border-current/10`} />
                )}

                <div className="relative z-10 flex items-center gap-3 min-w-0 flex-1">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className={`text-[13px] md:text-[15px] font-bold truncate leading-tight ${hasImg ? 'text-white' : 'text-ink'}`}>{item.name}</span>
                    <span className={`text-[10px] uppercase tracking-wider opacity-50 font-semibold mt-0.5 ${hasImg ? 'text-white/60' : ''}`}>{item.category || 'Uso Interno'}</span>
                  </div>
                </div>

                <div className="relative z-10 flex items-center gap-3 shrink-0">
                  <span className={`text-[14px] font-bold tabular-nums ${freeRemaining > 0 ? 'text-emerald-400' : hasImg ? 'text-sky-300' : 'text-accent'}`}>
                    {freeRemaining > 0 ? 'Cortesia' : formatCurrency(effectivePrice)}
                  </span>

                  {qty > 0 && (
                    <div onClick={(e) => e.stopPropagation()} className={`flex items-center gap-1 border rounded-full px-1 py-1 animate-in zoom-in-95 duration-200 ${hasImg ? 'bg-white/10 backdrop-blur-md border-white/20' : 'bg-current/10 border-current/20'}`}>
                      <button type="button" onClick={() => actions.updateAdditionalQty(item.id, -1)} className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${hasImg ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-current/10 hover:bg-current/20 text-ink'}`}><Minus size={13} strokeWidth={3} /></button>
                      <span className={`text-[14px] font-black tabular min-w-6 text-center leading-none ${hasImg ? 'text-white' : 'text-ink'}`}>{qty}</span>
                      <button type="button" onClick={() => actions.updateAdditionalQty(item.id, 1)} className="w-7 h-7 rounded-full bg-accent hover:bg-accent-hover text-white flex items-center justify-center cursor-pointer transition-colors shadow-sm"><Plus size={13} strokeWidth={3} /></button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {previewAdditionals.length === 0 && (
            <div className="text-center p-6 text-xs opacity-60 font-semibold">Nenhum adicional encontrado.</div>
          )}
        </div>
      </div>

    </div>
  );
}