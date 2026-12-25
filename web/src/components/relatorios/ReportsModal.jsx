import {GlassDatePicker} from '../common/GlassDatePicker';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useEffect, useRef, useState, useCallback } from 'react';
import { X, Download, Calendar, Loader2, Search, Table2, RefreshCcw, Printer, AlertTriangle } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useReports, REPORTS_DATA, PERIOD_OPTIONS } from './useReports';
import { downloadCSV, printReportPDF } from './exportUtils';

function getFormattedDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ReportsModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);

  const { state, actions } = useReports();
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const { selectedReport, period, customDates, reportData, error, isGenerating, isRefreshing } = state;
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory,setActiveCategory]=useState('Todos');
  const normalize=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();

  const listScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  const handlePeriodSelect = useCallback((optValue) => {
    actionsRef.current.setPeriod(optValue);
    if (optValue === 'custom') return;

    const today = new Date();
    const endStr = getFormattedDate(today);
    let startStr = endStr;

    if (optValue === '7d') {
      const start = new Date();
      start.setDate(today.getDate() - 6);
      startStr = getFormattedDate(start);
    } else if (optValue === '30d') {
      const start = new Date();
      start.setDate(today.getDate() - 29);
      startStr = getFormattedDate(start);
    }

    actionsRef.current.setCustomDates({ start: startStr, end: endStr });
  }, []);

  useEffect(() => {
    if (
      selectedReport &&
      !selectedReport.noDate &&
      !customDates.start &&
      !customDates.end &&
      period !== 'custom'
    ) {
      handlePeriodSelect(period || '7d');
    }
  }, [selectedReport, customDates.start, customDates.end, period, handlePeriodSelect]);

  const handleDateChange = (field, value) => {
    actions.setPeriod('custom');
    actions.setCustomDates({ ...customDates, [field]: value });
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (reportData) {
          e.preventDefault();
          e.stopPropagation();
          actions.setReportData(null);
        } else if (selectedReport) {
          e.preventDefault();
          e.stopPropagation();
          actions.setSelectedReport(null);
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [selectedReport, reportData, triggerClose, actions]);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button')) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = listScrollRef.current.scrollTop;
    listScrollRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (listScrollRef.current) listScrollRef.current.style.cursor = '';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (listScrollRef.current) listScrollRef.current.style.cursor = '';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    listScrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const filteredReports = REPORTS_DATA.filter(group=>activeCategory==="Todos"||group.category===activeCategory).map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        normalize(item.title).includes(normalize(searchQuery)) ||
        normalize(item.desc).includes(normalize(searchQuery))
    )
  })).filter((group) => group.items.length > 0);

  const handleExportCSV = () => {
    if (reportData && selectedReport) {
      downloadCSV(reportData.rows, reportData.columns, selectedReport.id, reportData);
    }
  };

  const handlePrintPDF = () => {
    if (reportData && selectedReport) {
      printReportPDF({
        title: selectedReport.title,
        desc: selectedReport.desc,
        reportData
      });
    }
  };

  const toggleReport = (report) => {
    actions.setError('');
    if (selectedReport?.id === report.id) {
      actions.setSelectedReport(null);
      actions.setReportData(null);
    } else {
      actions.setSelectedReport(report);
      actions.setReportData(null);
    }
  };

  return (
    <div
      ref={backdropRef}
      className="workspace-wide-viewport fixed inset-0 z-50 flex items-center justify-center p-2 md:p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="workspace-wide-panel surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="workspace-wide-header flex flex-wrap md:flex-nowrap justify-between items-center gap-3 px-4 md:px-8 py-3 md:py-5 border-b border-current/10 bg-current/5 shrink-0 z-20">
            <div className="flex items-center gap-5">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">Central de Relatórios</h1>
                <p className="text-xs opacity-60 mt-0.5">Auditoria, Exportações e Folhas de Controle</p>
              </div>
              <ModuleChatButton />
            </div>

            <div className="flex items-center w-full md:w-auto">
              <div className="relative w-full md:w-64">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-ink-muted">
                  <Search size={16} />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pos-input h-10 pl-9 text-[13px] bg-solid-card shadow-sm"
                  placeholder="Buscar relatório..."
                />
              </div>
            </div>
          </div>

          <div className="shrink-0 flex overflow-x-auto no-scrollbar gap-2 px-3 py-2 md:px-8 border-b border-solid-border" aria-label="Categorias de relatório">
            {['Todos',...REPORTS_DATA.map(g=>g.category)].map(category=><button key={category} type="button" aria-pressed={activeCategory===category} onClick={()=>{setActiveCategory(category);actions.setSelectedReport(null);actions.setReportData(null);listScrollRef.current?.scrollTo({top:0});}} className={activeCategory===category?'btn-primary shrink-0 px-3 h-9 text-xs':'btn-secondary shrink-0 px-3 h-9 text-xs'}>{category}</button>)}
          </div>
          <div
            ref={listScrollRef}
            data-scroll-grab="legacy" onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            onPointerMove={handlePointerMove}
            className="flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar transition-all duration-300 ease-out p-3 md:p-8 cursor-grab active:cursor-grabbing"
          >
            {filteredReports.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 opacity-60 pointer-events-none">
                <Search size={32} className="text-ink-muted" />
                <span className="text-sm font-semibold">Nenhum relatório encontrado para "{searchQuery}"</span>
              </div>
            ) : (
              filteredReports.map((group, groupIdx) => (
                <div key={groupIdx} className="flex flex-col gap-4 mb-8 last:mb-0">
                  <h3 className="text-[11px] font-bold text-ink-muted uppercase tracking-widest pointer-events-none border-b border-solid-border pb-2">
                    {group.category}
                  </h3>

                  <div className="grid gap-4 transition-all duration-300 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((report) => {
                      const isSelected = selectedReport?.id === report.id;

                      return (
                        <div
                          key={report.id}
                          className={`flex flex-col transition-all duration-300 rounded-2xl border ${
                            isSelected
                              ? 'bg-(--color-solid-card) shadow-2xl col-span-1 md:col-span-2 lg:col-span-3 border-(--color-ink)'
                              : 'bg-(--color-solid) border-(--color-solid-border) hover:bg-(--color-solid-panel) hover:border-(--color-ink) hover:shadow-md group'
                          }`}
                        >
                          <div
                            onClick={(e) => {
                              if (drag.current.dragged) {
                                e.preventDefault();
                                e.stopPropagation();
                                return;
                              }
                              toggleReport(report);
                            }}
                            role="button" tabIndex={0} onKeyDown={(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleReport(report)}}} className="p-4 md:p-5 flex justify-between items-center cursor-pointer relative z-10"
                          >
                            <div className="flex gap-4 items-center min-w-0">
                              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-sm transition-colors border ${
                                isSelected
                                  ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid)'
                                  : 'bg-(--color-solid-panel) border-(--color-solid-border-strong) text-(--color-ink-muted) group-hover:bg-(--color-ink) group-hover:text-(--color-solid) group-hover:border-(--color-ink)'
                              }`}>
                                <report.icon size={20} />
                              </div>
                              <div className="flex flex-col min-w-0">
                                <strong className="text-[14px] font-bold text-(--color-ink) truncate">{report.title}</strong>
                                <span className={`text-[12px] mt-0.5 line-clamp-2 leading-snug font-medium transition-colors ${
                                  isSelected ? 'text-(--color-ink)' : 'text-(--color-ink-muted) group-hover:text-(--color-ink)'
                                }`}>
                                  {report.desc}
                                </span>
                              </div>
                            </div>

                            {isSelected && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); toggleReport(report); }}
                                className="w-8 h-8 rounded-full flex items-center justify-center bg-(--color-solid-panel) hover:bg-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) transition-colors shrink-0 cursor-pointer"
                              >
                                <X size={16} />
                              </button>
                            )}
                          </div>

                          {isSelected && (
                            <div className="flex flex-col border-t border-(--color-solid-border) animate-in fade-in slide-in-from-top-4 duration-300 p-3 md:p-5 bg-solid/30 rounded-b-2xl">

                              {error && (
                                <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold flex items-center gap-2">
                                  <AlertTriangle size={15} className="shrink-0" />
                                  <span>{error}</span>
                                </div>
                              )}

                              {!reportData && (
                                <div className="flex flex-col gap-5 w-full">

                                  <div className="w-full flex flex-col gap-4">
                                    {report.noDate ? (
                                      <div className="bg-solid-panel border border-solid-border-strong rounded-2xl p-5 flex items-center gap-4">
                                        <Calendar size={24} className="text-ink-muted shrink-0" />
                                        <div className="flex flex-col">
                                          <strong className="text-[13px] text-ink">Período Não Aplicável</strong>
                                          <p className="text-[11px] text-ink-muted leading-tight mt-0.5">Relatório de posição instantânea. Dispensa filtros de data.</p>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col gap-3">
                                        <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Selecione o Período</label>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                          {PERIOD_OPTIONS.map((opt) => (
                                            <button
                                              key={opt.value}
                                              type="button"
                                              onClick={() => handlePeriodSelect(opt.value)}
                                              className={`h-10 rounded-xl text-[12px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
                                                period === opt.value
                                                  ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                                                  : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                                              }`}
                                            >
                                              {opt.label}
                                            </button>
                                          ))}
                                        </div>

                                        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 mt-1 p-3 bg-solid-panel border border-solid-border-strong rounded-2xl animate-in fade-in slide-in-from-top-2">
                                          <div className="flex flex-col gap-1.5">
                                            <GlassDatePicker label="Data inicial" value={customDates.start} onChange={value=>handleDateChange("start",value)} />
                                          </div>
                                          <div className="flex flex-col gap-1.5">
                                            <GlassDatePicker label="Data final" value={customDates.end} onChange={value=>handleDateChange("end",value)} />
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  <div className="w-full flex justify-end border-t border-solid-border pt-5">
                                    <button
                                      type="button"
                                      onClick={actions.handleGenerate}
                                      disabled={isGenerating || (!report.noDate && (!customDates.start || !customDates.end))}
                                      className="btn-primary w-full md:w-auto px-10 h-11! text-[14px]! shadow-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      {isGenerating ? <Loader2 size={18} className="animate-spin" /> : <><Table2 size={16} strokeWidth={2.5} /> Extrair Dados</>}
                                    </button>
                                  </div>

                                </div>
                              )}

                              {reportData && (
                                <div className="flex flex-col gap-4 animate-in zoom-in-95 duration-300">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-col">
                                      <strong className="text-[13px] font-bold text-ink">
                                        Prévia dos Dados · {reportData.periodLabel}
                                      </strong>
                                      <span className="text-[11px] text-ink-muted">
                                        {reportData.rows.length} {reportData.rows.length === 1 ? 'registro encontrado' : 'registros encontrados'}.
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => actions.setReportData(null)}
                                        className="btn-secondary h-9 px-4 text-xs shadow-sm border border-solid-border-strong cursor-pointer text-ink-muted hover:text-ink"
                                      >
                                        <RefreshCcw size={14} /> Refazer Filtro
                                      </button>
                                      <button
                                        type="button"
                                        onClick={handlePrintPDF}
                                        className="btn-secondary h-9 px-4 text-xs shadow-sm border border-solid-border-strong cursor-pointer text-ink"
                                      >
                                        <Printer size={14} /> Imprimir / PDF
                                      </button>
                                      <button
                                        type="button"
                                        disabled={reportData.rows.length === 0}
                                        onClick={handleExportCSV}
                                        className="btn-primary h-9! px-4! text-xs! shadow-md cursor-pointer disabled:opacity-40"
                                      >
                                        <Download size={14} /> Baixar (.csv)
                                      </button>
                                    </div>
                                  </div>

                                  {isRefreshing && (
                                    <p role="status" className="text-xs text-ink-muted">Atualizando dados…</p>
                                  )}
                                  {error && (
                                    <p role="alert" className="text-xs text-ink-muted">Não foi possível atualizar. A prévia mostra os últimos dados carregados.</p>
                                  )}

                                  {(reportData.source || reportData.notes?.length > 0) && (
  <div role={reportData.status === "unavailable" ? "alert" : "status"} className="rounded-2xl border border-solid-border-strong bg-solid-panel p-3 text-xs space-y-1">
    <p className="font-semibold">{reportData.status === "unavailable" ? "Dados indisponíveis" : reportData.status === "partial" ? "Cobertura parcial" : "Fonte"} · {reportData.source} · {reportData.timeZone}</p>
    {reportData.notes?.map((note,index)=><p key={index} className="leading-relaxed text-ink-muted">{note}</p>)}
  </div>
)}
{reportData.summary?.length > 0 && (
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                      {reportData.summary.map((kpi, idx) => (
                                        <div key={idx} className="bg-solid-panel border border-solid-border-strong rounded-2xl px-4 py-3 flex flex-col gap-0.5">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted whitespace-normal break-words">{kpi.label}</span>
                                          <strong className="text-[15px] font-black text-ink tabular-nums whitespace-normal break-words">{kpi.value}</strong>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex flex-col border border-solid-border-strong rounded-2xl overflow-x-auto shadow-inner bg-solid-card max-h-87.5">

                                    <div style={{minWidth: Math.max(320,reportData.columns.length*125)}} className="flex items-center gap-4 px-4 py-3 border-b border-solid-border bg-solid/80 backdrop-blur-md shrink-0">
                                      {reportData.columns.map((col) => (
                                        <div key={col.key} className={`text-[10px] font-bold text-ink-muted uppercase tracking-wider whitespace-nowrap truncate ${col.width || 'flex-1'} ${col.align === 'right' ? 'text-right' : 'text-left'}`}>
                                          {col.label}
                                        </div>
                                      ))}
            </div>

                                    <div style={{minWidth: Math.max(320,reportData.columns.length*125)}} className="flex-1 overflow-y-auto no-scrollbar">
                                      {reportData.rows.length === 0 ? (
                                        <div className="py-12 text-center text-ink-muted text-xs font-semibold">{reportData.status === "unavailable" ? "A fonte não permite calcular o indicador." : "Nenhum dado encontrado no período."}</div>
                                      ) : (
                                        reportData.rows.map((row, rowIndex) => (
                                          <div key={rowIndex} className="flex items-center gap-4 px-4 py-3 border-b border-solid-border last:border-0 hover:bg-solid-panel/50 transition-colors">
                                            {reportData.columns.map((col) => (
                                              <div key={col.key} className={`text-[12px] font-semibold text-ink truncate ${col.width || 'flex-1'} ${col.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}>
                                                {row[col.key]}
                                              </div>
                                            ))}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}

                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

        </div>
      </div>
    </div>
  );
}