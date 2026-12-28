import { NextResponse } from 'next/server';
import { gate } from '../../../lib/server/gate';
import { refund } from '../../../lib/server/plan';
import { anthropicKey } from '../../../lib/server/ai';
import { SECTIONS, SECTION_BY_ID } from '../../../lib/sections';

export const runtime = 'nodejs';
export const maxDuration = 60;

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'];

const PROMPT = `You are sorting clothes in someone's closet from a photo.
The photo may show ONE clothing item or SEVERAL (a pile, a bed of clothes laid out, a rack, a shelf).
Find every separate clothing item, shoe or accessory you can clearly see (up to 25), even when they overlap or sit in a pile. Count a pair of shoes as one item.
Use logos, labels, tags and colors to tell pieces apart and to name them. Only give a brand you can actually see evidence of; never guess one.
Ignore people's faces, furniture, hangers and the background.

For each item give a bounding box as [left, top, right, bottom] in a 0-1000 scale of the photo's width and height,
drawn snugly around that one item.

Reply with ONLY a JSON object, no other text:
{"items":[{
  "box": [left, top, right, bottom],
  "name": "short name, e.g. Black Levi's denim jacket",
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
If there is no clothing at all, reply {"items":[]}.`;

const SINGLE = `

This time, treat the photo as showing ONE main piece of clothing (the biggest, clearest one).
Return exactly one item. If you truly can't tell, make your best guess at what clothing it most likely is. Never return an empty list.`;

const clamp = (n) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0)));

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
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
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
    const items = (parsed.items || []).slice(0, 25).map((it) => {
      let [l, t, r, b] = (Array.isArray(it.box) ? it.box : [0, 0, 1000, 1000]).map(clamp);
      if (r <= l || b <= t) [l, t, r, b] = [0, 0, 1000, 1000];
      return {
        ...it,
        box: [l, t, r, b],
        section: SECTION_BY_ID[it.section] ? it.section : undefined,
        category: SECTION_BY_ID[it.section] ? SECTION_BY_ID[it.section].category : CATEGORIES.includes(it.category) ? it.category : 'top',
        colors: Array.isArray(it.colors) ? it.colors.slice(0, 3) : [],
        brand: it.brand ? String(it.brand).slice(0, 40) : '',
      };
    });
    return NextResponse.json({ items });
  } catch (e) {
    console.error('[detect] could not read AI reply', String(e).slice(0, 200), text.slice(0, 300));
    await refund(g.user, 'scan');
    return NextResponse.json({ error: 'parse_failed' }, { status: 502 });
  }
}
