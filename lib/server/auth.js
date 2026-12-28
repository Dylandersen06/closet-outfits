import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE = 'closet_session';
const MAX_AGE = 60 * 60 * 24 * 60; // 60 days

function secret() {
  const s =
    process.env.AUTH_SECRET ||
    (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '') + ':closet-outfits';
  if (s.length < 20) throw new Error('No secret available for sessions');
  return crypto.createHash('sha256').update(s).digest();
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function checkPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

function sign(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

export async function startSession(username) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const value = `${username}.${exp}`;
  const jar = await cookies();
  jar.set(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function currentUser() {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [user, exp, sig] = parts;
  const value = `${user}.${exp}`;
  let good;
  try {
    const a = Buffer.from(sign(value));
    const b = Buffer.from(sig);
    good = a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return null;
  }
  if (!good || Number(exp) < Date.now() / 1000) return null;
  return user;
}
