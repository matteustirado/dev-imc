import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildCashMovementReceiptText, buildCheckoutReceiptText, buildReceiptText,
  buildShiftCloseReceiptText, buildTestPageText, companyLogoForPrint, printThermalDocument,
  buildCheckoutReceiptDocument, renderThermalContent
} from './thermalPrinter.js';

const company = {
  name: 'Casa de Teste', cnpj: '00.000.000/0001-00', phone: '(21) 0000-0000',
  address: 'Rua das Palmeiras, 123, Bloco Norte\nIpanema, Rio de Janeiro - RJ, 22420-020'
};

for (const width of [58, 80]) {
  test('all thermal documents keep complete address on ' + width + ' mm', () => {
    const samples = [
      buildCheckoutReceiptText({ company }, {}, width),
      buildCashMovementReceiptText({ company, typeLabel: 'SANGRIA', paperWidth: width }),
      buildCashMovementReceiptText({ company, typeLabel: 'NF AVULSA', paperWidth: width }),
      buildShiftCloseReceiptText({ company }, null, {}, { paperWidth: width }),
      buildShiftCloseReceiptText({ company }, null, {}, { paperWidth: width, isReprint: true }),
      buildReceiptText({ company }, width),
      buildTestPageText({ company, paperWidth: width })
    ];
    const cols = width === 58 ? 32 : 38;
    assert.ok(samples.at(-1).includes('1234567890'.repeat(4).slice(0, cols)));
    assert.ok(samples.at(-1).includes(cols + ' cols'));
    for (const ticket of samples) {
      const lines = ticket.split('\n').map((line) => line.trim());
      const header = lines.slice(0, lines.findIndex((line) => line.startsWith('Tel:')) + 1);
      assert.ok(header.every((line) => line.length <= (width === 58 ? 32 : 38)));
      assert.ok(header.join(' ').includes(company.address.replace('\n', ' ')));
      assert.ok(header.join(' ').includes(company.cnpj));
    }
  });
}

test('structured receipt keeps the full label, aligns values and emphasizes totals', () => {
  const doc = buildCheckoutReceiptDocument({
    company, items: [{ qty: 1, label: 'Item com descrição longa <exemplo> sem corte', subtotal: 50 }],
    grandTotal: 50, totalPaid: 50
  }, {}, 80);
  const html = renderThermalContent(doc);
  assert.match(html, /Item com descrição longa &lt;exemplo&gt; sem corte<\/span><span class="value">R\$ 50,00/);
  assert.match(html, /class="columns total"><span>TOTAL<\/span><span class="value">R\$ 50,00/);
  assert.match(html, /class="center">Ipanema, Rio de Janeiro - RJ, 22420-020<\/div>/);
});

test('HTML print escapes receipt contents, waits for a logo and disposes the frame', async () => {
  let html = '';
  let decoded = false;
  const fontRequests = [];
  let removed = false;
  let onAfter;
  const win = {
    document: {
      open() {},
      write(source) { html = source; },
      close() {},
      fonts: { async load(request) { fontRequests.push(request); } },
      querySelector() { return { async decode() { decoded = true; }, remove() {} }; }
    },
    addEventListener(_, callback) { onAfter = callback; },
    focus() {},
    print() { assert.equal(decoded, true); onAfter(); }
  };
  const body = { appendChild(iframe) { iframe.parentNode = this; }, removeChild() { removed = true; } };
  globalThis.document = { body, createElement() { return { style: {}, setAttribute() {}, contentWindow: win }; } };

  try {
    const logo = companyLogoForPrint({}, { companyLogoBase64: 'data:image/png;base64,AAAA' });
    assert.equal(await printThermalDocument('<cliente> & resto', 80, { logo }), true);
    assert.match(html, /<img class="logo" src="data:image\/png;base64,AAAA"/);
    assert.match(html, /&lt;cliente&gt; &amp; resto/);
    assert.equal(removed, true);
    assert.deepEqual(fontRequests, []);
    const doc = buildCheckoutReceiptDocument({ company }, {}, 80);
    assert.equal(await printThermalDocument(doc, 80), true);
    assert.match(html, /inter-tight-receipt-latin\.woff2/);
    assert.deepEqual(fontRequests, ['500 10pt "Inter Tight"', '750 10pt "Inter Tight"']);
    win.document.querySelector = () => null;
    win.print = () => onAfter();
    assert.equal(await printThermalDocument('teste', 58, { logo: 'javascript:alert(1)' }), true);
    assert.doesNotMatch(html, /<img/);
  } finally {
    delete globalThis.document;
  }
});
