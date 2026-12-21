import assert from 'node:assert/strict';
import test from 'node:test';
import { guestBlockSearch } from './guestBlockSearch.js';

test('Check-in consulta a partir de duas letras, sem espaço', () => {
  assert.equal(guestBlockSearch('M'), null);
  assert.equal(guestBlockSearch('Ma'), 'Ma');
  assert.equal(guestBlockSearch('  Má'), 'Má');
  assert.equal(guestBlockSearch('Matheus São'), 'Matheus São');
  assert.equal(guestBlockSearch('M '), null);
  assert.equal(guestBlockSearch(' M1'), null);
  assert.equal(guestBlockSearch('M_'), null);
});

test('consulta em Clientes mantém a regra anterior', () => {
  assert.equal(guestBlockSearch('Matheus', true), 'Matheus');
  assert.equal(guestBlockSearch('', true), '');
  assert.equal(guestBlockSearch('Ma', true), null);
});
