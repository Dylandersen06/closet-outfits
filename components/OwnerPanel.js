'use client';

import { useEffect, useState } from 'react';
import { jsonPost } from './shared';

// Only shown to the owner. The server checks again on every request.
export default function OwnerPanel() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [who, setWho] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [render, setRender] = useState(null);
  const [savingRender, setSavingRender] = useState(false);

  useEffect(() => {
    fetch('/api/owner/settings', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setRender(d.render))
      .catch(() => {});
  }, []);

  async function chooseRender(v) {
    const before = render;
    setRender(v);
    setSavingRender(true);
    try {
      const res = await jsonPost('/api/owner/settings', { render: v });
      if (!res.ok) throw new Error();
    } catch {
      setRender(before);
    } finally {
      setSavingRender(false);
    }
  }

  async function load() {
    try {
      const res = await fetch('/api/owner/stats', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStats(data);
    } catch {
      setError("Couldn't load the numbers.");
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function grant(pro) {
    if (!who.trim()) return;
    setBusy(true);
    setMsg('');
    try {
      const res = await jsonPost('/api/owner/grant', { username: who.replace(/^@/, ''), pro });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMsg(pro ? `@${data.user} now has Pro for free.` : `@${data.user} is back on Free.`);
      setWho('');
      load();
    } catch (e) {
      setMsg(e.message || 'That didn’t work.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner">
      <span className="eyebrow">Owner</span>
      <h3>Your app at a glance</h3>
      {error && <p className="error">{error}</p>}
      {stats && (
        <>
          <div className="ownerStats">
            <div><strong>{stats.accounts}</strong><span>accounts</span></div>
            <div><strong>{stats.pro}</strong><span>on Pro</span></div>
            <div><strong>{stats.newThisWeek}</strong><span>new this week</span></div>
            <div><strong>{stats.usage.scan}</strong><span>photo scans this month</span></div>
            <div><strong>{stats.usage.style}</strong><span>outfit requests this month</span></div>
            <div><strong>{stats.usage.render || 0}</strong><span>hanger photos this month</span></div>
          </div>

          <div className="field" role="group" aria-label="Hanger photo quality">
            <span className="fieldLabel">Hanger photos</span>
            <div className="tags">
              <button type="button" className={render === 'budget' ? 'tag on' : 'tag'} aria-pressed={render === 'budget'} onClick={() => chooseRender('budget')} disabled={savingRender || !render}>
                Budget · about 1¢
              </button>
              <button type="button" className={render === 'standard' ? 'tag on' : 'tag'} aria-pressed={render === 'standard'} onClick={() => chooseRender('standard')} disabled={savingRender || !render}>
                Standard · about 3.4¢
              </button>
            </div>
            <small className="hint">
              Applies to new pieces right away. If Budget can’t draw a piece, that piece uses Standard automatically.
            </small>
          </div>

          <div className="field">
            <label className="fieldLabel" htmlFor="grant">Give someone Pro for free</label>
            <div className="grantRow">
              <input id="grant" value={who} onChange={(e) => setWho(e.target.value)} placeholder="their username" autoCapitalize="none" />
              <button className="btn primary small" onClick={() => grant(true)} disabled={busy || !who.trim()}>Give Pro</button>
              <button className="btn ghost small" onClick={() => grant(false)} disabled={busy || !who.trim()}>Take back</button>
            </div>
            {msg && <p className="hint small">{msg}</p>}
          </div>

          {stats.recent.length > 0 && (
            <div className="people">
              <span className="fieldLabel">Newest accounts</span>
              <ul>
                {stats.recent.map((p) => (
                  <li key={p.user}>
                    <span>{p.name} <small>@{p.user}</small></span>
                    <small className={`planTag is-${p.plan === 'xl' ? 'pro' : p.plan}`}>{p.gift && p.plan !== 'free' ? 'gift' : p.plan === 'xl' ? 'pro xl' : p.plan}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
