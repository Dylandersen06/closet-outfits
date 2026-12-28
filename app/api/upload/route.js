import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { profilesOn } from '../../../lib/server/store';
import { currentUser } from '../../../lib/server/auth';

export const runtime = 'nodejs';

// Saves one item photo (already cropped and shrunk in the browser) to the user's profile.
export async function POST(req) {
  if (!profilesOn) return NextResponse.json({ error: 'off' }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'signed_out' }, { status: 401 });
  const { image } = await req.json().catch(() => ({}));
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(image || '');
  if (!m) return NextResponse.json({ error: 'bad_image' }, { status: 400 });
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1_500_000) return NextResponse.json({ error: 'too_big' }, { status: 413 });
  const blob = await put(`closets/${user}/item.${ext}`, buf, {
    access: 'public',
    contentType: `image/${m[1]}`,
    addRandomSuffix: true,
  });
  return NextResponse.json({ url: blob.url });
}
