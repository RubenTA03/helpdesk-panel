// API tests: a real server on a random free port, with its own temporary data file.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';

const seedFile = fileURLToPath(new URL('../shared/seed.json', import.meta.url));
let dir, dataFile, server, base;

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'helpdesk-test-'));
  dataFile = path.join(dir, 'tickets.json');
  ({ server } = await createApp({ dataFile, seedFile, log: false }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); // port 0 = any free port
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

// Small fetch wrapper: returns status, headers and parsed body.
async function api(method, url, { body, agent, raw, type = 'application/json' } = {}) {
  const headers = {};
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = type;
  if (agent) headers['X-Agent-Id'] = agent;
  const response = await fetch(base + url, {
    method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await response.text();
  let data = text;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON (CSV) */ }
  return { status: response.status, headers: response.headers, body: data };
}

const newTicket = { title: 'Monitor flickers', requester: 'Test User', category: 'Hardware', priority: 'high' };

test('health check', async () => {
  const res = await api('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
});

test('first run creates the data file from the seed', async () => {
  const saved = JSON.parse(await readFile(dataFile, 'utf8'));
  assert.ok(saved.length >= 20);
});

test('list is paginated with totals', async () => {
  const res = await api('GET', '/api/tickets?pageSize=5&page=2');
  assert.equal(res.status, 200);
  assert.equal(res.body.items.length, 5);
  assert.equal(res.body.page, 2);
  assert.equal(res.body.pageSize, 5);
  assert.ok(res.body.total >= 20);
  assert.equal(res.body.pageCount, Math.ceil(res.body.total / 5));
});

test('filters, search and sort work through query parameters', async () => {
  const urgent = await api('GET', '/api/tickets?priority=urgent&pageSize=100');
  assert.ok(urgent.body.items.length > 0);
  assert.ok(urgent.body.items.every((t) => t.priority === 'urgent'));

  const unassigned = await api('GET', '/api/tickets?assignee=unassigned&status=open&pageSize=100');
  assert.ok(unassigned.body.items.every((t) => t.assignee === null && t.status === 'open'));

  const search = await api('GET', '/api/tickets?q=vpn');
  assert.equal(search.body.total, 1);
  assert.match(search.body.items[0].title, /VPN/);

  const byTitle = await api('GET', '/api/tickets?sort=title&pageSize=100');
  const titles = byTitle.body.items.map((t) => t.title.toLowerCase());
  assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b)));
});

test('invalid query parameters answer 400 with the reason', async () => {
  const res = await api('GET', '/api/tickets?status=closed&pageSize=1000');
  assert.equal(res.status, 400);
  assert.match(res.body.error, /status/);
  assert.ok(res.body.fields.pageSize);
});

test('create a ticket: 201, Location header, history and acting agent', async () => {
  const res = await api('POST', '/api/tickets', { body: newTicket, agent: 'sam' });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('location'), `/api/tickets/${res.body.id}`);
  assert.equal(res.body.status, 'open');
  assert.deepEqual(res.body.activity.map((a) => [a.type, a.actor]), [['created', 'sam']]);

  const fetched = await api('GET', `/api/tickets/${res.body.id}`);
  assert.equal(fetched.body.title, 'Monitor flickers');
});

test('create validation errors list each field', async () => {
  const res = await api('POST', '/api/tickets', { body: { title: 'x', category: 'Kitchen' } });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(res.body.fields).sort(), ['category', 'priority', 'requester', 'title']);
});

test('bad bodies: invalid JSON 400, wrong content type 415, too large 413', async () => {
  assert.equal((await api('POST', '/api/tickets', { raw: '{oops' })).status, 400);
  assert.equal((await api('POST', '/api/tickets', { raw: '[1,2]' })).status, 400);
  assert.equal((await api('POST', '/api/tickets', { raw: 'title=x', type: 'text/plain' })).status, 415);
  const big = JSON.stringify({ ...newTicket, description: 'x'.repeat(200_000) });
  assert.equal((await api('POST', '/api/tickets', { raw: big })).status, 413);
});

test('unknown agent header is rejected', async () => {
  const res = await api('POST', '/api/tickets', { body: newTicket, agent: 'intruder' });
  assert.equal(res.status, 400);
});

