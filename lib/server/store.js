import { Redis } from '@upstash/redis';

// Works with Vercel's Upstash (KV_REST_API_*) or a plain Upstash database (UPSTASH_REDIS_REST_*).
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const redis = url && token ? new Redis({ url, token }) : null;
export const blobOn = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export const profilesOn = Boolean(redis && blobOn);

export const USER_RE = /^[a-z0-9_]{3,30}$/;
export const cleanUser = (u) => String(u || '').trim().toLowerCase();
