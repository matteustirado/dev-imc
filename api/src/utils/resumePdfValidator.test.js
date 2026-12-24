import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { Readable } from 'node:stream';
import { readStoredResume } from './resumePdfValidator.js';
import { PDFDocument, PDFName, PDFRawStream, PDFString } from 'pdf-lib';
import { MAX_RESUME_BYTES, validatePdfBuffer } from './fileSecurity.js';

async function pdf(configure = () => {}, { useObjectStreams = true } = {}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  configure(doc, page);
  return Buffer.from(await doc.save({ useObjectStreams }));
}

test('PDF convencional com hiperlink HTTPS é normalizado e preserva as páginas', async () => {
  const input = await pdf((doc, page) => {
    const link = doc.context.register(doc.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 30, 20],
      A: { S: 'URI', URI: PDFString.of('https://example.invalid/cv') }
    }));
    page.node.set(PDFName.of('Annots'), doc.context.obj([link]));
  });
  const result = await validatePdfBuffer(input);
  assert.equal(result.ok, true);
  assert.ok(result.buffer.length <= MAX_RESUME_BYTES);
  assert.equal((await PDFDocument.load(result.buffer)).getPageCount(), 1);
  assert.equal((await validatePdfBuffer(result.buffer)).ok, true);
});

test('PDF falso, incompleto ou com dados após o EOF não é aceito', async () => {
  const input = await pdf();
  assert.equal((await validatePdfBuffer(Buffer.from('%PDF-1.7\n%%EOF'))).ok, false);
  assert.equal((await validatePdfBuffer(input.subarray(0, input.length - 8))).ok, false);
  assert.equal((await validatePdfBuffer(Buffer.concat([input, Buffer.from('\ntrailing payload')]))).ok, false);
  assert.equal((await validatePdfBuffer(Buffer.alloc(MAX_RESUME_BYTES + 1))).status, 413);
});

test('nomes de recursos ativos codificados e armazenados em stream de objetos são rejeitados', async () => {
  const input = await pdf((doc) => {
    const action = doc.context.obj({ Type: 'Action', S: PDFName.of('J#61vaScript'), JS: PDFString.of('test-marker') });
    doc.context.register(action);
  });
  assert.equal(input.includes(Buffer.from('/JavaScript')), false);
  const result = await validatePdfBuffer(input);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'UNSAFE_PDF');
});

test('PDF com navegação externa em protocolo não permitido é rejeitado', async () => {
  const input = await pdf((doc, page) => {
    const link = doc.context.register(doc.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 30, 20],
      A: { S: 'URI', URI: PDFString.of('file:///local/example') }
    }));
    page.node.set(PDFName.of('Annots'), doc.context.obj([link]));
  });
  assert.equal((await validatePdfBuffer(input)).code, 'UNSAFE_PDF');
});

test('expansão excessiva em stream de objetos excede orçamento e é rejeitada', async () => {
  const input = await pdf((doc) => {
    const compressed = deflateSync(Buffer.alloc(9 * 1024 * 1024, 32));
    const dict = doc.context.obj({ Type: 'ObjStm', N: 0, First: 0, Filter: 'FlateDecode', Length: compressed.length });
    doc.context.register(PDFRawStream.of(dict, compressed));
  }, { useObjectStreams: false });
  assert.ok(input.length < MAX_RESUME_BYTES);
  assert.equal((await validatePdfBuffer(input)).ok, false);
});

test('PDF com mais de 50 páginas excede os limites do formulário de currículo', async () => {
  const input = await pdf((doc) => { for (let i = 0; i < 50; i++) doc.addPage(); });
  assert.equal((await validatePdfBuffer(input)).ok, false);
});

test('leitura de currículo armazenado aceita stream limitado e recusa tamanho declarado ou real excessivo', async () => {
  const input = await pdf();
  assert.deepEqual(await readStoredResume({ body: Readable.from([input]) }), input);
  await assert.rejects(readStoredResume({ body: Readable.from([input]), contentLength: MAX_RESUME_BYTES + 1 }), { status: 413 });
  await assert.rejects(readStoredResume({ body: Readable.from([Buffer.alloc(MAX_RESUME_BYTES), Buffer.alloc(1)]) }), { status: 413 });
});

