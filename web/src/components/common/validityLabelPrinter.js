const LABEL_SIZE_STORAGE_KEY = 'vortice_validity_label_size';

export const DEFAULT_LABEL_SIZE = { widthMm: 80, heightMm: 50 };

export const LABEL_SIZE_PRESETS = [
  { key: '80x50', label: '8×5 cm (80×50 mm)', widthMm: 80, heightMm: 50 },
  { key: '60x40', label: '6×4 cm (60×40 mm)', widthMm: 60, heightMm: 40 },
  { key: '50x30', label: '5×3 cm (50×30 mm)', widthMm: 50, heightMm: 30 }
];

export function getSavedLabelSize() {
  try {
    const raw = localStorage.getItem(LABEL_SIZE_STORAGE_KEY);
    if (!raw) return DEFAULT_LABEL_SIZE;
    const parsed = JSON.parse(raw);
    const w = Number(parsed?.widthMm);
    const h = Number(parsed?.heightMm);
    if (w >= 30 && w <= 120 && h >= 20 && h <= 100) {
      return { widthMm: w, heightMm: h };
    }
    return DEFAULT_LABEL_SIZE;
  } catch {
    return DEFAULT_LABEL_SIZE;
  }
}

export function setSavedLabelSize(size) {
  const safe = {
    widthMm: Math.min(120, Math.max(30, Number(size?.widthMm) || 80)),
    heightMm: Math.min(100, Math.max(20, Number(size?.heightMm) || 50))
  };
  try {
    localStorage.setItem(LABEL_SIZE_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    return safe;
  }
  return safe;
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatLabelDateTime(iso) {
  if (!iso) return '--/--/---- --:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--/--/---- --:--';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatLabelDateOnly(iso) {
  if (!iso) return '--/--/----';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--/--/----';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

export function printValidityLabel(lot, { copies = 1, size = getSavedLabelSize() } = {}) {
  if (!lot) return;

  const totalCopies = Math.min(50, Math.max(1, parseInt(copies, 10) || 1));
  const widthMm = size?.widthMm || 80;
  const heightMm = size?.heightMm || 50;
  const originLabel = lot.origin === 'PRODUCED' ? 'PRODUZIDO' : 'ABERTO / MANIPULADO';
  const fabLabel = lot.origin === 'PRODUCED' ? 'FAB.' : 'ABERT.';
  const compact = widthMm <= 60;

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

  const labelMarkup = Array.from({ length: totalCopies })
    .map(
      () => `
      <section class="label">
        <div class="top-row">
          <span class="badge">${escapeHtml(originLabel)}</span>
          <span class="lot">LOTE ${escapeHtml(lot.lotCode)}</span>
        </div>

        <div class="title">${escapeHtml(lot.itemName)}</div>

        <div class="dates-grid">
          <div class="date-box">
            <span class="k">${fabLabel}</span>
            <span class="v">${escapeHtml(formatLabelDateTime(lot.manufacturedAt))}</span>
          </div>
          <div class="date-box val-box">
            <span class="k">VALIDADE (${lot.shelfLifeDays}d)</span>
            <span class="v val-v">${escapeHtml(formatLabelDateOnly(lot.expiresAt))}</span>
          </div>
        </div>

        <div class="meta-row">
          <span class="storage">${escapeHtml(lot.storageCondition || 'Refrigerado 2–8 °C')}</span>
          <span class="qty">${escapeHtml(`${lot.initialQty} ${lot.unitLabel || ''}`.trim())}</span>
        </div>

        <div class="footer-row">
          <span>RESP.: ${escapeHtml(lot.createdByName || 'Operador')}</span>
          <span>${escapeHtml(lot.unitName || 'Vórtice')}</span>
        </div>
      </section>
    `
    )
    .join('');

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Etiqueta ${escapeHtml(lot.lotCode)}</title>
    <style>
      @page {
        size: ${widthMm}mm ${heightMm}mm;
        margin: 0;
      }
      * {
        box-sizing: border-box;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #fff;
        color: #000;
        font-family: Arial, Helvetica, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .label {
        width: ${widthMm}mm;
        height: ${heightMm}mm;
        padding: ${compact ? '2.2mm 2.5mm' : '3mm 3.5mm'};
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        border: 0.3mm solid #000;
        page-break-after: always;
        overflow: hidden;
      }
      .label:last-child {
        page-break-after: auto;
      }
      .top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 2mm;
      }
      .badge {
        background: #000;
        color: #fff;
        font-size: ${compact ? '6.5pt' : '7.5pt'};
        font-weight: 800;
        padding: 0.6mm 1.6mm;
        border-radius: 0.8mm;
        letter-spacing: 0.04em;
      }
      .lot {
        font-family: "Courier New", Courier, monospace;
        font-size: ${compact ? '6.5pt' : '7.5pt'};
        font-weight: 700;
      }
      .title {
        font-size: ${compact ? '10pt' : '12.5pt'};
        font-weight: 900;
        line-height: 1.12;
        text-transform: uppercase;
        max-height: ${compact ? '8.5mm' : '11mm'};
        overflow: hidden;
      }
      .dates-grid {
        display: grid;
        grid-template-columns: 1fr 1.15fr;
        gap: 1.8mm;
      }
      .date-box {
        border: 0.3mm solid #000;
        border-radius: 1mm;
        padding: ${compact ? '0.9mm 1.3mm' : '1.2mm 1.8mm'};
        display: flex;
        flex-direction: column;
        gap: 0.4mm;
      }
      .val-box {
        background: #000;
        color: #fff;
      }
      .k {
        font-size: ${compact ? '5.5pt' : '6.5pt'};
        font-weight: 700;
        letter-spacing: 0.04em;
      }
      .v {
        font-family: "Courier New", Courier, monospace;
        font-size: ${compact ? '7.5pt' : '9pt'};
        font-weight: 800;
      }
      .val-v {
        font-size: ${compact ? '9pt' : '11pt'};
      }
      .meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: ${compact ? '6.5pt' : '7.5pt'};
        font-weight: 700;
        border-top: 0.25mm dashed #000;
        padding-top: 1mm;
      }
      .footer-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: ${compact ? '5.8pt' : '6.8pt'};
        font-weight: 600;
        opacity: 0.85;
      }
    </style>
  </head>
  <body>${labelMarkup}</body>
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
