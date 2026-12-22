import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateHourlyAudience, calculateAudienceForecast } from './hourlyAudience.service.js';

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

test('rolling hour buckets preserve previous evening across midnight', () => {
  const entry = new Date(2026, 11, 20, 22, 30);
  const now = at(0, 10);
  const { chartData, peak } = calculateHourlyAudience([visit('OPEN', [event('OPENED', entry)])], now);
  assert.equal(chartData[0].hour, '01h');
  assert.deepEqual(chartData.slice(-3), [
    { hour: '22h', today: .5 },
    { hour: '23h', today: 1 },
    { hour: '00h', today: 1 }
  ]);
  assert.deepEqual(peak, { hour: '22h', count: 1 });
});

test('forecast uses prior weekday rather than yesterday, without altering todays actual peak', () => {
  const previousWeek = (h, m = 0) => new Date(2026, 11, 14, h, m);
  const yesterday = (h, m = 0) => new Date(2026, 11, 20, h, m);
  const result = calculateAudienceForecast([
    visit('CLOSED', [event('OPENED', previousWeek(20)), event('CHECKED_OUT', previousWeek(21))], previousWeek(20), previousWeek(21)),
    visit('CLOSED', [event('OPENED', yesterday(20)), event('CHECKED_OUT', yesterday(20, 30))], yesterday(20), yesterday(20, 30)),
    visit('OPEN', [event('OPENED', at(0))])
  ], [], at(0, 15));
  assert.equal(result.chartData[0].kind, 'actual');
  assert.equal(result.chartData[0].today, 1);
  assert.deepEqual(result.chartData[20], { hour: '20h', today: 1, kind: 'forecast', source: 'lastWeek' });
  assert.equal(result.chartData[19].kind, 'unknown');
  assert.deepEqual(result.peak, { hour: '00h', count: 1 });
});

test('forecast falls back to yesterday and distinguishes observed zero from missing history', () => {
  const yesterday = (h, m = 0) => new Date(2026, 11, 20, h, m);
  const checkIns = [
    visit('CLOSED', [event('OPENED', yesterday(20)), event('CHECKED_OUT', yesterday(20, 30))], yesterday(20), yesterday(20, 30))
  ];
  const result = calculateAudienceForecast(checkIns, [{ openedAt: yesterday(19), closedAt: yesterday(21) }], at(1, 20));
  assert.deepEqual(result.chartData[19], { hour: '19h', today: 0, kind: 'forecast', source: 'yesterday' });
  assert.deepEqual(result.chartData[20], { hour: '20h', today: .5, kind: 'forecast', source: 'yesterday' });
  assert.deepEqual(result.chartData[21], { hour: '21h', today: null, kind: 'unknown' });
  assert.equal(result.chartData[1].kind, 'actual');
});

test('same weekdays observed zero is preferred over a busy yesterday', () => {
  const previousWeek = (h) => new Date(2026, 11, 14, h);
  const yesterday = (h) => new Date(2026, 11, 20, h);
  const result = calculateAudienceForecast([
    visit('CLOSED', [event('OPENED', yesterday(20)), event('CHECKED_OUT', yesterday(21))], yesterday(20), yesterday(21))
  ], [{ openedAt: previousWeek(20), closedAt: previousWeek(21) }], at(1));
  assert.deepEqual(result.chartData[20], { hour: '20h', today: 0, kind: 'forecast', source: 'lastWeek' });
});
