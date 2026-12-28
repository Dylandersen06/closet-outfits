import { NextResponse } from 'next/server';
import { redis, profilesOn } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';

export const runtime = 'nodejs';

// Small profile settings the person can change themselves.
export async function PATCH(req) {
  if (!profilesOn) return NextResponse.json({ error: 'off' }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'signed_out' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const rec = await redis.get(`user:${user}`);
  if (!rec) return NextResponse.json({ error: 'signed_out' }, { status: 401 });
  const next = { ...rec };
  if (['mens', 'womens', 'any'].includes(body.fit)) next.fit = body.fit;
  if (typeof body.displayName === 'string' && body.displayName.trim()) next.displayName = body.displayName.trim().slice(0, 40);
  await redis.set(`user:${user}`, next);
  return NextResponse.json({ ok: true, fit: next.fit, displayName: next.displayName });
}
