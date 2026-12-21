import { api } from '../../services/api';
import { getSavedThermalPaperWidth, printThermalDocument } from './thermalPrinter';

const browserKey = 'vortice_print_browser';
const uuid = /^[0-9a-f-]{36}$/i;
const fontUrl = new URL('../../assets/receipt-font/inter-tight-receipt-latin.woff2', import.meta.url).href;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let enabledValue;
let fontPromise;

export function getPrintBrowserId(create = false) {
  try {
    const previous = localStorage.getItem(browserKey);
    if (uuid.test(previous || '')) return previous;
    if (!create) return undefined;
    const value = crypto.randomUUID();
    localStorage.setItem(browserKey, value);
    return value;
  } catch {
    return undefined;
  }
}

export async function isDirectPrintEnabled() {
  if (enabledValue !== undefined) return enabledValue;
  const { data } = await api.get('/printer/direct/enabled');
  enabledValue = data.enabled === true;
  return enabledValue;
}

const notice = {
  offline: 'Nenhuma impressora vinculada está disponível. O comprovante pode ser reimpresso.',
  uncertain: 'Não foi possível confirmar o envio. Confira a fila antes de reimprimir.',
  failed: 'Não foi possível enviar o comprovante. Reimprima a via salva.',
  cancelled: 'Impressão não solicitada.'
};

function wrap(ctx, input, width) {
  const rows = [];
  for (const paragraph of String(input ?? '').split(/\r?\n/)) {
    let row = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = row ? row + ' ' + word : word;
      if (ctx.measureText(candidate).width <= width) {
        row = candidate;
        continue;
      }
      if (row) rows.push(row);
      row = '';
      for (const ch of word) {
        if (row && ctx.measureText(row + ch).width > width) {
          rows.push(row);
          row = '';
        }
        row += ch;
      }
    }
    rows.push(row);
  }
  return rows;
}

async function loadLogo(logo) {
  if (!/^data:image\/(png|jpeg|webp|gif);base64,[\w+/=]+$/i.test(logo || '')) return null;
  const image = new Image();
  image.src = logo;
  try {
    await Promise.race([image.decode(), wait(900)]);
    return image.naturalWidth && image.naturalHeight ? image : null;
  } catch {
    return null;
  }
}

