import { NextResponse } from 'next/server';
import { weatherFor } from '../../../lib/server/weather';

export const runtime = 'nodejs';

// Forecast near the person's own location (no AI involved), for when they didn't name a place.
export async function POST(req) {
  const b = await req.json().catch(() => null);
  const lat = Number(b?.lat);
  const lon = Number(b?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const today = new Date().toISOString().slice(0, 10);
  const ok = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const start = ok(b.start) ? b.start : today;
  const end = ok(b.end) ? b.end : start;
  const hour = Number.isInteger(b.hour) && b.hour >= 0 && b.hour <= 23 ? b.hour : null;
  const weather = await weatherFor({ city: '', start, end, hour }, { lat, lon });
  return NextResponse.json({ weather });
}

// Quick check from a browser: /api/weather?lat=40.79&lon=-77.86
export async function GET(req) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get('lat'));
  const lon = Number(u.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const today = new Date().toISOString().slice(0, 10);
  return NextResponse.json({ weather: await weatherFor({ city: '', start: today, end: today, hour: null }, { lat, lon }) });
}
