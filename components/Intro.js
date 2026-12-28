'use client';

import { useEffect, useRef, useState } from 'react';

// First-open walkthrough: four short screens, then straight to the camera.
const STEPS = [
  {
    title: 'Snap your clothes',
    text: 'One piece, or a whole pile laid out on the floor. Hanger finds every item in the photo.',
    art: 'camera',
  },
  {
    title: 'It hangs them up for you',
    text: 'Each piece gets cut out, cleaned up and hung in the right section: tees, hoodies, jeans and the rest.',
    art: 'rack',
  },
  {
    title: 'Tell it where you’re headed',
    text: 'Type or say “dinner at The Tavern Friday night.” It checks the place and the weather, then picks outfits from your closet.',
    art: 'weather',
  },
  {
    title: 'Pack in seconds',
    text: 'Planning a trip? Get a packing list from your own closet, an outfit for each day, and the forecast.',
    art: 'bag',
  },
];

function Art({ kind }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <svg className={`introArt art-${kind}`} viewBox="0 0 200 160" aria-hidden="true">
      <circle cx="100" cy="80" r="70" className="introBlob" />
      {kind === 'camera' && (
        <g {...s}>
          <rect x="52" y="52" width="96" height="66" rx="12" />
          <path d="M78 52l8-12h28l8 12" />
          <circle cx="100" cy="85" r="18" />
          <path d="M60 128h20M120 128h20" opacity="0.5" />
        </g>
      )}
      {kind === 'rack' && (
        <g {...s}>
          <path d="M30 40h140" strokeWidth="5" className="introRod" />
          <path d="M65 40v6l-20 14h40l-20-14" />
          <path d="M45 60l-6 50h52l-6-50" className="introShirt" />
          <path d="M135 40v6l-20 14h40l-20-14" transform="rotate(5 135 46)" />
          <path d="M117 62h36l-4 48h-28z" transform="rotate(5 135 46)" className="introShirt" />
        </g>
      )}
      {kind === 'weather' && (
        <g {...s}>
          <circle cx="78" cy="66" r="18" />
          <path d="M78 36v-8M78 104v-6M48 66h-8M116 66h-6M56 44l-5-5M100 44l5-5" />
          <path d="M84 120h56a16 16 0 0 0 2-32 24 24 0 0 0-45-4 17 17 0 0 0-13 36z" className="introCloud" />
        </g>
      )}
      {kind === 'bag' && (
        <g {...s}>
          <rect x="55" y="58" width="90" height="70" rx="12" className="introShirt" />
          <path d="M82 58V46a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v12" />
          <path d="M55 82h90" />
          <path d="M84 98l10 10 20-20" />
        </g>
      )}
    </svg>
  );
}

export default function Intro({ onDone, onCamera }) {
  const [n, setN] = useState(0);
  const step = STEPS[n];
  const last = n === STEPS.length - 1;
  const headRef = useRef(null);
  useEffect(() => {
    headRef.current?.focus();
  }, [n]);

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-labelledby="introTitle">
      <button className="introSkip" onClick={onDone}>Skip</button>
      <div className="introBody" key={n}>
        <Art kind={step.art} />
        <p className="introCount">{n + 1} of {STEPS.length}</p>
        <h1 id="introTitle" className="introTitle" tabIndex={-1} ref={headRef}>{step.title}</h1>
        <p className="introText">{step.text}</p>
      </div>
      <div className="introDots" aria-hidden="true">
        {STEPS.map((_, i) => <span key={i} className={i === n ? 'on' : ''} />)}
      </div>
      <div className="introActions">
        {n > 0 && <button className="btn ghost" onClick={() => setN(n - 1)}>Back</button>}
        {last ? (
          <button className="btn primary" onClick={() => { onDone(); onCamera(); }}>Take my first photo</button>
        ) : (
          <button className="btn primary" onClick={() => setN(n + 1)}>Next</button>
        )}
      </div>
    </div>
  );
}
