import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateHourlyAudience } from './hourlyAudience.service.js';

const day = new Date(2026, 11, 21);
const at = (hours, minutes = 0) => new Date(2026, 11, 21, hours, minutes);
const event = (kind, createdAt) => ({ kind, createdAt });
const visit = (status, events, createdAt = events[0]?.createdAt ?? at(0), checkoutAt = null) => ({
  status, createdAt, checkoutAt, checkInEventRecords: events
});
const calc = (checkIns, now = at(23, 59)) => calculateHourlyAudience(checkIns, now, day);

test('weighted presence is independent from the number of admissions', () => {
  const result = calc([
    visit('CLOSED', [event('OPENED', at(6)), event('CHECKED_OUT', at(6, 15))], at(6), at(6, 15)),
    visit('CLOSED', [event('OPENED', at(6, 15)), event('CHECKED_OUT', at(6, 45))], at(6, 15), at(6, 45))
  ]);
  assert.equal(result.chartData[6].today, .8);
  assert.deepEqual(result.peak, { hour: '06h', count: 1 });
});

test('return gaps are excluded and overlapping guests deliver the true peak', () => {
  const result = calc([
    visit('CLOSED', [event('OPENED', at(6)), event('CHECKED_OUT', at(6, 20)), event('REOPENED', at(6, 40)), event('CHECKED_OUT', at(7))], at(6), at(7)),
    visit('CLOSED', [event('OPENED', at(6, 45)), event('CHECKED_OUT', at(7))], at(6, 45), at(7))
  ]);
  assert.equal(result.chartData[6].today, .9);
  assert.equal(result.chartData[7].today, 0);
  assert.deepEqual(result.peak, { hour: '06h', count: 2 });
});

test('midnight carry-over and partial hour consider only elapsed time', () => {
  const before = new Date(2026, 11, 20, 23, 30);
  const result = calc([
    visit('OPEN', [event('OPENED', before)]),
    visit('OPEN', [event('OPENED', at(0, 15))])
  ], at(0, 30));
  assert.equal(result.chartData[0].today, 1.5);
  assert.equal(result.chartData[1].today, 0);
  assert.equal(result.chartData.length, 24);
  assert.equal(result.peak.count, 2);
});

test('pre-registered and cancelled visits do not count, and legacy visits fall back to timestamps', () => {
  const result = calc([
    visit('PRE_CHECKIN', [event('PRE_REGISTERED', at(6))]),
    visit('CANCELLED', [event('OPENED', at(6)), event('CANCELLED', at(6, 5))]),
    visit('CLOSED', [], at(6), at(7))
  ]);
  assert.equal(result.chartData[6].today, 1);
  assert.equal(result.peak.count, 1);
});
