// Text formatting for dates and durations. Words come from the i18n module (English by default).
import { getLang, t } from '../i18n/translate.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// "45 min", "3 h 20 min", "2 d 4 h"
export function formatDuration(ms) {
  // Round to whole minutes first, so we never print "60 min" or "24 h".
  const minutes = Math.max(1, Math.round(Math.abs(ms) / MINUTE));
  if (minutes < 60) return t('time.min', { n: minutes });
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest && hours < 10 ? t('time.hMin', { h: hours, m: rest }) : t('time.h', { h: hours });
  }
  const hoursTotal = Math.round(minutes / 60);
  const days = Math.floor(hoursTotal / 24);
  const hours = hoursTotal % 24;
  return hours ? t('time.dH', { d: days, h: hours }) : t('time.d', { d: days });
}

// "just now", "5 min ago", "3 h ago", "2 d ago"
export function timeAgo(iso, now = Date.now()) {
  const ms = now - Date.parse(iso);
  if (ms < MINUTE) return t('time.justNow');
  if (ms < HOUR) return t('time.minAgo', { n: Math.round(ms / MINUTE) });
  if (ms < DAY) return t('time.hAgo', { n: Math.round(ms / HOUR) });
  return t('time.dAgo', { n: Math.round(ms / DAY) });
}

const formatters = {};
// "8 Dec, 14:30" / "8 dic, 14:30"
export function formatDateTime(value) {
  const locale = getLang() === 'es' ? 'es-ES' : 'en-GB';
  formatters[locale] ??= new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return formatters[locale].format(new Date(value));
}

// Short text for one SLA target: "Due in 3 h", "Overdue by 20 min", "Met", "Missed by 2 h".
export function describeTarget(target, now) {
  if (target.doneAt !== null) {
    return target.state === 'met' ? t('sla.met') : t('sla.missedBy', { time: formatDuration(target.doneAt - target.dueAt) });
  }
  const left = target.dueAt - now;
  return left >= 0 ? t('sla.dueIn', { time: formatDuration(left) }) : t('sla.overdueBy', { time: formatDuration(left) });
}

export const percent = (share) => (share === null ? '–' : `${Math.round(share * 100)}%`);
