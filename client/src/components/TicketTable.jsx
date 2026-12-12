// The ticket list as a table. Column headers sort the list; the title opens the ticket.
// On narrow screens the CSS turns every row into a card (see .ticket-table in styles.css).
import { timeAgo } from '../lib/format.js';
import { useNow } from '../hooks/useNow.js';
import { useT } from '../i18n/I18n.jsx';
import { categoryName } from '../i18n/translate.js';
import { Assignee, PriorityBadge, SlaBadge, StatusBadge } from './Badges.jsx';

const COLUMNS = [
  { id: 'id' },
  { id: 'title', sort: 'title', first: 'title' },
  { id: 'status' },
  { id: 'priority', sort: 'priority', first: '-priority' },
  { id: 'sla', sort: 'sla', first: 'sla' },
  { id: 'assignee' },
  { id: 'updated', sort: 'updated', first: '-updated' },
];

export default function TicketTable({ tickets, sort, onSort, onOpen }) {
  const t = useT();
  const now = useNow();
  const field = sort.replace(/^-/, '');
  const descending = sort.startsWith('-');

  // Clicking the sorted column flips the direction; another column starts with its most useful order.
  const nextSort = (column) => (field === column.sort ? (descending ? column.sort : `-${column.sort}`) : column.first);

  return (
    <div className="table-wrap">
      <table className="ticket-table">
        <caption className="sr-only">{t('table.caption')}</caption>
        <thead>
          <tr>
            {COLUMNS.map((column) => {
              const active = column.sort && field === column.sort;
              return (
                <th key={column.id} scope="col" className={`col-${column.id}`}
                  aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}>
                  {column.sort ? (
                    <button type="button" className="sort-btn" onClick={() => onSort(nextSort(column))}>
                      {t(`table.${column.id}`)}
                      <span className="sort-arrow" aria-hidden="true">{active ? (descending ? '↓' : '↑') : '↕'}</span>
                    </button>
                  ) : t(`table.${column.id}`)}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {tickets.map((k) => (
            <tr key={k.id}>
              <td className="col-id">#{k.id}</td>
              <td className="col-title">
                <button type="button" className="title-btn" onClick={() => onOpen(k.id)}>{k.title}</button>
                <span className="muted small">{k.requester} · {categoryName(k.category)}</span>
              </td>
              <td className="col-status" data-label={t('table.status')}><StatusBadge status={k.status} /></td>
              <td className="col-priority" data-label={t('table.priority')}><PriorityBadge priority={k.priority} /></td>
              <td className="col-sla" data-label={t('table.sla')}><SlaBadge ticket={k} compact /></td>
              <td className="col-assignee" data-label={t('table.assignee')}><Assignee agentId={k.assignee} /></td>
              <td className="col-updated muted" data-label={t('table.updated')}>
                <time dateTime={k.updatedAt}>{timeAgo(k.updatedAt, now)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
