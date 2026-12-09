import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { apiRequest } from '../lib/api.js';

export function WebhooksPanel({ accessToken, projects }) {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || '');
  const [webhooks, setWebhooks] = useState([]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [editingWebhookId, setEditingWebhookId] = useState('');
  const [editingUrl, setEditingUrl] = useState('');
  const [confirmDeleteWebhookId, setConfirmDeleteWebhookId] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!projects.some((project) => project.id === selectedProjectId)) {
      setSelectedProjectId(projects[0]?.id || '');
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setWebhooks([]);
      return undefined;
    }
    const controller = new AbortController();
    async function loadWebhooks() {
      setIsLoading(true);
      setError('');
      setNewSecret('');
      try {
        const result = await apiRequest(
          `/projects/${encodeURIComponent(selectedProjectId)}/webhooks`,
          accessToken,
          { signal: controller.signal },
        );
        if (!Array.isArray(result.data)) throw new Error('The server returned an invalid webhook list.');
        if (!controller.signal.aborted) setWebhooks(result.data);
      } catch (requestError) {
        if (!controller.signal.aborted) setError(requestError.message || 'Unable to load webhooks.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    loadWebhooks();
    return () => controller.abort();
  }, [accessToken, selectedProjectId]);

  async function createWebhook(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setNewSecret('');
    setIsSaving(true);
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(selectedProjectId)}/webhooks`,
        accessToken,
        { method: 'POST', body: JSON.stringify({ url: webhookUrl.trim() }) },
      );
      if (!result.data?.id || !result.data?.secret) {
        throw new Error('The server returned an invalid webhook response.');
      }
      const webhook = { ...result.data };
      delete webhook.secret;
      setWebhooks((current) => [webhook, ...current]);
      setNewSecret(result.data.secret);
      setWebhookUrl('');
      setNotice('Webhook created. Copy and store the signing secret now; it will not be shown again.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to create the webhook.');
    } finally {
      setIsSaving(false);
    }
  }

  async function updateWebhook(webhook, updates) {
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(selectedProjectId)}/webhooks/${encodeURIComponent(webhook.id)}`,
        accessToken,
        { method: 'PATCH', body: JSON.stringify(updates) },
      );
      if (!result.data?.id) throw new Error('The server returned an invalid webhook response.');
      setWebhooks((current) => current.map((item) => item.id === webhook.id ? result.data : item));
      setEditingWebhookId('');
      setNotice('Webhook updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update the webhook.');
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteWebhook(webhook) {
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(selectedProjectId)}/webhooks/${encodeURIComponent(webhook.id)}`,
        accessToken,
        { method: 'DELETE' },
      );
      setWebhooks((current) => current.filter((item) => item.id !== webhook.id));
      setConfirmDeleteWebhookId('');
      setNotice('Webhook deleted.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete the webhook.');
    } finally {
      setIsSaving(false);
    }
  }

  async function testWebhook(webhook) {
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(selectedProjectId)}/webhooks/${encodeURIComponent(webhook.id)}/test`,
        accessToken,
        { method: 'POST' },
      );
      if (!result.data || typeof result.data.delivered !== 'boolean') {
        throw new Error('The server returned an invalid test-delivery response.');
      }
      setNotice(result.data.delivered
        ? `Test delivered (HTTP ${result.data.statusCode}).`
        : `Test delivery failed${result.data.error ? `: ${result.data.error}` : '.'}`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to test the webhook.');
    } finally {
      setIsSaving(false);
    }
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(newSecret);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      setError('Clipboard unavailable.');
    }
  }

  return (
    <section className="webhooks-panel" aria-label="Project webhooks">
      <div className="settings-heading">
        <div>
          <h2>Webhooks</h2>
          <p>Deliver signed <code>submission.created</code> events to HTTPS endpoints.</p>
        </div>
        <label className="settings-field">
          <span>Project</span>
          <select
            aria-label="Webhook project"
            value={selectedProjectId}
            onChange={(event) => setSelectedProjectId(event.target.value)}
            disabled={!projects.length}
          >
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
      </div>

      {error && <div className="dashboard-notice dashboard-error" role="alert">{error}</div>}
      {notice && <div className="dashboard-notice" role="status">{notice}</div>}
      {newSecret && (
        <div className="settings-field webhook-secret">
          <span>Signing secret — copy it now</span>
          <div className="secret-copy-row">
            <input value={newSecret} readOnly onFocus={(event) => event.target.select()} />
            <button type="button" className="settings-cancel" onClick={copySecret}>
              {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
              {copiedSecret ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {!projects.length ? (
        <div className="empty-forms">Create a project before configuring webhooks.</div>
      ) : (
        <>
          <form className="webhook-create-card" onSubmit={createWebhook}>
            <label className="settings-field" htmlFor="new-webhook-url">
              <span>HTTPS endpoint URL</span>
              <input
                id="new-webhook-url"
                type="url"
                value={webhookUrl}
                onChange={(event) => setWebhookUrl(event.target.value)}
                placeholder="https://api.example.com/webhooks/formslug"
                pattern="https://.*"
                title="Webhook URLs must use HTTPS."
                required
                disabled={isSaving}
              />
            </label>
            <button className="settings-submit" type="submit" disabled={isSaving || !selectedProjectId}>
              {isSaving ? 'Creating...' : 'Add webhook'}
            </button>
          </form>

          <div className="webhook-list">
            {isLoading && <div className="empty-forms">Loading webhooks...</div>}
            {!isLoading && webhooks.map((webhook) => (
              <article className="webhook-card" key={webhook.id}>
                <div className="webhook-card-heading">
                  <span className={`form-status ${webhook.is_active ? 'active' : 'draft'}`}>
                    {webhook.is_active ? 'Active' : 'Paused'}
                  </span>
                  {editingWebhookId === webhook.id ? (
                    <form
                      className="webhook-edit-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        updateWebhook(webhook, { url: editingUrl.trim() });
                      }}
                    >
                      <input
                        aria-label="Webhook endpoint URL"
                        type="url"
                        pattern="https://.*"
                        value={editingUrl}
                        onChange={(event) => setEditingUrl(event.target.value)}
                        required
                        disabled={isSaving}
                      />
                      <button className="settings-submit" type="submit" disabled={isSaving}>Save URL</button>
                      <button className="settings-cancel" type="button" onClick={() => setEditingWebhookId('')} disabled={isSaving}>Cancel</button>
                    </form>
                  ) : <code>{webhook.url}</code>}
                </div>
                <div className="project-actions">
                  <button
                    className="settings-cancel"
                    type="button"
                    onClick={() => updateWebhook(webhook, { is_active: !webhook.is_active })}
                    disabled={isSaving}
                  >
                    {webhook.is_active ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    className="settings-cancel"
                    type="button"
                    onClick={() => {
                      setEditingWebhookId(webhook.id);
                      setEditingUrl(webhook.url);
                    }}
                    disabled={isSaving}
                  >Edit URL</button>
                  <button className="settings-cancel" type="button" onClick={() => testWebhook(webhook)} disabled={isSaving}>
                    {isSaving ? 'Working...' : 'Send test'}
                  </button>
                  {confirmDeleteWebhookId === webhook.id ? (
                    <>
                      <button className="settings-delete" type="button" onClick={() => deleteWebhook(webhook)} disabled={isSaving}>
                        {isSaving ? 'Deleting...' : 'Confirm delete'}
                      </button>
                      <button className="settings-cancel" type="button" onClick={() => setConfirmDeleteWebhookId('')} disabled={isSaving}>Cancel</button>
                    </>
                  ) : (
                    <button className="settings-delete" type="button" onClick={() => setConfirmDeleteWebhookId(webhook.id)} disabled={isSaving}>
                      Delete
                    </button>
                  )}
                </div>
                <small className="tabular-nums">Created {webhook.created_at ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(webhook.created_at)) : '—'}</small>
              </article>
            ))}
            {!isLoading && webhooks.length === 0 && <div className="empty-forms">No webhooks configured for this project yet.</div>}
          </div>
        </>
      )}
    </section>
  );
}
