// Accessible pop-up built on the native <dialog> element.
// showModal() gives us for free: focus moves inside, Tab stays inside, the page behind
// cannot be clicked or read by screen readers, and Escape asks to close.
// We add: closing by clicking the backdrop, and returning focus to the button that opened it.
import { useEffect, useId, useRef } from 'react';
import { useT } from '../i18n/I18n.jsx';

export default function Modal({ title, onClose, children, variant = 'dialog', initialFocus, footer }) {
  const dialogRef = useRef(null);
  const closingRef = useRef(false);
  const titleId = useId();
  const t = useT();

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement; // where focus goes back when the modal closes
    closingRef.current = false;
    dialog.showModal();
    initialFocus?.current?.focus();
    return () => {
      closingRef.current = true;
      dialog.close();
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []); // only once: when the modal appears and when it goes away

  return (
    <dialog
      ref={dialogRef}
      className={`modal ${variant}`}
      aria-labelledby={titleId}
      // Escape: let the parent decide (it may ask "discard changes?" first).
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // If the browser closes the dialog on its own, keep React in sync.
      onClose={() => !closingRef.current && onClose()}
      // A click on the dialog element itself (not its content) is a click on the backdrop.
      onMouseDown={(event) => event.target === dialogRef.current && onClose()}
    >
      <div className="modal-body">
        <header className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('modal.close')}>
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <div className="modal-content">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
