import { createRequire } from 'node:module';
import { MAX_RESUME_BYTES, forbiddenPdfName, inspectPdfEnvelope } from './resumePdfPolicy.js';

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFString, PDFHexString, PDFRef } = require('pdf-lib');
const DecodeStream = require('pdf-lib/cjs/core/streams/DecodeStream.js').default;

const MAX_STREAM_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_DECODE_BYTES = 32 * 1024 * 1024;
const MAX_OBJECTS = 20000;
const MAX_PAGES = 50;
let allocated = 0;
const ensureBuffer = DecodeStream.prototype.ensureBuffer;
DecodeStream.prototype.ensureBuffer = function boundedEnsureBuffer(requested) {
  if (!Number.isSafeInteger(requested) || requested < 0 || requested > MAX_STREAM_BYTES) throw new Error('decode limit');
  if (requested > this.buffer.byteLength) {
    let size = this.minBufferLength;
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_STREAM_BYTES) throw new Error('decode limit');
    while (size < requested) size *= 2;
    if (size > MAX_STREAM_BYTES || allocated + size > MAX_TOTAL_DECODE_BYTES) throw new Error('decode limit');
    allocated += size;
  }
  return ensureBuffer.call(this, requested);
};

const nameOf = (value) => value instanceof PDFName ? value.decodeText() : null;
const key = value => PDFName.of(value);
const textOf = value => value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : null;
const keysAllowed = (dict, allowed) => dict instanceof PDFDict && dict.keys().every(k => allowed.includes(k.decodeText()));
const sameRef = (a,b) => a instanceof PDFRef && b instanceof PDFRef && a.toString() === b.toString();

function stripContentCredentials(doc) {
  const af = doc.catalog.get(key('AF'));
  const names = doc.catalog.get(key('Names'));
  if (!(af instanceof PDFArray) || af.size() !== 1 || !(names instanceof PDFDict)) return null;
  const tree = names.get(key('EmbeddedFiles'));
  if (!keysAllowed(tree, ['Names'])) return null;
  const entries = tree.get(key('Names'));
  if (!(entries instanceof PDFArray) || entries.size() !== 2 || textOf(entries.get(0)) !== 'Content Credentials') return null;
  const specRef = af.get(0);
  if (!sameRef(specRef, entries.get(1))) return null;
  const spec = doc.context.lookup(specRef);
  if (!keysAllowed(spec, ['Type','AFRelationship','F','UF','Desc','Subtype','EF']) ||
      nameOf(spec.get(key('Type'))) !== 'Filespec' || nameOf(spec.get(key('AFRelationship'))) !== 'C2PA_Manifest' ||
      textOf(spec.get(key('F'))) !== 'Content Credentials' || textOf(spec.get(key('UF'))) !== 'Content Credentials' ||
      textOf(spec.get(key('Subtype'))) !== 'application/c2pa') return null;
  const ef = spec.get(key('EF'));
  if (!keysAllowed(ef, ['F'])) return null;
  const streamRef = ef.get(key('F'));
  if (!(streamRef instanceof PDFRef)) return null;
  const stream = doc.context.lookup(streamRef);
  if (!(stream instanceof PDFRawStream) || !keysAllowed(stream.dict, ['Length','Type','Subtype']) ||
      nameOf(stream.dict.get(key('Type'))) !== 'EmbeddedFile' || nameOf(stream.dict.get(key('Subtype'))) !== 'application/c2pa') return null;
  const bytes = Buffer.from(stream.getContents());
  if (bytes.length < 24 || bytes.readUInt32BE(0) !== bytes.length ||
      bytes.toString('ascii',4,8) !== 'jumb' || bytes.toString('ascii',12,16) !== 'jumd' ||
      bytes.readUInt32BE(8) < 8 || bytes.readUInt32BE(8) > bytes.length-8) return null;
  doc.catalog.delete(key('AF'));
  names.delete(key('EmbeddedFiles'));
  if (!names.keys().length) doc.catalog.delete(key('Names'));
  doc.context.delete(specRef);
  doc.context.delete(streamRef);
  return new Set([specRef.toString(),streamRef.toString()]);
}

function inspectObjects(doc, removedRefs = new Set()) {
  const objects = doc.context.enumerateIndirectObjects();
  if (objects.length > MAX_OBJECTS) throw new Error('object limit');
  const seen = new WeakSet();
  const queue = objects.map(([, object]) => object);
  let inspected = 0;
  while (queue.length) {
    const object = queue.pop();
    if (!object || typeof object !== 'object' || seen.has(object)) continue;
    seen.add(object);
    if (++inspected > MAX_OBJECTS * 10) throw new Error('object limit');
    if (object instanceof PDFRef && removedRefs.has(object.toString())) return false;
    if (object instanceof PDFName && forbiddenPdfName(object.decodeText())) return false;
    if (object instanceof PDFRawStream) queue.push(object.dict);
    if (object instanceof PDFArray) {
      for (const item of object.asArray()) queue.push(item);
    }
    if (object instanceof PDFDict) {
      const uri = object.get(PDFName.of('URI'));
      if (uri !== undefined) {
        const value = doc.context.lookup(uri);
        if (!(value instanceof PDFString || value instanceof PDFHexString)) return false;
        const text = value.decodeText();
        try {
          if (text.length > 2048 || /[\x00-\x20\x7f]/.test(text)) return false;
          const parsed = new URL(text);
          if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol) || parsed.username || parsed.password) return false;
        } catch {
          return false;
        }
      }
      const action = object.get(PDFName.of('A'));
      if (action !== undefined) {
        const dict = doc.context.lookup(action);
        if (!(dict instanceof PDFDict) || !['URI', 'GoTo'].includes(nameOf(doc.context.lookup(dict.get(PDFName.of('S')))))) return false;
      }
      if (nameOf(doc.context.lookup(object.get(PDFName.of('Type')))) === 'Action' &&
          !['URI', 'GoTo'].includes(nameOf(doc.context.lookup(object.get(PDFName.of('S')))))) return false;
      for (const [key, value] of object.entries()) queue.push(key, value);
    }
    if (queue.length > MAX_OBJECTS * 10) throw new Error('object limit');
  }
  return true;
}

try {
  const chunks = [];
  let total = 0;
  for await (const chunk of process.stdin) {
    total += chunk.length;
    if (total > MAX_RESUME_BYTES) throw new Error('input limit');
    chunks.push(chunk);
  }
  const source = Buffer.concat(chunks, total);
  const envelope = inspectPdfEnvelope(source, { allowC2paNames: true });
  if (!envelope.ok) {
    process.stdout.write(envelope.code === 'UNSAFE_PDF' ? 'U' : 'I');
  } else {
    const doc = await PDFDocument.load(source, {
      ignoreEncryption: false, throwOnInvalidObject: true, updateMetadata: false, capNumbers: false
    });
    const pageCount = doc.getPageCount();
    if (pageCount < 1 || pageCount > MAX_PAGES) throw new Error('page limit');
    const removedRefs = stripContentCredentials(doc);
    const originalPolicy = inspectPdfEnvelope(source);
    if ((!originalPolicy.ok && !removedRefs) || !inspectObjects(doc, removedRefs || new Set())) process.stdout.write('U');
    else {
      const bytes = await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
      const normalized = Buffer.from(bytes);
      if (!inspectPdfEnvelope(normalized).ok) throw new Error('output rejected');
      process.stdout.write(Buffer.concat([Buffer.from('O'), normalized]));
    }
  }
} catch {
  process.stdout.write('I');
}
