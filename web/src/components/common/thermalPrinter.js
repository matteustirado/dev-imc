import { formatCurrency } from '../checkin/useCheckIn';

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

function resolveCompanyInfo(company, fallbackSettings) {
  return {
    name: (company?.name || fallbackSettings?.companyName || 'VORTICE CLUB').toUpperCase(),
    cnpj: company?.cnpj || fallbackSettings?.cnpj || '',
    address: company?.address || fallbackSettings?.address || '',
    phone: company?.phone || fallbackSettings?.contactPhone || ''
  };
}

export function buildTestPageText({ company, operatorName, paperWidth = 80 }) {
  const cols = paperWidth === 58 ? 32 : 42;
  const divider = '-'.repeat(cols);
  const heavy = '='.repeat(cols);
  const nowStr = new Date().toLocaleString('pt-BR');
  const ruler = Array.from({ length: cols }, (_, i) => (i + 1) % 10).join('');

  const lines = [
    heavy,
    centerLine((company?.name || 'VORTICE CLUB').toUpperCase(), cols),
    company?.cnpj ? centerLine(`CNPJ: ${company.cnpj}`, cols) : null,
    centerLine('TESTE DE IMPRESSORA TERMICA', cols),
    heavy,
    padLine('BOBINA:', `${paperWidth}mm (${cols} cols)`, cols),
    padLine('DATA:', nowStr, cols),
    padLine('OPERADOR:', operatorName || 'Sistema', cols),
    divider,
    'REGUA DE ALINHAMENTO:',
    ruler,
    divider,
    padLine('ITEM EXEMPLO 01', 'R$ 50,00', cols),
    padLine('ITEM EXEMPLO 02', 'R$ 25,50', cols),
    divider,
    padLine('TOTAL TESTE', 'R$ 75,50', cols),
    divider,
    'ACENTUACAO: a e i o u c A E I O U C',
    'SIMBOLOS: R$ # @ % & * ( ) - + =',
    heavy,
    centerLine('IMPRESSORA PRONTA PARA OPERACAO', cols),
    heavy,
    '',
    ''
  ];

  return lines.filter((line) => line !== null).join('\n');
}

export function buildReceiptText(receipt, paperWidth = 80) {
  const cols = paperWidth === 58 ? 32 : 42;
  const divider = '-'.repeat(cols);
  const company = receipt.company || {};

  const lines = [
    centerLine((company.name || 'VORTICE CLUB').toUpperCase(), cols),
    company.cnpj ? centerLine(`CNPJ: ${company.cnpj}`, cols) : null,
    company.address ? centerLine(company.address, cols) : null,
    company.phone ? centerLine(`Tel: ${company.phone}`, cols) : null,
    divider,
    centerLine('COMPROVANTE NAO FISCAL (2A VIA)', cols),
    padLine('CHECKOUT:', `#${receipt.shortCode}`, cols),
    padLine('DATA:', new Date(receipt.createdAt).toLocaleString('pt-BR'), cols),
    padLine('OPERADOR:', receipt.actorName || 'Operador', cols),
    receipt.invoiceCpf ? padLine('CPF:', receipt.invoiceCpf, cols) : null,
    divider,
    'CLIENTE(S):',
    ...(receipt.accounts || []).map((acc) => {
      const lockerTag = acc.lockerNumber ? ` Arm.#${acc.lockerNumber}` : '';
      return `${acc.guestName} (${acc.comandaCode})${lockerTag}`;
    }),
    divider,
    padLine('QTD ITEM', 'TOTAL', cols)
  ];

  for (const item of receipt.items || []) {
    lines.push(padLine(`${item.qty}x ${item.label}`, formatCurrency(item.subtotal), cols));
  }

  lines.push(divider);

  if (receipt.discount > 0) {
    const voucherTag = receipt.voucherCodes?.length > 0 ? ` (${receipt.voucherCodes.join(',')})` : '';
    lines.push(padLine(`DESCONTO${voucherTag}`, `-${formatCurrency(receipt.discount)}`, cols));
  }

  lines.push(padLine('TOTAL', formatCurrency(receipt.total), cols));
  lines.push('');
  lines.push('PAGAMENTOS:');

  for (const pm of receipt.payments || []) {
    lines.push(padLine(pm.methodLabel || pm.method, formatCurrency(pm.amount), cols));
  }

  lines.push(padLine('RECEBIDO', formatCurrency(receipt.totalPaid), cols));

  if (receipt.change > 0) {
    lines.push(padLine('TROCO', formatCurrency(receipt.change), cols));
  }

  lines.push(divider);
  lines.push(centerLine('Agradecemos a preferencia!', cols));
  lines.push(centerLine('Volte sempre.', cols));
  lines.push('');
  lines.push('');

  return lines.filter((line) => line !== null).join('\n');
}

