// Horizontal bars for one series (e.g. active tickets per category).
// Plain HTML and CSS: the bar width is a percentage of the largest value.
// Every row is a button when onSelect is given, so the chart doubles as a filter.
import { useT } from '../../i18n/I18n.jsx';

export default function BarList({ items, onSelect, label }) {
  const t = useT();
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="bar-list" aria-label={label}>
      {items.map((item) => {
        const content = (
          <>
            <span className="bar-label">{item.label}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ width: `${(item.value / max) * 100}%` }} />
            </span>
            <span className="bar-value">{item.value}</span>
          </>
        );
        return (
          <li key={item.key}>
            {onSelect ? (
              <button type="button" className="bar-row" onClick={() => onSelect(item.key)}
                aria-label={t('dash.showThese', { label: item.label, value: item.value })}>
                {content}
              </button>
            ) : <div className="bar-row">{content}</div>}
          </li>
        );
      })}
    </ul>
  );
}
