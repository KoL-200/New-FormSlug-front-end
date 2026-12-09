import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { apiRequest, getHostedFormUrl, getPublicFormUrl, makeSampleSubmission } from '../lib/api.js';

export function FormDetailsPanel({ accessToken, form, onRotated }) {
  const [details, setDetails] = useState(null);
  const [fields, setFields] = useState([]);
  const [apiKey, setApiKey] = useState('');
  const [submissionPayload, setSubmissionPayload] = useState('{\n  "message": "Test submission"\n}');
  const [snippetMode, setSnippetMode] = useState('curl');
  const [copiedKey, setCopiedKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState('TEXT');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');
  const [newFieldOptions, setNewFieldOptions] = useState('Option A, Option B');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutatingField, setIsMutatingField] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmRotation, setConfirmRotation] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refreshFields(signal) {
    const fieldRes = await apiRequest(
      `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/fields`,
      accessToken,
      signal ? { signal } : {},
    );
    if (Array.isArray(fieldRes.data)) {
      setFields(fieldRes.data);
      if (fieldRes.data.length > 0) {
        setSubmissionPayload(JSON.stringify(makeSampleSubmission(fieldRes.data), null, 2));
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadDetails() {
      try {
        const result = await apiRequest(
          `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}`,
          accessToken,
          { signal: controller.signal },
        );
        if (!result.data?.id) throw new Error('The server returned an invalid form.');

        await refreshFields(controller.signal).catch(() => {});

        if (form.slug) {
          try {
            const publicResponse = await fetch(getPublicFormUrl(form.slug), { signal: controller.signal });
            if (publicResponse.ok) {
              const publicResult = await publicResponse.json();
              if (Array.isArray(publicResult.data?.fields) && publicResult.data.fields.length > 0) {
                setSubmissionPayload(JSON.stringify(makeSampleSubmission(publicResult.data.fields), null, 2));
              }
            }
          } catch {
            if (controller.signal.aborted) return;
          }
        }
        if (!controller.signal.aborted) setDetails(result.data);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError.message || 'Unable to load form details.');
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    loadDetails();
    return () => controller.abort();
  }, [accessToken, form.id, form.projectId, form.slug]);

  async function copyText(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      setError('Clipboard access is unavailable in this browser.');
    }
  }

  async function addField(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const label = newFieldLabel.trim();
    if (!label) return;

    const body = {
      label,
      type: newFieldType,
      required: newFieldRequired,
      ...(newFieldType !== 'CHECKBOX' && newFieldPlaceholder.trim() ? { placeholder: newFieldPlaceholder.trim() } : {}),
    };

    if (newFieldType === 'SELECT') {
      const options = newFieldOptions.split(',').map((o) => o.trim()).filter(Boolean);
      if (options.length === 0) {
        setError('Provide at least one comma-separated option for a Select field.');
        return;
      }
      body.options = options;
    }

    setIsMutatingField(true);
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/fields`,
        accessToken,
        { method: 'POST', body: JSON.stringify(body) },
      );
      await refreshFields();
      setNewFieldLabel('');
      setNewFieldPlaceholder('');
      setNewFieldRequired(false);
      setNotice(`Field "${label}" added to form schema.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to add field.');
    } finally {
      setIsMutatingField(false);
    }
  }

  async function toggleFieldRequired(field) {
    setError('');
    setNotice('');
    setIsMutatingField(true);
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/fields/${encodeURIComponent(field.id)}`,
        accessToken,
        { method: 'PATCH', body: JSON.stringify({ required: !field.required }) },
      );
      await refreshFields();
      setNotice(`Updated "${field.label}" requirement.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to update field.');
    } finally {
      setIsMutatingField(false);
    }
  }

  async function moveField(index, delta) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= fields.length) return;
    const reordered = [...fields];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIndex, 0, moved);

    setError('');
    setIsMutatingField(true);
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/fields/reorder`,
        accessToken,
        { method: 'PATCH', body: JSON.stringify({ order: reordered.map((f) => f.id) }) },
      );
      setFields(reordered);
    } catch (requestError) {
      setError(requestError.message || 'Unable to reorder fields.');
    } finally {
      setIsMutatingField(false);
    }
  }

  async function removeField(field) {
    setError('');
    setNotice('');
    setIsMutatingField(true);
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/fields/${encodeURIComponent(field.id)}`,
        accessToken,
        { method: 'DELETE' },
      );
      await refreshFields();
      setNotice(`Field "${field.label}" removed.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete field.');
    } finally {
      setIsMutatingField(false);
    }
  }

  async function rotateApiKey() {
    setError('');
    setNotice('');
    setIsRotating(true);
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/rotate-key`,
        accessToken,
        { method: 'POST' },
      );
      if (!result.data?.api_key) throw new Error('The server returned an invalid API key.');
      setApiKey(result.data.api_key);
      setConfirmRotation(false);
      setNotice('API key rotated. Copy and store this key now; it will not be shown again.');
      onRotated();
    } catch (requestError) {
      setError(requestError.message || 'Unable to rotate the form API key.');
    } finally {
      setIsRotating(false);
    }
  }

  async function submitTest(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    let payload;
    try {
      payload = JSON.parse(submissionPayload);
    } catch {
      setError('Enter a valid JSON object for the test submission.');
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      setError('The test submission must be a JSON object.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(getPublicFormUrl(form.slug), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      let result = {};
      try {
        result = await response.json();
      } catch {
        throw new Error('The public endpoint returned an invalid response.');
      }
      if (!response.ok) {
        if (response.status === 422 && Array.isArray(result.details)) {
          const fieldMessages = result.details
            .map((detail) => detail?.field && detail?.message ? `${detail.field}: ${detail.message}` : detail?.message)
            .filter(Boolean);
          throw new Error(fieldMessages.join(' ') || result.error || 'Submission validation failed.');
        }
        throw new Error(result.error || result.message || 'Unable to send the test submission.');
      }
      setNotice('Test submission accepted by the public endpoint.');
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'Unable to reach the public submission endpoint.'
        : requestError.message || 'Unable to send the test submission.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const endpointUrl = details?.slug ? getPublicFormUrl(details.slug) : '';
  const hostedUrl = details?.slug ? getHostedFormUrl(details.slug) : '';
  const snippets = {
    curl: `curl -X POST "${endpointUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '${submissionPayload.replace(/\n\s*/g, ' ')}'`,
    fetch: `await fetch("${endpointUrl}", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${submissionPayload})\n});`,
    html: `<form action="${endpointUrl}" method="POST">\n  <!-- Add inputs matching your form field keys -->\n  <input type="text" name="_gotcha" style="display:none" />\n  <button type="submit">Send</button>\n</form>`,
  };

  return (
    <section className="form-details-panel" aria-label={`${form.name} details`}>
      {isLoading && <div className="empty-forms">Loading form details...</div>}
      {error && <div className="dashboard-notice dashboard-error" role="alert">{error}</div>}
      {notice && <div className="dashboard-notice" role="status">{notice}</div>}
      {details && (
        <>
          <dl className="project-details">
            <div>
              <dt>Hosted URL</dt>
              <dd className="detail-link-row">
                <code>{hostedUrl}</code>
                <a href={hostedUrl} target="_blank" rel="noreferrer" className="inline-icon-link" title="Open hosted form">
                  Open <ExternalLink size={12} />
                </a>
              </dd>
            </div>
            <div>
              <dt>API Endpoint</dt>
              <dd className="detail-link-row">
                <code>{endpointUrl}</code>
                <button type="button" className="inline-copy-btn" onClick={() => copyText(endpointUrl, 'endpoint')}>
                  {copiedKey === 'endpoint' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedKey === 'endpoint' ? 'Copied' : 'Copy'}
                </button>
              </dd>
            </div>
            <div><dt>Status</dt><dd>{details.is_active ? 'Active' : 'Draft'}</dd></div>
            {details.notification_email && <div><dt>Notifications</dt><dd>{details.notification_email}</dd></div>}
          </dl>

          <div className="form-fields-manager">
            <div className="form-subhead">
              <div>
                <strong>Schema fields</strong>
                <p>Add, reorder, or remove validated fields on this form.</p>
              </div>
            </div>

            {fields.length > 0 ? (
              <div className="schema-field-list">
                {fields.map((field, index) => (
                  <div className="schema-field-row" key={field.id}>
                    <div className="schema-field-main">
                      <strong>{field.label}</strong>
                      <span className="schema-field-meta">
                        <code>{field.key}</code> · {field.type} {field.required ? '· Required' : '· Optional'}
                      </span>
                    </div>
                    <div className="schema-field-actions">
                      <button
                        type="button"
                        className="settings-cancel compact-btn"
                        onClick={() => toggleFieldRequired(field)}
                        disabled={isMutatingField}
                      >
                        {field.required ? 'Make optional' : 'Make required'}
                      </button>
                      <button
                        type="button"
                        className="row-action-button"
                        onClick={() => moveField(index, -1)}
                        disabled={isMutatingField || index === 0}
                        title="Move up"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="row-action-button"
                        onClick={() => moveField(index, 1)}
                        disabled={isMutatingField || index === fields.length - 1}
                        title="Move down"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="row-action-button danger"
                        onClick={() => removeField(field)}
                        disabled={isMutatingField}
                        title="Delete field"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-forms">No schema fields configured yet. Add one below.</div>
            )}

            <form className="add-field-inline" onSubmit={addField}>
              <input
                type="text"
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder="New field label (e.g. Company)"
                maxLength={40}
                required
                disabled={isMutatingField}
              />
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value)}
                disabled={isMutatingField}
                aria-label="New field type"
              >
                <option value="TEXT">TEXT</option>
                <option value="EMAIL">EMAIL</option>
                <option value="TEXTAREA">TEXTAREA</option>
                <option value="SELECT">SELECT</option>
                <option value="CHECKBOX">CHECKBOX</option>
              </select>
              {newFieldType === 'SELECT' ? (
                <input
                  type="text"
                  value={newFieldOptions}
                  onChange={(e) => setNewFieldOptions(e.target.value)}
                  placeholder="Options: Small, Medium, Large"
                  disabled={isMutatingField}
                />
              ) : newFieldType !== 'CHECKBOX' ? (
                <input
                  type="text"
                  value={newFieldPlaceholder}
                  onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                  placeholder="Placeholder (optional)"
                  disabled={isMutatingField}
                />
              ) : null}
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={newFieldRequired}
                  onChange={(e) => setNewFieldRequired(e.target.checked)}
                  disabled={isMutatingField}
                />
                <span>Required</span>
              </label>
              <button type="submit" className="settings-submit" disabled={isMutatingField || !newFieldLabel.trim()}>
                <Plus size={14} /> Add field
              </button>
            </form>
          </div>

          {details.slug && (
            <div className="integration-snippets">
              <div className="form-subhead">
                <div>
                  <strong>Integration snippets</strong>
                  <p>Post JSON or HTML directly to your form endpoint.</p>
                </div>
                <div className="segmented-control" role="tablist" aria-label="Snippet language">
                  <button type="button" className={snippetMode === 'curl' ? 'active' : ''} onClick={() => setSnippetMode('curl')}>cURL</button>
                  <button type="button" className={snippetMode === 'fetch' ? 'active' : ''} onClick={() => setSnippetMode('fetch')}>Fetch</button>
                  <button type="button" className={snippetMode === 'html' ? 'active' : ''} onClick={() => setSnippetMode('html')}>HTML</button>
                </div>
              </div>
              <div className="snippet-box">
                <pre><code>{snippets[snippetMode]}</code></pre>
                <button type="button" className="snippet-copy" onClick={() => copyText(snippets[snippetMode], 'snippet')}>
                  {copiedKey === 'snippet' ? <Check size={13} /> : <Copy size={13} />}
                  {copiedKey === 'snippet' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          <div className="form-detail-key">
            <div>
              <strong>Submission API key</strong>
              <p>Optional Bearer key for protected submissions. Rotate if compromised.</p>
            </div>
            {confirmRotation ? (
              <div className="project-actions">
                <button className="settings-delete" type="button" onClick={rotateApiKey} disabled={isRotating}>
                  {isRotating ? 'Rotating...' : 'Confirm key rotation'}
                </button>
                <button className="settings-cancel" type="button" onClick={() => setConfirmRotation(false)} disabled={isRotating}>Cancel</button>
              </div>
            ) : (
              <button className="settings-cancel" type="button" onClick={() => {
                setApiKey('');
                setConfirmRotation(true);
              }}>
                Rotate API key
              </button>
            )}
            {apiKey && (
              <div className="settings-field">
                <span>New API key — store this securely now</span>
                <div className="secret-copy-row">
                  <input value={apiKey} readOnly onFocus={(event) => event.target.select()} aria-label="New API key" />
                  <button type="button" className="settings-cancel" onClick={() => copyText(apiKey, 'apiKey')}>
                    {copiedKey === 'apiKey' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedKey === 'apiKey' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {details.slug && (
            <form className="public-test-form" onSubmit={submitTest}>
              <div>
                <strong>Test live endpoint</strong>
                <p>Sends this JSON payload to <code>POST /f/{details.slug}</code>. Form must be active.</p>
              </div>
              <label className="settings-field" htmlFor={`public-test-${form.id}`}>
                <span>JSON payload</span>
                <textarea
                  id={`public-test-${form.id}`}
                  value={submissionPayload}
                  onChange={(event) => setSubmissionPayload(event.target.value)}
                  rows={5}
                  disabled={isSubmitting}
                />
              </label>
              <button className="settings-submit" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Sending...' : 'Send test submission'}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
