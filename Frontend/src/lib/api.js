export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

export const API_DOCS_URL = API_BASE_URL.endsWith('/api/v1')
  ? `${API_BASE_URL.slice(0, -7)}/api/docs`
  : `${API_BASE_URL}/docs`;

export function getPublicFormUrl(slug) {
  const apiOrigin = API_BASE_URL.endsWith('/api/v1')
    ? API_BASE_URL.slice(0, -7)
    : API_BASE_URL;
  return `${apiOrigin || window.location.origin}/f/${encodeURIComponent(slug)}`;
}

export function getPublicFormApiPath(slug) {
  return `/f/${encodeURIComponent(slug)}`;
}

export function getHostedFormUrl(slug) {
  return `${window.location.origin}/s/${encodeURIComponent(slug)}`;
}

export function makeSampleSubmission(fields) {
  return Object.fromEntries(fields.map((field) => {
    const type = String(field.type || '').toUpperCase();
    if (type === 'EMAIL') return [field.key, 'ada@example.com'];
    if (type === 'SELECT') return [field.key, field.options?.[0] || ''];
    if (type === 'CHECKBOX') return [field.key, Boolean(field.required)];
    return [field.key, `Sample ${field.label || 'response'}`];
  }));
}

let sessionRestorePromise;
let accessTokenRefreshPromise;
let activeAccessToken = '';

export function setActiveAccessToken(token) {
  activeAccessToken = token || '';
}

export function getActiveAccessToken() {
  return activeAccessToken;
}

export async function refreshAccessToken() {
  if (!accessTokenRefreshPromise) {
    accessTokenRefreshPromise = (async () => {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error('Unable to refresh your session. Please sign in again.');

      const result = await response.json();
      const token = result.data?.accessToken;
      if (!token) throw new Error('The server returned an invalid session response.');
      activeAccessToken = token;
      return token;
    })().finally(() => {
      accessTokenRefreshPromise = undefined;
    });
  }
  return accessTokenRefreshPromise;
}

export async function apiRequest(path, token, options = {}, hasRetried = false) {
  const requestToken = activeAccessToken || token;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
      ...options.headers,
    },
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }

  if (!response.ok) {
    if (response.status === 401 && requestToken && !hasRetried && path !== '/auth/logout') {
      const refreshedToken = await refreshAccessToken();
      if (refreshedToken) return apiRequest(path, refreshedToken, options, true);
    }
    const validationMessage = Array.isArray(result.details)
      ? result.details.map((detail) => detail?.message).filter(Boolean).join(' ')
      : '';
    throw new Error(validationMessage || result.error || result.message || 'The request failed. Please try again.');
  }

  return result;
}

export function restoreSession() {
  if (!sessionRestorePromise) {
    sessionRestorePromise = (async () => {
      const token = await refreshAccessToken();
      if (!token) return null;
      const userResponse = await apiRequest('/users/me', token);
      if (!userResponse.data?.id) throw new Error('The server returned an invalid user response.');
      return { token, user: userResponse.data };
    })().finally(() => {
      sessionRestorePromise = undefined;
    });
  }
  return sessionRestorePromise;
}
