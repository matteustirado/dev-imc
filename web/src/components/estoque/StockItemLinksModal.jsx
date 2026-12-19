import { useQuery } from '@tanstack/react-query';
import {
  X,
  Link2,
  Loader2,
  Archive,
  RefreshCw,
  Scale,
  ShoppingCart,
  FlaskConical,
  Package
} from 'lucide-react';
import { api } from '../../services/api';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';

export function StockItemLinksModal({
  item,
  canDeactivate = false,
  onClose,
  onDeactivate,
  onReactivate,
  isMutating = false
}) {
  const scrollDrag = useDragToScroll('y');

  const { data: links, isLoading } = useQuery({
    queryKey: ['inventory-links', item?.id],
    queryFn: async () => {
      const res = await api.get(`/stock/inventory/${item.id}/links`);
      return res.data;
    },
    enabled: Boolean(item?.id)
  });

  if (!item) return null;

  const counts = links?.counts || {};

  return (
    <div
      className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-2xl max-h-[85vh] flex flex-col gap-4 shadow-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 border-b border-solid-border pb-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-black text-ink flex items-center gap-2">
              <Link2 size={16} className="text-accent shrink-0" />
              <span className="truncate">{item.name}</span>
            </h3>
            <span className="text-[10.5px] font-mono text-ink-muted block mt-0.5">
              UUID: {item.id} · Status: {item.isActive ? 'Ativo' : 'Inativo'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        <div {...scrollDrag.dragProps} className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 cursor-grab active:cursor-grabbing">
          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                  <span className="text-[10px] font-bold uppercase text-ink-muted block">Cotações</span>
                  <strong className="text-lg font-black text-ink tabular-nums">{counts.quoteOfferRecords || 0}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                  <span className="text-[10px] font-bold uppercase text-ink-muted block">Pedidos</span>
                  <strong className="text-lg font-black text-ink tabular-nums">{counts.purchaseOrderItemRecords || 0}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                  <span className="text-[10px] font-bold uppercase text-ink-muted block">Recebimentos</span>
                  <strong className="text-lg font-black text-ink tabular-nums">{counts.stockReceiptItemRecords || 0}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                  <span className="text-[10px] font-bold uppercase text-ink-muted block">Fichas / PDV</span>
                  <strong className="text-lg font-black text-ink tabular-nums">
                    {(counts.recipeComponentRecords || 0) + (counts.productStockComponentRecords || 0)}
                  </strong>
                </div>
              </div>

              {(links?.quoteOffers || []).length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                    <Scale size={12} /> Ofertas vinculadas (histórico preservado)
                  </span>
                  {links.quoteOffers.map((q) => (
                    <div key={q.id} className="px-3.5 py-2 rounded-xl bg-solid-panel border border-solid-border flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <strong className="text-ink block truncate">{q.roundTitle} · {q.supplierName}</strong>
                        <span className="text-[10.5px] text-ink-muted">
                          {q.packName} ({q.packContent}) · {formatCurrency(q.packPrice)}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold uppercase text-ink-muted shrink-0">{q.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {(links?.purchaseOrders || []).length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                    <ShoppingCart size={12} /> Pedidos de compra vinculados
                  </span>
                  {links.purchaseOrders.map((po, idx) => (
                    <div key={`${po.id}-${idx}`} className="px-3.5 py-2 rounded-xl bg-solid-panel border border-solid-border flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-ink truncate">{po.shortCode} · {po.supplierName}</span>
                      <span className="text-[10.5px] text-ink-muted shrink-0">{po.quantity} · {po.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {(links?.recipes || []).length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                    <FlaskConical size={12} /> Fichas técnicas vinculadas
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {links.recipes.map((r) => (
                      <span key={r.id} className="px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border text-xs font-semibold text-ink">
                        {r.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(links?.menuProducts || []).length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                    <Package size={12} /> Produtos do Cardápio PDV
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {links.menuProducts.map((p) => (
                      <span key={p.id} className="px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border text-xs font-semibold text-ink">
                        {p.name} ({p.quantity})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-solid-panel/60 border border-solid-border text-[11.5px] text-ink-muted leading-relaxed">
                Inativar este insumo mantém todas as cotações, pedidos, movimentações e fichas vinculadas ao UUID original — nada é apagado nem transferido automaticamente para outro item.
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-solid-border shrink-0">
          {canDeactivate ? (
            item.isActive ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => onDeactivate(item.id)}
                className="h-10 px-4 rounded-xl bg-danger-soft hover:bg-danger text-danger hover:text-white border border-danger/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Archive size={14} /> Inativar Registro
              </button>
            ) : (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => onReactivate(item.id)}
                className="h-10 px-4 rounded-xl bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw size={14} /> Reativar Registro
              </button>
            )
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="btn-primary h-10! px-5! rounded-xl! text-xs! font-bold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
