import { NextResponse } from 'next/server';
import { redis, profilesOn } from '../../../../lib/server/store';
import { currentUser } from '../../../../lib/server/auth';
import { setPlan } from '../../../../lib/server/plan';
import { stripe } from '../../../../lib/server/stripe';

export const runtime = 'nodejs';

// Moves a Pro member to Pro XL. Only runs when the member taps the button and confirms.
// Stripe charges just the difference for the rest of this billing period.
export async function POST() {
  if (!profilesOn || !stripe || !process.env.STRIPE_PRICE_ID_XL) {
    return NextResponse.json({ error: 'Pro XL isn’t set up yet.' }, { status: 503 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const rec = await redis.get(`user:${user}`);
  if (rec?.plan !== 'pro' || !rec.stripeSub) {
    return NextResponse.json({ error: 'Upgrade works for Pro members. Use Go Pro XL instead.' }, { status: 400 });
  }
  const sub = await stripe.subscriptions.retrieve(rec.stripeSub);
  const item = sub.items?.data?.[0];
  if (!item) return NextResponse.json({ error: 'Subscription not found.' }, { status: 404 });
  await stripe.subscriptions.update(rec.stripeSub, {
    items: [{ id: item.id, price: process.env.STRIPE_PRICE_ID_XL }],
    proration_behavior: 'create_prorations',
    metadata: { user },
  });
  await setPlan(user, 'xl');
  return NextResponse.json({ ok: true, plan: 'xl' });
}
