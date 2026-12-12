// Small notifications in the corner ("Ticket #12 deleted · Undo").
// They are announced by screen readers through an aria-live region and disappear on their own.
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useT } from '../i18n/I18n.jsx';

const ToastContext = createContext(null);
const DURATION = 6000;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const t = useT();

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  // show('Saved') or show('Deleted', { action: { label: 'Undo', run }, tone: 'error' })
  const show = useCallback((message, { action, tone = 'info' } = {}) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-2), { id, message, action, tone }]); // at most 3 on screen
    setTimeout(() => dismiss(id), tone === 'error' ? DURATION * 1.5 : DURATION);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="region" aria-label={t('toast.region')}>
        <div aria-live="polite" aria-atomic="false">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast ${toast.tone}`} role={toast.tone === 'error' ? 'alert' : undefined}>
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    dismiss(toast.id);
                    toast.action.run();
                  }}
                >
                  {toast.action.label}
                </button>
              )}
              <button type="button" className="icon-btn small" onClick={() => dismiss(toast.id)} aria-label={t('toast.dismiss')}>
                <span aria-hidden="true">×</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
