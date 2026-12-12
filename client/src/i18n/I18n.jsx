// React side of the translation: remembers the language, tells the page its language
// and re-renders every component that calls useT() when it changes.
import { createContext, useContext, useEffect, useMemo } from 'react';
import { LANGUAGES } from './messages.js';
import { detectLang, setLang, t } from './translate.js';
import { useStoredState } from '../hooks/useStoredState.js';

const LangContext = createContext({ lang: 'en', setLanguage: () => {} });

export function I18nProvider({ children }) {
  const [lang, setLanguage] = useStoredState('helpdesk.lang', detectLang(null, navigator.language), (l) => LANGUAGES.includes(l));
  setLang(lang); // before the children render, so the first draw is already in the right language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('app.metaDesc'));
  }, [lang]);
  const value = useMemo(() => ({ lang, setLanguage }), [lang, setLanguage]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

// const t = useT();  t('toast.created', { id: 3 })
export function useT() {
  useContext(LangContext);
  return t;
}

export const useLanguage = () => useContext(LangContext);
