import { NextResponse } from 'next/server';
import { redis, profilesOn, isOwner } from '../../../../lib/server/store';
import { currentUser } from '../../../../lib/server/auth';
import { stripe, siteUrl } from '../../../../lib/server/stripe';

export const runtime = 'nodejs';

// Starts Stripe Checkout for the Pro plan. Stripe hosts the payment page.
export async function POST(req) {
  if (!profilesOn || !stripe || !process.env.STRIPE_PRICE_ID) {
    return NextResponse.json({ error: 'Payments are not set up yet.' }, { status: 503 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (isOwner(user)) return NextResponse.json({ error: 'Owners never pay.' }, { status: 400 });
  const rec = await redis.get(`user:${user}`);
  const { plan } = await req.json().catch(() => ({}));
  const wantXl = plan === 'xl';
  const price = wantXl ? process.env.STRIPE_PRICE_ID_XL : process.env.STRIPE_PRICE_ID;
  if (!price) return NextResponse.json({ error: 'That plan isn’t set up yet.' }, { status: 503 });
  if (rec?.plan === 'pro' || rec?.plan === 'xl') {
    return NextResponse.json({ error: 'You already have a paid plan. Use Upgrade or Manage instead.' }, { status: 400 });
  }

  const base = siteUrl(req);
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price, quantity: 1 }],
    client_reference_id: user,
    metadata: { user },
    subscription_data: { metadata: { user } },
    ...(rec?.stripeCustomer ? { customer: rec.stripeCustomer } : {}),
    allow_promotion_codes: true,
    success_url: `${base}/?upgraded=1`,
    cancel_url: `${base}/?tab=account`,
  });
  return NextResponse.json({ url: session.url });
}
