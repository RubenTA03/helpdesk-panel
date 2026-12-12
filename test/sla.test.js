import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTarget, computeSla } from '../shared/sla.js';
import { HOUR, NOW, hoursAgo, makeTicket } from './helpers.js';

test('a target with plenty of time left is on track', () => {
  const result = checkTarget(hoursAgo(1), 8, null, NOW);
  assert.equal(result.state, 'on_track');
  assert.equal(result.remaining, 7 * HOUR);
});

test('a target with 25% or less of its window left is at risk', () => {
  assert.equal(checkTarget(hoursAgo(6), 8, null, NOW).state, 'at_risk'); // exactly 2 of 8 hours left
  assert.equal(checkTarget(hoursAgo(5.9), 8, null, NOW).state, 'on_track');
});

test('a pending target past its deadline is overdue', () => {
  const result = checkTarget(hoursAgo(10), 8, null, NOW);
  assert.equal(result.state, 'overdue');
  assert.equal(result.remaining, -2 * HOUR);
});

test('a reached target is met or breached depending on when it was reached', () => {
  const start = hoursAgo(10);
  assert.equal(checkTarget(start, 8, hoursAgo(3), NOW).state, 'met'); // done after 7 h
  assert.equal(checkTarget(start, 8, hoursAgo(1), NOW).state, 'breached'); // done after 9 h
});

test('deadlines come from the priority', () => {
  const urgent = computeSla(makeTicket(1, { ageHours: 0, priority: 'urgent' }), NOW);
  assert.equal(urgent.response.dueAt, NOW + 1 * HOUR);
  assert.equal(urgent.resolution.dueAt, NOW + 4 * HOUR);
  const low = computeSla(makeTicket(2, { ageHours: 0, priority: 'low' }), NOW);
  assert.equal(low.resolution.dueAt, NOW + 120 * HOUR);
});

test('an open ticket takes the worst state of its pending targets', () => {
  // Medium: respond in 8 h, resolve in 72 h. After 9 h with no response, the response is overdue.
  const ticket = makeTicket(1, { ageHours: 9 });
  const sla = computeSla(ticket, NOW);
  assert.equal(sla.resolution.state, 'on_track');
  assert.equal(sla.state, 'overdue');
  assert.equal(sla.nextDueAt, sla.response.dueAt);
});

test('once responded, only the resolution target decides the state', () => {
  const ticket = makeTicket(1, { ageHours: 9, firstResponseAt: hoursAgo(8.5), status: 'in_progress' });
  const sla = computeSla(ticket, NOW);
  assert.equal(sla.response.state, 'met');
  assert.equal(sla.state, 'on_track');
  assert.equal(sla.nextDueAt, sla.resolution.dueAt);
});

test('a resolved ticket is met or breached and has no next deadline', () => {
  const resolvedInTime = makeTicket(1, {
    ageHours: 80, status: 'resolved', firstResponseAt: hoursAgo(79), resolvedAt: hoursAgo(20),
  });
  assert.equal(computeSla(resolvedInTime, NOW).state, 'met');
  assert.equal(computeSla(resolvedInTime, NOW).nextDueAt, null);

  const resolvedLate = { ...resolvedInTime, resolvedAt: hoursAgo(1) };
  assert.equal(computeSla(resolvedLate, NOW).state, 'breached');
});

test('a ticket that is not resolved ignores a leftover resolvedAt', () => {
  // e.g. drawn with a new status before the server answered: it must not crash
  const reopened = makeTicket(1, {
    ageHours: 10, status: 'open', firstResponseAt: hoursAgo(9), resolvedAt: hoursAgo(5),
  });
  const sla = computeSla(reopened, NOW);
  assert.equal(sla.resolution.doneAt, null);
  assert.equal(sla.state, 'on_track');
  assert.equal(sla.nextDueAt, sla.resolution.dueAt);
});
