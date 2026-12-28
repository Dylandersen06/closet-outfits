import { NextResponse } from 'next/server';
import { profilesOn, isOwner } from '../../../../lib/server/store';
import { currentUser } from '../../../../lib/server/auth';
import { getRenderChoice, setRenderChoice, RENDER_CHOICES } from '../../../../lib/server/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function ownerOnly() {
  if (!profilesOn) return false;
  const user = await currentUser();
  return Boolean(user && isOwner(user));
}

export async function GET() {
  if (!(await ownerOnly())) return NextResponse.json({ error: 'owner_only' }, { status: 403 });
  return NextResponse.json({ render: await getRenderChoice(), choices: RENDER_CHOICES });
}

export async function POST(req) {
  if (!(await ownerOnly())) return NextResponse.json({ error: 'owner_only' }, { status: 403 });
  const { render } = await req.json().catch(() => ({}));
  if (!RENDER_CHOICES[render]) return NextResponse.json({ error: 'bad choice' }, { status: 400 });
  return NextResponse.json({ render: await setRenderChoice(render) });
}
