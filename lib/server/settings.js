import { redis } from './store';

// App-wide settings the owner can change from the Owner tab, no redeploy needed.
export const RENDER_CHOICES = {
  standard: { label: 'Standard', model: 'google/gemini-3.1-flash-lite-image', cost: '3.4¢', kind: 'chat' },
  budget: { label: 'Budget', model: 'meta/muse-image-2.0', cost: '1¢', kind: 'image' },
};

export async function getRenderChoice() {
  try {
    const v = redis ? await redis.get('settings:render') : null;
    if (RENDER_CHOICES[v]) return v;
  } catch {}
  return RENDER_CHOICES[process.env.RENDER_DEFAULT] ? process.env.RENDER_DEFAULT : 'standard';
}

export async function setRenderChoice(v) {
  if (!RENDER_CHOICES[v]) throw new Error('bad choice');
  await redis.set('settings:render', v);
  return v;
}
