import { useEffect } from 'react';
import { X, BookOpen, Layers, UtensilsCrossed, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';

export function BarRecipeModal({ item, onClose, onDeliver, isDelivering }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  if (!item) return null;

  const { recipe } = item;
  const hasStockComponents = recipe?.stockComponents?.length > 0;
  const hasIngredients = recipe?.ingredients?.length > 0;
  const hasPrepMethod = Boolean(recipe?.preparationMethod?.trim());

  return (
    <div
      className="fixed inset-0 z-60 bg-black/75 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] rounded-4xl surface-solid border border-solid-border-strong flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between px-7 py-5 border-b border-solid-border bg-solid-panel shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            {item.imageBase64 ? (
              <img
                src={item.imageBase64}
                alt={item.productName}
                className="w-14 h-14 rounded-2xl object-cover border border-solid-border-strong shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <BookOpen size={24} />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-accent text-white text-xs font-black tabular-nums">
                  {item.quantity}x
                </span>
                <h2 className="text-xl font-black text-ink truncate">{item.productName}</h2>
              </div>
              <p className="text-xs text-ink-muted mt-1 truncate">
                Cliente: <strong className="text-ink">{item.guestName}</strong> · Comanda{' '}
                <strong className="text-sky-500 uppercase">{item.comandaCode}</strong>
                {item.lockerNumber ? ` · Armário #${item.lockerNumber}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-solid-card hover:bg-solid-border border border-solid-border text-ink flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar p-7 flex flex-col gap-5">
          {item.note && (
            <div className="p-4 rounded-2xl bg-accent-soft/30 border border-accent/30 text-xs font-bold text-ink">
              Observação do pedido: {item.note}
            </div>
          )}

          {item.allergyAlert && (
            <div className="p-4 rounded-2xl bg-warning-soft border border-warning/40 text-warning text-xs font-bold flex items-start gap-2.5">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>Alerta de alergia: {item.allergyAlert}</span>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
              <Layers size={14} className="text-accent" /> Medidas da Ficha Técnica (por 1 unidade)
            </h3>

            {hasStockComponents ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {recipe.stockComponents.map((comp) => (
                  <div
                    key={comp.id}
                    className="flex items-center justify-between px-4 py-3 rounded-2xl bg-solid-panel border border-solid-border-strong"
                  >
                    <span className="text-sm font-bold text-ink truncate pr-2">{comp.name}</span>
                    <span className="text-sm font-black text-accent tabular-nums shrink-0">
                      {comp.quantity.toLocaleString('pt-BR')} {comp.unit}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-solid-panel border border-dashed border-solid-border-strong text-xs text-ink-muted">
                Nenhuma medida de ficha técnica vinculada a este produto.
              </div>
            )}
          </div>

          {hasIngredients && (
            <div className="flex flex-col gap-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <UtensilsCrossed size={14} className="text-accent" /> Ingredientes
              </h3>
              <div className="flex flex-wrap gap-2">
                {recipe.ingredients.map((ing, idx) => (
                  <span
                    key={`${ing}-${idx}`}
                    className="px-3.5 py-1.5 rounded-xl bg-solid-card border border-solid-border-strong text-xs font-bold text-ink"
                  >
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
              <BookOpen size={14} className="text-accent" /> Modo de Preparo
            </h3>
            {hasPrepMethod ? (
              <div className="p-5 rounded-2xl bg-solid-panel border border-solid-border-strong text-sm font-medium text-ink leading-relaxed whitespace-pre-line">
                {recipe.preparationMethod}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-solid-panel border border-dashed border-solid-border-strong text-xs text-ink-muted">
                Nenhum passo a passo de preparo cadastrado no cardápio para este item.
              </div>
            )}
          </div>
        </div>

        <div className="px-7 py-5 border-t border-solid-border bg-solid-panel flex items-center justify-between gap-4 shrink-0">
          <span className="text-[11px] font-mono text-ink-muted truncate">
            UUID: {item.playerUuid}
          </span>
          <button
            type="button"
            disabled={isDelivering}
            onClick={() => {
              onDeliver(item.id);
              onClose();
            }}
            className="btn-primary h-12! px-7! rounded-2xl! text-sm! font-bold flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isDelivering ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            Marcar como Entregue
          </button>
        </div>
      </div>
    </div>
  );
}   