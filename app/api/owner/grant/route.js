import { NextResponse } from 'next/server';
import { redis, profilesOn, isOwner, cleanUser } from '../../../../lib/server/store';
import { currentUser } from '../../../../lib/server/auth';

export const runtime = 'nodejs';

// The owner can give someone Pro for free, or take a free gift back.
// Paid subscriptions are left alone: those change through Stripe.
export async function POST(req) {
  if (!profilesOn) return NextResponse.json({ error: 'off' }, { status: 503 });
  const me = await currentUser();
  if (!me || !isOwner(me)) return NextResponse.json({ error: 'Only the owner can do this.' }, { status: 403 });

  const { username, pro } = await req.json().catch(() => ({}));
  const user = cleanUser(username);
  const rec = user ? await redis.get(`user:${user}`) : null;
  if (!rec) return NextResponse.json({ error: `No account called @${user || '?'}.` }, { status: 404 });
  if (!pro && rec.stripeSub && ['pro', 'xl'].includes(rec.plan) && !rec.gift) {
    return NextResponse.json({ error: `@${user} pays through Stripe, so cancel it there instead.` }, { status: 400 });
  }
  // a gift is Pro XL, so a gifted closet never hits the piece limit
  await redis.set(`user:${user}`, { ...rec, plan: pro ? 'xl' : 'free', gift: Boolean(pro) });
  return NextResponse.json({ ok: true, user, plan: pro ? 'xl' : 'free' });
}
