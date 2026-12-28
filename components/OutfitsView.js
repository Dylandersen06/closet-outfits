'use client';

import { useEffect, useRef, useState } from 'react';
import { OutfitCard, jsonPost } from './shared';
import { makeOutfits } from '../lib/outfits';
import { readPlan } from '../lib/plans';
import { WeatherCard, WeatherIcon, knownCoords, askCoords } from './Weather';

const IDEAS = [
  'Dinner at a nice Italian place downtown',
  'Penn State football tailgate',
  'Internship interview Monday',
  'Brunch with friends',
  'Cousin’s wedding in June',
];

// Voice typing with the browser's own speech recognition, when it has one.
export function useVoice(onText) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const rec = useRef(null);
  useEffect(() => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    setSupported(Boolean(SR));
  }, []);
  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const r = new SR();
    r.lang = navigator.language || 'en-US';
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => onText([...e.results].map((x) => x[0].transcript).join(' '));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }
  return { supported, listening, toggle };
}

export default function OutfitsView({ items, byId, aiReady, isSaved, onSave, onNeedPro, onNeedSignIn, fit = 'any' }) {
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // {ask, place, dressCode, vibe, tip, sources, outfits}
  const [error, setError] = useState('');
  const voice = useVoice(setAsk);
  const sorted = items.filter((i) => i.category && i.status !== 'tagging');

  async function go(e) {
    e?.preventDefault();
    const text = ask.trim();
    if (!text || busy) return;
    setError('');
    if (!sorted.length) {
      setError('Add some clothes to your closet first.');
      return;
    }
    setBusy(true);
    try {
      if (!aiReady) throw Object.assign(new Error(), { local: true });
      const coords = await knownCoords();
      const res = await jsonPost('/api/outfits', { items: sorted, ask: text, fit, coords });
      const data = await res.json();
      if (res.status === 401) return onNeedSignIn(data.message);
      if (res.status === 402) return onNeedPro(data.message);
      if (!res.ok || !data.outfits?.length) throw new Error(data.message);
      setResult({ ask: text, ...data });
    } catch (err) {
      const guess = readPlan(text);
      const o = makeOutfits(sorted, { occasion: guess.occasion, weather: guess.weather, count: 4 });
      setResult({ ask: text, dressCode: guess.dressCode, outfits: o, quick: true });
      if (!o.length) setError('Add at least a top and a bottom (or a dress) to get outfits.');
      else if (!err.local) setError('The AI stylist hit a snag, so these are quick picks.');
    } finally {
      setBusy(false);
    }
  }

  async function weatherHere() {
    const c = await askCoords();
    if (!c) return setError('Location is off, so I can’t get the weather near you. You can name the town instead.');
    const res = await jsonPost('/api/weather', c);
    const data = await res.json().catch(() => ({}));
    if (data.weather) setResult((r) => ({ ...r, weather: data.weather }));
  }

  return (
    <section>
      <form className="ask" onSubmit={go}>
        <label htmlFor="ask" className="askLabel">Where are you <em>headed?</em></label>
        <div className="askBox">
          <textarea
            id="ask"
            rows={2}
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) go(e);
            }}
            placeholder="Type or say it, like “dinner at The Tavern in State College Friday night”"
            maxLength={400}
          />
          {voice.supported && (
            <button
              type="button"
              className={voice.listening ? 'mic on' : 'mic'}
              onClick={voice.toggle}
              aria-label={voice.listening ? 'Stop voice typing' : 'Voice type'}
              aria-pressed={voice.listening}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
        <button className="btn primary wide" disabled={busy || !ask.trim()}>
          {busy ? 'Styling you…' : 'Dress me'}
        </button>
        {!result && (
          <div className="ideas">
            <span className="eyebrow">Try</span>
            {IDEAS.map((i) => (
              <button key={i} type="button" className="ideaLink" onClick={() => setAsk(i)}>{i}</button>
            ))}
          </div>
        )}
      </form>

      {error && <p className="note">{error}</p>}

      {result && result.outfits?.length > 0 && (
        <div className="result">
          {result.weather ? (
            <WeatherCard w={result.weather} />
          ) : (
            !result.quick && (
              <button type="button" className="wxAsk" onClick={weatherHere}>
                <WeatherIcon kind="partly" size={20} /> Show the weather near me
              </button>
            )
          )}
          <div className="brief">
            <span className="eyebrow">For “{result.ask}”</span>
            {result.place && <p className="place">{result.place}</p>}
            {result.dressCode && <h3>{result.dressCode}</h3>}
            {result.vibe && <p>{result.vibe}</p>}
            {result.tip && <p className="tip">{result.tip}</p>}
            {result.sources?.length > 0 && (
              <p className="sources">
                Looked up:{' '}
                {result.sources.map((s, n) => (
                  <span key={s.url}>
                    {n > 0 && ' · '}
                    <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
                  </span>
                ))}
              </p>
            )}
          </div>
          <div className="outfits">
            {result.outfits.map((o, n) => (
              <OutfitCard key={`${result.ask}-${n}`} o={o} byId={byId} fit={fit} saved={isSaved(o)} onSave={() => onSave(o)} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
