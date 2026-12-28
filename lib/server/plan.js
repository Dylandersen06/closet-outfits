import { redis, isOwner } from './store';

// What each plan gets per calendar month. Pro limits are only there to stop abuse.
export const LIMITS = {
  free: { scan: 30, style: 10, render: 10 },
  pro: { scan: 2000, style: 1500, render: 600 },
  xl: { scan: 2000, style: 1500, render: 600 },
  owner: { scan: 1e9, style: 1e9, render: 1e9 },
};

export const billingOn = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);
export const PRICE_LABEL = process.env.PRO_PRICE_LABEL || '$4.99/month';
export const XL_PRICE_LABEL = process.env.XL_PRICE_LABEL || '$6.99/month';
export const xlBillingOn = Boolean(billingOn && process.env.STRIPE_PRICE_ID_XL);
// Closets bigger than this need Pro XL. Owners and Pro XL have no piece limit.
export const PIECE_LIMIT = Number(process.env.PIECE_LIMIT) || 150;
export const PLANS = ['free', 'pro', 'xl'];
export const isPaid = (plan) => plan === 'pro' || plan === 'xl';
export const pieceLimitFor = (plan) => (plan === 'xl' || plan === 'owner' ? Infinity : PIECE_LIMIT);

const month = () => new Date().toISOString().slice(0, 7); // e.g. 2026-12
const key = (user, kind) => `usage:${user}:${month()}:${kind}`;

export async function getPlan(user) {
  if (isOwner(user)) return 'owner';
  const rec = await redis.get(`user:${user}`);
  if (!rec) return 'free';
  return PLANS.includes(rec.plan) ? rec.plan : 'free';
}

export async function getUsage(user) {
  const kinds = Object.keys(LIMITS.free);
  const vals = await Promise.all(kinds.map((k) => redis.get(key(user, k))));
  return Object.fromEntries(kinds.map((k, i) => [k, Number(vals[i]) || 0]));
}

// Counts one use. Returns {ok:false} without counting when the month's limit is reached.
export async function useOne(user, kind) {
  const plan = await getPlan(user);
  const limit = LIMITS[plan][kind];
  const k = key(user, kind);
  const n = await redis.incr(k);
  if (n === 1) await redis.expire(k, 60 * 60 * 24 * 40);
  const s = `stats:${month()}:${kind}`;
  if (n <= limit) {
    const t = await redis.incr(s);
    if (t === 1) await redis.expire(s, 60 * 60 * 24 * 400);
  }
  if (n > limit) {
    await redis.decr(k);
    return { ok: false, plan, limit };
  }
  return { ok: true, plan, limit, used: n };
}

export async function setPlan(user, plan, extra = {}) {
  const rec = await redis.get(`user:${user}`);
  if (!rec) return;
  await redis.set(`user:${user}`, { ...rec, ...extra, plan });
}

export async function monthTotals() {
  const kinds = Object.keys(LIMITS.free);
  const vals = await Promise.all(kinds.map((k) => redis.get(`stats:${month()}:${k}`)));
  return Object.fromEntries(kinds.map((k, i) => [k, Number(vals[i]) || 0]));
}

// Gives back a use when the AI call failed, so failures never count against the plan.
export async function refund(user, kind) {
  if (!user) return;
  try {
    const k = key(user, kind);
    if ((Number(await redis.get(k)) || 0) > 0) await redis.decr(k);
    const t = `stats:${month()}:${kind}`;
    if ((Number(await redis.get(t)) || 0) > 0) await redis.decr(t);
  } catch {}
}
