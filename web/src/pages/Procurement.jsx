import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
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
  Flame,
  ChevronDown
} from 'lucide-react';
import { api } from '../services/api';
import { StageReveal } from '../components/common/StageReveal';
import { useScrollGrab } from '../hooks/useScrollGrab';
import { WorkspaceSectionMotion } from '../hooks/useSpatialMorph';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';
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

  const hubDrag = useScrollGrab();
  const actionsListDrag = useScrollGrab();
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
    const anchor = e?.currentTarget ?? null;
    const rect = anchor?.getBoundingClientRect() ?? null;
    stock.actions.setError('');
    if (!options.keepViewMode) {
      stock.actions.setViewMode('list');
    }
    setActiveModal({ id, rect, subTab: options.subTab || null, motion: { anchor, openRect: rect, returnRect: rect } });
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
      rect: null,
      subTab: options.subTab || null,
      motion: { ...prev?.motion, openRect: null }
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

  const cards = [
    { id: 'orders', title: 'Pedidos', subtitle: 'Compras e recebimentos', Icon: PackageCheck, tone: 'cash', subTab: 'PURCHASES',
      metrics: [['Pedidos abertos', summary.openOrdersCount || 0], ['A pagar', summary.unpaidOrdersCount || 0]],
      actions: [{ label: 'Novo pedido', Icon: ShoppingCart, onClick: handleOpenNewPurchase }, { label: 'Lançar NF', Icon: FileText, onClick: (e) => handleOpenReceiptForOrder(null, e) }] },
    { id: 'stock', title: 'Estoque', subtitle: 'Saldos, validade e etiquetas', Icon: Boxes, tone: 'entrada', subTab: 'ITEMS',
      metrics: [['Itens ativos', summary.activeItemsCount || 0], ['Atenção validade', criticalValidityCount, expiredLotsCount > 0 ? 'danger' : expiringSoonCount > 0 ? 'warning' : null]],
      actions: [{ label: 'Validade', Icon: CalendarClock, onClick: (e) => handleOpenSection('stock', e, { subTab: 'VALIDITY' }) }, canAdjustStock ? { label: 'Avarias', Icon: AlertTriangle, onClick: handleOpenLoss } : { label: 'Movimentos', Icon: History, onClick: (e) => handleOpenSection('stock', e, { subTab: 'MOVEMENTS' }) }] },
    { id: 'quotes', title: 'Cotações', subtitle: 'Comparador e fornecedores', Icon: Scale, tone: 'return', subTab: 'ROUNDS',
      metrics: [['Rodadas abertas', openQuoteRoundsCount], ['Fornecedores', stock.state.suppliers.length]],
      actions: [{ label: 'Rodadas', Icon: Scale, onClick: (e) => handleOpenSection('quotes', e, { subTab: 'ROUNDS' }) }, { label: 'Fornecedores', Icon: Truck, onClick: (e) => handleOpenSection('quotes', e, { subTab: 'SUPPLIERS' }) }] },
    { id: 'recipes', title: 'Fichas & Produção', subtitle: 'Receitas, pré-batches e metas', Icon: FlaskConical, tone: 'entrada',
      metrics: [['Fichas ativas', recipes.length], ['Preparos / lotes', subRecipesCount]],
      actions: [{ label: 'Fichas e produção', Icon: FlaskConical, onClick: (e) => handleOpenSection('recipes', e) }] }
  ];
  const projectedValue = projectedCmv.weightedCmvPct ?? projectedCmv.simpleAvgCmvPct;
  const formatMoney = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const financialGroups = [
    [
      ['Estoque valorizado', formatMoney(summary.stockValue || 0)],
      ['CMV projetado', projectedValue == null ? 'Pend.' : Number(projectedValue).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%']
    ],
    [
      ['Orçamento aberto', formatMoney(stages.budgetEstimatedTotal || 0)],
      ['Comprometido', formatMoney(summary.committedTotal || 0)]
    ],
    [
      ['Recebido (NFs)', formatMoney(summary.receivedTotal || 0)],
      ['Pago (conciliado)', formatMoney(summary.paidTotal || 0)]
    ]
  ];

  return (
    <>
      <StageReveal className="workspace-dashboard workspace-procurement pointer-events-auto no-scrollbar">
        <div {...hubDrag} className="procurement-hub-scroll no-scrollbar">
          <div className="workspace-operations procurement-card-grid">
            {cards.map(({ id, title, subtitle, Icon, tone, subTab, metrics, actions }) => (
              <article key={id} data-tutorial-zone={"compras-"+id} className="workspace-operation-card surface-glass-card procurement-card">
                <button type="button" className="workspace-operation-main procurement-card-main" onClick={(e) => handleOpenSection(id, e, { subTab })}>
                  <span className="procurement-card-heading">
                    <span className="workspace-icon" data-tone={tone}><Icon size={21} aria-hidden="true" /></span>
                    <span className="procurement-card-title"><strong>{title}</strong><small>{subtitle}</small></span>
                  </span>
                  <span className="procurement-card-metrics">
                    {metrics.map(([label, value, severity]) => <span key={label} className="procurement-card-stat"><span>{label}</span><b data-severity={severity || undefined}>{value}</b></span>)}

                  </span>
                </button>
                <div className="workspace-card-shortcuts">{actions.map(({ label, Icon: ActionIcon, onClick }) => <button key={label} type="button" title={label} onClick={onClick}><ActionIcon size={14} aria-hidden="true" /><span>{label}</span></button>)}</div>
              </article>
            ))}
          </div>
          <div className="procurement-overview-bottom">
            <section data-tutorial-zone="compras-finance" className="surface-glass procurement-overview-panel">
              <header className="procurement-overview-header"><h2>Resumo do setor</h2><PieChart size={19} aria-hidden="true" /></header>
              <div className="procurement-financial-grid">{financialGroups.map((group) => <dl key={group[0][0]} className="procurement-financial-group">{group.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>)}</div>
              <div className="procurement-report-links">
                <button type="button" onClick={(e) => handleOpenSection('cmv', e)}><TrendingUp size={16} aria-hidden="true" /> CMV & Preços</button>
                <button type="button" onClick={(e) => handleOpenSection('reports', e, { subTab: 'PURCHASES' })}><FileBarChart2 size={16} aria-hidden="true" /> Relatórios</button>
              </div>
            </section>
            <section className="surface-glass procurement-overview-panel procurement-actions-panel" >
              <header className="procurement-overview-header procurement-actions-desktop-heading"><h2>Ações imediatas</h2><span className="procurement-action-count tabular">{immediateActions.length}</span></header>
              <button type="button" className="procurement-actions-toggle" onClick={(e) => handleOpenSection('actions', e)}>
                <strong>Ações imediatas</strong><span className="procurement-action-count tabular">{immediateActions.length}</span><ChevronDown className="-rotate-90" size={18} aria-hidden="true" />
              </button>
              <div {...actionsListDrag} id="procurement-actions-list" className="procurement-actions-feed no-scrollbar">
                {immediateActions.length === 0 ? <div className="procurement-empty"><Clock size={22} /><span>Nenhuma pendência imediata.</span></div> : immediateActions.map((entry) => (
                  <div className="procurement-action-row" key={entry.id}>
                    <span className="procurement-action-icon" data-severity={entry.severity}>{entry.category === 'VALIDITY' ? <CalendarClock size={17} /> : entry.category === 'SPIKE' ? <Flame size={17} /> : <ShoppingCart size={17} />}</span>
                    <div className="procurement-action-copy"><strong title={entry.title}>{entry.title}</strong><small title={entry.meta}>{entry.meta}</small></div>
                    <button type="button" className="procurement-action-button" data-severity={entry.severity} onClick={entry.onClick}>{entry.actionLabel}</button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </StageReveal>
      <WorkspaceSectionMotion.Provider value={activeModal?.motion ?? null}>
        <div className="workspace-module contents pointer-events-auto" data-open={Boolean(activeModal) || undefined} data-module={activeModal ? 'procurement-' + activeModal.id : undefined}>
          {activeModal && <ProcurementSectionModal section={activeModal.id} initialSubTab={activeModal.subTab} originRect={activeModal.rect} onClose={handleCloseModal} onSwitchSection={handleSwitchSection} stock={stock} immediateActions={immediateActions} isManager={isManager} canAdjustStock={canAdjustStock} />}
        </div>
      </WorkspaceSectionMotion.Provider>
      <ProcurementQuickNav activeSection={activeModal?.id || null} onSwitch={(nextId) => handleSwitchSection(nextId)} expiredLotsCount={expiredLotsCount} />
    </>
  );
}
