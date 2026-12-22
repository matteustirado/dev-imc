import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifiedPublicSubmitter } from './publicSubmitter.js';

test('formulário público sem identidade verificada não atribui conta', () => {
  assert.deepEqual(verifiedPublicSubmitter(undefined, 'u'), { clientId: null, username: null });
});

test('formulário público atribui somente a conta autenticada na própria unidade', () => {
  const account = { id: 'a', username: 'cliente', unitId: 'u' };
  assert.deepEqual(verifiedPublicSubmitter(account, 'u'), { clientId: 'a', username: 'cliente' });
  assert.deepEqual(verifiedPublicSubmitter(account, 'outra'), { clientId: null, username: null });
});
