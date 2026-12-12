// A single share as a big number and a bar, e.g. "83% of resolutions on time".
// Uses the native <meter>-like role so screen readers read the value.
import { percent } from '../../lib/format.js';
import { useT } from '../../i18n/I18n.jsx';

export default function Meter({ label, share, detail }) {
  const t = useT();
  return (
    <div className="meter">
      <div className="meter-head">
        <span className="meter-label">{label}</span>
        <span className="meter-value">{percent(share)}</span>
      </div>
      <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={share === null ? undefined : Math.round(share * 100)} aria-valuetext={share === null ? t('meter.noData') : percent(share)}>
        <span className="meter-fill" style={{ width: `${(share ?? 0) * 100}%` }} />
      </div>
      <p className="muted small">{detail}</p>
    </div>
  );
}
