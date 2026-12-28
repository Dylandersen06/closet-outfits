import { NextResponse } from 'next/server';
import { redis, profilesOn, isOwner } from '../../../../lib/server/store';
import { currentUser } from '../../../../lib/server/auth';
import { monthTotals } from '../../../../lib/server/plan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Numbers for the owner: who signed up, who pays, how much AI was used this month.
export async function GET() {
  if (!profilesOn) return NextResponse.json({ error: 'off' }, { status: 503 });
  const user = await currentUser();
  if (!user || !isOwner(user)) return NextResponse.json({ error: 'owner_only' }, { status: 403 });

  const names = (await redis.smembers('users')) || [];
  const records = names.length ? await redis.mget(...names.map((n) => `user:${n}`)) : [];
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const people = names
    .map((n, i) => ({ user: n, ...(records[i] || {}) }))
    .filter((r) => r.created)
    .map((r) => ({
      user: r.user,
      name: r.displayName || r.user,
      plan: isOwner(r.user) ? 'owner' : ['pro', 'xl'].includes(r.plan) ? r.plan : 'free',
      gift: Boolean(r.gift),
      created: r.created,
    }))
    .sort((a, b) => b.created - a.created);

  return NextResponse.json({
    accounts: people.length,
    pro: people.filter((p) => p.plan === 'pro' || p.plan === 'xl').length,
    newThisWeek: people.filter((p) => p.created > weekAgo).length,
    usage: await monthTotals(),
    recent: people.slice(0, 25),
  });
}
