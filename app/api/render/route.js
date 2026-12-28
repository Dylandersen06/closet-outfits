import { NextResponse } from 'next/server';
import { generateText, generateImage } from 'ai';
import { getRenderChoice, RENDER_CHOICES } from '../../../lib/server/settings';
import { gate } from '../../../lib/server/gate';
import { refund } from '../../../lib/server/plan';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Redraws one piece of clothing as a clean product photo: hanging on a hanger, fully stretched out,
// wrinkle-free, on a plain backdrop. Uses an image model through Vercel AI Gateway, which signs in
// with the project's own Vercel credentials (or AI_GATEWAY_API_KEY).
// Which model is set by the owner in the Owner tab (Standard or Budget). If Budget fails on a piece,
// Standard is used for that piece so it still gets a hanger photo.

// Chat-style image models (like Gemini) take the photo inside a message.
async function viaChat(model, b64, mediaType, prompt) {
  const result = await generateText({
    model,
    messages: [{ role: 'user', content: [{ type: 'image', image: b64, mediaType }, { type: 'text', text: prompt }] }],
  });
  const file = (result.files || []).find((f) => f.mediaType?.startsWith('image/'));
  if (!file) throw new Error(`no image: ${(result.text || '').slice(0, 200)}`);
  return `data:${file.mediaType};base64,${file.base64}`;
}

// Image-only models take the photo as the starting image.
async function viaImage(model, b64, prompt) {
  const { images } = await generateImage({
    model,
    prompt: { images: [Buffer.from(b64, 'base64')], text: prompt },
    aspectRatio: '4:5',
  });
  const file = images?.[0];
  if (!file) throw new Error('no image');
  return `data:${file.mediaType || 'image/png'};base64,${file.base64}`;
}

async function draw(choice, b64, mediaType, prompt) {
  const c = RENDER_CHOICES[choice];
  const model = choice === 'standard' && process.env.RENDER_MODEL ? process.env.RENDER_MODEL : c.model;
  return c.kind === 'image' ? viaImage(model, b64, prompt) : viaChat(model, b64, mediaType, prompt);
}

const POSE = {
  top: 'hanging on a simple light wooden hanger, front view, sleeves relaxed at the sides',
  outerwear: 'hanging open on a simple light wooden hanger, front view, sleeves relaxed at the sides',
  dress: 'hanging on a simple light wooden hanger, front view, full length visible',
  bottom: 'hanging full length from a simple clip hanger by the waistband, front view, legs straight',
  shoes: 'as a pair standing side by side on the floor, three-quarter front view',
  socks: 'as a pair laid flat side by side, from above',
  shorts: 'laid perfectly flat, photographed from directly above, fully flattened and smoothed out like a store flat-lay photo, waistband straight across the top, both legs side by side and spread evenly, no folds',
  accessory: 'displayed neatly on its own, front view',
};

export async function POST(req) {
  if (process.env.RENDER_OFF === '1') return NextResponse.json({ error: 'off' }, { status: 503 });
  const body = await req.json().catch(() => null);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(body?.image || '');
  if (!m) return NextResponse.json({ error: 'bad_image' }, { status: 400 });
  if (m[2].length > 3_000_000) return NextResponse.json({ error: 'too_big' }, { status: 413 });

  const category = String(body.category || 'top');
  const section = String(body.section || '');
  const name = String(body.name || 'this clothing item').slice(0, 80);
  const colors = Array.isArray(body.colors) ? body.colors.slice(0, 3).map((c) => String(c).slice(0, 20)).join(' and ') : '';
  const brand = body.brand ? String(body.brand).slice(0, 40) : '';
  const which = [colors, brand, name].filter(Boolean).join(' ');
  const pose = section === 'socks' ? POSE.socks : section === 'shorts' ? POSE.shorts : POSE[category] || POSE.top;

  const g = await gate('render');
  if (!g.ok) return g.res;

  const prompt = `This photo is cropped around one piece of clothing: the ${which}. Parts of other clothes may show at the edges; ignore them completely.
Turn it into a clean online-store product photo of only that one item.
Show it ${pose}, fully stretched out and smoothed, with no wrinkles, folds or creases, as if freshly pressed.
Centered, filling most of the frame, on a plain seamless warm light-gray backdrop (#F1ECE4), soft even studio light, a soft natural shadow.
Keep it the SAME item: same colors, fabric, fit, pockets, collar, logos, graphics, text and print in the same places. Do not invent, remove or change any logo, text or design.
Only this one item: no people, no mannequin, no other clothes, no props, no words added. Portrait 4:5.`;

  const choice = await getRenderChoice();
  try {
    let image;
    let used = choice;
    try {
      image = await draw(choice, m[2], m[1], prompt);
    } catch (e) {
      if (choice === 'standard') throw e;
      console.error('[render] budget model failed, using standard', String(e?.message || e).slice(0, 300));
      used = 'standard';
      image = await draw('standard', m[2], m[1], prompt);
    }
    return NextResponse.json({ image, model: used });
  } catch (e) {
    console.error('[render] image AI failed', String(e?.message || e).slice(0, 500));
    await refund(g.user, 'render');
    return NextResponse.json({ error: 'render_failed', detail: String(e?.message || e).slice(0, 200) }, { status: 502 });
  }
}
