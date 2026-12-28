import { NextResponse } from 'next/server';
import { generateText } from 'ai';
import { gate } from '../../../lib/server/gate';
import { refund } from '../../../lib/server/plan';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Redraws one piece of clothing as a clean product photo: hanging on a hanger, fully stretched out,
// wrinkle-free, on a plain backdrop. Uses an image model through Vercel AI Gateway, which signs in
// with the project's own Vercel credentials (or AI_GATEWAY_API_KEY).
const MODEL = process.env.RENDER_MODEL || 'google/gemini-3.1-flash-lite-image';

async function draw(b64, mediaType, prompt) {
  const result = await generateText({
    model: MODEL,
    messages: [{ role: 'user', content: [{ type: 'image', image: b64, mediaType }, { type: 'text', text: prompt }] }],
  });
  const file = (result.files || []).find((f) => f.mediaType?.startsWith('image/'));
  if (!file) throw new Error(`no image: ${(result.text || '').slice(0, 200)}`);
  return `data:${file.mediaType};base64,${file.base64}`;
}

const POSE = {
  top: 'hanging on a simple light wooden hanger, front view, sleeves relaxed at the sides',
  outerwear: 'hanging open on a simple light wooden hanger, front view, sleeves relaxed at the sides',
  dress: 'hanging on a simple light wooden hanger, front view, full length visible',
  bottom: 'laid perfectly flat, photographed from directly above, fully flattened and smoothed out like a store flat-lay photo, waistband straight across the top, both legs straight and side by side all the way down, full length from waistband to hem visible, no folds or bunching',
  shoes: 'as a pair standing side by side on the floor, three-quarter front view',
  socks: 'as a pair laid flat side by side, from above',
  shorts: 'laid perfectly flat, photographed from directly above, fully flattened and smoothed out like a store flat-lay photo, waistband straight across the top, both legs side by side and spread evenly, no folds',
  accessory: 'displayed neatly on its own, front view',
};

export async function POST(req) {
  if (process.env.RENDER_OFF === '1') return NextResponse.json({ error: 'off' }, { status: 503 });
  const body = await req.json().catch(() => null);
  console.log('[render] request', JSON.stringify({ kind: String(body?.image || '').slice(0, 30), len: String(body?.image || '').length, category: body?.category }));
  let m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(body?.image || '');
  const fromUrl = !m && /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/closets\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/.test(String(body?.image || ''));
  if (!m && !fromUrl) {
    console.error('[render] unusable image', String(body?.image || '').slice(0, 120));
    return NextResponse.json({ error: 'bad_image', message: 'That photo couldn’t be read.' }, { status: 400 });
  }
  if (m && m[2].length > 3_000_000) return NextResponse.json({ error: 'too_big' }, { status: 413 });

  const category = String(body.category || 'top');
  const section = String(body.section || '');
  const name = String(body.name || 'this clothing item').slice(0, 80);
  const colors = Array.isArray(body.colors) ? body.colors.slice(0, 3).map((c) => String(c).slice(0, 20)).join(' and ') : '';
  const brand = body.brand ? String(body.brand).slice(0, 40) : '';
  const which = [colors, brand, name].filter(Boolean).join(' ');
  const pose = section === 'socks' ? POSE.socks : section === 'shorts' ? POSE.shorts : POSE[category] || POSE.top;

  const g = await gate('render');
  if (!g.ok) {
    console.error('[render] gate said no', g.res.status);
    return g.res;
  }

  // An older piece already in the closet: fetch its saved photo (only from this person's own folder).
  if (fromUrl) {
    const url = String(body.image);
    if (g.user && !url.includes(`/closets/${g.user}/`)) {
      await refund(g.user, 'render');
      return NextResponse.json({ error: 'bad_image' }, { status: 400 });
    }
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(String(r.status));
      const type = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 2_200_000 || !/^image\/(jpeg|png|webp)$/.test(type)) throw new Error('not a usable image');
      m = [null, type, buf.toString('base64')];
    } catch (e) {
      console.error('[render] could not load saved photo', String(e?.message || e).slice(0, 200));
      await refund(g.user, 'render');
      return NextResponse.json({ error: 'bad_image' }, { status: 400 });
    }
  }

  const prompt = `This photo is cropped around one piece of clothing: the ${which}. Parts of other clothes may show at the edges; ignore them completely.
Turn it into a clean online-store product photo of only that one item.
Show it ${pose}, fully stretched out and smoothed, with no wrinkles, folds or creases, as if freshly pressed.
Centered, filling most of the frame, on a plain seamless warm light-gray backdrop (#F1ECE4), soft even studio light, a soft natural shadow.
Keep it the SAME item: same colors, fabric, fit, pockets, collar, logos, graphics, text and print in the same places. Do not invent, remove or change any logo, text or design.
Only this one item: no people, no mannequin, no other clothes, no props, no words added. Portrait 4:5.`;

  console.log('[render] drawing', JSON.stringify({ category, section, fromUrl }));
  try {
    const image = await draw(m[2], m[1], prompt);
    return NextResponse.json({ image });
  } catch (e) {
    console.error('[render] image AI failed', String(e?.message || e).slice(0, 500));
    await refund(g.user, 'render');
    return NextResponse.json({ error: 'render_failed', detail: String(e?.message || e).slice(0, 200) }, { status: 502 });
  }
}
