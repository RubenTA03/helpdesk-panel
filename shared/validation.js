// Input validation shared by the server and the browser.
// The forms use it to show inline errors before sending; the server uses it again,
// because it must never trust what arrives over the network.
import { AGENTS, CATEGORIES, LIMITS, PRIORITIES, STATUSES } from './constants.js';

const EDITABLE = ['title', 'description', 'requester', 'category', 'priority', 'status', 'assignee'];

// Each checker returns [cleanValue, errorMessage]. errorMessage is '' when the value is fine.
const checkers = {
  title: (value) => checkText(value, 'Title', LIMITS.title),
  requester: (value) => checkText(value, 'Requester', LIMITS.requester),
  description: (value) => checkText(value, 'Description', { min: 0, max: LIMITS.description.max }),
  category: (value) => checkChoice(value, CATEGORIES, 'Choose a category'),
  priority: (value) => checkChoice(value, PRIORITIES, 'Choose a priority'),
  status: (value) => checkChoice(value, STATUSES, 'Choose a status'),
  assignee: (value) => {
    if (value === undefined || value === null || value === '') return [null, '']; // unassigned
    return checkChoice(value, AGENTS.map((a) => a.id), 'Unknown agent');
  },
};

function checkText(value = '', label, { min = 0, max }) {
  if (value === null) value = '';
  if (typeof value !== 'string') return [value, `${label} must be text`];
  const clean = value.trim();
  if (min > 0 && clean.length === 0) return [clean, `${label} is required`];
  if (clean.length < min) return [clean, `${label} needs at least ${min} characters`];
  if (clean.length > max) return [clean, `${label} can have at most ${max} characters`];
  return [clean, ''];
}

function checkChoice(value, allowed, message) {
  return allowed.includes(value) ? [value, ''] : [value, message];
}

// Validates a whole new ticket. Returns { value, errors }; errors is {} when all is fine.
export function validateNewTicket(input = {}) {
  const value = {};
  const errors = {};
  for (const field of ['title', 'requester', 'category', 'priority', 'description', 'assignee']) {
    const [clean, error] = checkers[field](input[field]);
    value[field] = clean;
    if (error) errors[field] = error;
  }
  return { value, errors };
}

// Validates a partial update: only the fields that are sent are checked.
export function validateChanges(input = {}) {
  const value = {};
  const errors = {};
  const keys = Object.keys(input);
  if (keys.length === 0) errors._ = 'Nothing to update';
  for (const field of keys) {
    if (!EDITABLE.includes(field)) {
      // defineProperty, not errors[field] = ...: a field called "__proto__" would otherwise
      // change the object's prototype instead of being reported (prototype pollution).
      Object.defineProperty(errors, field, { value: `Unknown field "${field}"`, enumerable: true, writable: true, configurable: true });
      continue;
    }
    const [clean, error] = checkers[field](input[field]);
    value[field] = clean;
    if (error) errors[field] = error;
  }
  return { value, errors };
}

export function validateNote(text) {
  const [clean, error] = checkText(text, 'Note', { min: 1, max: LIMITS.note.max });
  return { value: clean, errors: error ? { text: error } : {} };
}

// The person making a change: an agent id, or null when unknown (the change is shown as "System").
export function validateActor(actor) {
  if (actor === null || actor === undefined || actor === '') return { value: null, errors: {} };
  return AGENTS.some((a) => a.id === actor)
    ? { value: actor, errors: {} }
    : { value: null, errors: { actor: 'Unknown agent' } };
}

export const isValid = (errors) => Object.keys(errors).length === 0;
