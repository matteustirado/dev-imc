import test from 'node:test';
import assert from 'node:assert/strict';
import {
  remainingWaitMinutes, quotaRetryAt, rememberCooldown, artistKeys, buildCooldownSets, resolveTrackBlock
} from './jukeboxAvailability.js';

test('quota uses the request that brings remaining count below the maximum', () => {
  const rows = [10, 20, 30, 40, 50, 60].map(createdAt => ({ createdAt: new Date(createdAt) }));
  assert.equal(quotaRetryAt(rows, 5, 60000), 60020);
  assert.equal(quotaRetryAt(rows.slice(0, 4), 5, 60000), null);
  assert.equal(remainingWaitMinutes(60020, 20), 1);
});

test('recent events use the latest expiry; current and queued artists are indefinite', () => {
  const reasons = new Map(), until = new Map();
  rememberCooldown(reasons, until, 'a', 'ARTIST_COOLDOWN', 1000);
  rememberCooldown(reasons, until, 'a', 'ARTIST_COOLDOWN', 2000);
  rememberCooldown(reasons, until, 'a', 'ARTIST_COOLDOWN', 1500);
  assert.equal(until.get('a'), 2000);
  reasons.set('b', 'ARTIST_COOLDOWN');
  rememberCooldown(reasons, until, 'b', 'ARTIST_COOLDOWN', 5000);
  assert.equal(until.has('b'), false);
});

const nowMs = new Date('2026-12-22T12:00:00Z').getTime();
const mins = (value) => value * 60000;
const before = (value) => new Date(nowMs - mins(value));
const after = (value) => nowMs + mins(value);
const state = (overrides = {}, durations = {}) => buildCooldownSets(
  { playback: null, pendingQueue: [], recentQueue: [], recentlyPlayedTracks: [], ...overrides },
  { nowMs, trackCooldownMs: mins(15), artistCooldownMs: mins(30), ...durations }
);
const artist = (untilMs = null) => ({ reason: 'ARTIST_COOLDOWN', untilMs });
const track = (reason, untilMs = null) => ({ reason, untilMs });
const lookup = (artistName, cooldowns, id = 'different') => resolveTrackBlock({ id, artist: artistName }, cooldowns);

test('comma-separated artist names are normalized and deduplicated without splitting other punctuation', () => {
  assert.deepEqual(artistKeys('  Beyoncé , JAY-Z,  BEYONCE , ,,  Florence  + the Machine  , AC/DC, A & B '),
    ['beyonce', 'jay-z', 'florence + the machine', 'ac/dc', 'a & b']);
  assert.deepEqual(artistKeys('Artista feat. Outro'), ['artista feat. outro']);
  assert.deepEqual(artistKeys('Céu & Seu Jorge'), ['ceu & seu jorge']);
  assert.deepEqual(artistKeys(',,,  '), []);
  assert.deepEqual(artistKeys(null), []);
});

test('every collaborator on the current track and queued tracks blocks solo and mixed requests', () => {
  const cooldowns = state({
    playback: { isPlaying: true, currentTrackId: 'playing', currentTrack: { artist: 'Beyoncé, Jay-Z' } },
    pendingQueue: [{ trackId: 'queued', track: { artist: 'Céu, Seu Jorge' } }]
  });
  for (const name of ['BEYONCE', 'jay-z', 'Other,  Beyoncé', 'ceu', 'Seu  Jorge', ' Ninguém, SEU JORGE']) {
    assert.deepEqual(lookup(name, cooldowns), artist());
  }
  assert.equal(lookup('Jay', cooldowns), null);
  assert.equal(lookup('Other', cooldowns), null);
  assert.deepEqual(lookup('Beyoncé, Jay-Z', cooldowns, 'playing'), track('PLAYING_NOW'));
  assert.deepEqual(lookup('Céu, Seu Jorge', cooldowns, 'queued'), track('IN_QUEUE'));
});

