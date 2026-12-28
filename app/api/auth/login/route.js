import { NextResponse } from 'next/server';
import { redis, profilesOn, cleanUser } from '../../../../lib/server/store';
import { checkPassword, startSession } from '../../../../lib/server/auth';

export const runtime = 'nodejs';

export async function POST(req) {
  if (!profilesOn) return NextResponse.json({ error: 'Profiles are not set up on this app yet.' }, { status: 503 });
  const { username, password } = await req.json().catch(() => ({}));
  const user = cleanUser(username);

  // slow down password guessing: 10 tries per 15 minutes per username
  const triesKey = `tries:${user}`;
  const tries = await redis.incr(triesKey);
  if (tries === 1) await redis.expire(triesKey, 900);
  if (tries > 10) return NextResponse.json({ error: 'Too many tries. Wait 15 minutes.' }, { status: 429 });

  const record = user ? await redis.get(`user:${user}`) : null;
  if (!record || typeof password !== 'string' || !checkPassword(password, record.pass)) {
    return NextResponse.json({ error: 'Wrong username or password.' }, { status: 401 });
  }
  await redis.del(triesKey);
  await redis.sadd('users', user);
  await startSession(user);
  return NextResponse.json({ user, displayName: record.displayName });
}
