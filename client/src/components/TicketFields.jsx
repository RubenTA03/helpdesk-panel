// The ticket form fields, used both to create a ticket and to edit one.
// Each field shows its own error under it and links it with aria-describedby,
// so screen readers read the error together with the field.
import { useId } from 'react';
import { AGENTS, CATEGORIES, LIMITS, PRIORITIES, STATUSES } from '../../../shared/constants.js';
import { useT } from '../i18n/I18n.jsx';
import { categoryName, translateError } from '../i18n/translate.js';

function Field({ name, label, error, hint, children }) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field field-${name}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, name })}
      {hint && !error && <small id={hintId} className="hint">{hint}</small>}
      {error && <small id={errorId} className="field-error">{translateError(error)}</small>}
    </div>
  );
}

export default function TicketFields({ values, errors = {}, onChange, withStatus = false, firstFieldRef }) {
  const t = useT();
  const set = (name) => (event) => onChange(name, event.target.value);

  return (
    <div className="fields">
      <Field name="title" label={t('form.title')} error={errors.title}>
        {(props) => (
          <input {...props} ref={firstFieldRef} value={values.title} onChange={set('title')}
            maxLength={LIMITS.title.max} placeholder={t('form.titlePlaceholder')} autoComplete="off" />
        )}
      </Field>

      <Field name="requester" label={t('form.requester')} error={errors.requester}>
        {(props) => (
          <input {...props} value={values.requester} onChange={set('requester')}
            maxLength={LIMITS.requester.max} placeholder={t('form.requesterPlaceholder')} autoComplete="off" />
        )}
      </Field>

      <div className="field-row">
        <Field name="category" label={t('form.category')} error={errors.category}>
          {(props) => (
            <select {...props} value={values.category} onChange={set('category')}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{categoryName(c)}</option>)}
            </select>
          )}
        </Field>
        <Field name="priority" label={t('form.priority')} error={errors.priority}>
          {(props) => (
            <select {...props} value={values.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{t(`label.${p}`)}</option>)}
            </select>
          )}
        </Field>
      </div>

      <div className="field-row">
        {withStatus && (
          <Field name="status" label={t('form.status')} error={errors.status}>
            {(props) => (
              <select {...props} value={values.status} onChange={set('status')}>
                {STATUSES.map((s) => <option key={s} value={s}>{t(`label.${s}`)}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field name="assignee" label={t('form.assignee')} error={errors.assignee}>
          {(props) => (
            <select {...props} value={values.assignee ?? ''} onChange={set('assignee')}>
              <option value="">{t('assignee.unassigned')}</option>
              {AGENTS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
        </Field>
      </div>

      <Field name="description" label={t('form.description')} error={errors.description}
        hint={`${values.description.length} / ${LIMITS.description.max}`}>
        {(props) => (
          <textarea {...props} value={values.description} onChange={set('description')} rows={5}
            maxLength={LIMITS.description.max} placeholder={t('form.descriptionPlaceholder')} />
        )}
      </Field>
    </div>
  );
}
