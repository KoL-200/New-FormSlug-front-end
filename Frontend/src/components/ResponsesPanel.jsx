import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Download } from 'lucide-react';
import { API_BASE_URL, apiRequest, getActiveAccessToken, refreshAccessToken } from '../lib/api.js';

export function ResponsesPanel({ forms, accessToken, onNotice, initialFormId }) {
  const [selectedFormId, setSelectedFormId] = useState(initialFormId || forms[0]?.id || '');
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 0 });
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSubmissionId, setLoadingSubmissionId] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const selectedForm = forms.find((form) => form.id === selectedFormId);

  useEffect(() => {
    if (initialFormId) setSelectedFormId(initialFormId);
  }, [initialFormId]);

  useEffect(() => {
    if (!selectedForm && forms.length) setSelectedFormId(forms[0].id);
  }, [forms, selectedForm]);

  useEffect(() => {
    if (!selectedForm || !selectedForm.projectId) {
      setSubmissions([]);
      setMeta({ total: 0, totalPages: 0 });
      return undefined;
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setSubmissions([]);
      setMeta({ total: 0, totalPages: 0 });
      setError('The start date must be on or before the end date.');
      return undefined;
    }

    const controller = new AbortController();
    async function loadSubmissions() {
      setIsLoading(true);
      setError('');
      setSelectedSubmission(null);
      try {
        const query = new URLSearchParams({
          page: String(page),
          limit: '20',
          includeDeleted: String(includeDeleted),
        });
        if (dateFrom) query.set('from', new Date(`${dateFrom}T00:00:00.000Z`).toISOString());
        if (dateTo) query.set('to', new Date(`${dateTo}T23:59:59.999Z`).toISOString());
        const result = await apiRequest(
          `/projects/${encodeURIComponent(selectedForm.projectId)}/forms/${encodeURIComponent(selectedForm.id)}/submissions?${query}`,
          accessToken,
          { signal: controller.signal },
        );
        if (!Array.isArray(result.data) || !result.meta) {
          throw new Error('The server returned an invalid response list.');
        }
        if (!controller.signal.aborted) {
          setSubmissions(result.data);
          setMeta({
            total: Number(result.meta.total) || 0,
            totalPages: Number(result.meta.totalPages) || 0,
          });
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError instanceof TypeError
            ? 'Unable to reach the response service. Check your connection and try again.'
            : requestError.message || 'Unable to load responses.');
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    loadSubmissions();
    return () => controller.abort();
  }, [accessToken, dateFrom, dateTo, includeDeleted, page, reloadKey, selectedForm]);

  async function toggleSubmissionDetails(submission) {
    if (selectedSubmission?.id === submission.id) {
      setSelectedSubmission(null);
      return;
    }

    setError('');
    setLoadingSubmissionId(submission.id);
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(selectedForm.projectId)}/forms/${encodeURIComponent(selectedForm.id)}/submissions/${encodeURIComponent(submission.id)}`,
        accessToken,
      );
      if (!result.data?.id) throw new Error('The server returned an invalid submission.');
      setSelectedSubmission(result.data);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load this response.');
    } finally {
      setLoadingSubmissionId('');
    }
  }

  async function updateSubmission(submission) {
    const action = submission.deleted_at ? 'restore' : 'delete';
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(selectedForm.projectId)}/forms/${encodeURIComponent(selectedForm.id)}/submissions/${encodeURIComponent(submission.id)}${action === 'restore' ? '/restore' : ''}`,
        accessToken,
        { method: action === 'restore' ? 'POST' : 'DELETE' },
      );
      setSelectedSubmission(null);
      setReloadKey((key) => key + 1);
      onNotice(action === 'restore' ? 'Response restored.' : 'Response moved to trash.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update this response.');
    }
  }

  async function exportSubmissions() {
    if (!selectedForm) return;
    setIsExporting(true);
    setError('');
    try {
      const exportUrl = `${API_BASE_URL}/projects/${encodeURIComponent(selectedForm.projectId)}/forms/${encodeURIComponent(selectedForm.id)}/submissions/export?includeDeleted=${includeDeleted}`;
      const requestExport = (token) => fetch(exportUrl, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      });
      let response = await requestExport(getActiveAccessToken() || accessToken);
      if (response.status === 401) {
        const token = await refreshAccessToken();
        if (token) response = await requestExport(token);
      }
      if (!response.ok) {
        let result = {};
        try {
          result = await response.json();
        } catch {
          throw new Error('The server returned an invalid export response.');
        }
        throw new Error(result.error || result.message || 'Unable to export responses.');
      }
      const downloadUrl = URL.createObjectURL(await response.blob());
      const downloadLink = document.createElement('a');
      downloadLink.href = downloadUrl;
      downloadLink.download = `${selectedForm.name.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'responses'}-responses.csv`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'Unable to reach the export service. Check your connection and try again.'
        : requestError.message || 'Unable to export responses.');
    } finally {
      setIsExporting(false);
    }
  }

  if (!forms.length) {
    return <div className="responses-empty">Create a form first to start collecting and exporting responses.</div>;
  }

  return (
    <section className="responses-panel" aria-label="Form responses">
      <div className="responses-toolbar">
        <div>
          <h2>Responses</h2>
          <p>Filter by form or date, inspect submission payloads, and export CSV.</p>
        </div>
        <div className="responses-controls">
          <label className="response-form-select">
            <span className="sr-only">Choose a form</span>
            <select
              value={selectedFormId}
              onChange={(event) => {
                setSelectedFormId(event.target.value);
                setPage(1);
              }}
            >
              {forms.map((form) => <option key={form.id} value={form.id}>{form.name}</option>)}
            </select>
          </label>
          <label className="include-deleted-control">
            <input
              type="checkbox"
              checked={includeDeleted}
              onChange={(event) => {
                setIncludeDeleted(event.target.checked);
                setPage(1);
              }}
            />
            Include deleted
          </label>
          <label className="response-date-filter">
            <span>From</span>
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => {
              setDateFrom(event.target.value);
              setPage(1);
            }} />
          </label>
          <label className="response-date-filter">
            <span>To</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => {
              setDateTo(event.target.value);
              setPage(1);
            }} />
          </label>
          <button className="export-button" type="button" onClick={exportSubmissions} disabled={!selectedForm || isExporting}>
            <Download size={15} /> {isExporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {error && <div className="dashboard-notice dashboard-error" role="alert">{error}</div>}
      <div className="responses-table">
        <div className="responses-table-head"><span>Received</span><span>Submission</span><span>Status</span><span /></div>
        {isLoading && <div className="empty-forms">Loading responses...</div>}
        {!isLoading && submissions.map((submission) => (
          <article className="response-row-wrap" key={submission.id}>
            <div className="response-row">
              <span className="response-date tabular-nums">
                {submission.created_at
                  ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(submission.created_at))
                  : '—'}
              </span>
              <button
                className="response-preview"
                type="button"
                onClick={() => toggleSubmissionDetails(submission)}
              >
                {loadingSubmissionId === submission.id
                  ? 'Loading response...'
                  : Object.entries(submission.data || {}).slice(0, 2).map(([key, value]) => `${key}: ${String(value)}`).join(' · ') || 'View submission'}
              </button>
              <span className={`form-status ${submission.deleted_at ? 'draft' : 'active'}`}>
                {submission.deleted_at ? 'Deleted' : 'Received'}
              </span>
              <button
                className="response-action"
                type="button"
                onClick={() => updateSubmission(submission)}
              >
                {submission.deleted_at ? 'Restore' : 'Delete'}
              </button>
            </div>
            {selectedSubmission?.id === submission.id && (
              <div className="response-detail">
                <pre>{JSON.stringify(submission.data, null, 2)}</pre>
                <div className="response-detail-meta tabular-nums">
                  <span>Submission ID: {submission.id}</span>
                  {submission.ip_address && <span>· IP: {submission.ip_address}</span>}
                </div>
              </div>
            )}
          </article>
        ))}
        {!isLoading && !error && submissions.length === 0 && (
          <div className="empty-forms">No responses recorded for this form yet.</div>
        )}
      </div>
      <div className="responses-pagination">
        <span className="tabular-nums">{meta.total} {meta.total === 1 ? 'response' : 'responses'}</span>
        <div>
          <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || isLoading}>
            <ArrowLeft size={14} /> Previous
          </button>
          <span className="tabular-nums">Page {page} of {Math.max(meta.totalPages, 1)}</span>
          <button type="button" onClick={() => setPage((current) => Math.min(meta.totalPages, current + 1))} disabled={page >= meta.totalPages || isLoading}>
            Next <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </section>
  );
}
