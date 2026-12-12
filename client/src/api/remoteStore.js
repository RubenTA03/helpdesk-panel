// Store that talks to the Node.js REST API.
import { HttpError } from '../../../shared/errors.js';
import { queryToParams } from '../../../shared/query.js';

export function createRemoteStore({ baseUrl = 'api' } = {}) {
  // One place for every request: JSON in, JSON out, and the server's errors as HttpError.
  async function call(path, { method = 'GET', body, actor, as = 'json' } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (actor) headers['X-Agent-Id'] = actor;

    let response;
    try {
      response = await fetch(baseUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new HttpError(0, 'Cannot reach the server. Check your connection and try again.');
    }
    if (response.status === 204) return null;
    if (response.ok && as === 'text') return response.text();
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new HttpError(response.status, data.error || `Request failed (${response.status})`, data.fields);
    return data;
  }

  const search = (query) => {
    const params = queryToParams(query).toString();
    return params ? `?${params}` : '';
  };

  return {
    mode: 'api',
    list: (query) => call(`/tickets${search(query)}`),
    get: (id) => call(`/tickets/${id}`),
    create: (input, actor) => call('/tickets', { method: 'POST', body: input, actor }),
    update: (id, changes, actor) => call(`/tickets/${id}`, { method: 'PATCH', body: changes, actor }),
    addNote: (id, text, actor) => call(`/tickets/${id}/notes`, { method: 'POST', body: { text }, actor }),
    remove: (id, actor) => call(`/tickets/${id}`, { method: 'DELETE', actor }),
    restore: (id, actor) => call(`/tickets/${id}/restore`, { method: 'POST', body: {}, actor }),
    stats: () => call('/stats'),
    async exportCsv(query) {
      const csv = await call(`/tickets.csv${search(query)}`, { as: 'text' });
      // Count data rows: every line after the header.
      return { csv, count: csv.trim().split('\r\n').length - 1 };
    },
  };
}
