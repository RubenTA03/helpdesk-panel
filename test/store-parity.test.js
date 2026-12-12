// The app has two stores with the same functions: one calls the API, the other keeps
// tickets in the browser (demo mode). This test runs the SAME scenario against both
// and checks they give the same answers, so the online demo never drifts from the real app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { createRemoteStore } from '../client/src/api/remoteStore.js';
import { createLocalStore } from '../client/src/api/localStore.js';
import { DEFAULT_QUERY } from '../shared/query.js';

const seedFile = fileURLToPath(new URL('../shared/seed.json', import.meta.url));
let dir, server, stores;

// A tiny stand-in for the browser's localStorage.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'helpdesk-parity-'));
  ({ server } = await createApp({ dataFile: path.join(dir, 'tickets.json'), seedFile, log: false }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  stores = {
    api: createRemoteStore({ baseUrl: `http://127.0.0.1:${server.address().port}/api` }),
    local: createLocalStore({ storage: memoryStorage(), seedEntries: JSON.parse(await readFile(seedFile, 'utf8')) }),
  };
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

// Runs a scenario on both stores and returns both results.
const both = async (scenario) => ({ api: await scenario(stores.api), local: await scenario(stores.local) });

// Ids, titles and states are compared; exact timestamps differ by a few milliseconds.
const shape = (page) => ({ total: page.total, pageCount: page.pageCount, items: page.items.map((t) => [t.id, t.title, t.status]) });

test('same list for the same query', async () => {
  for (const extra of [{}, { status: 'open,in_progress', sort: '-priority' }, { q: 'printer' }, { assignee: 'unassigned' }, { sort: 'sla', pageSize: 5, page: 2 }]) {
    const { api, local } = await both((s) => s.list({ ...DEFAULT_QUERY, ...extra }));
    assert.deepEqual(shape(api), shape(local), JSON.stringify(extra));
  }
});

test('same create, update, note, delete and restore results', async () => {
  const { api, local } = await both(async (s) => {
    const created = await s.create({ title: 'Parity check', requester: 'Test User', category: 'Email', priority: 'low' }, 'sam');
    await s.update(created.id, { status: 'in_progress', assignee: 'sam' }, 'sam');
    await s.addNote(created.id, 'Looking into it', 'sam');
    await s.remove(created.id, 'sam');
    const restored = await s.restore(created.id, 'sam');
    return { id: created.id, status: restored.status, assignee: restored.assignee, history: restored.activity.map((a) => [a.type, a.field ?? null, a.actor]) };
  });
  assert.deepEqual(api, local);
});

test('same validation errors', async () => {
  const { api, local } = await both(async (s) => {
    try {
      await s.create({ title: 'x' }, 'alex');
    } catch (error) {
      return { status: error.status, fields: error.fields };
    }
  });
  assert.equal(api.status, 400);
  assert.deepEqual(api, local);
});

test('same not-found errors', async () => {
  const { api, local } = await both((s) => s.get(9999).catch((error) => error.status));
  assert.equal(api, 404);
  assert.equal(local, 404);
});

test('same stats and CSV', async () => {
  const { api, local } = await both(async (s) => {
    const stats = await s.stats();
    const { count } = await s.exportCsv({ ...DEFAULT_QUERY, priority: 'urgent' });
    return { byStatus: stats.byStatus, activeByPriority: stats.activeByPriority, count };
  });
  assert.deepEqual(api, local);
});

test('damaged demo data in localStorage is replaced by the sample tickets, not a crash', async () => {
  const seedEntries = JSON.parse(await readFile(seedFile, 'utf8'));
  for (const junk of ['{not json', '"text"', '{"a":1}', '[null]', '[{"title":"no id"}]']) {
    const storage = memoryStorage();
    storage.setItem('helpdesk.tickets.v3', junk);
    const store = createLocalStore({ storage, seedEntries });
    const page = await store.list(DEFAULT_QUERY);
    assert.ok(page.total > 0, junk);
  }
});

test('untouched demo data is dated again when stale; edited data and old v2 data are handled', async () => {
  const seedEntries = JSON.parse(await readFile(seedFile, 'utf8'));
  const storage = memoryStorage();
  storage.setItem('helpdesk.tickets.v2', '[{"id":1}]');
  let now = Date.parse('2030-01-01T10:00:00Z');
  const open = async (s) => (await s.list(DEFAULT_QUERY)).total;
  const first = createLocalStore({ storage, seedEntries, clock: () => now });
  assert.ok(await open(first) > 0);
  assert.equal(storage.getItem('helpdesk.tickets.v2'), null);
  const created = (s) => s.list({ ...DEFAULT_QUERY, sort: 'created' }).then((p) => p.items.map((t) => t.createdAt).sort().pop());
  const before = await created(first);
  now += 3 * 24 * 3600 * 1000; // days later, nothing touched
  assert.notEqual(await created(createLocalStore({ storage, seedEntries, clock: () => now })), before);
  const edited = createLocalStore({ storage, seedEntries, clock: () => now });
  await edited.create({ title: 'My own ticket', description: 'Written by the visitor', requester: 'Me Myself', category: 'Email', priority: 'low' }, null);
  const kept = await created(edited);
  now += 3 * 24 * 3600 * 1000;
  assert.equal(await created(createLocalStore({ storage, seedEntries, clock: () => now })), kept);
});
