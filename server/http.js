// Small helpers for plain node:http, so the routes stay short.
import { HttpError } from '../shared/errors.js';

export const MAX_BODY = 100_000; // bytes; a ticket is never this big

export function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

// Reads and parses a JSON body. Rejects bodies that are not JSON or are too large.
export async function readJson(req) {
  const type = req.headers['content-type'] || '';
  if (!type.startsWith('application/json')) {
    throw new HttpError(415, 'Send the body as JSON (Content-Type: application/json)');
  }
  // Refuse early when the client already says the body is too big, without reading it.
  if (Number(req.headers['content-length']) > MAX_BODY) throw new HttpError(413, 'Request body is too large');
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request body is too large');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    const body = JSON.parse(raw);
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new HttpError(400, 'Body is not a valid JSON object');
  }
}

// Logs one line per request when the response is finished: method, path, status and time.
export function logRequests(req, res, log) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    log(`${req.method} ${req.url} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
}
