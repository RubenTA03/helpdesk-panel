// The ticket's history (audit trail), newest first.
import { agentName } from '../../../shared/constants.js';
import { formatDateTime, timeAgo } from '../lib/format.js';
import { useNow } from '../hooks/useNow.js';
import { useT } from '../i18n/I18n.jsx';
import { Avatar } from './Badges.jsx';

// One readable sentence per entry, e.g. "changed priority from Medium to High".
function describe(entry, t) {
  const show = (field, value) => {
    if (field === 'assignee') return agentName(value) ?? t('assignee.unassigned');
    if (field === 'category') return t(`cat.${value}`);
    return t(`label.${value}`) === `label.${value}` ? value : t(`label.${value}`);
  };
  switch (entry.type) {
    case 'created': return t('act.created');
    case 'note': return t('act.note');
    case 'deleted': return t('act.deleted');
    case 'restored': return t('act.restored');
    case 'change':
      if (entry.field === 'description') return t('act.description');
      if (entry.field === 'assignee') {
        if (!entry.to) return t('act.unassigned', { name: show('assignee', entry.from) });
        if (entry.to === entry.actor) return t('act.took');
        return t('act.assigned', { name: show('assignee', entry.to) });
      }
      return t('act.changed', {
        field: `field.${entry.field}` in { ...FIELD_KEYS } ? t(`field.${entry.field}`) : entry.field,
        from: show(entry.field, entry.from), to: show(entry.field, entry.to),
      });
    default: return entry.type;
  }
}

const FIELD_KEYS = Object.fromEntries(['title', 'requester', 'category', 'priority', 'status', 'assignee', 'description'].map((f) => [`field.${f}`, true]));

export default function ActivityList({ activity }) {
  const t = useT();
  const now = useNow();
  const entries = [...activity].reverse();

  return (
    <ol className="activity">
      {entries.map((entry) => (
        <li key={entry.id} className={`activity-item type-${entry.type}`}>
          <Avatar agentId={entry.actor} />
          <div>
            <p>
              <strong>{agentName(entry.actor) ?? t('actor.system')}</strong> {describe(entry, t)}
              {' · '}
              <time dateTime={entry.at} title={formatDateTime(entry.at)}>{timeAgo(entry.at, now)}</time>
            </p>
            {entry.type === 'note' && <p className="note-text">{entry.text}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
