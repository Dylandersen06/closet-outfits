'use client';

import { useEffect, useMemo, useState } from 'react';
import { SECTION_BY_ID, sectionFor } from '../lib/sections';

// Closet Wrapped: a story-style recap of the closet, made on the phone from what's already saved.

const SWATCH = {
  black: '#1b1b1b', white: '#f5f5f0', gray: '#8d8d8d', grey: '#8d8d8d', charcoal: '#3a3a3a', navy: '#1f2d4d', blue: '#3b5c99',
  'light blue': '#9cb8dc', red: '#c43c3c', maroon: '#6e2232', burgundy: '#6e2232', green: '#4f7a4a', olive: '#6b6b3a',
  brown: '#7a5a3c', tan: '#c8b08a', beige: '#d8c7a8', khaki: '#bfae84', cream: '#efe6d2', pink: '#e59ab0', purple: '#7a5aa6',
  yellow: '#e6c34a', orange: '#e08a3c', denim: '#4a6a96',
};
const swatch = (c) => SWATCH[String(c || '').toLowerCase()] || null;

function top(counts) {
  let best = null;
  for (const [k, n] of Object.entries(counts)) if (!best || n > best[1]) best = [k, n];
  return best;
}
const tally = (list) => list.reduce((m, k) => (k ? ((m[k] = (m[k] || 0) + 1), m) : m), {});
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());

// A name for the closet's personality, from its main color and style.
function persona(color, style) {
  const neutral = ['black', 'white', 'gray', 'grey', 'charcoal', 'navy', 'beige', 'cream', 'tan', 'khaki', 'brown'].includes(color);
  const s = String(style || '').toLowerCase();
  if (s.includes('sport') || s.includes('athle')) return neutral ? 'The Clean Athlete' : 'The Game Day Regular';
  if (s.includes('formal') || s.includes('dress')) return neutral ? 'The Quiet Professional' : 'The Statement Maker';
  if (s.includes('street')) return 'The Streetwear Head';
  if (s.includes('cozy') || s.includes('lounge')) return 'The Cozy Collector';
  return neutral ? 'The Neutral Minimalist' : 'The Color Collector';
}

export function useWrapped(items, saved) {
  return useMemo(() => {
    const done = items.filter((i) => i.status !== 'tagging');
    if (done.length < 3) return null;
    const year = new Date().getFullYear();
    const colors = tally(done.flatMap((i) => (i.colors || []).slice(0, 1).map((c) => String(c).toLowerCase())));
    const sections = tally(done.map((i) => sectionFor(i)));
    const brands = tally(done.map((i) => (i.brand ? cap(i.brand) : null)));
    const styles = tally(done.map((i) => (i.style ? String(i.style).toLowerCase() : null)));
    const inSaved = tally(saved.flatMap((o) => o.ids));
    const wears = (i) => (i.worn || []).filter((d) => d.startsWith(String(year))).length;
    const totalWears = done.reduce((n, i) => n + wears(i), 0);
    const days = new Set(done.flatMap((i) => (i.worn || []).filter((d) => d.startsWith(String(year))))).size;

    const mvp = [...done].sort((a, b) => wears(b) - wears(a) || (inSaved[b.id] || 0) - (inSaved[a.id] || 0))[0];
    const mvpScore = wears(mvp) || inSaved[mvp.id] || 0;
    const sleepers = done.filter((i) => !wears(i) && !inSaved[i.id]).sort((a, b) => (a.added || 0) - (b.added || 0));
    const color = top(colors);
    const section = top(sections);
    const brand = top(brands);
    const style = top(styles);
    return {
      year,
      pieces: done.length,
      sectionsCount: Object.keys(sections).length,
      color: color && { name: color[0], n: color[1], hex: swatch(color[0]) },
      section: section && { name: SECTION_BY_ID[section[0]]?.label || 'Other', n: section[1] },
      brand: brand && brand[1] > 1 ? { name: brand[0], n: brand[1] } : null,
      mvp: mvpScore ? { item: mvp, wears: wears(mvp), saves: inSaved[mvp.id] || 0 } : null,
      sleeper: sleepers[0] || null,
      sleepers: sleepers.length,
      totalWears,
      days,
      savedCount: saved.length,
      persona: persona(color?.[0], style?.[0]),
    };
  }, [items, saved]);
}

