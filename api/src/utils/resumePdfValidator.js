import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MAX_RESUME_BYTES, inspectPdfEnvelope, unsafePdf } from './resumePdfPolicy.js';

const WORKER_PATH = fileURLToPath(new URL('./resumePdfWorker.js', import.meta.url));
const PDF_TIMEOUT_MS = 5000;
const MAX_CONCURRENT_PDFS = 2;
let active = 0;

function invalidPdf() {
  return { ok: false, status: 422, code: 'INVALID_PDF', message: 'Não foi possível validar o PDF com segurança. Envie uma versão PDF estática de até 5 MB.' };
}

export async function validatePdfBuffer(buffer) {
  const envelope = inspectPdfEnvelope(buffer, { scanNames: false });
  if (!envelope.ok) return envelope;
  if (active >= MAX_CONCURRENT_PDFS) {
    return { ok: false, status: 429, code: 'RATE_LIMITED', message: 'O validador de currículos está ocupado. Tente novamente em instantes.' };
  }
  active += 1;
  try {
    return await new Promise((resolve) => {
      let child;
      try {
        const env = Object.fromEntries(['PATH', 'SystemRoot', 'WINDIR', 'TMP', 'TEMP', 'TMPDIR'].filter((name) => process.env[name]).map((name) => [name, process.env[name]]));
        child = spawn(process.execPath, ['--max-old-space-size=96', '--max-semi-space-size=8', WORKER_PATH], {
          env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
        });
      } catch {
        resolve(invalidPdf());
        return;
      }
      const chunks = [];
      let total = 0;
      let aborted = false;
      let completed = false;
      const timer = setTimeout(() => {
        aborted = true;
        child.kill('SIGKILL');
      }, PDF_TIMEOUT_MS);
      function finish(code) {
        if (completed) return;
        completed = true;
        clearTimeout(timer);
        if (aborted || code !== 0 || !total) return resolve(invalidPdf());
        const output = Buffer.concat(chunks, total);
        if (output.length === 1 && output[0] === 85) return resolve(unsafePdf());
        const normalized = output.subarray(1);
        if (output[0] !== 79 || !inspectPdfEnvelope(normalized, { scanNames: false }).ok) return resolve(invalidPdf());
        resolve({ ok: true, buffer: normalized });
      }
      child.once('error', () => finish(-1));
      child.once('close', finish);
      child.stdout.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_RESUME_BYTES + 1) {
          aborted = true;
          child.kill('SIGKILL');
          return;
        }
        chunks.push(chunk);
      });
      child.stdin.on('error', () => {});
      child.stdin.end(buffer);
    });
  } finally {
    active -= 1;
  }
}

export async function readStoredResume(fileObj) {
  const body = fileObj?.body;
  const declaredSize = Number(fileObj?.contentLength || 0);
  const oversized = () => Object.assign(new Error('O currículo armazenado excede o limite de 5 MB.'), { status: 413 });
  if (declaredSize > MAX_RESUME_BYTES) {
    body?.destroy?.();
    throw oversized();
  }
  if (Buffer.isBuffer(body)) {
    if (body.length > MAX_RESUME_BYTES) throw oversized();
    return body;
  }
  if (!body || typeof body[Symbol.asyncIterator] !== 'function') {
    throw Object.assign(new Error('Não foi possível validar o arquivo de currículo armazenado.'), { status: 422 });
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of body) {
    if (!(chunk instanceof Uint8Array)) throw Object.assign(new Error('Arquivo de currículo armazenado inválido.'), { status: 422 });
    total += chunk.byteLength;
    if (total > MAX_RESUME_BYTES) throw oversized();
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks, total);
}
