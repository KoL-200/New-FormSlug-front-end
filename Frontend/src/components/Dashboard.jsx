import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  Pencil,
  Plus,
  Search,
  Settings2,
  Shapes,
  Trash2,
  Webhook,
} from 'lucide-react';
import { API_DOCS_URL, apiRequest, getHostedFormUrl } from '../lib/api.js';
import { BrandMark } from './BrandMark.jsx';
import { TutorialGuide } from './TutorialGuide.jsx';
import { ProjectsPanel } from './ProjectsPanel.jsx';
import { WebhooksPanel } from './WebhooksPanel.jsx';
import { ResponsesPanel } from './ResponsesPanel.jsx';
import { AccountSettings } from './AccountSettings.jsx';
import { FormDetailsPanel } from './FormDetailsPanel.jsx';

const VIEW_LABELS = {
  overview: 'Overview',
  forms: 'Forms',
  projects: 'Projects',
  responses: 'Responses',
  webhooks: 'Webhooks',
  settings: 'Settings',
};

export function Dashboard({ onLogout, onUserUpdated, onCreateForm, accessToken, user }) {
  const [projects, setProjects] = useState([]);
  const [forms, setForms] = useState([]);
  const [webhookCount, setWebhookCount] = useState(0);
  const [activeView, setActiveView] = useState('overview');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedResponseFormId, setSelectedResponseFormId] = useState('');
  const [selectedFormDetailsId, setSelectedFormDetailsId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [renamingFormId, setRenamingFormId] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [deletingFormId, setDeletingFormId] = useState('');
  const [quickProjectName, setQuickProjectName] = useState('');
  const [isCreatingQuickProject, setIsCreatingQuickProject] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);

  const tutorialStorageKey = user?.id ? `formslug:tutorial-seen:${user.id}` : '';
  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  useEffect(() => {
    const controller = new AbortController();
    async function loadDashboard() {
      setIsLoading(true);
      setError('');
      setLoadError(false);

      try {
        const projectsResponse = await apiRequest('/projects', accessToken, { signal: controller.signal });
        const loadedProjects = projectsResponse.data;
        if (!Array.isArray(loadedProjects)) {
          throw new Error('The server returned an invalid project list.');
        }

        const [projectForms, projectWebhooks] = await Promise.all([
          Promise.all(loadedProjects.map(async (project) => {
            const formsResponse = await apiRequest(
              `/projects/${encodeURIComponent(project.id)}/forms`,
              accessToken,
              { signal: controller.signal },
            );
            const projectFormList = formsResponse.data;
            if (!Array.isArray(projectFormList)) {
              throw new Error('The server returned an invalid form list.');
            }
            return projectFormList.map((form) => ({ ...form, projectId: project.id }));
          })),
          Promise.all(loadedProjects.map(async (project) => {
            try {
              const hookRes = await apiRequest(
                `/projects/${encodeURIComponent(project.id)}/webhooks`,
                accessToken,
                { signal: controller.signal },
              );
              return Array.isArray(hookRes.data) ? hookRes.data.length : 0;
            } catch {
              return 0;
            }
          })),
        ]);

        const allForms = projectForms.flat();
        const formsWithCounts = await Promise.all(allForms.map(async (form) => {
          const submissionsResponse = await apiRequest(
            `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}/submissions?limit=1`,
            accessToken,
            { signal: controller.signal },
          );
          const total = Number(submissionsResponse.meta?.total);
          if (!Number.isFinite(total)) {
            throw new Error('The server returned invalid submission totals.');
          }

          return {
            id: form.id,
            name: form.name,
            slug: form.slug,
            projectId: form.projectId,
            responses: total,
            updated: form.updated_at
              ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(form.updated_at))
              : '—',
            status: form.is_active ? 'Active' : 'Draft',
          };
        }));

        if (!controller.signal.aborted) {
          setProjects(loadedProjects);
          setForms(formsWithCounts);
          setWebhookCount(projectWebhooks.reduce((sum, n) => sum + n, 0));
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setLoadError(true);
          setError(requestError instanceof TypeError
            ? 'Unable to reach the dashboard service. Check your connection and try again.'
            : requestError.message || 'Unable to load your workspace.');
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    loadDashboard();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  useEffect(() => {
    if (!projects.some((project) => project.id === selectedProjectId)) {
      setSelectedProjectId(projects[0]?.id || '');
    }
  }, [projects, selectedProjectId]);

  const filteredForms = forms.filter((form) => {
    const matchesProject = !selectedProjectId || form.projectId === selectedProjectId;
    const matchesSearch = form.name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || form.status.toLowerCase() === statusFilter;
    return matchesProject && matchesSearch && matchesStatus;
  });

  const totalResponses = forms.reduce((total, form) => total + form.responses, 0);
  const activeFormCount = forms.filter((form) => form.status === 'Active').length;
  const greetingName = user?.name?.trim().split(/\s+/)[0] || 'there';
  const initials = user?.name?.trim().charAt(0).toUpperCase() || 'F';
  const selectedProject = projects.find((project) => project.id === selectedProjectId);

  function dismissTutorial() {
    if (tutorialStorageKey) window.localStorage.setItem(tutorialStorageKey, 'true');
    setIsTutorialOpen(false);
  }

  function selectProject(projectId) {
    setSelectedProjectId(projectId);
    setSearch('');
    setActiveView('forms');
  }

  async function createQuickProject(event) {
    event.preventDefault();
    const name = quickProjectName.trim();
    if (!name) return;
    setError('');
    setIsCreatingQuickProject(true);
    try {
      const result = await apiRequest('/projects', accessToken, {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      if (!result.data?.id) throw new Error('Invalid project response.');
      setProjects((current) => [result.data, ...current]);
      setSelectedProjectId(result.data.id);
      setQuickProjectName('');
      setNotice(`Project "${result.data.name}" created. You can now create your first form.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to create project.');
    } finally {
      setIsCreatingQuickProject(false);
    }
  }

  async function changeFormStatus(form) {
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}`,
        accessToken,
        {
          method: 'PATCH',
          body: JSON.stringify({ is_active: form.status !== 'Active' }),
        },
      );
      setForms((currentForms) => currentForms.map((currentForm) => (
        currentForm.id === form.id
          ? { ...currentForm, status: result.data?.is_active ? 'Active' : 'Draft' }
          : currentForm
      )));
      setNotice(`${form.name} is now ${result.data?.is_active ? 'active' : 'paused'}.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to update this form.');
    }
  }

  async function renameForm(form) {
    const name = renameValue.trim();
    if (!name || name === form.name) {
      setRenamingFormId('');
      return;
    }
    try {
      const result = await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}`,
        accessToken,
        { method: 'PATCH', body: JSON.stringify({ name: name.trim() }) },
      );
      setForms((currentForms) => currentForms.map((currentForm) => (
        currentForm.id === form.id ? { ...currentForm, name: result.data?.name || name.trim() } : currentForm
      )));
      setRenamingFormId('');
      setNotice('Form name updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to rename this form.');
    }
  }

  async function removeForm(form) {
    try {
      await apiRequest(
        `/projects/${encodeURIComponent(form.projectId)}/forms/${encodeURIComponent(form.id)}`,
        accessToken,
        { method: 'DELETE' },
      );
      setForms((currentForms) => currentForms.filter((currentForm) => currentForm.id !== form.id));
      setSelectedFormDetailsId((currentId) => currentId === form.id ? '' : currentId);
      setDeletingFormId('');
      setNotice(`${form.name} was deleted.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete this form.');
    }
  }

  return (
    <main className="dashboard-shell">
      {isTutorialOpen && <TutorialGuide onDismiss={dismissTutorial} />}
      <aside className="dashboard-sidebar">
        <BrandMark onClick={() => setActiveView('overview')} />
        <div className="workspace-switcher">
          <span className="workspace-avatar">{(selectedProject?.name || 'P').charAt(0).toUpperCase()}</span>
          <span className="workspace-name">
            <strong>{selectedProject?.name || 'No project'}</strong>
            <small>{user?.email || 'Workspace'}</small>
          </span>
          <select
            className="workspace-project-select"
            aria-label="Select project"
            value={selectedProjectId}
            onChange={(event) => selectProject(event.target.value)}
            disabled={isLoading || projects.length === 0}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </div>

        <nav className="dashboard-nav" aria-label="Workspace navigation">
          <button className={`dashboard-nav-item${activeView === 'overview' ? ' active' : ''}`} type="button" onClick={() => setActiveView('overview')}>
            <LayoutDashboard size={17} /> Overview
          </button>
          <button className={`dashboard-nav-item${activeView === 'forms' ? ' active' : ''}`} type="button" onClick={() => setActiveView('forms')}>
            <FileText size={17} /> Forms
            <span className="nav-count tabular-nums">{forms.length}</span>
          </button>
          <button className={`dashboard-nav-item${activeView === 'projects' ? ' active' : ''}`} type="button" onClick={() => setActiveView('projects')}>
            <Shapes size={17} /> Projects
            <span className="nav-count tabular-nums">{projects.length}</span>
          </button>
          <button className={`dashboard-nav-item${activeView === 'responses' ? ' active' : ''}`} type="button" onClick={() => setActiveView('responses')}>
            <Inbox size={17} /> Responses
            <span className="nav-count tabular-nums">{totalResponses}</span>
          </button>
          <button className={`dashboard-nav-item${activeView === 'webhooks' ? ' active' : ''}`} type="button" onClick={() => setActiveView('webhooks')}>
            <Webhook size={17} /> Webhooks
            <span className="nav-count tabular-nums">{webhookCount}</span>
          </button>
          <button className={`dashboard-nav-item${activeView === 'settings' ? ' active' : ''}`} type="button" onClick={() => setActiveView('settings')}>
            <Settings2 size={17} /> Settings
          </button>
          <button className="dashboard-nav-item" type="button" onClick={() => setIsTutorialOpen(true)}>
            <BookOpen size={17} /> Quick Guide
          </button>
        </nav>

        <div className="sidebar-bottom">
          <button className="profile-button" type="button" onClick={() => setActiveView('settings')} aria-label="Open account settings">
            <span className="profile-avatar">{initials}</span>
            <span><strong>{user?.name || 'Account'}</strong><small>{user?.email || 'Account settings'}</small></span>
            <Settings2 size={15} />
          </button>
          <button className="sidebar-signout" type="button" onClick={onLogout}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <section className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            {selectedProject && (
              <>
                <span>{selectedProject.name}</span>
                <span>/</span>
              </>
            )}
            <strong>{VIEW_LABELS[activeView] || 'Overview'}</strong>
          </div>
          <div className="topbar-actions">
            <a className="topbar-docs-link" href={API_DOCS_URL} target="_blank" rel="noreferrer">
              API Docs <ExternalLink size={13} />
            </a>
            <button
              className="create-form-button"
              type="button"
              onClick={() => selectedProject ? onCreateForm(selectedProject) : setActiveView('projects')}
              disabled={isLoading || loadError}
            >
              <Plus size={16} /> {selectedProject ? 'New form' : 'Create project'}
            </button>
          </div>
        </header>

        <div className="dashboard-content">
          {['overview', 'forms'].includes(activeView) && (
            <div className="dashboard-heading">
              <div>
                <div className="dashboard-eyebrow tabular-nums">{today}</div>
                <h1>{activeView === 'forms' ? 'Forms' : `Welcome back, ${greetingName}`}</h1>
                <p>{activeView === 'forms' ? 'Manage schemas, hosted pages, and JSON submission endpoints.' : 'Projects, forms, endpoints, and recent submissions across your workspace.'}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="dashboard-notice dashboard-error" role="alert">
              {error}
              {loadError && (
                <button type="button" onClick={() => setReloadKey((currentKey) => currentKey + 1)}>
                  Retry
                </button>
              )}
            </div>
          )}
          {notice && (
            <div className="dashboard-notice" role="status">
              <Check size={16} /> {notice}
              <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice">×</button>
            </div>
          )}

          {activeView === 'projects' ? (
            <ProjectsPanel
              accessToken={accessToken}
              projects={projects}
              onProjectCreated={(project) => {
                setProjects((currentProjects) => [project, ...currentProjects]);
                setSelectedProjectId(project.id);
              }}
              onProjectUpdated={(updatedProject) => setProjects((currentProjects) => currentProjects.map((project) => (
                project.id === updatedProject.id ? updatedProject : project
              )))}
              onProjectDeleted={(projectId) => {
                setProjects((currentProjects) => currentProjects.filter((project) => project.id !== projectId));
                setForms((currentForms) => currentForms.filter((form) => form.projectId !== projectId));
              }}
            />
          ) : activeView === 'webhooks' ? (
            <WebhooksPanel accessToken={accessToken} projects={projects} />
          ) : activeView === 'responses' ? (
            <ResponsesPanel
              forms={forms}
              accessToken={accessToken}
              onNotice={setNotice}
              initialFormId={selectedResponseFormId}
            />
          ) : activeView === 'settings' ? (
            <AccountSettings
              accessToken={accessToken}
              user={user}
              onUserUpdated={onUserUpdated}
              onLogout={onLogout}
            />
          ) : (
            <>
              {activeView === 'overview' && (
                <div className="stats-grid">
                  <article className="stat-card">
                    <div className="stat-card-top"><span>Total responses</span></div>
                    <div className="stat-value tabular-nums">{isLoading || loadError ? '—' : totalResponses}</div>
                    <div className="stat-foot"><span>Across all forms</span></div>
                  </article>
                  <article className="stat-card">
                    <div className="stat-card-top"><span>Active forms</span></div>
                    <div className="stat-value tabular-nums">{isLoading || loadError ? '—' : activeFormCount}</div>
                    <div className="stat-foot"><span>Accepting submissions</span></div>
                  </article>
                  <article className="stat-card">
                    <div className="stat-card-top"><span>Projects</span></div>
                    <div className="stat-value tabular-nums">{isLoading || loadError ? '—' : projects.length}</div>
                    <div className="stat-foot"><span>Organized workspaces</span></div>
                  </article>
                  <article className="stat-card">
                    <div className="stat-card-top"><span>Webhooks</span></div>
                    <div className="stat-value tabular-nums">{isLoading || loadError ? '—' : webhookCount}</div>
                    <div className="stat-foot"><span>HTTPS endpoints</span></div>
                  </article>
                </div>
              )}

              {!isLoading && !loadError && projects.length === 0 && (
                <section className="onboarding-card" aria-label="Create your first project">
                  <div>
                    <h3>Start by creating a project</h3>
                    <p>Forms belong to a project. Create one to open the form builder, hosted URLs, and webhooks.</p>
                  </div>
                  <form className="onboarding-form" onSubmit={createQuickProject}>
                    <input
                      type="text"
                      value={quickProjectName}
                      onChange={(e) => setQuickProjectName(e.target.value)}
                      placeholder="e.g. Personal Site"
                      maxLength={120}
                      required
                      disabled={isCreatingQuickProject}
                    />
                    <button type="submit" className="create-form-button" disabled={isCreatingQuickProject || !quickProjectName.trim()}>
                      <Plus size={15} /> {isCreatingQuickProject ? 'Creating...' : 'Create project'}
                    </button>
                  </form>
                </section>
              )}

              <section className={`forms-section${activeView === 'forms' ? ' all-forms' : ''}`}>
                <div className="section-heading">
                  <div>
                    <h2>{activeView === 'forms' ? 'Project forms' : 'Recent forms'}</h2>
                    <p>{selectedProject ? `Showing forms in ${selectedProject.name}.` : 'Create a project to start adding forms.'}</p>
                  </div>
                  <div className="forms-controls">
                    <div className="segmented-control" role="group" aria-label="Filter forms by status">
                      <button type="button" className={statusFilter === 'all' ? 'active' : ''} onClick={() => setStatusFilter('all')}>All</button>
                      <button type="button" className={statusFilter === 'active' ? 'active' : ''} onClick={() => setStatusFilter('active')}>Active</button>
                      <button type="button" className={statusFilter === 'draft' ? 'active' : ''} onClick={() => setStatusFilter('draft')}>Draft</button>
                    </div>
                    <label className="form-search">
                      <Search size={15} />
                      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search forms" aria-label="Search forms" />
                    </label>
                    {activeView !== 'forms' && (
                      <button
                        className="view-all-button"
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setActiveView('forms');
                        }}
                      >
                        View all <ArrowUpRight size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="forms-table">
                  <div className="forms-table-head"><span>Form name</span><span>Responses</span><span>Updated</span><span>Status</span><span /></div>
                  {isLoading && (
                    <div className="skeleton-list" aria-busy="true" aria-label="Loading forms">
                      <div className="skeleton-row" />
                      <div className="skeleton-row" />
                      <div className="skeleton-row" />
                    </div>
                  )}
                  {loadError && <div className="empty-forms">Your forms could not be loaded.</div>}
                  {!isLoading && filteredForms.map((form) => (
                    <div className="form-list-item" key={form.id}>
                      <div className="form-row">
                        <div className="form-name-cell">
                          <span className="form-file-icon"><FileText size={16} /></span>
                          {renamingFormId === form.id ? (
                            <form
                              className="inline-form-rename"
                              onSubmit={(event) => {
                                event.preventDefault();
                                renameForm(form);
                              }}
                            >
                              <input
                                aria-label={`New name for ${form.name}`}
                                value={renameValue}
                                onChange={(event) => setRenameValue(event.target.value)}
                                maxLength={120}
                                autoFocus
                                required
                              />
                              <button type="submit" aria-label="Save form name" title="Save name"><Check size={14} /></button>
                              <button type="button" aria-label="Cancel form rename" title="Cancel" onClick={() => setRenamingFormId('')}><ArrowLeft size={14} /></button>
                            </form>
                          ) : (
                            <div className="form-name-stack">
                              <strong>{form.name}</strong>
                              {form.slug && <span className="form-slug-text">/s/{form.slug}</span>}
                            </div>
                          )}
                        </div>
                        <span className="form-response-count tabular-nums">{form.responses}</span>
                        <span className="form-updated tabular-nums">{form.updated}</span>
                        <span className={`form-status ${form.status.toLowerCase()}`}>{form.status}</span>
                        <div className="row-actions">
                          <button
                            className="row-action-button"
                            type="button"
                            aria-label={`Rename ${form.name}`}
                            title="Rename form"
                            onClick={() => {
                              setRenameValue(form.name);
                              setRenamingFormId(form.id);
                              setDeletingFormId('');
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            className="row-action-button"
                            type="button"
                            aria-label={`${selectedFormDetailsId === form.id ? 'Hide' : 'View'} details for ${form.name}`}
                            title="Inspect fields, snippets, and API key"
                            onClick={() => setSelectedFormDetailsId((currentId) => currentId === form.id ? '' : form.id)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            className="row-action-button"
                            type="button"
                            aria-label={`View responses for ${form.name}`}
                            title="View responses"
                            onClick={() => {
                              setSelectedResponseFormId(form.id);
                              setActiveView('responses');
                            }}
                          >
                            <Inbox size={15} />
                          </button>
                          <button
                            className="row-action-button"
                            type="button"
                            aria-label={`${form.status === 'Active' ? 'Pause' : 'Activate'} ${form.name}`}
                            title={form.status === 'Active' ? 'Pause form' : 'Activate form'}
                            onClick={() => changeFormStatus(form)}
                          >
                            <Check size={15} />
                          </button>
                          {form.slug && (
                            <button
                              className="row-action-button"
                              type="button"
                              aria-label={`Copy hosted form link for ${form.name}`}
                              title="Copy hosted form link"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(getHostedFormUrl(form.slug));
                                  setNotice('Hosted form link copied.');
                                } catch {
                                  setError('Clipboard access is unavailable in this browser.');
                                }
                              }}
                            >
                              <Copy size={15} />
                            </button>
                          )}
                          <button
                            className="row-action-button danger"
                            type="button"
                            aria-label={deletingFormId === form.id ? `Confirm delete ${form.name}` : `Delete ${form.name}`}
                            title={deletingFormId === form.id ? 'Confirm deletion' : 'Delete form'}
                            onClick={() => {
                              if (deletingFormId === form.id) {
                                removeForm(form);
                              } else {
                                setDeletingFormId(form.id);
                                setRenamingFormId('');
                              }
                            }}
                          >
                            {deletingFormId === form.id ? <Check size={15} /> : <Trash2 size={15} />}
                          </button>
                          {deletingFormId === form.id && (
                            <button
                              className="row-action-button"
                              type="button"
                              aria-label="Cancel form deletion"
                              title="Cancel deletion"
                              onClick={() => setDeletingFormId('')}
                            >
                              <ArrowLeft size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      {selectedFormDetailsId === form.id && (
                        <FormDetailsPanel
                          key={form.id}
                          accessToken={accessToken}
                          form={form}
                          onRotated={() => setNotice('The form API key was rotated. Update integrations using the previous key.')}
                        />
                      )}
                    </div>
                  ))}
                  {!isLoading && !loadError && filteredForms.length === 0 && (
                    <div className="empty-forms">
                      {search ? `No forms match "${search}".` : selectedProject ? 'No forms in this project yet. Click New form to build one.' : 'Create a project to add your first form.'}
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          <footer className="dashboard-footer">
            <span>FormSlug</span>
            <button type="button" onClick={onLogout}>Sign out <ArrowRight size={14} /></button>
          </footer>
        </div>
      </section>
    </main>
  );
}
