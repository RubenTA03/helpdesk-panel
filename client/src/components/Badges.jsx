// Small labels used across the app. Colour is never the only signal: each badge has text.
import { agentName } from '../../../shared/constants.js';
import { computeSla } from '../../../shared/sla.js';
import { describeTarget } from '../lib/format.js';
import { useNow } from '../hooks/useNow.js';
import { useT } from '../i18n/I18n.jsx';

export const StatusBadge = ({ status }) => {
  const t = useT();
  return <span className={`badge status-${status}`}>{t(`label.${status}`)}</span>;
};

export const PriorityBadge = ({ priority }) => {
  const t = useT();
  return (
    <span className={`badge priority-${priority}`}>
      <span className="dot" aria-hidden="true" />
      {t(`label.${priority}`)}
    </span>
  );
};

// Shows the SLA state and the countdown to the next deadline, e.g. "At risk · Due in 40 min".
export function SlaBadge({ ticket, compact = false }) {
  const t = useT();
  const now = useNow();
  const sla = computeSla(ticket, now);
  const resolved = ticket.status === 'resolved';
  // For an open ticket, talk about the closest deadline (first response or resolution).
  const target = !resolved && sla.response.dueAt === sla.nextDueAt ? sla.response : sla.resolution;
  const which = t(target === sla.response ? 'sla.response' : 'sla.resolution');
  const detail = describeTarget(target, now);
  const state = t(`label.${sla.state}`);
  let text = `${state} · ${detail}`;
  if (resolved) text = state;
  else if (compact) text = <><span className="sr-only">{state}: </span>{detail}</>;

  return (
    <span className={`sla sla-${sla.state}`} title={t('sla.titleText', { state, which, detail })}>
      <span className="sla-icon" aria-hidden="true">{ICONS[sla.state]}</span>
      {text}
    </span>
  );
}

const ICONS = { on_track: '●', at_risk: '▲', overdue: '!', met: '✓', breached: '✕' };

// Circle with initials. The full name is in the text next to it or in the label.
export function Avatar({ agentId }) {
  const name = agentName(agentId);
  if (!name) return <span className="avatar empty" aria-hidden="true">–</span>;
  const initials = name.split(' ').map((part) => part[0]).join('');
  return <span className={`avatar agent-${agentId}`} aria-hidden="true">{initials}</span>;
}

export function Assignee({ agentId }) {
  const t = useT();
  return (
    <span className="assignee">
      <Avatar agentId={agentId} />
      <span className={agentId ? '' : 'muted'}>{agentName(agentId) ?? t('assignee.unassigned')}</span>
    </span>
  );
}
