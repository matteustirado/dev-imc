import { useState, useEffect, useMemo } from 'react';
import {
  ShoppingCart,
  CalendarClock,
  Flame,
  Download,
  AlertTriangle,
  PackageCheck,
  ChevronDown
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';
import { formatLabelDateOnly } from '../common/validityLabelPrinter';

const VALID_REPORT_TABS = new Set(['PURCHASES', 'VALIDITY', 'SPIKES']);

function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(';'),
    ...rows.map((r) => r.map(escapeCell).join(';'))
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ProcurementReportsTab({
  initialTab = 'PURCHASES',
  overview,
  purchases = [],
  invoices = [],
  movements = [],
  onOpenOrderReceipt,
  onOpenValidity
}) {
  const safeInitial = VALID_REPORT_TABS.has(initialTab) ? initialTab : 'PURCHASES';
  const [reportTab, setReportTab] = useState(safeInitial);
  const [validityPanel, setValidityPanel] = useState('lots');
  const purchasesDrag = useDragToScroll('y');
  const lotsDrag = useDragToScroll('y');
  const lossesDrag = useDragToScroll('y');
  const spikesDrag = useDragToScroll('y');

  useEffect(() => {
    if (VALID_REPORT_TABS.has(initialTab)) {
      setReportTab(initialTab);
    }
  }, [initialTab]);

  const queues = overview?.queues || {};
  const salesSpikes = queues.salesSpikes || [];
  const expiringLots = queues.expiringLots || [];

  const lossMovements = useMemo(
    () => (movements || []).filter((m) => m.kind === 'LOSS'),
    [movements]
  );

  const totalLossValue = useMemo(
    () => lossMovements.reduce((sum, m) => sum + Number(m.quantity || 0) * Number(m.unitCost || 0), 0),
    [lossMovements]
  );

  const exportPurchasesCsv = () => {
    downloadCsv(
      `relatorio_compras_${new Date().toISOString().split('T')[0]}.csv`,
      ['Pedido', 'Fornecedor', 'Entrega Prevista', 'Status', 'Total Contratado', 'Recebido', 'Pago', 'Status Pagamento'],
      purchases.map((p) => [
        p.shortCode,
        p.supplier,
        p.expectedDate || '',
        p.rawStatus,
        p.total.toFixed(2),
        p.receivedValue.toFixed(2),
        p.paidAmount.toFixed(2),
        p.paymentStatus
      ])
    );
  };

  const exportValidityLossesCsv = () => {
    downloadCsv(
      `relatorio_perdas_validade_${new Date().toISOString().split('T')[0]}.csv`,
      ['Data', 'Item', 'Quantidade', 'Unidade', 'Custo Unitario', 'Motivo', 'Responsavel'],
      lossMovements.map((m) => [
        new Date(m.occurredAt).toLocaleString('pt-BR'),
        m.itemName,
        m.quantity,
        m.unit,
        m.unitCost ?? 0,
        m.reason,
        m.actorName
      ])
    );
  };

  const exportSpikesCsv = () => {
    downloadCsv(
      `relatorio_picos_venda_${new Date().toISOString().split('T')[0]}.csv`,
      ['Produto', 'Categoria', 'Vendas 4h', 'Media Historica 4h', 'Aceleracao', 'Insumo Principal', 'Saldo Atual'],
      salesSpikes.map((s) => [
        s.productName,
        s.category,
        s.recentQty4h,
        s.baselineAvg4h,
        s.spikeRatio ? `${s.spikeRatio}x` : 'Novo pico',
        s.primaryStockName || '',
        s.primaryCurrentStock ?? ''
      ])
    );
  };

  return (
    <div className="procurement-reports flex-1 flex flex-col min-h-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="procurement-subtabs flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReportTab('PURCHASES')}
            className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 transition-colors ${
              reportTab === 'PURCHASES'
                ? 'bg-accent text-white border-accent shadow-sm'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            <ShoppingCart size={13} /> Compras
          </button>

          <button
            type="button"
            onClick={() => setReportTab('VALIDITY')}
            className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 transition-colors ${
              reportTab === 'VALIDITY'
                ? 'bg-accent text-white border-accent shadow-sm'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            <CalendarClock size={13} /> Validade
          </button>

          <button
            type="button"
            onClick={() => setReportTab('SPIKES')}
            className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 transition-colors ${
              reportTab === 'SPIKES'
                ? 'bg-accent text-white border-accent shadow-sm'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            <Flame size={13} /> Picos
          </button>
        </div>

        {reportTab === 'PURCHASES' && (
          <button
            type="button"
            onClick={exportPurchasesCsv}
            disabled={purchases.length === 0}
            className="procurement-report-export btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download size={13} /> Baixar CSV
          </button>
        )}

        {reportTab === 'VALIDITY' && (
          <button
            type="button"
            onClick={exportValidityLossesCsv}
            disabled={lossMovements.length === 0}
            className="procurement-report-export btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download size={13} /> Baixar CSV
          </button>
        )}

        {reportTab === 'SPIKES' && (
          <button
            type="button"
            onClick={exportSpikesCsv}
            disabled={salesSpikes.length === 0}
            className="procurement-report-export btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download size={13} /> Baixar CSV
          </button>
        )}
      </div>

      {reportTab === 'PURCHASES' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
            <div className="surface-solid rounded-2xl p-4 border border-solid-border">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted block">Total de Pedidos</span>
              <strong className="text-xl font-black text-ink tabular-nums">{purchases.length}</strong>
            </div>
            <div className="surface-solid rounded-2xl p-4 border border-solid-border">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted block">Comprometido</span>
              <strong className="text-xl font-black text-ink tabular-nums">
                {formatCurrency(overview?.summary?.committedTotal || 0)}
              </strong>
            </div>
            <div className="surface-solid rounded-2xl p-4 border border-solid-border">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted block">Recebidos</span>
              <strong className="text-xl font-black text-ink tabular-nums">
                {formatCurrency(overview?.summary?.receivedTotal || 0)}
              </strong>
            </div>
            <div className="surface-solid rounded-2xl p-4 border border-solid-border">
              <span className="text-[10.5px] font-bold uppercase text-ink-muted block">Pago</span>
              <strong className="text-xl font-black text-ink tabular-nums">
                {formatCurrency(overview?.summary?.paidTotal || 0)}
              </strong>
            </div>
          </div>

          <div
            {...purchasesDrag.dragProps}
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-6 cursor-grab active:cursor-grabbing"
          >
            <div className="flex flex-col gap-2">
              {purchases.length === 0 ? (
                <div className="py-12 text-center text-sm text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                  Nenhum pedido registrado para compor o relatório.
                </div>
              ) : purchases.map((po) => (
                <div key={po.id} className="list-card shrink-0 px-5 py-3.5 grid grid-cols-[1.1fr_1.6fr_1fr_1fr_1fr_auto] gap-3 items-center text-xs">
                  <strong className="font-bold text-ink tabular-nums">{po.shortCode}</strong>
                  <span className="font-semibold text-ink truncate">{po.supplier}</span>
                  <div className="text-right tabular-nums">
                    <span className="text-[10px] text-ink-muted block">Contratado</span>
                    <strong className="text-ink">{formatCurrency(po.total)}</strong>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-[10px] text-ink-muted block">Recebido</span>
                    <strong className="text-ink">{formatCurrency(po.receivedValue)}</strong>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-[10px] text-ink-muted block">Pago</span>
                    <strong className="text-ink">{formatCurrency(po.paidAmount)}</strong>
                  </div>
                  {['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.rawStatus) && onOpenOrderReceipt ? (
                    <button
                      type="button"
                      onClick={() => onOpenOrderReceipt(po)}
                      className="h-8 px-2.5 rounded-lg bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PackageCheck size={12} /> Receber
                    </button>
                  ) : (
                    <span className="text-[10.5px] font-bold text-ink-muted uppercase text-right">{po.rawStatus}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : reportTab === 'VALIDITY' ? (
        <div className="procurement-report-validity flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-hidden">
          <div className="procurement-report-accordion surface-solid rounded-3xl border border-solid-border p-5 flex flex-col gap-3 overflow-hidden" data-expanded={validityPanel === 'lots'}>
            <div className="flex items-center justify-between border-b border-solid-border pb-3 shrink-0">
              <button type="button" className="procurement-report-accordion-toggle" aria-expanded={validityPanel === 'lots'} onClick={() => setValidityPanel((previous) => previous === 'lots' ? null : 'lots')}><h3 className="text-sm font-bold text-ink">Lote crítico</h3><ChevronDown size={15} /></button>
              {onOpenValidity && (
                <button
                  type="button"
                  onClick={onOpenValidity}
                  className="btn-secondary h-8! px-3! rounded-xl! text-[11px]! font-bold cursor-pointer"
                >
                  Abrir Validades
                </button>
              )}
            </div>

            <div
              {...lotsDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col gap-2">
                {expiringLots.length === 0 ? (
                  <div className="py-10 text-center text-xs text-ink-muted">Nenhum lote vencido ou próximo do vencimento.</div>
                ) : expiringLots.map((lot) => (
                  <div key={lot.id} className="list-card shrink-0 px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <strong className="font-bold text-ink block truncate">{lot.itemName}</strong>
                      <span className="text-[10.5px] text-ink-muted">
                        Lote {lot.lotCode} · Val.: {formatLabelDateOnly(lot.expiresAt)} · {lot.remainingQty} {lot.unitLabel}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 border ${
                      lot.isExpired
                        ? 'bg-danger-soft text-danger border-danger/30'
                        : 'bg-warning-soft text-warning border-warning/30'
                    }`}>
                      {lot.isExpired ? 'Vencido' : 'Próx. 48h'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="procurement-report-accordion surface-solid rounded-3xl border border-solid-border p-5 flex flex-col gap-3 overflow-hidden" data-expanded={validityPanel === 'losses'}>
            <div className="flex items-center justify-between border-b border-solid-border pb-3 shrink-0">
              <button type="button" className="procurement-report-accordion-toggle" aria-expanded={validityPanel === 'losses'} onClick={() => setValidityPanel((previous) => previous === 'losses' ? null : 'losses')}><h3 className="text-sm font-bold text-ink">Histórico de perdas</h3><ChevronDown size={15} /></button>
              <strong className="text-sm font-black text-danger tabular-nums">
                {formatCurrency(totalLossValue)}
              </strong>
            </div>

            <div
              {...lossesDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col gap-2">
                {lossMovements.length === 0 ? (
                  <div className="py-10 text-center text-xs text-ink-muted">Nenhuma perda registrada na trilha recente.</div>
                ) : lossMovements.map((mov) => (
                  <div key={mov.id} className="list-card shrink-0 px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <strong className="font-bold text-ink block truncate">{mov.itemName}</strong>
                      <span className="text-[10.5px] text-ink-muted block truncate">
                        {mov.reason} · {new Date(mov.occurredAt).toLocaleDateString('pt-BR')} · {mov.actorName}
                      </span>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <strong className="text-danger block">-{mov.quantity} {mov.unit}</strong>
                      {mov.unitCost !== null && (
                        <span className="text-[10px] text-ink-muted">
                          {formatCurrency(mov.quantity * mov.unitCost)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div className="surface-solid rounded-2xl px-5 py-3.5 border border-solid-border flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <AlertTriangle size={16} className="text-warning shrink-0" />
              <span className="text-xs font-semibold text-ink">
                Comparativo automático das <strong>últimas 4 horas</strong> contra a média histórica de 14 dias por janela de 4h (gatilho ≥ 1,8×).
              </span>
            </div>
            <span className="text-xs font-bold text-ink-muted">{salesSpikes.length} item(ns) em pico</span>
          </div>

          <div
            {...spikesDrag.dragProps}
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-6 cursor-grab active:cursor-grabbing"
          >
            <div className="flex flex-col gap-2">
              {salesSpikes.length === 0 ? (
                <div className="py-12 text-center surface-solid rounded-3xl border border-dashed border-solid-border-strong text-sm text-ink-muted">
                  Nenhum produto com aceleração fora do padrão nas últimas 4 horas.
                </div>
              ) : salesSpikes.map((spike) => (
                <div key={spike.productId} className="list-card shrink-0 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm font-bold text-ink">{spike.productName}</strong>
                      <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning border border-warning/30 text-[10.5px] font-black tabular-nums">
                        {spike.spikeRatio ? `${spike.spikeRatio}× média` : 'Pico novo'}
                      </span>
                    </div>
                    <span className="text-xs text-ink-muted block mt-0.5">
                      {spike.category} · <strong>{spike.recentQty4h} un.</strong> nas últimas 4h (média: {spike.baselineAvg4h} un./4h)
                      {spike.primaryStockName
                        ? ` · Insumo: ${spike.primaryStockName} (saldo ${spike.primaryCurrentStock} ${spike.primaryStockUnit})`
                        : ''}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-ink-muted shrink-0">
                    Subir reposição do depósito
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
