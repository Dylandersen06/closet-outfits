'use client';

import { useState } from 'react';
import Mannequin from './Mannequin';
import { SECTIONS, sectionFor } from '../lib/sections';

export const CATS = [
  { id: 'top', label: 'Tops' },
  { id: 'bottom', label: 'Bottoms' },
  { id: 'dress', label: 'Dresses' },
  { id: 'outerwear', label: 'Jackets' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'accessory', label: 'Accessories' },
];
export const CAT_LABEL = Object.fromEntries(CATS.map((c) => [c.id, c.label]));
export const STYLES = ['casual', 'dressy', 'sporty', 'work'];
export const WARMTH = ['light', 'medium', 'warm'];
export const SORTS = [
  { id: 'type', label: 'Section' },
  { id: 'color', label: 'Color' },
  { id: 'style', label: 'Style' },
  { id: 'warmth', label: 'Warmth' },
  { id: 'newest', label: 'Newest' },
];

export const FITS = [
  ['mens', 'Men’s'],
  ['womens', 'Women’s'],
  ['any', 'Either'],
];

export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
export const jsonPost = (url, body, method = 'POST') =>
  fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

function TagPicker({ label, options, value, onPick }) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="fieldLabel">{label}</span>
      <div className="tags">
        {options.map(([id, text]) => (
          <button key={id} type="button" className={value === id ? 'tag on' : 'tag'} aria-pressed={value === id} onClick={() => onPick(value === id ? null : id)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function SheetPhoto({ item }) {
  const [orig, setOrig] = useState(false);
  return (
    <div className="sheetPhoto">
      <img src={orig && item.original ? item.original : item.image} alt={item.name || 'Clothing item'} />
      {item.original && (
        <div className="viewToggle" role="group" aria-label="Which photo">
          <button type="button" className={!orig ? 'tag on' : 'tag'} aria-pressed={!orig} onClick={() => setOrig(false)}>On hanger (AI)</button>
          <button type="button" className={orig ? 'tag on' : 'tag'} aria-pressed={orig} onClick={() => setOrig(true)}>Your photo</button>
        </div>
      )}
    </div>
  );
}

export function EditSheet({ item, onChange, onRemove, onClose, onRedraw, redrawing }) {
  return (
    <div className="sheetBack" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Edit item" onClick={(e) => e.stopPropagation()}>
        <SheetPhoto item={item} />
        {onRedraw && (
          <button type="button" className="btn ghost small" onClick={onRedraw} disabled={redrawing}>
            {redrawing ? 'Cleaning it up…' : item.redrawn ? 'Redo the clean photo' : 'Clean up this photo'}
          </button>
        )}
        <label className="field">
          <span className="fieldLabel">Name</span>
          <input value={item.name || ''} onChange={(e) => onChange({ name: e.target.value })} placeholder="e.g. Black denim jacket" />
        </label>
        <label className="field">
          <span className="fieldLabel">Brand</span>
          <input value={item.brand || ''} onChange={(e) => onChange({ brand: e.target.value })} placeholder="e.g. Nike, Levi’s (optional)" />
        </label>
        <TagPicker
          label="What is it?"
          options={SECTIONS.map((x) => [x.id, x.label])}
          value={sectionFor(item)}
          onPick={(v) => {
            const sec = SECTIONS.find((x) => x.id === v);
            onChange(sec ? { section: sec.id, category: sec.category, status: 'done' } : { section: null, category: null, status: 'manual' });
          }}
        />
        <label className="field">
          <span className="fieldLabel">Colors</span>
          <input
            value={(item.colors || []).join(', ')}
            onChange={(e) => onChange({ colors: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
            placeholder="e.g. navy, white"
          />
        </label>
        <TagPicker label="Style" options={STYLES.map((s) => [s, cap(s)])} value={item.style || null} onPick={(v) => onChange({ style: v })} />
        <TagPicker label="Warmth" options={WARMTH.map((s) => [s, cap(s)])} value={item.warmth || null} onPick={(v) => onChange({ warmth: v })} />
        <div className="row">
          <button className="btn ghost danger" onClick={onRemove}>Remove</button>
          <button className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

export function OutfitCard({ o, byId, saved, onSave, onWore, wore, fit = 'any' }) {
  const pieces = o.ids.map((id) => byId[id]).filter(Boolean);
  const canDress = pieces.some((p) => p.cutout);
  const [view, setView] = useState(canDress ? 'mannequin' : 'pieces');
  if (!pieces.length) return null;
  const showMq = view === 'mannequin' && canDress;
  return (
    <article className="outfit">
      {canDress && (
        <div className="viewToggle" role="group" aria-label="How to show this outfit">
          <button className={showMq ? 'tag on' : 'tag'} aria-pressed={showMq} onClick={() => setView('mannequin')}>On mannequin</button>
          <button className={!showMq ? 'tag on' : 'tag'} aria-pressed={!showMq} onClick={() => setView('pieces')}>Pieces</button>
        </div>
      )}
      {showMq ? (
        <div className="mqWrap">
          <Mannequin pieces={pieces} fit={fit} />
          {pieces.some((p) => !p.cutout) && (
            <div className="mqExtras">
              {pieces.filter((p) => !p.cutout).map((p) => (
                <img key={p.id} src={p.image} alt={p.name || 'Clothing item'} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="pieces">
          {pieces.map((p) => (
            <figure key={p.id}>
              <img src={p.image} alt={p.name || 'Clothing item'} />
              <figcaption>{p.name}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <div className="outfitFoot">
        <div>
          {o.name && <strong>{o.name}</strong>}
          {o.why && <p>{o.why}</p>}
        </div>
        {onWore && (
          <button className={wore ? 'woreBtn on' : 'woreBtn'} onClick={onWore} aria-pressed={wore}>
            {wore ? 'Worn today' : 'Wore it'}
          </button>
        )}
        <button className={saved ? 'heart on' : 'heart'} onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save outfit'} aria-pressed={saved}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M12 21s-7-4.5-9.3-9A5.2 5.2 0 0 1 12 6.4 5.2 5.2 0 0 1 21.3 12C19 16.5 12 21 12 21z" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </article>
  );
}

export function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
