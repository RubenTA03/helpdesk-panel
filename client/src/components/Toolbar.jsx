// Search, quick filters, filter menus, sorting and CSV export for the list and the board.
// Every change goes to the URL (through onChange), and the list reloads from there.
import { useEffect, useRef, useState } from 'react';
import { AGENTS, CATEGORIES, PRIORITIES, STATUSES } from '../../../shared/constants.js';
import { useT } from '../i18n/I18n.jsx';
import { categoryName, t as translate } from '../i18n/translate.js';
import { DEFAULT_QUERY } from '../../../shared/query.js';

const ATTENTION = 'at_risk,overdue';
const FILTER_KEYS = ['q', 'status', 'priority', 'category', 'assignee', 'sla'];

const SORT_OPTIONS = ['-created', 'created', '-updated', 'sla', '-priority', 'title'];

export default function Toolbar({ query, onChange, agentId, total, loading, onExport, searchRef, showSort = true, showStatus = true }) {
  const t = useT();
  // The search box keeps its own text and sends it after a short pause,
  // so the list is not reloaded on every key press.
  const [text, setText] = useState(query.q);
  const sent = useRef(query.q);

  useEffect(() => {
    // The query changed from outside (Clear filters, Back button): show it in the box.
    if (query.q !== sent.current) {
      sent.current = query.q;
      setText(query.q);
    }
  }, [query.q]);

  useEffect(() => {
    if (text === sent.current) return undefined;
    const timer = setTimeout(() => {
      sent.current = text;
      onChange({ q: text, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [text, onChange]);

  const set = (patch) => onChange({ ...patch, page: 1 }); // a new filter always starts at page 1
  const filtered = FILTER_KEYS.some((key) => query[key] !== DEFAULT_QUERY[key]);

  // Quick filters: shortcuts for the questions an agent asks most often.
  const chips = [
    { id: 'all', label: t('chip.all'), active: !filtered, apply: () => clearAll() },
    { id: 'mine', label: t('chip.mine'), active: query.assignee === agentId, apply: () => set({ assignee: query.assignee === agentId ? '' : agentId }) },
    { id: 'unassigned', label: t('chip.unassigned'), active: query.assignee === 'unassigned', apply: () => set({ assignee: query.assignee === 'unassigned' ? '' : 'unassigned' }) },
    { id: 'attention', label: t('chip.attention'), active: query.sla === ATTENTION, apply: () => set({ sla: query.sla === ATTENTION ? '' : ATTENTION }) },
  ];

  function clearAll() {
    sent.current = '';
    setText('');
    set(Object.fromEntries(FILTER_KEYS.map((key) => [key, DEFAULT_QUERY[key]])));
  }

  return (
    <section className="toolbar" aria-label={t('toolbar.label')}>
      <div className="toolbar-row">
        <div className="search">
          <label htmlFor="search" className="sr-only">{t('toolbar.searchLabel')}</label>
          <input id="search" ref={searchRef} type="search" value={text} onChange={(e) => setText(e.target.value)}
            placeholder={t('toolbar.searchPlaceholder')} aria-keyshortcuts="/" autoComplete="off" />
          <kbd aria-hidden="true">/</kbd>
        </div>
        <div className="chips" role="group" aria-label={t('toolbar.quick')}>
          {chips.map((chip) => (
            <button key={chip.id} type="button" className="chip" aria-pressed={chip.active} onClick={chip.apply}>
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar-row filters">
        {showStatus && (
          <FilterSelect label={t('filter.status')} value={query.status} onChange={(status) => set({ status })}
            options={STATUSES.map((s) => [s, t(`label.${s}`)])} />
        )}
        <FilterSelect label={t('filter.priority')} value={query.priority} onChange={(priority) => set({ priority })}
          options={PRIORITIES.map((p) => [p, t(`label.${p}`)])} />
        <FilterSelect label={t('filter.category')} value={query.category} onChange={(category) => set({ category })}
          options={CATEGORIES.map((c) => [c, categoryName(c)])} />
        <FilterSelect label={t('filter.assignee')} value={query.assignee} onChange={(assignee) => set({ assignee })} allLabel={t('filter.anyone')}
          options={[['unassigned', t('assignee.unassigned')], ...AGENTS.map((a) => [a.id, a.name])]} />
        <FilterSelect label={t('filter.sla')} value={query.sla} onChange={(sla) => set({ sla })}
          options={[['on_track', t('label.on_track')], ['at_risk', t('label.at_risk')], ['overdue', t('label.overdue')],
            [ATTENTION, t('sla.attentionOption')], ['met', t('label.met')], ['breached', t('label.breached')]]} />
        {showSort && (
          <label className="filter">
            <span>{t('filter.sort')}</span>
            <select value={query.sort} onChange={(e) => onChange({ sort: e.target.value, page: 1 })}>
              {SORT_OPTIONS.map((value) => <option key={value} value={value}>{t(`sort.${value}`)}</option>)}
              {!SORT_OPTIONS.includes(query.sort) && <option value={query.sort}>{t('sort.custom')}</option>}
            </select>
          </label>
        )}
      </div>

      <div className="toolbar-row summary-row">
        <p className="result-count" role="status" aria-live="polite">
          {loading ? t('toolbar.loading') : t(filtered ? 'toolbar.countFiltered' : 'toolbar.count', { count: total })}
        </p>
        <div className="toolbar-actions">
          {filtered && <button type="button" className="btn link" onClick={clearAll}>{t('toolbar.clear')}</button>}
          {onExport && <button type="button" className="btn" onClick={onExport} disabled={!total}>{t('toolbar.export')}</button>}
        </div>
      </div>
    </section>
  );
}

// A <select> for one filter. "All" means no filter.
// A combined value that came from a link (e.g. "open,resolved") gets its own option, so nothing is lost.
function FilterSelect({ label, value, onChange, options, allLabel = translate('filter.all') }) {
  const known = value === '' || options.some(([v]) => v === value);
  return (
    <label className="filter">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{allLabel}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        {!known && <option value={value}>{value.split(',').map((v) => (translate(`label.${v}`) === `label.${v}` ? v : translate(`label.${v}`))).join(translate('filter.or'))}</option>}
      </select>
    </label>
  );
}
