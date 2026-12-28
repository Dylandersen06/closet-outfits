import { NextResponse } from 'next/server';
import { redis, profilesOn } from '../../../../lib/server/store';
import { setPlan } from '../../../../lib/server/plan';
import { stripe } from '../../../../lib/server/stripe';

export const runtime = 'nodejs';

const ACTIVE = new Set(['active', 'trialing', 'past_due']);
const planForPrice = (priceId) => (priceId && priceId === process.env.STRIPE_PRICE_ID_XL ? 'xl' : 'pro');

// Stripe calls this when someone pays, renews or cancels. Only signed Stripe events are trusted.
export async function POST(req) {
  if (!profilesOn || !stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'not configured' }, { status: 503 });
  }
  const raw = await req.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(raw, req.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  }

  const obj = event.data.object;
  if (event.type === 'checkout.session.completed' && obj.mode === 'subscription') {
    const user = obj.client_reference_id || obj.metadata?.user;
    if (user && obj.customer) {
      await redis.set(`stripecust:${obj.customer}`, user);
      let plan = 'pro';
      try {
        const sub = await stripe.subscriptions.retrieve(obj.subscription);
        plan = planForPrice(sub.items?.data?.[0]?.price?.id);
      } catch {}
      await setPlan(user, plan, { stripeCustomer: obj.customer, stripeSub: obj.subscription });
    }
  }
  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
    const user = obj.metadata?.user || (await redis.get(`stripecust:${obj.customer}`));
    if (user) {
      const pro = event.type !== 'customer.subscription.deleted' && ACTIVE.has(obj.status);
      const plan = pro ? planForPrice(obj.items?.data?.[0]?.price?.id) : 'free';
      await setPlan(user, plan, { stripeCustomer: obj.customer, stripeSub: obj.id });
    }
  }
  return NextResponse.json({ received: true });
}