test('recent queue and track history aggregate the latest expiry across every matching artist', () => {
  const cooldowns = state({
    recentQueue: [
      { trackId: 'one', startedAt: before(12), createdAt: before(20), track: { artist: 'Céu, A' } },
      { trackId: 'two', startedAt: null, createdAt: before(25), track: { artist: 'Céu, B' } }
    ],
    recentlyPlayedTracks: [
      { id: 'three', artist: 'B, C', lastPlayedAt: before(5) },
      { id: 'four', artist: 'D, E', lastPlayedAt: before(31) }
    ]
  });
  assert.deepEqual(lookup('ceu', cooldowns), artist(after(18)));
  assert.deepEqual(lookup('B', cooldowns), artist(after(25)));
  assert.deepEqual(lookup('C,  CEU', cooldowns), artist(after(25)));
  assert.deepEqual(lookup('A, B', cooldowns), artist(after(25)));
  assert.equal(lookup('D, E', cooldowns), null);
});

test('queued or playing collaborator overrides finite time from any recent shared artist', () => {
  const cooldowns = state({
    playback: { isPlaying: true, currentTrackId: 'playing', currentTrack: { artist: 'A, B' } },
    pendingQueue: [{ trackId: 'queued', track: { artist: 'C, D' } }],
    recentlyPlayedTracks: [
      { id: 'old', artist: 'A, E', lastPlayedAt: before(1) },
      { id: 'recent', artist: 'D, F', lastPlayedAt: before(2) }
    ]
  });
  assert.deepEqual(lookup('A', cooldowns), artist());
  assert.deepEqual(lookup('E, B', cooldowns), artist());
  assert.deepEqual(lookup('D, E', cooldowns), artist());
  assert.deepEqual(lookup('E, F', cooldowns), artist(after(29)));
});

test('availability uses the latest restriction of track and artist so UI and request agree', () => {
  const cooldowns = state({
    pendingQueue: [{ trackId: 'queued', track: { artist: 'B, C' } }],
    recentlyPlayedTracks: [
      { id: 'recent', artist: 'A, B', lastPlayedAt: before(5) },
      { id: 'different-recent', artist: 'D', lastPlayedAt: before(10) }
    ]
  });
  assert.deepEqual(lookup('A, B', cooldowns, 'recent'), artist());
  assert.deepEqual(lookup('D', cooldowns, 'different-recent'), artist(after(20)));
  const longerTrack = state({
    recentlyPlayedTracks: [{ id: 'recent', artist: 'A, B', lastPlayedAt: before(5) }]
  }, { trackCooldownMs: mins(40) });
  assert.deepEqual(lookup('A, B', longerTrack, 'recent'), track('TRACK_COOLDOWN', after(35)));
});

test('disabled artist limit leaves track settings and duplicate protections unchanged', () => {
  const cooldowns = state({
    playback: { isPlaying: true, currentTrackId: 'playing', currentTrack: { artist: 'A, B' } },
    pendingQueue: [{ trackId: 'queued', track: { artist: 'B, C' } }],
    recentlyPlayedTracks: [{ id: 'recent', artist: 'D, E', lastPlayedAt: before(5) }]
  }, { artistCooldownMs: 0 });
  assert.equal(lookup('A, B, C, D, E', cooldowns), null);
  assert.deepEqual(lookup('A, B', cooldowns, 'playing'), track('PLAYING_NOW'));
  assert.deepEqual(lookup('B, C', cooldowns, 'queued'), track('IN_QUEUE'));
  assert.deepEqual(lookup('D, E', cooldowns, 'recent'), track('TRACK_COOLDOWN', after(10)));
});

test('single artist compound name remains distinct from its partial names', () => {
  const cooldowns = state({ pendingQueue: [{ trackId: 'queued', track: { artist: 'A & B, Florence + The Machine, AC/DC' } }] });
  assert.equal(lookup('A, B, Florence, The Machine, AC', cooldowns), null);
  assert.deepEqual(lookup('A & B', cooldowns), artist());
  assert.deepEqual(lookup('Florence + The Machine', cooldowns), artist());
  assert.deepEqual(lookup('AC/DC', cooldowns), artist());
});
