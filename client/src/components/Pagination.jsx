// Page navigation under the list, plus how many tickets per page.
import { PAGE_SIZES } from '../../../shared/constants.js';
import { useT } from '../i18n/I18n.jsx';

export default function Pagination({ page, pageCount, pageSize, total, onChange }) {
  const t = useT();
  const first = total ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, total);
  return (
    <nav className="pagination" aria-label={t('page.label')}>
      <p className="muted small">{t('page.showing', { first, last, total })}</p>
      <div className="pager">
        <button type="button" className="btn small" disabled={page <= 1} onClick={() => onChange({ page: page - 1 })}>
          <span aria-hidden="true">‹</span> {t('page.previous')}
        </button>
        <span className="page-info" aria-current="page">{t('page.info', { page, pageCount })}</span>
        <button type="button" className="btn small" disabled={page >= pageCount} onClick={() => onChange({ page: page + 1 })}>
          {t('page.next')} <span aria-hidden="true">›</span>
        </button>
      </div>
      <label className="inline-field small">
        <span>{t('page.perPage')}</span>
        <select value={pageSize} onChange={(e) => onChange({ pageSize: Number(e.target.value), page: 1 })}>
          {[...new Set([...PAGE_SIZES, pageSize])].sort((a, b) => a - b).map((size) => <option key={size}>{size}</option>)}
        </select>
      </label>
    </nav>
  );
}
