import { X, AlertTriangle, Package } from 'lucide-react';

export function MenuProductDetails({ item, onClose }) {
  const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  if (!item) return null;

  const getIngredientImage = (ingredientName) => {
    if (item.ingredientImages?.[ingredientName]) {
      return item.ingredientImages[ingredientName];
    }
    const normalized = String(ingredientName || '').trim().toLowerCase();
    const matchedComp = (item.stockComponents || []).find(
      (c) => c.imageBase64 && String(c.name || '').trim().toLowerCase() === normalized
    );
    return matchedComp?.imageBase64 || null;
  };

  return (
    <div
      className="absolute inset-0 z-60 flex items-center justify-center p-8 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[65vh] rounded-4xl shadow-2xl flex overflow-hidden relative border border-solid-border-strong bg-black"
        onClick={(e) => e.stopPropagation()}
      >
        {item.imageBase64 ? (
          <img src={item.imageBase64} alt={item.name} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-solid-panel text-ink/20 font-black text-4xl">
            SEM FOTO
          </div>
        )}

        <div className="absolute inset-0 bg-linear-to-r from-transparent via-black/40 to-black/95 pointer-events-none z-10"></div>
        <div className="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-transparent pointer-events-none z-10"></div>

        <button
          type="button"
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-full bg-white/10 hover:bg-danger hover:text-white border border-white/20 flex items-center justify-center transition-colors cursor-pointer z-30 text-white backdrop-blur-md"
        >
          <X size={18} strokeWidth={2.5} />
        </button>

        {item.allergyAlert && (
          <div className="absolute bottom-6 left-8 w-[45%] flex items-end gap-2 text-warning z-20 pointer-events-none">
            <AlertTriangle size={20} strokeWidth={3} className="shrink-0 mb-0.5" />
            <span className="text-[14px] font-bold leading-snug text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              {item.allergyAlert}
            </span>
          </div>
        )}

        <div className="absolute right-0 top-0 bottom-0 w-full md:w-[50%] lg:w-[45%] flex flex-col z-20 text-white pt-20 px-8 pb-8 overflow-y-auto no-scrollbar mask-[linear-gradient(to_bottom,transparent_0%,black_15%,black_85%,transparent_100%)]">

          <div className="py-6 flex flex-col">
            <div className="flex flex-col gap-1 mb-6 shrink-0">
              <h2 className="text-4xl font-black tracking-tight leading-none drop-shadow-lg">{item.name}</h2>
              <span className="text-2xl font-bold text-accent tabular-nums drop-shadow-md">{formatter.format(item.price)}</span>
            </div>

            {item.description && (
              <div className="mb-6 shrink-0">
                <p className="text-[14px] font-semibold leading-relaxed text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                  {item.description}
                </p>
              </div>
            )}

            {item.ingredients && item.ingredients.length > 0 && (
              <div className="flex flex-col gap-3">
                {item.ingredients.map((ing, idx) => {
                  const ingImage = getIngredientImage(ing);
                  return (
                    <div key={idx} className="flex items-center gap-3 bg-white/5 hover:bg-white/10 p-2 rounded-2xl border border-white/10 transition-colors backdrop-blur-sm shadow-lg">
                      <div className="w-12 h-12 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center shrink-0 shadow-inner overflow-hidden text-white/35">
                        {ingImage ? (
                          <img src={ingImage} alt={ing} className="w-full h-full object-cover" />
                        ) : (
                          <Package size={16} />
                        )}
                      </div>
                      <span className="text-sm font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">{ing}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}