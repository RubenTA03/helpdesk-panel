import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addNote, applyChanges, markDeleted, markRestored, nextId } from '../shared/tickets.js';
import { validateChanges, validateNewTicket, validateNote, validateActor } from '../shared/validation.js';
import { buildSeedTickets } from '../shared/seed.js';
import { computeSla } from '../shared/sla.js';
import { NOW, hoursAgo, makeTicket } from './helpers.js';
import { readFileSync } from 'node:fs';

const at = new Date(NOW).toISOString();

test('a new ticket starts open, unassigned, with a "created" entry', () => {
  const ticket = makeTicket(7);
  assert.equal(ticket.status, 'open');
  assert.equal(ticket.assignee, null);
  assert.deepEqual(ticket.activity.map((a) => a.type), ['created']);
});

test('each real change is recorded with who and when; unchanged fields are ignored', () => {
  const before = makeTicket(1);
  const after = applyChanges(before, { priority: 'high', assignee: 'sam', category: 'Software' }, { actor: 'alex', at });
  assert.equal(after.priority, 'high');
  assert.equal(after.assignee, 'sam');
  const entries = after.activity.slice(1);
  assert.deepEqual(entries.map((a) => [a.field, a.from, a.to]), [['priority', 'medium', 'high'], ['assignee', null, 'sam']]);
  assert.ok(entries.every((a) => a.actor === 'alex' && a.at === at));
  assert.equal(before.activity.length, 1, 'the original ticket is not modified');
});

test('saving without real changes returns the same ticket', () => {
  const ticket = makeTicket(1);
  assert.equal(applyChanges(ticket, { priority: 'medium' }, { actor: 'alex', at }), ticket);
});

test('the description change is logged without copying the long text', () => {
  const after = applyChanges(makeTicket(1), { description: 'Long text...' }, { actor: 'alex', at });
  assert.deepEqual(after.activity.at(-1), { id: 2, at, actor: 'alex', type: 'change', field: 'description' });
});

test('resolving sets resolvedAt, reopening clears it, and the first status change is the first response', () => {
  const resolved = applyChanges(makeTicket(1), { status: 'resolved' }, { actor: 'alex', at });
  assert.equal(resolved.resolvedAt, at);
  assert.equal(resolved.firstResponseAt, at);
  const reopened = applyChanges(resolved, { status: 'open' }, { actor: 'alex', at: hoursAgo(-1) });
  assert.equal(reopened.resolvedAt, null);
  assert.equal(reopened.firstResponseAt, at, 'first response does not move');
});

test('a note by an agent counts as first response; a note without agent does not', () => {
  assert.equal(addNote(makeTicket(1), 'Checked', { actor: 'sam', at }).firstResponseAt, at);
  assert.equal(addNote(makeTicket(1), 'Checked', { actor: null, at }).firstResponseAt, null);
});

test('delete and restore are recorded', () => {
  const deleted = markDeleted(makeTicket(1), { actor: 'alex', at });
  assert.equal(deleted.deletedAt, at);
  const restored = markRestored(deleted, { actor: 'alex', at });
  assert.equal(restored.deletedAt, null);
  assert.deepEqual(restored.activity.map((a) => a.type), ['created', 'deleted', 'restored']);
});

test('nextId never reuses an id', () => {
  assert.equal(nextId([]), 1);
  assert.equal(nextId([{ id: 3 }, { id: 9 }]), 10);
});

test('validateNewTicket returns clean values or one message per field', () => {
  const ok = validateNewTicket({ title: '  Printer offline ', requester: 'Ana', category: 'Hardware', priority: 'low' });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.title, 'Printer offline');
  assert.equal(ok.value.assignee, null);
  assert.equal(ok.value.description, '');

  const bad = validateNewTicket({ title: 'ab', category: 'Kitchen', priority: 'asap', assignee: 'ghost', description: 5 });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['assignee', 'category', 'description', 'priority', 'requester', 'title']);
  assert.match(bad.errors.title, /at least 3/);
  assert.match(bad.errors.requester, /required/);
});

test('validateChanges rejects unknown fields and empty updates', () => {
  assert.deepEqual(validateChanges({ status: 'resolved', assignee: '' }), { value: { status: 'resolved', assignee: null }, errors: {} });
  assert.ok(validateChanges({ id: 5 }).errors.id);
  assert.ok(validateChanges({}).errors._);
  assert.ok(validateChanges({ title: 'x'.repeat(121) }).errors.title);
});

test('notes and actors are validated', () => {
  assert.ok(validateNote('   ').errors.text);
  assert.equal(validateNote(' ok ').value, 'ok');
  assert.equal(validateActor('casey').value, 'casey');
  assert.equal(validateActor(undefined).value, null);
  assert.ok(validateActor('someone').errors.actor);
});

test('the seed builds a believable data set with a mix of SLA states', () => {
  const entries = JSON.parse(readFileSync(new URL('../shared/seed.json', import.meta.url), 'utf8'));
  const tickets = buildSeedTickets(entries, NOW);
  assert.ok(tickets.length >= 20 && tickets.length <= 25);
  assert.deepEqual(tickets.map((t) => t.id), tickets.map((_, i) => i + 1));
  // Every seeded ticket passes the same validation as a real one.
  for (const t of tickets) assert.deepEqual(validateNewTicket(t).errors, {}, `ticket #${t.id}`);
  const states = new Set(tickets.map((t) => computeSla(t, NOW).state));
  for (const state of ['on_track', 'at_risk', 'overdue', 'met', 'breached']) assert.ok(states.has(state), state);
  // History is in time order.
  for (const t of tickets) {
    const times = t.activity.map((a) => Date.parse(a.at));
    assert.deepEqual(times, [...times].sort((a, b) => a - b), `ticket #${t.id}`);
  }
});

test('open seed tickets never look like a breached help desk, whatever "now" is', () => {
  const entries = JSON.parse(readFileSync(new URL('../shared/seed.json', import.meta.url), 'utf8'));
  for (const now of [NOW, Date.parse('2031-03-09T03:17:00Z'), Date.parse('2040-12-31T23:59:00Z')]) {
    const tickets = buildSeedTickets(entries, now);
    const open = tickets.filter((t) => t.status !== 'resolved');
    const states = open.map((t) => computeSla(t, now).state);
    const count = (s) => states.filter((x) => x === s).length;
    assert.ok(count('overdue') <= 2, `overdue ${count('overdue')}`);
    assert.ok(count('overdue') >= 1);
    assert.ok(count('at_risk') >= 2 && count('at_risk') <= 3, `at risk ${count('at_risk')}`);
    const resolved = tickets.filter((t) => t.status === 'resolved');
    const met = resolved.filter((t) => computeSla(t, now).state === 'met').length;
    assert.ok(met / resolved.length >= 0.85, 'resolution compliance');
  }
});
