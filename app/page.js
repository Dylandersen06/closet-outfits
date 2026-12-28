'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { get, set, del } from 'idb-keyval';
import { resizeImage, cropImage, shrinkDataUrl } from '../lib/images';
import { OutfitCard, EditSheet, CameraIcon, jsonPost } from '../components/shared';
import ClosetView from '../components/ClosetView';
import OutfitsView from '../components/OutfitsView';
import PackView from '../components/PackView';
import Intro from '../components/Intro';
import Wrapped, { useWrapped } from '../components/Wrapped';
import { feel } from '../lib/feel';
import AccountView from '../components/AccountView';
import AuthScreen from '../components/AuthScreen';
import CameraSheet from '../components/CameraSheet';
import { studioPhoto, warmUpStudio } from '../lib/studio';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export default function Home() {
  const [me, setMe] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [items, setItems] = useState([]);
  const [saved, setSaved] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState('closet');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState(null); // {text, action?}
  const [busy, setBusy] = useState(0);
  const [phoneItems, setPhoneItems] = useState(0);
  const [moving, setMoving] = useState(false);
  const [camera, setCamera] = useState(false);
  const [localFit, setLocalFit] = useState('any');
  const [intro, setIntro] = useState(false);
  const [wrapOpen, setWrapOpen] = useState(false);
  const queue = useRef(Promise.resolve());
  const renderBlocked = useRef(false);
  const piecesFull = useRef(false);
  const unsorted = useRef(0);
  const pendingStudio = useRef(new Map());
  const studioRunning = useRef(false);
  const cameraOpen = useRef(false);
  const meRef = useRef(null);
  meRef.current = me;
  const fileRef = useRef(null);
  const state = useRef({ items: [], saved: [] });
  const saveTimer = useRef(null);

  const signedIn = Boolean(me?.user);
  const cloudRef = useRef(false);
  cloudRef.current = signedIn;
  // AI needs a key on the server, and an account when accounts are switched on.
  const aiReady = Boolean(me?.ai && (!me?.profiles || signedIn));
  const fit = signedIn ? me?.fit || 'any' : localFit;

  // When the app comes back on screen, check for a newer version and reload into it
  // (only when nothing is in progress, so no photos or edits get lost).
  const idle = useRef(true);
  idle.current = !camera && !busy && !editing;
  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD;
    if (!mine || mine === 'dev') return;
    async function check() {
      if (document.visibilityState !== 'visible' || !idle.current) return;
      try {
        const r = await fetch('/api/version', { cache: 'no-store' });
        const { build } = await r.json();
        if (build && build !== 'dev' && build !== mine && idle.current) window.location.reload();
      } catch {}
    }
    document.addEventListener('visibilitychange', check);
    const t = setInterval(check, 5 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      clearInterval(t);
    };
  }, []);

  // Color theme follows the fit: plum and blush for women's, charcoal and sage otherwise.
  useEffect(() => {
    const theme = fit === 'womens' ? 'womens' : 'neutral';
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'womens' ? '#f6ece9' : '#efeae1');
  }, [fit]);

  async function changeFit(next) {
    if (signedIn) {
      setMe((m) => ({ ...m, fit: next }));
      await jsonPost('/api/profile', { fit: next }, 'PATCH').catch(() => {});
    } else {
      setLocalFit(next);
      set('fit', next);
    }
  }

  // ---------- loading ----------
  async function refreshMe() {
    let info = { profiles: false, ai: false, user: null };
    try {
      info = await (await fetch('/api/me', { cache: 'no-store' })).json();
    } catch {}
    setMe(info);
    meRef.current = info;
    if (info.plan === 'xl' || info.owner) piecesFull.current = false;
    return info;
  }

  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'account') setTab('account');
      if (params.get('upgraded')) {
        setTab('account');
        setMessage({ text: 'Welcome to Pro! It can take a few seconds to show up.' });
        setTimeout(refreshMe, 4000);
      }
      if (params.toString()) window.history.replaceState(null, '', '/');

      const info = await refreshMe();
      const localItems = (await get('items')) || [];
      setLocalFit((await get('fit')) || 'any');
      if (!(await get('introDone'))) setIntro(true);
      if (info.user) {
        const res = await fetch('/api/closet', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          apply(data.items || [], data.saved || []);
        }
        setPhoneItems(localItems.length);
      } else {
        apply(localItems, (await get('saved')) || []);
        if (info.profiles && !localItems.length) setShowAuth(true);
      }
      setLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        jsonPost('/api/closet', { items: i.filter((x) => x.status !== 'tagging'), saved: s }, 'PUT')
          .then(async (res) => {
            if (res.status === 402) setMessage({ text: (await res.json()).message, action: 'xl' });
          })
          .catch(() => setMessage({ text: "Couldn't save to your account. Check your connection." }));
      }, 700);
    } else {
      set('items', nextItems.filter((x) => x.status !== 'tagging'));
      set('saved', nextSaved);
    }
  }
  const updateItem = (id, patch) => commit(state.current.items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const todayKey = () => new Date().toLocaleDateString('en-CA');
  const woreToday = (o) => o.ids.length > 0 && o.ids.every((id) => byId[id]?.worn?.includes(todayKey()));
  // Logs (or un-logs) today's wear on every piece in the outfit. Closet Wrapped counts these.
  function woreOutfit(o) {
    const d = todayKey();
    const undo = woreToday(o);
    feel(undo ? 'tick' : 'pop');
    commit(
      state.current.items.map((i) =>
        o.ids.includes(i.id)
          ? { ...i, worn: undo ? (i.worn || []).filter((x) => x !== d) : [...new Set([...(i.worn || []), d])].slice(-300) }
          : i
      )
    );
  }
  const updateMany = (ids, patch) => commit(state.current.items.map((i) => (ids.has(i.id) ? { ...i, ...patch } : i)));

  async function storeImage(dataUrl, extra = false) {
    if (!cloudRef.current) return dataUrl;
    const res = await jsonPost('/api/upload', { image: dataUrl, extra });
    const data = await res.json().catch(() => ({}));
    if (res.status === 402) {
      const err = new Error(data.message);
      err.pieces = true;
      throw err;
    }
    if (!res.ok) throw new Error('upload failed');
    return data.url;
  }

  const needPro = (text) => setMessage({ text, action: 'pro' });
  const needSignIn = (text) => setMessage({ text: text || 'Sign in to use the AI features.', action: 'signin' });

  // ---------- adding photos (one or many items per photo) ----------
  // Photos go into a line and are handled one after another, so the camera never has to wait.
  function enqueue(files) {
    setMessage(null);
    unsorted.current = 0;
    setBusy((b) => b + files.length);
    for (const f of files) {
      queue.current = queue.current
        .then(() => (piecesFull.current ? null : addPhoto(f)))
        .catch((e) => {
          if (e?.pieces) {
            piecesFull.current = true;
            setMessage({ text: e.message, action: 'xl' });
          } else setMessage({ text: "One photo couldn't be added. Try it again." });
        })
        .finally(() => setBusy((b) => b - 1));
    }
    queue.current = queue.current.then(() => (cloudRef.current ? refreshMe() : null));
  }

  function onFiles(e) {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    setTab('closet');
    enqueue(files);
  }

  function openCamera() {
    setTab('closet');
    cameraOpen.current = true;
    setCamera(true);
  }

  function closeCamera() {
    cameraOpen.current = false;
    setCamera(false);
    warmUpStudio();
    queue.current = queue.current.then(() => runStudio());
    runStudio();
  }

  // Runs several jobs at a time (e.g. hanger photos for every piece in one picture).
  async function inParallel(list, limit, fn) {
    const out = new Array(list.length);
    let next = 0;
    async function worker() {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i], i);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
    return out;
  }

  async function detect(photo, single = false) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await jsonPost('/api/detect', { image: photo, single });
        const data = await res.json();
        if (res.ok) return data.items || [];
        if (res.status === 402) { needPro(data.message); return []; }
        if (res.status === 401) { needSignIn(data.message); return []; }
      } catch {}
    }
    return [];
  }

  const lastRenderError = useRef('');
  async function hangerPhoto(crop, tags) {
    if (renderBlocked.current) {
      lastRenderError.current = 'Hanger photos are paused for this session.';
      return null;
    }
    try {
      const res = await jsonPost('/api/render', {
        image: crop,
        category: tags.category,
        section: tags.section,
        name: tags.name,
        colors: tags.colors,
        brand: tags.brand,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.image) return data.image;
      lastRenderError.current = `${data.message || data.error || 'No picture came back'} (code ${res.status})`;
      if (res.status === 402) { renderBlocked.current = true; needPro(data.message); }
      if (res.status === 503) renderBlocked.current = true;
    } catch (e) {
      lastRenderError.current = `Couldn’t reach the server (${String(e?.message || e).slice(0, 60)})`;
    }
    console.warn('[hanger photo]', lastRenderError.current);
    return null;
  }

  // Redo the clean photo for pieces already in the closet (pants added before flat-lays, older pieces, etc.)
  const [redrawing, setRedrawing] = useState(new Set());
  async function redraw(ids) {
    const list = [...ids].map((id) => state.current.items.find((i) => i.id === id)).filter(Boolean);
    if (!list.length) return;
    setRedrawing((r) => new Set([...r, ...list.map((i) => i.id)]));
    renderBlocked.current = false;
    let ok = 0;
    await inParallel(list, 2, async (item) => {
      try {
        const src = item.original || item.image; // a saved photo URL (the server fetches it) or a photo kept on this phone
        const hanger = await hangerPhoto(src, item);
        if (!hanger) return;
        lastRenderError.current = '';
        const image = await storeImage(hanger);
        const original = item.original || item.image;
        updateItem(item.id, { image, original, redrawn: true });
        ok += 1;
      } catch (e) {
        console.error('redraw failed', e);
      } finally {
        setRedrawing((r) => {
          const n = new Set(r);
          n.delete(item.id);
          return n;
        });
      }
    });
    feel(ok ? 'done' : 'tick');
    if (ok < list.length) setMessage({ text: `${ok ? `Cleaned up ${ok} of ${list.length}.` : 'The cleanup didn’t work.'} Reason: ${lastRenderError.current || 'unknown'}` });
    else setMessage({ text: ok === 1 ? 'Cleaned up.' : `Cleaned up ${ok} pieces.` });
  }

  // How many more pieces fit on this person's plan (signed in, not Pro XL or owner).
  function roomLeft() {
    if (!cloudRef.current || !meRef.current) return Infinity;
    const m = meRef.current;
    if (m.owner || m.plan === 'xl') return Infinity;
    const count = state.current.items.filter((i) => i.status !== 'tagging').length;
    return (m.pieceLimit || 150) - count;
  }
  function piecesError() {
    const m = meRef.current || {};
    const e = new Error(`Your closet is full at ${m.pieceLimit || 150} pieces. Closets over ${m.pieceLimit || 150} are on Pro XL (${m.priceXl || '$6.99/month'}).`);
    e.pieces = true;
    return e;
  }

  // Step 1, right away and light on the phone: find every piece, sort it, put it on a hanger, save it.
  async function addPhoto(file) {
    if (roomLeft() <= 0) throw piecesError();
    const photo = await resizeImage(file, 1568, 0.88);
    const thumb = await shrinkDataUrl(photo, 400);
    const placeholderId = uid();
    commit([{ id: placeholderId, image: thumb, status: 'tagging', name: 'Finding clothes…', added: Date.now() }, ...state.current.items]);

    let found = [];
    if (aiReady) {
      found = await detect(photo);
      // nothing spotted: read it as one piece rather than leave it for the person to sort
      if (!found.length) found = await detect(photo, true);
    }
    const room = roomLeft();
    const trimmed = found.length > room;
    if (trimmed) found = found.slice(0, Math.max(0, room));

    const made = [];
    let renderFail = '';
    try {
      if (found.length) {
        const pieces = await inParallel(found, 3, async (f) => {
          const crop = await cropImage(photo, f.box, 1000);
          const { box, visible, confidence, ...tags } = f;
          // already store-photo neat: a free cleanup is enough, no paid redraw. Pants and shorts always get redrawn flat.
          const wanted = !(tags.neat && tags.category !== 'bottom');
          const hanger = wanted ? await hangerPhoto(crop, tags) : null;
          if (wanted && !hanger) renderFail = lastRenderError.current || 'unknown';
          const image = await storeImage(hanger || (await shrinkDataUrl(crop, 800)));
          const original = hanger ? await storeImage(await shrinkDataUrl(crop, 600), true) : null;
          const id = uid();
          pendingStudio.current.set(id, { src: hanger || crop, redrawn: Boolean(hanger) });
          return {
            ...tags,
            id,
            image,
            ...(original ? { original, redrawn: true } : {}),
            status: 'done',
            added: Date.now(),
          };
        });
        made.push(...pieces);
        if (renderFail) setMessage({ text: `Saved, but the clean hanger photo didn’t work. Reason: ${renderFail}` });
      } else if (!aiReady) {
        // no AI on this app (or not signed in): nothing can sort it, so keep the plain photo
        const src = await shrinkDataUrl(photo, 1000);
        const image = await storeImage(await shrinkDataUrl(photo, 800));
        const id = uid();
        pendingStudio.current.set(id, { src, redrawn: false });
        made.push({ id, image, status: 'manual', name: '', category: null, colors: [], added: Date.now() });
      } else {
        // Only sorted pieces go into the closet. This photo couldn't be sorted, so it stays out.
        commit(state.current.items.filter((i) => i.id !== placeholderId));
        unsorted.current += 1;
        setMessage({ text: `${unsorted.current === 1 ? 'One photo' : `${unsorted.current} photos`} couldn’t be sorted, so ${unsorted.current === 1 ? 'it wasn’t' : 'they weren’t'} added. Try again with the clothes spread out in good light.` });
        return;
      }
    } catch (e) {
      commit([...made, ...state.current.items.filter((i) => i.id !== placeholderId)]);
      throw e;
    }
    commit([...made, ...state.current.items.filter((i) => i.id !== placeholderId)]);
    if (trimmed) {
      piecesFull.current = true;
      setMessage({ text: piecesError().message, action: 'xl' });
    } else if (found.length > 1) {
      const hung = made.filter((m) => m.redrawn).length;
      setMessage({ text: `Found ${found.length} pieces in that photo and sorted them${hung ? ', and put them on hangers' : ''}.` });
    }
    if (!cameraOpen.current) runStudio();
  }

  // Step 2, the heavy part (background removal for the mannequin and the clean studio frame).
  // It waits until the camera is closed so shooting never lags.
  async function runStudio() {
    if (studioRunning.current) return;
    studioRunning.current = true;
    try {
      while (!cameraOpen.current && pendingStudio.current.size) {
        const [id, job] = pendingStudio.current.entries().next().value;
        pendingStudio.current.delete(id);
        if (!state.current.items.some((i) => i.id === id)) continue;
        try {
          const studio = await studioPhoto(job.src);
          const patch = {};
          if (studio.cutout) patch.cutout = await storeImage(studio.cutout, true);
          // a hanger photo is already clean; a plain photo gets the studio frame
          if (!job.redrawn) patch.image = await storeImage(studio.image, true);
          if (Object.keys(patch).length) updateItem(id, patch);
        } catch {}
        await new Promise((r) => setTimeout(r, 30));
      }
    } finally {
      studioRunning.current = false;
    }
  }

  // ---------- accounts ----------
  async function signedInAs() {
    cloudRef.current = true;
    setShowAuth(false);
    setLoaded(false);
    await refreshMe();
    const res = await fetch('/api/closet', { cache: 'no-store' });
    const data = res.ok ? await res.json() : { items: [], saved: [] };
    apply(data.items || [], data.saved || []);
    setPhoneItems(((await get('items')) || []).length);
    setMessage(null);
    setLoaded(true);
  }

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    cloudRef.current = false;
    await refreshMe();
    apply([], []);
    setTab('closet');
    setShowAuth(true);
  }

  async function movePhoneItems() {
    setMoving(true);
    try {
      const local = (await get('items')) || [];
      const localSaved = (await get('saved')) || [];
      const moved = [];
      for (const it of local) {
        if (!it.image?.startsWith('data:')) continue;
        moved.push({
          ...it,
          image: await storeImage(it.image),
          ...(it.cutout?.startsWith('data:') ? { cutout: await storeImage(it.cutout) } : {}),
        });
      }
      const nextItems = [...moved, ...state.current.items];
      const ids = new Set(nextItems.map((i) => i.id));
      commit(nextItems, [...localSaved.filter((o) => o.ids.every((id) => ids.has(id))), ...state.current.saved]);
      await del('items');
      await del('saved');
      setPhoneItems(0);
      setMessage({ text: `Moved ${moved.length} pieces into your account.` });
    } catch {
      setMessage({ text: "Couldn't move everything. Try again in a moment." });
    } finally {
      setMoving(false);
    }
  }

  // ---------- outfits ----------
  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
  const wrapData = useWrapped(items, saved);
  const keyOf = (o) => o.ids.slice().sort().join();
  const isSaved = (o) => saved.some((s) => keyOf(s) === keyOf(o));
  const toggleSave = (o) => {
    feel(isSaved(o) ? 'tick' : 'pop');
    return commit(undefined, isSaved(o) ? saved.filter((s) => keyOf(s) !== keyOf(o)) : [{ ...o, savedAt: Date.now() }, ...saved]);
  };

  function removeItems(ids) {
    commit(
      state.current.items.filter((i) => !ids.has(i.id)),
      state.current.saved.filter((s) => !s.ids.some((id) => ids.has(id)))
    );
    setEditing(null);
  }

  // ---------- screens ----------
  if (!me) return <main className="app"><p className="hint">Loading…</p></main>;
  if (showAuth && me.profiles && !signedIn) {
    return <AuthScreen onDone={signedInAs} onSkip={() => setShowAuth(false)} />;
  }

  const editItem = editing ? byId[editing] : null;
  const TABS = [
    ['closet', 'Closet'],
    ['outfits', 'Dress me'],
    ['pack', 'Pack'],
    ['saved', 'Saved'],
    ['account', me.owner ? 'Owner' : 'Me'],
  ];

  return (
    <main className="app">
      <Backdrop />
      <header className="top">
        <span className="wordmark">Hanger</span>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
      </header>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map(([id, label, n]) => (
          <button key={id} className={tab === id ? 'tabBtn on' : 'tabBtn'} onClick={() => { if (tab !== id) feel('tick'); setTab(id); }} aria-current={tab === id ? 'page' : undefined}>
            <TabIcon id={id} />
            <span>{label}</span>
            {n ? <span className="tabBadge">{n}</span> : null}
          </button>
        ))}
      </nav>
      <button className="fab" onClick={openCamera} aria-label="Take photos of clothes">
        <CameraIcon />
      </button>

      {me.profiles && !signedIn && (
        <p className="note">
          You’re not signed in, so this closet lives on this device only.{' '}
          <button className="inlineLink" onClick={() => setShowAuth(true)}>Sign in</button>
        </p>
      )}
      {signedIn && phoneItems > 0 && (
        <p className="note rowNote">
          <span>{phoneItems} pieces are saved on this device but not in your account.</span>
          <button className="btn small" onClick={movePhoneItems} disabled={moving}>
            {moving ? 'Moving…' : 'Move them over'}
          </button>
        </p>
      )}
      {busy > 0 && <p className="note">Working on {busy} photo{busy > 1 ? 's' : ''}… finding each piece, cleaning up the photo and sorting it.</p>}
      {message && (
        <p className="note rowNote">
          <span>{message.text}</span>
          {message.action === 'xl' && (
            <button className="btn small primary" onClick={() => { setTab('account'); setMessage(null); }}>See Pro XL</button>
          )}
          {message.action === 'pro' && (
            <button className="btn small primary" onClick={() => { setTab('account'); setMessage(null); }}>See Pro</button>
          )}
          {message.action === 'signin' && (
            <button className="btn small primary" onClick={() => { setShowAuth(true); setMessage(null); }}>Sign in</button>
          )}
        </p>
      )}

      {tab === 'closet' && (
        <ClosetView name={me?.displayName || me?.user} onWrapped={wrapData ? () => setWrapOpen(true) : null} onRedraw={aiReady ? redraw : null} redrawing={redrawing} items={items} loaded={loaded} onOpen={setEditing} onAdd={openCamera} onMove={updateMany} onRemove={removeItems} />
      )}

      {tab === 'outfits' && (
        <OutfitsView
          items={items}
          byId={byId}
          aiReady={aiReady}
          isSaved={isSaved}
          onSave={toggleSave}
          onWore={woreOutfit}
          woreToday={woreToday}
          onNeedPro={(t) => { needPro(t); refreshMe(); }}
          onNeedSignIn={needSignIn}
          fit={fit}
        />
      )}

      {tab === 'pack' && (
        <PackView
          items={items}
          byId={byId}
          aiReady={aiReady}
          onNeedPro={(t) => { needPro(t); refreshMe(); }}
          onNeedSignIn={needSignIn}
          fit={fit}
        />
      )}

      {wrapOpen && wrapData && <Wrapped data={wrapData} onClose={() => setWrapOpen(false)} onTick={() => feel('tick')} />}

      {intro && loaded && (
        <Intro
          onDone={() => { setIntro(false); set('introDone', true).catch(() => {}); }}
          onCamera={() => { setTab('closet'); openCamera(); }}
        />
      )}

      {tab === 'saved' && (
        <section>
          {saved.length === 0 ? (
            <p className="hint">Tap the heart on an outfit you like and it’ll live here.</p>
          ) : (
            <div className="outfits">
              {saved.map((o, n) => (
                <OutfitCard key={n} o={o} byId={byId} fit={fit} saved onSave={() => toggleSave(o)} onWore={() => woreOutfit(o)} wore={woreToday(o)} />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'account' && <AccountView me={me} pieces={signedIn ? items.filter((i) => i.status !== 'tagging').length : 0} onChanged={refreshMe} fit={fit} onFit={changeFit} onSignIn={() => setShowAuth(true)} onSignOut={signOut} />}

      {camera && (
        <CameraSheet onShot={(f) => enqueue([f])} onPickFiles={enqueue} onClose={closeCamera} working={busy} />
      )}

      {editItem && (
        <EditSheet item={editItem} redrawing={redrawing.has(editItem.id)} onRedraw={aiReady ? () => redraw([editItem.id]) : null} onChange={(patch) => updateItem(editItem.id, patch)} onRemove={() => removeItems(new Set([editItem.id]))} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}

function TabIcon({ id }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      {id === 'closet' && (
        <>
          <path {...common} d="M12 4.5a2 2 0 1 1-2 2" />
          <path {...common} d="M12 6.5v2L3 15.5h18L12 8.5" />
        </>
      )}
      {id === 'outfits' && <path {...common} d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" />}
      {id === 'pack' && (
        <>
          <rect {...common} x="4" y="7.5" width="16" height="12.5" rx="2.5" />
          <path {...common} d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M4 12.5h16" />
        </>
      )}
      {id === 'saved' && <path {...common} d="M12 20s-7-4.4-9-8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9 4.6C19 15.6 12 20 12 20z" />}
      {id === 'account' && (
        <>
          <circle {...common} cx="12" cy="8.5" r="3.5" />
          <path {...common} d="M5 20c1.2-3.6 4-5.3 7-5.3s5.8 1.7 7 5.3" />
        </>
      )}
    </svg>
  );
}


// Soft shapes behind everything: a closet-door arch, a sun circle, a pill and a stitched line.
function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <span className="shape arch" />
      <span className="shape sun" />
      <span className="shape pill" />
      <svg className="shape stitch" viewBox="0 0 300 120" fill="none">
        <path d="M5 90 C 60 10, 120 10, 150 60 S 240 120, 295 30" stroke="currentColor" strokeWidth="2.5" strokeDasharray="7 9" strokeLinecap="round" />
      </svg>
    </div>
  );
}
