import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  LayoutDashboard,
  Scale,
  PackageCheck,
  Boxes,
  FlaskConical,
  TrendingUp,
  CalendarClock,
  ShoppingCart,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Truck,
  History
} from 'lucide-react';
import { api } from '../services/api';
import { StageReveal } from '../components/common/StageReveal';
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

  const urgentRadar = useMemo(() => {
    const items = [];

    for (const lot of (queues.expiringLots || []).slice(0, 2)) {
      items.push({
        id: `lot-${lot.id}`,
        kind: lot.isExpired ? 'danger' : 'warning',
        title: lot.itemName,
        meta: lot.isExpired
          ? `Lote ${lot.lotCode} vencido — descartar ou revisar`
          : `Lote ${lot.lotCode} vence em breve`,
        actionLabel: 'Validade',
        onClick: (e) => handleOpenSection('stock', e, { subTab: 'VALIDITY' })
      });
    }

    for (const po of (queues.openOrders || []).slice(0, 2)) {
      items.push({
        id: `po-${po.id}`,
        kind: po.isOverdue ? 'danger' : 'info',
        title: `${po.shortCode} · ${po.supplier}`,
        meta: `${po.pendingItemsCount} linha(s) pendente(s) · ${formatCurrency(po.total)}`,
        actionLabel: 'Receber',
        onClick: (e) => handleOpenReceiptForOrder(po, e)
      });
    }

    const uncovered = (queues.belowMinItems || []).filter((i) => !i.coveredByOpenOrder).slice(0, 2);
    for (const item of uncovered) {
      items.push({
        id: `min-${item.id}`,
        kind: 'warning',
        title: item.name,
        meta: `Saldo ${item.currentStock} / Mín. ${item.minStock} ${item.unit} (pedir ${item.netGap})`,
        actionLabel: 'Comprar',
        onClick: (e) => handleOpenSmartPurchase([item], e)
      });
    }

    return items.slice(0, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queues]);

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

  const expiredLotsCount = summary.expiredLotsCount || 0;
  const expiringSoonCount = summary.expiringSoonLotsCount || 0;

  return (
    <>
      <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-16px))] md:w-[min(1360px,calc(100vw-32px))] max-h-full overflow-y-auto no-scrollbar flex flex-col gap-4 md:gap-5 px-3 py-4 md:px-5 md:py-5">

        <ProcurementQuickNav
          activeSection={activeModal?.id || null}
          onSwitch={(nextId) => handleSwitchSection(nextId)}
          expiredLotsCount={expiredLotsCount}
        />

        <div className="surface-glass-card rounded-3xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-5 md:gap-7">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Estoque Valorizado</span>
              <strong className="text-base md:text-lg font-black tabular-nums">
                {formatCurrency(summary.stockValue || 0)}
              </strong>
            </div>
            <div className="h-7 w-px bg-current/15 hidden sm:block" />
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Orçamento</span>
              <strong className="text-sm md:text-base font-bold tabular-nums opacity-90">
                {formatCurrency(stages.budgetEstimatedTotal || 0)}
              </strong>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Comprometido</span>
              <strong className="text-sm md:text-base font-bold tabular-nums text-amber-400">
                {formatCurrency(summary.committedTotal || 0)}
              </strong>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Recebido (NFs)</span>
              <strong className="text-sm md:text-base font-bold tabular-nums text-emerald-400">
                {formatCurrency(summary.receivedTotal || 0)}
              </strong>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Pago</span>
              <strong className="text-sm md:text-base font-bold tabular-nums text-sky-400">
                {formatCurrency(summary.paidTotal || 0)}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(expiredLotsCount > 0 || expiringSoonCount > 0) ? (
              <button
                type="button"
                onClick={(e) => handleOpenSection('stock', e, { subTab: 'VALIDITY' })}
                className={`h-9 px-3.5 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${
                  expiredLotsCount > 0
                    ? 'bg-danger-soft text-danger border-danger/40 animate-pulse'
                    : 'bg-warning-soft text-warning border-warning/40'
                }`}
              >
                <CalendarClock size={14} />
                <span>
                  {expiredLotsCount > 0
                    ? `${expiredLotsCount} lote(s) vencido(s)`
                    : `${expiringSoonCount} vence(m) em 48h`}
                </span>
              </button>
            ) : (
              <span className="h-9 px-3.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Validades em dia
              </span>
            )}
          </div>
        </div>

        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-5 shrink-0">
          <div
            onClick={(e) => handleOpenSection('central', e)}
            className="min-h-44 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group cursor-pointer relative"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Central</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 leading-snug">Necessidades & Alertas</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <LayoutDashboard size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Sem cobertura</span>
                  <span className={`text-[13px] font-bold tabular ${summary.uncoveredCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {summary.uncoveredCount || 0} {summary.uncoveredCount === 1 ? 'item' : 'itens'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Fila de revisão</span>
                  <span className="text-[13px] font-bold tabular">{summary.reviewCount || 0}</span>
                </div>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button
                type="button"
                onClick={(e) => handleOpenSection('central', e)}
                className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <span>Abrir Central</span>
                <ArrowUpRight size={14} className="text-accent shrink-0" />
              </button>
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
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 leading-snug">Motor V06 & Fornecedores</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Scale size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Rodadas abertas</span>
                  <span className="text-[13px] font-bold tabular">{openQuoteRoundsCount}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Fornecedores</span>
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
            onClick={(e) => handleOpenSection('orders', e, { subTab: 'PURCHASES' })}
            className="min-h-44 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.03] group cursor-pointer relative"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Pedidos & NFs</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 leading-snug">Compras & Recebimentos</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <PackageCheck size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Pedidos abertos</span>
                  <span className="text-[13px] font-bold tabular">
                    {summary.openOrdersCount || 0}
                    {summary.partialOrdersCount > 0 ? ` (${summary.partialOrdersCount} parc.)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">A pagar</span>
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
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 leading-snug">Saldos, Validade & Etiquetas</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Boxes size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-center gap-1.5 mt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Itens ativos</span>
                  <span className="text-[13px] font-bold tabular">{summary.activeItemsCount || 0}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold opacity-70">Etiquetas / Validade</span>
                  <span className={`text-[13px] font-bold tabular ${expiredLotsCount > 0 ? 'text-danger' : expiringSoonCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {expiredLotsCount > 0
                      ? `${expiredLotsCount} vencido(s)`
                      : expiringSoonCount > 0
                        ? `${expiringSoonCount} em 48h`
                        : 'Em dia'}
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
        </div>

        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 md:gap-5 shrink-0">
          <div
            onClick={(e) => handleOpenSection('recipes', e)}
            className="lg:col-span-4 min-h-48 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.02] group cursor-pointer"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Fichas & Produção</h2>
                  <p className="text-[12.5px] opacity-75 mt-0.5">Receitas, Pré-batch, Lotes & Metas</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <FlaskConical size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold opacity-70">Fichas versionadas</span>
                  <strong className="font-bold tabular">{recipes.length}</strong>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold opacity-70">Preparados / Xaropes</span>
                  <strong className="font-bold tabular text-emerald-400">{subRecipesCount}</strong>
                </div>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0">
              <button
                type="button"
                onClick={(e) => handleOpenSection('recipes', e)}
                className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <span>Gerenciar Fichas & Produzir Lotes</span>
                <ArrowUpRight size={14} className="text-accent shrink-0" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => handleOpenSection('cmv', e)}
            className="lg:col-span-4 min-h-48 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-[1.02] group cursor-pointer"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">CMV & Preços</h2>
                  <p className="text-[12.5px] opacity-75 mt-0.5">4 Custos, Simulador & Fechamento</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <TrendingUp size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold opacity-70">CMV Projetado (Simples)</span>
                  <strong className="font-bold tabular">
                    {projectedCmv.simpleAvgCmvPct !== null && projectedCmv.simpleAvgCmvPct !== undefined
                      ? `${Number(projectedCmv.simpleAvgCmvPct).toFixed(2)}%`
                      : 'Pend.'}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold opacity-70">CMV Projetado (Ponderado)</span>
                  <strong className="font-bold tabular text-accent">
                    {projectedCmv.weightedCmvPct !== null && projectedCmv.weightedCmvPct !== undefined
                      ? `${Number(projectedCmv.weightedCmvPct).toFixed(2)}%`
                      : 'Pend.'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0">
              <button
                type="button"
                onClick={(e) => handleOpenSection('cmv', e)}
                className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <span>Abrir Engenharia & Fechamento</span>
                <ArrowUpRight size={14} className="text-accent shrink-0" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 min-h-48 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-current/10 bg-current/5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Clock size={14} className="text-accent shrink-0" />
                <strong className="text-xs font-bold uppercase tracking-wider truncate">Ações Imediatas</strong>
              </div>
              <span className="text-[11px] font-bold opacity-60 tabular">
                {urgentRadar.length} {urgentRadar.length === 1 ? 'pendência' : 'pendências'}
              </span>
            </div>

            <div className="flex-1 p-3.5 flex flex-col justify-center gap-2">
              {urgentRadar.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center gap-1.5 py-4 opacity-70">
                  <CheckCircle2 size={22} className="text-emerald-400" />
                  <span className="text-xs font-bold">Operação de compras e estoque em dia.</span>
                  <span className="text-[11px] opacity-75">Nenhuma ruptura, atraso ou validade crítica agora.</span>
                </div>
              ) : (
                urgentRadar.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={entry.onClick}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-current/5 hover:bg-current/10 border border-current/10 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <strong className="text-xs font-bold block truncate">{entry.title}</strong>
                      <span className="text-[10.5px] opacity-70 block truncate">{entry.meta}</span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase shrink-0 border ${
                      entry.kind === 'danger'
                        ? 'bg-danger-soft text-danger border-danger/30'
                        : entry.kind === 'warning'
                          ? 'bg-warning-soft text-warning border-warning/30'
                          : 'bg-accent-soft text-accent border-accent/30'
                    }`}>
                      {entry.actionLabel}
                    </span>
                  </button>
                ))
              )}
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
