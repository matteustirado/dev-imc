import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Download, Calendar, Loader2, Search, Table2, RefreshCcw, Printer, AlertTriangle, LayoutGrid, X } from 'lucide-react';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { QuickNavBar } from '../dashboard/QuickNavBar';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { useReports, REPORTS_DATA, PERIOD_OPTIONS } from './useReports';
import { downloadCSV, printReportPDF } from './exportUtils';
import './reports.css';

const CATEGORY_NAV = REPORTS_DATA.map(group => ({
  id: group.category, label: group.category, icon: group.items[0].icon
}));
const BACK = { id: 'back', label: 'Voltar aos módulos', icon: ArrowLeft };
const normalize = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function getFormattedDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function ReportPreview({ report, data, error, isRefreshing, onReset }) {
  const tableGrab = useScrollGrab({ axis: 'both' });
  return <div className="reports-preview">
    <div className="reports-preview-head">
      <div><strong>Prévia dos dados · {data.periodLabel}</strong><small>{data.rows.length} {data.rows.length === 1 ? 'registro encontrado' : 'registros encontrados'}</small></div>
      <div className="reports-actions">
        <button type="button" className="voucher-secondary" onClick={onReset}><RefreshCcw size={15} /> Refazer filtro</button>
        <button type="button" className="voucher-secondary" onClick={() => printReportPDF({ title: report.title, desc: report.desc, reportData: data })}><Printer size={15} /> Imprimir / PDF</button>
        <button type="button" className="btn-primary" disabled={!data.rows.length} onClick={() => downloadCSV(data.rows, data.columns, report.id, data)}><Download size={15} /> Baixar CSV</button>
      </div>
    </div>
    {isRefreshing && <p role="status" className="reports-muted">Atualizando dados.</p>}
    {error && <p role="alert" className="reports-muted">Não foi possível atualizar. A prévia mostra os últimos dados carregados.</p>}
    {(data.source || data.notes?.length > 0) && <div role={data.status === 'unavailable' ? 'alert' : 'status'} className="reports-info">
      <strong>{data.status === 'unavailable' ? 'Dados indisponíveis' : data.status === 'partial' ? 'Cobertura parcial' : 'Fonte'} · {data.source} · {data.timeZone}</strong>
      {data.notes?.map((note, i) => <p key={i}>{note}</p>)}
    </div>}
    {!!data.summary?.length && <div className="reports-kpis">
      {data.summary.map((kpi, i) => <div key={i} className="reports-kpi"><span>{kpi.label}</span><strong>{kpi.value}</strong></div>)}
    </div>}
    <div {...tableGrab} className="reports-table" tabIndex={0} role="region" aria-label="Tabela de resultados">
      <table style={{ minWidth: Math.max(260, data.columns.length * 125) }}>
        <thead><tr>{data.columns.map(col => <th key={col.key} scope="col" data-align={col.align}>{col.label}</th>)}</tr></thead>
        <tbody>{data.rows.length ? data.rows.map((row, i) => <tr key={i}>{data.columns.map(col =>
          <td key={col.key} data-align={col.align}>{row[col.key]}</td>
        )}</tr>) : <tr><td colSpan={data.columns.length} className="reports-empty-table">{data.status === 'unavailable' ? 'A fonte não permite calcular o indicador.' : 'Nenhum dado encontrado no período.'}</td></tr>}</tbody>
      </table>
    </div>
  </div>;
}

