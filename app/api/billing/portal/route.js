import { NextResponse } from 'next/server';
import { redis, profilesOn } from '../../../../lib/server/store';
import { currentUser } from '../../../../lib/server/auth';
import { stripe, siteUrl } from '../../../../lib/server/stripe';

export const runtime = 'nodejs';

// Opens Stripe's billing page, where a Pro member can update their card or cancel.
export async function POST(req) {
  if (!profilesOn || !stripe) return NextResponse.json({ error: 'Payments are not set up yet.' }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const rec = await redis.get(`user:${user}`);
  if (!rec?.stripeCustomer) return NextResponse.json({ error: 'No subscription found.' }, { status: 404 });
  const session = await stripe.billingPortal.sessions.create({
    customer: rec.stripeCustomer,
    return_url: `${siteUrl(req)}/?tab=account`,
  });
  return NextResponse.json({ url: session.url });
}
