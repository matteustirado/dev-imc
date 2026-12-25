import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReportCSV,sanitizeCsvCell} from './exportUtils.js';
import {combineJourneyPages} from './journeyPages.js';
test('CSV prevents formula injection and preserves signed legitimate numbers',()=>{
 assert.equal(sanitizeCsvCell('=HYPERLINK("example")'),'"\'=HYPERLINK(""example"")"');
 assert.equal(sanitizeCsvCell('\n@foo'),'"\'\n@foo"');assert.equal(sanitizeCsvCell('-20,00'),'"-20,00"');
 const s=buildReportCSV([{x:'a'}],[{key:'x',label:'Valor'}],{source:'Origem',timeZone:'America/Sao_Paulo',status:'partial',notes:['Cobertura incompleta']});
 assert.match(s,/Fonte/);assert.match(s,/Cobertura incompleta/);assert.match(s,/America\/Sao_Paulo/);
});
test('journey export joins all pages and refuses incomplete snapshot',()=>{
 const p={pagination:{total:2},rows:[{c2:'Sem informação',c5:'empty'}]};
 const q={rows:[{c2:'0',c5:'available'}]};
 const out=combineJourneyPages([p,q]);assert.equal(out.rows.length,2);assert.equal(out.status,'partial');assert.equal(out.summary[0].value,'2');
 assert.throws(()=>combineJourneyPages([p]),/mudou/);
});