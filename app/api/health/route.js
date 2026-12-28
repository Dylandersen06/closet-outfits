import { NextResponse } from 'next/server';
import { generateText, generateImage } from 'ai';
import { getRenderChoice, RENDER_CHOICES } from '../../../lib/server/settings';
import { askClaude, anthropicKey } from '../../../lib/server/ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Checks that the AI services answer. Needs ?key= matching HEALTH_KEY so strangers can't run it.
export async function GET(req) {
  const key = new URL(req.url).searchParams.get('key');
  if (!process.env.HEALTH_KEY || key !== process.env.HEALTH_KEY) return NextResponse.json({ error: 'no' }, { status: 404 });
  const k = anthropicKey();
  // only the harmless start of the key and its length, never the key itself
  const out = { key: { starts: k.slice(0, 10), length: k.length, hasDots: /[\u2022\u00b7*]/.test(k) } };
  try {
    const d = await askClaude({ content: 'Reply with the single word: ok', maxTokens: 5 });
    out.claude = { ok: true, model: d.model, reply: (d.content?.[0]?.text || '').slice(0, 20) };
  } catch (e) {
    out.claude = { ok: false, error: String(e?.message || e).slice(0, 400) };
  }
  try {
    const r = await generateText({ model: process.env.RENDER_MODEL || 'google/gemini-3.1-flash-lite-image', prompt: 'A tiny plain gray square.' });
    out.imageAI = { ok: (r.files || []).some((f) => f.mediaType?.startsWith('image/')), files: (r.files || []).length };
  } catch (e) {
    out.imageAI = { ok: false, error: String(e?.message || e).slice(0, 400) };
  }
  try {
    out.render = await getRenderChoice();
    // a tiny gray starting picture, to check the budget model accepts a photo to work from
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGNoaGjAihiGpgQAoxw/wWLcz8AAAAAASUVORK5CYII=', 'base64');
    const r = await generateImage({ model: RENDER_CHOICES.budget.model, prompt: { images: [png], text: 'Make this a light gray square.' }, aspectRatio: '4:5' });
    out.budgetAI = { ok: (r.images || []).length > 0 };
  } catch (e) {
    out.budgetAI = { ok: false, error: String(e?.message || e).slice(0, 400) };
  }
  return NextResponse.json(out);
}
