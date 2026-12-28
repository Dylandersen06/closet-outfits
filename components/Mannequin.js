'use client';

import { sectionFor } from '../lib/sections';

// A store mannequin, dressed with the outfit's cut-out pieces.
// fit: 'mens' | 'womens' | 'any' changes the mannequin's shape.

const FORMS = {
  mens: {
    torso: 'M62 78 Q100 70 138 78 L146 92 Q144 130 134 160 L130 190 Q100 196 70 190 L66 160 Q56 130 54 92 Z',
    hips: 'M70 186 Q100 192 130 186 L132 214 Q100 222 68 214 Z',
    arms: ['M56 90 Q44 130 46 196 L54 198 Q58 140 66 104 Z', 'M144 90 Q156 130 154 196 L146 198 Q142 140 134 104 Z'],
  },
  womens: {
    torso: 'M70 80 Q100 72 130 80 L136 94 Q130 120 120 150 Q116 166 124 186 Q100 194 76 186 Q84 166 80 150 Q70 120 64 94 Z',
    hips: 'M76 184 Q100 192 124 184 Q136 200 134 220 Q100 230 66 220 Q64 200 76 184 Z',
    arms: ['M64 92 Q52 130 54 194 L61 196 Q64 140 72 106 Z', 'M136 92 Q148 130 146 194 L139 196 Q136 140 128 106 Z'],
  },
  any: {
    torso: 'M66 79 Q100 71 134 79 L141 93 Q137 125 127 155 L126 188 Q100 195 74 188 L73 155 Q63 125 59 93 Z',
    hips: 'M73 186 Q100 193 127 186 Q133 202 133 217 Q100 226 67 217 Q67 202 73 186 Z',
    arms: ['M60 91 Q48 130 50 195 L58 197 Q61 140 69 105 Z', 'M140 91 Q152 130 150 195 L142 197 Q139 140 131 105 Z'],
  },
};

function Form({ fit }) {
  const f = FORMS[fit] || FORMS.any;
  return (
    <svg className="mqForm" viewBox="0 0 200 400" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="mqSkin" x1="0" x2="1">
          <stop offset="0" stopColor="#e9e1d5" />
          <stop offset="0.5" stopColor="#f3ede4" />
          <stop offset="1" stopColor="#ddd3c5" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="384" rx="44" ry="7" fill="#d8cdbd" />
      <rect x="97" y="300" width="6" height="84" fill="#b9ab98" />
      <ellipse cx="100" cy="40" rx="17" ry="21" fill="url(#mqSkin)" />
      <rect x="93" y="58" width="14" height="18" rx="5" fill="url(#mqSkin)" />
      {f.arms.map((d, i) => <path key={i} d={d} fill="url(#mqSkin)" />)}
      <path d={f.torso} fill="url(#mqSkin)" />
      <path d={f.hips} fill="url(#mqSkin)" />
      <path d="M72 214 L98 216 L96 340 L82 340 Z" fill="url(#mqSkin)" />
      <path d="M128 214 L102 216 L104 340 L118 340 Z" fill="url(#mqSkin)" />
      <ellipse cx="88" cy="344" rx="11" ry="5" fill="#d8cdbd" />
      <ellipse cx="112" cy="344" rx="11" ry="5" fill="#d8cdbd" />
    </svg>
  );
}

// Where each kind of piece goes, as % of the mannequin box (left, top, width, height).
const SPOTS = {
  outerwear: { left: 13, top: 17, width: 74, height: 40, z: 4, pos: 'center top' },
  top: { left: 20, top: 18, width: 60, height: 33, z: 3, pos: 'center top' },
  dress: { left: 19, top: 18, width: 62, height: 62, z: 3, pos: 'center top' },
  bottom: { left: 27, top: 46, width: 46, height: 41, z: 2, pos: 'center top' },
  shoes: { left: 28, top: 82, width: 44, height: 11, z: 2, pos: 'center bottom' },
  hat: { left: 34, top: 1, width: 32, height: 11, z: 5, pos: 'center bottom' },
  accessory: { left: 66, top: 34, width: 26, height: 18, z: 5, pos: 'center center' },
};
const HAT = /\b(hat|cap|beanie|beret|bucket|visor|headband)\b/i;

export default function Mannequin({ pieces, fit = 'any' }) {
  const worn = pieces.filter((p) => p.cutout && sectionFor(p) !== 'socks');
  return (
    <div className="mq" role="img" aria-label={`Mannequin wearing ${worn.map((p) => p.name || p.category).join(', ')}`}>
      <Form fit={fit} />
      {worn.map((p) => {
        const kind = p.category === 'accessory' && (sectionFor(p) === 'hats' || HAT.test(`${p.type} ${p.name}`)) ? 'hat' : p.category;
        const s = SPOTS[kind] || SPOTS.accessory;
        return (
          <img
            key={p.id}
            src={p.cutout}
            alt=""
            className="mqPiece"
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: `${s.width}%`,
              height: `${s.height}%`,
              zIndex: s.z,
              objectPosition: s.pos,
            }}
          />
        );
      })}
    </div>
  );
}
