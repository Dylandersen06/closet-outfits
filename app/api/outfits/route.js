import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

// AI stylist: gets the closet as text (no photos) and returns outfits as lists of item ids.
// If `plan` is given ("first date at a fancy Italian place"), it works out the dress code first.
export async function POST(req) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ error: 'no_key' }, { status: 503 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const items = (body.items || []).slice(0, 400).map((i) => ({
    id: String(i.id),
    name: String(i.name || '').slice(0, 60),
    category: i.category,
    type: i.type,
    colors: i.colors,
    pattern: i.pattern,
    style: i.style,
    warmth: i.warmth,
  }));
  const plan = String(body.plan || '').trim().slice(0, 300);
  const occasion = String(body.occasion || 'any').slice(0, 30);
  const weather = String(body.weather || 'any').slice(0, 30);

  const ask = plan
    ? `Where I'm going / what I'm doing: """${plan}"""
Weather: ${weather}.
First decide the dress code and vibe this place or plan calls for (how formal it is and what style fits: e.g. casual, smart casual, business casual, business formal, cocktail, formal, athletic, outdoorsy).
Then make up to 4 outfits from my closet that match that formality and style as closely as possible.`
    : `Make 4 different outfits for occasion: ${occasion}, weather: ${weather}.`;

  const prompt = `You are a friendly personal stylist. Here is everything in my closet as JSON:
${JSON.stringify(items)}

${ask}
Each outfit needs (one top + one bottom) OR (one dress), plus shoes if I have any.
Add outerwear when it's cold or the dress code needs a jacket/blazer, and an accessory if it really helps.
Only use ids from the list. Don't repeat the same combination.
If my closet is missing something the plan really needs (like dress shoes for a wedding), still give the closest outfits and say what's missing in "tip".
Reply with ONLY JSON:
{"dressCode":"short label like Smart casual","vibe":"one short sentence on what to aim for","tip":"one short practical tip or what's missing, or empty","outfits":[{"ids":["id1","id2"],"name":"catchy 2-4 word name","why":"one short sentence on why it fits"}]}`;

  const res = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) return NextResponse.json({ error: 'ai_failed' }, { status: 502 });

  const data = await res.json();
  const text = (data.content || []).map((c) => c.text || '').join('');
  try {
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const valid = new Set(items.map((i) => i.id));
    const outfits = (parsed.outfits || [])
      .map((o) => ({
        ids: (o.ids || []).map(String).filter((id) => valid.has(id)),
        name: o.name ? String(o.name).slice(0, 60) : null,
        why: o.why ? String(o.why).slice(0, 200) : null,
      }))
      .filter((o) => o.ids.length >= 1);
    return NextResponse.json({
      dressCode: parsed.dressCode ? String(parsed.dressCode).slice(0, 40) : null,
      vibe: parsed.vibe ? String(parsed.vibe).slice(0, 200) : null,
      tip: parsed.tip ? String(parsed.tip).slice(0, 200) : null,
      outfits,
    });
  } catch {
    return NextResponse.json({ error: 'parse_failed' }, { status: 502 });
  }
}
