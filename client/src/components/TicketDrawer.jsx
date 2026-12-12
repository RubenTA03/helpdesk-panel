// Side panel with everything about one ticket: SLA, editable fields, notes and history.
// Messages are shown inside the panel (not as toasts) because the panel is a modal:
// anything outside it is hidden from screen readers while it is open.
import { useEffect, useRef, useState } from 'react';
import { agentName } from '../../../shared/constants.js';
import { computeSla } from '../../../shared/sla.js';
import { isValid, validateChanges, validateNote } from '../../../shared/validation.js';
import { describeTarget, formatDateTime, timeAgo } from '../lib/format.js';
import { focusFirstError } from '../lib/forms.js';
import { useNow } from '../hooks/useNow.js';
import { useConfirm } from './ConfirmProvider.jsx';
import { useT } from '../i18n/I18n.jsx';
import { categoryName, messageText, translateError } from '../i18n/translate.js';
import Modal from './Modal.jsx';
import TicketFields from './TicketFields.jsx';
import ActivityList from './ActivityList.jsx';
import { PriorityBadge, SlaBadge, StatusBadge } from './Badges.jsx';

const FIELDS = ['title', 'requester', 'category', 'priority', 'status', 'assignee', 'description'];
const formValues = (ticket) => ({ ...Object.fromEntries(FIELDS.map((f) => [f, ticket[f]])), assignee: ticket.assignee ?? '' });

export default function TicketDrawer({ store, ticketId, agentId, onClose, onChanged, onDelete }) {
  const [ticket, setTicket] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState({ tone: 'ok' });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const formRef = useRef(null);
  const confirm = useConfirm();
  const t = useT();

  useEffect(() => {
    store.get(ticketId).then(
      (t) => {
        setTicket(t);
        setValues(formValues(t));
      },
      (error) => setLoadError(error.status === 404 ? { key: 'drawer.notFound', id: ticketId } : { text: error.message })
    );
  }, [store, ticketId]);

  // Only the fields that really differ from the saved ticket.
  const changes = ticket && values
    ? Object.fromEntries(FIELDS.filter((f) => (values[f] || null) !== (ticket[f] || null)).map((f) => [f, values[f]]))
    : {};
  const dirty = Object.keys(changes).length > 0;

  const requestClose = async () => {
    if (dirty && !(await confirm({
      title: t('drawer.discardTitle'),
      message: t('drawer.discardMessage'),
      confirmLabel: t('drawer.discardConfirm'),
      danger: true,
    }))) return;
    onClose();
  };

  // Runs a store action, shows the result inside the panel and refreshes the lists behind.
  const run = async (action, success) => {
    setBusy(true);
    setMessage({ tone: 'ok' });
    try {
      const updated = await action();
      setTicket(updated);
      setMessage({ ...success, tone: 'ok' });
      onChanged();
      return updated;
    } catch (error) {
      setMessage({ error: error.message, tone: 'error' });
      if (error.fields) setErrors(error.fields);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    const { errors: found } = validateChanges(changes);
    setErrors(found);
    if (!isValid(found)) return focusFirstError(formRef.current);
    const updated = await run(() => store.update(ticket.id, changes, agentId), { key: 'drawer.saved' });
    if (updated) setValues(formValues(updated));
  };

  const assignToMe = async () => {
    const updated = await run(() => store.update(ticket.id, { assignee: agentId }, agentId), { key: 'drawer.assignedTo', params: { name: agentName(agentId) } });
    if (updated) setValues((v) => ({ ...v, assignee: updated.assignee }));
  };

  const addNote = async (event) => {
    event.preventDefault();
    const { errors: found, value } = validateNote(note);
    setNoteError(translateError(found.text ?? ''));
    if (!isValid(found)) return;
    if (await run(() => store.addNote(ticket.id, value, agentId), { key: 'drawer.noteAdded' })) setNote('');
  };

  const remove = async () => {
    const yes = await confirm({
      title: t('drawer.deleteTitle', { id: ticket.id }),
      message: t('drawer.deleteMessage', { title: ticket.title }),
      confirmLabel: t('drawer.delete'),
      danger: true,
    });
    if (yes) onDelete(ticket);
  };

  return (
    <Modal title={t('drawer.title', { id: ticketId })} onClose={requestClose} variant="drawer">
      {loadError && <p className="form-error" role="alert">{loadError.key ? t(loadError.key, loadError) : translateError(loadError.text)}</p>}
      {!ticket && !loadError && <p className="loading" role="status">{t('drawer.loading')}</p>}

      {ticket && values && (
        <div className="drawer-sections">
          <section aria-label={t('drawer.summary')} className="summary">
            <p className="summary-title">{ticket.title}</p>
            <div className="badges">
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              <SlaBadge ticket={ticket} />
            </div>
            <p className="muted small">
              {t('drawer.opened', { who: ticket.requester, when: formatDateTime(ticket.createdAt) })} · {categoryName(ticket.category)}
            </p>
          </section>

          <SlaDetails ticket={ticket} />

          <p className={`save-status ${message.tone}`} role="status">{messageText(message)}</p>

          <section aria-labelledby="edit-heading">
            <div className="section-head">
              <h3 id="edit-heading">{t('drawer.details')}</h3>
              {ticket.assignee !== agentId && (
                <button type="button" className="btn small" onClick={assignToMe} disabled={busy}>{t('drawer.assignToMe')}</button>
              )}
            </div>
            <form ref={formRef} onSubmit={save} noValidate>
              <TicketFields values={values} errors={errors} withStatus onChange={(name, value) => setValues({ ...values, [name]: value })} />
              <div className="form-actions">
                <button type="button" className="btn" disabled={!dirty || busy}
                  onClick={() => { setValues(formValues(ticket)); setErrors({}); }}>
                  {t('drawer.undoEdits')}
                </button>
                <button type="submit" className="btn primary" disabled={!dirty || busy}>{t('drawer.save')}</button>
              </div>
            </form>
          </section>

          <section aria-labelledby="activity-heading">
            <h3 id="activity-heading">{t('drawer.history')}</h3>
            <form className="note-form" onSubmit={addNote} noValidate>
              <label htmlFor="new-note" className="sr-only">{t('drawer.newNote')}</label>
              <textarea id="new-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={t('drawer.notePlaceholder')}
                aria-invalid={noteError ? true : undefined} aria-describedby={noteError ? 'note-error' : undefined} />
              {noteError && <small id="note-error" className="field-error">{noteError}</small>}
              <button type="submit" className="btn" disabled={busy}>{t('drawer.addNote')}</button>
            </form>
            <ActivityList activity={ticket.activity} />
          </section>

          <section className="danger-zone" aria-label={t('drawer.deleteLabel')}>
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>{t('drawer.delete')}</button>
          </section>
        </div>
      )}
    </Modal>
  );
}

// Response and resolution targets with their deadlines.
function SlaDetails({ ticket }) {
  const t = useT();
  const now = useNow();
  const sla = computeSla(ticket, now);
  const rows = [[t('sla.firstResponse'), sla.response], [t('sla.resolution'), sla.resolution]];
  return (
    <section aria-label={t('sla.targets')} className="sla-details">
      {rows.map(([name, target]) => (
        <div key={name} className={`sla-row sla-${target.state}`}>
          <span className="sla-name">{name}</span>
          <span>{describeTarget(target, now)}</span>
          <span className="muted small">
            {target.doneAt ? t('sla.done', { when: timeAgo(new Date(target.doneAt).toISOString(), now) }) : t('sla.due', { when: formatDateTime(target.dueAt) })}
          </span>
        </div>
      ))}
    </section>
  );
}
