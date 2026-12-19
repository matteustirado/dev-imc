import { useState, useMemo } from 'react';
import {
  TrendingUp,
  Scale,
  Wallet,
  PackageCheck,
  ShoppingCart,
  Calculator,
  Lock,
  Unlock,
  Loader2,
  AlertTriangle,
  SlidersHorizontal,
  CalendarRange,
  X
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';
import { useCmv } from './useCmv';

function formatCostOrPending(value) {
  if (value === null || value === undefined) return 'Pend.';
  return formatCurrency(value);
}

function formatCmvOrPending(value) {
  if (value === null || value === undefined) return 'Pend.';
  return `${Number(value).toFixed(2)}%`;
}

export function ProcurementCmvTab({ isManager = false }) {
  const rowsDrag = useDragToScroll('y');
  const closingDrag = useDragToScroll('y');
  const simDrag = useDragToScroll('y');

  const [subTab, setSubTab] = useState('ENGINEERING');
  const [costBasis, setCostBasis] = useState('recipe');
  const [simRow, setSimRow] = useState(null);
  const [simPrice, setSimPrice] = useState('');
  const [simTargetCmv, setSimTargetCmv] = useState('25');
  const [simCostKey, setSimCostKey] = useState('recipe');

  const { state, actions, mutations } = useCmv();
  const { startDate, endDate, engineering, closing, loadingEngineering, loadingClosing, cmvError } = state;

  const stages = engineering?.financialStages || {};
  const projected = engineering?.projectedSummary || {};
  const rows = engineering?.rows || [];

  const openSimulator = (row) => {
    setSimRow(row);
    setSimCostKey(row.costs[costBasis] !== null ? costBasis : 'recipe');
    setSimPrice(row.salePrice ? String(row.salePrice) : row.suggestedPrice ? String(row.suggestedPrice) : '');
    setSimTargetCmv(String(row.targetCmvPct || 25));
  };

  const simMetrics = useMemo(() => {
    if (!simRow) return null;
    const activeCost = simRow.costs?.[simCostKey];
    const price = parseFloat(String(simPrice || '').replace(',', '.'));
    const targetCmv = parseFloat(String(simTargetCmv || '').replace(',', '.'));

    const validCost = activeCost !== null && activeCost !== undefined && activeCost > 0;
    const validPrice = Number.isFinite(price) && price > 0;
    const validTarget = Number.isFinite(targetCmv) && targetCmv > 0 && targetCmv <= 100;

    return {
      activeCost: validCost ? activeCost : null,
      suggestedPrice: validCost && validTarget ? Number((activeCost / (targetCmv / 100)).toFixed(2)) : null,
      simulatedCmvPct: validCost && validPrice ? Number(((activeCost / price) * 100).toFixed(2)) : null,
      grossMarginBrl: validCost && validPrice ? Number((price - activeCost).toFixed(2)) : null
    };
  }, [simRow, simCostKey, simPrice, simTargetCmv]);

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ENGINEERING')}
            className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${
              subTab === 'ENGINEERING'
                ? 'bg-accent text-white border-accent shadow-sm'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            <TrendingUp size={13} /> Engenharia & 4 Custos ({rows.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('CLOSING')}
            className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${
              subTab === 'CLOSING'
                ? 'bg-accent text-white border-accent shadow-sm'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            <CalendarRange size={13} /> Fechamento por Período (Apurado × Teórico)
          </button>
        </div>

        {subTab === 'ENGINEERING' && (
          <div className="flex items-center p-1 rounded-xl bg-solid-panel border border-solid-border text-[11px] font-bold">
            {[
              { key: 'recipe', label: 'Ficha' },
              { key: 'quoted', label: 'Cotado' },
              { key: 'contracted', label: 'Contratado' },
              { key: 'physicalAvg', label: 'Médio Físico' }
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCostBasis(opt.key)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                  costBasis === opt.key ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {cmvError && (
        <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {cmvError}
        </div>
      )}

      {subTab === 'ENGINEERING' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <div className="surface-solid rounded-2xl p-4 border border-solid-border flex flex-col gap-1">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted flex items-center justify-between">
                <span>Orçamento Estimado</span>
                <Scale size={13} className="text-accent" />
              </span>
              <strong className="text-xl font-black text-ink tabular-nums">
                {formatCurrency(stages.budgetEstimatedTotal || 0)}
              </strong>
              <span className="text-[10.5px] text-ink-muted">Rodadas de cotação em aberto</span>
            </div>

            <div className="surface-solid rounded-2xl p-4 border border-solid-border flex flex-col gap-1">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted flex items-center justify-between">
                <span>Pedido Comprometido</span>
                <ShoppingCart size={13} className="text-warning" />
              </span>
              <strong className="text-xl font-black text-ink tabular-nums">
                {formatCurrency(stages.committedOrdersTotal || 0)}
              </strong>
              <span className="text-[10.5px] text-ink-muted">Pedidos abertos/parciais</span>
            </div>

            <div className="surface-solid rounded-2xl p-4 border border-solid-border flex flex-col gap-1">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted flex items-center justify-between">
                <span>Recebido (NF-e)</span>
                <PackageCheck size={13} className="text-success" />
              </span>
              <strong className="text-xl font-black text-success tabular-nums">
                {formatCurrency(stages.receivedTotal || 0)}
              </strong>
              <span className="text-[10.5px] text-ink-muted">Entradas confirmadas no físico</span>
            </div>

            <div className="surface-solid rounded-2xl p-4 border border-solid-border flex flex-col gap-1">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted flex items-center justify-between">
                <span>Pago (Conciliado)</span>
                <Wallet size={13} className="text-sky-400" />
              </span>
              <strong className="text-xl font-black text-ink tabular-nums">
                {formatCurrency(stages.paidTotal || 0)}
              </strong>
              <span className="text-[10.5px] text-ink-muted">Desembolso financeiro separado</span>
            </div>
          </div>

          <div className="surface-solid rounded-2xl px-5 py-3.5 border border-solid-border flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <span className="text-[10.5px] font-bold uppercase text-ink-muted block">CMV Projetado · Média Simples</span>
                <strong className="text-lg font-black text-ink tabular-nums">
                  {formatCmvOrPending(projected.simpleAvgCmvPct)}
                </strong>
              </div>
              <div className="h-8 w-px bg-solid-border hidden sm:block" />
              <div>
                <span className="text-[10.5px] font-bold uppercase text-ink-muted block">CMV Projetado · Ponderado</span>
                <strong className="text-lg font-black text-accent tabular-nums">
                  {formatCmvOrPending(projected.weightedCmvPct)}
                </strong>
                <span className="text-[10px] text-ink-muted block">{projected.weightBasis}</span>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-ink-muted">
              Indicadores projetados — nenhuma das duas médias representa CMV realizado.
            </span>
          </div>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="grid grid-cols-[1.8fr_0.9fr_0.9fr_0.9fr_0.9fr_0.9fr_1fr_1.1fr] gap-2.5 px-5 py-3 mb-2 text-[10.5px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong shrink-0">
              <span>Ficha / Produto</span>
              <span className="text-right">Custo Ficha</span>
              <span className="text-right">Cotado</span>
              <span className="text-right">Contratado</span>
              <span className="text-right">Médio Físico</span>
              <span className="text-right">Preço PDV</span>
              <span className="text-right">CMV / Margem</span>
              <span className="text-right pr-1">Ações</span>
            </div>

            <div
              {...rowsDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col gap-2">
                {loadingEngineering ? (
                  <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
                ) : rows.length === 0 ? (
                  <div className="py-12 text-center surface-solid rounded-3xl border border-dashed border-solid-border-strong text-sm text-ink-muted">
                    Cadastre fichas técnicas na aba <strong>Fichas & Produção</strong> para comparar os 4 custos e simular preços.
                  </div>
                ) : rows.map((row) => {
                  const activeCmv = row.cmvPct?.[costBasis];
                  const activeCost = row.costs?.[costBasis];
                  const activeMargin =
                    activeCost !== null && row.salePrice && row.salePrice > 0
                      ? Number((row.salePrice - activeCost).toFixed(2))
                      : null;
                  const isAboveTarget = activeCmv !== null && activeCmv > row.targetCmvPct;

                  return (
                    <div
                      key={row.recipeId}
                      className="list-card shrink-0 grid grid-cols-[1.8fr_0.9fr_0.9fr_0.9fr_0.9fr_0.9fr_1fr_1.1fr] gap-2.5 items-center px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <strong className="text-sm font-bold text-ink truncate">
                            {row.name}{row.variantName ? ` · ${row.variantName}` : ''}
                          </strong>
                          <span className="text-[10px] font-bold text-ink-muted">v{row.versionNumber}</span>
                          {row.isFrozen && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[9.5px] font-bold uppercase">
                              Congelada
                            </span>
                          )}
                        </div>
                        <span className="text-[10.5px] text-ink-muted block truncate">
                          {row.productName || 'Sem vínculo PDV'}
                          {row.soldQty30d > 0 ? ` · ${row.soldQty30d} un. (30d)` : ''}
                        </span>
                      </div>

                      <div className="text-right tabular-nums">
                        <strong className={`text-xs font-bold block ${costBasis === 'recipe' ? 'text-accent' : 'text-ink'}`}>
                          {formatCostOrPending(row.costs.recipe)}
                        </strong>
                        {row.hasUnpricedComponents && (
                          <span className="text-[9.5px] font-bold text-warning">Insumo s/ custo</span>
                        )}
                      </div>

                      <div className="text-right tabular-nums">
                        <strong className={`text-xs font-bold block ${costBasis === 'quoted' ? 'text-accent' : 'text-ink'}`}>
                          {formatCostOrPending(row.costs.quoted)}
                        </strong>
                        <span className="text-[9.5px] text-ink-muted">{row.quotedCoveragePct}% cot.</span>
                      </div>

                      <div className="text-right tabular-nums">
                        <strong className={`text-xs font-bold block ${costBasis === 'contracted' ? 'text-accent' : 'text-ink'}`}>
                          {formatCostOrPending(row.costs.contracted)}
                        </strong>
                        <span className="text-[9.5px] text-ink-muted">{row.contractedCoveragePct}% ped.</span>
                      </div>

                      <div className="text-right tabular-nums">
                        <strong className={`text-xs font-bold block ${costBasis === 'physicalAvg' ? 'text-accent' : 'text-ink'}`}>
                          {formatCostOrPending(row.costs.physicalAvg)}
                        </strong>
                        {!row.physicalComplete && (
                          <span className="text-[9.5px] text-ink-muted">Incompl.</span>
                        )}
                      </div>

                      <div className="text-right tabular-nums">
                        <strong className="text-xs font-bold text-ink block">
                          {row.salePrice ? formatCurrency(row.salePrice) : 'Sem preço'}
                        </strong>
                        {row.suggestedPrice && (
                          <span className="text-[9.5px] text-ink-muted">Sug. {formatCurrency(row.suggestedPrice)}</span>
                        )}
                      </div>

                      <div className="text-right tabular-nums">
                        <strong className={`text-xs font-black block ${
                          activeCmv === null
                            ? 'text-warning'
                            : isAboveTarget
                              ? 'text-danger'
                              : 'text-success'
                        }`}>
                          {formatCmvOrPending(activeCmv)}
                        </strong>
                        <span className="text-[10px] text-ink-muted block">
                          {activeMargin !== null ? `MB ${formatCurrency(activeMargin)}` : 'Indisponível'}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSimulator(row)}
                          className="h-8 px-2.5 rounded-lg bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-ink text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                          title="Simular preço e CMV"
                        >
                          <SlidersHorizontal size={12} /> Simular
                        </button>

                        {isManager && row.versionId && (
                          <button
                            type="button"
                            onClick={() => mutations.freezeVersionMutation.mutate(row.versionId)}
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                              row.isFrozen
                                ? 'bg-sky-500/20 border-sky-500/40 text-sky-400 hover:bg-sky-500 hover:text-white'
                                : 'bg-solid-panel border-solid-border text-ink-muted hover:text-ink'
                            }`}
                            title={row.isFrozen ? 'Descongelar versão da ficha' : 'Congelar versão para fechamento'}
                          >
                            {row.isFrozen ? <Lock size={13} /> : <Unlock size={13} />}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          {...closingDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
        >
          <div className="flex flex-col gap-4">
            <div className="surface-solid rounded-3xl p-4 border border-solid-border flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => actions.setStartDate(e.target.value)}
                    className="pos-input h-9 text-xs font-bold tabular-nums"
                  />
                  <span className="text-xs font-bold text-ink-muted">até</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => actions.setEndDate(e.target.value)}
                    className="pos-input h-9 text-xs font-bold tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {[
                    { id: '7D', label: '7 dias' },
                    { id: '15D', label: '15 dias' },
                    { id: '30D', label: '30 dias' },
                    { id: 'MONTH', label: 'Mês atual' }
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => actions.applyPreset(p.id)}
                      className="h-9 px-3 rounded-xl bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-xs font-bold text-ink-muted transition-colors cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <span className="text-[11px] text-ink-muted">
                {closing?.period?.valuationPolicy || 'Valoração a Custo Médio Móvel + NFs confirmadas.'}
              </span>
            </div>

            {loadingClosing ? (
              <div className="py-14 flex justify-center"><Loader2 size={26} className="animate-spin text-accent" /></div>
            ) : closing ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 shrink-0">
                  <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-ink-muted">Receita de Produtos (Período)</span>
                    <strong className="text-2xl font-black text-ink tabular-nums">
                      {formatCurrency(closing.theoreticalCmv.periodRevenueBrl)}
                    </strong>
                    <span className="text-xs text-ink-muted">
                      {closing.theoreticalCmv.soldUnitsCount} un. vendidas · {closing.theoreticalCmv.mappedRevenuePct}% com ficha/composição
                    </span>
                  </div>

                  <div className="surface-solid rounded-3xl p-5 border border-accent/35 flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-accent">CMV Teórico Realizado</span>
                    <div className="flex items-baseline justify-between gap-2">
                      <strong className="text-2xl font-black text-ink tabular-nums">
                        {formatCurrency(closing.theoreticalCmv.theoreticalCmvBrl)}
                      </strong>
                      <span className="text-base font-black text-accent tabular-nums">
                        {formatCmvOrPending(closing.theoreticalCmv.theoreticalCmvPct)}
                      </span>
                    </div>
                    <span className="text-xs text-ink-muted">
                      Vendas efetivas × custo de ficha/composição
                    </span>
                  </div>

                  <div className="surface-solid rounded-3xl p-5 border border-success/35 flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-success">CMV Apurado por Inventário</span>
                    <div className="flex items-baseline justify-between gap-2">
                      <strong className="text-2xl font-black text-ink tabular-nums">
                        {formatCurrency(closing.inventoryCmv.measuredCmvBrl)}
                      </strong>
                      <span className="text-base font-black text-success tabular-nums">
                        {formatCmvOrPending(closing.inventoryCmv.measuredCmvPct)}
                      </span>
                    </div>
                    <span className="text-xs text-ink-muted">
                      Est. Inicial + Compras Líq. − Est. Final
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0">
                  <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-3">
                    <h3 className="text-sm font-bold text-ink border-b border-solid-border pb-2.5">
                      Fórmula do CMV Apurado (Inventário)
                    </h3>
                    <div className="flex flex-col gap-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">Estoque Inicial Valorizado ({closing.period.startDate})</span>
                        <strong className="tabular-nums text-ink">{formatCurrency(closing.inventoryCmv.openingStockValue)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-muted">(+) Entradas Confirmadas (NFs)</span>
                        <strong className="tabular-nums text-success">+ {formatCurrency(closing.inventoryCmv.receiptsValue)}</strong>
                      </div>
                      {closing.inventoryCmv.reversalsValue > 0 && (
                        <div className="flex justify-between">
                          <span className="text-ink-muted">(−) Estornos de Recebimento</span>
                          <strong className="tabular-nums text-danger">− {formatCurrency(closing.inventoryCmv.reversalsValue)}</strong>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-ink-muted">(−) Estoque Final Valorizado ({closing.period.endDate})</span>
                        <strong className="tabular-nums text-ink">− {formatCurrency(closing.inventoryCmv.closingStockValue)}</strong>
                      </div>
                      <div className="flex justify-between pt-2.5 border-t border-solid-border text-sm">
                        <strong className="text-ink">(=) CMV Apurado</strong>
                        <strong className="tabular-nums text-accent">{formatCurrency(closing.inventoryCmv.measuredCmvBrl)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-3">
                    <h3 className="text-sm font-bold text-ink border-b border-solid-border pb-2.5">
                      Ponte de Reconciliação (Apurado × Teórico)
                    </h3>
                    <div className="flex flex-col gap-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">CMV Teórico das Vendas</span>
                        <strong className="tabular-nums text-ink">{formatCurrency(closing.reconciliationBridge.theoreticalCmvBrl)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-muted">(+) Perdas, Avarias & Descartes de Validade</span>
                        <strong className="tabular-nums text-danger">+ {formatCurrency(closing.reconciliationBridge.lossesValue)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-muted">(+/−) Ajustes Líquidos de Contagem / Balanço</span>
                        <strong className="tabular-nums text-warning">{formatCurrency(closing.reconciliationBridge.adjustmentsNetValue)}</strong>
                      </div>
                      <div className="flex justify-between pt-2.5 border-t border-solid-border text-sm">
                        <strong className="text-ink">Divergência Não Explicada</strong>
                        <strong className={`tabular-nums ${Math.abs(closing.reconciliationBridge.unexplainedVarianceBrl) > 0.01 ? 'text-warning' : 'text-success'}`}>
                          {formatCurrency(closing.reconciliationBridge.unexplainedVarianceBrl)}
                        </strong>
                      </div>
                    </div>
                    {closing.theoreticalCmv.unmappedSalesRevenueBrl > 0 && (
                      <div className="mt-1 px-3 py-2 rounded-xl bg-warning-soft/50 border border-warning/35 text-[11px] font-semibold text-ink flex items-center gap-2">
                        <AlertTriangle size={13} className="text-warning shrink-0" />
                        <span>
                          {formatCurrency(closing.theoreticalCmv.unmappedSalesRevenueBrl)} em vendas ainda não têm ficha/custo vinculado.
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-3">
                  <h3 className="text-sm font-bold text-ink">Desempenho por Produto Vendido no Período</h3>
                  {closing.productSales.length === 0 ? (
                    <div className="py-8 text-center text-xs text-ink-muted">Nenhuma venda registrada no período selecionado.</div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {closing.productSales.map((p) => (
                        <div key={p.productId} className="list-card shrink-0 px-4 py-2.5 grid grid-cols-[2fr_0.8fr_1fr_1fr_1fr] gap-3 items-center text-xs">
                          <div className="min-w-0">
                            <strong className="font-bold text-ink block truncate">{p.productName}</strong>
                            <span className="text-[10.5px] text-ink-muted">{p.category} · {p.costSource}</span>
                          </div>
                          <span className="text-right font-bold tabular-nums text-ink">{p.qtySold}x</span>
                          <span className="text-right font-bold tabular-nums text-ink">{formatCurrency(p.revenue)}</span>
                          <span className="text-right font-bold tabular-nums text-ink-muted">
                            {p.theoreticalCost > 0 ? formatCurrency(p.theoreticalCost) : 'Sem ficha'}
                          </span>
                          <span className="text-right font-black tabular-nums text-accent">
                            {formatCmvOrPending(p.theoreticalCmvPct)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {simRow && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSimRow(null)}
        >
          <div
            {...simDrag.dragProps}
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-2xl max-h-[88vh] overflow-y-auto no-scrollbar flex flex-col gap-4 shadow-2xl cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center justify-between border-b border-solid-border pb-3">
              <div>
                <h3 className="text-base font-black text-ink flex items-center gap-2">
                  <Calculator size={16} className="text-accent" /> Simulador de Preço & CMV
                </h3>
                <p className="text-xs text-ink-muted">
                  {simRow.name}{simRow.variantName ? ` · ${simRow.variantName}` : ''} (simulação não altera custo físico nem histórico)
                </p>
              </div>
              <button type="button" onClick={() => setSimRow(null)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: 'recipe', label: 'Ficha', val: simRow.costs.recipe },
                { key: 'quoted', label: 'Cotado', val: simRow.costs.quoted },
                { key: 'contracted', label: 'Contratado', val: simRow.costs.contracted },
                { key: 'physicalAvg', label: 'Médio Físico', val: simRow.costs.physicalAvg }
              ].map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setSimCostKey(b.key)}
                  className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                    simCostKey === b.key
                      ? 'bg-accent-soft/40 border-accent'
                      : 'bg-solid-panel border-solid-border hover:border-ink/30'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase text-ink-muted block">{b.label}</span>
                  <strong className="text-sm font-black text-ink tabular-nums">
                    {formatCostOrPending(b.val)}
                  </strong>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Preço de Venda Simulado (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={simPrice}
                  onChange={(e) => setSimPrice(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))}
                  placeholder="Ex: 50.00"
                  className="pos-input font-black text-right tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">CMV-Alvo Desejado (%)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={simTargetCmv}
                  onChange={(e) => setSimTargetCmv(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))}
                  placeholder="25"
                  className="pos-input font-black text-center tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border">
                <span className="text-[10px] font-bold uppercase text-ink-muted block">Preço Sugerido</span>
                <strong className="text-base font-black text-accent tabular-nums">
                  {simMetrics?.suggestedPrice ? formatCurrency(simMetrics.suggestedPrice) : 'Pend.'}
                </strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border">
                <span className="text-[10px] font-bold uppercase text-ink-muted block">CMV Simulado</span>
                <strong className="text-base font-black text-ink tabular-nums">
                  {formatCmvOrPending(simMetrics?.simulatedCmvPct)}
                </strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border">
                <span className="text-[10px] font-bold uppercase text-ink-muted block">Margem Bruta Direta</span>
                <strong className="text-base font-black text-success tabular-nums">
                  {simMetrics?.grossMarginBrl !== null && simMetrics?.grossMarginBrl !== undefined
                    ? formatCurrency(simMetrics.grossMarginBrl)
                    : 'Pend.'}
                </strong>
              </div>
            </div>

            {simRow.components?.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-solid-border pt-3">
                <span className="text-xs font-bold text-ink-muted uppercase">Composição Comparada por Componente</span>
                {simRow.components.map((c) => (
                  <div key={c.id} className="grid grid-cols-[1.8fr_0.8fr_0.8fr_0.8fr_0.8fr] gap-2 text-[11px] px-3 py-2 rounded-xl bg-solid-panel border border-solid-border tabular-nums">
                    <span className="font-bold text-ink truncate">{c.quantity}{c.baseUnit} {c.itemName}</span>
                    <span className="text-right text-ink-muted">{formatCurrency(c.recipeLineCost)}</span>
                    <span className="text-right text-accent">{c.hasQuote ? formatCurrency(c.quotedLineCost) : '—'}</span>
                    <span className="text-right text-ink-muted">{c.hasContracted ? formatCurrency(c.contractedLineCost) : '—'}</span>
                    <span className="text-right text-ink-muted">{c.hasPhysical ? formatCurrency(c.physicalLineCost) : '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
