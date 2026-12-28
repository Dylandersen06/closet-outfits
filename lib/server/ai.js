// The key as saved in Vercel, without stray spaces, line breaks or quotes from copy-paste.
export function anthropicKey() {
  return String(process.env.ANTHROPIC_API_KEY || '').trim().replace(/^["']|["']$/g, '').trim();
}

// Small helper for calling Claude from the server.
export async function askClaude({ content, maxTokens = 1500, tools, model, beta }) {
  const res = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': anthropicKey(),
      'anthropic-version': '2023-06-01',
      ...(beta ? { 'anthropic-beta': beta } : {}),
    },
    body: JSON.stringify({
      model: model || process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content }],
      ...(tools ? { tools } : {}),
    }),
  });
  if (!res.ok) throw new Error(`ai ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// Pulls the last JSON object out of Claude's reply text.
export function lastJson(data) {
  const texts = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text || '');
  for (let i = texts.length - 1; i >= 0; i--) {
    const t = texts[i];
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a !== -1 && b > a) {
      try {
        return JSON.parse(t.slice(a, b + 1));
      } catch {}
    }
  }
  const all = texts.join('');
  return JSON.parse(all.slice(all.indexOf('{'), all.lastIndexOf('}') + 1));
}

// Web pages the search found, for showing where the info came from.
export function sourcesFrom(data, max = 4) {
  const seen = new Map();
  for (const c of data.content || []) {
    if (c.type === 'web_search_tool_result' && Array.isArray(c.content)) {
      for (const r of c.content) {
        if (r.url && !seen.has(r.url)) seen.set(r.url, String(r.title || r.url).slice(0, 90));
      }
    }
    if (c.type === 'web_fetch_tool_result' && c.content?.url && !seen.has(c.content.url)) {
      seen.set(c.content.url, String(c.content.content?.title || c.content.url).slice(0, 90));
    }
    for (const cit of c.citations || []) {
      if (cit.url && !seen.has(cit.url)) seen.set(cit.url, String(cit.title || cit.url).slice(0, 90));
    }
  }
  return [...seen].slice(0, max).map(([url, title]) => ({ url, title }));
}

export function closetForAI(items) {
  return (items || []).slice(0, 400).map((i) => ({
    id: String(i.id),
    name: String(i.name || '').slice(0, 60),
    brand: i.brand ? String(i.brand).slice(0, 40) : undefined,
    category: i.category,
    section: i.section,
    type: i.type,
    colors: i.colors,
    pattern: i.pattern,
    style: i.style,
    warmth: i.warmth,
  }));
}

export function cleanOutfits(list, items) {
  const valid = new Set(items.map((i) => i.id));
  return (list || [])
    .map((o) => ({
      ids: (o.ids || []).map(String).filter((id) => valid.has(id)),
      name: o.name ? String(o.name).slice(0, 60) : null,
      why: o.why ? String(o.why).slice(0, 220) : null,
    }))
    .filter((o) => o.ids.length >= 1);
}

// A screenshot sent from the phone, as a Claude image block (or null if it isn't a usable image).
export function imageBlock(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m || m[2].length > 5_000_000) return null;
  return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
}

export const firstLink = (text) => (String(text).match(/https?:\/\/[^\s"'<>]+/) || [null])[0];
