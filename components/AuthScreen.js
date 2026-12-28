'use client';

import { useState } from 'react';
import { jsonPost, FITS } from './shared';
import Story from './Story';

export default function AuthScreen({ onDone, onSkip }) {
  const [mode, setMode] = useState('signup');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [fit, setFit] = useState('any');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await jsonPost(mode === 'signup' ? '/api/auth/signup' : '/api/auth/login', { username, password, displayName, fit });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      await onDone(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app authWrap">
      <form className="auth" onSubmit={submit}>
        <h1 className="wordmark">Closet</h1>
        <p className="hint">Snap your clothes, and get outfits picked for wherever you’re headed. Make an account so your closet follows you to any phone or computer.</p>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'tab on' : 'tab'} onClick={() => setMode('signup')}>
            Create account
          </button>
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'tab on' : 'tab'} onClick={() => setMode('login')}>
            Sign in
          </button>
        </div>
        {mode === 'signup' && (
          <label className="field">
            <span className="fieldLabel">Your name</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" placeholder="e.g. Dylan" />
          </label>
        )}
        {mode === 'signup' && (
          <div className="field" role="group" aria-label="Who are we styling?">
            <span className="fieldLabel">Who are we styling?</span>
            <div className="tags">
              {FITS.map(([id, label]) => (
                <button key={id} type="button" className={fit === id ? 'tag on' : 'tag'} aria-pressed={fit === id} onClick={() => setFit(id)}>
                  {label}
                </button>
              ))}
            </div>
            <small className="hint">Sets the mannequin’s shape and the kind of outfits we suggest. You can change it anytime.</small>
          </div>
        )}
        <label className="field">
          <span className="fieldLabel">Username</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        </label>
        <label className="field">
          <span className="fieldLabel">Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            minLength={8}
            required
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'One sec…' : mode === 'signup' ? 'Create my account' : 'Sign in'}
        </button>
        <button type="button" className="linkBtn" onClick={onSkip}>Try it without an account (saves on this device only)</button>
        <Story />
      </form>
    </main>
  );
}

