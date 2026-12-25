function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeCsvCell(rawVal) {
  if (rawVal === null || rawVal === undefined) return '""';
  let str = String(rawVal);
  const trimmed = str.trim();
  const isPureNumber = /^-?\d+([.,]\d+)?$/.test(trimmed);

  if (!isPureNumber && /^\s*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

export function buildReportCSV(data,columns,reportData={}) {
  const fields=[...columns];
  const meta=[
    ['Fonte',reportData.source],['Período',reportData.periodLabel],['Fuso',reportData.timeZone],['Emitido em',reportData.generatedAt],['Cobertura',reportData.status],['Observações',reportData.notes?.join(' | ')]
  ].filter(([,value])=>value!=null&&value!=='');
  const headers=[...fields.map(c=>c.label),...meta.map(([label])=>label)].map(sanitizeCsvCell).join(';');
  return [headers,...(data||[]).map(row=>[...fields.map(c=>row[c.key]),...meta.map(([,v])=>v)].map(sanitizeCsvCell).join(';'))].join('\n');
}

export function downloadCSV(data, columns, filename, reportData={}) {
  if (!data || !data.length) return;
  const csvContent=buildReportCSV(data,columns,reportData);
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });

  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}_${Date.now()}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printReportPDF({ title, desc, reportData }) {
  if (!reportData) return;

  const company = reportData.company || {};
  const summary = reportData.summary || [];
  const columns = reportData.columns || [];
  const rows = reportData.rows || [];

  const companyMeta = [
    company.cnpj ? `CNPJ: ${company.cnpj}` : null,
    company.address || null,
    company.phone ? `Tel: ${company.phone}` : null
  ]
    .filter(Boolean)
    .join(' · ');

  const summaryHtml = summary.length > 0
    ? `<div class="summary">${summary
        .map(
          (s) =>
            `<div class="kpi"><span class="kpi-label">${escapeHtml(s.label)}</span><strong class="kpi-val">${escapeHtml(s.value)}</strong></div>`
        )
        .join('')}</div>`
    : '';

  const theadHtml = `<tr>${columns
    .map(
      (col) =>
        `<th style="text-align:${col.align === 'right' ? 'right' : 'left'}">${escapeHtml(col.label)}</th>`
    )
    .join('')}</tr>`;

  const tbodyHtml = rows.length === 0
    ? `<tr><td colspan="${columns.length}" style="text-align:center;padding:24px;color:#64748b;">${reportData.status==="unavailable" ? "Dados indisponíveis na fonte." : "Nenhum registro encontrado no período."}</td></tr>`
    : rows
        .map(
          (row) =>
            `<tr>${columns
              .map(
                (col) =>
                  `<td style="text-align:${col.align === 'right' ? 'right' : 'left'}">${escapeHtml(row[col.key])}</td>`
              )
              .join('')}</tr>`
        )
        .join('');

  const blindSignature = reportData.isBlindCount
    ? `<div class="signature"><div>Responsável pela Contagem: ______________________________________</div><div>Data: ____/____/______ &nbsp;&nbsp; Conferido por: ____________________________</div></div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 24px; color: #0f172a; background: #fff; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    .company { font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; }
    .meta { font-size: 11px; color: #475569; margin-top: 3px; }
    .report-title { font-size: 18px; font-weight: 800; margin: 0; }
    .report-desc { font-size: 11px; color: #475569; margin: 3px 0 0; }
    .period { text-align: right; font-size: 11px; color: #334155; white-space: nowrap; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .kpi-label { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .kpi-val { display: block; font-size: 15px; font-weight: 800; margin-top: 4px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f1f5f9; border-bottom: 1.5px solid #94a3b8; padding: 8px 10px; font-weight: 800; text-transform: uppercase; font-size: 10px; color: #334155; }
    td { overflow-wrap:anywhere; border-bottom: 1px solid #e2e8f0; padding: 8px 10px; font-variant-numeric: tabular-nums; }
    tr:nth-child(even) td { background: #fafafa; }
    .signature { margin-top: 36px; display: flex; flex-direction: column; gap: 18px; font-size: 12px; color: #334155; }
    @page { size: ${columns.length>6?"landscape":"portrait"}; } @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="company">${escapeHtml(company.name || 'Vórtice Club')}</div>
      ${companyMeta ? `<div class="meta">${escapeHtml(companyMeta)}</div>` : ''}
      <h1 class="report-title" style="margin-top:10px;">${escapeHtml(title)}</h1>
      <p class="report-desc">${escapeHtml(desc || '')}</p>
    </div>
    <div class="period">
      <div><strong>Período:</strong> ${escapeHtml(reportData.periodLabel || '')}</div>
      <div><strong>Emitido em:</strong> ${escapeHtml(new Date(reportData.generatedAt || Date.now()).toLocaleString('pt-BR'))}</div>
    </div>
  </div>
  ${summaryHtml}
  <div class="meta"><strong>Fonte:</strong> ${escapeHtml(reportData.source || 'Registros Vórtice')} · ${escapeHtml(reportData.timeZone || 'America/Sao_Paulo')} · ${escapeHtml(reportData.status === 'unavailable' ? 'Dados indisponíveis' : reportData.status === 'partial' ? 'Cobertura parcial' : 'Disponível')}</div>
  ${(reportData.notes||[]).map(note=>'<p class="meta">'+escapeHtml(note)+'</p>').join('')}
  <table>
    <thead>${theadHtml}</thead>
    <tbody>${tbodyHtml}</tbody>
  </table>
  ${blindSignature}
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=1024,height=768');
  if (!printWin) return;
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.focus();
  setTimeout(() => {
    printWin.print();
  }, 250);
}