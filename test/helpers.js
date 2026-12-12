// Small helpers shared by the tests.
import { createTicket } from '../shared/tickets.js';

export const HOUR = 60 * 60 * 1000;
export const NOW = Date.parse('2026-03-10T12:00:00.000Z');
export const hoursAgo = (hours) => new Date(NOW - hours * HOUR).toISOString();

// A valid ticket created `ageHours` before NOW, with optional extra fields.
export function makeTicket(id, { ageHours = 1, ...fields } = {}) {
  const base = createTicket(
    { title: `Ticket ${id}`, requester: 'Test User', category: 'Software', priority: 'medium', description: '' },
    { id, actor: null, at: hoursAgo(ageHours) }
  );
  return { ...base, ...fields };
}
