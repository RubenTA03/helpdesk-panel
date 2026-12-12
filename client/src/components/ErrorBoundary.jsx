// If a component throws while drawing, React would leave a blank page.
// This shows a short message and a reload button instead.
// (Error boundaries still have to be class components in React 18.)
import { Component } from 'react';
import { t } from '../i18n/translate.js'; // a class cannot use hooks; the language is read when it draws

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Help Desk Panel crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>{t('crash.title')}</h1>
        <p className="muted">{t('crash.text')}</p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>{t('crash.reload')}</button>
      </main>
    );
  }
}
