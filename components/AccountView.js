'use client';

import { useState } from 'react';
import { jsonPost, FITS } from './shared';
import Story from './Story';
import OwnerPanel from './OwnerPanel';

const FEATURES = {
  free: ['30 photo scans a month', '10 hanger photos a month', '10 outfit requests a month', 'Closet saved to your account'],
  pro: ['Unlimited photo scans', 'Hundreds of hanger photos', 'Unlimited outfit requests', 'Everything in Free'],
};

function Meter({ label, used, limit }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="meter">
      <div className="meterTop">
        <span>{label}</span>
        <span>{used} / {limit}</span>
      </div>
      <div className="bar" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={label}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function FitPicker({ fit, onFit }) {
  return (
    <div className="field" role="group" aria-label="Who are we styling?">
      <span className="fieldLabel">Who are we styling?</span>
      <div className="tags">
        {FITS.map(([id, label]) => (
          <button key={id} type="button" className={fit === id ? 'tag on' : 'tag'} aria-pressed={fit === id} onClick={() => onFit(id)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AccountView({ me, fit, onFit, onSignIn, onSignOut }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function go(path) {
    setBusy(path);
    setError('');
    try {
      const res = await jsonPost(path, {});
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Something went wrong.');
      window.location.href = data.url;
    } catch (e) {
      setError(e.message);
      setBusy('');
    }
  }

  if (!me.profiles) {
    return (
      <section className="account">
        <h2 className="section">Account</h2>
        <p className="hint">Accounts aren’t switched on for this app yet, so your closet is saved on this device.</p>
        <FitPicker fit={fit} onFit={onFit} />
        <Story />
      </section>
    );
  }

  if (!me.user) {
    return (
      <section className="account">
        <h2 className="section">Account</h2>
        <p className="hint">Make an account to save your closet everywhere and use the AI stylist.</p>
        <button className="btn primary" onClick={onSignIn}>Create account or sign in</button>
        <FitPicker fit={fit} onFit={onFit} />
        <Story />
      </section>
    );
  }

  const pro = me.plan === 'pro';
  const limits = me.limits?.[me.plan] || {};

  return (
    <section className="account">
      <h2 className="section">Account</h2>
      <div className="who">
        <div className="avatar big" aria-hidden="true">{(me.displayName || me.user).charAt(0).toUpperCase()}</div>
        <div>
          <strong>{me.displayName || me.user}</strong>
          <small>@{me.user}</small>
        </div>
        <button className="btn ghost small" onClick={onSignOut}>Sign out</button>
      </div>
      <FitPicker fit={fit} onFit={onFit} />

      {me.owner ? (
        <div className="plan current">
          <span className="eyebrow">Owner</span>
          <p className="price">Free forever</p>
          <ul><li>Unlimited photo scans</li><li>Unlimited hanger photos</li><li>Unlimited outfit requests</li><li>No payment needed</li></ul>
          <p className="badge">Your plan</p>
        </div>
      ) : (
        <>
      <div className="plans">
          <div className={pro ? 'plan' : 'plan current'}>
            <span className="eyebrow">Free</span>
            <p className="price">$0</p>
            <ul>{FEATURES.free.map((f) => <li key={f}>{f}</li>)}</ul>
            {!pro && <p className="badge">Your plan</p>}
          </div>
          <div className={pro ? 'plan pro current' : 'plan pro'}>
            <span className="eyebrow">Pro</span>
            <p className="price">{me.price}</p>
            <ul>{FEATURES.pro.map((f) => <li key={f}>{f}</li>)}</ul>
            {pro ? (
              <p className="badge">Your plan</p>
            ) : me.billing ? (
              <button className="btn primary wide" onClick={() => go('/api/billing/checkout')} disabled={!!busy}>
                {busy === '/api/billing/checkout' ? 'Opening checkout…' : 'Go Pro'}
              </button>
            ) : (
              <p className="hint small">Payments are coming soon.</p>
            )}
          </div>
        </div>
  
        {me.hasBilling && (
          <button className="btn ghost" onClick={() => go('/api/billing/portal')} disabled={!!busy}>
            {busy === '/api/billing/portal' ? 'Opening…' : 'Manage subscription or cancel'}
          </button>
        )}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {!pro && !me.owner && me.usage && (
        <div className="usage">
          <span className="eyebrow">This month</span>
          <Meter label="Photo scans" used={me.usage.scan || 0} limit={limits.scan || 30} />
          <Meter label="Outfit requests" used={me.usage.style || 0} limit={limits.style || 10} />
          <Meter label="Hanger photos" used={me.usage.render || 0} limit={limits.render || 10} />
        </div>
      )}
      {me.owner && <OwnerPanel />}
      {!me.owner && <p className="hint small">Payments are handled securely by Stripe. Cancel anytime.</p>}
      <Story />
    </section>
  );
}
