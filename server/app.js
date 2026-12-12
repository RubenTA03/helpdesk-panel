// Builds the HTTP server: REST API under /api and, if it has been built, the React app.
// It does not start listening; server.js does that (and the tests do it on a random port).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { AGENTS, CATEGORIES, PRIORITIES, SLA_POLICY, STATUSES } from '../shared/constants.js';
import { HttpError } from '../shared/errors.js';
import { createTicketService } from '../shared/service.js';
import { buildSeedTickets } from '../shared/seed.js';
import { createFileRepository } from './storage.js';
import { logRequests, readJson, sendJson } from './http.js';

export const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

// allowedHosts: list of host names accepted in the Host header, or null to accept any.
export async function createApp({ dataFile, seedFile, clientDir = null, log = console.log, clock, allowedHosts = LOCAL_HOSTS }) {
  const seed = JSON.parse(await readFile(seedFile, 'utf8'));
  const repository = createFileRepository(dataFile, () => buildSeedTickets(seed));
  await repository.load(); // fail at start-up, not on the first request, if the data file is broken
  const service = createTicketService(repository, { clock });

  // The agent making the change travels in a header, so every method can carry it (DELETE has no body).
  const actorOf = (req) => req.headers['x-agent-id'] || null;

  // Route table: method, path pattern and handler. (\d+) captures the ticket id.
  const routes = [
    ['GET', /^\/api\/health$/, () => [200, { ok: true }]],
    ['GET', /^\/api\/meta$/, () => [200, { categories: CATEGORIES, priorities: PRIORITIES, statuses: STATUSES, agents: AGENTS, slaPolicyHours: SLA_POLICY }]],
    ['GET', /^\/api\/stats$/, async () => [200, await service.stats()]],
    ['GET', /^\/api\/tickets$/, async ({ url }) => [200, await service.list(url.searchParams)]],
    ['POST', /^\/api\/tickets$/, async ({ req }) => {
      const ticket = await service.create(await readJson(req), actorOf(req));
      return [201, ticket, { Location: `/api/tickets/${ticket.id}` }];
    }],
    ['GET', /^\/api\/tickets\.csv$/, async ({ url }) => {
      const { csv } = await service.exportCsv(url.searchParams);
      return [200, csv, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="tickets.csv"',
      }];
    }],
    ['GET', /^\/api\/tickets\/(\d+)$/, async ({ id }) => [200, await service.get(id)]],
    ['PATCH', /^\/api\/tickets\/(\d+)$/, async ({ req, id }) => [200, await service.update(id, await readJson(req), actorOf(req))]],
    ['DELETE', /^\/api\/tickets\/(\d+)$/, async ({ req, id }) => {
      await service.remove(id, actorOf(req));
      return [204];
    }],
    ['POST', /^\/api\/tickets\/(\d+)\/restore$/, async ({ req, id }) => {
      // No data is needed, but the JSON check still runs: a plain HTML form on another site
      // cannot send application/json, so it cannot trigger this POST (cross-site request forgery).
      await readJson(req);
      return [200, await service.restore(id, actorOf(req))];
    }],
    ['POST', /^\/api\/tickets\/(\d+)\/notes$/, async ({ req, id }) => {
      const body = await readJson(req);
      return [201, await service.addNote(id, body.text, actorOf(req))];
    }],
  ];

  async function handleApi(req, res, url) {
    const matching = routes.filter(([, pattern]) => pattern.test(url.pathname));
    if (matching.length === 0) throw new HttpError(404, 'Not found');
    const route = matching.find(([method]) => method === req.method);
    if (!route) {
      // The path exists but not with this method: 405 and the list of allowed methods.
      res.setHeader('Allow', matching.map(([method]) => method).join(', '));
      throw new HttpError(405, `Method ${req.method} not allowed here`);
    }
    const [, pattern, handler] = route;
    const id = pattern.exec(url.pathname)[1];
    const [status, body, headers = {}] = await handler({ req, url, id });

    if (typeof body === 'string') {
      res.writeHead(status, headers);
      res.end(body);
    } else {
      sendJson(res, status, body, headers);
    }
  }

  const server = http.createServer(async (req, res) => {
    if (log) logRequests(req, res, log);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    try {
      checkHost(req, allowedHosts);
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
      else await serveStatic(req, res, url, clientDir);
    } catch (error) {
      if (error instanceof HttpError) {
        if (error.status === 413) res.setHeader('Connection', 'close');
        sendJson(res, error.status, { error: error.message, ...(error.fields && { fields: error.fields }) });
      } else {
        // Unexpected bug: log the details here, but do not send them to the client.
        console.error(error);
        sendJson(res, 500, { error: 'Something went wrong on the server' });
      }
    }
  });

  // Slow or stuck clients are cut off instead of holding a connection forever.
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;

  return { server, flush: repository.flush };
}

// ---------- security ----------

// Sent with every response. The app only loads its own files, so the policy can be strict:
// no inline scripts, no other sites, and only this same site may show it inside a frame.
// No Access-Control-Allow-Origin header is ever sent, so other websites cannot read the API (CORS stays closed).
export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
    "connect-src 'self'", "font-src 'self'", "object-src 'none'", "base-uri 'self'",
    "form-action 'self'", "frame-ancestors 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN', // older browsers that ignore frame-ancestors
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// There is no login, so the server only answers to the host names it expects. This blocks
// "DNS rebinding": a malicious page pointing its own domain at 127.0.0.1 to reach this API.
function checkHost(req, allowedHosts) {
  if (!allowedHosts) return;
  const host = (req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
  if (!allowedHosts.includes(host)) throw new HttpError(421, 'Unexpected Host header');
}

// ---------- static files (the built React app) ----------

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

async function serveStatic(req, res, url, clientDir) {
  if (!clientDir) throw new HttpError(404, 'Not found');
  if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, 'Method not allowed');
  let relative;
  try {
    relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new HttpError(400, 'Bad path'); // broken %-encoding such as "/%E0%A4%A"
  }
  if (relative.includes('\0')) throw new HttpError(400, 'Bad path');
  const file = path.resolve(clientDir, relative);
  // Refuse paths like /../server/data/tickets.json that try to leave the folder.
  if (!file.startsWith(path.resolve(clientDir) + path.sep)) throw new HttpError(403, 'Forbidden');
  let content;
  try {
    content = await readFile(file);
  } catch {
    throw new HttpError(404, 'Not found');
  }
  if (relative === 'index.html') {
    // Tells the client "an API lives here", so the static demo (no server) never has to probe for one.
    content = content.toString('utf8').replace('<head>', '<head>\n    <meta name="helpdesk-api" content="same-origin">');
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    // Built files have a hash in their name, so they can be cached; index.html must always be fresh.
    'Cache-Control': relative.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : content);
}
