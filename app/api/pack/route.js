import { NextResponse } from 'next/server';
import { gate } from '../../../lib/server/gate';
import { refund } from '../../../lib/server/plan';
import { askClaude, lastJson, closetForAI, cleanOutfits } from '../../../lib/server/ai';
import { readWhereWhen, weatherFor, weatherLine } from '../../../lib/server/weather';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Packing list: the person describes a trip, we get the forecast for those days,
// and the stylist packs from their own closet plus a short list of things to bring.
export async function POST(req) {
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'no_key' }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const ask = String(body.ask || '').trim().slice(0, 400);
  if (!ask) return NextResponse.json({ error: 'empty', message: 'Tell me about the trip.' }, { status: 400 });
  const items = closetForAI(body.items);
  if (!items.length) return NextResponse.json({ error: 'empty_closet', message: 'Add some clothes first.' }, { status: 400 });

  const g = await gate('style');
  if (!g.ok) return g.res;

  const fit = ['mens', 'womens'].includes(body.fit) ? body.fit : 'any';
  const who = fit === 'mens' ? "I usually wear men's clothing. " : fit === 'womens' ? "I usually wear women's clothing. " : '';
  const today = new Date().toISOString().slice(0, 10);
  const where = await readWhereWhen(ask, today, { trip: true });
  const weather = await weatherFor(where, body.coords);
  const nights = Math.max(0, Math.round((new Date(where.end) - new Date(where.start)) / 86400000));

  const prompt = `You are a practical, friendly packing stylist. Today is ${today}.
${who}My trip, in my words: """${ask}"""
Trip dates: ${where.start} to ${where.end} (${nights + 1} day${nights ? 's' : ''}).
${weatherLine(weather)}

Pack me from MY closet below. Re-wear pieces where it makes sense (jeans, jackets, shoes) so I pack light.
Plan one outfit per day (top + bottom or a dress, plus shoes if I have them; add a layer when it's cold or wet).
Then list the few things I should bring that aren't in my closet: clothing I'm missing for this trip (like a swimsuit or rain jacket), and only the essentials worth a reminder (chargers, toiletries, sunscreen if sunny, umbrella if rainy). Keep that list short.

My closet (JSON): ${JSON.stringify(items)}

Reply with ONLY this JSON:
{"title":"short trip name, like Miami spring break","summary":"one sentence on what to plan for","days":[{"date":"YYYY-MM-DD","ids":["id1","id2"],"name":"2-4 word outfit name"}],"pack":["every closet item id to pack, each once"],"extras":["thing to bring"],"tip":"one short packing tip, or empty"}`;

  try {
    const data = await askClaude({ content: prompt, maxTokens: 2500, model: process.env.ANTHROPIC_STYLE_MODEL });
    const p = lastJson(data);
    const valid = new Set(items.map((i) => i.id));
    const days = cleanOutfits(p.days, items).map((o, n) => ({ ...o, date: String(p.days?.[n]?.date || '').slice(0, 10) }));
    const packIds = [...new Set([...(p.pack || []).map(String), ...days.flatMap((d) => d.ids)])].filter((id) => valid.has(id));
    return NextResponse.json({
      title: p.title ? String(p.title).slice(0, 60) : 'Your trip',
      summary: p.summary ? String(p.summary).slice(0, 220) : null,
      tip: p.tip ? String(p.tip).slice(0, 220) : null,
      start: where.start,
      end: where.end,
      days,
      pack: packIds,
      extras: (p.extras || []).map((x) => String(x).slice(0, 80)).slice(0, 15),
      weather,
    });
  } catch (e) {
    console.error('[pack] failed', String(e?.message || e).slice(0, 500));
    await refund(g.user, 'style');
    return NextResponse.json({ error: 'ai_failed', message: 'Packing hit a snag. Try again.' }, { status: 502 });
  }
}
