// What happens to a ticket when it is created or changed.
// Every change is written to the ticket's activity list (the audit trail),
// so anyone can see who did what and when.
// These functions do not change the ticket they receive: they return a new one.

const TRACKED_FIELDS = ['status', 'priority', 'assignee', 'category', 'title', 'requester', 'description'];

function addActivity(ticket, entry, actor, at) {
  return { ...ticket, activity: [...ticket.activity, { id: ticket.activity.length + 1, at, actor, ...entry }] };
}

// Builds a brand-new ticket from already validated input.
export function createTicket(input, { id, actor = null, at }) {
  const ticket = {
    id,
    title: input.title,
    description: input.description ?? '',
    requester: input.requester,
    category: input.category,
    priority: input.priority,
    status: 'open',
    assignee: input.assignee ?? null,
    createdAt: at,
    updatedAt: at,
    firstResponseAt: null, // first time an agent acted on the ticket (SLA response target)
    resolvedAt: null,
    deletedAt: null, // deleting only marks the ticket, so it can be restored ("undo")
    activity: [],
  };
  return addActivity(ticket, { type: 'created' }, actor, at);
}

// Applies already validated changes. Fields that do not really change are ignored,
// so saving a form without edits does not fill the history with noise.
export function applyChanges(ticket, changes, { actor = null, at }) {
  let next = ticket;
  for (const field of TRACKED_FIELDS) {
    if (!(field in changes) || changes[field] === ticket[field]) continue;
    // Long text is not copied into the history, only the fact that it changed.
    const entry = field === 'description'
      ? { type: 'change', field }
      : { type: 'change', field, from: ticket[field], to: changes[field] };
    next = addActivity({ ...next, [field]: changes[field] }, entry, actor, at);
  }
  if (next === ticket) return ticket; // nothing changed

  if (changes.status && changes.status !== ticket.status) {
    // Resolving stops the clock; reopening starts it again.
    next.resolvedAt = changes.status === 'resolved' ? at : null;
    // A status change by an agent counts as the first response.
    if (actor && !next.firstResponseAt) next.firstResponseAt = at;
  }
  next.updatedAt = at;
  return next;
}

export function addNote(ticket, text, { actor = null, at }) {
  const next = addActivity(ticket, { type: 'note', text }, actor, at);
  if (actor && !next.firstResponseAt) next.firstResponseAt = at;
  next.updatedAt = at;
  return next;
}

export function markDeleted(ticket, { actor = null, at }) {
  return { ...addActivity(ticket, { type: 'deleted' }, actor, at), deletedAt: at, updatedAt: at };
}

export function markRestored(ticket, { actor = null, at }) {
  return { ...addActivity(ticket, { type: 'restored' }, actor, at), deletedAt: null, updatedAt: at };
}

// Next free id. Deleted tickets keep their id, so ids are never reused.
export const nextId = (tickets) => Math.max(0, ...tickets.map((t) => t.id)) + 1;
