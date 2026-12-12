import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUERY, filterTickets, parseQuery, queryToParams, runQuery, sortTickets } from '../shared/query.js';
import { NOW, makeTicket } from './helpers.js';

const tickets = [
  makeTicket(1, { ageHours: 50, title: 'Printer jam', priority: 'low', category: 'Hardware', status: 'resolved', resolvedAt: new Date(NOW).toISOString() }),
  makeTicket(2, { ageHours: 30, title: 'VPN drops', priority: 'high', category: 'Network', assignee: 'alex', status: 'in_progress' }),
  makeTicket(3, { ageHours: 3, title: 'Mailbox full', priority: 'urgent', category: 'Email', requester: 'Laura Gómez' }),
  makeTicket(4, { ageHours: 1, title: 'New laptop', priority: 'medium', category: 'Hardware', assignee: 'sam' }),
  makeTicket(5, { ageHours: 2, title: 'Deleted one', deletedAt: new Date(NOW).toISOString() }),
];
const ids = (list) => list.map((t) => t.id);
const query = (extra) => ({ ...DEFAULT_QUERY, ...extra });

test('parseQuery accepts valid values and reads URLSearchParams', () => {
  const { query: q, errors } = parseQuery(new URLSearchParams('status=open,in_progress&assignee=unassigned&sort=-sla&page=2&pageSize=20&q=%20vpn%20'));
  assert.deepEqual(errors, {});
  assert.equal(q.status, 'open,in_progress');
  assert.equal(q.assignee, 'unassigned');
  assert.equal(q.sort, '-sla');
  assert.equal(q.page, 2);
  assert.equal(q.pageSize, 20);
  assert.equal(q.q, 'vpn');
});

test('parseQuery reports invalid values and keeps the defaults for them', () => {
  const { query: q, errors } = parseQuery({ status: 'open,closed', sort: 'colour', page: '0', pageSize: '500', assignee: 'nobody' });
  assert.deepEqual(Object.keys(errors).sort(), ['assignee', 'page', 'pageSize', 'sort', 'status']);
  assert.equal(q.status, '');
  assert.equal(q.sort, DEFAULT_QUERY.sort);
  assert.equal(q.pageSize, DEFAULT_QUERY.pageSize);
});

test('queryToParams only keeps values that differ from the defaults', () => {
  assert.equal(queryToParams(DEFAULT_QUERY).toString(), '');
  assert.equal(queryToParams(query({ status: 'open', page: 3 })).toString(), 'status=open&page=3');
});

test('deleted tickets never appear', () => {
  assert.ok(!ids(filterTickets(tickets, query(), NOW)).includes(5));
});

test('filters combine with AND, and lists inside a filter with OR', () => {
  assert.deepEqual(ids(filterTickets(tickets, query({ category: 'Hardware' }), NOW)), [1, 4]);
  assert.deepEqual(ids(filterTickets(tickets, query({ category: 'Hardware', status: 'open' }), NOW)), [4]);
  assert.deepEqual(ids(filterTickets(tickets, query({ priority: 'urgent,high' }), NOW)), [2, 3]);
});

test('assignee filter: an agent or unassigned', () => {
  assert.deepEqual(ids(filterTickets(tickets, query({ assignee: 'alex' }), NOW)), [2]);
  assert.deepEqual(ids(filterTickets(tickets, query({ assignee: 'unassigned' }), NOW)), [1, 3]);
});

test('search ignores case and accents, and needs every word', () => {
  assert.deepEqual(ids(filterTickets(tickets, query({ q: 'GOMEZ' }), NOW)), [3]);
  assert.deepEqual(ids(filterTickets(tickets, query({ q: 'mailbox laura' }), NOW)), [3]);
  assert.deepEqual(ids(filterTickets(tickets, query({ q: 'mailbox printer' }), NOW)), []);
  assert.deepEqual(ids(filterTickets(tickets, query({ q: '#2' }), NOW)), [2]);
  assert.deepEqual(ids(filterTickets(tickets, query({ q: 'alex morgan' }), NOW)), [2]); // assignee name
});

test('SLA filter uses the computed state', () => {
  // #2 (high, 30 h old) and #3 (urgent, 3 h old, nobody answered in 1 h) are overdue.
  assert.deepEqual(ids(filterTickets(tickets, query({ sla: 'overdue' }), NOW)), [2, 3]);
  assert.deepEqual(ids(filterTickets(tickets, query({ sla: 'on_track' }), NOW)), [4]);
  assert.deepEqual(ids(filterTickets(tickets, query({ sla: 'met' }), NOW)), [1]);
});

test('sorting by priority, title and creation date', () => {
  const visible = filterTickets(tickets, query(), NOW);
  assert.deepEqual(ids(sortTickets(visible, '-priority', NOW)), [3, 2, 4, 1]);
  assert.deepEqual(ids(sortTickets(visible, 'title', NOW)), [3, 4, 1, 2]);
  assert.deepEqual(ids(sortTickets(visible, '-created', NOW)), [4, 3, 2, 1]);
  assert.deepEqual(ids(sortTickets(visible, 'created', NOW)), [1, 2, 3, 4]);
});

test('sorting by SLA puts the nearest deadline first and resolved tickets last', () => {
  // Next deadlines: #2 was due to respond 26 h ago, #3 2 h ago, #4 is due in 7 h, #1 is resolved.
  const visible = filterTickets(tickets, query(), NOW);
  assert.deepEqual(ids(sortTickets(visible, 'sla', NOW)), [2, 3, 4, 1]);
});

test('runQuery returns one page and the totals', () => {
  const page2 = runQuery(tickets, query({ sort: 'created', pageSize: 3, page: 2 }), NOW);
  assert.deepEqual(ids(page2.items), [4]);
  assert.equal(page2.total, 4);
  assert.equal(page2.pageCount, 2);
  const empty = runQuery(tickets, query({ q: 'nothing like this' }), NOW);
  assert.equal(empty.total, 0);
  assert.equal(empty.pageCount, 1);
});
