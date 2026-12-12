// Text formatting used by the interface (durations and SLA countdowns).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeTarget, formatDuration, percent } from '../client/src/lib/format.js';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

test('formatDuration never prints "60 min" or "24 h"', () => {
  assert.equal(formatDuration(20 * 1000), '1 min');
  assert.equal(formatDuration(45 * MIN), '45 min');
  assert.equal(formatDuration(59.9 * MIN), '1 h');
  assert.equal(formatDuration(6 * HOUR + 59.8 * MIN), '7 h');
  assert.equal(formatDuration(3 * HOUR + 20 * MIN), '3 h 20 min');
  assert.equal(formatDuration(15 * HOUR + 20 * MIN), '15 h');
  assert.equal(formatDuration(23 * HOUR + 59.9 * MIN), '1 d');
  assert.equal(formatDuration(52 * HOUR), '2 d 4 h');
  assert.equal(formatDuration(-90 * MIN), '1 h 30 min');
});

test('describeTarget explains pending, missed and met targets', () => {
  const now = 10 * HOUR;
  assert.equal(describeTarget({ dueAt: now + 2 * HOUR, doneAt: null }, now), 'Due in 2 h');
  assert.equal(describeTarget({ dueAt: now - 20 * MIN, doneAt: null }, now), 'Overdue by 20 min');
  assert.equal(describeTarget({ dueAt: now, doneAt: now - MIN, state: 'met' }, now), 'Met');
  assert.equal(describeTarget({ dueAt: now, doneAt: now + 2 * HOUR, state: 'breached' }, now), 'Missed by 2 h');
});

test('percent rounds and shows a dash when there is no data', () => {
  assert.equal(percent(0.836), '84%');
  assert.equal(percent(null), '–');
});