test('retira somente o manifesto C2PA passivo antes de armazenar o currículo',async()=>{
 const input=await pdf((doc)=>{
  const bytes=Buffer.alloc(24);
  bytes.writeUInt32BE(24,0);bytes.write('jumb',4);bytes.writeUInt32BE(16,8);bytes.write('jumd',12);
  const dict=doc.context.obj({Type:'EmbeddedFile',Subtype:PDFName.of('application/c2pa'),Length:bytes.length});
  const stream=doc.context.register(PDFRawStream.of(dict,bytes));
  const file=doc.context.register(doc.context.obj({Type:'Filespec',AFRelationship:'C2PA_Manifest',F:PDFString.of('Content Credentials'),UF:PDFString.of('Content Credentials'),Desc:PDFString.of('Content Credentials'),Subtype:PDFString.of('application/c2pa'),EF:{F:stream}}));
  doc.catalog.set(PDFName.of('AF'),doc.context.obj([file]));
  doc.catalog.set(PDFName.of('Names'),doc.context.obj({EmbeddedFiles:{Names:[PDFString.of('Content Credentials'),file]}}));
 },{useObjectStreams:false});
 const result=await validatePdfBuffer(input);
 assert.equal(result.ok,true);
 assert.equal((await PDFDocument.load(result.buffer)).getPageCount(),1);
 assert.doesNotMatch(result.buffer.toString('latin1'),/\/(?:EmbeddedFile|Filespec|AFRelationship)\b/);
});
test('continua recusando anexos comuns e manifesto que não tem estrutura C2PA',async()=>{
 for(const type of ['application/pdf','application/c2pa']){
  const input=await pdf(doc=>{
   const bytes=Buffer.from('arquivo arbitrario');
   const stream=doc.context.register(PDFRawStream.of(doc.context.obj({Type:'EmbeddedFile',Subtype:PDFName.of(type),Length:bytes.length}),bytes));
   const file=doc.context.register(doc.context.obj({Type:'Filespec',AFRelationship:'C2PA_Manifest',F:PDFString.of('Content Credentials'),UF:PDFString.of('Content Credentials'),Desc:PDFString.of('Content Credentials'),Subtype:PDFString.of(type),EF:{F:stream}}));
   doc.catalog.set(PDFName.of('AF'),doc.context.obj([file]));
   doc.catalog.set(PDFName.of('Names'),doc.context.obj({EmbeddedFiles:{Names:[PDFString.of('Content Credentials'),file]}}));
  },{useObjectStreams:false});
  assert.equal((await validatePdfBuffer(input)).ok,false);
 }
});

test('a exceção C2PA nunca permite JavaScript, segundo anexo ou referências externas ao manifesto',async()=>{
 for(const extra of ['script','attachment','dangling']){
  const input=await pdf((doc,page)=>{
   const bytes=Buffer.alloc(24);bytes.writeUInt32BE(24,0);bytes.write('jumb',4);bytes.writeUInt32BE(16,8);bytes.write('jumd',12);
   const stream=doc.context.register(PDFRawStream.of(doc.context.obj({Type:'EmbeddedFile',Subtype:PDFName.of('application/c2pa'),Length:bytes.length}),bytes));
   const spec=doc.context.register(doc.context.obj({Type:'Filespec',AFRelationship:'C2PA_Manifest',F:PDFString.of('Content Credentials'),UF:PDFString.of('Content Credentials'),Subtype:PDFString.of('application/c2pa'),EF:{F:stream}}));
   doc.catalog.set(PDFName.of('AF'),doc.context.obj([spec]));
   doc.catalog.set(PDFName.of('Names'),doc.context.obj({EmbeddedFiles:{Names:[PDFString.of('Content Credentials'),spec]}}));
   if(extra==='script')doc.context.register(doc.context.obj({Type:'Action',S:'JavaScript',JS:PDFString.of('test-marker')}));
   if(extra==='attachment')doc.context.register(doc.context.obj({Type:'Filespec',F:PDFString.of('unrelated.txt')}));
   if(extra==='dangling')page.node.set(PDFName.of('Unrelated'),spec);
  },{useObjectStreams:true});
  assert.equal((await validatePdfBuffer(input)).ok,false);
 }
});