function slides(w) {
  const out = [
    { tone: 'ink', kicker: `Your ${w.year} closet`, big: String(w.pieces), line: `pieces, hung across ${w.sectionsCount} section${w.sectionsCount === 1 ? '' : 's'}.` },
  ];
  if (w.color) out.push({ tone: 'color', hex: w.color.hex, kicker: 'Your color', big: cap(w.color.name), line: `${w.color.n} of your pieces are ${w.color.name}. It’s basically your uniform.` });
  if (w.section) out.push({ tone: 'accent', kicker: 'Most stocked rack', big: w.section.name, line: `${w.section.n} ${w.section.n === 1 ? 'piece' : 'pieces'}. You know what you like.` });
  if (w.brand) out.push({ tone: 'sunk', kicker: 'Brand loyalty', big: w.brand.name, line: `${w.brand.n} pieces with their name on it.` });
  if (w.mvp) {
    out.push({
      tone: 'ink',
      kicker: 'Your MVP',
      img: w.mvp.item.image,
      big: w.mvp.item.name || 'This one',
      line: w.mvp.wears ? `Worn ${w.mvp.wears} time${w.mvp.wears === 1 ? '' : 's'} this year. It carried you.` : `In ${w.mvp.saves} of your saved outfits.`,
    });
  }
  if (w.sleeper) {
    out.push({
      tone: 'sunk',
      kicker: 'Sleeper pick',
      img: w.sleeper.image,
      big: w.sleeper.name || 'This one',
      line: `Hasn’t made an outfit yet${w.sleepers > 1 ? `, and ${w.sleepers - 1} more are waiting with it` : ''}. Give it a shot, or pass it on.`,
    });
  }
  if (w.totalWears) out.push({ tone: 'accent', kicker: 'Outfits logged', big: String(w.days), line: `days you tapped “Wore it”, ${w.totalWears} pieces worn in all.` });
  out.push({ tone: 'ink', kicker: 'Your closet personality', big: w.persona, line: 'Share it, then go wear the sleeper.', end: true });
  return out;
}

// Draws a tall share card and hands it to the phone's share sheet (or downloads it).
async function shareCard(w) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1920;
  const g = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const v = (n, f) => css.getPropertyValue(n).trim() || f;
  const ink = v('--ink', '#2a2c2b');
  const accent = v('--accent', '#587a5c');
  const bg = v('--bg', '#efeae1');
  g.fillStyle = ink;
  g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = accent;
  g.beginPath();
  g.arc(980, 260, 330, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.25;
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(120, 1650, 360, 140, -0.3, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = bg;
  const serif = "'Instrument Serif', Georgia, serif";
  const sans = "'Plus Jakarta Sans', Arial, sans-serif";
  g.font = `italic 64px ${serif}`;
  g.fillText(`My ${w.year}`, 90, 300);
  g.font = `150px ${serif}`;
  g.fillText('Closet', 90, 440);
  g.fillText('Wrapped', 90, 580);
  const rows = [
    ['Pieces', String(w.pieces)],
    w.color && ['Color', cap(w.color.name)],
    w.section && ['Top rack', w.section.name],
    w.brand && ['Brand', w.brand.name],
    w.mvp && ['MVP', w.mvp.item.name || '—'],
    w.days && ['Days logged', String(w.days)],
  ].filter(Boolean);
  let y = 820;
  for (const [k, val] of rows) {
    g.font = `600 38px ${sans}`;
    g.globalAlpha = 0.65;
    g.fillText(k.toUpperCase(), 90, y);
    g.globalAlpha = 1;
    g.font = `84px ${serif}`;
    g.fillText(String(val).slice(0, 22), 90, y + 90);
    y += 175;
  }
  g.font = `italic 72px ${serif}`;
  g.fillStyle = bg;
  g.fillText(w.persona, 90, 1820 - 80);
  g.font = `700 34px ${sans}`;
  g.globalAlpha = 0.7;
  g.fillText('made with Hanger', 90, 1820);
  g.globalAlpha = 1;

  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], `closet-wrapped-${w.year}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Closet Wrapped' });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export default function Wrapped({ data, onClose, onTick }) {
  const list = useMemo(() => slides(data), [data]);
  const [n, setN] = useState(0);
  const s = list[n];
  const go = (d) => {
    const next = Math.min(list.length - 1, Math.max(0, n + d));
    if (next !== n) onTick?.();
    setN(next);
  };
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <div className={`wrapped tone-${s.tone}`} style={s.hex ? { '--slide': s.hex } : undefined} role="dialog" aria-modal="true" aria-label="Closet Wrapped">
      <div className="wrapBars" aria-hidden="true">
        {list.map((_, i) => <span key={i} className={i <= n ? 'on' : ''} />)}
      </div>
      <button className="wrapClose" onClick={onClose} aria-label="Close Wrapped">✕</button>
      <span className="wrapShape a" aria-hidden="true" />
      <span className="wrapShape b" aria-hidden="true" />
      <div className="wrapBody" key={n} aria-live="polite">
        <p className="wrapKicker">{s.kicker}</p>
        {s.img && <img className="wrapImg" src={s.img} alt="" />}
        <h1 className="wrapBig">{s.big}</h1>
        <p className="wrapLine">{s.line}</p>
        {s.end && (
          <button className="btn wrapShare" onClick={() => shareCard(data)}>Share my Wrapped</button>
        )}
      </div>
      <button className="wrapTap prev" onClick={() => go(-1)} aria-label="Previous" />
      <button className="wrapTap next" onClick={() => (s.end ? onClose() : go(1))} aria-label={s.end ? 'Done' : 'Next'} />
    </div>
  );
}
