// Pop-up form to create a ticket. It validates with the same rules as the server
// and shows the errors next to each field; the server's answer is shown the same way.
import { useRef, useState } from 'react';
import { isValid, validateNewTicket } from '../../../shared/validation.js';
import { useT } from '../i18n/I18n.jsx';
import { translateError } from '../i18n/translate.js';
import Modal from './Modal.jsx';
import TicketFields from './TicketFields.jsx';
import { focusFirstError } from '../lib/forms.js';

const EMPTY = { title: '', requester: '', category: 'Software', priority: 'medium', assignee: '', description: '' };

export default function NewTicketDialog({ onCreate, onClose }) {
  const t = useT();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const formRef = useRef(null);
  const titleRef = useRef(null);

  const change = (name, value) => {
    const next = { ...values, [name]: value };
    setValues(next);
    // Errors appear after the first submit, then update while the user types.
    if (submitted) setErrors(validateNewTicket(next).errors);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const { errors: found } = validateNewTicket(values);
    setErrors(found);
    if (!isValid(found)) return focusFirstError(formRef.current);

    setSaving(true);
    setFormError('');
    try {
      await onCreate({ ...values, assignee: values.assignee || null });
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message);
      focusFirstError(formRef.current);
      setSaving(false);
    }
  };

  return (
    <Modal title={t('header.newTicket')} onClose={onClose} initialFocus={titleRef}>
      <form ref={formRef} onSubmit={submit} noValidate>
        {formError && <p className="form-error" role="alert">{translateError(formError)}</p>}
        <TicketFields values={values} errors={errors} onChange={change} firstFieldRef={titleRef} />
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>{t('form.cancel')}</button>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? t('form.creating') : t('form.create')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
