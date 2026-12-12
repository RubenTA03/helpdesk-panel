// Confirmation dialogs as a function: `if (await confirm({...})) doSomething()`.
// Replaces window.confirm with an accessible modal that matches the app.
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useT } from '../i18n/I18n.jsx';
import Modal from './Modal.jsx';

const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null); // { title, message, confirmLabel, danger, resolve }
  const cancelRef = useRef(null);
  const t = useT();

  const confirm = useCallback(
    (options) => new Promise((resolve) => setRequest({ ...options, resolve })),
    []
  );

  const answer = (value) => {
    request.resolve(value);
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <Modal
          title={request.title}
          onClose={() => answer(false)}
          initialFocus={cancelRef} // the safe choice gets the focus
          footer={
            <>
              <button ref={cancelRef} type="button" className="btn" onClick={() => answer(false)}>{t('form.cancel')}</button>
              <button type="button" className={`btn ${request.danger ? 'danger-solid' : 'primary'}`} onClick={() => answer(true)}>
                {request.confirmLabel ?? t('confirm.default')}
              </button>
            </>
          }
        >
          <p className="confirm-text">{request.message}</p>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