export async function renderDirectReceipt(receipt, width, logo, compact = false) {
  fontPromise ||= new FontFace('Vortice Print', 'url(' + fontUrl + ')', {weight:'500 750'}).load().then((font) => {
    document.fonts.add(font);
    return true;
  }).catch(() => false);
  const [fontOk, image] = await Promise.all([Promise.race([fontPromise, wait(1200)]), loadLogo(logo)]);
  const canvas = document.createElement('canvas');
  canvas.width = width === 58 ? 432 : 544;
  canvas.height = 3200;
  const ctx = canvas.getContext('2d');
  const margin = 16;
  const right = canvas.width - margin;
  const contentWidth = right - margin;
  const lineHeight = width === 58 ? (compact ? 30 : 34) : (compact ? 34 : 39);
  const sectionGap = compact ? 10 : 16;
  const dividerBefore = compact ? 7 : 13;
  const dividerAfter = compact ? 11 : 16;
  const bottom = compact ? 22 : 30;
  const fontSize = width === 58 ? 23 : 26;
  let y = compact ? 20 : 26;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';
  if (image) {
    const scale = Math.min(contentWidth * 0.8 / image.naturalWidth, 145 / image.naturalHeight, 1);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    ctx.drawImage(image, (canvas.width - w) / 2, y, w, h);
    y += h + (compact ? 13 : 19);
  }
  const lines = receipt?.lines || String(receipt).split('\n');
  for (const line of lines) {
    if (!line) { y += sectionGap; continue; }
    if (line.kind === 'divider') {
      ctx.fillRect(margin, y + dividerBefore, contentWidth, line.symbol === '=' ? 4 : 2);
      y += dividerBefore + dividerAfter;
      continue;
    }
    const total = line.kind === 'columns' && /^(?:TOTAL(?:$| )|TROCO$|RECEBIDO$|VALOR:)/.test(line.label);
    const ruler = line.kind === 'ruler';
    const heading = line.emphasis || total || line.label === 'QTD ITEM' || /^(CLIENTE\(S\)|PAGAMENTOS|OBSERVA|VALORES DECLARADOS|RETIRADAS|FUNDO DE TROCO)/.test(line);
    ctx.font = (heading ? 750 : 500) + ' ' + (ruler ? 19 : total ? fontSize + 2 : fontSize) + 'px ' +
      (ruler ? 'monospace' : fontOk ? '"Vortice Print", Arial' : 'Arial');
    if (line.kind === 'columns') {
      const column = Math.min(Math.floor(contentWidth * 0.46), Math.max(90, Math.ceil(ctx.measureText(line.value || '').width)));
      const a = wrap(ctx,line.label,contentWidth-column-14);
      const b = wrap(ctx,line.value,column);
      ctx.textAlign = 'left';
      a.forEach((row,i) => ctx.fillText(row,margin,y+i*lineHeight));
      ctx.textAlign = 'right';
      b.forEach((row,i) => ctx.fillText(row,right,y+i*lineHeight));
      y += Math.max(a.length,b.length)*lineHeight;
    } else {
      const centered = line.kind === 'center';
      ctx.textAlign = centered ? 'center' : 'left';
      const rows = wrap(ctx, typeof line === 'string' ? line : line.text, contentWidth);
      rows.forEach((row,i) => ctx.fillText(row,centered ? canvas.width/2 : margin,y+i*lineHeight));
      y += rows.length*lineHeight;
    }
    if (y + bottom > canvas.height) break;
  }
  if (y + bottom > canvas.height) {
    if (!compact) return renderDirectReceipt(receipt, width, logo, true);
    throw new Error('Comprovante excede a altura do conector.');
  }
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = Math.ceil(y + bottom);
  out.getContext('2d').drawImage(canvas, 0, 0);
  return out.toDataURL('image/png').split(',')[1];
}

export async function printOperationalReceipt(build, { logo, requestKey, closureGrant, legacyBrowser } = {}) {
  let requested = false;
  const headers = closureGrant ? { Authorization: 'Bearer ' + closureGrant } : undefined;
  try {
    if (legacyBrowser || (!closureGrant && !await isDirectPrintEnabled())) {
      const width = getSavedThermalPaperWidth();
      return await printThermalDocument(build(width), width, {logo}) ? {ok:true} : {ok:false,message:notice.failed};
    }
    const browserId = getPrintBrowserId();
    const {data:destination} = await api.get('/printer/direct/destination', {params:{browserId},headers});
    if (destination.mode === 'legacy') {
      const width = getSavedThermalPaperWidth();
      return await printThermalDocument(build(width), width, {logo}) ? {ok:true} : {ok:false,message:notice.failed};
    }
    if (!destination.printer) return {ok:false,message:notice.offline};
    if (destination.mode === 'main' && !window.confirm('Imprimir em ' + destination.printer.label + '?')) {
      return {ok:false,cancelled:true,message:notice.cancelled};
    }
    const image = await renderDirectReceipt(build(destination.printer.paperWidth), destination.printer.paperWidth, logo);
    requested = true;
    const {data} = await api.post('/printer/direct/jobs', {
      browserId,
      targetId:destination.printer.id,
      requestKey:requestKey || 'manual:' + crypto.randomUUID(),
      image
    }, { headers });
    for (let attempt=0; attempt<8; attempt+=1) {
      await wait(700);
      const {data:job} = await api.get('/printer/direct/jobs/' + data.id, { headers });
      if (job.status === 'SPOOLED') return {ok:true,station:destination.printer.label};
      if (job.status === 'UNKNOWN') return {ok:false,message:notice.uncertain};
      if (['EXPIRED','REJECTED'].includes(job.status)) return {ok:false,message:notice.failed};
    }
    return {ok:false,message:notice.uncertain};
  } catch (error) {
    const status = error.response?.status;
    return {ok:false,message:error.response?.data?.error || (requested && (!status || status >= 500) ? notice.uncertain : notice.failed)};
  }
}
