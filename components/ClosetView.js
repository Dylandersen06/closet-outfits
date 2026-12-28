'use client';

import { useState } from 'react';
import { CATS, CAT_LABEL, STYLES, WARMTH, SORTS, cap, CameraIcon } from './shared';
import { SECTIONS, SECTION_BY_ID, sectionFor } from '../lib/sections';

// ---------- My closet: see everything, sort it, organize it ----------
function groupItems(items, sortBy) {
  const list = items.filter((i) => i.status !== 'tagging');
  if (sortBy === 'newest') {
    return [{ key: 'all', label: 'Newest first', items: [...list].sort((a, b) => (b.added || 0) - (a.added || 0)) }];
  }
  const keyFor = {
    type: (i) => sectionFor(i) || '',
    color: (i) => (i.colors?.[0] || '').toLowerCase(),
    style: (i) => i.style || '',
    warmth: (i) => i.warmth || '',
  }[sortBy];
  const order = {
    type: SECTIONS.map((x) => x.id),
    style: STYLES,
    warmth: WARMTH,
  }[sortBy];
  const groups = new Map();
  for (const i of list) {
    const k = keyFor(i);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    if (!a) return -1; // "needs sorting" first
    if (!b) return 1;
    if (order) return order.indexOf(a) - order.indexOf(b);
    return groups.get(b).length - groups.get(a).length;
  });
  return keys.map((k) => ({
    key: k || 'none',
    label: !k ? (sortBy === 'type' ? 'Needs sorting' : 'Not set') : sortBy === 'type' ? SECTION_BY_ID[k]?.label || cap(k) : cap(k),
    items: groups.get(k),
  }));
}

export default function ClosetView({ items, loaded, onOpen, onAdd, onMove, onRemove }) {
  const [sortBy, setSortBy] = useState('type');
  const [query, setQuery] = useState('');
  const [organize, setOrganize] = useState(false);
  const [picked, setPicked] = useState(new Set());
  const [collapsed, setCollapsed] = useState(new Set());

  const working = items.filter((i) => i.status === 'tagging');
  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) =>
        [i.name, i.brand, i.type, CAT_LABEL[i.category], SECTION_BY_ID[sectionFor(i)]?.label, ...(i.colors || []), i.style, i.pattern].join(' ').toLowerCase().includes(q)
      )
    : items;
  const groups = groupItems(filtered, sortBy);

  const togglePick = (id) => {
    const next = new Set(picked);
    next.has(id) ? next.delete(id) : next.add(id);
    setPicked(next);
  };
  const toggleGroup = (k) => {
    const next = new Set(collapsed);
    next.has(k) ? next.delete(k) : next.add(k);
    setCollapsed(next);
  };

  if (loaded && items.length === 0) {
    return (
      <div className="empty">
        <h2>Start with a few photos</h2>
        <p>
          Take a photo of one item, or lay out a bunch of clothes and get them all in one shot. The app finds each piece,
          cuts it out and sorts it for you.
        </p>
        <button className="btn primary" onClick={onAdd}><CameraIcon /> Take a photo</button>
      </div>
    );
  }

  const summary = SECTIONS.map((x) => [x.label, items.filter((i) => i.status !== 'tagging' && sectionFor(i) === x.id).length]).filter(([, n]) => n);

  return (
    <section>
      <p className="summary" aria-label="What's in your closet">
        {summary.map(([label, n], k) => (
          <span key={label} className="stat">{k > 0 && <span className="dot" aria-hidden="true">·</span>}<strong>{n}</strong> {label}</span>
        ))}
        {items.filter((i) => !i.category && i.status !== 'tagging').length > 0 && (
          <span className="stat warn"><span className="dot" aria-hidden="true">·</span><strong>{items.filter((i) => !i.category && i.status !== 'tagging').length}</strong> to sort</span>
        )}
      </p>

      <div className="closetBar">
        <input
          type="search"
          className="search"
          aria-label="Search your closet"
          placeholder="Search: black, Nike, hoodie…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className={organize ? 'btn primary small' : 'btn ghost small'} onClick={() => { setOrganize(!organize); setPicked(new Set()); }} aria-pressed={organize}>
          {organize ? 'Done' : 'Organize'}
        </button>
      </div>
      <div className="sortRow" role="group" aria-label="Sort by">
        <span className="eyebrow">Sort</span>
        {SORTS.map((s) => (
          <button key={s.id} className={sortBy === s.id ? 'tag on' : 'tag'} onClick={() => setSortBy(s.id)} aria-pressed={sortBy === s.id}>
            {s.label}
          </button>
        ))}
      </div>

      {organize && (
        <div className="bulk" role="region" aria-label="Move selected items">
          <span>{picked.size ? `${picked.size} selected — move to:` : 'Tap items to select them, then tap where they belong.'}</span>
          {picked.size > 0 && (
            <div className="bulkTags">
              {SECTIONS.map((x) => (
                <button
                  key={x.id}
                  className="tag light"
                  onClick={() => {
                    onMove(picked, { section: x.id, category: x.category, status: 'done' });
                    setPicked(new Set());
                  }}
                >
                  {x.label}
                </button>
              ))}
              <button className="tag light danger" onClick={() => { onRemove(picked); setPicked(new Set()); }}>Remove</button>
              <button className="tag light" onClick={() => setPicked(new Set())}>Clear</button>
            </div>
          )}
        </div>
      )}

      {working.length > 0 && (
        <div className="grid working">
          {working.map((i) => (
            <div key={i.id} className="card ghost">
              <img src={i.image} alt="" />
              <span className="cardText"><strong>Finding clothes…</strong></span>
            </div>
          ))}
        </div>
      )}

      {groups.length === 0 && q && <p className="hint">Nothing matches “{query}”.</p>}

      {groups.map((g) => (
        <div key={g.key} className="group">
          <button className="groupHead" onClick={() => toggleGroup(g.key)} aria-expanded={!collapsed.has(g.key)}>
            <span>{g.label}</span>
            <span className="count">{g.items.length}</span>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style={{ transform: collapsed.has(g.key) ? 'rotate(-90deg)' : 'none' }}>
              <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          {!collapsed.has(g.key) && (
            <div className="grid">
              {g.items.map((i) =>
                organize ? (
                  <div key={i.id} className={picked.has(i.id) ? 'card picked' : 'card'}>
                    <button className="pickBtn" onClick={() => togglePick(i.id)} aria-pressed={picked.has(i.id)} aria-label={`Select ${i.name || 'item'}`}>
                      <img src={i.image} alt={i.name || 'Clothing item'} />
                      <span className="check" aria-hidden="true">{picked.has(i.id) ? '✓' : ''}</span>
                    </button>
                    <span className="cardText">
                      <strong>{i.name || 'Unnamed item'}</strong>
                      <small>{sectionFor(i) ? SECTION_BY_ID[sectionFor(i)].label : 'Needs sorting'}</small>
                    </span>
                  </div>
                ) : (
                  <button key={i.id} className="card" onClick={() => onOpen(i.id)}>
                    <img src={i.image} alt={i.name || 'Clothing item'} />
                    <span className="cardText">
                      <strong>{i.name || 'Tap to sort'}</strong>
                      <small>
                        {i.brand ? `${i.brand} · ` : ''}
                        {sectionFor(i) ? SECTION_BY_ID[sectionFor(i)].label : 'Needs sorting'}
                        {i.colors?.length ? ` · ${i.colors.join(', ')}` : ''}
                      </small>
                    </span>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