export function buildCheckoutReceiptText(confirmationData, unitSettings, paperWidth = 80) {
  const cols = paperWidth === 58 ? 32 : 42;
  const divider = '-'.repeat(cols);
  const company = resolveCompanyInfo(confirmationData.company, unitSettings);

  const clientLines = confirmationData.linkedWristbands?.length > 0
    ? confirmationData.linkedWristbands.map((w) => `${w.guestName} (${w.comandaCode})`)
    : [confirmationData.guestName || 'Avulso'];

  const lines = [
    centerLine(company.name, cols),
    company.cnpj ? centerLine(`CNPJ: ${company.cnpj}`, cols) : null,
    company.address ? centerLine(company.address, cols) : null,
    company.phone ? centerLine(`Tel: ${company.phone}`, cols) : null,
    divider,
    centerLine('COMPROVANTE NAO FISCAL', cols),
    padLine('DATA:', new Date(confirmationData.timestamp || Date.now()).toLocaleString('pt-BR'), cols),
    confirmationData.cpf ? padLine('CPF:', confirmationData.cpf, cols) : null,
    divider,
    'CLIENTE(S):',
    ...clientLines,
    divider,
    padLine('QTD ITEM', 'TOTAL', cols)
  ];

  const activeItems = (confirmationData.items || []).filter((i) => !i.isCanceled);
  for (const item of activeItems) {
    lines.push(padLine(`${item.qty || 1}x ${item.label || ''}`, formatCurrency(item.subtotal), cols));
  }

  lines.push(divider);

  if (confirmationData.discountAmt > 0) {
    lines.push(padLine('DESCONTO', `-${formatCurrency(confirmationData.discountAmt)}`, cols));
  }

  lines.push(padLine('TOTAL', formatCurrency(confirmationData.grandTotal), cols));
  lines.push('');
  lines.push('PAGAMENTOS:');

  for (const pm of confirmationData.paymentMethods || []) {
    lines.push(padLine(pm.method, formatCurrency(pm.amount), cols));
  }

  lines.push(padLine('RECEBIDO', formatCurrency(confirmationData.totalPaid), cols));

  if (confirmationData.change > 0) {
    lines.push(padLine('TROCO', formatCurrency(confirmationData.change), cols));
  }

  lines.push(divider);
  lines.push(centerLine('Agradecemos a preferencia!', cols));
  lines.push(centerLine('Volte sempre.', cols));
  lines.push('');
  lines.push('');

  return lines.filter((line) => line !== null).join('\n');
}

