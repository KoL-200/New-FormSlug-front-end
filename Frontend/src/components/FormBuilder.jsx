import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, GripVertical, LockKeyhole, Plus, Shapes, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.js';

export function FormBuilder({ onBack, onSaved, accessToken, project }) {
  const [title, setTitle] = useState('Untitled form');
  const [description, setDescription] = useState('');
  const [notificationEmail, setNotificationEmail] = useState('');
  const [fields, setFields] = useState([
    { id: 1, label: 'Full name', type: 'text', placeholder: 'Enter your full name', required: true, optionsText: '' },
    { id: 2, label: 'Work email', type: 'email', placeholder: 'you@company.com', required: true, optionsText: '' },
  ]);
  const [previewResponses, setPreviewResponses] = useState({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setPreviewSubmitted(false);
  }, [title, description, fields]);

  function updateField(id, updates) {
    setFields((currentFields) => currentFields.map((field) => (
      field.id === id ? { ...field, ...updates } : field
    )));
  }

  function moveField(index, delta) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= fields.length) return;
    setFields((current) => {
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  }

  function addField() {
    setFields((currentFields) => [...currentFields, {
      id: Date.now() + Math.floor(Math.random() * 1000),
      label: '',
      type: 'text',
      placeholder: 'Enter your answer',
      required: false,
      optionsText: 'Option 1, Option 2',
    }]);
  }

  async function saveForm(event) {
    event.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Give your form a title before saving.');
      return;
    }
    if (!fields.length || fields.some((field) => !field.label.trim())) {
      setError('Add a label to each question before saving.');
      return;
    }

    for (const field of fields) {
      if (field.type === 'select') {
        const opts = (field.optionsText || '').split(',').map((o) => o.trim()).filter(Boolean);
        if (opts.length === 0) {
          setError(`Add at least one comma-separated option for "${field.label.trim() || 'Select field'}".`);
          return;
        }
        if (new Set(opts).size !== opts.length) {
          setError(`Options for "${field.label.trim()}" must be unique.`);
          return;
        }
      }
    }

    if (!project?.id) {
      setError('Select a project before creating a form.');
      return;
    }

    setIsSaving(true);
    try {
      const formResponse = await apiRequest(
        `/projects/${encodeURIComponent(project.id)}/forms`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            name: title.trim(),
            ...(notificationEmail.trim() ? { notification_email: notificationEmail.trim() } : {}),
            config: {
              description: description.trim(),
              fields: fields.map(({ id, label, type, placeholder, required, optionsText }) => {
                const payloadField = {
                  id,
                  label: label.trim(),
                  type,
                  placeholder: placeholder.trim(),
                  required,
                };
                if (type === 'select') {
                  payloadField.options = (optionsText || '')
                    .split(',')
                    .map((opt) => opt.trim())
                    .filter(Boolean);
                }
                return payloadField;
              }),
            },
          }),
        },
      );
      if (!formResponse.data?.id) throw new Error('The server returned an invalid form.');
      onSaved();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'Unable to reach the form service. Check your connection and try again.'
        : requestError.message || 'Unable to save your form.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="builder-shell">
      <header className="builder-topbar">
        <button className="builder-back" type="button" onClick={onBack}>
          <ArrowLeft size={16} /> Back to workspace
        </button>
        <div className="builder-save-state">Unsaved draft</div>
        <button className="builder-save-button" type="submit" form="form-builder" disabled={isSaving}>
          {isSaving ? 'Saving...' : 'Publish form'}
          {!isSaving && <ArrowRight size={15} />}
        </button>
      </header>

      <div className="builder-content">
        <div className="builder-heading">
          <div className="dashboard-eyebrow">Form Builder</div>
          <h1>Build your form</h1>
          <p>{project?.name ? `Creating a form inside ${project.name}. ` : ''}Configure schema fields, validation rules, and live preview.</p>
        </div>

        {error && <div className="dashboard-notice dashboard-error" role="alert">{error}</div>}

        <div className="builder-layout">
          <section className="builder-editor" aria-label="Edit form">
            <form id="form-builder" className="builder-editor-form" onSubmit={saveForm}>
              <div className="builder-card">
                <label className="builder-label" htmlFor="builder-title">Form title</label>
                <input
                  id="builder-title"
                  className="builder-title-input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={120}
                  placeholder="Untitled form"
                  required
                />
                <label className="builder-label" htmlFor="builder-description">Description <span>Optional</span></label>
                <textarea
                  id="builder-description"
                  className="builder-description-input"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                  placeholder="Tell respondents what this form is about"
                  rows={3}
                />
                <label className="builder-label builder-label-spaced" htmlFor="builder-notification-email">
                  Notification email <span>Optional</span>
                </label>
                <input
                  id="builder-notification-email"
                  className="builder-question-input mb-0"
                  type="email"
                  value={notificationEmail}
                  onChange={(event) => setNotificationEmail(event.target.value)}
                  maxLength={254}
                  placeholder="alerts@company.com"
                  autoComplete="email"
                />
              </div>

              <div className="builder-fields-heading">
                <div><h2>Questions</h2><p>Supports text, email, textarea, dropdown select, and checkbox.</p></div>
                <span className="tabular-nums">{fields.length} {fields.length === 1 ? 'field' : 'fields'}</span>
              </div>

              <div className="builder-field-list">
                {fields.map((field, index) => (
                  <article className="builder-field-card" key={field.id}>
                    <div className="builder-field-top">
                      <span className="builder-field-number tabular-nums"><GripVertical size={14} /> {String(index + 1).padStart(2, '0')}</span>
                      <div className="builder-field-order-btns">
                        <button
                          type="button"
                          className="builder-order-btn"
                          onClick={() => moveField(index, -1)}
                          disabled={index === 0}
                          aria-label={`Move question ${index + 1} up`}
                          title="Move up"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          className="builder-order-btn"
                          onClick={() => moveField(index, 1)}
                          disabled={index === fields.length - 1}
                          aria-label={`Move question ${index + 1} down`}
                          title="Move down"
                        >
                          <ArrowDown size={13} />
                        </button>
                      </div>
                      <label className="builder-type-select">
                        <span className="sr-only">Question type</span>
                        <select
                          aria-label={`Question ${index + 1} type`}
                          value={field.type}
                          onChange={(event) => updateField(field.id, { type: event.target.value })}
                        >
                          <option value="text">Short answer</option>
                          <option value="email">Email</option>
                          <option value="textarea">Long answer</option>
                          <option value="select">Dropdown select</option>
                          <option value="checkbox">Checkbox</option>
                        </select>
                      </label>
                      <button
                        className="builder-remove-field"
                        type="button"
                        aria-label={`Remove question ${index + 1}`}
                        onClick={() => setFields((currentFields) => currentFields.filter((item) => item.id !== field.id))}
                        disabled={fields.length === 1}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <label className="builder-label" htmlFor={`field-label-${field.id}`}>Label</label>
                    <input
                      id={`field-label-${field.id}`}
                      className="builder-question-input"
                      value={field.label}
                      onChange={(event) => updateField(field.id, { label: event.target.value })}
                      maxLength={40}
                      placeholder="Write your question"
                      required
                    />
                    {field.type === 'select' ? (
                      <>
                        <label className="builder-label" htmlFor={`field-options-${field.id}`}>
                          Options <span>Comma-separated</span>
                        </label>
                        <input
                          id={`field-options-${field.id}`}
                          className="builder-question-input"
                          value={field.optionsText || ''}
                          onChange={(event) => updateField(field.id, { optionsText: event.target.value })}
                          placeholder="Option 1, Option 2, Option 3"
                          required
                        />
                      </>
                    ) : null}
                    {field.type !== 'checkbox' && (
                      <>
                        <label className="builder-label" htmlFor={`field-placeholder-${field.id}`}>Placeholder <span>Optional</span></label>
                        <input
                          id={`field-placeholder-${field.id}`}
                          className="builder-question-input"
                          value={field.placeholder}
                          onChange={(event) => updateField(field.id, { placeholder: event.target.value })}
                          maxLength={120}
                          placeholder="Enter your answer"
                        />
                      </>
                    )}
                    <label className="builder-required">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(event) => updateField(field.id, { required: event.target.checked })}
                      />
                      <span>Required field</span>
                    </label>
                  </article>
                ))}
              </div>

              <button className="builder-add-field" type="button" onClick={addField}>
                <Plus size={16} /> Add field
              </button>
            </form>
          </section>

          <aside className="builder-preview" aria-label="Form preview">
            <div className="builder-preview-heading"><span>Live Preview</span><Eye size={15} /></div>
            <div className="builder-preview-canvas">
              <div className="builder-preview-brand"><span><Shapes size={14} /></span> formslug</div>
              <div className="builder-preview-form">
                {previewSubmitted ? (
                  <div className="builder-preview-success" role="status">
                    <span className="builder-preview-eyebrow">Preview Response</span>
                    <h2>Thanks for your response!</h2>
                    <p>Your test response was validated locally in this preview.</p>
                    <button
                      className="builder-preview-submit"
                      type="button"
                      onClick={() => {
                        setPreviewResponses({});
                        setPreviewSubmitted(false);
                      }}
                    >
                      Send another response <ArrowRight size={14} />
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      setPreviewSubmitted(true);
                    }}
                  >
                    <span className="builder-preview-eyebrow">Hosted Form</span>
                    <h2>{title.trim() || 'Untitled form'}</h2>
                    {description && <p className="builder-preview-description">{description}</p>}
                    {fields.map((field, index) => {
                      const selectOpts = (field.optionsText || '').split(',').map((o) => o.trim()).filter(Boolean);
                      if (field.type === 'checkbox') {
                        return (
                          <label className="builder-preview-checkbox" key={field.id}>
                            <input
                              type="checkbox"
                              required={field.required}
                              checked={Boolean(previewResponses[field.id])}
                              onChange={(event) => {
                                setPreviewResponses((current) => ({ ...current, [field.id]: event.target.checked }));
                                setPreviewSubmitted(false);
                              }}
                            />
                            <span>{field.label.trim() || `Field ${index + 1}`}{field.required && <i>*</i>}</span>
                          </label>
                        );
                      }
                      return (
                        <label className="builder-preview-question" key={field.id}>
                          <span>{field.label.trim() || `Question ${index + 1}`}{field.required && <i>*</i>}</span>
                          {field.type === 'textarea' ? (
                            <textarea
                              placeholder={field.placeholder || 'Your answer'}
                              rows={3}
                              required={field.required}
                              value={previewResponses[field.id] || ''}
                              onChange={(event) => {
                                setPreviewResponses((current) => ({ ...current, [field.id]: event.target.value }));
                                setPreviewSubmitted(false);
                              }}
                            />
                          ) : field.type === 'select' ? (
                            <select
                              required={field.required}
                              value={previewResponses[field.id] || ''}
                              onChange={(event) => {
                                setPreviewResponses((current) => ({ ...current, [field.id]: event.target.value }));
                                setPreviewSubmitted(false);
                              }}
                            >
                              <option value="">{field.placeholder || 'Choose an option'}</option>
                              {selectOpts.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                          ) : (
                            <input
                              type={field.type}
                              placeholder={field.placeholder || 'Your answer'}
                              required={field.required}
                              value={previewResponses[field.id] || ''}
                              onChange={(event) => {
                                setPreviewResponses((current) => ({ ...current, [field.id]: event.target.value }));
                                setPreviewSubmitted(false);
                              }}
                            />
                          )}
                        </label>
                      );
                    })}
                    <button className="builder-preview-submit" type="submit">
                      Send response <ArrowRight size={14} />
                    </button>
                    <small className="builder-preview-foot"><LockKeyhole size={11} /> Preview submissions are not persisted.</small>
                  </form>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
