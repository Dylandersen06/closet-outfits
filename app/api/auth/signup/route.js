import { NextResponse } from 'next/server';
import { redis, profilesOn, USER_RE, cleanUser } from '../../../../lib/server/store';
import { hashPassword, startSession } from '../../../../lib/server/auth';

export const runtime = 'nodejs';

export async function POST(req) {
  if (!profilesOn) return NextResponse.json({ error: 'Profiles are not set up on this app yet.' }, { status: 503 });
  const { username, password, displayName, fit } = await req.json().catch(() => ({}));
  const user = cleanUser(username);
  if (!USER_RE.test(user)) {
    return NextResponse.json({ error: 'Usernames are 3–30 letters, numbers or underscores.' }, { status: 400 });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    return NextResponse.json({ error: 'Use a password of at least 8 characters.' }, { status: 400 });
  }
  const record = {
    pass: hashPassword(password),
    displayName: String(displayName || username).trim().slice(0, 40),
    created: Date.now(),
    fit: ['mens', 'womens', 'any'].includes(fit) ? fit : 'any',
  };
  // nx: only create if the username is free
  const ok = await redis.set(`user:${user}`, record, { nx: true });
  if (!ok) return NextResponse.json({ error: 'That username is taken.' }, { status: 409 });
  await redis.sadd('users', user);
  await startSession(user);
  return NextResponse.json({ user, displayName: record.displayName });
}
