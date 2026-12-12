// Filtering, search, sorting and pagination of the ticket list.
// The server runs this for GET /api/tickets and the demo mode runs the very same code
// in the browser, so both modes always return the same results.
import { AGENTS, CATEGORIES, MAX_PAGE_SIZE, PRIORITIES, SLA_STATES, STATUSES, agentName } from './constants.js';
import { computeSla } from './sla.js';

export const SORTS = ['created', 'updated', 'priority', 'sla', 'title'];

// Lists (status, priority...) are kept as comma-separated text, e.g. "open,in_progress",
// because that is how they travel in a URL.
export const DEFAULT_QUERY = {
  q: '',
  status: '',
  priority: '',
  category: '',
  assignee: '', // '' = anyone, 'unassigned', or an agent id
  sla: '',
  sort: '-created', // a leading "-" means descending
  page: 1,
  pageSize: 10,
};

const LIST_FILTERS = { status: STATUSES, priority: PRIORITIES, category: CATEGORIES, sla: SLA_STATES };

// Reads query parameters (URLSearchParams or a plain object) into a clean query.
// Invalid values are reported in errors and replaced by the default.
export function parseQuery(params = {}) {
  const get = (name) => {
    const value = params instanceof URLSearchParams ? params.get(name) : params[name];
    return value === undefined || value === null ? '' : String(value).trim();
  };
  const query = { ...DEFAULT_QUERY };
  const errors = {};

  query.q = get('q').slice(0, 100);

  for (const [name, allowed] of Object.entries(LIST_FILTERS)) {
    const values = get(name).split(',').filter(Boolean);
    const unknown = values.filter((v) => !allowed.includes(v));
    if (unknown.length) errors[name] = `Unknown ${name}: ${unknown.join(', ')}`;
    else query[name] = values.join(',');
  }

  const assignee = get('assignee');
  if (assignee && assignee !== 'unassigned' && !AGENTS.some((a) => a.id === assignee)) {
    errors.assignee = `Unknown assignee: ${assignee}`;
  } else query.assignee = assignee;

  const sort = get('sort');
  if (sort) {
    if (SORTS.includes(sort.replace(/^-/, ''))) query.sort = sort;
    else errors.sort = `Sort must be one of: ${SORTS.join(', ')} (prefix "-" for descending)`;
  }

  for (const [name, max] of [['page', Infinity], ['pageSize', MAX_PAGE_SIZE]]) {
    const text = get(name);
    if (!text) continue;
    const number = Number(text);
    if (Number.isInteger(number) && number >= 1 && number <= max) query[name] = number;
    else errors[name] = `${name} must be a whole number from 1${max === Infinity ? '' : ` to ${max}`}`;
  }

  return { query, errors };
}

// The opposite of parseQuery: only values that differ from the default, so URLs stay short.
export function queryToParams(query) {
  const params = new URLSearchParams();
  for (const [name, fallback] of Object.entries(DEFAULT_QUERY)) {
    const value = query[name];
    if (value !== undefined && value !== '' && value !== fallback) params.set(name, String(value));
  }
  return params;
}

// Lowercase and without accents, so "gomez" finds "Gómez".
const normalize = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function matchesSearch(ticket, words) {
  if (words.length === 0) return true;
  const haystack = normalize(
    [`#${ticket.id}`, ticket.title, ticket.description, ticket.requester, ticket.category,
      agentName(ticket.assignee) ?? ''].join(' ')
  );
  return words.every((word) => haystack.includes(word)); // every word must appear somewhere
}

export function filterTickets(tickets, query, now = Date.now()) {
  const list = (text) => (text ? text.split(',') : []);
  const status = list(query.status);
  const priority = list(query.priority);
  const category = list(query.category);
  const sla = list(query.sla);
  const words = normalize(query.q || '').split(/\s+/).filter(Boolean);

  return tickets.filter((t) =>
    !t.deletedAt &&
    (!status.length || status.includes(t.status)) &&
    (!priority.length || priority.includes(t.priority)) &&
    (!category.length || category.includes(t.category)) &&
    (!query.assignee || (query.assignee === 'unassigned' ? !t.assignee : t.assignee === query.assignee)) &&
    (!sla.length || sla.includes(computeSla(t, now).state)) &&
    matchesSearch(t, words)
  );
}

const PRIORITY_WEIGHT = { urgent: 4, high: 3, medium: 2, low: 1 };

// Returns a compare function for Array.sort.
function comparator(sort, now) {
  const descending = sort.startsWith('-');
  const field = sort.replace(/^-/, '');
  const value = {
    created: (t) => Date.parse(t.createdAt),
    updated: (t) => Date.parse(t.updatedAt),
    priority: (t) => PRIORITY_WEIGHT[t.priority],
    // Next deadline first; resolved tickets have no deadline and always go last.
    sla: (t) => computeSla(t, now).nextDueAt ?? Infinity,
    title: (t) => t.title.toLowerCase(),
  }[field];

  return (a, b) => {
    const x = value(a);
    const y = value(b);
    let result = typeof x === 'string' ? x.localeCompare(y) : x === y ? 0 : x < y ? -1 : 1;
    if (descending) result = -result;
    return result || b.id - a.id; // same value: newest ticket first, so the order is stable
  };
}

export function sortTickets(tickets, sort = DEFAULT_QUERY.sort, now = Date.now()) {
  return [...tickets].sort(comparator(sort, now));
}

// Filter + sort + cut one page. Returns the page and the numbers the UI needs.
export function runQuery(tickets, query, now = Date.now()) {
  const sorted = sortTickets(filterTickets(tickets, query, now), query.sort, now);
  const pageSize = query.pageSize;
  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = (query.page - 1) * pageSize;
  return { items: sorted.slice(start, start + pageSize), total, page: query.page, pageSize, pageCount };
}
