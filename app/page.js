'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { get, set, del } from 'idb-keyval';
import { resizeImage, cropImage, shrinkDataUrl } from '../lib/images';
import { makeOutfits } from '../lib/outfits';
import { readPlan } from '../lib/plans';

const CATS = [
  { id: 'top', label: 'Tops' },
  { id: 'bottom', label: 'Bottoms' },
  { id: 'dress', label: 'Dresses' },
  { id: 'outerwear', label: 'Jackets' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'accessory', label: 'Accessories' },
];
const CAT_LABEL = Object.fromEntries(CATS.map((c) => [c.id, c.label]));
const STYLES = ['casual', 'dressy', 'sporty', 'work'];
const WARMTH = ['light', 'medium', 'warm'];
const OCCASIONS = ['any', 'casual', 'work', 'going out', 'workout'];
const WEATHER = ['any', 'warm', 'mild', 'cold'];
const SORTS = [
  { id: 'type', label: 'Type' },
  { id: 'color', label: 'Color' },
  { id: 'style', label: 'Style' },
  { id: 'warmth', label: 'Warmth' },
  { id: 'newest', label: 'Newest' },
];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const jsonPost = (url, body, method = 'POST') =>
  fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export default function Home() {
  const [me, setMe] = useState(null); // {profiles, ai, user, displayName}
  const [localOnly, setLocalOnly] = useState(false);
  const [items, setItems] = useState([]);
  const [saved, setSaved] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState('closet');
  const [editing, setEditing] = useState(null);
  const [occasion, setOccasion] = useState('any');
  const [weather, setWeather] = useState('any');
  const [outfits, setOutfits] = useState([]);
  const [stylistBusy, setStylistBusy] = useState(false);
  const [plan, setPlan] = useState('');
  const [look, setLook] = useState(null); // {plan, dressCode, vibe, tip}
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(0); // photos still being processed
  const [phoneItems, setPhoneItems] = useState(0); // items saved on this phone, to move into a profile
  const [moving, setMoving] = useState(false);
  const fileRef = useRef(null);
  const state = useRef({ items: [], saved: [] });
  const saveTimer = useRef(null);

  const signedIn = Boolean(me?.user);
  const cloudRef = useRef(false);
  cloudRef.current = signedIn;

  // ---------- loading ----------
  useEffect(() => {
    (async () => {
      let info = { profiles: false, ai: false, user: null };
      try {
        info = await (await fetch('/api/me', { cache: 'no-store' })).json();
      } catch {}
      setMe(info);
      const localItems = (await get('items')) || [];
      if (info.user) {
        await loadCloud();
        setPhoneItems(localItems.length);
      } else {
        apply(localItems, (await get('saved')) || []);
        setLoaded(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadCloud() {
    const res = await fetch('/api/closet', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      apply(data.items || [], data.saved || []);
    }
    setLoaded(true);
  }

  function apply(nextItems, nextSaved) {
    state.current = { items: nextItems, saved: nextSaved };
    setItems(nextItems);
    setSaved(nextSaved);
  }

  // ---------- saving ----------
  function commit(nextItems = state.current.items, nextSaved = state.current.saved) {
    apply(nextItems, nextSaved);
    if (cloudRef.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const { items: i, saved: s } = state.current;
        jsonPost('/api/closet', { items: i.filter((x) => x.status !== 'tagging'), saved: s }, 'PUT').catch(() =>
          setMessage("Couldn't save to your profile. Check your connection.")
        );
      }, 700);
    } else {
      set('items', nextItems.filter((x) => x.status !== 'tagging'));
      set('saved', nextSaved);
    }
  }
  const updateItem = (id, patch) => commit(state.current.items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const updateMany = (ids, patch) => commit(state.current.items.map((i) => (ids.has(i.id) ? { ...i, ...patch } : i)));

  async function storeImage(dataUrl) {
    if (!cloudRef.current) return dataUrl;
    const res = await jsonPost('/api/upload', { image: dataUrl });
    if (!res.ok) throw new Error('upload failed');
    return (await res.json()).url;
  }

  // ---------- adding photos (one or many items per photo) ----------
  async function onFiles(e) {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    setTab('closet');
    setMessage('');
    setBusy((b) => b + files.length);
    for (const f of files) {
      try {
        await addPhoto(f);
      } catch {
        setMessage("One photo couldn't be added. Try it again.");
      } finally {
        setBusy((b) => b - 1);
      }
    }
  }

  async function addPhoto(file) {
    const photo = await resizeImage(file, 1280);
    const thumb = await shrinkDataUrl(photo, 400);
    const placeholderId = uid();
    commit([{ id: placeholderId, image: thumb, status: 'tagging', name: 'Finding clothes…', added: Date.now() }, ...state.current.items]);

    let found = [];
    if (me?.ai) {
      try {
        const res = await jsonPost('/api/detect', { image: photo });
        if (res.ok) found = (await res.json()).items || [];
      } catch {}
    }

    const made = [];
    if (found.length) {
      for (const f of found) {
        const crop = await cropImage(photo, f.box);
        const image = await storeImage(crop);
        const { box, ...tags } = f;
        made.push({ ...tags, id: uid(), image, status: 'done', added: Date.now() });
      }
    } else {
      const image = await storeImage(await shrinkDataUrl(photo));
      made.push({ id: uid(), image, status: 'manual', name: '', category: null, colors: [], added: Date.now() });
      if (me?.ai) setMessage("Couldn't spot clothes in one photo, so tap it to sort it yourself.");
    }
    commit([...made, ...state.current.items.filter((i) => i.id !== placeholderId)]);
    if (found.length > 1) setMessage(`Found ${found.length} items in that photo and added them all.`);
  }

  // ---------- profiles ----------
  async function signedInAs(info) {
    cloudRef.current = true;
    setMe((m) => ({ ...m, user: info.user, displayName: info.displayName }));
    setLocalOnly(false);
    setLoaded(false);
    const res = await fetch('/api/closet', { cache: 'no-store' });
    const data = res.ok ? await res.json() : { items: [], saved: [] };
    apply(data.items || [], data.saved || []);
    setPhoneItems(((await get('items')) || []).length);
    setLoaded(true);
  }

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    cloudRef.current = false;
    setMe((m) => ({ ...m, user: null, displayName: null }));
    apply([], []);
    setOutfits([]);
    setLoaded(true);
  }

  async function movePhoneItems() {
    setMoving(true);
    try {
      const local = (await get('items')) || [];
      const localSaved = (await get('saved')) || [];
      const moved = [];
      for (const it of local) {
        if (!it.image?.startsWith('data:')) continue;
        const image = await storeImage(it.image);
        moved.push({ ...it, image });
      }
      const nextItems = [...moved, ...state.current.items];
      const ids = new Set(nextItems.map((i) => i.id));
      const nextSaved = [...localSaved.filter((o) => o.ids.every((id) => ids.has(id))), ...state.current.saved];
      commit(nextItems, nextSaved);
      await del('items');
      await del('saved');
      setPhoneItems(0);
      setMessage(`Moved ${moved.length} items into your profile.`);
    } catch {
      setMessage("Couldn't move everything. Try again in a moment.");
    } finally {
      setMoving(false);
    }
  }

  // ---------- outfits ----------
  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
  const sortedItems = items.filter((i) => i.category && i.status !== 'tagging');

  function quickOutfits() {
    setMessage('');
    setLook(null);
    const o = makeOutfits(sortedItems, { occasion, weather });
    if (!o.length) setMessage('Add at least a top and a bottom (or a dress) to make outfits.');
    setOutfits(o);
  }

  async function stylistOutfits() {
    setMessage('');
    setLook(null);
    setStylistBusy(true);
    try {
      const res = await jsonPost('/api/outfits', { items: sortedItems, occasion, weather });
      const data = await res.json();
      if (!res.ok || !data.outfits?.length) throw new Error();
      setOutfits(data.outfits);
    } catch {
      setMessage('The AI stylist is unavailable right now, so here are quick picks instead.');
      setOutfits(makeOutfits(sortedItems, { occasion, weather }));
    } finally {
      setStylistBusy(false);
    }
  }

  async function planOutfits(e) {
    e?.preventDefault();
    const text = plan.trim();
    if (!text) return;
    setMessage('');
    setStylistBusy(true);
    const guess = readPlan(text);
    try {
      if (!me?.ai) throw new Error('no ai');
      const res = await jsonPost('/api/outfits', { items: sortedItems, plan: text, weather });
      const data = await res.json();
      if (!res.ok || !data.outfits?.length) throw new Error();
      setLook({ plan: text, dressCode: data.dressCode, vibe: data.vibe, tip: data.tip });
      setOutfits(data.outfits);
    } catch {
      const o = makeOutfits(sortedItems, { occasion: guess.occasion, weather: weather !== 'any' ? weather : guess.weather });
      setLook({ plan: text, dressCode: guess.dressCode, vibe: null, tip: me?.ai ? 'The AI stylist was busy, so these are quick picks.' : null });
      setOutfits(o);
      if (!o.length) setMessage('Add at least a top and a bottom (or a dress) to make outfits.');
    } finally {
      setStylistBusy(false);
    }
  }

  const keyOf = (o) => o.ids.slice().sort().join();
  const isSaved = (o) => saved.some((s) => keyOf(s) === keyOf(o));
  const toggleSave = (o) =>
    commit(undefined, isSaved(o) ? saved.filter((s) => keyOf(s) !== keyOf(o)) : [{ ...o, savedAt: Date.now() }, ...saved]);

  function removeItems(ids) {
    commit(
      state.current.items.filter((i) => !ids.has(i.id)),
      state.current.saved.filter((s) => !s.ids.some((id) => ids.has(id)))
    );
    setOutfits(outfits.filter((o) => !o.ids.some((id) => ids.has(id))));
    setEditing(null);
  }

  // ---------- screens ----------
  if (!me) return <main className="app"><p className="hint">Loading…</p></main>;

  if (me.profiles && !signedIn && !localOnly) {
    return <AuthScreen onDone={signedInAs} onSkip={() => setLocalOnly(true)} />;
  }

  const editItem = editing ? byId[editing] : null;

  return (
    <main className="app">
      <header className="top">
        <h1>Closet Outfits</h1>
        <div className="topRight">
          {signedIn ? (
            <ProfileMenu name={me.displayName || me.user} user={me.user} onSignOut={signOut} />
          ) : me.profiles ? (
            <button className="btn" onClick={() => setLocalOnly(false)}>Sign in</button>
          ) : null}
          <button className="btn primary" onClick={() => fileRef.current?.click()}>
            <CameraIcon /> Add clothes
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
      </header>

      <nav className="tabs" aria-label="Sections">
        {[
          ['closet', `My closet (${items.length})`],
          ['outfits', 'Outfits'],
          ['saved', `Saved (${saved.length})`],
        ].map(([id, label]) => (
          <button key={id} className={tab === id ? 'tab on' : 'tab'} onClick={() => setTab(id)} aria-pressed={tab === id}>
            {label}
          </button>
        ))}
      </nav>

      {!me.ai && (
        <p className="note">Auto-sorting is off because the app has no AI key yet, so tap each new item to choose what it is.</p>
      )}
      {!signedIn && me.profiles && (
        <p className="note">You're not signed in, so this closet is saved on this device only.</p>
      )}
      {signedIn && phoneItems > 0 && (
        <p className="note row-note">
          <span>{phoneItems} items are saved on this device but not in your profile.</span>
          <button className="btn small" onClick={movePhoneItems} disabled={moving}>
            {moving ? 'Moving…' : 'Move them to my profile'}
          </button>
        </p>
      )}
      {busy > 0 && <p className="note">Working on {busy} photo{busy > 1 ? 's' : ''}… finding and sorting each item.</p>}
      {message && <p className="note">{message}</p>}

      {tab === 'closet' && (
        <ClosetView
          items={items}
          loaded={loaded}
          onOpen={setEditing}
          onAdd={() => fileRef.current?.click()}
          onMove={updateMany}
          onRemove={removeItems}
        />
      )}

      {tab === 'outfits' && (
        <section>
          <form className="planBox" onSubmit={planOutfits}>
            <label htmlFor="plan">Where are you going or what are you doing?</label>
            <div className="planRow">
              <input
                id="plan"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                placeholder="e.g. first date at a nice Italian restaurant, Penn State football game, internship interview"
                maxLength={300}
              />
              <button className="btn primary" disabled={stylistBusy || !plan.trim()}>
                {stylistBusy ? 'Styling…' : 'Dress me'}
              </button>
            </div>
            <div className="examples">
              {['Dinner date downtown', 'Football tailgate', 'Job interview', 'Wedding guest', 'Gym', 'Class on campus'].map((ex) => (
                <button key={ex} type="button" className="chip" onClick={() => setPlan(ex)}>{ex}</button>
              ))}
            </div>
          </form>

          <p className="or">Or pick it yourself</p>
          <div className="controls">
            <label>
              Occasion
              <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                {OCCASIONS.map((o) => <option key={o} value={o}>{cap(o)}</option>)}
              </select>
            </label>
            <label>
              Weather
              <select value={weather} onChange={(e) => setWeather(e.target.value)}>
                {WEATHER.map((o) => <option key={o} value={o}>{cap(o)}</option>)}
              </select>
            </label>
            <button className="btn primary" onClick={quickOutfits}>Make outfits</button>
            {me.ai && (
              <button className="btn" onClick={stylistOutfits} disabled={stylistBusy}>
                {stylistBusy ? 'Thinking…' : 'Ask the AI stylist'}
              </button>
            )}
          </div>
          {look && outfits.length > 0 && (
            <div className="look">
              <small>For “{look.plan}”</small>
              {look.dressCode && <strong>Dress code: {look.dressCode}</strong>}
              {look.vibe && <p>{look.vibe}</p>}
              {look.tip && <p className="tip">{look.tip}</p>}
            </div>
          )}
          {outfits.length === 0 ? (
            <p className="hint">Type where you're going, or pick an occasion and weather.</p>
          ) : (
            <div className="outfits">
              {outfits.map((o, n) => (
                <OutfitCard key={n} o={o} byId={byId} saved={isSaved(o)} onSave={() => toggleSave(o)} />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'saved' && (
        <section>
          {saved.length === 0 ? (
            <p className="hint">Tap the heart on an outfit you like to keep it here.</p>
          ) : (
            <div className="outfits">
              {saved.map((o, n) => (
                <OutfitCard key={n} o={o} byId={byId} saved onSave={() => toggleSave(o)} />
              ))}
            </div>
          )}
        </section>
      )}

      {editItem && (
        <EditSheet
          item={editItem}
          onChange={(patch) => updateItem(editItem.id, patch)}
          onRemove={() => removeItems(new Set([editItem.id]))}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  );
}

// ---------- My closet: see everything, sort it, organize it ----------
function groupItems(items, sortBy) {
  const list = items.filter((i) => i.status !== 'tagging');
  if (sortBy === 'newest') {
    return [{ key: 'all', label: 'Newest first', items: [...list].sort((a, b) => (b.added || 0) - (a.added || 0)) }];
  }
  const keyFor = {
    type: (i) => i.category || '',
    color: (i) => (i.colors?.[0] || '').toLowerCase(),
    style: (i) => i.style || '',
    warmth: (i) => i.warmth || '',
  }[sortBy];
  const order = {
    type: CATS.map((c) => c.id),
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
    label: !k ? (sortBy === 'type' ? 'Needs sorting' : 'Not set') : sortBy === 'type' ? CAT_LABEL[k] : cap(k),
    items: groups.get(k),
  }));
}

function ClosetView({ items, loaded, onOpen, onAdd, onMove, onRemove }) {
  const [sortBy, setSortBy] = useState('type');
  const [query, setQuery] = useState('');
  const [organize, setOrganize] = useState(false);
  const [picked, setPicked] = useState(new Set());
  const [collapsed, setCollapsed] = useState(new Set());

  const working = items.filter((i) => i.status === 'tagging');
  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) =>
        [i.name, i.type, CAT_LABEL[i.category], ...(i.colors || []), i.style, i.pattern].join(' ').toLowerCase().includes(q)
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

  const summary = CATS.map((c) => [c.label, items.filter((i) => i.category === c.id).length]).filter(([, n]) => n);

  return (
    <section>
      <div className="summary" aria-label="What's in your closet">
        {summary.map(([label, n]) => (
          <span key={label} className="stat"><strong>{n}</strong> {label}</span>
        ))}
        {items.filter((i) => !i.category && i.status !== 'tagging').length > 0 && (
          <span className="stat warn"><strong>{items.filter((i) => !i.category && i.status !== 'tagging').length}</strong> to sort</span>
        )}
      </div>

      <div className="closetBar">
        <label className="grow">
          Search
          <input type="search" placeholder="e.g. black, hoodie, jeans" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label>
          Sort by
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <button className={organize ? 'btn primary' : 'btn'} onClick={() => { setOrganize(!organize); setPicked(new Set()); }} aria-pressed={organize}>
          {organize ? 'Done organizing' : 'Organize'}
        </button>
      </div>

      {organize && (
        <div className="bulk" role="region" aria-label="Move selected items">
          <span>{picked.size ? `${picked.size} selected` : 'Tap items to select them, or change each one’s type below its photo.'}</span>
          {picked.size > 0 && (
            <>
              <select
                aria-label="Move selected to"
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  onMove(picked, { category: e.target.value, status: 'done' });
                  setPicked(new Set());
                }}
              >
                <option value="">Move to…</option>
                {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <button className="btn small danger" onClick={() => { onRemove(picked); setPicked(new Set()); }}>Remove</button>
              <button className="btn small" onClick={() => setPicked(new Set())}>Clear</button>
            </>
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
                      <select
                        aria-label={`Type for ${i.name || 'item'}`}
                        value={i.category || ''}
                        onChange={(e) => onMove(new Set([i.id]), { category: e.target.value || null, status: 'done' })}
                      >
                        <option value="">Needs sorting</option>
                        {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                    </span>
                  </div>
                ) : (
                  <button key={i.id} className="card" onClick={() => onOpen(i.id)}>
                    <img src={i.image} alt={i.name || 'Clothing item'} />
                    <span className="cardText">
                      <strong>{i.name || 'Tap to sort'}</strong>
                      <small>
                        {i.category ? CAT_LABEL[i.category] : 'Needs sorting'}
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

function EditSheet({ item, onChange, onRemove, onClose }) {
  return (
    <div className="sheetBack" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Edit item" onClick={(e) => e.stopPropagation()}>
        <img src={item.image} alt={item.name || 'Clothing item'} />
        <label>
          Name
          <input value={item.name || ''} onChange={(e) => onChange({ name: e.target.value })} />
        </label>
        <label>
          Type
          <select value={item.category || ''} onChange={(e) => onChange({ category: e.target.value || null, status: 'done' })}>
            <option value="">Choose…</option>
            {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label>
          Colors (comma separated)
          <input
            value={(item.colors || []).join(', ')}
            onChange={(e) => onChange({ colors: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
          />
        </label>
        <div className="row">
          <label>
            Style
            <select value={item.style || ''} onChange={(e) => onChange({ style: e.target.value || null })}>
              <option value="">—</option>
              {STYLES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
            </select>
          </label>
          <label>
            Warmth
            <select value={item.warmth || ''} onChange={(e) => onChange({ warmth: e.target.value || null })}>
              <option value="">—</option>
              {WARMTH.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <button className="btn danger" onClick={onRemove}>Remove</button>
          <button className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

// ---------- sign in / create profile ----------
function AuthScreen({ onDone, onSkip }) {
  const [mode, setMode] = useState('signup');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await jsonPost(mode === 'signup' ? '/api/auth/signup' : '/api/auth/login', { username, password, displayName });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      await onDone(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app authWrap">
      <form className="auth" onSubmit={submit}>
        <h1>Closet Outfits</h1>
        <p className="hint">Make a profile so your closet is saved and shows up on any phone or computer you sign in on.</p>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'tab on' : 'tab'} onClick={() => setMode('signup')}>
            Create profile
          </button>
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'tab on' : 'tab'} onClick={() => setMode('login')}>
            Sign in
          </button>
        </div>
        {mode === 'signup' && (
          <label>
            Your name
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" placeholder="e.g. Dylan" />
          </label>
        )}
        <label>
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            minLength={8}
            required
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'One sec…' : mode === 'signup' ? 'Create my profile' : 'Sign in'}
        </button>
        <button type="button" className="linkBtn" onClick={onSkip}>Use without a profile (this device only)</button>
      </form>
    </main>
  );
}

function ProfileMenu({ name, user, onSignOut }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="profile">
      <button className="avatar" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Profile: ${name}`}>
        {name.charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="menu">
          <strong>{name}</strong>
          <small>@{user}</small>
          <button className="btn small" onClick={onSignOut}>Sign out</button>
        </div>
      )}
    </div>
  );
}

function OutfitCard({ o, byId, saved, onSave }) {
  const pieces = o.ids.map((id) => byId[id]).filter(Boolean);
  if (!pieces.length) return null;
  return (
    <article className="outfit">
      <div className="pieces">
        {pieces.map((p) => (
          <figure key={p.id}>
            <img src={p.image} alt={p.name || 'Clothing item'} />
            <figcaption>{p.name}</figcaption>
          </figure>
        ))}
      </div>
      <div className="outfitFoot">
        <div>
          {o.name && <strong>{o.name}</strong>}
          {o.why && <p>{o.why}</p>}
        </div>
        <button className={saved ? 'heart on' : 'heart'} onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save outfit'} aria-pressed={saved}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M12 21s-7-4.5-9.3-9A5.2 5.2 0 0 1 12 6.4 5.2 5.2 0 0 1 21.3 12C19 16.5 12 21 12 21z" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </article>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
