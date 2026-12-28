import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import { redis, profilesOn } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';
import { getPlan, pieceLimitFor, XL_PRICE_LABEL } from '../../../lib/server/plan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEEP = ['id', 'image', 'cutout', 'original', 'section', 'redrawn', 'name', 'brand', 'category', 'type', 'colors', 'pattern', 'style', 'warmth', 'seasons', 'added', 'status', 'worn'];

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
  if (out.worn !== undefined) {
    out.worn = Array.isArray(out.worn) ? out.worn.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-300) : undefined;
    if (!out.worn?.length) delete out.worn;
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

  const old = (await redis.get(`closet:${user}`)) || { items: [] };
  // Closets over the piece limit need Pro XL. Shrinking or editing is always allowed.
  const limit = pieceLimitFor(await getPlan(user));
  if (items.length > limit && items.length > (old.items || []).length) {
    return NextResponse.json(
      { error: 'pieces', message: `Closets over ${limit} pieces are on Pro XL (${XL_PRICE_LABEL}).` },
      { status: 402 }
    );
  }
  // delete photos of items that were removed
  const gone = (old.items || []).filter((i) => !ids.has(i.id)).flatMap((i) => [i.image, i.cutout, i.original].filter(Boolean));
  await redis.set(`closet:${user}`, { items, saved, updated: Date.now() });
  if (gone.length) await del(gone).catch(() => {});
  return NextResponse.json({ ok: true, count: items.length });
}
