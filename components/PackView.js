'use client';

import { useEffect, useState } from 'react';
import { get, set, del } from 'idb-keyval';
import { jsonPost } from './shared';
import { useVoice } from './OutfitsView';
import { WeatherStrip, knownCoords, askCoords } from './Weather';
import { feel } from '../lib/feel';

const IDEAS = [
  'Spring break in Miami, 5 days',
  'Away game at Ohio State this weekend',
  'Home for the holidays, a week',
  'Ski weekend in Vermont',
  'Summer internship move-in in NYC',
];

const range = (a, b) => {
  const o = { month: 'short', day: 'numeric' };
  const s = new Date(`${a}T12:00:00`).toLocaleDateString('en-US', o);
  const e = new Date(`${b}T12:00:00`).toLocaleDateString('en-US', o);
  return a === b ? s : `${s} – ${e}`;
};
const dayName = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '');

export default function PackView({ items, byId, aiReady, onNeedPro, onNeedSignIn, fit = 'any' }) {
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [trip, setTrip] = useState(null); // the last packing list, kept on this phone
  const [checked, setChecked] = useState({});
  const [error, setError] = useState('');
  const voice = useVoice(setAsk);
  const sorted = items.filter((i) => i.category && i.status !== 'tagging');

  useEffect(() => {
    (async () => {
      const saved = await get('trip');
      if (saved?.trip) {
        setTrip(saved.trip);
        setChecked(saved.checked || {});
      }
    })();
  }, []);

  function keep(t, c) {
    set('trip', { trip: t, checked: c }).catch(() => {});
  }

  async function go(e) {
    e?.preventDefault();
    const text = ask.trim();
    if (!text || busy) return;
    setError('');
    if (!sorted.length) return setError('Add some clothes to your closet first.');
    if (!aiReady) return setError('Packing lists need the AI stylist, which isn’t set up here yet.');
    setBusy(true);
    try {
      const coords = await knownCoords();
      const res = await jsonPost('/api/pack', { items: sorted, ask: text, fit, coords });
      const data = await res.json();
      if (res.status === 401) return onNeedSignIn(data.message);
      if (res.status === 402) return onNeedPro(data.message);
      if (!res.ok) throw new Error(data.message);
      const t = { ask: text, ...data };
      setTrip(t);
      setChecked({});
      keep(t, {});
      setAsk('');
      feel('done');
    } catch (err) {
      setError(err.message || 'Packing hit a snag. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function toggle(key) {
    const next = { ...checked, [key]: !checked[key] };
    feel(next[key] ? 'pop' : 'tick');
    setChecked(next);
    keep(trip, next);
  }

  async function weatherHere() {
    const c = await askCoords();
    if (!c) return setError('Location is off, so I can’t get the weather near you.');
    const res = await jsonPost('/api/weather', { ...c, start: trip.start, end: trip.end });
    const data = await res.json().catch(() => ({}));
    if (data.weather) {
      const t = { ...trip, weather: data.weather };
      setTrip(t);
      keep(t, checked);
    }
  }

  function startOver() {
    setTrip(null);
    setChecked({});
    del('trip').catch(() => {});
  }

  if (trip) {
    const pieces = trip.pack.map((id) => byId[id]).filter(Boolean);
    const total = pieces.length + trip.extras.length;
    const done = pieces.filter((p) => checked[`i:${p.id}`]).length + trip.extras.filter((x) => checked[`x:${x}`]).length;
    const wornDays = (id) => trip.days.filter((d) => d.ids.includes(id)).length;
    return (
      <section className="pack">
        <div className="packHead">
          <p className="heroKicker">Packing for</p>
          <h1 className="packTitle">{trip.title}</h1>
          <p className="packDates">{range(trip.start, trip.end)}</p>
          {trip.summary && <p className="packSummary">{trip.summary}</p>}
        </div>

        {trip.weather ? (
          <WeatherStrip w={trip.weather} />
        ) : (
          <button type="button" className="wxAsk" onClick={weatherHere}>Show the weather near me</button>
        )}
        {error && <p className="note">{error}</p>}

        <div className="packProgress" aria-live="polite">
          <div className="meterTop"><span>Packed</span><span>{done} of {total}</span></div>
          <div className="bar"><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        </div>

        <h2 className="packH">From your closet</h2>
        <ul className="checklist">
          {pieces.map((p) => {
            const on = Boolean(checked[`i:${p.id}`]);
            const n = wornDays(p.id);
            return (
              <li key={p.id}>
                <button type="button" role="checkbox" aria-checked={on} className={on ? 'checkRow on' : 'checkRow'} onClick={() => toggle(`i:${p.id}`)}>
                  <span className="box" aria-hidden="true">{on ? '✓' : ''}</span>
                  <img src={p.image} alt="" />
                  <span className="checkText">
                    <strong>{p.name || 'Unnamed piece'}</strong>
                    {n > 1 && <small>Wear it {n} days</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {trip.days.length > 0 && (
          <>
            <h2 className="packH">Day by day</h2>
            <div className="dayPlan">
              {trip.days.map((d, n) => (
                <div key={n} className="dayRow">
                  <div className="dayLabel">
                    <strong>{dayName(d.date) || `Day ${n + 1}`}</strong>
                    {d.name && <small>{d.name}</small>}
                  </div>
                  <div className="dayPics">
                    {d.ids.map((id) => byId[id] && <img key={id} src={byId[id].image} alt={byId[id].name || ''} />)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {trip.extras.length > 0 && (
          <>
            <h2 className="packH">Don’t forget</h2>
            <ul className="checklist extras">
              {trip.extras.map((x) => {
                const on = Boolean(checked[`x:${x}`]);
                return (
                  <li key={x}>
                    <button type="button" role="checkbox" aria-checked={on} className={on ? 'checkRow on' : 'checkRow'} onClick={() => toggle(`x:${x}`)}>
                      <span className="box" aria-hidden="true">{on ? '✓' : ''}</span>
                      <span className="checkText"><strong>{x}</strong></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {trip.tip && <p className="note">{trip.tip}</p>}
        <button className="btn ghost wide" onClick={startOver}>Plan a different trip</button>
      </section>
    );
  }

  return (
    <section>
      <form className="ask" onSubmit={go}>
        <label htmlFor="trip" className="askLabel">Where are you <em>going?</em></label>
        <div className="askBox">
          <textarea
            id="trip"
            rows={2}
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) go(e);
            }}
            placeholder="Like “4 days in Miami for spring break” or “Pittsburgh this weekend”"
            maxLength={400}
          />
          {voice.supported && (
            <button type="button" className={voice.listening ? 'mic on' : 'mic'} onClick={voice.toggle} aria-label={voice.listening ? 'Stop voice typing' : 'Voice type'} aria-pressed={voice.listening}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
        <button className="btn primary wide" disabled={busy || !ask.trim()}>{busy ? 'Checking the forecast and packing…' : 'Pack for me'}</button>
        {error && <p className="note">{error}</p>}
        <div className="ideas">
          <span className="eyebrow">Try</span>
          {IDEAS.map((i) => (
            <button key={i} type="button" className="ideaLink" onClick={() => setAsk(i)}>{i}</button>
          ))}
        </div>
      </form>
    </section>
  );
}