test('update records every change in the history', async () => {
  const { body: created } = await api('POST', '/api/tickets', { body: newTicket, agent: 'alex' });
  const res = await api('PATCH', `/api/tickets/${created.id}`, {
    body: { status: 'in_progress', assignee: 'casey', priority: 'urgent', title: 'Monitor flickers badly' },
    agent: 'alex',
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.assignee, 'casey');
  assert.ok(res.body.firstResponseAt);
  const changes = res.body.activity.filter((a) => a.type === 'change').map((a) => a.field);
  assert.deepEqual(changes, ['status', 'priority', 'assignee', 'title']);

  const resolved = await api('PATCH', `/api/tickets/${created.id}`, { body: { status: 'resolved' }, agent: 'casey' });
  assert.ok(resolved.body.resolvedAt);
});

test('update rejects unknown fields, bad values and empty bodies', async () => {
  assert.equal((await api('PATCH', '/api/tickets/1', { body: { id: 99 } })).status, 400);
  assert.equal((await api('PATCH', '/api/tickets/1', { body: { status: 'closed' } })).status, 400);
  assert.equal((await api('PATCH', '/api/tickets/1', { body: { assignee: 'ghost' } })).status, 400);
  assert.equal((await api('PATCH', '/api/tickets/1', { body: {} })).status, 400);
});

test('notes: 201 with the updated ticket; empty note 400', async () => {
  const res = await api('POST', '/api/tickets/2/notes', { body: { text: 'Called the user' }, agent: 'jordan' });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.activity.at(-1).text, 'Called the user');
  assert.equal((await api('POST', '/api/tickets/2/notes', { body: { text: '   ' } })).status, 400);
});

test('delete is undoable: 204, then 404, then restore brings it back', async () => {
  const { body: created } = await api('POST', '/api/tickets', { body: newTicket });
  assert.equal((await api('DELETE', `/api/tickets/${created.id}`, { agent: 'alex' })).status, 204);
  assert.equal((await api('GET', `/api/tickets/${created.id}`)).status, 404);
  const list = await api('GET', '/api/tickets?pageSize=100');
  assert.ok(!list.body.items.some((t) => t.id === created.id));

  const restored = await api('POST', `/api/tickets/${created.id}/restore`, { body: {}, agent: 'alex' });
  assert.equal(restored.status, 200);
  assert.deepEqual(restored.body.activity.slice(-2).map((a) => a.type), ['deleted', 'restored']);
  assert.equal((await api('GET', `/api/tickets/${created.id}`)).status, 200);
});

test('unknown ticket 404, unknown route 404, wrong method 405 with Allow', async () => {
  assert.equal((await api('GET', '/api/tickets/9999')).status, 404);
  assert.equal((await api('PATCH', '/api/tickets/9999', { body: { status: 'open' } })).status, 404);
  assert.equal((await api('GET', '/api/nothing')).status, 404);
  const res = await api('PUT', '/api/tickets/1', { body: {} });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, PATCH, DELETE');
});

test('stats endpoint', async () => {
  const res = await api('GET', '/api/stats');
  assert.equal(res.status, 200);
  const { open, in_progress, resolved } = res.body.byStatus;
  assert.equal(open + in_progress + resolved, res.body.total);
  assert.equal(res.body.trend.length, 14);
});

test('CSV export follows the same filters', async () => {
  const res = await api('GET', '/api/tickets.csv?priority=urgent');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(res.headers.get('content-disposition'), /attachment/);
  const rows = res.body.trim().split('\r\n').slice(1);
  const count = (await api('GET', '/api/tickets?priority=urgent')).body.total;
  assert.equal(rows.length, count);
  assert.ok(rows.every((row) => row.includes(',Urgent,')));
});

test('parallel writes are all saved, with unique ids, and no temp files are left', async () => {
  const results = await Promise.all(
    Array.from({ length: 15 }, (_, i) => api('POST', '/api/tickets', { body: { ...newTicket, title: `Parallel ${i}` } }))
  );
  const ids = results.map((r) => r.body.id);
  assert.equal(new Set(ids).size, 15);

  // Each response is sent only after its write finished, so the file must already have all of them.
  const saved = JSON.parse(await readFile(dataFile, 'utf8'));
  for (const id of ids) assert.ok(saved.some((t) => t.id === id), `ticket ${id} saved`);
  assert.deepEqual((await readdir(dir)).filter((f) => f.endsWith('.tmp')), []);
});

test('a broken data file stops the server instead of overwriting it', async () => {
  const brokenDir = await mkdtemp(path.join(os.tmpdir(), 'helpdesk-broken-'));
  const brokenFile = path.join(brokenDir, 'tickets.json');
  await writeFile(brokenFile, '{ not json');
  await assert.rejects(createApp({ dataFile: brokenFile, seedFile, log: false }), /Cannot read/);
  assert.equal(await readFile(brokenFile, 'utf8'), '{ not json');
  await rm(brokenDir, { recursive: true, force: true });
});
