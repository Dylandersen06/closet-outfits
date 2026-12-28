import { Redis } from '@upstash/redis';

// Works with Vercel's Upstash (KV_REST_API_*) or a plain Upstash database (UPSTASH_REDIS_REST_*).
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const redis = url && token ? new Redis({ url, token }) : null;
// Older Blob stores give a read-write token; newer ones give a store ID and sign in with Vercel's OIDC token.
export const blobOn = Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
export const profilesOn = Boolean(redis && blobOn);

export const USER_RE = /^[a-z0-9_]{3,30}$/;
export const cleanUser = (u) => String(u || '').trim().toLowerCase();

// Owner accounts: set OWNER_USERNAMES in Vercel (comma separated). Only the server decides this.
export const OWNERS = new Set(
  String(process.env.OWNER_USERNAMES || '')
    .split(',')
    .map((u) => u.trim().toLowerCase())
    .filter(Boolean)
);
export const isOwner = (user) => OWNERS.has(String(user || '').toLowerCase());
