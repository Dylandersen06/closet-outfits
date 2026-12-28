// Turns "where are you going / what are you doing" into an occasion and weather
// when the AI stylist isn't available.

const RULES = [
  { words: ['wedding', 'gala', 'formal', 'prom', 'banquet', 'black tie', 'ball', 'opera', 'funeral'], occasion: 'going out', dressCode: 'Formal' },
  { words: ['interview', 'office', 'work', 'meeting', 'presentation', 'internship', 'career fair', 'church', 'conference', 'business'], occasion: 'work', dressCode: 'Business casual' },
  { words: ['gym', 'run', 'running', 'hike', 'hiking', 'workout', 'yoga', 'practice', 'lift', 'soccer', 'basketball', 'tennis', 'golf'], occasion: 'workout', dressCode: 'Athletic' },
  { words: ['date', 'dinner', 'restaurant', 'party', 'bar', 'club', 'concert', 'birthday', 'night out', 'brunch', 'show'], occasion: 'going out', dressCode: 'Smart casual' },
  { words: ['game', 'tailgate', 'class', 'campus', 'mall', 'movie', 'movies', 'beach', 'errands', 'hang', 'coffee', 'school', 'park'], occasion: 'casual', dressCode: 'Casual' },
];

const COLD = ['snow', 'cold', 'winter', 'freezing', 'ski', 'december', 'january', 'february'];
const WARM = ['beach', 'summer', 'hot', 'pool', 'lake', 'july', 'august', 'tropical'];

export function readPlan(text) {
  const t = ` ${String(text || '').toLowerCase()} `;
  const has = (w) => t.includes(` ${w}`) || t.includes(`${w} `);
  const rule = RULES.find((r) => r.words.some(has));
  return {
    occasion: rule?.occasion || 'any',
    dressCode: rule?.dressCode || null,
    weather: COLD.some(has) ? 'cold' : WARM.some(has) ? 'warm' : 'any',
  };
}
