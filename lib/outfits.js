// Outfit maker that works with no AI at all: picks pieces that fit the
// occasion and weather, and favors colors that go together.

import { sectionFor } from './sections';

const NEUTRALS = new Set(['black', 'white', 'gray', 'grey', 'navy', 'beige', 'cream', 'brown', 'denim', 'tan', 'khaki']);

const isNeutral = (c) => NEUTRALS.has((c || '').toLowerCase());

function colorScore(pieces) {
  const bold = new Set();
  for (const p of pieces) {
    for (const c of p.colors || []) if (!isNeutral(c)) bold.add(c.toLowerCase());
  }
  // all neutrals or one pop of color is best; three loud colors is worst
  if (bold.size <= 1) return 3;
  if (bold.size === 2) return 1;
  return -2;
}

function patternScore(pieces) {
  const busy = pieces.filter((p) => p.pattern && p.pattern !== 'solid').length;
  return busy <= 1 ? 1 : -2;
}

const STYLE_FOR = {
  casual: ['casual', 'sporty'],
  work: ['work', 'dressy', 'casual'],
  'going out': ['dressy', 'casual'],
  workout: ['sporty'],
};

function fits(item, occasion, weather) {
  if (occasion && occasion !== 'any') {
    const ok = STYLE_FOR[occasion] || [];
    if (item.style && !ok.includes(item.style)) return false;
  }
  if (weather === 'warm' && item.warmth === 'warm' && item.category !== 'shoes') return false;
  if (weather === 'warm' && item.category === 'outerwear') return false;
  return true;
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function makeOutfits(items, { occasion = 'any', weather = 'any', count = 6 } = {}) {
  const pool = items.filter((i) => fits(i, occasion, weather));
  const by = (cat) => pool.filter((i) => i.category === cat);
  const tops = by('top');
  const bottoms = by('bottom');
  const dresses = by('dress');
  const shoes = by('shoes');
  const outer = by('outerwear');
  const acc = by('accessory').filter((i) => sectionFor(i) !== 'socks');

  if (!(tops.length && bottoms.length) && !dresses.length) return [];

  const seen = new Set();
  const results = [];
  for (let tries = 0; tries < 400 && results.length < count; tries++) {
    const useDress = dresses.length && (!(tops.length && bottoms.length) || Math.random() < 0.3);
    const pieces = useDress ? [pick(dresses)] : [pick(tops), pick(bottoms)];
    if (shoes.length) pieces.push(pick(shoes));
    if (outer.length && (weather === 'cold' || (weather === 'any' && Math.random() < 0.3))) pieces.push(pick(outer));
    if (acc.length && Math.random() < 0.4) pieces.push(pick(acc));

    const key = pieces.map((p) => p.id).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const score = colorScore(pieces) + patternScore(pieces) + Math.random();
    results.push({ ids: pieces.map((p) => p.id), score });
  }
  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((o) => ({ ids: o.ids, name: null, why: null }));
}
