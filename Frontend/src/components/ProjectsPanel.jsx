import { useState } from 'react';
import { Eye, Pencil, Plus, Shapes, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.js';

export function ProjectsPanel({ accessToken, projects, onProjectCreated, onProjectUpdated, onProjectDeleted }) {
  const [projectName, setProjectName] = useState('');
  const [editingProjectId, setEditingProjectId] = useState('');
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);
  const [loadingProjectId, setLoadingProjectId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function createProject(event) {
    event.preventDefault();
    const name = projectName.trim();
    if (!name) return;

    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const result = await apiRequest('/projects', accessToken, {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      if (!result.data?.id || !result.data?.name) {
        throw new Error('The server returned an invalid project.');
      }
      onProjectCreated(result.data);
      setProjectName('');
      setNotice('Project created.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to create the project.');
    } finally {
      setIsSaving(false);
    }
  }

  async function updateProject(project) {
    const name = editingName.trim();
    if (!name) {
      setError('Enter a project name before saving.');
      return;
    }
    if (name === project.name) {
      setEditingProjectId('');
      setError('');
      return;
    }

    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const result = await apiRequest(`/projects/${encodeURIComponent(project.id)}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      if (!result.data?.id) {
        throw new Error('The server returned an invalid project.');
      }
      const updatedProject = { ...project, ...result.data, name: result.data.name || name };
      onProjectUpdated(updatedProject);
      setSelectedProject((current) => current?.id === project.id ? updatedProject : current);
      setEditingProjectId('');
      setNotice('Project updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update the project.');
    } finally {
      setIsSaving(false);
    }
  }

  async function viewProject(project) {
    setError('');
    setNotice('');
    setSelectedProject(null);
    setLoadingProjectId(project.id);
    try {
      const result = await apiRequest(`/projects/${encodeURIComponent(project.id)}`, accessToken);
      if (!result.data?.id || !result.data?.name) {
        throw new Error('The server returned an invalid project.');
      }
      setSelectedProject(result.data);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load the project.');
    } finally {
      setLoadingProjectId('');
    }
  }

  async function deleteProject(project) {
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      await apiRequest(`/projects/${encodeURIComponent(project.id)}`, accessToken, { method: 'DELETE' });
      onProjectDeleted(project.id);
      setConfirmDeleteId('');
      setSelectedProject(null);
      setNotice(`${project.name} was deleted.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete the project.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="projects-panel" aria-label="Projects">
      <div className="settings-heading">
        <div>
          <h2>Projects</h2>
          <p>Organize forms, API keys, and webhooks by product, environment, or client.</p>
        </div>
      </div>
      {error && <div className="dashboard-notice dashboard-error" role="alert">{error}</div>}
      {notice && <div className="dashboard-notice" role="status">{notice}</div>}
      <form className="project-create-card" onSubmit={createProject}>
        <label className="settings-field" htmlFor="new-project-name">
          <span>Project name</span>
          <input
            id="new-project-name"
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            maxLength={120}
            placeholder="e.g. Marketing Site"
            required
            disabled={isSaving}
          />
        </label>
        <button className="settings-submit" type="submit" disabled={isSaving || !projectName.trim()}>
          <Plus size={14} /> {isSaving ? 'Creating...' : 'Create project'}
        </button>
      </form>

      <div className="project-list">
        {projects.map((project) => (
          <article className="project-card" key={project.id}>
            {editingProjectId === project.id ? (
              <form
                className="project-rename-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateProject(project);
                }}
              >
                <label className="settings-field" htmlFor={`project-name-${project.id}`}>
                  <span>Project name</span>
                  <input
                    id={`project-name-${project.id}`}
                    value={editingName}
                    onChange={(event) => setEditingName(event.target.value)}
                    maxLength={120}
                    required
                    autoFocus
                    disabled={isSaving}
                  />
                </label>
                <div className="project-actions">
                  <button className="settings-submit" type="submit" disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save project'}
                  </button>
                  <button
                    className="settings-cancel"
                    type="button"
                    onClick={() => setEditingProjectId('')}
                    disabled={isSaving}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="project-card-heading">
                  <span className="project-card-icon"><Shapes size={17} /></span>
                  <div>
                    <h3>{project.name}</h3>
                    <p className="tabular-nums">ID: {project.id}</p>
                  </div>
                </div>
                <div className="project-actions">
                  <button
                    className="settings-cancel"
                    type="button"
                    onClick={() => viewProject(project)}
                    disabled={Boolean(loadingProjectId)}
                  >
                    <Eye size={14} /> {loadingProjectId === project.id ? 'Loading...' : 'View details'}
                  </button>
                  <button
                    className="settings-cancel"
                    type="button"
                    onClick={() => {
                      setError('');
                      setEditingName(project.name);
                      setEditingProjectId(project.id);
                    }}
                  >
                    <Pencil size={14} /> Rename
                  </button>
                  {confirmDeleteId === project.id ? (
                    <>
                      <button
                        className="settings-delete"
                        type="button"
                        onClick={() => deleteProject(project)}
                        disabled={isSaving}
                      >
                        {isSaving ? 'Deleting...' : 'Confirm delete'}
                      </button>
                      <button
                        className="settings-cancel"
                        type="button"
                        onClick={() => setConfirmDeleteId('')}
                        disabled={isSaving}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      className="settings-delete"
                      type="button"
                      onClick={() => setConfirmDeleteId(project.id)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  )}
                </div>
                {selectedProject?.id === project.id && (
                  <dl className="project-details">
                    <div><dt>Name</dt><dd>{selectedProject.name}</dd></div>
                    <div><dt>Project ID</dt><dd className="tabular-nums">{selectedProject.id}</dd></div>
                    {selectedProject.created_at && (
                      <div>
                        <dt>Created</dt>
                        <dd className="tabular-nums">{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(selectedProject.created_at))}</dd>
                      </div>
                    )}
                  </dl>
                )}
              </>
            )}
          </article>
        ))}
        {projects.length === 0 && <div className="empty-forms">No projects yet. Create your first project above to start building forms.</div>}
      </div>
    </section>
  );
}
