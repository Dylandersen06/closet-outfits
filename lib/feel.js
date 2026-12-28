// Little sounds and taps, made on the phone (no sound files to download).
// Off switch is saved on this phone. Vibration only works where the phone allows it (most Android phones; not iPhone Safari).

let ctx = null;
let on = null;

export function feelOn() {
  if (on === null) {
    try {
      on = localStorage.getItem('hanger:sound') !== 'off';
    } catch {
      on = true;
    }
  }
  return on;
}

export function setFeel(value) {
  on = Boolean(value);
  try {
    localStorage.setItem('hanger:sound', on ? 'on' : 'off');
  } catch {}
}

function audio() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function buzz(ms) {
  try {
    navigator.vibrate?.(ms);
  } catch {}
}

// A short burst of filtered noise: sounds like wood or plastic tapping.
function knock(a, t, { freq, q = 8, length = 0.05, gain = 0.5 }) {
  const n = Math.floor(a.sampleRate * length);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

function tone(a, t, { freq, to, length = 0.08, gain = 0.12, type = 'sine' }) {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + length + 0.02);
}

const SOUNDS = {
  // Hanger hook knocking the rod: two quick wooden clacks.
  hanger(a, t) {
    knock(a, t, { freq: 1900, q: 6, length: 0.045, gain: 0.9 });
    knock(a, t + 0.055, { freq: 1500, q: 6, length: 0.04, gain: 0.5 });
  },
  // Camera shutter.
  shutter(a, t) {
    knock(a, t, { freq: 3200, q: 2, length: 0.03, gain: 0.8 });
    knock(a, t + 0.07, { freq: 2400, q: 2, length: 0.05, gain: 0.6 });
  },
  // Soft tick for checkboxes and tabs.
  tick(a, t) {
    knock(a, t, { freq: 2600, q: 10, length: 0.025, gain: 0.35 });
  },
  // Rising pop for saving and "Wore it".
  pop(a, t) {
    tone(a, t, { freq: 520, to: 880, length: 0.09, gain: 0.1 });
  },
  // Little chime when outfits or a packing list arrive.
  done(a, t) {
    tone(a, t, { freq: 660, length: 0.12, gain: 0.08 });
    tone(a, t + 0.09, { freq: 990, length: 0.18, gain: 0.07 });
  },
};

const BUZZ = { hanger: 12, shutter: 20, tick: 6, pop: 10, done: [8, 40, 12] };

export function feel(kind) {
  if (!feelOn()) return;
  buzz(BUZZ[kind] || 8);
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && kind === 'done') return;
    const a = audio();
    if (!a) return;
    SOUNDS[kind]?.(a, a.currentTime + 0.005);
  } catch {}
}
