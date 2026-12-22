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
      className="fixed inset-0 z-60 bg-black/50 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bar-recipe-title"
        onClick={(e) => e.stopPropagation()}
        className="terminal-surface w-full max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[min(88dvh,54rem)] rounded-[1.6rem] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="flex items-start justify-between gap-2.5 px-3.5 py-4 sm:px-6 sm:py-5 border-b border-solid-border shrink-0">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {item.imageBase64 ? (
              <img
                src={item.imageBase64}
                alt=""
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-solid-border shrink-0"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <BookOpen size={22} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2">
                <span className="px-2 py-1 rounded-lg bg-accent-soft text-accent text-xs font-bold tabular-nums shrink-0 mt-0.5">
                  {item.quantity}x
                </span>
                <h2 id="bar-recipe-title" className="text-base sm:text-xl font-bold text-ink leading-tight break-words min-w-0">
                  {item.productName}
                </h2>
              </div>
              <p className="text-xs text-ink-muted mt-1.5 break-words">
                <strong className="text-ink">{item.guestName}</strong> · Comanda{' '}
                <strong className="text-ink uppercase">{item.comandaCode}</strong>
                {item.lockerNumber ? ` · Armário #${item.lockerNumber}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="terminal-control w-11 h-11 rounded-full text-ink grid place-items-center cursor-pointer shrink-0"
            aria-label="Fechar receita"
          >
            <X size={18} />
          </button>
        </div>

        <div className="terminal-scroll flex-1 min-h-0 overflow-y-auto no-scrollbar p-3.5 sm:p-6 flex flex-col gap-4 sm:gap-5">
          {item.note && (
            <div className="terminal-card p-3.5 rounded-xl text-sm font-medium text-ink break-words">
              <span className="text-ink-muted text-xs font-semibold block mb-1">Observação</span>
              {item.note}
            </div>
          )}

          {item.allergyAlert && (
            <div className="p-3.5 rounded-xl bg-warning-soft border border-warning/30 text-warning text-sm font-semibold flex items-start gap-2.5 break-words">
              <AlertTriangle size={17} className="shrink-0 mt-0.5" />
              <span>Alerta de alergia: {item.allergyAlert}</span>
            </div>
          )}

          <section className="flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Layers size={16} className="text-ink-muted" /> Ficha técnica <span className="font-normal text-xs text-ink-muted">por unidade</span>
            </h3>

            {hasStockComponents ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {recipe.stockComponents.map((comp) => (
                  <div
                    key={comp.id}
                    className="terminal-card flex items-center justify-between gap-2 px-3 py-3 rounded-xl min-w-0"
                  >
                    <span className="text-sm font-semibold text-ink min-w-0 break-words">{comp.name}</span>
                    <span className="text-sm font-bold text-accent tabular-nums shrink-0">
                      {comp.quantity.toLocaleString('pt-BR')} {comp.unit}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="terminal-card p-3.5 rounded-xl text-sm text-ink-muted">
                Nenhuma medida de ficha técnica vinculada.
              </div>
            )}
          </section>

          {hasIngredients && (
            <section className="flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <UtensilsCrossed size={16} className="text-ink-muted" /> Ingredientes
              </h3>
              <div className="flex flex-wrap gap-2">
                {recipe.ingredients.map((ing, idx) => (
                  <span
                    key={`${ing}-${idx}`}
                    className="terminal-card px-3 py-1.5 rounded-lg text-sm font-medium text-ink break-words"
                  >
                    {ing}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <BookOpen size={16} className="text-ink-muted" /> Modo de preparo
            </h3>
            {hasPrepMethod ? (
              <div className="terminal-card p-3.5 sm:p-4 rounded-xl text-sm font-medium text-ink leading-relaxed whitespace-pre-line break-words">
                {recipe.preparationMethod}
              </div>
            ) : (
              <div className="terminal-card p-3.5 rounded-xl text-sm text-ink-muted">
                Nenhum passo a passo cadastrado.
              </div>
            )}
          </section>
        </div>

        <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-t border-solid-border flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-ink-muted truncate min-w-0 max-w-full sm:flex-1" title={item.playerUuid}>
            UUID: {item.playerUuid}
          </span>
          <button
            type="button"
            disabled={isDelivering}
            onClick={() => {
              onDeliver(item.id);
              onClose();
            }}
            className="terminal-primary w-full sm:w-auto h-12 px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isDelivering ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            Marcar como entregue
          </button>
        </div>
      </div>
    </div>
  );
}
