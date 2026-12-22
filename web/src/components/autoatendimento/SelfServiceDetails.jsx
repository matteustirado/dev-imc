import { X, AlertTriangle, Package } from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { getClientDisplayCopy } from '../../utils/clientDisplayI18n';

export function SelfServiceDetails({ item, locale, onClose }) {
  const { dragProps } = useDragToScroll();
  if (!item) return null;
  const copy = getClientDisplayCopy(locale).selfService;
  const getIngredientImage = (name) => {
    const normalized = String(name || '').trim().toLowerCase();
    return item.ingredientImages?.[name] || (item.stockComponents || []).find(
      (component) => component.imageBase64 && String(component.name || '').trim().toLowerCase() === normalized
    )?.imageBase64 || null;
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-2 sm:p-6 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={item.name} onClick={(event) => event.stopPropagation()} className="terminal-surface w-full max-w-4xl max-h-[92dvh] rounded-2xl relative overflow-hidden flex flex-col md:grid md:grid-cols-2">
        <button type="button" onClick={onClose} aria-label={copy.exit} className="terminal-control absolute top-3 right-3 z-20 w-12 h-12 rounded-full flex items-center justify-center"><X size={20} /></button>
        <div className="min-h-0 shrink-0 h-[24dvh] md:h-full md:min-h-[44dvh] relative overflow-hidden bg-white/5">
          {item.imageBase64 ? <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" /> : <Package className="absolute inset-0 m-auto text-white/40" size={40} />}
        </div>
        <div {...dragProps} className="terminal-scroll min-h-0 overflow-y-auto p-4 sm:p-6 md:pt-16 md:max-h-[90dvh] flex flex-col gap-4">
          <div className="pr-3">
            <h2 className="text-xl sm:text-2xl font-semibold break-words">{item.name}</h2>
            <span className="text-xl font-semibold tabular-nums">{formatCurrency(item.price)}</span>
          </div>
          {item.description && <p className="text-sm text-white/80 leading-relaxed break-words">{item.description}</p>}
          {item.allergyAlert && <div className="flex items-start gap-2 rounded-xl border border-yellow-400/30 bg-yellow-400/10 p-3 text-yellow-300"><AlertTriangle className="shrink-0" size={18} /><span className="text-sm">{item.allergyAlert}</span></div>}
          {item.ingredients?.map((name, index) => {
            const image = getIngredientImage(name);
            return <div key={index} className="terminal-card flex items-center gap-3 p-2 rounded-xl"><div className="w-12 h-12 rounded-lg bg-white/5 flex items-center justify-center overflow-hidden shrink-0">{image ? <img src={image} alt={name} className="w-full h-full object-cover" /> : <Package size={18} className="text-white/50" />}</div><span className="text-sm break-words min-w-0">{name}</span></div>;
          })}
        </div>
      </section>
    </div>
  );
}
