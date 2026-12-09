import { AlertTriangle } from 'lucide-react';

export function MenuProductCard({ item, qty, updateQty, setDetailItem, formatter }) {
  const isSelected = qty > 0;

  return (
    <div className="flex flex-col gap-2">
      <div 
        onClick={() => { if (item.isAvailable && !isSelected) updateQty(item.id, 1); }}
        className={`group relative rounded-2xl md:rounded-[20px] overflow-hidden flex flex-row md:flex-col items-center md:items-stretch h-24 md:h-auto md:aspect-video cursor-pointer transition-all duration-300 bg-solid-panel border border-solid-border-strong ${
          isSelected 
            ? 'ring-2 ring-accent shadow-lg shadow-accent-soft transform scale-[0.98]' 
            : 'hover:scale-[1.02] hover:shadow-xl shadow-sm'
        }`}
      >
        <div className="w-24 md:w-full h-full md:h-full relative shrink-0">
          {item.imageBase64 ? (
            <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center opacity-30 font-bold text-xl text-ink bg-current/5">IMG</div>
          )}
          
          <div className="hidden md:block absolute inset-0 bg-linear-to-t from-black/90 via-black/20 to-transparent pointer-events-none"></div>

          {item.allergyAlert && (
            <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-warning/95 backdrop-blur-sm text-white px-2 py-1 rounded-lg shadow-lg z-10" title="Possui Alerta de Alergia">
              <AlertTriangle size={13} strokeWidth={3} />
            </div>
          )}
          {!item.isAvailable && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center z-10">
              <span className="px-3 py-1 rounded-full bg-danger text-white text-[10px] font-bold uppercase tracking-wider shadow-lg border border-danger/20">Esgotado</span>
            </div>
          )}
        </div>

        <div className="flex-1 flex flex-col justify-center px-4 md:absolute md:bottom-4 md:right-4 md:items-end md:text-right pointer-events-none">
          <h3 className="text-[14px] md:text-[16px] font-bold md:text-white leading-tight md:drop-shadow-md truncate w-full md:w-auto">{item.name}</h3>
          <span className="text-[14px] md:text-[18px] font-black tabular-nums md:drop-shadow-md mt-0.5 text-accent md:text-white">{formatter.format(item.price)}</span>
          {item.vipPrice && (
            <span className="text-[10px] font-bold text-emerald-500 md:text-emerald-400 uppercase tracking-widest mt-0.5 md:drop-shadow-md">
              VIP {formatter.format(item.vipPrice)}
            </span>
          )}
        </div>

        {isSelected && (
          <div 
            className="absolute top-1/2 -translate-y-1/2 right-3 md:top-4 md:right-4 md:translate-y-0 flex items-center gap-2 bg-white/95 border border-slate-200 shadow-xl rounded-full p-1 z-10" 
            onClick={(e) => e.stopPropagation()}
          >
            <button onClick={() => updateQty(item.id, -1)} className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-lg leading-none pb-0.5 transition-colors cursor-pointer">-</button>
            <span className="w-4 text-center text-[14px] font-black text-slate-900 leading-none">{qty}</span>
            <button onClick={() => updateQty(item.id, 1)} className="w-7 h-7 rounded-full bg-accent hover:bg-accent-hover text-white flex items-center justify-center font-bold text-lg leading-none pb-0.5 transition-colors shadow-md shadow-accent-soft cursor-pointer">+</button>
          </div>
        )}
      </div>

      <div className="hidden md:flex flex-col px-1">
        <button 
          type="button"
          onClick={(e) => { e.stopPropagation(); setDetailItem(item); }} 
          className="text-[11px] font-bold text-ink-muted hover:text-accent transition-colors w-fit cursor-pointer uppercase tracking-wider mt-1"
        >
          Ver detalhes
        </button>
      </div>
    </div>
  );
}