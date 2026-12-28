import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import { redis, profilesOn } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEEP = ['id', 'image', 'cutout', 'original', 'section', 'redrawn', 'name', 'brand', 'category', 'type', 'colors', 'pattern', 'style', 'warmth', 'seasons', 'added', 'status'];

function cleanItem(i, user) {
  const out = {};
  for (const k of KEEP) if (i[k] !== undefined) out[k] = i[k];
  // only this user's own photos in this app's Blob store
  const ok = (u) => typeof u === 'string' && new RegExp(`^https://[a-z0-9-]+\\.public\\.blob\\.vercel-storage\\.com/closets/${user}/[A-Za-z0-9._-]+$`).test(u);
  if (out.cutout !== undefined && !ok(out.cutout)) delete out.cutout;
  if (out.original !== undefined && !ok(out.original)) delete out.original;
  if (typeof out.image !== 'string' || !new RegExp(`^https://[a-z0-9-]+\\.public\\.blob\\.vercel-storage\\.com/closets/${user}/[A-Za-z0-9._-]+$`).test(out.image)) {
    out.image = null;
  }
  if (out.status === 'tagging') out.status = 'manual';
  return out;
}

export async function GET() {
  if (!profilesOn) return NextResponse.json({ error: 'off' }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'signed_out' }, { status: 401 });
  const closet = (await redis.get(`closet:${user}`)) || { items: [], saved: [] };
  return NextResponse.json(closet);
}

export async function PUT(req) {
  if (!profilesOn) return NextResponse.json({ error: 'off' }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'signed_out' }, { status: 401 });
  const text = await req.text();
  if (text.length > 900_000) return NextResponse.json({ error: 'too_big' }, { status: 413 });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const items = (body.items || []).slice(0, 1500).map((i) => cleanItem(i, user)).filter((i) => i.id && i.image);
  const ids = new Set(items.map((i) => i.id));
  const saved = (body.saved || []).slice(0, 300).map((o) => ({
    ids: (o.ids || []).map(String).filter((id) => ids.has(id)),
    name: o.name ? String(o.name).slice(0, 60) : null,
    why: o.why ? String(o.why).slice(0, 200) : null,
    savedAt: Number(o.savedAt) || Date.now(),
  })).filter((o) => o.ids.length >= 2);

  // delete photos of items that were removed
  const old = (await redis.get(`closet:${user}`)) || { items: [] };
  const gone = (old.items || []).filter((i) => !ids.has(i.id)).flatMap((i) => [i.image, i.cutout, i.original].filter(Boolean));
  await redis.set(`closet:${user}`, { items, saved, updated: Date.now() });
  if (gone.length) await del(gone).catch(() => {});
  return NextResponse.json({ ok: true, count: items.length });
}
