import { useState, useMemo, useImperativeHandle } from 'react';
import {
  Scale,
  Plus,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ShoppingCart,
  Trash2,
  X,
  Building2,
  Layers,
  ListChecks,
  ShieldAlert,
  Check,
  Ban
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';
import { useProcurementQuotes } from './useProcurementQuotes';

const SECTORS = ['Bar', 'Cozinha', 'Limpeza', 'Recepção', 'Manutenção', 'Administrativo', 'Eventos'];

const AVAILABILITY_OPTIONS = [
  { value: 'AVAILABLE', label: 'Confirmada (Disponível)' },
  { value: 'UNKNOWN', label: 'Não informada (Provisória)' },
  { value: 'UNAVAILABLE', label: 'Indisponível' }
];

function formatUnitBasePrice(price, baseUnit) {
  if (price === null || price === undefined) return '—';
  if (baseUnit === 'ml' || baseUnit === 'g') {
    return `${formatCurrency(price * 1000)} / 1000${baseUnit}`;
  }
  return `${formatCurrency(price)} / ${baseUnit}`;
}

export function ProcurementQuotesTab({
  stockItems = [],
  suppliers = [],
  isManager = false,
  onOrdersGenerated,
  actionsRef
}) {
  const quotes = useProcurementQuotes();
  const {
    selectedRoundId,
    rankingMode,
    rounds,
    roundDetail,
    loadingRounds,
    loadingDetail,
    quoteError
  } = quotes.state;

  const roundsDrag = useDragToScroll('y');
  const detailDrag = useDragToScroll('y');
  const newRoundModalDrag = useDragToScroll('y');

  const [viewMode, setViewMode] = useState('ITEM');
  const [expandedLineId, setExpandedLineId] = useState(null);
  const [showNewRoundModal, setShowNewRoundModal] = useState(false);
  const [offerModalLine, setOfferModalLine] = useState(null);
  const [allowProvisionalOrder, setAllowProvisionalOrder] = useState(false);
  const [cancelModalRound, setCancelModalRound] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const [reqForm, setReqForm] = useState({
    sector: 'Bar',
    eventLabel: '',
    neededOn: '',
    priority: 'NORMAL',
    quoteTitle: '',
    items: []
  });
  const [itemPickerQuery, setItemPickerQuery] = useState('');

  const [offerForm, setOfferForm] = useState({
    supplierId: '',
    supplierName: '',
    inventoryItemPackId: '',
    offeredPackName: '',
    offeredPackContent: '',
    packPrice: '',
    freightCost: '',
    discountAmount: '',
    leadTimeDays: '',
    availability: 'AVAILABLE',
    validUntil: '',
    notes: ''
  });

  const activeCatalogItems = useMemo(
    () => (stockItems || []).filter((i) => i.isActive !== false),
    [stockItems]
  );

  const filteredCatalog = useMemo(() => {
    const q = itemPickerQuery.trim().toLowerCase();
    return activeCatalogItems
      .filter(
        (i) =>
          !q ||
          i.name.toLowerCase().includes(q) ||
          (i.brand && i.brand.toLowerCase().includes(q)) ||
          (i.variant && i.variant.toLowerCase().includes(q)) ||
          (i.sku && i.sku.toLowerCase().includes(q))
      )
      .slice(0, 15);
  }, [activeCatalogItems, itemPickerQuery]);

  const handleOpenNewRound = () => {
    quotes.actions.setSelectedRoundId(null);
    setReqForm({
      sector: 'Bar',
      eventLabel: '',
      neededOn: new Date().toISOString().split('T')[0],
      priority: 'NORMAL',
      quoteTitle: '',
      items: []
    });
    setItemPickerQuery('');
    quotes.actions.setQuoteError('');
    setShowNewRoundModal(true);
  };

  useImperativeHandle(
    actionsRef,
    () => ({
      openNewRound: handleOpenNewRound
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const handleAddShortagesToReq = () => {
    const shortages = activeCatalogItems.filter(
      (i) => i.catalogStatus === 'ACTIVE' && !i.isDraft && i.minStock > 0 && i.currentStock < i.minStock
    );
    const existingIds = new Set(reqForm.items.map((x) => x.inventoryItemId));
    const additions = shortages
      .filter((i) => !existingIds.has(i.id))
      .map((i) => {
        const packContent = i.packContent ? Number(i.packContent) : null;
        const gap = Math.max(1, Number((i.minStock - i.currentStock).toFixed(4)));
        const mult = i.baseUnit === 'ml' && i.unit === 'L' ? 1000 : i.baseUnit === 'g' && i.unit === 'KG' ? 1000 : 1;
        return {
          inventoryItemId: i.id,
          sku: i.sku,
          name: i.name,
          brand: i.brand,
          variant: i.variant,
          baseUnit: i.baseUnit || 'un',
          packName: i.packName || 'Embalagem',
          packContent,
          isDraft: Boolean(i.isDraft),
          requestedBaseQty: String(gap * mult)
        };
      });
    setReqForm((prev) => ({ ...prev, items: [...prev.items, ...additions] }));
  };

  const handleAddItemToReq = (item) => {
    if (reqForm.items.some((x) => x.inventoryItemId === item.id)) return;
    const confirmedPack = (item.packs || []).find((p) => p.isConfirmed);
    const defaultQty = confirmedPack?.packContent || (item.packContent ? Number(item.packContent) : '');

    setReqForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          inventoryItemId: item.id,
          sku: item.sku,
          name: item.name,
          brand: item.brand,
          variant: item.variant,
          baseUnit: item.baseUnit || 'un',
          packName: confirmedPack?.packName || item.packName || 'Embalagem',
          packContent: confirmedPack?.packContent || (item.packContent ? Number(item.packContent) : null),
          isDraft: Boolean(item.isDraft),
          requestedBaseQty: defaultQty ? String(defaultQty) : ''
        }
      ]
    }));
    setItemPickerQuery('');
  };

  const handleSubmitNewRound = (e) => {
    e.preventDefault();
    if (reqForm.items.length === 0) return;
    quotes.mutations.createRequisitionMutation.mutate(
      {
        sector: reqForm.sector,
        eventLabel: reqForm.eventLabel,
        neededOn: reqForm.neededOn || null,
        priority: reqForm.priority,
        quoteTitle: reqForm.quoteTitle || undefined,
        openQuoteRound: true,
        items: reqForm.items.map((i) => ({
          inventoryItemId: i.inventoryItemId,
          requestedBaseQty: parseFloat(i.requestedBaseQty) || 0
        }))
      },
      {
        onSuccess: () => setShowNewRoundModal(false)
      }
    );
  };

  const openOfferModal = (line) => {
    const defaultValid = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    const linePacks = Array.isArray(line.packs) ? line.packs : [];
    const preferredPack = linePacks.find((p) => p.isDefault && p.isConfirmed) || linePacks.find((p) => p.isConfirmed) || null;

    setOfferModalLine(line);
    setOfferForm({
      supplierId: '',
      supplierName: '',
      inventoryItemPackId: preferredPack?.id || '',
      offeredPackName: preferredPack?.packName || line.packName || 'Embalagem',
      offeredPackContent:
        preferredPack?.packContent
          ? String(preferredPack.packContent)
          : line.standardPackContent
            ? String(line.standardPackContent)
            : '',
      packPrice: '',
      freightCost: '',
      discountAmount: '',
      leadTimeDays: '',
      availability: 'AVAILABLE',
      validUntil: defaultValid,
      notes: ''
    });
    quotes.actions.setQuoteError('');
  };

  const handleSelectOfferPack = (packId) => {
    const linePacks = Array.isArray(offerModalLine?.packs) ? offerModalLine.packs : [];
    const chosen = linePacks.find((p) => p.id === packId) || null;
    if (!chosen) {
      setOfferForm((prev) => ({ ...prev, inventoryItemPackId: '' }));
      return;
    }
    setOfferForm((prev) => ({
      ...prev,
      inventoryItemPackId: chosen.id,
      offeredPackName: chosen.packName,
      offeredPackContent: chosen.packContent ? String(chosen.packContent) : ''
    }));
  };

  const handleSubmitOffer = (e) => {
    e.preventDefault();
    if (!offerModalLine || !selectedRoundId) return;
    quotes.mutations.saveOfferMutation.mutate(
      {
        roundId: selectedRoundId,
        payload: {
          requisitionItemId: offerModalLine.isSynthetic ? null : offerModalLine.id,
          inventoryItemId: offerModalLine.inventoryItemId,
          inventoryItemPackId: offerForm.inventoryItemPackId || undefined,
          supplierId: offerForm.supplierId || undefined,
          supplierName: offerForm.supplierId ? undefined : offerForm.supplierName,
          offeredPackName: offerForm.offeredPackName,
          offeredPackContent: offerForm.offeredPackContent,
          baseUnit: offerModalLine.baseUnit,
          packPrice: offerForm.packPrice,
          freightCost: offerForm.freightCost || 0,
          discountAmount: offerForm.discountAmount || 0,
          leadTimeDays: offerForm.leadTimeDays === '' ? null : offerForm.leadTimeDays,
          availability: offerForm.availability,
          validUntil: offerForm.validUntil || null,
          notes: offerForm.notes
        }
      },
      {
        onSuccess: () => {
          setOfferModalLine(null);
          setExpandedLineId(offerModalLine.id);
        }
      }
    );
  };

  const handleGenerateOrders = (supplierIds = null) => {
    if (!selectedRoundId) return;
    quotes.mutations.generateOrdersMutation.mutate(
      {
        roundId: selectedRoundId,
        payload: {
          supplierIds,
          rankingMode,
          allowProvisional: isManager && allowProvisionalOrder
        }
      },
      {
        onSuccess: () => {
          onOrdersGenerated?.();
        }
      }
    );
  };

  const handleConfirmCancelRound = () => {
    if (!cancelModalRound) return;
    quotes.mutations.cancelRoundMutation.mutate(
      {
        roundId: cancelModalRound.id,
        reason: cancelReason.trim()
      },
      {
        onSuccess: () => {
          setCancelModalRound(null);
          setCancelReason('');
        }
      }
    );
  };

  const offerConversionPreview = useMemo(() => {
    if (!offerModalLine) return null;
    const content = parseFloat(offerForm.offeredPackContent);
    const price = parseFloat(offerForm.packPrice);
    const freight = parseFloat(offerForm.freightCost) || 0;
    const discount = parseFloat(offerForm.discountAmount) || 0;
    const demand = Number(offerModalLine.activeDemandBase || 0);
    if (!(content > 0)) return null;

    const packsNeeded = demand > 0 ? Math.ceil(demand / content) : 1;
    const totalBaseDelivered = Number((packsNeeded * content).toFixed(4));
    const unitBasePrice = price > 0 ? price / content : null;
    const totalEstimated = price > 0 ? Number(Math.max(0, packsNeeded * price + freight - discount).toFixed(2)) : null;

    return {
      packsNeeded,
      totalBaseDelivered,
      unitBasePrice,
      totalEstimated,
      packName: offerForm.offeredPackName || 'embalagem',
      baseUnit: offerModalLine.baseUnit || 'un'
    };
  }, [offerModalLine, offerForm.offeredPackContent, offerForm.packPrice, offerForm.freightCost, offerForm.discountAmount, offerForm.offeredPackName]);

  const cancelConfirmModal = cancelModalRound ? (
    <div
      className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setCancelModalRound(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-md flex flex-col gap-4 shadow-2xl"
      >
        <div>
          <h3 className="text-base font-bold text-ink">Cancelar Rodada de Cotação?</h3>
          <p className="text-xs text-ink-muted mt-1 leading-relaxed">
            <strong>{cancelModalRound.title}</strong> ({cancelModalRound.shortCode}) será marcada como cancelada e sairá do orçamento aberto, mantendo todo o histórico preservado.
          </p>
        </div>
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Motivo (ex: teste de cadastro, demanda suspensa)..."
          className="pos-input text-xs font-semibold"
        />
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setCancelModalRound(null)}
            className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer"
          >
            Voltar
          </button>
          <button
            type="button"
            disabled={quotes.mutations.cancelRoundMutation.isPending}
            onClick={handleConfirmCancelRound}
            className="flex-1 h-10 rounded-xl bg-danger hover:brightness-110 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {quotes.mutations.cancelRoundMutation.isPending ? 'Cancelando...' : 'Confirmar Cancelamento'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (!selectedRoundId) {
    return (
      <div className="flex-1 flex flex-col min-h-0 gap-4">
        {quoteError && (
          <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
            {quoteError}
          </div>
        )}

        <div
          {...roundsDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
        >
          <div className="flex flex-col gap-2.5">
            {loadingRounds ? (
              <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
            ) : rounds.length === 0 ? (
              <div className="py-14 text-center surface-solid rounded-3xl border border-dashed border-solid-border-strong flex flex-col items-center gap-3">
                <Scale size={32} className="text-accent opacity-70" />
                <span className="text-sm font-bold text-ink">Nenhuma rodada de cotação aberta ainda.</span>
                <span className="text-xs text-ink-muted max-w-md">
                  Clique em <strong>Nova Cotação</strong> no topo para montar uma rodada, lançar ofertas e comparar automaticamente.
                </span>
              </div>
            ) : rounds.map((r) => {
              const isCancelled = r.status === 'CANCELLED';
              const canCancel = !isCancelled && r.ordersCount === 0;

              return (
                <div
                  key={r.id}
                  onClick={() => quotes.actions.setSelectedRoundId(r.id)}
                  className={`list-card shrink-0 px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-left hover:border-accent transition-all cursor-pointer ${isCancelled ? 'opacity-55' : ''}`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <Scale size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className={`text-sm font-bold text-ink truncate ${isCancelled ? 'line-through' : ''}`}>
                          {r.title}
                        </strong>
                        <span className="text-[11px] font-bold text-ink-muted tabular-nums">{r.shortCode}</span>
                      </div>
                      <span className="text-xs text-ink-muted block mt-0.5">
                        Setor: <strong>{r.sector}</strong>
                        {r.eventLabel ? ` · ${r.eventLabel}` : ''}
                        {` · ${r.itemsCount} item(ns) · ${r.offersCount} oferta(s)`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {r.ordersCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-success-soft text-success border border-success/30 text-[10.5px] font-bold">
                        {r.ordersCount} pedido(s) gerado(s)
                      </span>
                    )}
                    <span className={`px-3 py-1 rounded-lg text-[10.5px] font-bold uppercase tracking-wider border ${
                      r.status === 'ORDERED'
                        ? 'bg-success-soft text-success border-success/30'
                        : isCancelled
                          ? 'bg-danger-soft text-danger border-danger/30'
                          : 'bg-accent-soft text-accent border-accent/30'
                    }`}>
                      {r.status === 'ORDERED' ? 'Pedidos Gerados' : isCancelled ? 'Cancelada' : 'Em Cotação'}
                    </span>

                    {canCancel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          quotes.actions.setQuoteError('');
                          setCancelReason('');
                          setCancelModalRound(r);
                        }}
                        className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-danger hover:text-white border border-solid-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer"
                        title="Cancelar rodada sem apagar histórico"
                      >
                        <Ban size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {showNewRoundModal && (
          <div
            className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowNewRoundModal(false)}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmitNewRound}
              className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-3xl max-h-[88vh] flex flex-col gap-4 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-solid-border pb-3 shrink-0">
                <div>
                  <h3 className="text-base font-bold text-ink">Nova Cotação</h3>
                  <p className="text-xs text-ink-muted">Quantidades em unidade-base (un, ml ou g). Itens com pendência ou rascunho podem entrar na rodada.</p>
                </div>
                <button type="button" onClick={() => setShowNewRoundModal(false)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                  <X size={15} />
                </button>
              </div>

              <div
                {...newRoundModalDrag.dragProps}
                className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 cursor-grab active:cursor-grabbing"
              >
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-ink-muted">Setor Requisitante</label>
                      <select
                        value={reqForm.sector}
                        onChange={(e) => setReqForm({ ...reqForm, sector: e.target.value })}
                        className="pos-input font-semibold"
                      >
                        {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-ink-muted">Evento / Cenário</label>
                      <input type="text" value={reqForm.eventLabel} onChange={(e) => setReqForm({ ...reqForm, eventLabel: e.target.value })} placeholder="Ex: Fim de semana" className="pos-input font-semibold" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-ink-muted">Data de Referência</label>
                      <input type="date" value={reqForm.neededOn} onChange={(e) => setReqForm({ ...reqForm, neededOn: e.target.value })} className="pos-input font-bold tabular-nums" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-ink-muted">Título da Rodada</label>
                      <input type="text" value={reqForm.quoteTitle} onChange={(e) => setReqForm({ ...reqForm, quoteTitle: e.target.value })} placeholder="Opcional (automático)" className="pos-input font-semibold" />
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">Adicionar Insumos à Cotação</span>
                      <button
                        type="button"
                        onClick={handleAddShortagesToReq}
                        className="h-8 px-3 rounded-xl bg-accent-soft text-accent border border-accent/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles size={12} /> Puxar Abaixo do Mínimo
                      </button>
                    </div>

                    <input
                      type="text"
                      value={itemPickerQuery}
                      onChange={(e) => setItemPickerQuery(e.target.value)}
                      placeholder="Buscar insumo por nome, marca, variante ou SKU..."
                      className="pos-input h-10 text-xs font-semibold"
                    />

                    {itemPickerQuery.trim().length > 0 && (
                      <div className="max-h-44 overflow-y-auto no-scrollbar flex flex-col gap-1 border border-solid-border rounded-xl p-1.5 bg-solid">
                        {filteredCatalog.length === 0 ? (
                          <span className="text-xs text-ink-muted p-2">Nenhum item encontrado.</span>
                        ) : filteredCatalog.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleAddItemToReq(item)}
                            className="w-full shrink-0 px-3 py-2 rounded-lg text-left hover:bg-solid-panel flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-ink truncate block">
                                {item.sku ? `[${item.sku}] ` : ''}{item.name}
                                {item.brand ? ` · ${item.brand}` : ''}
                                {item.variant ? ` (${item.variant})` : ''}
                              </span>
                            </div>
                            <span className="text-[11px] text-ink-muted shrink-0">
                              {item.isDraft ? 'Rascunho' : `${item.packName} · ${item.packContent} ${item.baseUnit}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {reqForm.items.length > 0 && (
                      <div className="flex flex-col gap-2 pt-1">
                        {reqForm.items.map((item) => (
                          <div key={item.inventoryItemId} className="list-card shrink-0 px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <strong className="text-xs font-bold text-ink block truncate">
                                {item.sku ? `[${item.sku}] ` : ''}{item.name}
                                {item.brand ? ` · ${item.brand}` : ''}
                              </strong>
                              <span className="text-[10.5px] text-ink-muted">
                                {item.isDraft
                                  ? 'Rascunho (embalagem a confirmar)'
                                  : `Embalagem padrão: ${item.packName} (${item.packContent} ${item.baseUnit})`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                placeholder="Qtd"
                                value={item.requestedBaseQty}
                                onChange={(e) =>
                                  setReqForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x) =>
                                      x.inventoryItemId === item.inventoryItemId
                                        ? { ...x, requestedBaseQty: e.target.value }
                                        : x
                                    )
                                  }))
                                }
                                className="pos-input w-28 h-9 text-xs font-bold tabular-nums text-center"
                              />
                              <span className="text-xs font-bold text-ink-muted w-7">{item.baseUnit}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setReqForm((prev) => ({
                                    ...prev,
                                    items: prev.items.filter((x) => x.inventoryItemId !== item.inventoryItemId)
                                  }))
                                }
                                className="w-8 h-8 rounded-lg bg-danger-soft text-danger flex items-center justify-center cursor-pointer"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {quoteError && (
                    <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3.5 py-2.5 rounded-xl">
                      {quoteError}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-solid-border shrink-0">
                <button type="button" onClick={() => setShowNewRoundModal(false)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={reqForm.items.length === 0 || quotes.mutations.createRequisitionMutation.isPending}
                  className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold disabled:opacity-40 cursor-pointer"
                >
                  {quotes.mutations.createRequisitionMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : `Abrir Rodada (${reqForm.items.length} itens)`}
                </button>
              </div>
            </form>
          </div>
        )}

        {cancelConfirmModal}
      </div>
    );
  }

  const round = roundDetail?.round;
  const evaluation = roundDetail?.evaluation;
  const summary = evaluation?.summary || {};
  const isRoundCancelled = round?.status === 'CANCELLED';
  const hasActiveOrders = (round?.purchaseOrders || []).some((po) => po.status !== 'CANCELLED');

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-4">
      <div className="surface-solid rounded-3xl p-4 border border-solid-border flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => quotes.actions.setSelectedRoundId(null)}
            className="btn-secondary w-9 h-9 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <strong className={`text-base font-black text-ink truncate ${isRoundCancelled ? 'line-through opacity-60' : ''}`}>
                {round?.title || 'Rodada de Cotação'}
              </strong>
              <span className="text-xs font-bold text-accent">{round?.shortCode}</span>
              {isRoundCancelled && (
                <span className="px-2 py-0.5 rounded-md bg-danger-soft text-danger border border-danger/30 text-[10px] font-bold uppercase">
                  Cancelada
                </span>
              )}
            </div>
            <span className="text-xs text-ink-muted">
              Setor: {round?.sector || 'Geral'} · Ref.: {evaluation?.referenceDate || '—'} · Estimado: <strong className="text-ink">{formatCurrency(summary.estimatedTotal || 0)}</strong>
              {summary.estimatedV06Savings > 0 ? ` · Economia vs 2ª: ${formatCurrency(summary.estimatedV06Savings)}` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isRoundCancelled && !hasActiveOrders && round && (
            <button
              type="button"
              onClick={() => {
                quotes.actions.setQuoteError('');
                setCancelReason('');
                setCancelModalRound(round);
              }}
              className="btn-secondary h-10! px-3.5! rounded-xl! text-xs! font-bold text-danger hover:bg-danger-soft flex items-center gap-1.5 cursor-pointer"
            >
              <Ban size={14} /> Cancelar Rodada
            </button>
          )}

          {!isRoundCancelled && isManager && summary.provisionalLines > 0 && (
            <label className="flex items-center gap-1.5 px-3 h-9 rounded-xl bg-warning-soft/50 border border-warning/35 text-[11px] font-bold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={allowProvisionalOrder}
                onChange={(e) => setAllowProvisionalOrder(e.target.checked)}
                className="accent-amber-500"
              />
              <span>Incluir provisórias</span>
            </label>
          )}

          {!isRoundCancelled && (
            <button
              type="button"
              disabled={quotes.mutations.generateOrdersMutation.isPending || (summary.readyToOrderLines === 0 && !(isManager && allowProvisionalOrder))}
              onClick={() => handleGenerateOrders(null)}
              className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              {quotes.mutations.generateOrdersMutation.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <ShoppingCart size={14} />
              )}
              <span>Gerar Pedidos ({summary.readyToOrderLines || 0} prontas)</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setViewMode('ITEM')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${viewMode === 'ITEM' ? 'bg-accent text-white border-accent' : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'}`}
          >
            <ListChecks size={13} /> Por Item ({evaluation?.lines?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('SUPPLIER')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${viewMode === 'SUPPLIER' ? 'bg-accent text-white border-accent' : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'}`}
          >
            <Building2 size={13} /> Por Fornecedor ({evaluation?.bySupplier?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('SECTOR')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${viewMode === 'SECTOR' ? 'bg-accent text-white border-accent' : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'}`}
          >
            <Layers size={13} /> Por Setor ({evaluation?.bySector?.length || 0})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-1 rounded-xl bg-solid-panel border border-solid-border text-[11px] font-bold">
            <button
              type="button"
              onClick={() => quotes.actions.setRankingMode('EFFECTIVE_COST')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                rankingMode === 'EFFECTIVE_COST' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
              title="Escolhe a embalagem/oferta com menor desembolso total no pedido"
            >
              Menor Desembolso
            </button>
            <button
              type="button"
              onClick={() => quotes.actions.setRankingMode('V06_UNIT_BASE')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                rankingMode === 'V06_UNIT_BASE' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
              title="Escolhe a oferta com menor preço por unidade-base"
            >
              Menor Preço/Unid.
            </button>
          </div>

          {summary.uncoveredLines > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-warning-soft text-warning border border-warning/30 text-[11px] font-bold">
              {summary.uncoveredLines} sem cotação
            </span>
          )}
          {summary.provisionalLines > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-warning-soft text-warning border border-warning/30 text-[11px] font-bold">
              {summary.provisionalLines} preço a confirmar
            </span>
          )}
          {summary.draftLines > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-danger-soft text-danger border border-danger/30 text-[11px] font-bold">
              {summary.draftLines} rascunho(s)
            </span>
          )}
        </div>
      </div>

      {quoteError && (
        <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {quoteError}
        </div>
      )}

      {loadingDetail ? (
        <div className="flex-1 flex items-center justify-center"><Loader2 size={26} className="animate-spin text-accent" /></div>
      ) : (
        <div
          {...detailDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
        >
          {viewMode === 'SUPPLIER' ? (
            <div className="flex flex-col gap-3">
              {(evaluation?.bySupplier || []).map((group) => (
                <div key={group.supplierId || 'uncovered'} className="surface-solid shrink-0 rounded-3xl border border-solid-border overflow-hidden">
                  <div className="px-5 py-3.5 bg-solid-panel border-b border-solid-border flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <strong className="text-sm font-bold text-ink">{group.supplierName}</strong>
                      <span className="text-xs text-ink-muted">{group.linesCount} linha(s)</span>
                      {group.belowMinOrder && (
                        <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold">
                          Abaixo do pedido mínimo ({formatCurrency(group.minOrderValue)})
                        </span>
                      )}
                      {group.provisionalLinesCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold">
                          {group.provisionalLinesCount} preço a confirmar
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <strong className="text-base font-black text-accent tabular-nums">{formatCurrency(group.effectiveTotal)}</strong>
                      {!isRoundCancelled && group.supplierId && (
                        <button
                          type="button"
                          onClick={() => handleGenerateOrders([group.supplierId])}
                          className="btn-secondary h-8! px-3! rounded-xl! text-[11px]! font-bold cursor-pointer"
                        >
                          Gerar Pedido Só Deste
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="p-4 flex flex-col gap-2">
                    {group.lines.map((line) => (
                      <div key={line.id} className="flex items-center justify-between gap-3 text-xs px-3 py-2 rounded-xl bg-solid/60 border border-solid-border">
                        <span className="font-bold text-ink truncate">{line.sku ? `[${line.sku}] ` : ''}{line.itemName}</span>
                        <span className="text-ink-muted shrink-0">
                          {line.chosenOffer
                            ? `${line.chosenOffer.packsToOrder}× ${line.chosenOffer.offeredPackName} (${line.chosenOffer.offeredPackContent}${line.baseUnit}) · ${formatCurrency(line.lineTotal)}`
                            : 'Sem cotação'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : viewMode === 'SECTOR' ? (
            <div className="flex flex-col gap-3">
              {(evaluation?.bySector || []).map((group) => (
                <div key={group.sector} className="surface-solid shrink-0 rounded-3xl border border-solid-border p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between border-b border-solid-border pb-3">
                    <div>
                      <strong className="text-sm font-bold text-ink">{group.sector}</strong>
                      <span className="text-xs text-ink-muted block">
                        {group.coveredCount} cotada(s) · {group.uncoveredCount} sem cotação · {group.provisionalCount} preço a confirmar
                      </span>
                    </div>
                    <strong className="text-base font-black text-accent tabular-nums">{formatCurrency(group.total)}</strong>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {group.lines.map((line) => (
                      <div key={line.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-solid/60 border border-solid-border">
                        <span className="font-semibold text-ink truncate">{line.itemName}</span>
                        <span className="font-bold tabular-nums text-ink">{formatCurrency(line.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {(evaluation?.lines || []).map((line) => {
                const isExpanded = expandedLineId === line.id;
                const winner = line.chosenOffer;

                return (
                  <div key={line.id} className="surface-solid shrink-0 rounded-3xl border border-solid-border overflow-hidden">
                    <div
                      onClick={() => setExpandedLineId(isExpanded ? null : line.id)}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-solid-panel/50 transition-colors"
                    >
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-sm font-bold text-ink truncate">
                            {line.sku ? `[${line.sku}] ` : ''}{line.itemName}
                          </strong>
                          {line.brand && (
                            <span className="text-[11px] font-semibold text-ink-muted">· {line.brand}</span>
                          )}
                          {line.variant && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-accent-soft/50 text-accent">
                              {line.variant}
                            </span>
                          )}
                          {line.isDraft && (
                            <span className="px-2 py-0.5 rounded-md bg-danger-soft text-danger text-[10px] font-bold uppercase">
                              Rascunho
                            </span>
                          )}
                          {line.blockedByCatalog && (
                            <span className="px-2 py-0.5 rounded-md bg-danger-soft text-danger text-[10px] font-bold uppercase flex items-center gap-1">
                              <ShieldAlert size={10} /> {line.catalogStatus}
                            </span>
                          )}
                          {line.quoteStatus === 'NO_QUOTE' && (
                            <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold uppercase">
                              Sem cotação
                            </span>
                          )}
                          {line.quoteStatus === 'PRICE_TO_CONFIRM' && (
                            <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold uppercase flex items-center gap-1">
                              <AlertTriangle size={10} /> Preço a confirmar
                            </span>
                          )}
                          {line.isManualDecision && (
                            <span className="px-2 py-0.5 rounded-md bg-accent-soft text-accent text-[10px] font-bold uppercase">
                              Manual
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-ink-muted mt-0.5">
                          Necessidade: <strong>{line.activeDemandBase} {line.baseUnit}</strong>
                          {` · ${line.offersCount} oferta(s) (${line.distinctSuppliersCount} fornec.)`}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        {winner ? (
                          <div className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-xs font-bold text-success">{winner.supplierName}</span>
                              {line.savingsVsRunnerUpPct !== null && line.savingsVsRunnerUpPct > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-success-soft text-success text-[10px] font-black tabular-nums">
                                  -{line.savingsVsRunnerUpPct.toFixed(2)}% vs 2ª
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-ink-muted block tabular-nums">
                              {winner.packsToOrder}× {winner.offeredPackName} ({winner.offeredPackContent}{line.baseUnit}) = {winner.deliveredBaseQty} {line.baseUnit} · {formatUnitBasePrice(winner.unitBasePrice, line.baseUnit)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-warning">Sem cotação</span>
                        )}

                        <strong className="text-base font-black text-ink tabular-nums min-w-24 text-right">
                          {formatCurrency(line.lineTotal)}
                        </strong>

                        {!isRoundCancelled && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openOfferModal(line);
                            }}
                            className="btn-secondary h-9! px-3! rounded-xl! text-xs! font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={13} /> Oferta
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-4 pt-3 border-t border-solid-border bg-solid/50 flex flex-col gap-2">
                        {line.offers.length === 0 ? (
                          <span className="text-xs text-ink-muted py-2">
                            Nenhuma oferta cadastrada para este item. Clique em "+ Oferta" para lançar preço, embalagem e validade.
                          </span>
                        ) : line.offers.map((offer) => {
                          const isChosen = winner?.id === offer.id;
                          return (
                            <div
                              key={offer.id}
                              className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                                !offer.eligible
                                  ? 'bg-danger-soft/20 border-danger/30 opacity-70'
                                  : isChosen
                                    ? 'bg-success-soft/25 border-success/50'
                                    : 'bg-solid-card border-solid-border'
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <strong className="text-xs font-bold text-ink">{offer.supplierName}</strong>
                                  <span className="text-[11px] font-semibold text-ink-muted">
                                    {offer.offeredPackName} ({offer.offeredPackContent} {offer.baseUnit}) · {formatCurrency(offer.packPrice)}
                                  </span>
                                  {offer.isProvisional && (
                                    <span className="px-2 py-0.5 rounded bg-warning-soft text-warning text-[10px] font-bold">
                                      Preço a confirmar (confirmar disp./validade)
                                    </span>
                                  )}
                                  {isChosen && (
                                    <span className="px-2 py-0.5 rounded bg-success text-white text-[10px] font-bold flex items-center gap-1">
                                      <CheckCircle2 size={10} /> {offer.isSelected ? 'Aprovada (Manual)' : 'Selecionada'}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-ink-muted tabular-nums mt-0.5">
                                  {offer.eligible
                                    ? `Desembolso: ${formatCurrency(offer.effectiveTotal)} · ${offer.packsToOrder}× ${offer.offeredPackName} = ${offer.deliveredBaseQty} ${offer.baseUnit} · ${formatUnitBasePrice(offer.unitBasePrice, offer.baseUnit)}${offer.freightCost > 0 ? ` (incl. frete ${formatCurrency(offer.freightCost)})` : ''}`
                                    : `Inelegível: ${offer.ineligibleReasons.join(' · ')}`}
                                </span>
                                {offer.selectionReason && (
                                  <span className="text-[10.5px] font-semibold text-accent mt-0.5">
                                    Justificativa: {offer.selectionReason}
                                  </span>
                                )}
                              </div>

                              {!isRoundCancelled && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {offer.eligible && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        quotes.mutations.selectOfferMutation.mutate({
                                          offerId: offer.id,
                                          payload: {
                                            clearSelection: offer.isSelected,
                                            confirmAvailability: offer.isProvisional,
                                            selectionReason: offer.isSelected ? '' : 'Aprovada no comparador de cotações'
                                          }
                                        })
                                      }
                                      className={`h-8 px-3 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer border ${
                                        offer.isSelected
                                          ? 'bg-solid-panel border-solid-border text-ink-muted'
                                          : 'bg-success-soft hover:bg-success text-success hover:text-white border-success/30'
                                      }`}
                                    >
                                      <Check size={12} />
                                      {offer.isSelected ? 'Voltar ao Auto' : offer.isProvisional ? 'Confirmar & Escolher' : 'Escolher'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => quotes.mutations.deleteOfferMutation.mutate(offer.id)}
                                    className="w-8 h-8 rounded-xl bg-solid-panel hover:bg-danger hover:text-white text-ink-muted flex items-center justify-center cursor-pointer"
                                    title="Remover oferta"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {offerModalLine && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOfferModalLine(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitOffer}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-xl flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-solid-border pb-3">
              <div>
                <h3 className="text-base font-bold text-ink">Lançar Oferta de Fornecedor</h3>
                <p className="text-xs text-ink-muted">
                  {offerModalLine.sku ? `[${offerModalLine.sku}] ` : ''}{offerModalLine.itemName} (Base: {offerModalLine.baseUnit})
                </p>
              </div>
              <button type="button" onClick={() => setOfferModalLine(null)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Fornecedor Cadastrado</label>
                <select
                  value={offerForm.supplierId}
                  onChange={(e) => setOfferForm({ ...offerForm, supplierId: e.target.value })}
                  className="pos-input font-semibold"
                >
                  <option value="">Outro / Digitar nome ao lado...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}{s.branchName ? ` (${s.branchName})` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Ou Novo Fornecedor</label>
                <input
                  type="text"
                  disabled={Boolean(offerForm.supplierId)}
                  value={offerForm.supplierName}
                  onChange={(e) => setOfferForm({ ...offerForm, supplierName: e.target.value })}
                  placeholder="Ex: Rigarr / GRF"
                  className="pos-input font-semibold disabled:opacity-40"
                />
              </div>

              {(offerModalLine.packs || []).length > 0 && (
                <div className="flex flex-col gap-1 md:col-span-2">
                  <label className="text-xs font-semibold text-ink-muted">Embalagem de compra cadastrada</label>
                  <select
                    value={offerForm.inventoryItemPackId}
                    onChange={(e) => handleSelectOfferPack(e.target.value)}
                    className="pos-input font-semibold"
                  >
                    <option value="">Informar embalagem manualmente abaixo...</option>
                    {offerModalLine.packs.map((pack) => (
                      <option key={pack.id} value={pack.id}>
                        {pack.packName} {pack.isConfirmed ? `(${pack.packContent} ${offerModalLine.baseUnit})` : '(conteúdo a confirmar)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Nome da Embalagem Ofertada</label>
                <input type="text" value={offerForm.offeredPackName} onChange={(e) => setOfferForm({ ...offerForm, offeredPackName: e.target.value })} placeholder="Ex: Caixa c/ 12 / Garrafa" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Conteúdo Real ({offerModalLine.baseUnit}) *</label>
                <input required type="text" inputMode="decimal" value={offerForm.offeredPackContent} onChange={(e) => setOfferForm({ ...offerForm, offeredPackContent: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="Ex: 12 ou 750" className="pos-input font-bold tabular-nums" />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Preço da Embalagem (R$) *</label>
                <input required type="text" inputMode="decimal" value={offerForm.packPrice} onChange={(e) => setOfferForm({ ...offerForm, packPrice: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="Ex: 48.00" className="pos-input font-bold tabular-nums text-right" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Disponibilidade</label>
                <select value={offerForm.availability} onChange={(e) => setOfferForm({ ...offerForm, availability: e.target.value })} className="pos-input font-semibold">
                  {AVAILABILITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Frete Estimado (R$)</label>
                <input type="text" inputMode="decimal" value={offerForm.freightCost} onChange={(e) => setOfferForm({ ...offerForm, freightCost: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="0.00" className="pos-input font-bold tabular-nums text-right" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Validade da Cotação</label>
                <input type="date" value={offerForm.validUntil} onChange={(e) => setOfferForm({ ...offerForm, validUntil: e.target.value })} className="pos-input font-bold tabular-nums" />
              </div>
            </div>

            {offerConversionPreview && (
              <div className="px-4 py-3 rounded-2xl bg-accent-soft/35 border border-accent/25 text-xs font-semibold text-ink flex flex-wrap items-center justify-between gap-2">
                <span>
                  Conversão: <strong>{offerConversionPreview.packsNeeded}× {offerConversionPreview.packName}</strong> = <strong>{offerConversionPreview.totalBaseDelivered} {offerConversionPreview.baseUnit}</strong>
                </span>
                {offerConversionPreview.unitBasePrice !== null && (
                  <span className="font-bold text-accent tabular-nums">
                    {formatUnitBasePrice(offerConversionPreview.unitBasePrice, offerConversionPreview.baseUnit)}
                    {offerConversionPreview.totalEstimated !== null ? ` · Desembolso: ${formatCurrency(offerConversionPreview.totalEstimated)}` : ''}
                  </span>
                )}
              </div>
            )}

            {quoteError && (
              <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3.5 py-2.5 rounded-xl">
                {quoteError}
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button type="button" onClick={() => setOfferModalLine(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={quotes.mutations.saveOfferMutation.isPending} className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold cursor-pointer">
                {quotes.mutations.saveOfferMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : 'Salvar Oferta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {cancelConfirmModal}
    </div>
  );
}
