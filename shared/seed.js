// Turns seed.json into realistic tickets with a full history.
// Times in the seed are relative ("created 20 hours ago, first answered 1 hour later"),
// so the demo always looks fresh. The history is built with the same functions the app
// uses, so seeded tickets follow exactly the same rules as real ones.
import { applyChanges, addNote, createTicket } from './tickets.js';
import { HOUR } from './sla.js';

export function buildSeedTickets(entries, now = Date.now()) {
  // Oldest first, so the newest ticket gets the highest id.
  const ordered = [...entries].sort((a, b) => b.hoursAgo - a.hoursAgo);

  return ordered.map((entry, index) => {
    const created = now - entry.hoursAgo * HOUR;
    const at = (hoursAfter) => new Date(created + hoursAfter * HOUR).toISOString();
    const agent = entry.assignee;

    // Every event: when it happened (hours after creation) and what it does.
    const events = [];
    if (agent) events.push([0.05, (t, when) => applyChanges(t, { assignee: agent }, { actor: agent, at: when })]);
    if (entry.status !== 'open') {
      events.push([entry.respondedAfter, (t, when) => applyChanges(t, { status: 'in_progress' }, { actor: agent, at: when })]);
    }
    if (entry.status === 'resolved') {
      events.push([entry.resolvedAfter, (t, when) => applyChanges(t, { status: 'resolved' }, { actor: agent, at: when })]);
    }
    for (const note of entry.notes ?? []) {
      events.push([note.after, (t, when) => addNote(t, note.text, { actor: agent, at: when })]);
    }
    events.sort((a, b) => a[0] - b[0]);

    let ticket = createTicket(
      { title: entry.title, description: entry.description, requester: entry.requester,
        category: entry.category, priority: entry.priority, assignee: null },
      { id: index + 1, actor: null, at: at(0) }
    );
    for (const [hoursAfter, run] of events) ticket = run(ticket, at(hoursAfter));
    return ticket;
  });
}
