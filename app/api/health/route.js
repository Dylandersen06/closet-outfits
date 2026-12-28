import { NextResponse } from 'next/server';
import { generateText } from 'ai';
import { askClaude } from '../../../lib/server/ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Checks that the AI services answer. Needs ?key= matching HEALTH_KEY so strangers can't run it.
export async function GET(req) {
  const key = new URL(req.url).searchParams.get('key');
  if (!process.env.HEALTH_KEY || key !== process.env.HEALTH_KEY) return NextResponse.json({ error: 'no' }, { status: 404 });
  const out = {};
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
  return NextResponse.json(out);
}
