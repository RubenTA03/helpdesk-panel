// SLA (service level agreement) maths. Pure functions: same input, same output,
// so they are easy to test and the server and the browser give the same answer.
import { SLA_POLICY, AT_RISK_SHARE } from './constants.js';

export const HOUR = 60 * 60 * 1000;

// Checks one target (response or resolution).
// doneAt is when the target was reached, or null if it is still pending.
export function checkTarget(startIso, hours, doneAt, now) {
  const start = Date.parse(startIso);
  const dueAt = start + hours * HOUR;

  if (doneAt) {
    const done = Date.parse(doneAt);
    return { dueAt, doneAt: done, state: done <= dueAt ? 'met' : 'breached', remaining: dueAt - done };
  }

  const remaining = dueAt - now;
  let state = 'on_track';
  if (remaining < 0) state = 'overdue';
  else if (remaining <= hours * HOUR * AT_RISK_SHARE) state = 'at_risk';
  return { dueAt, doneAt: null, state, remaining };
}

// Order used to pick the "worst" state of an open ticket.
const SEVERITY = { overdue: 2, at_risk: 1, on_track: 0 };

// Full SLA picture of a ticket at a given moment (now is a number in milliseconds).
export function computeSla(ticket, now = Date.now()) {
  const policy = SLA_POLICY[ticket.priority];
  const response = checkTarget(ticket.createdAt, policy.response, ticket.firstResponseAt, now);
  // Only a resolved ticket has met its resolution target (a reopened one is pending again).
  const resolvedAt = ticket.status === 'resolved' ? ticket.resolvedAt : null;
  const resolution = checkTarget(ticket.createdAt, policy.resolution, resolvedAt, now);

  // A resolved ticket is judged on its resolution target only.
  if (ticket.status === 'resolved') {
    return { response, resolution, state: resolution.state, nextDueAt: null };
  }

  // An open ticket takes the worst state of the targets still pending.
  const pending = [resolution, response].filter((target) => target.doneAt === null);
  const worst = pending.reduce((a, b) => (SEVERITY[b.state] > SEVERITY[a.state] ? b : a));
  const nextDueAt = Math.min(...pending.map((target) => target.dueAt));
  return { response, resolution, state: worst.state, nextDueAt };
}
