'use client';

import { useEffect, useState } from 'react';
import { jsonPost, FITS } from './shared';
import { feel, feelOn, setFeel } from '../lib/feel';
import Story from './Story';
import OwnerPanel from './OwnerPanel';

const FEATURES = {
  free: ['Up to 150 pieces in your closet', '30 photo scans a month', '10 hanger photos a month', '10 outfit requests a month'],
  pro: ['Up to 150 pieces in your closet', 'Unlimited photo scans', 'Hundreds of hanger photos', 'Unlimited outfit requests'],
  xl: ['More than 150 pieces — no closet limit', 'Everything in Pro'],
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

function SoundSwitch() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(feelOn()), []);
  return (
    <div className="field" role="group" aria-label="Sounds and vibration">
      <span className="fieldLabel">Sounds and vibration</span>
      <div className="tags">
        {[[true, 'On'], [false, 'Off']].map(([v, label]) => (
          <button key={label} type="button" className={on === v ? 'tag on' : 'tag'} aria-pressed={on === v} onClick={() => { setFeel(v); setOn(v); if (v) feel('hanger'); }}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function FitPicker({ fit, onFit }) {
  return (
    <>
    <SoundSwitch />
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
    </>
  );
}

export default function AccountView({ me, pieces = 0, onChanged, fit, onFit, onSignIn, onSignOut }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const [confirmXl, setConfirmXl] = useState(false);
  const [done, setDone] = useState('');

  async function upgradeXl() {
    setBusy('xl');
    setError('');
    try {
      const res = await jsonPost('/api/billing/upgrade', {});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      setConfirmXl(false);
      setDone('You’re on Pro XL. Add as many pieces as you like.');
      onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function go(path, body = {}) {
    setBusy(path + (body.plan || ''));
    setError('');
    try {
      const res = await jsonPost(path, body);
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

  const plan = me.plan;
  const paid = plan === 'pro' || plan === 'xl';
  const limits = me.limits?.[plan] || {};
  const limit = me.pieceLimit || 150;
  const overLimit = !me.owner && plan !== 'xl' && pieces >= limit;

  const card = (id, title, price, feats, action) => (
    <div className={plan === id ? `plan current${id !== 'free' ? ' pro' : ''}` : `plan${id !== 'free' ? ' pro' : ''}`}>
      <span className="eyebrow">{title}</span>
      <p className="price">{price}</p>
      <ul>{feats.map((f) => <li key={f}>{f}</li>)}</ul>
      {plan === id ? <p className="badge">Your plan</p> : action}
    </div>
  );
  const soon = <p className="hint small">Payments are coming soon.</p>;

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

      {!me.owner && plan !== 'xl' && (
        <Meter label="Pieces in your closet" used={pieces} limit={limit} />
      )}
      {overLimit && (
        <p className="note">Your closet is full at {limit} pieces. Closets over {limit} pieces are on Pro XL ({me.priceXl}).</p>
      )}
      {done && <p className="note">{done}</p>}

      {me.owner ? (
        <div className="plan current">
          <span className="eyebrow">Owner</span>
          <p className="price">Free forever</p>
          <ul><li>No closet limit</li><li>Unlimited photo scans</li><li>Unlimited hanger photos</li><li>Unlimited outfit requests</li><li>No payment needed</li></ul>
          <p className="badge">Your plan</p>
        </div>
      ) : (
        <>
          <div className="plans">
            {card('free', 'Free', '$0', FEATURES.free, null)}
            {card(
              'pro',
              'Pro',
              me.price,
              FEATURES.pro,
              plan === 'free' ? (
                me.billing ? (
                  <button className="btn primary wide" onClick={() => go('/api/billing/checkout', { plan: 'pro' })} disabled={!!busy}>
                    {busy === '/api/billing/checkoutpro' ? 'Opening checkout…' : 'Go Pro'}
                  </button>
                ) : soon
              ) : null
            )}
            {card(
              'xl',
              'Pro XL',
              me.priceXl,
              FEATURES.xl,
              !me.billingXl ? (
                soon
              ) : plan === 'pro' ? (
                confirmXl ? (
                  <div className="confirm">
                    <p className="hint small">
                      Your plan changes from {me.price} to {me.priceXl}. Stripe charges just the difference for the rest of this month.
                    </p>
                    <div className="row">
                      <button className="btn ghost small" onClick={() => setConfirmXl(false)} disabled={busy === 'xl'}>Not now</button>
                      <button className="btn primary small" onClick={upgradeXl} disabled={busy === 'xl'}>
                        {busy === 'xl' ? 'Upgrading…' : `Yes, switch to ${me.priceXl}`}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="btn primary wide" onClick={() => setConfirmXl(true)}>Upgrade to XL</button>
                )
              ) : (
                <button className="btn primary wide" onClick={() => go('/api/billing/checkout', { plan: 'xl' })} disabled={!!busy}>
                  {busy === '/api/billing/checkoutxl' ? 'Opening checkout…' : 'Go Pro XL'}
                </button>
              )
            )}
          </div>

          {me.hasBilling && (
            <button className="btn ghost" onClick={() => go('/api/billing/portal')} disabled={!!busy}>
              {busy === '/api/billing/portal' ? 'Opening…' : 'Manage subscription or cancel'}
            </button>
          )}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {!paid && !me.owner && me.usage && (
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
