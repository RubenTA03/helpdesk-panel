// Values shared by the server and the browser, so both sides agree on the rules.

export const CATEGORIES = ['Hardware', 'Software', 'Network', 'Accounts', 'Email'];

// Order matters: it is the display order (most urgent first).
export const PRIORITIES = ['urgent', 'high', 'medium', 'low'];

export const STATUSES = ['open', 'in_progress', 'resolved'];

// The support team. There is no login: the user picks who they are "acting as".
export const AGENTS = [
  { id: 'alex', name: 'Alex Morgan', email: 'alex.morgan@example.com' },
  { id: 'sam', name: 'Sam Patel', email: 'sam.patel@example.com' },
  { id: 'jordan', name: 'Jordan Reyes', email: 'jordan.reyes@example.com' },
  { id: 'casey', name: 'Casey Novak', email: 'casey.novak@example.com' },
];

// Service level targets, in hours from the moment the ticket was created.
// response   = time until an agent first acts on the ticket (a note or a status change)
// resolution = time until the ticket is resolved
export const SLA_POLICY = {
  urgent: { response: 1, resolution: 4 },
  high: { response: 4, resolution: 24 },
  medium: { response: 8, resolution: 72 },
  low: { response: 24, resolution: 120 },
};

// A target is "at risk" when less than this share of its time window is left.
export const AT_RISK_SHARE = 0.25;

export const SLA_STATES = ['on_track', 'at_risk', 'overdue', 'met', 'breached'];

export const LIMITS = {
  title: { min: 3, max: 120 },
  requester: { min: 2, max: 80 },
  description: { max: 2000 },
  note: { max: 1000 },
};

export const PAGE_SIZES = [10, 20, 50];
export const MAX_PAGE_SIZE = 100;

export const LABELS = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  on_track: 'On track',
  at_risk: 'At risk',
  overdue: 'Overdue',
  met: 'SLA met',
  breached: 'SLA breached',
};

export const agentName = (id) => AGENTS.find((a) => a.id === id)?.name ?? null;
