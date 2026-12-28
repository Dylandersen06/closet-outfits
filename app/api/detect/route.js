import { NextResponse } from 'next/server';
import { gate } from '../../../lib/server/gate';
import { refund } from '../../../lib/server/plan';
import { anthropicKey } from '../../../lib/server/ai';
import { SECTIONS, SECTION_BY_ID } from '../../../lib/sections';

export const runtime = 'nodejs';
export const maxDuration = 60;

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'];

const PROMPT = `You are sorting clothes in someone's closet from a photo.
The photo may show ONE clothing item or SEVERAL (a pile, clothes laid out on a bed or floor, a rack, a shelf).

Pick out only the clothing items that are the clear subject of the photo:
- Include an item only if MOST of it (at least about 60%) is visible and you can tell what it is.
- Skip items that are mostly hidden under other clothes, cut off by the edge of the photo, tiny, blurry, or off in the background.
- Skip things being worn by a person, and anything that isn't clothing, shoes or an accessory (furniture, bags of stuff, bins, bedding, towels, floor, hangers).
- A pair of shoes or a pair of socks counts as ONE item.
- Never list the same item twice.
Use logos, labels, tags and colors to tell pieces apart and to name them. Only give a brand you can actually see evidence of; never guess one.

For each item give a bounding box as [left, top, right, bottom] in a 0-1000 scale of the photo's width and height.
Draw it tightly around the visible edges of that one item only, not including neighboring items or the floor around it.

Reply with ONLY a JSON object, no other text:
{"items":[{
  "box": [left, top, right, bottom],
  "visible": how much of the item is visible, from 0.0 to 1.0,
  "confidence": how sure you are about what it is, from 0.0 to 1.0,
  "neat": true ONLY if it already looks like a store product photo: on a hanger or perfectly flat, completely smooth, nothing folded, and on a plain background. False if it is on a floor, bed or carpet, wrinkled, folded, bunched or piled,
  "name": "short name, e.g. Pink Nittany Lions T-shirt",
  "brand": "the brand if a logo, label, tag or signature design makes it clear (e.g. Nike, Patagonia, Levi's), else empty",
  "section": one of ${JSON.stringify(SECTIONS.map((x) => x.id))} (t-shirts vs shirts vs sweatshirts & hoodies vs sweaters etc.),
  "category": one of ${JSON.stringify(CATEGORIES)},
  "type": "specific type, e.g. t-shirt, hoodie, jeans, sneakers, cap",
  "colors": ["main color", "second color if any"],
  "pattern": "solid | striped | plaid | floral | graphic | other",
  "style": one of ["casual", "dressy", "sporty", "work"],
  "warmth": one of ["light", "medium", "warm"],
  "seasons": subset of ["spring", "summer", "fall", "winter"]
}]}
Use simple color words (black, white, gray, navy, blue, red, green, brown, beige, pink, purple, yellow, orange, cream, denim).
If there is no clearly visible clothing at all, reply {"items":[]}.`;

const SINGLE = `

This time, treat the photo as showing ONE main piece of clothing (the biggest, clearest one).
Return exactly one item. If you truly can't tell, make your best guess at what clothing it most likely is. Never return an empty list.`;

const clamp = (n) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0)));

const area = ([l, t, r, b]) => Math.max(0, r - l) * Math.max(0, b - t);
function overlap(a, b) {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / Math.min(area(a), area(b));
}

// Keeps only the pieces that are really the subject: mostly visible, recognizable, big enough,
// and not a second box around something already listed.
function keepClear(items) {
  const good = items
    .filter((i) => i.visible >= 0.55 && i.confidence >= 0.5 && area(i.box) >= 15000) // at least ~1.5% of the photo
    .sort((a, b) => area(b.box) * b.visible - area(a.box) * a.visible);
  const kept = [];
  for (const it of good) {
    const dupe = kept.some((k) => overlap(k.box, it.box) > 0.8 && k.section === it.section);
    if (!dupe) kept.push(it);
  }
  // if the filter threw everything out, fall back to the single clearest item
  if (!kept.length && items.length) {
    const best = [...items].sort((a, b) => b.visible * b.confidence * area(b.box) - a.visible * a.confidence * area(a.box))[0];
    return [best];
  }
  return kept;
}

export async function POST(req) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ error: 'no_key' }, { status: 503 });

  const { image, single } = await req.json().catch(() => ({}));
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(image || '');
  if (!m) return NextResponse.json({ error: 'bad_image' }, { status: 400 });
  if (m[2].length > 4_000_000) return NextResponse.json({ error: 'too_big' }, { status: 413 });

  const g = await gate('scan');
  if (!g.ok) return g.res;

  const res = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': anthropicKey(), 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.DETECT_MODEL || 'claude-sonnet-5-5',
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
            { type: 'text', text: single ? PROMPT + SINGLE : PROMPT },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const detail = (await res.clone().text()).slice(0, 500);
    console.error('[detect] AI call failed', res.status, detail);
    await refund(g.user, 'scan');
    return NextResponse.json({ error: 'ai_failed', detail: (await res.text()).slice(0, 300) }, { status: 502 });
  }

  const data = await res.json();
  const text = (data.content || []).map((c) => c.text || '').join('');
  try {
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const all = (parsed.items || []).slice(0, 25).map((it) => {
      let [l, t, r, b] = (Array.isArray(it.box) ? it.box : [0, 0, 1000, 1000]).map(clamp);
      if (r <= l || b <= t) [l, t, r, b] = [0, 0, 1000, 1000];
      return {
        ...it,
        box: [l, t, r, b],
        visible: Number.isFinite(+it.visible) ? +it.visible : 1,
        confidence: Number.isFinite(+it.confidence) ? +it.confidence : 1,
        neat: it.neat === true,
        section: SECTION_BY_ID[it.section] ? it.section : undefined,
        category: SECTION_BY_ID[it.section] ? SECTION_BY_ID[it.section].category : CATEGORIES.includes(it.category) ? it.category : 'top',
        colors: Array.isArray(it.colors) ? it.colors.slice(0, 3) : [],
        brand: it.brand ? String(it.brand).slice(0, 40) : '',
      };
    });
    const items = single ? all.slice(0, 1) : keepClear(all);
    return NextResponse.json({ items });
  } catch (e) {
    console.error('[detect] could not read AI reply', String(e).slice(0, 200), text.slice(0, 300));
    await refund(g.user, 'scan');
    return NextResponse.json({ error: 'parse_failed' }, { status: 502 });
  }
}
