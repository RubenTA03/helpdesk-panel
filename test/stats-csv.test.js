import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats } from '../shared/stats.js';
import { csvCell, toCsv } from '../shared/csv.js';
import { HOUR, NOW, hoursAgo, makeTicket } from './helpers.js';

const tickets = [
  // Resolved in 2 h (urgent target 4 h): met.
  makeTicket(1, { priority: 'urgent', category: 'Network', ageHours: 10, status: 'resolved', assignee: 'alex', firstResponseAt: hoursAgo(9.5), resolvedAt: hoursAgo(8) }),
  // Resolved in 6 h (urgent): breached.
  makeTicket(2, { priority: 'urgent', category: 'Network', ageHours: 10, status: 'resolved', assignee: 'alex', firstResponseAt: hoursAgo(8), resolvedAt: hoursAgo(4) }),
  // Active, high, assigned.
  makeTicket(3, { priority: 'high', category: 'Hardware', ageHours: 1, status: 'in_progress', assignee: 'sam', firstResponseAt: hoursAgo(0.5) }),
  // Active, unassigned, overdue (low priority, 130 h old).
  makeTicket(4, { priority: 'low', category: 'Email', ageHours: 130 }),
  // Deleted: ignored everywhere.
  makeTicket(5, { deletedAt: hoursAgo(0) }),
];

test('dashboard numbers', () => {
  const stats = computeStats(tickets, NOW);
  assert.equal(stats.total, 4);
  assert.deepEqual(stats.byStatus, { open: 1, in_progress: 1, resolved: 2 });
  assert.deepEqual(stats.activeByPriority, { urgent: 0, high: 1, medium: 0, low: 1 });
  assert.equal(stats.activeByCategory.Hardware, 1);
  assert.equal(stats.byCategory.Network, 2);
  assert.equal(stats.unassigned, 1);
  assert.equal(stats.workload.find((w) => w.id === 'sam').active, 1);
  assert.equal(stats.workload.find((w) => w.id === 'alex').active, 0);
  assert.equal(stats.sla.overdue, 1);
  assert.equal(stats.sla.onTrack, 1);
  assert.equal(stats.sla.resolutionCompliance, 0.5);
  // Responses: #1 in 0.5 h (met), #2 in 2 h (urgent target 1 h: breached), #3 in 0.5 h (met).
  assert.equal(stats.sla.responseCompliance, 2 / 3);
  assert.equal(stats.avgResolutionMs, 4 * HOUR); // (2 h + 6 h) / 2
});

test('trend counts tickets per day for the last 14 days', () => {
  const stats = computeStats(tickets, NOW);
  assert.equal(stats.trend.length, 14);
  assert.equal(stats.trend.at(-1).date, '2026-03-10');
  assert.equal(stats.trend.reduce((sum, d) => sum + d.resolved, 0), 2);
});

test('compliance is null when there is nothing to measure', () => {
  assert.equal(computeStats([], NOW).sla.resolutionCompliance, null);
  assert.equal(computeStats([], NOW).avgResolutionMs, null);
});

test('csv cells are quoted and protected against formulas', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a, b'), '"a, b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell(null), '');
});

test('toCsv writes a header and one row per ticket', () => {
  const csv = toCsv(tickets.slice(0, 2), NOW);
  assert.ok(csv.startsWith('﻿ID,Title,Status'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^1,Ticket 1,Resolved,Urgent,Network,Test User,Alex Morgan,/);
  assert.match(lines[2], /SLA breached/);
});
