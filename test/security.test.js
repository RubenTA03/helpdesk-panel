// Security tests: headers, CORS, Host check, path traversal, body limits and CSV formulas.
// Uses node:http directly because fetch() cleans up "../" in URLs and controls the Host header.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { MAX_BODY } from '../server/http.js';

const seedFile = fileURLToPath(new URL('../shared/seed.json', import.meta.url));
let dir, server, port;

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'helpdesk-sec-'));
  // A fake built app, plus a "secret" file next to it that must never be served.
  const clientDir = path.join(dir, 'dist');
  await mkdir(path.join(clientDir, 'assets'), { recursive: true });
  await writeFile(path.join(clientDir, 'index.html'), '<!doctype html><html><head><title>app</title></head></html>');
  await writeFile(path.join(clientDir, 'assets', 'app.js'), 'console.log(1)');
  await writeFile(path.join(dir, 'secret.txt'), 'TOP SECRET');
  ({ server } = await createApp({ dataFile: path.join(dir, 'tickets.json'), seedFile, clientDir, log: false }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

// Sends a raw request: the path goes out exactly as written.
function raw(method, rawPath, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: rawPath, headers: { Host: `localhost:${port}`, ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const json = (method, p, data, extra = {}) =>
  raw(method, p, { headers: { 'Content-Type': 'application/json', ...extra }, body: typeof data === 'string' ? data : JSON.stringify(data) });

test('security headers are sent on pages, API answers and errors', async () => {
  for (const p of ['/', '/api/tickets', '/api/nope']) {
    const res = await raw('GET', p);
    const csp = res.headers['content-security-policy'];
    assert.match(csp, /default-src 'self'/, p);
    assert.match(csp, /script-src 'self'/, p);
    assert.match(csp, /frame-ancestors 'self'/, p); // same-origin preview frames still work
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/, p);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
  }
});

test('CORS stays closed: no Access-Control headers, preflight is refused', async () => {
  const get = await raw('GET', '/api/tickets', { headers: { Origin: 'https://evil.example' } });
  assert.equal(get.headers['access-control-allow-origin'], undefined);
  const preflight = await raw('OPTIONS', '/api/tickets', {
    headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'DELETE' },
  });
  assert.equal(preflight.status, 405);
  assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  assert.equal(preflight.headers['access-control-allow-methods'], undefined);
});

test('a form post from another site is refused (only JSON is accepted)', async () => {
  const res = await raw('POST', '/api/tickets', {
    headers: { 'Content-Type': 'text/plain' }, body: '{"title":"x","requester":"y"}',
  });
  assert.equal(res.status, 415);
});

test('restore cannot be triggered by a bodiless form post from another site', async () => {
  const form = await raw('POST', '/api/tickets/1/restore', {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://evil.example' },
  });
  assert.equal(form.status, 415);
  assert.equal((await raw('POST', '/api/tickets/1/restore')).status, 415); // no type at all
});

test('unexpected Host headers are refused (DNS rebinding)', async () => {
  assert.equal((await raw('GET', '/api/tickets', { headers: { Host: 'evil.example' } })).status, 421);
  assert.equal((await raw('GET', '/api/tickets', { headers: { Host: `127.0.0.1:${port}` } })).status, 200);
  assert.equal((await raw('GET', '/api/tickets', { headers: { Host: `[::1]:${port}` } })).status, 200);
});

test('static files: path traversal never leaves the app folder', async () => {
  const attempts = [
    '/../secret.txt', '/assets/../../secret.txt', '/%2e%2e/secret.txt', '/%2E%2E%2Fsecret.txt',
    '/..%2fsecret.txt', '/..%5csecret.txt', '/assets/..%5c..%5csecret.txt', '/%2e%2e%5c%2e%2e%5csecret.txt',
  ];
  for (const p of attempts) {
    const res = await raw('GET', p);
    assert.ok([400, 403, 404].includes(res.status), `${p} -> ${res.status}`);
    assert.doesNotMatch(res.text, /TOP SECRET/, p);
  }
  assert.equal((await raw('GET', '/%E0%A4%A')).status, 400); // broken encoding: 400, not a crash
  assert.equal((await raw('GET', '/index.html%00.js')).status, 400);
  assert.equal((await raw('GET', '/assets/app.js')).status, 200); // normal files still work
  assert.match((await raw('GET', '/')).text, /<meta name="helpdesk-api"/); // the page knows the API is here
});

test('every route with a body checks type, JSON shape and size', async () => {
  const big = JSON.stringify({ title: 'x'.repeat(MAX_BODY + 10) });
  for (const [method, p] of [['POST', '/api/tickets'], ['PATCH', '/api/tickets/1'], ['POST', '/api/tickets/1/notes'], ['POST', '/api/tickets/1/restore']]) {
    assert.equal((await json(method, p, big)).status, 413, `${method} ${p} too large`);
    assert.equal((await json(method, p, '{not json')).status, 400, `${method} ${p} bad JSON`);
    assert.equal((await json(method, p, '[1,2]')).status, 400, `${method} ${p} array`);
    assert.equal((await json(method, p, '"text"')).status, 400, `${method} ${p} string`);
    const wrongType = await raw(method, p, { headers: { 'Content-Type': 'text/plain' }, body: '{}' });
    assert.equal(wrongType.status, 415, `${method} ${p} wrong type`);
  }
});

test('field limits and unknown fields are enforced by the server', async () => {
  const long = await json('POST', '/api/tickets', { title: 'x'.repeat(500), requester: 'A', category: 'Hardware', priority: 'low' });
  assert.equal(long.status, 400);
  assert.ok(JSON.parse(long.text).fields.title);
  const proto = await json('PATCH', '/api/tickets/1', '{"__proto__":{"admin":true}}');
  assert.equal(proto.status, 400);
  const wrongType = await json('PATCH', '/api/tickets/1', { title: { $ne: 1 } });
  assert.equal(wrongType.status, 400);
  const note = await json('POST', '/api/tickets/1/notes', { text: 'y'.repeat(5000) });
  assert.equal(note.status, 400);
});

test('HTML in user text is stored and returned as plain text, never as markup', async () => {
  const title = '<img src=x onerror=alert(1)>';
  const res = await json('POST', '/api/tickets', { title, requester: 'Tester', category: 'Software', priority: 'low' });
  assert.equal(res.status, 201);
  assert.match(res.headers['content-type'], /^application\/json/);
  assert.equal(JSON.parse(res.text).title, title); // React escapes it when rendering
});

test('CSV export neutralises formulas (=, +, -, @) from user text', async () => {
  for (const title of ['=HYPERLINK("http://evil.example","click")', '+1+1', '-2+3', '@SUM(A1)']) {
    await json('POST', '/api/tickets', { title, requester: 'Tester', category: 'Software', priority: 'low' });
  }
  const res = await raw('GET', '/api/tickets.csv?q=Tester');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /^text\/csv/);
  assert.match(res.headers['content-disposition'], /^attachment/);
  const cells = res.text.split('\r\n').slice(1).map((line) => line.split(',')[1]);
  for (const cell of cells.filter(Boolean)) {
    assert.doesNotMatch(cell.replace(/^"/, ''), /^[=+\-@]/, `unsafe cell: ${cell}`);
  }
  assert.ok(res.text.includes(`"'=HYPERLINK(""http://evil.example"",""click"")"`));
});

test('server errors do not leak details', async () => {
  const res = await raw('GET', '/api/tickets/99999999');
  assert.equal(res.status, 404);
  assert.doesNotMatch(res.text, /at .*\.js|Error:|node:/);
});
