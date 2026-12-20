import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Scale,
  PackageCheck,
  Boxes,
  FlaskConical,
  PieChart,
  TrendingUp,
  FileBarChart2,
  CalendarClock,
  ShoppingCart,
  FileText,
  AlertTriangle,
  Clock,
  Truck,
  History,
  Flame
} from 'lucide-react';
import { api } from '../services/api';
import { StageReveal } from '../components/common/StageReveal';
import { useDragToScroll } from '../hooks/useDragToScroll';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';
import { formatCurrency } from '../components/checkin/useCheckIn';
import {
  useStock,
  INITIAL_INVOICE_FORM,
  INITIAL_PURCHASE_FORM,
  INITIAL_LOSS_FORM
} from '../components/estoque/useStock';
import { ProcurementQuickNav } from '../components/compras/ProcurementQuickNav';
import { ProcurementSectionModal } from '../components/compras/ProcurementSectionModal';

export function Procurement() {
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const isManager = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';
  const canAdjustStock = effectiveRole === 'SUPERVISOR' || isManager;

  const hubDrag = useDragToScroll('y');
  const actionsListDrag = useDragToScroll('y');
  const [activeModal, setActiveModal] = useState(null);

  const stock = useStock({
    includeOverview: true,
    includeMovements: true
  });

  const { data: quoteRounds = [] } = useQuery({
    queryKey: ['quote-rounds'],
    queryFn: async () => {
      const res = await api.get('/stock/quotes');
      return res.data;
    }
  });

  const { data: recipes = [] } = useQuery({
    queryKey: ['recipes'],
    queryFn: async () => {
      const res = await api.get('/stock/recipes');
      return res.data;
    }
  });

  const { data: cmvEngineering } = useQuery({
    queryKey: ['cmv-engineering'],
    queryFn: async () => {
      const res = await api.get('/stock/cmv/engineering');
      return res.data;
    }
  });

  const summary = stock.state.overview?.summary || {};
  const queues = stock.state.overview?.queues || {};
  const stages = cmvEngineering?.financialStages || {};
  const projectedCmv = cmvEngineering?.projectedSummary || {};

  const openQuoteRoundsCount = useMemo(
    () => quoteRounds.filter((r) => r.status === 'OPEN').length,
    [quoteRounds]
  );

  const subRecipesCount = useMemo(
    () => recipes.filter((r) => r.kind === 'SUB_RECIPE').length,
    [recipes]
  );

  const handleOpenSection = (id, e = null, options = {}) => {
    if (e?.stopPropagation) e.stopPropagation();
    const rect = e?.currentTarget ? e.currentTarget.getBoundingClientRect() : null;
    stock.actions.setError('');
    if (!options.keepViewMode) {
      stock.actions.setViewMode('list');
    }
    setActiveModal({ id, rect, subTab: options.subTab || null });
  };

  const handleCloseModal = () => {
    stock.actions.setError('');
    stock.actions.setViewMode('list');
    setActiveModal(null);
  };

  const handleSwitchSection = (nextId, options = {}) => {
    if (!nextId) {
      handleCloseModal();
      return;
    }
    stock.actions.setError('');
    if (!options.keepViewMode) {
      stock.actions.setViewMode('list');
    }
    setActiveModal((prev) => ({
      id: nextId,
      rect: prev?.rect || null,
      subTab: options.subTab || null
    }));
  };

  const handleOpenNewPurchase = (e) => {
    e?.stopPropagation?.();
    stock.actions.setPurchaseData(INITIAL_PURCHASE_FORM);
    stock.actions.setActiveTab('PURCHASES');
    stock.actions.setViewMode('form');
    handleOpenSection('orders', e, { subTab: 'PURCHASES', keepViewMode: true });
  };

  const handleOpenReceiptForOrder = (order, e) => {
    e?.stopPropagation?.();
    stock.actions.setInvoiceData({
      ...INITIAL_INVOICE_FORM,
      purchaseOrderId: order?.id || '',
      supplier: order?.supplier || ''
    });
    stock.actions.setActiveTab('INVOICES');
    stock.actions.setViewMode('form');
    handleOpenSection('orders', e, { subTab: 'INVOICES', keepViewMode: true });
  };

  const handleOpenSmartPurchase = (shortages, e) => {
    e?.stopPropagation?.();
    const items = (shortages || []).map((s) => {
      const ref = (stock.state.stockItems || []).find((i) => i.id === s.id);
      return {
        id: `smart-${s.id}`,
        inventoryItemId: s.id,
        name: s.name,
        unit: s.unit || ref?.unit || 'UN',
        unitCost: ref?.avgCost > 0 ? String(ref.avgCost) : '',
        packName: ref?.packName || '',
        unitsPerPack: ref?.unitsPerPack || 1,
        supplier: ref?.supplier || s.supplier || '',
        orderQty: Math.max(1, Number((s.netGap ?? (s.minStock - s.currentStock)).toFixed(4)))
      };
    });
    stock.actions.setPurchaseData({
      ...INITIAL_PURCHASE_FORM,
      supplier: items.length === 1 ? items[0].supplier : '',
      items
    });
    stock.actions.setActiveTab('PURCHASES');
    stock.actions.setViewMode('form');
    handleOpenSection('orders', e, { subTab: 'PURCHASES', keepViewMode: true });
  };

  const handleOpenLoss = (e) => {
    if (!canAdjustStock) return;
    e?.stopPropagation?.();
    stock.actions.setLossData(INITIAL_LOSS_FORM);
    stock.actions.setViewMode('loss');
    handleOpenSection('stock', e, { subTab: 'ITEMS', keepViewMode: true });
  };

  const immediateActions = [];

  for (const lot of (queues.expiringLots || []).slice(0, 3)) {
    immediateActions.push({
      id: `lot-${lot.id}`,
      category: 'VALIDITY',
      severity: lot.isExpired ? 'danger' : 'warning',
      title: lot.itemName,
      meta: lot.isExpired
        ? `Lote ${lot.lotCode} vencido — conferir e descartar`
        : `Lote ${lot.lotCode} próximo da validade — conferir`,
      actionLabel: lot.isExpired ? 'Descartar' : 'Conferir',
      onClick: (e) => handleOpenSection('stock', e, { subTab: 'VALIDITY' })
    });
  }

  for (const spike of (queues.salesSpikes || []).slice(0, 3)) {
    immediateActions.push({
      id: `spike-${spike.productId}`,
      category: 'SPIKE',
      severity: 'warning',
      title: spike.productName,
      meta: `${spike.recentQty4h} un. nas últimas 4h${spike.spikeRatio ? ` (${spike.spikeRatio}× média)` : ''} — subir reposição do estoque`,
      actionLabel: 'Ver Pico',
      onClick: (e) => handleOpenSection('reports', e, { subTab: 'SPIKES' })
    });
  }

  const uncovered = (queues.belowMinItems || []).filter((i) => !i.coveredByOpenOrder).slice(0, 4);
  for (const item of uncovered) {
    immediateActions.push({
      id: `buy-${item.id}`,
      category: 'BUY',
      severity: 'neutral',
      title: item.name,
      meta: `Saldo ${item.currentStock} / Mín. ${item.minStock} ${item.unit} — pedir ${item.netGap} ${item.unit}`,
      actionLabel: 'Pedir',
      onClick: (e) => handleOpenSmartPurchase([item], e)
    });
  }

  const expiredLotsCount = summary.expiredLotsCount || 0;
  const expiringSoonCount = summary.expiringSoonLotsCount || 0;
  const criticalValidityCount = expiredLotsCount + expiringSoonCount;

  return (
    <>
      <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-16px))] md:w-[min(1360px,calc(100vw-32px))] max-h-full flex flex-col overflow-hidden">
        <ProcurementQuickNav
          activeSection={activeModal?.id || null}
          onSwitch={(nextId) => handleSwitchSection(nextId)}
          expiredLotsCount={expiredLotsCount}
        />

        <div
          {...hubDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 py-4 md:px-5 md:py-5 cursor-grab active:cursor-grabbing"
        >
          <div className="flex flex-col gap-4 md:gap-5">
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-6 shrink-0">
              <div
                onClick={(e) => handleOpenSection('orders', e, { subTab: 'PURCHASES' })}
                className="min-h-44 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group cursor-pointer relative"
              >
                <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
                  <div className="flex items-start justify-between gap-3 w-full shrink-0">
                    <div className="min-w-0">
                      <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Pedidos</h2>
                      <p className="text-[12.5px] md:text-[13px] opacity-70 mt-0.5 leading-snug">Compras & Recebimentos</p>
                    </div>
                    <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                      <PackageCheck size={14} strokeWidth={2.5} />
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Pedidos abertos</span>
                      <span className="text-[13px] font-bold tabular">
                        {summary.openOrdersCount || 0}
                        {summary.partialOrdersCount > 0 ? ` (${summary.partialOrdersCount} parc.)` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">A pagar</span>
                      <span className="text-[13px] font-bold tabular">{summary.unpaidOrdersCount || 0}</span>
                    </div>
                  </div>
                </div>

                <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
                  <button
                    type="button"
                    onClick={handleOpenNewPurchase}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
                  >
                    <ShoppingCart size={13} /> Novo Pedido
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleOpenReceiptForOrder(null, e)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <FileText size={13} /> Lançar NF
                  </button>
                </div>
              </div>

              <div
                onClick={(e) => handleOpenSection('stock', e, { subTab: 'ITEMS' })}
                className="min-h-44 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group cursor-pointer relative"
              >
                <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
                  <div className="flex items-start justify-between gap-3 w-full shrink-0">
                    <div className="min-w-0">
                      <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Estoque</h2>
                      <p className="text-[12.5px] md:text-[13px] opacity-70 mt-0.5 leading-snug">Saldos, Validade & Etiquetas</p>
                    </div>
                    <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                      <Boxes size={14} strokeWidth={2.5} />
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Itens ativos</span>
                      <span className="text-[13px] font-bold tabular">{summary.activeItemsCount || 0}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Atenção validade</span>
                      <span className={`text-[13px] font-bold tabular ${expiredLotsCount > 0 ? 'text-danger' : ''}`}>
                        {criticalValidityCount} {criticalValidityCount === 1 ? 'lote' : 'lotes'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
                  <button
                    type="button"
                    onClick={(e) => handleOpenSection('stock', e, { subTab: 'VALIDITY' })}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
                  >
                    <CalendarClock size={13} /> Validade
                  </button>
                  {canAdjustStock ? (
                    <button
                      type="button"
                      onClick={handleOpenLoss}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <AlertTriangle size={13} className="text-danger" /> Avarias
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => handleOpenSection('stock', e, { subTab: 'MOVEMENTS' })}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <History size={13} /> Movimentos
                    </button>
                  )}
                </div>
              </div>

              <div
                onClick={(e) => handleOpenSection('quotes', e, { subTab: 'ROUNDS' })}
                className="min-h-44 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group cursor-pointer relative"
              >
                <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
                  <div className="flex items-start justify-between gap-3 w-full shrink-0">
                    <div className="min-w-0">
                      <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Cotações</h2>
                      <p className="text-[12.5px] md:text-[13px] opacity-70 mt-0.5 leading-snug">Fornecedores & Comparador</p>
                    </div>
                    <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                      <Scale size={14} strokeWidth={2.5} />
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Rodadas abertas</span>
                      <span className="text-[13px] font-bold tabular">{openQuoteRoundsCount}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Fornecedores</span>
                      <span className="text-[13px] font-bold tabular">{stock.state.suppliers.length}</span>
                    </div>
                  </div>
                </div>

                <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
                  <button
                    type="button"
                    onClick={(e) => handleOpenSection('quotes', e, { subTab: 'ROUNDS' })}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
                  >
                    <Scale size={13} /> Rodadas
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleOpenSection('quotes', e, { subTab: 'SUPPLIERS' })}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Truck size={13} /> Fornecedores
                  </button>
                </div>
              </div>

              <div
                onClick={(e) => handleOpenSection('recipes', e)}
                className="min-h-44 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group cursor-pointer relative"
              >
                <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
                  <div className="flex items-start justify-between gap-3 w-full shrink-0">
                    <div className="min-w-0">
                      <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Fichas & Produção</h2>
                      <p className="text-[12.5px] md:text-[13px] opacity-70 mt-0.5 leading-snug">Receitas, Pré-batch & Metas</p>
                    </div>
                    <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                      <FlaskConical size={14} strokeWidth={2.5} />
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Fichas ativas</span>
                      <span className="text-[13px] font-bold tabular">{recipes.length}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold opacity-65">Preparos / Lotes</span>
                      <span className="text-[13px] font-bold tabular">{subRecipesCount}</span>
                    </div>
                  </div>
                </div>

                <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
                  <button
                    type="button"
                    onClick={(e) => handleOpenSection('recipes', e)}
                    className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <span>Abrir Fichas & Produzir</span>
                    <ArrowUpRight size={14} className="text-accent shrink-0" />
                  </button>
                </div>
              </div>
            </div>

            <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-3.5 md:gap-6 shrink-0">
              <div className="surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden min-h-64">
                <div className="px-6 py-4 border-b border-current/10 bg-current/5 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold tracking-tight truncate">Resumo do Setor</h2>
                    <p className="text-[11.5px] opacity-65 truncate">Posição consolidada de estoque, compras e CMV</p>
                  </div>
                  <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center shrink-0">
                    <PieChart size={15} strokeWidth={2.3} />
                  </span>
                </div>

                <div className="flex-1 p-5 md:p-6 grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-4 content-center">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Estoque Valorizado</span>
                    <strong className="text-base md:text-lg font-black tabular-nums">
                      {formatCurrency(summary.stockValue || 0)}
                    </strong>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Orçamento Aberto</span>
                    <strong className="text-base md:text-lg font-bold tabular-nums opacity-90">
                      {formatCurrency(stages.budgetEstimatedTotal || 0)}
                    </strong>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Comprometido</span>
                    <strong className="text-base md:text-lg font-bold tabular-nums opacity-90">
                      {formatCurrency(summary.committedTotal || 0)}
                    </strong>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Recebido (NFs)</span>
                    <strong className="text-base md:text-lg font-bold tabular-nums opacity-90">
                      {formatCurrency(summary.receivedTotal || 0)}
                    </strong>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Pago (Conciliado)</span>
                    <strong className="text-base md:text-lg font-bold tabular-nums opacity-90">
                      {formatCurrency(summary.paidTotal || 0)}
                    </strong>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">CMV Projetado</span>
                    <strong className="text-base md:text-lg font-bold tabular-nums opacity-90">
                      {projectedCmv.weightedCmvPct !== null && projectedCmv.weightedCmvPct !== undefined
                        ? `${Number(projectedCmv.weightedCmvPct).toFixed(2)}%`
                        : projectedCmv.simpleAvgCmvPct !== null && projectedCmv.simpleAvgCmvPct !== undefined
                          ? `${Number(projectedCmv.simpleAvgCmvPct).toFixed(2)}%`
                          : 'Pend.'}
                    </strong>
                  </div>
                </div>

                <div className="flex h-12 border-t border-current/10 bg-current/5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleOpenSection('cmv', e)}
                    className="flex-1 flex items-center justify-center gap-2 px-4 text-[12.5px] font-bold opacity-80 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
                  >
                    <TrendingUp size={14} className="text-accent shrink-0" />
                    <span>CMV & Preços</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleOpenSection('reports', e, { subTab: 'PURCHASES' })}
                    className="flex-1 flex items-center justify-center gap-2 px-4 text-[12.5px] font-bold opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <FileBarChart2 size={14} className="text-accent shrink-0" />
                    <span>Relatórios</span>
                  </button>
                </div>
              </div>

              <div className="surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden min-h-64 max-h-84">
                <div className="px-6 py-4 border-b border-current/10 bg-current/5 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold tracking-tight truncate">Ações Imediatas</h2>
                    <p className="text-[11.5px] opacity-65 truncate">
                      Necessidades de compra, conferência de validade e picos de venda
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-current/10 text-[11px] font-bold tabular shrink-0">
                    {immediateActions.length}
                  </span>
                </div>

                {immediateActions.length === 0 ? (
                  <div className="flex-1 px-6 py-8 flex flex-col items-center justify-center text-center gap-1.5 opacity-65">
                    <Clock size={20} />
                    <span className="text-xs font-bold">Nenhuma pendência imediata no momento.</span>
                    <span className="text-[11px] opacity-80">
                      Alertas de compra, validade próxima e picos de saída aparecem aqui automaticamente.
                    </span>
                  </div>
                ) : (
                  <div
                    {...actionsListDrag.dragProps}
                    className="flex-1 min-h-0 overflow-y-auto no-scrollbar divide-y divide-current/10 cursor-grab active:cursor-grabbing"
                  >
                    {immediateActions.map((entry) => (
                      <div
                        key={entry.id}
                        className="px-6 py-3 flex items-center justify-between gap-3 hover:bg-current/5 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0">
                            {entry.category === 'VALIDITY' ? (
                              <CalendarClock size={15} className={entry.severity === 'danger' ? 'text-danger' : 'text-warning'} />
                            ) : entry.category === 'SPIKE' ? (
                              <Flame size={15} className="text-warning" />
                            ) : (
                              <ShoppingCart size={15} className="text-accent" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <strong className="text-xs font-bold block truncate">{entry.title}</strong>
                            <span className="text-[11px] opacity-70 block truncate">{entry.meta}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={entry.onClick}
                          className={`h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 border transition-colors cursor-pointer ${
                            entry.severity === 'danger'
                              ? 'bg-danger-soft text-danger border-danger/30 hover:bg-danger hover:text-white'
                              : entry.severity === 'warning'
                                ? 'bg-warning-soft text-warning border-warning/30 hover:bg-warning hover:text-white'
                                : 'bg-accent-soft text-accent border-accent/30 hover:bg-accent hover:text-white'
                          }`}
                        >
                          {entry.actionLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </StageReveal>

      <div className="contents pointer-events-auto">
        {activeModal && (
          <ProcurementSectionModal
            section={activeModal.id}
            initialSubTab={activeModal.subTab}
            originRect={activeModal.rect}
            onClose={handleCloseModal}
            onSwitchSection={handleSwitchSection}
            stock={stock}
            isManager={isManager}
            canAdjustStock={canAdjustStock}
          />
        )}
      </div>
    </>
  );
}
