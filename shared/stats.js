// Numbers for the dashboard, computed from the full ticket list.
import { AGENTS, CATEGORIES, PRIORITIES, STATUSES } from './constants.js';
import { computeSla } from './sla.js';

const DAY = 24 * 60 * 60 * 1000;

const countBy = (items, keys, keyOf) =>
  Object.fromEntries(keys.map((key) => [key, items.filter((item) => keyOf(item) === key).length]));

const average = (numbers) =>
  numbers.length ? Math.round(numbers.reduce((sum, n) => sum + n, 0) / numbers.length) : null;

// Share of targets met, from 0 to 1. null when there is nothing to measure yet.
const share = (met, total) => (total ? met / total : null);

export function computeStats(allTickets, now = Date.now(), days = 14) {
  const tickets = allTickets.filter((t) => !t.deletedAt);
  const active = tickets.filter((t) => t.status !== 'resolved');
  const resolved = tickets.filter((t) => t.status === 'resolved');
  const slaOf = new Map(tickets.map((t) => [t.id, computeSla(t, now)]));

  // Resolution compliance only counts finished tickets: an open one can still make it.
  const resolutionMet = resolved.filter((t) => slaOf.get(t.id).state === 'met').length;
  // Response compliance counts every ticket that already had its first response.
  const responded = tickets.filter((t) => t.firstResponseAt);
  const responseMet = responded.filter((t) => slaOf.get(t.id).response.state === 'met').length;

  // Tickets created and resolved per day, oldest day first (days in UTC, so server and browser agree).
  const today = Math.floor(now / DAY);
  const dayOf = (iso) => Math.floor(Date.parse(iso) / DAY);
  const trend = Array.from({ length: days }, (_, i) => {
    const day = today - (days - 1 - i);
    return {
      date: new Date(day * DAY).toISOString().slice(0, 10),
      created: tickets.filter((t) => dayOf(t.createdAt) === day).length,
      resolved: resolved.filter((t) => t.resolvedAt && dayOf(t.resolvedAt) === day).length,
    };
  });

  return {
    total: tickets.length,
    byStatus: countBy(tickets, STATUSES, (t) => t.status),
    // Priority and category describe the current workload, so they count active tickets only.
    activeByPriority: countBy(active, PRIORITIES, (t) => t.priority),
    activeByCategory: countBy(active, CATEGORIES, (t) => t.category),
    byCategory: countBy(tickets, CATEGORIES, (t) => t.category),
    workload: AGENTS.map((a) => ({ id: a.id, name: a.name, active: active.filter((t) => t.assignee === a.id).length })),
    unassigned: active.filter((t) => !t.assignee).length,
    sla: {
      onTrack: active.filter((t) => slaOf.get(t.id).state === 'on_track').length,
      atRisk: active.filter((t) => slaOf.get(t.id).state === 'at_risk').length,
      overdue: active.filter((t) => slaOf.get(t.id).state === 'overdue').length,
      resolutionMet,
      resolutionBreached: resolved.length - resolutionMet,
      resolutionCompliance: share(resolutionMet, resolved.length),
      responseCompliance: share(responseMet, responded.length),
    },
    avgResolutionMs: average(resolved.map((t) => Date.parse(t.resolvedAt) - Date.parse(t.createdAt))),
    avgFirstResponseMs: average(responded.map((t) => Date.parse(t.firstResponseAt) - Date.parse(t.createdAt))),
    trend,
  };
}
