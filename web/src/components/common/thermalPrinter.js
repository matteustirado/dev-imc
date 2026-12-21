const receiptFontUrl = new URL('../../assets/receipt-font/inter-tight-receipt-latin.woff2', import.meta.url).href;
const formatCurrency = (value) => 'R$ ' + (Number(value) || 0).toFixed(2).replace('.', ',');

export const thermalColumns = (paperWidth) => paperWidth === 58 ? 32 : 38;

const PAPER_WIDTH_STORAGE_KEY = 'vortice_thermal_paper_width';

export function getSavedThermalPaperWidth() {
  try {
    const raw = Number(localStorage.getItem(PAPER_WIDTH_STORAGE_KEY));
    return raw === 58 ? 58 : 80;
  } catch {
    return 80;
  }
}

export function setSavedThermalPaperWidth(width) {
  const safe = width === 58 ? 58 : 80;
  try {
    localStorage.setItem(PAPER_WIDTH_STORAGE_KEY, String(safe));
  } catch {
    return safe;
  }
  return safe;
}

export function padLine(left, right, width) {
  const l = String(left || '');
  const r = String(right || '');
  const space = Math.max(1, width - l.length - r.length);
  return `${l.slice(0, Math.max(1, width - r.length - 1))}${' '.repeat(space)}${r}`;
}

export function centerLine(text, width) {
  const clean = String(text || '').trim();
  if (clean.length >= width) return clean.slice(0, width);
  const leftPad = Math.floor((width - clean.length) / 2);
  return `${' '.repeat(leftPad)}${clean}`;
}

export function companyLogoForPrint(company, fallbackSettings) {
  return company?.logo || fallbackSettings?.companyLogoBase64 || '';
}

