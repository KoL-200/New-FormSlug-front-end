import { useState } from 'react';
import { apiRequest } from '../lib/api.js';

export function AccountSettings({ accessToken, user, onUserUpdated, onLogout }) {
  const [name, setName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function updateProfile(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const result = await apiRequest('/users/me', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim() }),
      });
      onUserUpdated(result.data);
      setNotice('Your profile has been updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update your profile.');
    } finally {
      setIsSaving(false);
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      await apiRequest('/users/me/password', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Your password has been changed.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to change your password.');
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteAccount() {
    setError('');
    setIsSaving(true);
    try {
      await apiRequest('/users/me', accessToken, { method: 'DELETE' });
      onLogout();
    } catch (requestError) {
      setError(requestError.message || 'Unable to schedule account deletion.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="settings-panel" aria-label="Account settings">
      <div className="settings-heading">
        <div>
          <h2>Account settings</h2>
          <p>Manage your workspace identity, credentials, and account lifecycle.</p>
        </div>
      </div>
      {error && <div className="dashboard-notice dashboard-error" role="alert">{error}</div>}
      {notice && <div className="dashboard-notice" role="status">{notice}</div>}
      <form className="settings-card" onSubmit={updateProfile}>
        <div><h3>Profile</h3><p>Update the display name associated with your workspace.</p></div>
        <label className="settings-field">
          <span>Full name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
        </label>
        <label className="settings-field">
          <span>Email address</span>
          <input value={user?.email || ''} type="email" readOnly />
        </label>
        <button className="settings-submit" type="submit" disabled={isSaving}>Save profile</button>
      </form>
      <form className="settings-card" onSubmit={updatePassword}>
        <div><h3>Change password</h3><p>Choose a new password with at least 8 characters.</p></div>
        <label className="settings-field">
          <span>Current password</span>
          <input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} minLength={8} required />
        </label>
        <label className="settings-field">
          <span>New password</span>
          <input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required />
        </label>
        <button className="settings-submit" type="submit" disabled={isSaving}>Update password</button>
      </form>
      <div className="settings-card settings-danger-zone">
        <div><h3>Delete account</h3><p>Schedules your account, projects, and forms for permanent removal after a 30-day recovery window.</p></div>
        {confirmDelete ? (
          <div className="settings-delete-confirm" role="group" aria-label="Confirm account deletion">
            <span>Schedule deletion for this account?</span>
            <button className="settings-delete" type="button" onClick={deleteAccount} disabled={isSaving}>
              {isSaving ? 'Scheduling...' : 'Confirm deletion'}
            </button>
            <button className="settings-cancel" type="button" onClick={() => setConfirmDelete(false)} disabled={isSaving}>Cancel</button>
          </div>
        ) : (
          <button className="settings-delete" type="button" onClick={() => setConfirmDelete(true)} disabled={isSaving}>Schedule deletion</button>
        )}
      </div>
    </section>
  );
}