export function buildCashMovementReceiptText({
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
  const cols = paperWidth === 58 ? 32 : 42;
  const divider = '-'.repeat(cols);
  const info = resolveCompanyInfo(company, fallbackSettings);

  const lines = [
    centerLine(info.name, cols),
    info.cnpj ? centerLine(`CNPJ: ${info.cnpj}`, cols) : null,
    info.address ? centerLine(info.address, cols) : null,
    info.phone ? centerLine(`Tel: ${info.phone}`, cols) : null,
    divider,
    centerLine(isReprint ? 'COMPROVANTE NAO FISCAL (2A VIA)' : 'COMPROVANTE NAO FISCAL', cols),
    centerLine(`COMPROVANTE DE ${typeLabel}`, cols),
    padLine('TURNO:', `#${shiftShortCode || '-'}`, cols),
    padLine('DATA:', new Date(occurredAt || Date.now()).toLocaleString('pt-BR'), cols),
    actorName ? padLine('OPERADOR:', actorName, cols) : null,
    divider,
    '',
    padLine('VALOR:', formatCurrency(amount), cols),
    reason ? `MOTIVO: ${reason}` : null,
    fiscalNumber ? `ANEXO / NF: ${fiscalNumber}` : null,
    '',
    divider,
    'Assinatura Responsavel:',
    '',
    '_'.repeat(cols),
    centerLine('Operador / Supervisor', cols),
    '',
    ''
  ];

  return lines.filter((line) => line !== null).join('\n');
}

export function buildShiftCloseReceiptText(snapshot, fallbackCompany, fallbackSettings, { isReprint = false, paperWidth = 80 } = {}) {
  const cols = paperWidth === 58 ? 32 : 42;
  const divider = '-'.repeat(cols);
  const info = resolveCompanyInfo(snapshot.company || fallbackCompany, fallbackSettings);

  const lines = [
    centerLine(info.name, cols),
    info.cnpj ? centerLine(`CNPJ: ${info.cnpj}`, cols) : null,
    info.address ? centerLine(info.address, cols) : null,
    info.phone ? centerLine(`Tel: ${info.phone}`, cols) : null,
    divider,
    centerLine(isReprint ? 'ENCERRAMENTO DE TURNO (2A VIA)' : 'ENCERRAMENTO DE TURNO', cols),
    padLine('TURNO:', `#${snapshot.shiftShortCode}`, cols),
    padLine('TERMINAL:', snapshot.posTerminal || 'Caixa Principal', cols),
    padLine('OPERADOR:', snapshot.closedByName || snapshot.openedByName || '-', cols),
    padLine('DATA:', new Date(snapshot.closedAt || Date.now()).toLocaleString('pt-BR'), cols),
    divider
  ];

  if (snapshot.initialBalance > 0) {
    lines.push('FUNDO DE TROCO INICIAL:');
    lines.push(padLine('Dinheiro', formatCurrency(snapshot.initialBalance), cols));
    lines.push(divider);
  }

  lines.push('VALORES DECLARADOS (GAVETA E MAQ):');
  lines.push(padLine('PIX', formatCurrency(snapshot.counts?.pix), cols));
  lines.push(padLine('Credito', formatCurrency(snapshot.counts?.credit), cols));
  lines.push(padLine('Debito', formatCurrency(snapshot.counts?.debit), cols));
  lines.push(padLine('Dinheiro', formatCurrency(snapshot.counts?.cash), cols));
  lines.push(divider);
  lines.push('RETIRADAS (SANGRIA / NF):');
  lines.push(padLine(`Sangrias (${snapshot.sangriasCount || 0})`, formatCurrency(snapshot.totalSangrias), cols));
  lines.push(padLine(`NFs Avulsas (${snapshot.nfsCount || 0})`, formatCurrency(snapshot.totalNfs), cols));
  lines.push(divider);
  lines.push(padLine('ESPECIE MOVIMENTADO', formatCurrency(snapshot.totalCashReported), cols));
  lines.push(padLine('TOTAL REPORTADO', formatCurrency(snapshot.grandTotalReported), cols));

  if (snapshot.observations) {
    lines.push(divider);
    lines.push('OBSERVACOES:');
    lines.push(snapshot.observations);
  }

  lines.push(divider);
  lines.push('Assinatura Responsavel:');
  lines.push('');
  lines.push('_'.repeat(cols));
  lines.push(centerLine('Operador / Supervisor', cols));
  lines.push('');
  lines.push('');

  return lines.filter((line) => line !== null).join('\n');
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function printThermalDocument(text, paperWidthMm = getSavedThermalPaperWidth()) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  const fontSize = paperWidthMm === 58 ? '10px' : '11px';

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Impressao Termica</title>
    <style>
      @page {
        size: ${paperWidthMm}mm auto;
        margin: 0;
      }
      html, body {
        margin: 0;
        padding: 3mm 2mm;
        width: ${paperWidthMm}mm;
        background: #fff;
        color: #000;
        font-family: "Courier New", Courier, monospace;
        font-size: ${fontSize};
        line-height: 1.3;
      }
      pre {
        margin: 0;
        white-space: pre-wrap;
        word-break: break-word;
        font-family: inherit;
        font-size: inherit;
      }
    </style>
  </head>
  <body>
    <pre>${escapeHtml(text)}</pre>
  </body>
</html>`);
  doc.close();

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  setTimeout(() => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.onafterprint = cleanup;
    win.focus();
    win.print();
    setTimeout(cleanup, 3000);
  }, 150);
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