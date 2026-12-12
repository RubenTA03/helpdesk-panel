// Shown when there is nothing to list, with a way out (clear filters, create a ticket...).
import { useT } from '../i18n/I18n.jsx';

export default function EmptyState({ title, children, action }) {
  return (
    <div className="empty-state">
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

// Grey placeholder rows while the first page loads, so the layout does not jump.
export function LoadingRows({ rows = 5 }) {
  const t = useT();
  return (
    <div className="skeleton" role="status" aria-label={t('list.loading')}>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton-row" />)}
    </div>
  );
}
