import { useState, useMemo } from 'react';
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
  Check
} from 'lucide-react';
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
  onOrdersGenerated
}) {
  const quotes = useProcurementQuotes();
  const {
    selectedRoundId,
    planningMode,
    rankingMode,
    rounds,
    roundDetail,
    loadingRounds,
    loadingDetail,
    quoteError
  } = quotes.state;

  const [viewMode, setViewMode] = useState('ITEM'); // ITEM | SUPPLIER | SECTOR
  const [expandedLineId, setExpandedLineId] = useState(null);
  const [showNewRoundModal, setShowNewRoundModal] = useState(false);
  const [offerModalLine, setOfferModalLine] = useState(null);
  const [allowProvisionalOrder, setAllowProvisionalOrder] = useState(false);

  // Estado do modal de nova necessidade/rodada
  const [reqForm, setReqForm] = useState({
    sector: 'Bar',
    eventLabel: '',
    neededOn: '',
    priority: 'NORMAL',
    quoteTitle: '',
    items: []
  });
  const [itemPickerQuery, setItemPickerQuery] = useState('');

  // Estado do modal de nova oferta
  const [offerForm, setOfferForm] = useState({
    supplierId: '',
    supplierName: '',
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

  const filteredCatalog = useMemo(() => {
    const q = itemPickerQuery.trim().toLowerCase();
    return (stockItems || [])
      .filter((i) => !q || i.name.toLowerCase().includes(q) || (i.sku && i.sku.toLowerCase().includes(q)))
      .slice(0, 12);
  }, [stockItems, itemPickerQuery]);

  const handleOpenNewRound = () => {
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

  const handleAddShortagesToReq = () => {
    const shortages = (stockItems || []).filter(
      (i) => i.catalogStatus === 'ACTIVE' && i.minStock > 0 && i.currentStock < i.minStock
    );
    const existingIds = new Set(reqForm.items.map((x) => x.inventoryItemId));
    const additions = shortages
      .filter((i) => !existingIds.has(i.id))
      .map((i) => {
        const packContent = Number(i.packContent || i.unitsPerPack || 1);
        const gap = Math.max(1, Number((i.minStock - i.currentStock).toFixed(4)));
        return {
          inventoryItemId: i.id,
          sku: i.sku,
          name: i.name,
          baseUnit: i.baseUnit || 'un',
          packName: i.packName || 'Unidade',
          packContent,
          requestedBaseQty: String(gap * (i.baseUnit === 'ml' && i.unit === 'L' ? 1000 : i.baseUnit === 'g' && i.unit === 'KG' ? 1000 : 1))
        };
      });
    setReqForm((prev) => ({ ...prev, items: [...prev.items, ...additions] }));
  };

  const handleAddItemToReq = (item) => {
    if (reqForm.items.some((x) => x.inventoryItemId === item.id)) return;
    const packContent = Number(item.packContent || item.unitsPerPack || 1);
    setReqForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          inventoryItemId: item.id,
          sku: item.sku,
          name: item.name,
          baseUnit: item.baseUnit || 'un',
          packName: item.packName || 'Unidade',
          packContent,
          requestedBaseQty: String(packContent)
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
    setOfferModalLine(line);
    setOfferForm({
      supplierId: '',
      supplierName: '',
      offeredPackName: line.packName || 'Embalagem',
      offeredPackContent: String(line.standardPackContent || 1),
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

  const handleSubmitOffer = (e) => {
    e.preventDefault();
    if (!offerModalLine || !selectedRoundId) return;
    quotes.mutations.saveOfferMutation.mutate(
      {
        roundId: selectedRoundId,
        payload: {
          requisitionItemId: offerModalLine.isSynthetic ? null : offerModalLine.id,
          inventoryItemId: offerModalLine.inventoryItemId,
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
          planningMode,
          rankingMode,
          supplierIds,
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

  // Tela 1: Lista de Rodadas
  if (!selectedRoundId) {
    return (
      <div className="flex-1 flex flex-col min-h-0 gap-4">
        <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-ink">Rodadas de Cotação (Motor V06)</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Compare ofertas por preço em unidade-base (ml/g/un) ou custo total efetivo, valide disponibilidade e gere pedidos por fornecedor.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenNewRound}
            className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus size={15} /> Nova Necessidade / Cotação
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar pb-8 flex flex-col gap-2.5">
          {loadingRounds ? (
            <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : rounds.length === 0 ? (
            <div className="py-14 text-center surface-solid rounded-3xl border border-dashed border-solid-border-strong flex flex-col items-center gap-3">
              <Scale size={32} className="text-accent opacity-70" />
              <span className="text-sm font-bold text-ink">Nenhuma rodada de cotação aberta ainda.</span>
              <span className="text-xs text-ink-muted max-w-md">
                Crie uma lista de necessidade por setor/evento para lançar ofertas de fornecedores e comparar automaticamente.
              </span>
              <button
                type="button"
                onClick={handleOpenNewRound}
                className="btn-primary h-10! px-5! rounded-xl! text-xs! font-bold mt-1 cursor-pointer"
              >
                Iniciar Primeira Cotação
              </button>
            </div>
          ) : rounds.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => quotes.actions.setSelectedRoundId(r.id)}
              className="list-card px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-left hover:border-accent transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <Scale size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-sm font-bold text-ink truncate">{r.title}</strong>
                    <span className="text-[11px] font-bold text-ink-muted tabular-nums">{r.shortCode}</span>
                  </div>
                  <span className="text-xs text-ink-muted block mt-0.5">
                    Setor: <strong>{r.sector}</strong>
                    {r.eventLabel ? ` · ${r.eventLabel}` : ''}
                    {` · ${r.itemsCount} item(ns) · ${r.offersCount} oferta(s)`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {r.ordersCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-success-soft text-success border border-success/30 text-[10.5px] font-bold">
                    {r.ordersCount} pedido(s) gerado(s)
                  </span>
                )}
                <span className={`px-3 py-1 rounded-lg text-[10.5px] font-bold uppercase tracking-wider border ${
                  r.status === 'ORDERED'
                    ? 'bg-success-soft text-success border-success/30'
                    : 'bg-accent-soft text-accent border-accent/30'
                }`}>
                  {r.status === 'ORDERED' ? 'Pedidos Gerados' : 'Em Cotação'}
                </span>
              </div>
            </button>
          ))}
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
                  <h3 className="text-base font-bold text-ink">Nova Lista de Necessidade & Rodada de Cotação</h3>
                  <p className="text-xs text-ink-muted">Quantidades armazenadas em unidade-base (ml / g / un).</p>
                </div>
                <button type="button" onClick={() => setShowNewRoundModal(false)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                  <X size={15} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-4 pr-1">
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
                    <input type="text" value={reqForm.eventLabel} onChange={(e) => setReqForm({ ...reqForm, eventLabel: e.target.value })} placeholder="Ex: Fim de semana / Inauguração" className="pos-input font-semibold" />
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
                    <span className="text-xs font-bold text-ink">Adicionar Insumos à Necessidade</span>
                    <button
                      type="button"
                      onClick={handleAddShortagesToReq}
                      className="h-8 px-3 rounded-xl bg-accent-soft text-accent border border-accent/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles size={12} /> Puxar Itens Abaixo do Mínimo
                    </button>
                  </div>

                  <input
                    type="text"
                    value={itemPickerQuery}
                    onChange={(e) => setItemPickerQuery(e.target.value)}
                    placeholder="Buscar insumo por nome ou SKU (ex: B-002)..."
                    className="pos-input h-10 text-xs font-semibold"
                  />

                  {itemPickerQuery.trim().length > 0 && (
                    <div className="max-h-40 overflow-y-auto no-scrollbar flex flex-col gap-1 border border-solid-border rounded-xl p-1.5 bg-solid">
                      {filteredCatalog.length === 0 ? (
                        <span className="text-xs text-ink-muted p-2">Nenhum item encontrado.</span>
                      ) : filteredCatalog.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAddItemToReq(item)}
                          className="w-full px-3 py-2 rounded-lg text-left hover:bg-solid-panel flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <span className="font-bold text-ink truncate">
                            {item.sku ? `[${item.sku}] ` : ''}{item.name}
                          </span>
                          <span className="text-[11px] text-ink-muted shrink-0">
                            {item.packName} · {item.packContent} {item.baseUnit}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {reqForm.items.length > 0 && (
                    <div className="flex flex-col gap-2 pt-1">
                      {reqForm.items.map((item) => (
                        <div key={item.inventoryItemId} className="list-card px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <strong className="text-xs font-bold text-ink block truncate">
                              {item.sku ? `[${item.sku}] ` : ''}{item.name}
                            </strong>
                            <span className="text-[10.5px] text-ink-muted">
                              Embalagem padrão: {item.packName} ({item.packContent} {item.baseUnit})
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              step="any"
                              min="0"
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
      </div>
    );
  }

  // Tela 2: Detalhe & Comparador da Rodada
  const round = roundDetail?.round;
  const evaluation = roundDetail?.evaluation;
  const summary = evaluation?.summary || {};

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
              <strong className="text-base font-black text-ink truncate">{round?.title || 'Rodada de Cotação'}</strong>
              <span className="text-xs font-bold text-accent">{round?.shortCode}</span>
            </div>
            <span className="text-xs text-ink-muted">
              Setor: {round?.sector || 'Geral'} · Ref.: {evaluation?.referenceDate || '—'} · Total estimado: <strong className="text-ink">{formatCurrency(summary.estimatedTotal || 0)}</strong>
              {summary.estimatedV06Savings > 0 ? ` · Economia vs 2ª: ${formatCurrency(summary.estimatedV06Savings)}` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isManager && summary.provisionalLines > 0 && (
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
              onClick={() => quotes.actions.setPlanningMode('EXCEL_V06')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${planningMode === 'EXCEL_V06' ? 'bg-accent text-white' : 'text-ink-muted'}`}
            >
              Cenário Excel V06
            </button>
            <button
              type="button"
              onClick={() => quotes.actions.setPlanningMode('OPERATIONAL')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${planningMode === 'OPERATIONAL' ? 'bg-accent text-white' : 'text-ink-muted'}`}
            >
              Operacional (Saldo)
            </button>
          </div>

          <div className="flex items-center p-1 rounded-xl bg-solid-panel border border-solid-border text-[11px] font-bold">
            <button
              type="button"
              onClick={() => quotes.actions.setRankingMode('V06_UNIT_BASE')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${rankingMode === 'V06_UNIT_BASE' ? 'bg-accent text-white' : 'text-ink-muted'}`}
            >
              Ranking V06 (R$/base)
            </button>
            <button
              type="button"
              onClick={() => quotes.actions.setRankingMode('EFFECTIVE_COST')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${rankingMode === 'EFFECTIVE_COST' ? 'bg-accent text-white' : 'text-ink-muted'}`}
            >
              Custo Efetivo
            </button>
          </div>
        </div>
      </div>

      {quoteError && (
        <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {quoteError}
        </div>
      )}

      {loadingDetail ? (
        <div className="flex-1 flex items-center justify-center"><Loader2 size={26} className="animate-spin text-accent" /></div>
      ) : viewMode === 'SUPPLIER' ? (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-8 flex flex-col gap-3">
          {(evaluation?.bySupplier || []).map((group) => (
            <div key={group.supplierId || 'uncovered'} className="surface-solid rounded-3xl border border-solid-border overflow-hidden">
              <div className="px-5 py-3.5 bg-solid-panel border-b border-solid-border flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <strong className="text-sm font-bold text-ink">{group.supplierName}</strong>
                  <span className="text-xs text-ink-muted">{group.linesCount} linha(s)</span>
                  {group.belowMinOrder && (
                    <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold">
                      Abaixo do pedido mínimo ({formatCurrency(group.minOrderValue)})
                    </span>
                  )}
                  {group.provisionalLinesCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold">
                      {group.provisionalLinesCount} provisória(s)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <strong className="text-base font-black text-accent tabular-nums">{formatCurrency(group.effectiveTotal)}</strong>
                  {group.supplierId && (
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
                        ? `${line.chosenOffer.packsToOrder}x ${line.chosenOffer.offeredPackName} (${line.chosenOffer.offeredPackContent}${line.baseUnit}) · ${formatCurrency(line.lineTotal)}`
                        : 'Sem cotação elegível'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === 'SECTOR' ? (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-8 flex flex-col gap-3">
          {(evaluation?.bySector || []).map((group) => (
            <div key={group.sector} className="surface-solid rounded-3xl border border-solid-border p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-solid-border pb-3">
                <div>
                  <strong className="text-sm font-bold text-ink">{group.sector}</strong>
                  <span className="text-xs text-ink-muted block">
                    {group.coveredCount} coberta(s) · {group.uncoveredCount} sem cobertura · {group.provisionalCount} provisória(s)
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
        <div className="flex-1 overflow-y-auto no-scrollbar pb-8 flex flex-col gap-2.5">
          {(evaluation?.lines || []).map((line) => {
            const isExpanded = expandedLineId === line.id;
            const winner = line.chosenOffer;

            return (
              <div key={line.id} className="surface-solid rounded-3xl border border-solid-border overflow-hidden">
                <div
                  onClick={() => setExpandedLineId(isExpanded ? null : line.id)}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-solid-panel/50 transition-colors"
                >
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm font-bold text-ink truncate">
                        {line.sku ? `[${line.sku}] ` : ''}{line.itemName}
                      </strong>
                      {line.blockedByCatalog && (
                        <span className="px-2 py-0.5 rounded-md bg-danger-soft text-danger text-[10px] font-bold uppercase flex items-center gap-1">
                          <ShieldAlert size={10} /> {line.catalogStatus}
                        </span>
                      )}
                      {line.blockedByProvisional && (
                        <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[10px] font-bold uppercase flex items-center gap-1">
                          <AlertTriangle size={10} /> Provisória
                        </span>
                      )}
                      {line.isManualDecision && (
                        <span className="px-2 py-0.5 rounded-md bg-accent-soft text-accent text-[10px] font-bold uppercase">
                          Manual
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-muted mt-0.5">
                      Demanda: <strong>{line.activeDemandBase} {line.baseUnit}</strong>
                      {planningMode === 'OPERATIONAL' && (line.deductedStockBase > 0 || line.deductedOpenPoBase > 0)
                        ? ` (orig. ${line.excelBalanceBase} − saldo ${line.deductedStockBase} − aberto ${line.deductedOpenPoBase})`
                        : ''}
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
                          {winner.packsToOrder}x {winner.offeredPackName} ({winner.offeredPackContent}{line.baseUnit}) · {formatUnitBasePrice(winner.unitBasePrice, line.baseUnit)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-warning">Sem cotação elegível</span>
                    )}

                    <strong className="text-base font-black text-ink tabular-nums min-w-24 text-right">
                      {formatCurrency(line.lineTotal)}
                    </strong>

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
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-5 pb-4 pt-3 border-t border-solid-border bg-solid/50 flex flex-col gap-2">
                    {line.offers.length === 0 ? (
                      <span className="text-xs text-ink-muted py-2">
                        Nenhuma oferta cadastrada para este item. Clique em "+ Oferta" para iniciar a comparação.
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
                                  Provisória (confirmar disp./validade)
                                </span>
                              )}
                              {isChosen && (
                                <span className="px-2 py-0.5 rounded bg-success text-white text-[10px] font-bold flex items-center gap-1">
                                  <CheckCircle2 size={10} /> Selecionada
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-ink-muted tabular-nums mt-0.5">
                              {offer.eligible
                                ? `${formatUnitBasePrice(offer.unitBasePrice, offer.baseUnit)} · Pedir ${offer.packsToOrder} emb. = ${formatCurrency(offer.merchandiseTotal)}${offer.freightCost > 0 ? ` + frete ${formatCurrency(offer.freightCost)}` : ''}${offer.discountAmount > 0 ? ` − desc. ${formatCurrency(offer.discountAmount)}` : ''} (Efetivo: ${formatCurrency(offer.effectiveTotal)})`
                                : `Inelegível: ${offer.ineligibleReasons.join(' · ')}`}
                            </span>
                            {offer.selectionReason && (
                              <span className="text-[10.5px] font-semibold text-accent mt-0.5">
                                Justificativa: {offer.selectionReason}
                              </span>
                            )}
                          </div>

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

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Embalagem Ofertada</label>
                <input type="text" value={offerForm.offeredPackName} onChange={(e) => setOfferForm({ ...offerForm, offeredPackName: e.target.value })} placeholder="Ex: Garrafa / Caixa" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Conteúdo Real ({offerModalLine.baseUnit}) *</label>
                <input required type="text" inputMode="decimal" value={offerForm.offeredPackContent} onChange={(e) => setOfferForm({ ...offerForm, offeredPackContent: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="Ex: 750 ou 1000" className="pos-input font-bold tabular-nums" />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Preço da Embalagem (R$) *</label>
                <input required type="text" inputMode="decimal" value={offerForm.packPrice} onChange={(e) => setOfferForm({ ...offerForm, packPrice: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="Ex: 978.00" className="pos-input font-bold tabular-nums text-right" />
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
    </div>
  );
}
