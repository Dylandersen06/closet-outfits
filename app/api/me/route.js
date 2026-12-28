import { NextResponse } from 'next/server';
import { redis, profilesOn } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  if (!profilesOn) return NextResponse.json({ profiles: false, ai, user: null });
  const user = await currentUser();
  if (!user) return NextResponse.json({ profiles: true, ai, user: null });
  const record = await redis.get(`user:${user}`);
  if (!record) return NextResponse.json({ profiles: true, ai, user: null });
  return NextResponse.json({ profiles: true, ai, user, displayName: record.displayName });
}
