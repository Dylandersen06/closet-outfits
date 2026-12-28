import { NextResponse } from 'next/server';
import { gate } from '../../../lib/server/gate';
import { refund } from '../../../lib/server/plan';
import { askClaude, lastJson, sourcesFrom, closetForAI, cleanOutfits, imageBlock, firstLink } from '../../../lib/server/ai';
import { readWhereWhen, weatherFor, weatherLine } from '../../../lib/server/weather';

export const runtime = 'nodejs';
export const maxDuration = 60;

// One box: the person says where they're going or what they're doing, in their own words.
// The AI stylist works out the dress code (looking up a named restaurant or venue on the web)
// and picks outfits from their closet.
export async function POST(req) {
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'no_key' }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const ask = String(body.ask || '').trim().slice(0, 600);
  const image = imageBlock(body.image);
  const link = firstLink(ask);
  if (!ask && !image) return NextResponse.json({ error: 'empty', message: 'Tell me where you’re going.' }, { status: 400 });
  const items = closetForAI(body.items);
  if (!items.length) return NextResponse.json({ error: 'empty_closet', message: 'Add some clothes first.' }, { status: 400 });

  const g = await gate('style');
  if (!g.ok) return g.res;

  const fit = ['mens', 'womens'].includes(body.fit) ? body.fit : 'any';
  const who = fit === 'mens' ? "I usually wear men's clothing. " : fit === 'womens' ? "I usually wear women's clothing. " : '';
  const today = new Date().toISOString().slice(0, 10);
  const where = await readWhereWhen(ask, today, { image });
  const weather = await weatherFor(where, body.coords);
  const prompt = `You are a friendly, sharp personal stylist. Today is ${today}.
${who}Here is what I said about where I'm going or what I'm doing (my own words, maybe voice-typed):
"""${ask || '(see the screenshot)'}"""
${image ? 'I attached a screenshot of the invite, flyer, post or message. Read it closely: the event, the place, the date and time, and any dress code or theme it mentions (like "cocktail attire", "white out", "wear your best denim"). A theme or dress code written there wins over everything else.\n' : ''}${link ? `I pasted a link (${link}). Open it with web fetch to see what the event or place is and whether it has a dress code or theme. If it won't open (many social sites block it), search the web for it instead.\n` : ''}
1. If I named (or the screenshot or link shows) a specific restaurant, bar, venue, school, event or place, search the web for it to learn what kind of place it is,
   its dress code if it has one, and its vibe. If I didn't name a specific place, don't search; just use what I said.
2. Decide the dress code and vibe that fits, and dress for this weather (layers if it's cold or the temperature swings, a rain jacket or boots if it's wet):
   ${weatherLine(weather)}
3. Using ONLY items from my closet below, make up to 3 outfits that match that formality and style.
   Each outfit needs (one top + one bottom) OR (one dress), plus shoes if I have any. Add a jacket or accessory when it helps.
   If my closet is missing something important, still give the closest outfits and say what's missing in "tip".

My closet (JSON): ${JSON.stringify(items)}

Finish with ONLY this JSON as your final message, nothing after it:
{"place":"if a specific place was named: one line on what it is (e.g. Upscale Italian, $$$), else empty","dressCode":"short label like Smart casual","vibe":"one short sentence on what to aim for","tip":"one short practical tip (mention the weather if it matters) or what's missing, or empty","outfits":[{"ids":["id1","id2"],"name":"2-4 word name","why":"one short sentence on why it fits"}]}`;

  try {
    const content = image ? [image, { type: 'text', text: prompt }] : prompt;
    const search = { type: 'web_search_20250305', name: 'web_search', max_uses: 3 };
    let data;
    if (link) {
      // Web fetch reads the pasted page. If this API version doesn't offer it, fall back to search alone.
      try {
        data = await askClaude({
          content,
          maxTokens: 3000,
          tools: [search, { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 2 }],
          beta: 'web-fetch-2025-09-10',
          model: process.env.ANTHROPIC_STYLE_MODEL,
        });
      } catch (e) {
        console.error('[outfits] web fetch unavailable, searching instead', String(e?.message || e).slice(0, 200));
      }
    }
    if (!data) data = await askClaude({ content, maxTokens: 2500, tools: [search], model: process.env.ANTHROPIC_STYLE_MODEL });
    const parsed = lastJson(data);
    return NextResponse.json({
      place: parsed.place ? String(parsed.place).slice(0, 120) : null,
      dressCode: parsed.dressCode ? String(parsed.dressCode).slice(0, 40) : null,
      vibe: parsed.vibe ? String(parsed.vibe).slice(0, 220) : null,
      tip: parsed.tip ? String(parsed.tip).slice(0, 220) : null,
      outfits: cleanOutfits(parsed.outfits, items),
      weather,
      sources: sourcesFrom(data),
    });
  } catch (e) {
    console.error('[outfits] stylist failed', String(e?.message || e).slice(0, 500));
    await refund(g.user, 'style');
    return NextResponse.json({ error: 'ai_failed', message: 'The stylist hit a snag. Try again.' }, { status: 502 });
  }
}
