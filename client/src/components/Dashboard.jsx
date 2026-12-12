// Overview of the queue: key numbers, SLA compliance, where the work is, and the last 14 days.
// Clicking a bar opens the list filtered by that value.
import { CATEGORIES, PRIORITIES } from '../../../shared/constants.js';
import { formatDuration } from '../lib/format.js';
import BarList from './charts/BarList.jsx';
import Meter from './charts/Meter.jsx';
import CountUp from './charts/CountUp.jsx';
import TrendChart from './charts/TrendChart.jsx';
import EmptyState from './EmptyState.jsx';
import { useT } from '../i18n/I18n.jsx';
import { categoryName, translateError } from '../i18n/translate.js';

export default function Dashboard({ stats, error, onDrill }) {
  const t = useT();
  if (error && !stats) return <EmptyState title={t('dash.loadError')}>{translateError(error.message)}</EmptyState>;
  if (!stats) return <p className="loading" role="status">{t('dash.loading')}</p>;

  const active = stats.byStatus.open + stats.byStatus.in_progress;
  const { sla } = stats;
  const resolvedCount = sla.resolutionMet + sla.resolutionBreached;
  const duration = (ms) => (ms === null ? '–' : formatDuration(ms));

  // Status colours always come with an icon and a word, never colour alone.
  const tiles = [
    { id: 'active', label: t('dash.active'), value: active, note: t('dash.activeNote', { open: stats.byStatus.open, progress: stats.byStatus.in_progress }) },
    { id: 'unassigned', label: t('dash.unassigned'), value: stats.unassigned, note: t('dash.unassignedNote'), drill: { assignee: 'unassigned', status: 'open,in_progress' } },
    { id: 'overdue', label: t('dash.overdue'), value: sla.overdue, note: t('dash.overdueNote'), tone: 'overdue', icon: '!', drill: { sla: 'overdue' } },
    { id: 'atrisk', label: t('dash.atRisk'), value: sla.atRisk, note: t('dash.atRiskNote'), tone: 'at_risk', icon: '▲', drill: { sla: 'at_risk' } },
    { id: 'avgresp', label: t('dash.avgResponse'), value: duration(stats.avgFirstResponseMs), note: t('dash.avgResponseNote') },
    { id: 'avgres', label: t('dash.avgResolution'), value: duration(stats.avgResolutionMs), note: t('dash.avgResolutionNote', { n: stats.byStatus.resolved }) },
  ];

  return (
    <div className="dashboard">
      <section className="tiles" aria-label={t('dash.keyNumbers')}>
        {tiles.map((tile) => {
          const body = (
            <>
              <span className="tile-label">{tile.icon && <span className="sla-icon" aria-hidden="true">{tile.icon}</span>}{tile.label}</span>
              <span className="tile-value"><CountUp value={tile.value} /></span>
              <span className="tile-note">{tile.note}</span>
            </>
          );
          return tile.drill
            ? <button key={tile.id} type="button" className={`tile ${tile.tone ? `tone-${tile.tone}` : ''}`} onClick={() => onDrill(tile.drill)}>{body}</button>
            : <div key={tile.id} className="tile">{body}</div>;
        })}
      </section>

      <div className="panels">
        <section className="panel" aria-labelledby="sla-heading">
          <h2 id="sla-heading">{t('dash.slaCompliance')}</h2>
          <Meter label={t('dash.resolvedWithin')} share={sla.resolutionCompliance}
            detail={resolvedCount ? t('dash.resolvedDetail', { met: sla.resolutionMet, total: resolvedCount }) : t('dash.noResolved')} />
          <Meter label={t('dash.responseWithin')} share={sla.responseCompliance}
            detail={t('dash.responseDetail')} />
          <BarList label={t('dash.bySla')} onSelect={(state) => onDrill({ sla: state })} items={[
            { key: 'on_track', label: t('label.on_track'), value: sla.onTrack },
            { key: 'at_risk', label: t('label.at_risk'), value: sla.atRisk },
            { key: 'overdue', label: t('label.overdue'), value: sla.overdue },
          ]} />
        </section>

        <section className="panel" aria-labelledby="cat-heading">
          <h2 id="cat-heading">{t('dash.byCategory')}</h2>
          <BarList label={t('dash.byCategory')} onSelect={(category) => onDrill({ category, status: 'open,in_progress' })}
            items={CATEGORIES.map((c) => ({ key: c, label: categoryName(c), value: stats.activeByCategory[c] }))} />
        </section>

        <section className="panel" aria-labelledby="prio-heading">
          <h2 id="prio-heading">{t('dash.byPriority')}</h2>
          <BarList label={t('dash.byPriority')} onSelect={(priority) => onDrill({ priority, status: 'open,in_progress' })}
            items={PRIORITIES.map((p) => ({ key: p, label: t(`label.${p}`), value: stats.activeByPriority[p] }))} />
        </section>

        <section className="panel" aria-labelledby="load-heading">
          <h2 id="load-heading">{t('dash.workload')}</h2>
          <BarList label={t('dash.perAgent')} onSelect={(assignee) => onDrill({ assignee, status: 'open,in_progress' })}
            items={[...stats.workload.map((a) => ({ key: a.id, label: a.name, value: a.active })),
              { key: 'unassigned', label: t('assignee.unassigned'), value: stats.unassigned }]} />
        </section>

        <section className="panel wide" aria-labelledby="trend-heading">
          <h2 id="trend-heading">{t('dash.last14')}</h2>
          <TrendChart trend={stats.trend} />
        </section>
      </div>
      <p className="muted small">{t('dash.footnote')}</p>
    </div>
  );
}
