// CSV export. Spreadsheet programs open this file directly.
import { LABELS, agentName } from './constants.js';
import { computeSla } from './sla.js';

const COLUMNS = [
  ['ID', (t) => t.id],
  ['Title', (t) => t.title],
  ['Status', (t) => LABELS[t.status]],
  ['Priority', (t) => LABELS[t.priority]],
  ['Category', (t) => t.category],
  ['Requester', (t) => t.requester],
  ['Assignee', (t) => agentName(t.assignee) ?? 'Unassigned'],
  ['Created', (t) => t.createdAt],
  ['Updated', (t) => t.updatedAt],
  ['First response', (t) => t.firstResponseAt ?? ''],
  ['Resolved', (t) => t.resolvedAt ?? ''],
  ['SLA', (t, sla) => LABELS[sla.state]],
  ['Resolution due', (t, sla) => new Date(sla.resolution.dueAt).toISOString()],
];

// Quotes a cell when needed, and neutralises text that a spreadsheet would run as a formula
// (a cell starting with "=" could be dangerous when the file is opened: "CSV injection").
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(tickets, now = Date.now()) {
  const header = COLUMNS.map(([name]) => name).join(',');
  const rows = tickets.map((t) => {
    const sla = computeSla(t, now);
    return COLUMNS.map(([, get]) => csvCell(get(t, sla))).join(',');
  });
  // ﻿ tells Excel the file is UTF-8, so accents display correctly.
  return '﻿' + [header, ...rows].join('\r\n') + '\r\n';
}
