// Tickets created and resolved per day, drawn as paired bars in plain SVG.
// Two series, so it has a legend; the same numbers are available as a table below it.
import { useState } from 'react';
import { useT } from '../../i18n/I18n.jsx';
import { getLang } from '../../i18n/translate.js';

const WIDTH = 640;
const HEIGHT = 200;
const PAD = { top: 12, right: 8, bottom: 24, left: 28 };
const SERIES = [
  { key: 'created', className: 'series-1' },
  { key: 'resolved', className: 'series-2' },
];

const dayLabel = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function TrendChart({ trend }) {
  const t = useT();
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...trend.flatMap((d) => [d.created, d.resolved]));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / trend.length;
  const barW = Math.max(3, Math.min(14, slot / 2 - 3));
  const y = (value) => PAD.top + plotH - (value / top) * plotH;

  return (
    <figure className="trend">
      <ul className="legend">
        {SERIES.map((s) => <li key={s.key}><span className={`swatch ${s.className}`} aria-hidden="true" />{t(`trend.${s.key}`)}</li>)}
      </ul>
      <div className="trend-plot">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={t('trend.label')}>
          {ticks.map((tick) => (
            <g key={tick} className="grid">
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} />
              <text x={PAD.left - 6} y={y(tick)} dy="0.32em" textAnchor="end">{tick}</text>
            </g>
          ))}
          {trend.map((day, i) => {
            const x = PAD.left + i * slot + slot / 2;
            return (
              <g key={day.date} className={hover === i ? 'day hovered' : 'day'}>
                {SERIES.map((s, j) => {
                  const value = day[s.key];
                  const h = Math.max(0, plotH - (y(value) - PAD.top));
                  // the two bars sit side by side with a 2px gap between them
                  const bx = j === 0 ? x - barW - 1 : x + 1;
                  return value > 0 && (
                    <path key={s.key} className={`bar ${s.className}`} d={roundedTop(bx, y(value), barW, h, Math.min(4, barW / 2))} />
                  );
                })}
                {(i % 2 === 1 || trend.length <= 7) && (
                  <text className="axis-label" x={x} y={HEIGHT - 6} textAnchor="middle">{dayLabel(day.date)}</text>
                )}
                {/* invisible, wider than the bars: easier to hover */}
                <rect className="hit" x={x - slot / 2} y={PAD.top} width={slot} height={plotH}
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
              </g>
            );
          })}
          <line className="baseline" x1={PAD.left} x2={WIDTH - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} />
        </svg>
        {hover !== null && (
          <div className="tooltip" style={{ left: `${((PAD.left + hover * slot + slot / 2) / WIDTH) * 100}%` }} aria-hidden="true">
            <strong>{dayLabel(trend[hover].date)}</strong>
            {SERIES.map((s) => (
              <span key={s.key}><span className={`swatch ${s.className}`} />{t(`trend.${s.key}`)}: {trend[hover][s.key]}</span>
            ))}
          </div>
        )}
      </div>
      <details className="table-fallback">
        <summary>{t('trend.showTable')}</summary>
        <table>
          <thead><tr><th scope="col">{t('trend.day')}</th><th scope="col">{t('trend.created')}</th><th scope="col">{t('trend.resolved')}</th></tr></thead>
          <tbody>
            {trend.map((d) => <tr key={d.date}><th scope="row">{dayLabel(d.date)}</th><td>{d.created}</td><td>{d.resolved}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

// Rectangle with rounded top corners only (the bottom sits flat on the baseline).
function roundedTop(x, y, w, h, r) {
  const radius = Math.min(r, h);
  return `M${x},${y + h} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + w - radius} Q${x + w},${y} ${x + w},${y + radius} V${y + h} Z`;
}

// 0 and up to 4 round steps that cover the maximum (e.g. max 7 -> 0, 2, 4, 6, 8).
function niceTicks(max) {
  const step = [1, 2, 5, 10, 20, 50].find((s) => max / s <= 4) ?? 100;
  const count = Math.ceil(max / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}
