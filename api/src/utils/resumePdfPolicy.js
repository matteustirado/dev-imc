export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

const FORBIDDEN_NAMES = new Set([
  'javascript', 'js', 'launch', 'aa', 'openaction', 'richmedia', 'richmediaexecute',
  'xfa', 'acroform', 'embeddedfile', 'embeddedfiles', 'filespec', 'ef', 'encrypt',
  'gotor', 'gotoe', 'submitform', 'importdata', 'rendition', 'movie', 'sound',
  'screen', '3d', '3dd', '3da', '3dv', 'goto3dview', 'named', 'setocgstate',
  'hide', 'resetform', 'trans', 'thread'
]);

export function forbiddenPdfName(value) {
  return FORBIDDEN_NAMES.has(value.toLowerCase());
}

export function inspectPdfEnvelope(buffer, { scanNames = true, allowC2paNames = false } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    return { ok: false, status: 400, code: 'INVALID_PDF', message: 'O arquivo PDF do currículo é obrigatório.' };
  }
  if (buffer.length > MAX_RESUME_BYTES) {
    return { ok: false, status: 413, code: 'FILE_TOO_LARGE', message: 'O currículo excede o limite máximo de 5 MB.' };
  }
  const source = buffer.toString('latin1');
  const trailer = source.match(/(?:^|[\r\n])startxref[\x00\t\n\f\r ]+(\d{1,10})[\x00\t\n\f\r ]+%%EOF[\x00\t\n\f\r ]*$/);
  const offset = Number(trailer?.[1]);
  if (!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r\n|\r|\n)/.test(source) ||
      !trailer || !Number.isSafeInteger(offset) || offset < 9 || offset >= trailer.index ||
      !/^(?:xref(?:\s|$)|\d+\s+\d+\s+obj(?:\s|<))/.test(source.slice(offset, offset + 80))) {
    return { ok: false, status: 422, code: 'INVALID_PDF', message: 'O arquivo PDF está corrompido, incompleto ou não é válido.' };
  }
  if (!scanNames) return { ok: true };
  for (const [, rawName] of source.matchAll(/\/([^\x00\t\n\f\r ()<>\[\]{}/%]+)/g)) {
    const decoded = rawName.replace(/#([a-f\d]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).toLowerCase();
    if (rawName.length <= 100 && forbiddenPdfName(decoded) && !(allowC2paNames && ['embeddedfile','embeddedfiles','filespec','ef'].includes(decoded))) {
      return unsafePdf();
    }
  }
  return { ok: true };
}

export function unsafePdf() {
  return { ok: false, status: 422, code: 'UNSAFE_PDF', message: 'O PDF contém recursos ativos, protegidos ou arquivos embutidos não permitidos. Envie uma versão PDF estática.' };
}
