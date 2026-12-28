'use client';

import { useState } from 'react';
import { CATS, CAT_LABEL, STYLES, WARMTH, SORTS, cap, CameraIcon } from './shared';
import { SECTIONS, SECTION_BY_ID, sectionFor } from '../lib/sections';
import { feel } from '../lib/feel';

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

export default function ClosetView({ name, onWrapped, onRedraw, redrawing, items, loaded, onOpen, onAdd, onMove, onRemove }) {
  const [sortBy, setSortBy] = useState('type');
  const [query, setQuery] = useState('');
  const [organize, setOrganize] = useState(false);
  const [picked, setPicked] = useState(new Set());
  const [collapsed, setCollapsed] = useState(new Set());
  const [focus, setFocus] = useState(null); // a section opened with "See all"

  const working = items.filter((i) => i.status === 'tagging');
  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) =>
        [i.name, i.brand, i.type, CAT_LABEL[i.category], SECTION_BY_ID[sectionFor(i)]?.label, ...(i.colors || []), i.style, i.pattern].join(' ').toLowerCase().includes(q)
      )
    : items;
  const groups = groupItems(filtered, sortBy);
  const railMode = sortBy === 'type' && !q && !organize;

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
        <EmptyRack />
        <h2>An empty rack.</h2>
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
      <div className="closetHero">
        <p className="heroKicker">{name ? `${name}’s` : 'Your'}</p>
        <h1 className="heroTitle">Closet</h1>
        <div className="heroStats">
          <span><strong>{items.filter((i) => i.status !== 'tagging').length}</strong> pieces</span>
          <span><strong>{summary.length}</strong> sections</span>
        </div>
        {onWrapped && (
          <button className="wrapOpen" onClick={() => { feel('pop'); onWrapped(); }}>
            <span className="wrapDot" aria-hidden="true" /> Your {new Date().getFullYear()} Closet Wrapped
          </button>
        )}
      </div>

      {onRedraw && (() => {
        const messy = items.filter((i) => i.status !== 'tagging' && i.category === 'bottom' && !i.redrawn);
        const busyN = messy.filter((i) => redrawing?.has(i.id)).length;
        if (!messy.length) return null;
        return (
          <div className="note rowNote">
            <span>{busyN ? `Cleaning up ${busyN} pair${busyN === 1 ? '' : 's'}…` : `${messy.length} pair${messy.length === 1 ? '' : 's'} of pants or shorts still ${messy.length === 1 ? 'has its' : 'have their'} original photo.`}</span>
            {!busyN && <button className="btn small primary" onClick={() => onRedraw(messy.map((i) => i.id))}>Lay {messy.length === 1 ? 'it' : 'them'} flat</button>}
          </div>
        );
      })()}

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

      {railMode && !focus ? (
        groups.map((g) => (
          <div key={g.key} className="rail">
            <div className="railHead">
              <h2>{g.label} <span className="count">{g.items.length}</span></h2>
              {g.items.length > 3 && (
                <button className="seeAll" onClick={() => setFocus(g.key)}>See all</button>
              )}
            </div>
            <div className="railTrack">
              <div className="rod" aria-hidden="true"><span className="bracket l" /><span className="bracket r" /></div>
              <div className="railItems">
                {g.items.map((i, n) => (
                  <button key={i.id} className="hanging" style={{ '--tilt': `${[-1.4, 0.9, -0.5, 1.3, -1, 0.4][n % 6]}deg` }} onClick={() => { feel('hanger'); onOpen(i.id); }}>
                    <Hook />
                    <span className="hangPhoto"><img src={i.image} alt={i.name || 'Clothing item'} /></span>
                    <span className="hangTag"><span className="hole" />{i.brand ? <em>{i.brand}</em> : null}{i.name || 'Unnamed'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))
      ) : (
        <>
          {focus && (
            <button className="back" onClick={() => setFocus(null)}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              All sections
            </button>
          )}
          {(focus ? groups.filter((g) => g.key === focus) : groups).map((g) => (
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
        </>
      )}
    </section>
  );
}


function Hook() {
  return (
    <svg className="hook" viewBox="0 0 40 22" width="40" height="22" aria-hidden="true">
      <path d="M20 2 a4 4 0 1 1 -4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M20 6 L20 9 L4 20 L36 20 L20 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function EmptyRack() {
  return (
    <svg className="emptyRack" viewBox="0 0 220 110" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 20 H210" strokeWidth="5" className="emptyRod" />
      <path d="M60 20 v6 l-26 20 h52 l-26 -20" />
      <path d="M110 20 v6 l-26 20 h52 l-26 -20" transform="rotate(6 110 30)" />
      <path d="M160 20 v6 l-26 20 h52 l-26 -20" transform="rotate(-4 160 30)" />
    </svg>
  );
}
