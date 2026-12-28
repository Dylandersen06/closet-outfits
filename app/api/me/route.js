import { NextResponse } from 'next/server';
import { redis, profilesOn, isOwner } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';
import { LIMITS, billingOn, xlBillingOn, PRICE_LABEL, XL_PRICE_LABEL, PIECE_LIMIT, PLANS, getUsage } from '../../../lib/server/plan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  const base = { profiles: profilesOn, ai, billing: profilesOn && billingOn, billingXl: profilesOn && xlBillingOn, price: PRICE_LABEL, priceXl: XL_PRICE_LABEL, pieceLimit: PIECE_LIMIT, limits: LIMITS, user: null };
  if (!profilesOn) return NextResponse.json(base);
  const user = await currentUser();
  if (!user) return NextResponse.json(base);
  const record = await redis.get(`user:${user}`);
  if (!record) return NextResponse.json(base);
  return NextResponse.json({
    ...base,
    user,
    displayName: record.displayName,
    plan: isOwner(user) ? 'owner' : PLANS.includes(record.plan) ? record.plan : 'free',
    pieces: ((await redis.get(`closet:${user}`))?.items || []).length,
    owner: isOwner(user),
    fit: record.fit || 'any',
    hasBilling: Boolean(record.stripeCustomer),
    usage: await getUsage(user),
  });
}
