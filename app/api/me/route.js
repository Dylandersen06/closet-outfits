import { NextResponse } from 'next/server';
import { redis, profilesOn, isOwner } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';
import { LIMITS, billingOn, PRICE_LABEL, getUsage } from '../../../lib/server/plan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  const base = { profiles: profilesOn, ai, billing: profilesOn && billingOn, price: PRICE_LABEL, limits: LIMITS, user: null };
  if (!profilesOn) return NextResponse.json(base);
  const user = await currentUser();
  if (!user) return NextResponse.json(base);
  const record = await redis.get(`user:${user}`);
  if (!record) return NextResponse.json(base);
  return NextResponse.json({
    ...base,
    user,
    displayName: record.displayName,
    plan: isOwner(user) ? 'owner' : record.plan === 'pro' ? 'pro' : 'free',
    owner: isOwner(user),
    fit: record.fit || 'any',
    hasBilling: Boolean(record.stripeCustomer),
    usage: await getUsage(user),
  });
}
