import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedViewsForUser, getModeMenuItems } from './rbac.js';

const ids = (role) => getModeMenuItems({role}).map(item => item.id);
test('DEV menu has six terminals followed by the administrative modes', () => {
  assert.deepEqual(ids('DEVELOPER'), ['autoatendimento','jukebox','bar_soft','bar_prep','pdv','telao_clipes','operacional','admin','pessoas','compras','marketing','dj','dev']);
});
test('manager and supervisor only see their agreed menu options', () => {
  assert.deepEqual(ids('ADMIN'), ['operacional','admin','pessoas','compras','marketing','dj']);
  assert.deepEqual(ids('SUPERVISOR'), ['operacional','admin']);
  for (const role of ['ADMIN','SUPERVISOR']) assert.equal(getAllowedViewsForUser({role}).some(view=>['autoatendimento','jukebox','bar_soft','bar_prep','telao_clipes'].includes(view)),false);
});
test('dedicated terminals keep their original assigned access and reception keeps operational PDV', () => {
  assert.deepEqual(getAllowedViewsForUser({role:'DEVELOPER',position:'Sistema',systemReleaseView:'jukebox'}), ['jukebox']);
  assert.deepEqual(getAllowedViewsForUser({role:'ATTENDANT'}), ['bar_soft']);
  assert.deepEqual(getAllowedViewsForUser({role:'BARMAN'}), ['bar_prep']);
  assert.ok(getAllowedViewsForUser({role:'RECEPTION'}).includes('pdv'));
  assert.deepEqual(ids('ATTENDANT'), []);
  assert.deepEqual(ids('BARMAN'), []);
});
