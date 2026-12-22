import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getJukeboxSearchAction, normalizeJukeboxSearch } from './jukeboxSearchAction.js';

const available = { id: 'one' };
const blocked = { id: 'two', blockReason: 'IN_QUEUE' };
const base = { query: 'song', isLoading: false, matches: [available], selected: available, suggestOnly: false, quotaExhausted: false };
test('open window requests only a selected available track with quota', () => {
  assert.deepEqual(getJukeboxSearchAction(base), { kind: 'request', enabled: true });
  assert.equal(getJukeboxSearchAction({ ...base, selected: blocked }).enabled, false);
  assert.equal(getJukeboxSearchAction({ ...base, quotaExhausted: true }).enabled, false);
});
test('closed window never requests a track, even when it is available', () => {
  assert.deepEqual(getJukeboxSearchAction({ ...base, suggestOnly: true }), { kind: 'suggestion', enabled: true });
  assert.deepEqual(getJukeboxSearchAction({ ...base, suggestOnly: true, selected: blocked }), { kind: 'suggestion', enabled: true });
  assert.equal(getJukeboxSearchAction({ ...base, suggestOnly: true, selected: null }).enabled, false);
});
test('unknown track is a suggestion and empty or loading queries cannot submit', () => {
  assert.deepEqual(getJukeboxSearchAction({ ...base, matches: [], selected: null }), { kind: 'suggestion', enabled: true });
  assert.equal(getJukeboxSearchAction({ ...base, query: '' }).enabled, false);
  assert.equal(getJukeboxSearchAction({ ...base, isLoading: true, suggestOnly: true }).enabled, false);
});
test('touch search matches accented track names without needing accent keys', () => {
  assert.equal(normalizeJukeboxSearch('  Beyoncé  '), 'beyonce');
  assert.equal(normalizeJukeboxSearch('CORAÇÃO'), 'coracao');
});
