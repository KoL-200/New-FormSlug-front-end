import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from 'lucide-react';
import { API_BASE_URL, API_DOCS_URL, setActiveAccessToken } from '../lib/api.js';
import { BrandMark } from './BrandMark.jsx';

const STUDIO_SAMPLES = {
  endpoint: {
    label: 'JSON /f/:slug',
    code: `POST /f/contact-desk
Content-Type: application/json

{
  "full_name": "Ada Lovelace",
  "work_email": "ada@analytical.io",
  "topic": "Engineering"
}`,
  },
  webhook: {
    label: 'Webhook event',
    code: `POST https://api.yoursite.dev/hooks/formslug
X-Webhook-Signature: t=1764681200,v1=7f4b2c8e...

{
  "event": "submission.created",
  "data": {
    "full_name": "Ada Lovelace",
    "work_email": "ada@analytical.io",
    "topic": "Engineering"
  }
}`,
  },
};

function Field({ id, label, type = 'text', value, onChange, placeholder, icon: Icon, autoComplete, trailing, disabled }) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <Icon className="input-icon" size={17} strokeWidth={1.8} aria-hidden="true" />
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          required
        />
        {trailing}
      </span>
    </label>
  );
}

export function AuthView({ initialMode = 'register', onAuthenticated }) {
  const [mode, setMode] = useState(initialMode);
  const [studioTab, setStudioTab] = useState('hosted');
  const [demoName, setDemoName] = useState('Ada Lovelace');
  const [demoEmail, setDemoEmail] = useState('ada@analytical.io');
  const [demoTopic, setDemoTopic] = useState('Engineering');
  const [demoSent, setDemoSent] = useState(false);
  const [copiedTab, setCopiedTab] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const isRegister = mode === 'register';

  function changeMode(nextMode) {
    setMode(nextMode);
    setPassword('');
    setError('');
    setNotice('');
  }

  async function copyStudioCode(tabKey) {
    const snippet = STUDIO_SAMPLES[tabKey]?.code;
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedTab(tabKey);
      window.setTimeout(() => setCopiedTab(''), 1600);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (password.length < 8) {
      setError('Your password must be at least 8 characters.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/${isRegister ? 'register' : 'login'}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isRegister
          ? { name: name.trim(), email, password }
          : { email, password }),
      });

      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error('The server returned an invalid response. Please try again.');
      }

      if (!response.ok) {
        const validationErrors = Array.isArray(result.details)
          ? result.details
            .map((detail) => detail?.field
              ? `${detail.field}: ${detail.message}`
              : detail?.message)
            .filter(Boolean)
            .join(' ')
          : '';
        throw new Error(validationErrors || result.error || 'Authentication failed. Please try again.');
      }

      if (isRegister) {
        setMode('login');
        setPassword('');
        setNotice('Account created. Sign in with your new credentials to open your workspace.');
        return;
      }

      if (!result.data?.accessToken || !result.data?.user) {
        throw new Error('The server returned an invalid sign-in response. Please try again.');
      }

      setActiveAccessToken(result.data.accessToken);
      onAuthenticated({ token: result.data.accessToken, user: result.data.user });
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'Unable to reach the authentication service. Check your connection and try again.'
        : requestError.message || 'Authentication failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="studio-shell">
      <section className="studio-story" aria-label="FormSlug capabilities">
        <div className="studio-story-grid" aria-hidden="true" />

        <div className="studio-story-top">
          <BrandMark light />
          <a className="studio-docs-link" href={API_DOCS_URL} target="_blank" rel="noreferrer">
            API Docs <ExternalLink size={13} />
          </a>
        </div>

        <div className="studio-story-copy">
          <h1>Build forms. Own every submission.</h1>
          <p>
            Publish hosted forms at <code>/s/:slug</code>, accept validated JSON at <code>/f/:slug</code>, export clean CSVs, and dispatch signed HTTPS webhooks from one focused workspace.
          </p>
        </div>

        <div className="studio-workbench">
          <div className="studio-workbench-bar">
            <div className="studio-segmented" role="tablist" aria-label="FormSlug preview">
              <button
                type="button"
                role="tab"
                aria-selected={studioTab === 'hosted'}
                className={studioTab === 'hosted' ? 'active' : ''}
                onClick={() => setStudioTab('hosted')}
              >
                Hosted /s/:slug
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioTab === 'endpoint'}
                className={studioTab === 'endpoint' ? 'active' : ''}
                onClick={() => setStudioTab('endpoint')}
              >
                JSON /f/:slug
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioTab === 'webhook'}
                className={studioTab === 'webhook' ? 'active' : ''}
                onClick={() => setStudioTab('webhook')}
              >
                Webhook
              </button>
            </div>

            {studioTab !== 'hosted' && (
              <button
                type="button"
                className="studio-copy-btn"
                onClick={() => copyStudioCode(studioTab)}
              >
                {copiedTab === studioTab ? <Check size={13} /> : <Copy size={13} />}
                {copiedTab === studioTab ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>

          {studioTab === 'hosted' ? (
            demoSent ? (
              <div className="studio-demo-success">
                <span className="studio-demo-check"><Check size={16} /></span>
                <h3>Payload validated</h3>
                <p>
                  Recorded response for <strong>{demoEmail}</strong> under topic <strong>{demoTopic}</strong>.
                </p>
                <button type="button" className="studio-demo-reset" onClick={() => setDemoSent(false)}>
                  Test again
                </button>
              </div>
            ) : (
              <form
                className="studio-demo-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  setDemoSent(true);
                }}
              >
                <div className="studio-demo-row">
                  <label>
                    <span>Full name</span>
                    <input
                      type="text"
                      value={demoName}
                      onChange={(e) => setDemoName(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    <span>Work email</span>
                    <input
                      type="email"
                      value={demoEmail}
                      onChange={(e) => setDemoEmail(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <label>
                  <span>Topic</span>
                  <select value={demoTopic} onChange={(e) => setDemoTopic(e.target.value)}>
                    <option value="Engineering">Engineering</option>
                    <option value="Product">Product</option>
                    <option value="Support">Support</option>
                  </select>
                </label>
                <button type="submit" className="studio-demo-submit">
                  Try interactive preview <ArrowRight size={14} />
                </button>
              </form>
            )
          ) : (
            <pre className="studio-code-block"><code>{STUDIO_SAMPLES[studioTab].code}</code></pre>
          )}
        </div>

        <div className="studio-story-foot">
          <span>5 validated field types</span>
          <span aria-hidden="true">·</span>
          <span>Honeypot spam filter</span>
          <span aria-hidden="true">·</span>
          <span>HMAC-SHA256 webhooks</span>
        </div>
      </section>

      <section className="studio-auth-panel" aria-label="Account access">
        <div className="studio-mobile-bar">
          <BrandMark />
          <a href={API_DOCS_URL} target="_blank" rel="noreferrer">API Docs</a>
        </div>

        <div className="auth-card">
          <div className="auth-heading">
            <h2>{isRegister ? 'Create your account' : 'Sign in to FormSlug'}</h2>
            <p>
              {isRegister
                ? 'Set up a workspace to manage projects, form schemas, and submissions.'
                : 'Enter your email and password to open your workspace.'}
            </p>
          </div>

          <div className="auth-tabs" role="group" aria-label="Authentication mode">
            <button
              className={`auth-tab${isRegister ? ' active' : ''}`}
              aria-pressed={isRegister}
              onClick={() => changeMode('register')}
              disabled={isLoading}
              type="button"
            >
              Create account
            </button>
            <button
              className={`auth-tab${!isRegister ? ' active' : ''}`}
              aria-pressed={!isRegister}
              onClick={() => changeMode('login')}
              disabled={isLoading}
              type="button"
            >
              Sign in
            </button>
          </div>

          {notice && <div className="notice-message" role="status"><Check size={16} />{notice}</div>}
          {error && <div className="error-message" role="alert">{error}</div>}

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <Field
                id="name"
                label="Full name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Jamie Parker"
                icon={UserRound}
                autoComplete="name"
                disabled={isLoading}
              />
            )}
            <Field
              id="email"
              label="Email address"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              icon={Mail}
              autoComplete="email"
              disabled={isLoading}
            />
            <Field
              id="password"
              label="Password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              icon={LockKeyhole}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              disabled={isLoading}
              trailing={
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  disabled={isLoading}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              }
            />

            <button className="submit-button" type="submit" disabled={isLoading}>
              <span>{isLoading
                ? (isRegister ? 'Creating account...' : 'Signing in...')
                : (isRegister ? 'Create account' : 'Sign in')}</span>
              {isLoading
                ? <span className="button-spinner" aria-hidden="true" />
                : <ArrowRight size={16} strokeWidth={2.2} />}
            </button>
          </form>

          <div className="auth-switch">
            <span>{isRegister ? 'Already have an account?' : 'Need an account?'}</span>
            <button type="button" disabled={isLoading} onClick={() => changeMode(isRegister ? 'login' : 'register')}>
              {isRegister ? 'Sign in' : 'Create one'}
            </button>
          </div>
        </div>

        <footer className="auth-footer-bar">
          <span>FormSlug</span>
          <a href={API_DOCS_URL} target="_blank" rel="noreferrer">OpenAPI Reference</a>
        </footer>
      </section>
    </main>
  );
}