export function ReportsModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, { verticalInset: 0 });
  const { state, actions } = useReports();
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const { selectedReport, period, customDates, reportData, error, isGenerating, isRefreshing } = state;
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(CATEGORY_NAV[0].id);
  const [showSubnav, setShowSubnav] = useState(true);
  const titleId = useId();
  const listScrollRef = useRef(null);
  const searchRef = useRef(null);
  const grab = useScrollGrab({ suppressWithoutOverflow: true });
  const group = REPORTS_DATA.find(item => item.category === activeCategory);
  const terms = normalize(searchQuery.trim()).split(/\s+/).filter(Boolean);
  const reports = group.items.filter(item => terms.every(term => normalize(item.title + ' ' + item.desc).includes(term)));

  const handlePeriodSelect = useCallback(value => {
    actionsRef.current.setPeriod(value);
    if (value === 'custom') return;
    const today = new Date();
    const start = new Date(today);
    if (value === '7d') start.setDate(today.getDate() - 6);
    if (value === '30d') start.setDate(today.getDate() - 29);
    actionsRef.current.setCustomDates({ start: getFormattedDate(start), end: getFormattedDate(today) });
  }, []);

  useEffect(() => {
    if (selectedReport && !selectedReport.noDate && !customDates.start && !customDates.end && period !== 'custom') {
      handlePeriodSelect(period || '7d');
    }
  }, [selectedReport, customDates.start, customDates.end, period, handlePeriodSelect]);

  useEffect(() => {
    const escape = event => {
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      if (event.target instanceof Element && event.target.closest('.glass-date-panel')) return;
      event.preventDefault();
      event.stopPropagation();
      if (reportData) actions.setReportData(null);
      else if (selectedReport) actions.setSelectedReport(null);
      else triggerClose();
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [selectedReport, reportData, triggerClose, actions]);

  function resetReport() {
    actions.setError('');
    actions.setSelectedReport(null);
    actions.setReportData(null);
  }
  function selectCategory(id) {
    if (id === 'back') { setShowSubnav(false); return; }
    if (id === activeCategory) return;
    resetReport();
    setActiveCategory(id);
    setSearchQuery('');
    listScrollRef.current?.scrollTo({ top: 0 });
  }
  function search(value) {
    setSearchQuery(value);
    resetReport();
    listScrollRef.current?.scrollTo({ top: 0 });
  }
  function toggleReport(report) {
    actions.setError('');
    actions.setReportData(null);
    actions.setSelectedReport(selectedReport?.id === report.id ? null : report);
  }
  function changeDate(field, value) {
    actions.setPeriod('custom');
    actions.setCustomDates({ ...customDates, [field]: value });
  }

  return <>
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50"
      onClick={event => { if (event.target === backdropRef.current) triggerClose(); }}>
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="operation-window reports-window relative w-full min-w-0">
        <div ref={contentRef} className="operation-shell reports-shell" style={{ opacity: 0 }}>
          <header className="operation-header reports-header">
            <button type="button" className="operation-close cursor-pointer" aria-label="Fechar relatórios" onClick={triggerClose}><X size={18} /></button>
            <div className="reports-heading"><h1 id={titleId} className="operation-title">Relatórios</h1><p className="operation-subtitle">Auditoria, exportações e folhas de controle</p></div>
            {!showSubnav && <button type="button" className="operation-close reports-return-nav" aria-label="Mostrar categorias" onClick={() => setShowSubnav(true)}><LayoutGrid size={18} /></button>}
            <ModuleChatButton />
          </header>
          <section className="reports-body" aria-label={activeCategory}>
            <div className="reports-toolbar">
              <div className="reports-section-title"><h2>{activeCategory}</h2><span role="status">{reports.length} {reports.length === 1 ? 'relatório' : 'relatórios'}</span></div>
              <div className="history-search reports-search">
                <Search size={18} aria-hidden="true" />
                <input ref={searchRef} className="history-search-input" type="search" aria-label="Buscar relatório nesta seção" placeholder="Buscar relatório" value={searchQuery} onChange={event => search(event.target.value)} />
                {searchQuery && <button type="button" className="history-clear" aria-label="Limpar busca" onClick={() => { search(''); searchRef.current?.focus(); }}><X size={17} /></button>}
              </div>
            </div>
            <div {...grab} ref={listScrollRef} className="reports-scroll">
              {!reports.length ? <div className="history-state"><Search size={25} /><p>Nenhum relatório encontrado nesta seção.</p></div> :
                <div className="reports-grid">{reports.map(report => {
                  const expanded = selectedReport?.id === report.id;
                  const detailsId = titleId + '-' + report.id;
                  return <article key={report.id} className="lost-card reports-card" data-expanded={expanded}>
                    <button type="button" data-grab-option className="reports-card-toggle" aria-expanded={expanded} aria-controls={detailsId} onClick={() => toggleReport(report)}>
                      <span className="lost-thumb"><report.icon size={20} aria-hidden="true" /></span>
                      <span className="reports-card-copy"><strong>{report.title}</strong><small>{report.desc}</small></span>
                      <ChevronDown size={16} className="reports-chevron" aria-hidden="true" />
                    </button>
                    <div id={detailsId} hidden={!expanded} className="reports-details">
                      {expanded && <>
                        {error && !reportData && <div role="alert" className="reports-error"><AlertTriangle size={16} /><span>{error}</span></div>}
                        {!reportData ? <>
                          {report.noDate ? <div className="reports-info reports-no-date"><Calendar size={23} /><div><strong>Período não aplicável</strong><p>Relatório de posição instantânea. Dispensa filtros de data.</p></div></div> : <>
                            <span className="reports-muted font-semibold">Selecione o período</span>
                            <div className="reports-periods" role="group" aria-label="Período">
                              {PERIOD_OPTIONS.map(opt => <button key={opt.value} type="button" className="history-filter" aria-pressed={period === opt.value} onClick={() => handlePeriodSelect(opt.value)}>{opt.label}</button>)}
                            </div>
                            <div className="reports-dates">
                              <GlassDatePicker label="Data inicial" value={customDates.start} onChange={value => changeDate('start', value)} />
                              <GlassDatePicker label="Data final" value={customDates.end} onChange={value => changeDate('end', value)} />
                            </div>
                          </>}
                          <div className="reports-generate"><button type="button" className="btn-primary" disabled={isGenerating || (!report.noDate && (!customDates.start || !customDates.end))} onClick={actions.handleGenerate}>{isGenerating ? <Loader2 size={18} className="animate-spin" /> : <><Table2 size={16} /> Extrair dados</>}</button></div>
                        </> : <ReportPreview report={report} data={reportData} error={error} isRefreshing={isRefreshing} onReset={() => actions.setReportData(null)} />}
                      </>}
                    </div>
                  </article>;
                })}</div>}
            </div>
          </section>
        </div>
      </div>
    </div>
    <div className="reports-subnav" data-visible={showSubnav}>
      <QuickNavBar activeGroup="reports-categories" activeModule={activeCategory} modules={[BACK, ...CATEGORY_NAV]} onSwitch={selectCategory} showPresence={false} />
    </div>
  </>;
}
