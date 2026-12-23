import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration } from './formatDuration.js';

test('formats fractional playback values without decimal seconds', () => {
  assert.equal(formatDuration(161.52099999999999), '2:41');
  assert.equal(formatDuration(5.9), '0:05');
  assert.equal(formatDuration(3599.99), '59:59');
  assert.equal(formatDuration(3601.75), '1:00:01');
});
test('formats integer, absent and invalid values safely', () => {
  assert.equal(formatDuration(125), '2:05');
  assert.equal(formatDuration(null), '0:00');
  assert.equal(formatDuration(-1), '0:00');
  assert.equal(formatDuration('invalid'), '0:00');
  assert.equal(formatDuration(Infinity), '0:00');
});