function wrapReceiptLine(value, width) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (let word of words) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = '';
    }
    while (word.length > width) {
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

function companyHeader(info) {
  const raw = [info.name || 'VORTICE CLUB', info.cnpj && 'CNPJ: ' + info.cnpj,
    ...String(info.address || '').split(/\r\n?|\n/), info.phone && 'Tel: ' + info.phone];
  return raw.filter(Boolean).map((line, index) => centeredRow(line, index === 0));
}

function resolveCompanyInfo(company, fallbackSettings) {
  return {
    name: (company?.name || fallbackSettings?.companyName || 'VORTICE CLUB').toUpperCase(),
    cnpj: company?.cnpj || fallbackSettings?.cnpj || '',
    address: company?.address || fallbackSettings?.address || '',
    phone: company?.phone || fallbackSettings?.contactPhone || ''
  };
}

function columnsRow(label, value) {
  return { kind: 'columns', label, value };
}

function centeredRow(text, emphasis = false) {
  return { kind: 'center', text, emphasis };
}

function dividerRow(symbol) {
  return { kind: 'divider', symbol };
}

function thermalDocument(lines, columns) {
  return { lines: lines.filter((line) => line !== null), columns };
}

export function thermalDocumentText(document) {
  const { lines, columns } = document;
  return lines.flatMap((line) => {
    if (typeof line === 'string') return line;
    if (line.kind === 'columns') return padLine(line.label, line.value, columns);
    if (line.kind === 'center') return wrapReceiptLine(line.text, columns).map((part) => centerLine(part, columns));
    if (line.kind === 'divider') return line.symbol.repeat(columns);
    return line.text;
  }).join('\n');
}

export function buildTestPageDocument({ company, operatorName, paperWidth = 80 }) {
  const cols = thermalColumns(paperWidth);
  const divider = dividerRow('-');
  const heavy = dividerRow('=');
  const nowStr = new Date().toLocaleString('pt-BR');
  const ruler = { kind: 'ruler', text: Array.from({ length: cols }, (_, i) => (i + 1) % 10).join('') };

  const lines = [
    heavy,
    ...companyHeader(resolveCompanyInfo(company)),
    centeredRow('TESTE DE IMPRESSORA TÉRMICA', true),
    heavy,
    columnsRow('BOBINA:', `${paperWidth}mm (${cols} cols)`),
    columnsRow('DATA:', nowStr),
    columnsRow('OPERADOR:', operatorName || 'Sistema'),
    divider,
    'REGUA DE ALINHAMENTO:',
    ruler,
    divider,
    columnsRow('ITEM EXEMPLO 01', 'R$ 50,00'),
    columnsRow('ITEM EXEMPLO 02', 'R$ 25,50'),
    divider,
    columnsRow('TOTAL TESTE', 'R$ 75,50'),
    divider,
    'ACENTUAÇÃO: á é í ó ú ã ç Á É Í Ó Ú Ã Ç',
    'SIMBOLOS: R$ # @ % & * ( ) - + =',
    heavy,
    centeredRow('IMPRESSORA PRONTA PARA OPERACAO'),
    heavy,
    '',
    ''
  ];

  return thermalDocument(lines, cols);
}

export function buildReceiptDocument(receipt, paperWidth = 80) {
  const cols = thermalColumns(paperWidth);
  const divider = dividerRow('-');
  const company = receipt.company || {};

  const lines = [
    ...companyHeader(resolveCompanyInfo(company)),
    divider,
    centeredRow('COMPROVANTE NÃO FISCAL (2ª VIA)'),
    columnsRow('CHECKOUT:', `#${receipt.shortCode}`),
    columnsRow('DATA:', new Date(receipt.createdAt).toLocaleString('pt-BR')),
    columnsRow('OPERADOR:', receipt.actorName || 'Operador'),
    receipt.invoiceCpf ? columnsRow('CPF:', receipt.invoiceCpf, cols) : null,
    divider,
    'CLIENTE(S):',
    ...(receipt.accounts || []).map((acc) => {
      const lockerTag = acc.lockerNumber ? ` Arm.#${acc.lockerNumber}` : '';
      return `${acc.guestName} (${acc.comandaCode})${lockerTag}`;
    }),
    divider,
    columnsRow('QTD ITEM', 'TOTAL')
  ];

  for (const item of receipt.items || []) {
    lines.push(columnsRow(`${item.qty}x ${item.label}`, formatCurrency(item.subtotal)));
  }

  lines.push(divider);

  if (receipt.discount > 0) {
    const voucherTag = receipt.voucherCodes?.length > 0 ? ` (${receipt.voucherCodes.join(',')})` : '';
    lines.push(columnsRow(`DESCONTO${voucherTag}`, `-${formatCurrency(receipt.discount)}`));
  }

  lines.push(columnsRow('TOTAL', formatCurrency(receipt.total)));
  lines.push('');
  lines.push('PAGAMENTOS:');

  for (const pm of receipt.payments || []) {
    lines.push(columnsRow(pm.methodLabel || pm.method, formatCurrency(pm.amount)));
  }

  lines.push(columnsRow('RECEBIDO', formatCurrency(receipt.totalPaid)));

  if (receipt.change > 0) {
    lines.push(columnsRow('TROCO', formatCurrency(receipt.change)));
  }

  lines.push(divider);
  lines.push(centeredRow('Agradecemos a preferência!'));
  lines.push(centeredRow('Volte sempre.'));
  lines.push('');
  lines.push('');

  return thermalDocument(lines, cols);
}

export function buildCheckoutReceiptDocument(confirmationData, unitSettings, paperWidth = 80) {
  const cols = thermalColumns(paperWidth);
  const divider = dividerRow('-');
  const company = resolveCompanyInfo(confirmationData.company, unitSettings);

  const clientLines = confirmationData.linkedWristbands?.length > 0
    ? confirmationData.linkedWristbands.map((w) => `${w.guestName} (${w.comandaCode})`)
    : [confirmationData.guestName || 'Avulso'];

  const lines = [
    ...companyHeader(company),
    divider,
    centeredRow('COMPROVANTE NÃO FISCAL'),
    columnsRow('DATA:', new Date(confirmationData.timestamp || Date.now()).toLocaleString('pt-BR')),
    confirmationData.cpf ? columnsRow('CPF:', confirmationData.cpf, cols) : null,
    divider,
    'CLIENTE(S):',
    ...clientLines,
    divider,
    columnsRow('QTD ITEM', 'TOTAL')
  ];

  const activeItems = (confirmationData.items || []).filter((i) => !i.isCanceled);
  for (const item of activeItems) {
    lines.push(columnsRow(`${item.qty || 1}x ${item.label || ''}`, formatCurrency(item.subtotal)));
  }

  lines.push(divider);

  if (confirmationData.discountAmt > 0) {
    lines.push(columnsRow('DESCONTO', `-${formatCurrency(confirmationData.discountAmt)}`));
  }

  lines.push(columnsRow('TOTAL', formatCurrency(confirmationData.grandTotal)));
  lines.push('');
  lines.push('PAGAMENTOS:');

  for (const pm of confirmationData.paymentMethods || []) {
    lines.push(columnsRow(pm.method, formatCurrency(pm.amount)));
  }

  lines.push(columnsRow('RECEBIDO', formatCurrency(confirmationData.totalPaid)));

  if (confirmationData.change > 0) {
    lines.push(columnsRow('TROCO', formatCurrency(confirmationData.change)));
  }

  lines.push(divider);
  lines.push(centeredRow('Agradecemos a preferência!'));
  lines.push(centeredRow('Volte sempre.'));
  lines.push('');
  lines.push('');

  return thermalDocument(lines, cols);
}

export function buildCashMovementReceiptDocument({
  typeLabel,
  amount,
  reason,
  fiscalNumber,
  occurredAt,
  actorName,
  shiftShortCode,
  company,
  fallbackSettings,
  isReprint = false,
  paperWidth = 80
}) {
  const cols = thermalColumns(paperWidth);
  const divider = dividerRow('-');
  const info = resolveCompanyInfo(company, fallbackSettings);

  const lines = [
    ...companyHeader(info),
    divider,
    centeredRow(isReprint ? 'COMPROVANTE NÃO FISCAL (2ª VIA)' : 'COMPROVANTE NÃO FISCAL'),
    centeredRow(`COMPROVANTE DE ${typeLabel}`),
    columnsRow('CAIXA / TURNO:', `#${shiftShortCode || '-'}`),
    columnsRow('DATA:', new Date(occurredAt || Date.now()).toLocaleString('pt-BR')),
    actorName ? columnsRow('OPERADOR:', actorName, cols) : null,
    divider,
    '',
    columnsRow('VALOR:', formatCurrency(amount)),
    reason ? `MOTIVO: ${reason}` : null,
    fiscalNumber ? `ANEXO / NF: ${fiscalNumber}` : null,
    '',
    divider,
    'Assinatura do responsável:',
    '',
    '_'.repeat(cols),
    centeredRow('Operador / Supervisor'),
    '',
    ''
  ];

  return thermalDocument(lines, cols);
}

export function buildShiftCloseReceiptDocument(snapshot, fallbackCompany, fallbackSettings, { isReprint = false, paperWidth = 80 } = {}) {
  const cols = thermalColumns(paperWidth);
  const divider = dividerRow('-');
  const info = resolveCompanyInfo(snapshot.company || fallbackCompany, fallbackSettings);

  const lines = [
    ...companyHeader(info),
    divider,
    centeredRow(isReprint ? 'ENCERRAMENTO DE TURNO (2A VIA)' : 'ENCERRAMENTO DE TURNO'),
    columnsRow('CAIXA / TURNO:', `#${snapshot.shiftShortCode}`),
    columnsRow('OPERADOR:', snapshot.closedByName || snapshot.openedByName || '-'),
    columnsRow('DATA:', new Date(snapshot.closedAt || Date.now()).toLocaleString('pt-BR')),
    divider
  ];

  if (snapshot.initialBalance > 0) {
    lines.push('FUNDO DE TROCO INICIAL:');
    lines.push(columnsRow('Dinheiro', formatCurrency(snapshot.initialBalance)));
    lines.push(divider);
  }

  lines.push('VALORES DECLARADOS (GAVETA E MAQ):');
  lines.push(columnsRow('PIX', formatCurrency(snapshot.counts?.pix)));
  lines.push(columnsRow('Credito', formatCurrency(snapshot.counts?.credit)));
  lines.push(columnsRow('Debito', formatCurrency(snapshot.counts?.debit)));
  lines.push(columnsRow('Dinheiro', formatCurrency(snapshot.counts?.cash)));
  lines.push(divider);
  lines.push('RETIRADAS (SANGRIA / NF):');
  lines.push(columnsRow(`Sangrias (${snapshot.sangriasCount || 0})`, formatCurrency(snapshot.totalSangrias)));
  lines.push(columnsRow(`NFs Avulsas (${snapshot.nfsCount || 0})`, formatCurrency(snapshot.totalNfs)));
  lines.push(divider);
  lines.push(columnsRow('ESPECIE MOVIMENTADO', formatCurrency(snapshot.totalCashReported)));
  lines.push(columnsRow('TOTAL REPORTADO', formatCurrency(snapshot.grandTotalReported)));

  if (snapshot.observations) {
    lines.push(divider);
    lines.push('OBSERVACOES:');
    lines.push(snapshot.observations);
  }

  lines.push(divider);
  lines.push('Assinatura do responsável:');
  lines.push('');
  lines.push('_'.repeat(cols));
  lines.push(centeredRow('Operador / Supervisor'));
  lines.push('');
  lines.push('');

  return thermalDocument(lines, cols);
}

export const buildTestPageText = (...args) => thermalDocumentText(buildTestPageDocument(...args));
export const buildReceiptText = (...args) => thermalDocumentText(buildReceiptDocument(...args));
export const buildCheckoutReceiptText = (...args) => thermalDocumentText(buildCheckoutReceiptDocument(...args));
export const buildCashMovementReceiptText = (...args) => thermalDocumentText(buildCashMovementReceiptDocument(...args));
export const buildShiftCloseReceiptText = (...args) => thermalDocumentText(buildShiftCloseReceiptDocument(...args));

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderThermalContent(document) {
  if (!Array.isArray(document?.lines)) return '<pre>' + escapeHtml(document) + '</pre>';
  return document.lines.map((line) => {
    if (typeof line === 'string') {
      if (!line) return '<div class="space"></div>';
      const css = /^(CLIENTE\(S\)|PAGAMENTOS|OBSERVACOES|VALORES DECLARADOS|RETIRADAS|FUNDO DE TROCO)/.test(line) ? ' heading' : '';
      return '<div class="text' + css + '">' + escapeHtml(line) + '</div>';
    }
    if (line.kind === 'divider') return '<div class="divider' + (line.symbol === '=' ? ' heavy' : '') + '"></div>';
    if (line.kind === 'ruler') return '<div class="ruler">' + escapeHtml(line.text) + '</div>';
    if (line.kind === 'center') return '<div class="center' + (line.emphasis ? ' heading' : '') + '">' + escapeHtml(line.text) + '</div>';

    const total = /^(?:TOTAL(?:$| )|TROCO$|RECEBIDO$|VALOR:)/.test(String(line.label)) && /^-?R\$/.test(String(line.value));
    const className = total ? 'columns total' : line.label === 'QTD ITEM' ? 'columns heading' : 'columns';
    return '<div class="' + className + '"><span>' + escapeHtml(line.label) + '</span><span class="value">' + escapeHtml(line.value) + '</span></div>';
  }).join('\n');
}

function readableLogo(value) {
  if (typeof value !== 'string') return '';
  if (/^data:image\/(?:jpe?g|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(value)) return value;
  if (/^\/(?:api\/media\/branding\/|assets\/)[\w/.-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password &&
      /\/branding\/[\w-]+\/[a-f\d-]+\.(?:jpe?g|png|webp|gif)$/i.test(url.pathname)) return url.href;
  } catch {
    return '';
  }
  return '';
}

export async function printThermalDocument(text, paperWidthMm = getSavedThermalPaperWidth(), { logo } = {}) {
  paperWidthMm = paperWidthMm === 58 ? 58 : 80;
  const logoSrc = readableLogo(logo);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.title = 'Comprovante térmico';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  const fontSize = paperWidthMm === 58 ? '9pt' : '10pt';
  const rulerSize = paperWidthMm === 58 ? '10px' : '11px';
  const printableWidth = paperWidthMm === 80 ? 72 : 58;

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Impressao Termica</title>
    <style>
      @font-face {
        font-family: "Inter Tight";
        src: url("${receiptFontUrl}") format("woff2");
        font-weight: 500 750;
        font-style: normal;
        font-display: swap;
      }
      @page {
        size: auto;
        margin: 0;
      }
      html, body {
        margin: 0;
        max-width: ${printableWidth}mm;
        box-sizing: border-box;
        background: #fff;
        color: #000;
        font-family: "Inter Tight", Arial, sans-serif;
        font-size: ${fontSize};
        font-weight: 500;
        line-height: 1.34;
        font-variant-numeric: tabular-nums;
      }
      body { padding: 3mm 2mm; }
      .logo { display: block; max-width: 80%; max-height: 20mm; object-fit: contain; margin: 0 auto 2mm; }
      .divider { border-top: 1px solid #000; margin: 2mm 0; }
      .divider.heavy { border-top-width: 2px; }
      .space { height: 1.25mm; }
      .text { white-space: pre-wrap; overflow-wrap: anywhere; }
      .text.heading { margin-bottom: .6mm; }
      .heading, .total { font-weight: 750; }
      .total { font-size: 1.1em; }
      .center { text-align: center; overflow-wrap: anywhere; }
      .columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(2ch, max-content); gap: 2mm; align-items: baseline; padding-block: .25mm; break-inside: avoid; }
      .columns.total { padding-block: .45mm; }
      .columns span { min-width: 0; overflow-wrap: anywhere; }
      .value { text-align: right; max-width: 32mm; }
      .ruler, pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
      .ruler, pre { font: ${rulerSize} "Courier New", Courier, monospace; }
    </style>
  </head>
  <body>
    ${logoSrc ? `<img class="logo" src="${escapeHtml(logoSrc)}" alt="" />` : ''}
    ${renderThermalContent(text)}
  </body>
</html>`);
  doc.close();

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  const win = iframe.contentWindow;
  if (!win) {
    cleanup();
    return false;
  }

  const image = doc.querySelector('.logo');
  const pending = [];
  if (image) pending.push(image.decode().catch(() => image.remove()));
  if (doc.fonts && Array.isArray(text?.lines)) {
    pending.push(doc.fonts.load('500 ' + fontSize + ' "Inter Tight"').catch(() => {}));
    pending.push(doc.fonts.load('750 ' + fontSize + ' "Inter Tight"').catch(() => {}));
  }
  if (pending.length) {
    let timeout;
    try {
      await Promise.race([Promise.allSettled(pending), new Promise((resolve) => { timeout = setTimeout(resolve, 1500); })]);
      if (image && (!image.complete || !image.naturalWidth)) image.remove();
    } finally {
      clearTimeout(timeout);
    }
  }
  let cleanupTimer;
  win.addEventListener('afterprint', () => {
    clearTimeout(cleanupTimer);
    cleanup();
  }, { once: true });
  cleanupTimer = setTimeout(cleanup, 120000);
  try {
    win.focus();
    win.print();
    return true;
  } catch {
    clearTimeout(cleanupTimer);
    cleanup();
    return false;
  }
}

export function downloadTextFile(text, filename) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}