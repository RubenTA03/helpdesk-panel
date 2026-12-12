// Keeps the current view, the filters and the open ticket in the address bar,
// so any screen can be bookmarked or shared as a link, and Back/Forward work.
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseQuery, queryToParams } from '../../../shared/query.js';

export const VIEWS = ['list', 'board', 'dashboard'];

export function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  const { query } = parseQuery(params); // invalid values in a pasted link fall back to defaults
  const view = params.get('view');
  const ticket = Number(params.get('ticket'));
  return {
    ...query,
    view: VIEWS.includes(view) ? view : 'list',
    ticket: Number.isInteger(ticket) && ticket > 0 ? ticket : null,
  };
}

function toUrl(state) {
  const params = queryToParams(state);
  if (state.view !== 'list') params.set('view', state.view);
  if (state.ticket) params.set('ticket', state.ticket);
  const search = params.toString();
  return window.location.pathname + (search ? `?${search}` : '');
}

export function useUrlState() {
  const [state, setState] = useState(readUrlState);
  const current = useRef(state);

  // Back/Forward buttons: read the state again from the address bar.
  useEffect(() => {
    const onPopState = () => {
      current.current = readUrlState();
      setState(current.current);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // push: true adds a history entry (changing view, opening a ticket);
  // otherwise the entry is replaced (typing in the search box should not fill the history).
  const update = useCallback((patch, { push = false } = {}) => {
    const next = { ...current.current, ...patch };
    current.current = next;
    window.history[push ? 'pushState' : 'replaceState'](null, '', toUrl(next));
    setState(next);
  }, []);

  return [state, update];
}
