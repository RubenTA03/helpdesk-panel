// Top bar: app name, where data is stored, who you are acting as, theme, language and the three views.
import { AGENTS } from '../../../shared/constants.js';
import { LANGUAGES } from '../i18n/messages.js';
import { useLanguage, useT } from '../i18n/I18n.jsx';

const VIEWS = ['list', 'board', 'dashboard'];
const THEMES = ['system', 'light', 'dark'];
const LANGUAGE_NAMES = { en: 'English', es: 'Español' };

export default function Header({ mode, agentId, onAgentChange, theme, onThemeChange, view, onViewChange, onNewTicket, onResetDemo }) {
  const t = useT();
  const { lang, setLanguage } = useLanguage();
  return (
    <header className="app-header">
      <div className="header-top">
        <div className="brand">
          <h1>{t('app.title')}</h1>
          {mode && (
            <span className={`mode mode-${mode}`} title={t(mode === 'api' ? 'mode.api.title' : 'mode.local.title')}>
              {t(mode === 'api' ? 'mode.api' : 'mode.local')}
            </span>
          )}
        </div>

        <div className="header-tools">
          <label className="inline-field">
            <span>{t('header.actingAs')}</span>
            <select value={agentId} onChange={(e) => onAgentChange(e.target.value)}>
              {AGENTS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="inline-field">
            <span className="sr-only">{t('header.theme')}</span>
            <select value={theme} onChange={(e) => onThemeChange(e.target.value)}>
              {THEMES.map((value) => <option key={value} value={value}>{t(`theme.${value}`)}</option>)}
            </select>
          </label>
          <div className="lang-switch" role="group" aria-label={t('header.language')}>
            {LANGUAGES.map((code) => (
              <button key={code} type="button" className="btn small" lang={code} aria-pressed={lang === code}
                title={LANGUAGE_NAMES[code]} onClick={() => setLanguage(code)}>
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          {mode === 'local' && (
            <button type="button" className="btn" onClick={onResetDemo}>{t('header.resetDemo')}</button>
          )}
          <button type="button" className="btn primary" onClick={onNewTicket} aria-keyshortcuts="n">
            <span aria-hidden="true">+</span> {t('header.newTicket')}
          </button>
        </div>
      </div>

      <nav className="views" aria-label={t('header.views')}>
        {VIEWS.map((id) => (
          <button key={id} type="button" className="view-tab" aria-current={view === id ? 'page' : undefined}
            onClick={() => onViewChange(id)}>
            {t(`view.${id}`)}
          </button>
        ))}
      </nav>
    </header>
  );
}
