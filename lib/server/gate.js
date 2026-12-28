import { NextResponse } from 'next/server';
import { profilesOn } from './store';
import { currentUser } from './auth';
import { useOne, PRICE_LABEL } from './plan';

const NAMES = { scan: 'photo scans', style: 'outfit requests', render: 'hanger photos' };

// AI features need an account (so strangers can't run up the AI bill) and count toward the plan.
// When the app has no storage set up, there are no accounts and nothing is counted.
export async function gate(kind) {
  if (!profilesOn) return { ok: true };
  const user = await currentUser();
  if (!user) {
    return {
      ok: false,
      res: NextResponse.json({ error: 'signin', message: 'Sign in to use the AI features.' }, { status: 401 }),
    };
  }
  const r = await useOne(user, kind);
  if (!r.ok) {
    return {
      ok: false,
      res: NextResponse.json(
        {
          error: 'limit',
          message: `You've used all ${r.limit} ${NAMES[kind]} on the Free plan this month. Go Pro (${PRICE_LABEL}) for unlimited.`,
        },
        { status: 402 }
      ),
    };
  }
  return { ok: true, user };
}
