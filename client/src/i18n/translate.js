// Translation without React: the current language lives in this module, so plain helpers
// (durations, "5 min ago", error messages) can use it too. Components re-render on a change
// because they call useT() (see I18n.jsx), which subscribes to the language.
import { LANGUAGES, en, es } from './messages.js';

const DICTIONARIES = { en, es };
let current = 'en';

export const getLang = () => current;

export function setLang(lang) {
  if (LANGUAGES.includes(lang)) current = lang;
}

// The language to start with: the saved one, else the browser's, else English.
export function detectLang(saved, navigatorLanguage = 'en') {
  if (LANGUAGES.includes(saved)) return saved;
  return String(navigatorLanguage).toLowerCase().startsWith('es') ? 'es' : 'en';
}

// t('toast.created', { id: 5 }). With { count } it picks key_one or key_other.
export function t(key, params = {}) {
  const dictionary = DICTIONARIES[current];
  let name = key;
  if (typeof params.count === 'number') {
    const plural = `${key}_${params.count === 1 ? 'one' : 'other'}`;
    if (plural in dictionary) name = plural;
  }
  const text = dictionary[name] ?? en[name] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name2) => (name2 in params ? String(params[name2]) : match));
}

const FIELD_KEYS = ['Title', 'Requester', 'Description', 'Note'];
const fieldName = (name) => (FIELD_KEYS.includes(name) ? t(`err.${name}`) : name);
const EXACT = {
  'Choose a category': 'err.chooseCategory',
  'Choose a priority': 'err.choosePriority',
  'Choose a status': 'err.chooseStatus',
  'Unknown agent': 'err.unknownAgent',
  'Nothing to update': 'err.nothing',
  'Ticket not found': 'err.notFound',
  'Cannot reach the server. Check your connection and try again.': 'err.network',
};

// Messages from the shared rules and the stores arrive in English. This shows them in the current
// language; a message it does not know (for example a server text) is returned unchanged.
export function translateError(message) {
  if (typeof message !== 'string') return message;
  if (EXACT[message]) return t(EXACT[message]);
  let m = message.match(/^(\w+) is required$/);
  if (m) return t('err.required', { field: fieldName(m[1]) });
  m = message.match(/^(\w+) needs at least (\d+) characters$/);
  if (m) return t('err.min', { field: fieldName(m[1]), n: m[2] });
  m = message.match(/^(\w+) can have at most (\d+) characters$/);
  if (m) return t('err.max', { field: fieldName(m[1]), n: m[2] });
  m = message.match(/^(\w+) must be text$/);
  if (m) return t('err.text', { field: fieldName(m[1]) });
  m = message.match(/^Request failed \((\d+)\)$/);
  if (m) return t('err.failed', { status: m[1] });
  return message;
}

// Display names for stored values. The stored value (e.g. "Network") never changes.
export const labelOf = (value) => t(`label.${value}`);
export const categoryName = (value) => (`cat.${value}` in en ? t(`cat.${value}`) : value);

// A message kept as data ({ key, params } or { error }) instead of finished text, so it is
// translated when drawn and follows a language switch while it is on screen.
export function messageText(message) {
  if (!message) return '';
  if (message.error !== undefined) return translateError(message.error);
  return message.key ? t(message.key, message.params) : '';
}
